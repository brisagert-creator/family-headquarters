from __future__ import annotations

import os

import pytest

from family_hq_cast.adapters.simulated import SimulatedAdapter
from family_hq_cast.service import CastService

APP_ID = "TESTAPP1"


def pytest_collection_modifyitems(config: pytest.Config, items: list[pytest.Item]) -> None:
    """Hardware tests run only with FHQ_HARDWARE=1. Skips are reported (-rs), never hidden."""
    if os.environ.get("FHQ_HARDWARE") == "1":
        return
    skip = pytest.mark.skip(reason="hardware test: set FHQ_HARDWARE=1 with a physical device")
    for item in items:
        if "hardware" in item.keywords:
            item.add_marker(skip)


class Sleeps:
    """Records backoff delays instead of waiting."""

    def __init__(self) -> None:
        self.delays: list[float] = []

    async def __call__(self, seconds: float) -> None:
        self.delays.append(seconds)


def make_service(
    adapter: SimulatedAdapter | None = None, *, app_id: str | None = APP_ID, **kwargs
) -> tuple[CastService, SimulatedAdapter, Sleeps]:
    adapter = adapter or SimulatedAdapter()
    sleeps = Sleeps()
    kwargs.setdefault("sleep", sleeps)
    svc = CastService(adapter, app_id=app_id, **kwargs)
    return svc, adapter, sleeps
