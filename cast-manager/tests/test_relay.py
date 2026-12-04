"""Relay between the Node server and receivers (spec 03 "Receiver data path"). Simulated only."""

from __future__ import annotations

import asyncio

import pytest
from conftest import APP_ID, make_service
from fastapi.testclient import TestClient
from hypothesis import given, settings
from hypothesis import strategies as st

from family_hq_cast.api import create_app
from family_hq_cast.config import Settings
from family_hq_cast.errors import CastError

SNAPSHOT = {"v": 1, "type": "snapshot", "revision": 1, "members": []}


def test_publish_reaches_only_devices_running_family_hq():
    async def go():
        svc, adapter, _ = make_service()
        await svc.discover()
        assert await svc.publish(SNAPSHOT) == {"sent": 0, "failed": 0}
        await svc.launch("sim-kitchen")
        assert await svc.publish(SNAPSHOT) == {"sent": 1, "failed": 0}
        assert adapter.posted == [("sim-kitchen", SNAPSHOT)]

    asyncio.run(go())


@settings(max_examples=60, deadline=None)
@given(
    st.one_of(
        st.none(),
        st.integers(),
        st.text(max_size=20),
        st.dictionaries(st.text(max_size=8), st.integers(), max_size=4),
        st.fixed_dictionaries(
            {"type": st.text(max_size=12).filter(lambda t: t not in ("snapshot", "chime"))}
        ),
    )
)
def test_publish_rejects_anything_but_allowed_payloads(payload):
    async def go():
        svc, adapter, _ = make_service()
        await svc.discover()
        await svc.launch("sim-kitchen")
        with pytest.raises(CastError) as e:
            await svc.publish(payload)
        assert e.value.code == "invalid_input"
        assert adapter.posted == []

    asyncio.run(go())


def test_publish_rejects_payloads_over_the_cast_limit():
    async def go():
        svc, adapter, _ = make_service()
        await svc.discover()
        await svc.launch("sim-kitchen")
        with pytest.raises(CastError):
            await svc.publish({"type": "snapshot", "pad": "x" * 70_000})
        assert adapter.posted == []

    asyncio.run(go())


def test_receiver_events_are_filtered_and_cleaned():
    async def go():
        svc, adapter, _ = make_service()
        await svc.discover()
        got: list[tuple[str, dict]] = []

        async def sink(device_id, payload):
            got.append((device_id, payload))

        svc.start_events(sink)
        event = {
            "v": 1,
            "type": "task.set",
            "id": "c1",
            "memberId": "m-sam",
            "taskId": "t1",
            "done": True,
        }
        adapter.emit("sim-kitchen", {**event, "requestId": 7, "extra": "dropped"})
        adapter.emit("sim-kitchen", {"type": "open-url", "url": "https://example.invalid"})
        adapter.emit("sim-kitchen", {"type": "hello", "pad": "x" * 5_000})  # oversized
        adapter.emit("sim-unknown", {"v": 1, "type": "hello"})  # unknown device
        adapter.emit("sim-hallway", {"v": 1, "type": "hello"})
        for _ in range(5):
            await asyncio.sleep(0)
        assert got == [("sim-kitchen", event), ("sim-hallway", {"v": 1, "type": "hello"})]

        got.clear()
        food = {"v": 1, "type": "food.set", "id": "f1", "memberId": "m-sam", "group": "veg", "count": 2}
        adapter.emit("sim-kitchen", {**food, "requestId": 3, "note": "dropped"})
        for _ in range(5):
            await asyncio.sleep(0)
        assert got == [("sim-kitchen", food)]

        got.clear()
        hw = {"v": 1, "type": "homework.set", "id": "h1", "homeworkId": "h-demo-1", "done": True}
        adapter.emit("sim-kitchen", {**hw, "requestId": 4})
        for _ in range(5):
            await asyncio.sleep(0)
        assert got == [("sim-kitchen", hw)]

        got.clear()
        tut = {"v": 1, "type": "tutorial.dismiss", "id": "t1"}
        adapter.emit("sim-kitchen", {**tut, "requestId": 5})
        for _ in range(5):
            await asyncio.sleep(0)
        assert got == [("sim-kitchen", tut)]

    asyncio.run(go())


def test_bridge_websocket_round_trip():
    svc, adapter, _ = make_service()
    app = create_app(svc, Settings(_env_file=None, cast_app_id=APP_ID))
    with TestClient(app) as c:
        c.post("/devices/discover")
        c.post("/devices/sim-kitchen/launch")
        with c.websocket_connect("/bridge") as ws:
            ws.send_json({"type": "publish", "payload": SNAPSHOT})
            assert ws.receive_json() == {"type": "published", "sent": 1, "failed": 0}
            ws.send_text("not json")
            assert ws.receive_json()["error"]["code"] == "invalid_input"
            ws.send_json({"type": "launch", "deviceId": "sim-kitchen"})
            assert ws.receive_json()["error"]["code"] == "invalid_input"
            adapter.emit("sim-kitchen", {"v": 1, "type": "hello"})
            assert ws.receive_json() == {
                "type": "receiver",
                "deviceId": "sim-kitchen",
                "payload": {"v": 1, "type": "hello"},
            }
