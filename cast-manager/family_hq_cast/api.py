"""Local HTTP API. Binds to loopback by default (see config.Settings.check_bind)."""

from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from . import __version__
from .adapters.base import CastAdapter
from .adapters.simulated import SimulatedAdapter
from .config import Settings
from .errors import CastError
from .models import Device, LaunchResult, MessageResult, ReconnectResult, StopResult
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

    @asynccontextmanager
    async def lifespan(_: FastAPI):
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
