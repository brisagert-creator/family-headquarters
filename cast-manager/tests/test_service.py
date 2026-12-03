"""Deterministic examples for spec 03 requirements (simulated adapter only)."""

from __future__ import annotations

import asyncio

import pytest
from conftest import APP_ID, make_service

from family_hq_cast.adapters.simulated import SimulatedAdapter
from family_hq_cast.errors import CastError
from family_hq_cast.models import DeviceState


async def discovered(**kw):
    svc, adapter, sleeps = make_service(**kw)
    await svc.discover()
    return svc, adapter, sleeps


def run(coro):
    return asyncio.run(coro)


def test_r3_4_discovery_labels_every_device_simulated():
    async def go():
        svc, _, _ = await discovered()
        devices = svc.list_devices()
        assert len(devices) == 2
        assert {d.source for d in devices} == {"simulated"}
        assert all(d.friendly_name.startswith("Simulated") for d in devices)
        assert all(d.capabilities["touch"] == "unknown" for d in devices)

    run(go())


def test_r3_5_launch_reports_real_outcome():
    async def go():
        svc, _, _ = await discovered()
        r = await svc.launch("sim-kitchen")
        assert r.outcome == "launched" and r.state is DeviceState.APP_RUNNING
        d = svc.get_device("sim-kitchen")
        assert d.family_hq_running and d.session_id and d.last_heartbeat is not None

    run(go())


def test_r3_6_launch_twice_does_not_start_second_session():
    async def go():
        svc, adapter, _ = await discovered()
        first = await svc.launch("sim-kitchen")
        second = await svc.launch("sim-kitchen")
        assert (first.outcome, second.outcome) == ("launched", "already_running")
        assert adapter.calls["launch"] == 1

    run(go())


def test_r3_7_stop_without_session_is_not_running_not_error():
    async def go():
        svc, _, _ = await discovered()
        assert (await svc.stop("sim-kitchen")).outcome == "not_running"
        await svc.launch("sim-kitchen")
        assert (await svc.stop("sim-kitchen")).outcome == "stopped"
        assert (await svc.stop("sim-kitchen")).outcome == "not_running"

    run(go())


def test_r3_8_unreachable_device_retries_are_bounded_then_marked_unreachable():
    async def go():
        svc, adapter, sleeps = await discovered(max_attempts=3)
        adapter.set_reachable("sim-kitchen", False)
        r = await svc.launch("sim-kitchen")
        assert r.outcome == "failed" and r.reason == "unreachable"
        assert r.state is DeviceState.UNREACHABLE
        assert adapter.calls["connect"] == 3
        assert sleeps.delays == [0.5, 1.0]
        assert adapter.calls["launch"] == 0

    run(go())


def test_r3_8_reconnect_recovers_when_device_returns():
    async def go():
        svc, adapter, _ = await discovered()
        adapter.set_reachable("sim-kitchen", False)
        await svc.status("sim-kitchen")
        assert svc.get_device("sim-kitchen").state is DeviceState.UNREACHABLE
        adapter.set_reachable("sim-kitchen", True)
        r = await svc.reconnect("sim-kitchen")
        assert r.outcome == "connected" and r.state is DeviceState.CONNECTED

    run(go())


def test_r3_8_reconnect_gives_up_after_bound():
    async def go():
        svc, adapter, _ = await discovered(max_reconnect_attempts=4)
        adapter.set_reachable("sim-kitchen", False)
        await svc.status("sim-kitchen")
        r = await svc.reconnect("sim-kitchen")
        assert (r.outcome, r.attempts) == ("failed", 4)
        assert adapter.calls["connect"] == 4

    run(go())


def test_r3_10_slow_adapter_call_times_out_with_structured_result():
    class Slow(SimulatedAdapter):
        async def launch(self, device_id, app_id):
            await asyncio.sleep(5)

    async def go():
        svc, _, _ = make_service(Slow(), op_timeout=0.05, max_attempts=2)
        await svc.discover()
        r = await svc.launch("sim-kitchen")
        assert r.outcome == "failed" and r.reason == "timeout"

    run(go())


def test_adapter_exception_text_is_not_leaked():
    class Boom(SimulatedAdapter):
        async def launch(self, device_id, app_id):
            raise RuntimeError("could not reach 192.168.1.50:8009 serial ABC123")

    async def go():
        svc, _, _ = make_service(Boom())
        await svc.discover()
        r = await svc.launch("sim-kitchen")
        assert r.outcome == "failed" and r.reason == "adapter_error"
        assert "192.168" not in (r.message or "") and "ABC123" not in (r.message or "")
        assert r.state is DeviceState.CONNECTED  # launch failed after connecting
        # service still works
        assert (await svc.status("sim-kitchen")).state is DeviceState.CONNECTED

    run(go())


def test_r3_14_bad_ids_never_reach_the_adapter():
    async def go():
        svc, adapter, _ = await discovered()
        before = dict(adapter.calls)
        for bad in ["", "A", "x" * 100, "has space", "../etc", "sim_kitchen", None, 7]:
            with pytest.raises(CastError) as e:
                await svc.launch(bad)
            assert e.value.code == "invalid_input"
        with pytest.raises(CastError) as e:
            await svc.launch("sim-unknown")
        assert e.value.code == "not_found"
        assert dict(adapter.calls) == before

    run(go())


def test_launch_without_app_id_is_misconfigured():
    async def go():
        svc, adapter, _ = await discovered(app_id=None)
        with pytest.raises(CastError) as e:
            await svc.launch("sim-kitchen")
        assert e.value.code == "misconfigured"
        assert adapter.calls["launch"] == 0

    run(go())


def test_external_app_change_is_detected_on_refresh():
    async def go():
        svc, adapter, _ = await discovered()
        await svc.launch("sim-kitchen")
        assert (await svc.status("sim-kitchen")).active_app == "family_hq"
        adapter._state["sim-kitchen"].app_id = "OTHERAPP"
        d = await svc.status("sim-kitchen")
        assert d.state is DeviceState.CONNECTED and not d.family_hq_running
        assert d.active_app_id == "OTHERAPP"
        assert d.active_app == "other"
        adapter._state["sim-kitchen"].app_id = None
        assert (await svc.status("sim-kitchen")).active_app == "none"

    run(go())


def test_messages_require_running_receiver_and_never_claim_audibility():
    async def go():
        svc, _, _ = await discovered()
        with pytest.raises(CastError) as e:
            await svc.send_message("sim-kitchen", "chime-test")
        assert e.value.code == "not_running"
        await svc.launch("sim-kitchen")
        r = await svc.send_message("sim-kitchen", "chime-test")
        assert r.acknowledged and r.audible == "unverified" and r.source == "simulated"
        caps = await svc.send_message("sim-kitchen", "capabilities")
        assert caps.acknowledged
        assert svc.get_device("sim-kitchen").capabilities["screen"] == "1024x600"
        with pytest.raises(CastError) as e2:
            await svc.send_message("sim-kitchen", "open-url")
        assert e2.value.code == "invalid_input"

    run(go())


def test_app_id_constant_is_used():
    async def go():
        svc, adapter, _ = await discovered()
        await svc.launch("sim-kitchen")
        assert adapter._state["sim-kitchen"].app_id == APP_ID

    run(go())
