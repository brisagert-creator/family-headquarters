"""Local HTTP API. Binds to loopback by default (see config.Settings.check_bind)."""

from __future__ import annotations

import json
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse

from . import __version__
from .adapters.base import CastAdapter
from .adapters.simulated import SimulatedAdapter
from .config import LOOPBACK_HOSTS, Settings
from .errors import CastError
from .models import (
    MAX_RELAY_BYTES,
    Device,
    LaunchResult,
    MessageResult,
    ReconnectResult,
    StopResult,
)
from .service import CastService

_STATUS = {
    "invalid_input": 422,
    "not_found": 404,
    "not_running": 409,
    "invalid_transition": 409,
    "misconfigured": 503,
    "timeout": 504,
    "unreachable": 502,
    "adapter_error": 502,
    "launch_rejected": 502,
}


def build_adapter(settings: Settings) -> CastAdapter:
    if settings.cast_adapter == "pychromecast":
        from .adapters.pychromecast_adapter import PyChromecastAdapter

        return PyChromecastAdapter()
    return SimulatedAdapter()


def create_app(service: CastService, settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()

    bridges: set[WebSocket] = set()

    async def to_bridges(device_id: str, payload: dict[str, Any]) -> None:
        message = {"type": "receiver", "deviceId": device_id, "payload": payload}
        for ws in list(bridges):
            try:
                await ws.send_json(message)
            except Exception:  # noqa: BLE001 - a dead bridge must not break the others
                bridges.discard(ws)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        service.start_events(to_bridges)
        yield
        await service.close()

    app = FastAPI(title="Family HQ Cast Manager", version=__version__, lifespan=lifespan)

    @app.exception_handler(CastError)
    async def _cast_error(_: Request, exc: CastError) -> JSONResponse:
        return JSONResponse(
            status_code=_STATUS.get(exc.code, 500), content={"error": exc.to_dict()}
        )

    @app.get("/health")
    async def health() -> dict[str, Any]:
        # No secrets, addresses, or device identifiers.
        return {
            "status": "ok",
            "version": __version__,
            "adapter": settings.cast_adapter,
            "source": service.source,
            "cast_mode": settings.cast_mode,
            "app_id_configured": service.app_id_configured,
            "receiver_url_configured": settings.receiver_url is not None,
            "known_devices": len(service.list_devices()),
        }

    @app.get("/devices")
    async def devices() -> list[Device]:
        return service.list_devices()

    @app.post("/devices/discover")
    async def discover() -> list[Device]:
        return await service.discover()

    @app.get("/devices/{device_id}")
    async def get_device(device_id: str) -> Device:
        return service.get_device(device_id)

    @app.get("/devices/{device_id}/status")
    async def device_status(device_id: str) -> Device:
        return await service.status(device_id)

    @app.post("/devices/{device_id}/launch")
    async def launch(device_id: str) -> LaunchResult:
        return await service.launch(device_id)

    @app.post("/devices/{device_id}/stop")
    async def stop(device_id: str) -> StopResult:
        return await service.stop(device_id)

    @app.post("/devices/{device_id}/reconnect")
    async def reconnect(device_id: str) -> ReconnectResult:
        return await service.reconnect(device_id)

    @app.post("/devices/{device_id}/messages/{msg_type}")
    async def message(device_id: str, msg_type: str) -> MessageResult:
        return await service.send_message(device_id, msg_type)

    @app.websocket("/bridge")
    async def bridge(ws: WebSocket) -> None:
        """Relay link for the Family HQ Node server (spec 03 "Receiver data path")."""
        host = ws.client.host if ws.client else ""
        if host not in LOOPBACK_HOSTS and host != "testclient" and not settings.cast_allow_lan:
            await ws.close(code=1008)
            return
        await ws.accept()
        bridges.add(ws)
        try:
            while True:
                raw = await ws.receive_text()
                if len(raw) > MAX_RELAY_BYTES + 1_000:
                    await ws.send_json(
                        {
                            "type": "error",
                            "error": {"code": "invalid_input", "message": "Frame too large"},
                        }
                    )
                    continue
                try:
                    msg = json.loads(raw)
                except ValueError:
                    await ws.send_json(
                        {
                            "type": "error",
                            "error": {"code": "invalid_input", "message": "Malformed JSON"},
                        }
                    )
                    continue
                if not isinstance(msg, dict) or msg.get("type") != "publish":
                    await ws.send_json(
                        {
                            "type": "error",
                            "error": {"code": "invalid_input", "message": "Unknown message"},
                        }
                    )
                    continue
                try:
                    result = await service.publish(msg.get("payload"))
                    await ws.send_json({"type": "published", **result})
                except CastError as e:
                    await ws.send_json({"type": "error", "error": e.to_dict()})
        except WebSocketDisconnect:
            pass
        finally:
            bridges.discard(ws)

    return app


def create_default_app() -> FastAPI:
    settings = Settings()
    settings.check_bind()
    service = CastService(
        build_adapter(settings),
        app_id=settings.cast_app_id,
        op_timeout=settings.cast_op_timeout,
        discovery_timeout=settings.cast_discovery_timeout,
    )
    return create_app(service, settings)
