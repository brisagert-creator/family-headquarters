"""Deterministic fake devices for tests and hardware-free environments.

Everything produced here carries source="simulated". Never present it as hardware.
"""

from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import dataclass
from typing import Any

from ..errors import CastError
from .base import AdapterStatus, DiscoveredDevice, EventListener

_DEVICES = (
    ("sim-kitchen", "Simulated Kitchen Display", "Simulated Nest Hub"),
    ("sim-hallway", "Simulated Hallway Display", "Simulated Nest Hub Max"),
)


@dataclass
class _SimState:
    reachable: bool = True
    connected: bool = False
    app_id: str | None = None
    session_id: str | None = None
    sessions_started: int = 0


class SimulatedAdapter:
    source = "simulated"

    def __init__(self) -> None:
        self._state: dict[str, _SimState] = {d[0]: _SimState() for d in _DEVICES}
        self._faults: dict[tuple[str, str], list[CastError]] = defaultdict(list)
        self.calls: Counter[str] = Counter()
        self.posted: list[tuple[str, dict[str, Any]]] = []
        self._listener: EventListener | None = None

    # ---- test controls -------------------------------------------------
    def fail_next(self, device_id: str, op: str, error: CastError, times: int = 1) -> None:
        self._faults[(device_id, op)].extend([error] * times)

    def fail_always(self, device_id: str, op: str, error: CastError) -> None:
        self._faults[(device_id, op)] = [error] * 1000

    def set_reachable(self, device_id: str, reachable: bool) -> None:
        st = self._state[device_id]
        st.reachable = reachable
        if not reachable:
            st.connected = False

    def _check(self, device_id: str, op: str) -> _SimState:
        self.calls[op] += 1
        st = self._state.get(device_id)
        if st is None:
            raise CastError("not_found", "Unknown device")
        queue = self._faults.get((device_id, op))
        if queue:
            raise queue.pop(0)
        if not st.reachable and op != "get_status":
            raise CastError("unreachable", "Device is not reachable")
        return st

    # ---- adapter interface --------------------------------------------
    async def discover(self, timeout: float) -> list[DiscoveredDevice]:
        self.calls["discover"] += 1
        return [
            DiscoveredDevice(
                id=i,
                friendly_name=n,
                model=m,
                cast_type="simulated",
                capabilities={"display": "unknown", "touch": "unknown", "audio": "unknown"},
            )
            for i, n, m in _DEVICES
            if self._state[i].reachable
        ]

    async def connect(self, device_id: str) -> None:
        st = self._check(device_id, "connect")
        st.connected = True

    async def get_status(self, device_id: str) -> AdapterStatus:
        st = self._check(device_id, "get_status")
        if not st.reachable:
            return AdapterStatus(reachable=False)
        return AdapterStatus(
            reachable=True, app_id=st.app_id, session_id=st.session_id, idle=st.app_id is None
        )

    async def launch(self, device_id: str, app_id: str) -> str | None:
        st = self._check(device_id, "launch")
        st.connected = True
        st.sessions_started += 1
        st.app_id = app_id
        st.session_id = f"sim-session-{st.sessions_started}"
        return st.session_id

    async def stop(self, device_id: str) -> None:
        st = self._check(device_id, "stop")
        st.app_id = None
        st.session_id = None

    async def send_message(
        self, device_id: str, payload: dict[str, Any], timeout: float
    ) -> dict[str, Any] | None:
        st = self._check(device_id, "send_message")
        if st.app_id is None:
            raise CastError("not_running", "Receiver app is not running")
        reply: dict[str, Any] = {"v": 1, "type": "ack", "received": str(payload.get("type"))[:32]}
        if payload.get("type") == "capabilities":
            reply = {
                "v": 1,
                "type": "capabilities",
                "capabilities": {"screen": {"width": 1024, "height": 600}, "simulated": True},
            }
        return reply

    async def post(self, device_id: str, payload: dict[str, Any]) -> None:
        st = self._check(device_id, "post")
        if st.app_id is None:
            raise CastError("not_running", "Receiver app is not running")
        self.posted.append((device_id, payload))

    def set_event_listener(self, listener: EventListener | None) -> None:
        self._listener = listener

    def emit(self, device_id: str, payload: dict[str, Any]) -> None:
        """Test control: pretend the simulated receiver sent a message."""
        if self._listener is not None:
            self._listener(device_id, payload)

    async def close(self) -> None:
        return None
