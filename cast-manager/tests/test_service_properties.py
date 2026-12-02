"""Hypothesis properties P3.1-P3.5 (spec 03). Simulated adapter only."""

from __future__ import annotations

import asyncio

from conftest import make_service
from hypothesis import HealthCheck, given, settings
from hypothesis import strategies as st

from family_hq_cast.adapters.simulated import SimulatedAdapter
from family_hq_cast.errors import CastError
from family_hq_cast.models import DeviceState
from family_hq_cast.service import backoff_delay

SIM_IDS = ["sim-kitchen", "sim-hallway"]
SETTINGS = settings(max_examples=100, deadline=None, suppress_health_check=[HealthCheck.too_slow])

OPS = st.tuples(
    st.sampled_from(
        [
            "discover",
            "launch",
            "stop",
            "reconnect",
            "status",
            "message",
            "drop",
            "restore",
            "fail_launch",
            "fail_connect_retryable",
            "fail_connect_fatal",
            "external_app",
        ]
    ),
    st.sampled_from(SIM_IDS),
)


def assert_invariants(svc) -> None:
    for d in svc.list_devices():
        assert isinstance(d.state, DeviceState)
        # running flag, state and session always agree
        assert d.family_hq_running == (d.state is DeviceState.APP_RUNNING)
        if d.state is DeviceState.APP_RUNNING:
            assert d.session_id is not None and d.active_app_id is not None
        if d.state is DeviceState.UNREACHABLE:
            assert not d.family_hq_running and d.session_id is None
        assert d.source == "simulated"


async def apply(svc, adapter, op: str, dev: str) -> None:
    try:
        if op == "discover":
            await svc.discover()
        elif op == "launch":
            await svc.launch(dev)
        elif op == "stop":
            await svc.stop(dev)
        elif op == "reconnect":
            await svc.reconnect(dev)
        elif op == "status":
            await svc.status(dev)
        elif op == "message":
            await svc.send_message(dev, "ping")
        elif op == "drop":
            adapter.set_reachable(dev, False)
        elif op == "restore":
            adapter.set_reachable(dev, True)
        elif op == "fail_launch":
            adapter.fail_next(dev, "launch", CastError("adapter_error", "x", retryable=False))
        elif op == "fail_connect_retryable":
            adapter.fail_next(dev, "connect", CastError("unreachable", "x"), times=2)
        elif op == "fail_connect_fatal":
            adapter.fail_next(dev, "connect", CastError("adapter_error", "x", retryable=False))
        elif op == "external_app":
            adapter._state[dev].app_id = "OTHERAPP"
    except CastError:
        pass  # structured errors are allowed; anything else fails the property


@SETTINGS
@given(st.lists(OPS, max_size=40))
def test_p3_1_any_operation_sequence_keeps_devices_in_valid_states(ops):
    async def go():
        svc, adapter, _ = make_service()
        for op, dev in ops:
            await apply(svc, adapter, op, dev)
            assert_invariants(svc)

    asyncio.run(go())


@SETTINGS
@given(st.integers(min_value=1, max_value=6))
def test_p3_2_launch_and_stop_are_idempotent(n):
    async def go():
        svc, adapter, _ = make_service()
        await svc.discover()
        launches = [(await svc.launch("sim-kitchen")).outcome for _ in range(n)]
        assert launches == ["launched"] + ["already_running"] * (n - 1)
        assert adapter.calls["launch"] == 1
        stops = [(await svc.stop("sim-kitchen")).outcome for _ in range(n)]
        assert stops == ["stopped"] + ["not_running"] * (n - 1)
        assert adapter.calls["stop"] == 1

    asyncio.run(go())


