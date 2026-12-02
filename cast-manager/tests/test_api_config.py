from __future__ import annotations

import pytest
from conftest import APP_ID, make_service
from fastapi.testclient import TestClient

from family_hq_cast.api import create_app
from family_hq_cast.config import Settings


def client() -> TestClient:
    svc, _, _ = make_service()
    settings = Settings(
        _env_file=None, cast_app_id=APP_ID, receiver_url="https://example.invalid/r/"
    )
    return TestClient(create_app(svc, settings))


def test_health_exposes_no_secrets_or_addresses():
    c = client()
    body = c.get("/health").json()
    assert body["status"] == "ok" and body["app_id_configured"] is True
    assert body["source"] == "simulated"
    assert APP_ID not in c.get("/health").text
    assert "example.invalid" not in c.get("/health").text


def test_device_flow_and_labels():
    c = client()
    devices = c.post("/devices/discover").json()
    assert len(devices) == 2 and {d["source"] for d in devices} == {"simulated"}
    assert not any(k in d for d in devices for k in ("host", "ip", "address", "uuid", "serial"))
    r = c.post("/devices/sim-kitchen/launch").json()
    assert r["outcome"] == "launched" and r["source"] == "simulated"
    assert c.post("/devices/sim-kitchen/launch").json()["outcome"] == "already_running"
    m = c.post("/devices/sim-kitchen/messages/chime-test").json()
    assert m["acknowledged"] is True and m["audible"] == "unverified"
    assert c.post("/devices/sim-kitchen/stop").json()["outcome"] == "stopped"


def test_structured_errors():
    c = client()
    c.post("/devices/discover")
    r = c.post("/devices/NOT_VALID/launch")
    assert r.status_code == 422 and r.json()["error"]["code"] == "invalid_input"
    r = c.post("/devices/sim-nothing/launch")
    assert r.status_code == 404 and r.json()["error"]["retryable"] is False
    r = c.post("/devices/sim-kitchen/messages/open-url")
    assert r.status_code == 422
    r = c.post("/devices/sim-kitchen/messages/ping")
    assert r.status_code == 409 and r.json()["error"]["code"] == "not_running"


def test_non_loopback_bind_needs_explicit_opt_in():
    with pytest.raises(ValueError):
        Settings(_env_file=None, cast_manager_url="http://0.0.0.0:8765").check_bind()
    Settings(
        _env_file=None, cast_manager_url="http://0.0.0.0:8765", cast_allow_lan=True
    ).check_bind()
    Settings(_env_file=None).check_bind()


def test_receiver_url_must_be_https_and_blank_values_are_none():
    with pytest.raises(ValueError):
        Settings(_env_file=None, receiver_url="http://example.invalid/")
    s = Settings(_env_file=None, cast_app_id="  ", receiver_url="")
    assert s.cast_app_id is None and s.receiver_url is None
