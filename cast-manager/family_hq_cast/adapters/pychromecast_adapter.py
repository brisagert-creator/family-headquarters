"""Physical Cast devices through PyChromecast. This is the only module that imports it.

Everything returned is physical. Host addresses stay inside this class and are never returned,
logged, or put into error messages.

Verified against hardware: NOT YET. See docs/hardware-assumptions.md (A1-A3, A6).
"""

from __future__ import annotations

import asyncio
import hashlib
import logging
import threading
from collections.abc import Callable
from typing import Any

import pychromecast
import zeroconf
from pychromecast.controllers import BaseController

from ..errors import CastError
from ..models import EVENT_TYPES
from .base import AdapterStatus, DiscoveredDevice, EventListener

log = logging.getLogger("family_hq_cast.pychromecast")

NAMESPACE = "urn:x-cast:app.familyhq.control"
_CONNECT_TIMEOUT = 8.0


class _ReplyController(BaseController):
    """Family HQ namespace controller.

    Messages whose type is in EVENT_TYPES are receiver-originated events and go to the event
    listener. Everything else is treated as the reply to the pending request().
    Runs on PyChromecast's socket thread.
    """

    def __init__(self, device_id: str, emit: Callable[[str, dict[str, Any]], None]) -> None:
        super().__init__(NAMESPACE)
        self._device_id = device_id
        self._emit = emit
        self._event = threading.Event()
        self._reply: dict[str, Any] | None = None

    def receive_message(self, _message: Any, data: dict) -> bool:
        if isinstance(data, dict) and data.get("type") in EVENT_TYPES:
            self._emit(self._device_id, data)
            return True
        self._reply = data if isinstance(data, dict) else None
        self._event.set()
        return True

    def request(self, payload: dict[str, Any], timeout: float) -> dict[str, Any] | None:
        self._event.clear()
        self._reply = None
        self.send_message(payload)
        if not self._event.wait(timeout):
            return None
        return self._reply


class _LaunchWatcher:
    """Remembers the device's last launch-failure reason (e.g. NOT_FOUND, NOT_ALLOWED)."""

    def __init__(self) -> None:
        self.reason: str | None = None

    def new_launch_error(self, launch_failure: Any) -> None:
        self.reason = str(getattr(launch_failure, "reason", "unknown"))[:40]


def device_id_for(uuid: object) -> str:
    """Opaque, stable id: a hash prefix of the Cast UUID. The UUID itself is never exposed."""
    return hashlib.sha256(str(uuid).encode()).hexdigest()[:12]


