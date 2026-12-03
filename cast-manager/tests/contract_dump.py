"""Records real Cast Manager HTTP and /bridge replies (simulated adapter) as JSON on stdout.

Used by scripts/contract.test.ts to check that the TypeScript side (server client, MCP tools)
parses what the Python side actually sends. Reads a server snapshot on stdin and publishes it
through /bridge, so the reverse direction is covered too.
"""

from __future__ import annotations

import json
import sys

from fastapi.testclient import TestClient

from family_hq_cast.adapters.simulated import SimulatedAdapter
from family_hq_cast.api import create_app
from family_hq_cast.config import Settings
from family_hq_cast.service import CastService


async def _no_sleep(_seconds: float) -> None:
    return None


def main() -> None:
    messages = json.load(sys.stdin)  # {"snapshot": ..., "chime": ...} built by the TS server
    service = CastService(SimulatedAdapter(), app_id="CONTRACT1", sleep=_no_sleep)
    app = create_app(service, Settings(_env_file=None, cast_app_id="CONTRACT1"))
    out: dict[str, dict] = {}
    with TestClient(app) as c:

        def rec(method: str, path: str) -> None:
            r = c.request(method, path)
            out[f"{method} {path}"] = {"status": r.status_code, "body": r.json()}

        rec("GET", "/health")
        rec("POST", "/devices/discover")
        rec("GET", "/devices")
        rec("POST", "/devices/sim-kitchen/launch")
        rec("GET", "/devices/sim-kitchen/status")
        for msg in ("ping", "capabilities", "chime-test", "display-test"):
            rec("POST", f"/devices/sim-kitchen/messages/{msg}")
        rec("POST", "/devices/sim-kitchen/reconnect")
        rec("POST", "/devices/sim-other/launch")  # 404 error body
        rec("POST", "/devices/NOT_VALID/launch")  # 422 error body
        with c.websocket_connect("/bridge") as ws:
            for kind in ("snapshot", "chime"):
                ws.send_json({"type": "publish", "payload": messages[kind]})
                out[f"WS publish {kind}"] = {"status": 200, "body": ws.receive_json()}
        rec("POST", "/devices/sim-hallway/stop")  # not running
        rec("POST", "/devices/sim-kitchen/stop")  # running -> stopped
    json.dump(out, sys.stdout)


if __name__ == "__main__":
    main()
