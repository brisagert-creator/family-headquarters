"""The only interface the rest of Family HQ uses to reach hardware."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any, Protocol

from ..models import Source

# (device_id, message) for messages the receiver sends on its own (not replies).
EventListener = Callable[[str, dict[str, Any]], None]


@dataclass(frozen=True)
class DiscoveredDevice:
    id: str
    friendly_name: str
    model: str | None = None
    cast_type: str | None = None
    capabilities: dict[str, str] = field(default_factory=dict)


@dataclass(frozen=True)
class AdapterStatus:
    reachable: bool
    app_id: str | None = None
    session_id: str | None = None
    # True when the device reports no app or its idle/backdrop screen. None = adapter can't tell.
    idle: bool | None = None


class CastAdapter(Protocol):
    source: Source

    async def discover(self, timeout: float) -> list[DiscoveredDevice]: ...
    async def connect(self, device_id: str) -> None: ...
    async def get_status(self, device_id: str) -> AdapterStatus: ...
    async def launch(self, device_id: str, app_id: str) -> str | None:
        """Launch the app. Returns the session id if known."""
        ...

    async def stop(self, device_id: str) -> None: ...
    async def send_message(
        self, device_id: str, payload: dict[str, Any], timeout: float
    ) -> dict[str, Any] | None:
        """Send a JSON message on the Family HQ namespace. Returns the receiver's reply, if any."""
        ...

    async def post(self, device_id: str, payload: dict[str, Any]) -> None:
        """Send a JSON message on the Family HQ namespace without waiting for a reply."""
        ...

    def set_event_listener(self, listener: EventListener | None) -> None:
        """Register a callback for receiver-originated messages. May be called from any thread."""
        ...

    async def close(self) -> None: ...