class PyChromecastAdapter:
    source = "physical"

    def __init__(self) -> None:
        self._zconf: zeroconf.Zeroconf | None = None
        self._infos: dict[str, Any] = {}  # device id -> CastInfo (contains host; private)
        self._casts: dict[str, Any] = {}  # device id -> Chromecast
        self._controllers: dict[str, _ReplyController] = {}
        self._watchers: dict[str, _LaunchWatcher] = {}
        self._listener: EventListener | None = None

    def _zc(self) -> zeroconf.Zeroconf:
        if self._zconf is None:
            self._zconf = zeroconf.Zeroconf()
        return self._zconf

    def _info(self, device_id: str) -> Any:
        info = self._infos.get(device_id)
        if info is None:
            raise CastError("not_found", "Unknown device. Run discovery first.", retryable=False)
        return info

    # ---- discovery ------------------------------------------------------
    async def discover(self, timeout: float) -> list[DiscoveredDevice]:
        def work() -> list[DiscoveredDevice]:
            # Discovery owns a throwaway Zeroconf. CastBrowser.stop_discovery() closes whatever
            # Zeroconf it uses, even one passed in, so it must never get the shared self._zc()
            # that live connections depend on (bug found on hardware, 2026-12-02).
            infos, browser = pychromecast.discovery.discover_chromecasts(timeout=timeout)
            try:
                out: list[DiscoveredDevice] = []
                for info in infos:
                    did = device_id_for(info.uuid)
                    self._infos[did] = info
                    out.append(
                        DiscoveredDevice(
                            id=did,
                            friendly_name=str(info.friendly_name or "Cast device")[:80],
                            model=info.model_name,
                            cast_type=info.cast_type,
                            # Not observable from discovery alone. The receiver reports these.
                            capabilities={
                                "display": "unknown",
                                "touch": "unknown",
                                "audio": "unknown",
                            },
                        )
                    )
                return out
            finally:
                browser.stop_discovery()

        try:
            return await asyncio.to_thread(work)
        except Exception as e:  # noqa: BLE001
            raise CastError("adapter_error", f"Discovery failed: {type(e).__name__}") from None

    # ---- connection -----------------------------------------------------
    def _cast(self, device_id: str) -> Any:
        cast = self._casts.get(device_id)
        if cast is None:
            info = self._info(device_id)
            cast = pychromecast.get_chromecast_from_cast_info(info, self._zc())
            watcher = _LaunchWatcher()
            cast.register_launch_error_listener(watcher)
            self._watchers[device_id] = watcher
            # Register the namespace controller up front so receiver events (hello, task.set)
            # arrive even before we send anything.
            ctrl = _ReplyController(device_id, self._emit)
            cast.register_handler(ctrl)
            self._controllers[device_id] = ctrl
            self._casts[device_id] = cast
        return cast

    def _emit(self, device_id: str, data: dict[str, Any]) -> None:
        listener = self._listener
        if listener is not None:
            listener(device_id, data)

    def set_event_listener(self, listener: EventListener | None) -> None:
        self._listener = listener

    async def connect(self, device_id: str) -> None:
        def work() -> None:
            cast = self._cast(device_id)
            cast.wait(timeout=_CONNECT_TIMEOUT)

        await self._run(work, "connect")

    async def get_status(self, device_id: str) -> AdapterStatus:
        def work() -> AdapterStatus:
            cast = self._casts.get(device_id)
            if cast is None:
                self._info(device_id)
                cast = self._cast(device_id)
            cast.wait(timeout=_CONNECT_TIMEOUT)
            st = cast.status
            if st is None:
                return AdapterStatus(reachable=False)
            # PyChromecast's is_idle: no app, or the idle/backdrop app.
            return AdapterStatus(
                reachable=True, app_id=st.app_id, session_id=st.session_id, idle=bool(cast.is_idle)
            )

        try:
            return await asyncio.to_thread(work)
        except CastError:
            raise
        except Exception:  # noqa: BLE001 - a timeout here means unreachable, not a bug
            return AdapterStatus(reachable=False)

    async def launch(self, device_id: str, app_id: str) -> str | None:
        def work() -> str | None:
            cast = self._cast(device_id)
            cast.wait(timeout=_CONNECT_TIMEOUT)
            watcher = self._watchers[device_id]
            watcher.reason = None
            try:
                cast.start_app(app_id, timeout=_CONNECT_TIMEOUT)
            except Exception as e:  # noqa: BLE001
                if watcher.reason or type(e).__name__ == "RequestFailed":
                    # NOT_FOUND: unknown app ID. NOT_ALLOWED: device not registered / app unpublished.
                    reason = watcher.reason or "unknown"
                    raise CastError(
                        "launch_rejected", f"Device rejected the launch ({reason})", retryable=False
                    ) from None
                raise
            return cast.status.session_id if cast.status else None

        return await self._run(work, "launch")

    async def stop(self, device_id: str) -> None:
        def work() -> None:
            cast = self._cast(device_id)
            cast.wait(timeout=_CONNECT_TIMEOUT)
            cast.quit_app(timeout=_CONNECT_TIMEOUT)

        await self._run(work, "stop")

    async def send_message(
        self, device_id: str, payload: dict[str, Any], timeout: float
    ) -> dict[str, Any] | None:
        def work() -> dict[str, Any] | None:
            self._cast(device_id)
            return self._controllers[device_id].request(payload, timeout)

        return await self._run(work, "send_message")

    async def post(self, device_id: str, payload: dict[str, Any]) -> None:
        def work() -> None:
            self._cast(device_id)
            # Non-blocking; raises UnsupportedNamespace if our receiver is not the running app.
            self._controllers[device_id].send_message(payload)

        await self._run(work, "post")

    async def close(self) -> None:
        def work() -> None:
            for cast in self._casts.values():
                try:
                    cast.disconnect(timeout=2)
                except Exception:  # noqa: BLE001
                    pass
            if self._zconf is not None:
                self._zconf.close()

        await asyncio.to_thread(work)
        self._casts.clear()
        self._controllers.clear()

    # ---- error mapping --------------------------------------------------
    async def _run(self, work: Any, op: str) -> Any:
        try:
            return await asyncio.to_thread(work)
        except CastError:
            raise
        except Exception as e:  # noqa: BLE001
            name = type(e).__name__
            # PyChromecast raises ChromecastConnectionError / RequestTimeout / etc.
            if name in ("UnsupportedNamespace", "ControllerNotRegistered"):
                raise CastError("not_running", f"{op}: Family HQ receiver is not running") from None
            if "Timeout" in name:
                raise CastError("timeout", f"{op} timed out") from None
            if "Connection" in name or isinstance(e, OSError):
                raise CastError("unreachable", f"{op}: device not reachable") from None
            raise CastError("adapter_error", f"{op} failed: {name}", retryable=False) from None
