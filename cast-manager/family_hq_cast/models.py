"""Public models. Device network addresses are deliberately absent."""

from __future__ import annotations

import re
from datetime import datetime
from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, Field

Source = Literal["simulated", "physical"]

# Opaque device ids: 3-32 chars of [a-z0-9-]. Physical ids are 12 hex chars derived from a hash.
DEVICE_ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{2,31}$")

# The only message types the service will send to a receiver and wait for a reply.
MESSAGE_TYPES = ("ping", "capabilities", "chime-test", "display-test")

# Relay (spec 03 "Receiver data path"): server -> receivers, and receiver -> server.
PUBLISH_TYPES = frozenset({"snapshot", "chime"})
EVENT_TYPES = frozenset({"hello", "task.set", "food.set", "homework.set", "tutorial.dismiss"})
MAX_RELAY_BYTES = 60_000  # Cast custom messages are limited to 64 KiB
MAX_EVENT_BYTES = 4_000


class DeviceState(StrEnum):
    DISCOVERED = "discovered"
    CONNECTING = "connecting"
    CONNECTED = "connected"
    APP_LAUNCHING = "app_launching"
    APP_RUNNING = "app_running"
    STOPPING = "stopping"
    UNREACHABLE = "unreachable"


ALLOWED_TRANSITIONS: dict[DeviceState, frozenset[DeviceState]] = {
    DeviceState.DISCOVERED: frozenset(
        {DeviceState.CONNECTING, DeviceState.CONNECTED, DeviceState.UNREACHABLE}
    ),
    DeviceState.CONNECTING: frozenset({DeviceState.CONNECTED, DeviceState.UNREACHABLE}),
    DeviceState.CONNECTED: frozenset(
        {
            DeviceState.APP_LAUNCHING,
            DeviceState.APP_RUNNING,
            DeviceState.CONNECTING,
            DeviceState.UNREACHABLE,
        }
    ),
    DeviceState.APP_LAUNCHING: frozenset(
        {DeviceState.APP_RUNNING, DeviceState.CONNECTED, DeviceState.UNREACHABLE}
    ),
    DeviceState.APP_RUNNING: frozenset(
        {DeviceState.STOPPING, DeviceState.CONNECTED, DeviceState.UNREACHABLE}
    ),
    # STOPPING -> APP_RUNNING: a failed stop leaves the app running.
    DeviceState.STOPPING: frozenset(
        {DeviceState.CONNECTED, DeviceState.APP_RUNNING, DeviceState.UNREACHABLE}
    ),
    DeviceState.UNREACHABLE: frozenset(
        {DeviceState.CONNECTING, DeviceState.CONNECTED, DeviceState.DISCOVERED}
    ),
}


class Device(BaseModel):
    id: str
    friendly_name: str
    model: str | None = None
    cast_type: str | None = None
    source: Source
    state: DeviceState = DeviceState.DISCOVERED
    active_app_id: str | None = None
    family_hq_running: bool = False
    session_id: str | None = None
    # Time of the last successful status exchange with the device (not a protocol heartbeat).
    last_heartbeat: datetime | None = None
    last_error: str | None = None
    # Values are "unknown" until the receiver reports them. Never guessed.
    capabilities: dict[str, str] = Field(default_factory=dict)
    # What the display shows, without exposing app ids: our receiver, nothing (idle/home screen),
    # or another app. Keep-alive relaunches only on "none", so it never displaces someone's app.
    active_app: Literal["family_hq", "none", "other", "unknown"] = "unknown"


class LaunchResult(BaseModel):
    device_id: str
    source: Source
    outcome: Literal["launched", "already_running", "failed"]
    reason: str | None = None
    message: str | None = None
    state: DeviceState


class StopResult(BaseModel):
    device_id: str
    source: Source
    outcome: Literal["stopped", "not_running", "failed"]
    reason: str | None = None
    message: str | None = None
    state: DeviceState


class ReconnectResult(BaseModel):
    device_id: str
    source: Source
    outcome: Literal["connected", "failed"]
    attempts: int
    reason: str | None = None
    state: DeviceState


class MessageResult(BaseModel):
    device_id: str
    source: Source
    type: str
    acknowledged: bool
    reply: dict | None = None
    # Always "unverified": an acknowledged chime request does not prove sound was audible.
    audible: Literal["unverified"] = "unverified"
    message: str | None = None
