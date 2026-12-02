"""Physical-device tests. Skipped unless FHQ_HARDWARE=1 (see tests/conftest.py).

Run only with a real Cast device on the same network:
  $env:FHQ_HARDWARE = "1"; $env:FHQ_TEST_DEVICE_NAME = "<friendly name>"
  npm run test:cast
Results from this file are the only ones that may be recorded as "physical".
"""

from __future__ import annotations

import asyncio
import os

import pytest

from family_hq_cast.adapters.pychromecast_adapter import PyChromecastAdapter
from family_hq_cast.config import Settings
from family_hq_cast.service import CastService

pytestmark = pytest.mark.hardware


def _service() -> CastService:
    s = Settings()
    assert s.cast_app_id, "FHQ_CAST_APP_ID must be set in .env"
    return CastService(
        PyChromecastAdapter(), app_id=s.cast_app_id, op_timeout=20, discovery_timeout=8
    )


def _named(devices):
    name = os.environ.get("FHQ_TEST_DEVICE_NAME", "")
    match = [d for d in devices if d.friendly_name == name]
    assert match, "FHQ_TEST_DEVICE_NAME did not match any discovered device"
    return match[0]


def test_discovery_finds_the_named_device_as_physical():
    async def go():
        svc = _service()
        try:
            dev = _named(await svc.discover())
            assert dev.source == "physical"
        finally:
            await svc.close()

    asyncio.run(go())


def test_launch_status_stop_round_trip():
    async def go():
        svc = _service()
        try:
            dev = _named(await svc.discover())
            launched = await svc.launch(dev.id)
            assert launched.outcome in ("launched", "already_running"), launched
            assert (await svc.status(dev.id)).family_hq_running
            stopped = await svc.stop(dev.id)
            assert stopped.outcome == "stopped", stopped
        finally:
            await svc.close()

    asyncio.run(go())
