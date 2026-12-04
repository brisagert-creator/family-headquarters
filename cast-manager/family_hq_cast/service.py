"""Cast Manager service: device registry, state machine, bounded retries, idempotent sessions.

All hardware access goes through a CastAdapter. Nothing here knows about PyChromecast.
"""

from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from typing import Any, TypeVar

from .adapters.base import CastAdapter
from .errors import CastError
from .models import (
    ALLOWED_TRANSITIONS,
    DEVICE_ID_RE,
    EVENT_TYPES,
    MAX_EVENT_BYTES,
    MAX_RELAY_BYTES,
    MESSAGE_TYPES,
    PUBLISH_TYPES,
    Device,
    DeviceState,
    LaunchResult,
    MessageResult,
    ReconnectResult,
    StopResult,
)

log = logging.getLogger("family_hq_cast")
T = TypeVar("T")

S = DeviceState


def backoff_delay(attempt: int, base: float, cap: float) -> float:
    """Delay before retry number `attempt` (0-based): exponential, never above `cap`."""
    return min(cap, base * (2 ** min(attempt, 30)))


def _utcnow() -> datetime:
    return datetime.now(UTC)


class CastService:
    def __init__(
        self,
        adapter: CastAdapter,
        *,
        app_id: str | None,
        op_timeout: float = 10.0,
        discovery_timeout: float = 6.0,
        max_attempts: int = 3,
        max_reconnect_attempts: int = 5,
        backoff_base: float = 0.5,
        backoff_cap: float = 30.0,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
        clock: Callable[[], datetime] = _utcnow,
    ) -> None:
        if max_attempts < 1 or max_reconnect_attempts < 1:
            raise ValueError("attempt bounds must be >= 1")
        self.adapter = adapter
        self._app_id = app_id
        self._op_timeout = op_timeout
        self._discovery_timeout = discovery_timeout
        self._max_attempts = max_attempts
        self._max_reconnect = max_reconnect_attempts
        self._backoff_base = backoff_base
        self._backoff_cap = backoff_cap
        self._sleep = sleep
        self._clock = clock
        self._devices: dict[str, Device] = {}
        self._locks: dict[str, asyncio.Lock] = {}

    # ---- helpers -------------------------------------------------------
    @property
    def source(self) -> str:
        return self.adapter.source

    @property
    def app_id_configured(self) -> bool:
        return bool(self._app_id)

    def _get(self, device_id: object) -> Device:
        """Validate the id shape, then look it up. Invalid ids never reach the adapter."""
        if not isinstance(device_id, str) or not DEVICE_ID_RE.fullmatch(device_id):
            raise CastError("invalid_input", "Malformed device id", retryable=False)
        dev = self._devices.get(device_id)
        if dev is None:
            raise CastError("not_found", "Unknown device. Run discovery first.", retryable=False)
        return dev

    def _lock(self, device_id: str) -> asyncio.Lock:
        return self._locks.setdefault(device_id, asyncio.Lock())

    @staticmethod
    def _transition(dev: Device, new: DeviceState) -> None:
        if dev.state is new:
            return
        if new not in ALLOWED_TRANSITIONS[dev.state]:
            raise CastError(
                "invalid_transition",
                f"Illegal state change {dev.state.value} -> {new.value}",
                retryable=False,
            )
        dev.state = new

    def _settle(self, dev: Device, target: DeviceState) -> None:
        """Move to `target`, passing through CONNECTED when the table requires it."""
        if dev.state is not target and target not in ALLOWED_TRANSITIONS[dev.state]:
            self._transition(dev, S.CONNECTED)
        self._transition(dev, target)

    def _mark_unreachable(self, dev: Device, err: CastError) -> None:
        dev.last_error = err.message
        dev.family_hq_running = False
        dev.session_id = None
        dev.active_app_id = None
        dev.active_app = "unknown"
        self._transition(dev, S.UNREACHABLE)

    def _fail(self, dev: Device, err: CastError, fallback: DeviceState) -> None:
        dev.last_error = err.message
        if err.code in ("unreachable", "timeout"):
            self._mark_unreachable(dev, err)
        else:
            self._transition(dev, fallback)

    async def _call(
        self,
        make: Callable[[], Awaitable[T]],
        *,
        attempts: int,
        timeout: float | None = None,
    ) -> T:
        """Run an adapter call with a timeout and at most `attempts` tries (retryable errors only)."""
        limit = self._op_timeout if timeout is None else timeout
        for attempt in range(attempts):
            try:
                return await asyncio.wait_for(make(), limit)
            except TimeoutError:
                err = CastError("timeout", "Device operation timed out")
            except CastError as e:
                err = e
            except Exception as e:  # noqa: BLE001 - adapter/library bug; keep the service healthy
                # Only the exception type is reported: messages may contain addresses.
                err = CastError(
                    "adapter_error", f"Adapter failed: {type(e).__name__}", retryable=False
                )
            if not err.retryable or attempt == attempts - 1:
                raise err
            await self._sleep(backoff_delay(attempt, self._backoff_base, self._backoff_cap))
        raise AssertionError("unreachable")  # pragma: no cover

    # ---- queries -------------------------------------------------------
    def list_devices(self) -> list[Device]:
        return sorted(
            (d.model_copy(deep=True) for d in self._devices.values()), key=lambda d: d.friendly_name
        )

    def get_device(self, device_id: object) -> Device:
        return self._get(device_id).model_copy(deep=True)

    # ---- discovery -----------------------------------------------------
    async def discover(self) -> list[Device]:
        found = await self._call(
            lambda: self.adapter.discover(self._discovery_timeout),
            attempts=1,
            timeout=self._discovery_timeout + 5,
        )
        for d in found:
            if not DEVICE_ID_RE.fullmatch(d.id):
                log.warning("adapter returned a malformed device id; ignored")
                continue
            existing = self._devices.get(d.id)
            if existing is None:
                self._devices[d.id] = Device(
                    id=d.id,
                    friendly_name=d.friendly_name[:80],
                    model=d.model,
                    cast_type=d.cast_type,
                    source=self.adapter.source,
                    capabilities=dict(d.capabilities),
                )
            else:
                existing.friendly_name = d.friendly_name[:80]
                existing.model = d.model
                if existing.state is S.UNREACHABLE:
                    self._transition(existing, S.DISCOVERED)
        return self.list_devices()

    # ---- status --------------------------------------------------------
    async def _refresh(self, dev: Device) -> None:
        """Ask the device what is true now and reconcile our record (R3.9)."""
        try:
            st = await self._call(lambda: self.adapter.get_status(dev.id), attempts=1)
        except CastError as e:
            self._mark_unreachable(dev, e)
            raise
        if not st.reachable:
            self._mark_unreachable(dev, CastError("unreachable", "Device is not reachable"))
            return
        dev.last_heartbeat = self._clock()
        dev.last_error = None
        dev.active_app_id = st.app_id
        running = self._app_id is not None and st.app_id == self._app_id
        if running:
            dev.active_app = "family_hq"
        elif st.app_id is None or st.idle is True:
            dev.active_app = "none"
        elif st.idle is None:
            dev.active_app = "unknown"
        else:
            dev.active_app = "other"
        if running:
            self._settle(dev, S.APP_RUNNING)
            dev.family_hq_running = True
            dev.session_id = st.session_id
        else:
            self._settle(dev, S.CONNECTED)
            dev.family_hq_running = False
            dev.session_id = None

    async def status(self, device_id: object) -> Device:
        dev = self._get(device_id)
        async with self._lock(dev.id):
            try:
                await self._refresh(dev)
            except CastError:
                pass  # recorded on the device as unreachable with last_error
        return dev.model_copy(deep=True)

    # ---- launch / stop -------------------------------------------------
    async def launch(self, device_id: object) -> LaunchResult:
        dev = self._get(device_id)
        if not self._app_id:
            raise CastError("misconfigured", "FHQ_CAST_APP_ID is not set", retryable=False)
        async with self._lock(dev.id):
            try:
                await self._refresh(dev)
            except CastError:
                pass
            if dev.state is S.APP_RUNNING and dev.family_hq_running:
                return self._launch_result(dev, "already_running")
            step = S.CONNECTING
            try:
                if dev.state in (S.DISCOVERED, S.UNREACHABLE):
                    self._transition(dev, S.CONNECTING)
                    await self._call(
                        lambda: self.adapter.connect(dev.id), attempts=self._max_attempts
                    )
                    self._transition(dev, S.CONNECTED)
                step = S.APP_LAUNCHING
                self._transition(dev, S.APP_LAUNCHING)
                session = await self._call(
                    lambda: self.adapter.launch(dev.id, self._app_id or ""),
                    attempts=self._max_attempts,
                )
                self._transition(dev, S.APP_RUNNING)
                dev.family_hq_running = True
                dev.active_app_id = self._app_id
                dev.session_id = session
                dev.last_heartbeat = self._clock()
                dev.last_error = None
                return self._launch_result(dev, "launched")
            except CastError as e:
                fallback = S.CONNECTED if step is S.APP_LAUNCHING else S.UNREACHABLE
                self._fail(dev, e, fallback)
                return self._launch_result(dev, "failed", e)

    def _launch_result(
        self, dev: Device, outcome: str, err: CastError | None = None
    ) -> LaunchResult:
        return LaunchResult(
            device_id=dev.id,
            source=dev.source,
            outcome=outcome,  # type: ignore[arg-type]
            reason=err.code if err else None,
            message=err.message if err else None,
            state=dev.state,
        )

    async def stop(self, device_id: object) -> StopResult:
        dev = self._get(device_id)
        async with self._lock(dev.id):
            try:
                await self._refresh(dev)
            except CastError as e:
                return self._stop_result(dev, "failed", e)
            if dev.state is S.UNREACHABLE:
                return self._stop_result(
                    dev, "failed", CastError("unreachable", "Device is not reachable")
                )
            if not dev.family_hq_running:
                return self._stop_result(dev, "not_running")
            try:
                self._transition(dev, S.STOPPING)
                await self._call(lambda: self.adapter.stop(dev.id), attempts=self._max_attempts)
                self._transition(dev, S.CONNECTED)
                dev.family_hq_running = False
                dev.session_id = None
                dev.active_app_id = None
                return self._stop_result(dev, "stopped")
            except CastError as e:
                self._fail(dev, e, S.APP_RUNNING)
                return self._stop_result(dev, "failed", e)

    def _stop_result(self, dev: Device, outcome: str, err: CastError | None = None) -> StopResult:
        return StopResult(
            device_id=dev.id,
            source=dev.source,
            outcome=outcome,  # type: ignore[arg-type]
            reason=err.code if err else None,
            message=err.message if err else None,
            state=dev.state,
        )

    # ---- reconnect -----------------------------------------------------
    async def reconnect(self, device_id: object) -> ReconnectResult:
        """Bounded reconnection: at most max_reconnect_attempts adapter connects (R3.8)."""
        dev = self._get(device_id)
        async with self._lock(dev.id):
            try:
                await self._refresh(dev)
            except CastError:
                pass
            if dev.state is not S.UNREACHABLE:
                return self._reconnect_result(dev, "connected", 0)
            last: CastError | None = None
            attempts = 0
            for i in range(self._max_reconnect):
                attempts += 1
                self._transition(dev, S.CONNECTING)
                try:
                    await self._call(lambda: self.adapter.connect(dev.id), attempts=1)
                except CastError as e:
                    last = e
                    self._mark_unreachable(dev, e)
                    if i < self._max_reconnect - 1:
                        await self._sleep(backoff_delay(i, self._backoff_base, self._backoff_cap))
                    continue
                self._transition(dev, S.CONNECTED)
                try:
                    await self._refresh(dev)
                except CastError:
                    pass
                return self._reconnect_result(dev, "connected", attempts)
            return self._reconnect_result(dev, "failed", attempts, last)

    def _reconnect_result(
        self, dev: Device, outcome: str, attempts: int, err: CastError | None = None
    ) -> ReconnectResult:
        return ReconnectResult(
            device_id=dev.id,
            source=dev.source,
            outcome=outcome,  # type: ignore[arg-type]
            attempts=attempts,
            reason=err.code if err else None,
            state=dev.state,
        )

    # ---- messages ------------------------------------------------------
    async def send_message(self, device_id: object, msg_type: object) -> MessageResult:
        """Send one of a fixed set of message types to the running receiver (R3.14: no free-form)."""
        if not isinstance(msg_type, str) or msg_type not in MESSAGE_TYPES:
            raise CastError("invalid_input", "Unsupported message type", retryable=False)
        dev = self._get(device_id)
        async with self._lock(dev.id):
            await self._refresh(dev)
            if not dev.family_hq_running:
                raise CastError(
                    "not_running", "Family HQ is not running on this device", retryable=False
                )
            reply = await self._call(
                lambda: self.adapter.send_message(
                    dev.id, {"v": 1, "type": msg_type}, self._op_timeout
                ),
                attempts=1,
            )
            if reply is not None and reply.get("type") == "capabilities":
                self._merge_capabilities(dev, reply.get("capabilities"))
            return MessageResult(
                device_id=dev.id,
                source=dev.source,
                type=msg_type,
                acknowledged=reply is not None,
                reply=reply,
                message=None if reply is not None else "No reply from receiver",
            )

    @staticmethod
    def _merge_capabilities(dev: Device, caps: Any) -> None:
        if not isinstance(caps, dict):
            return
        for key, value in list(caps.items())[:16]:
            if not isinstance(key, str) or len(key) > 24:
                continue
            if key == "screen" and isinstance(value, dict):
                w, h = value.get("width"), value.get("height")
                if isinstance(w, int) and isinstance(h, int):
                    dev.capabilities["screen"] = f"{w}x{h}"
            elif isinstance(value, str | int | bool):
                dev.capabilities[key] = str(value)[:40]

    # ---- relay (spec 03 "Receiver data path") --------------------------
    async def publish(self, payload: object) -> dict[str, int]:
        """Forward a server payload to every device currently running Family HQ."""
        if not isinstance(payload, dict) or payload.get("type") not in PUBLISH_TYPES:
            raise CastError("invalid_input", "Unsupported publish payload", retryable=False)
        if len(json.dumps(payload, separators=(",", ":"))) > MAX_RELAY_BYTES:
            raise CastError(
                "invalid_input", "Payload too large for a Cast message", retryable=False
            )
        sent = failed = 0
        for dev in list(self._devices.values()):
            if not dev.family_hq_running:
                continue
            try:
                await self._call(lambda d=dev: self.adapter.post(d.id, payload), attempts=1)
                sent += 1
            except CastError as e:
                failed += 1
                dev.last_error = e.message
        return {"sent": sent, "failed": failed}

    def start_events(self, sink: Callable[[str, dict[str, Any]], Awaitable[None]]) -> None:
        """Deliver validated receiver events to `sink` on the current event loop.

        The adapter may call back from any thread (PyChromecast uses its own socket thread).
        """
        loop = asyncio.get_running_loop()

        def dispatch(device_id: str, data: dict[str, Any]) -> None:
            if device_id not in self._devices:
                return
            if not isinstance(data, dict) or data.get("type") not in EVENT_TYPES:
                return
            try:
                size = len(json.dumps(data, separators=(",", ":")))
            except (TypeError, ValueError):
                return
            if size > MAX_EVENT_BYTES:
                log.warning("dropped oversized receiver event")
                return
            # Only well-known keys pass through; requestId etc. added by the Cast stack are dropped.
            keys = ("v", "type", "id", "memberId", "taskId", "done", "group", "count", "homeworkId")
            clean = {k: data[k] for k in keys if k in data}
            loop.create_task(sink(device_id, clean))

        def listener(device_id: str, data: dict[str, Any]) -> None:
            loop.call_soon_threadsafe(dispatch, device_id, data)

        self.adapter.set_event_listener(listener)

    async def close(self) -> None:
        self.adapter.set_event_listener(None)
        await self.adapter.close()