@SETTINGS
@given(
    attempts=st.integers(min_value=1, max_value=6),
    reconnects=st.integers(min_value=1, max_value=6),
    base=st.floats(min_value=0.01, max_value=5, allow_nan=False),
    cap=st.floats(min_value=0.01, max_value=60, allow_nan=False),
)
def test_p3_3_retries_and_delays_are_bounded(attempts, reconnects, base, cap):
    async def go():
        svc, adapter, sleeps = make_service(
            max_attempts=attempts,
            max_reconnect_attempts=reconnects,
            backoff_base=base,
            backoff_cap=cap,
        )
        await svc.discover()
        adapter.set_reachable("sim-kitchen", False)
        r = await svc.launch("sim-kitchen")
        assert r.outcome == "failed"
        assert adapter.calls["connect"] == attempts
        assert len(sleeps.delays) == attempts - 1
        rr = await svc.reconnect("sim-kitchen")
        assert rr.outcome == "failed" and rr.attempts == reconnects
        assert adapter.calls["connect"] == attempts + reconnects
        assert all(0 <= d <= cap + 1e-9 for d in sleeps.delays)
        launch_delays = sleeps.delays[: attempts - 1]
        assert launch_delays == sorted(launch_delays)  # non-decreasing

    asyncio.run(go())


@SETTINGS
@given(st.floats(min_value=0, max_value=1e6, allow_nan=False), st.integers(0, 10_000))
def test_p3_3b_backoff_never_exceeds_cap(cap, attempt):
    assert 0 <= backoff_delay(attempt, 0.5, cap) <= cap


@SETTINGS
@given(
    bad=st.one_of(st.none(), st.integers(), st.binary(max_size=40), st.text(max_size=80)).filter(
        lambda v: v not in SIM_IDS
    )
)
def test_p3_4_invalid_ids_never_reach_the_adapter(bad):
    async def go():
        svc, adapter, _ = make_service()
        await svc.discover()
        before = dict(adapter.calls)
        for call in (
            svc.launch,
            svc.stop,
            svc.status,
            svc.reconnect,
            lambda d: svc.send_message(d, "ping"),
        ):
            try:
                await call(bad)
            except CastError as e:
                assert e.code in ("invalid_input", "not_found")
            else:  # pragma: no cover
                raise AssertionError("invalid id was accepted")
        assert dict(adapter.calls) == before

    asyncio.run(go())


class RaisingAdapter(SimulatedAdapter):
    """Raises arbitrary non-CastError exceptions, as a buggy library might."""

    def __init__(self, exc: Exception) -> None:
        super().__init__()
        self.exc = exc
        self.broken = False

    def _maybe(self) -> None:
        if self.broken:
            raise self.exc

    async def connect(self, device_id):
        self._maybe()
        await super().connect(device_id)

    async def get_status(self, device_id):
        self._maybe()
        return await super().get_status(device_id)

    async def launch(self, device_id, app_id):
        self._maybe()
        return await super().launch(device_id, app_id)

    async def stop(self, device_id):
        self._maybe()
        await super().stop(device_id)


EXCEPTIONS = st.sampled_from(
    [
        RuntimeError("peer 192.168.4.4 reset"),
        ValueError("serial XYZ789"),
        KeyError("token-secret"),
        OSError("connect to 10.0.0.9 failed"),
    ]
)


@SETTINGS
@given(EXCEPTIONS)
def test_p3_5_adapter_exceptions_become_structured_errors_and_service_recovers(exc):
    async def go():
        adapter = RaisingAdapter(exc)
        svc, _, _ = make_service(adapter)
        await svc.discover()
        adapter.broken = True
        for call in (svc.launch, svc.stop, svc.status, svc.reconnect):
            try:
                result = await call("sim-kitchen")
            except CastError as e:
                text = e.message
            else:
                text = getattr(result, "message", None) or ""
            for leak in ("192.168", "XYZ789", "token-secret", "10.0.0.9"):
                assert leak not in text
            assert_invariants(svc)
        adapter.broken = False
        await svc.reconnect("sim-kitchen")
        r = await svc.launch("sim-kitchen")
        assert r.outcome in ("launched", "already_running")
        assert_invariants(svc)

    asyncio.run(go())
