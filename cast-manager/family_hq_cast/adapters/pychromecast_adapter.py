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
from typing import Any

import pychromecast
import zeroconf
from pychromecast.controllers import BaseController

from ..errors import CastError
from .base import AdapterStatus, DiscoveredDevice

log = logging.getLogger("family_hq_cast.pychromecast")

NAMESPACE = "urn:x-cast:app.familyhq.control"
_CONNECT_TIMEOUT = 8.0


class _ReplyController(BaseController):
    """Custom-namespace controller that captures the receiver's latest reply."""

    def __init__(self) -> None:
        super().__init__(NAMESPACE)
        self._event = threading.Event()
        self._reply: dict[str, Any] | None = None

    def receive_message(self, _message: Any, data: dict) -> bool:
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
            infos, browser = pychromecast.discovery.discover_chromecasts(
                timeout=timeout, zeroconf_instance=self._zc()
            )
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
            self._casts[device_id] = cast
        return cast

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
            return AdapterStatus(reachable=True, app_id=st.app_id, session_id=st.session_id)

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
            cast.start_app(app_id, timeout=_CONNECT_TIMEOUT)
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
            cast = self._cast(device_id)
            ctrl = self._controllers.get(device_id)
            if ctrl is None:
                ctrl = _ReplyController()
                cast.register_handler(ctrl)
                self._controllers[device_id] = ctrl
            return ctrl.request(payload, timeout)

        return await self._run(work, "send_message")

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
            if "Timeout" in name:
                raise CastError("timeout", f"{op} timed out") from None
            if "Connection" in name or isinstance(e, OSError):
                raise CastError("unreachable", f"{op}: device not reachable") from None
            raise CastError("adapter_error", f"{op} failed: {name}", retryable=False) from None
