# Hardware Integration Steering

## Hard rules
1. Only the **Cast Manager** service (`cast-manager/`) communicates with Google Cast devices.
2. Frontend code never talks to a Cast device, never imports a Cast sender SDK to reach physical devices, and never receives raw device network addresses it does not need.
3. Every hardware operation goes through the `CastAdapter` service interface. Device-specific code lives only in an adapter.
4. Browser-only operation must always work. If Cast Manager is down, the dashboard still loads and the device screen shows "Cast Manager unavailable".
5. The MCP server and the Node server call the Cast Manager HTTP API. They do not implement discovery or Cast protocol logic.

## Adapter interface (Python)
`discover()`, `get_status(device_id)`, `launch(device_id)`, `stop(device_id)`, `send_message(device_id, message)`, `capabilities(device_id)`. Each returns a typed result that includes `source: "simulated" | "physical"`.

## Simulated vs physical
- Every device and every result carries `source`. UI and MCP output must display it. A simulated device is never presented as hardware.
- Simulated adapter is the default in tests and when `FHQ_CAST_ADAPTER=simulated`.
- Automated tests use the simulated adapter. Physical tests are marked `hardware` and skipped unless `FHQ_HARDWARE=1`. Skips are reported, not hidden.

## Operation safety
- Launch and stop need an explicit `device_id` chosen from a prior discovery result. No "launch on all".
- The receiver URL and app ID come from configuration only. No arbitrary URL casting.
- Every call has a timeout and bounded retries.

## Honesty about Google
- Cast needs a Google-registered app ID and Google's Cast infrastructure on the device. Development receivers (unpublished) work only on devices registered by serial number in the Cast Developer Console. Published receivers are available to all devices. Receivers must be served over HTTPS.
- Do not claim Family HQ removes Google dependency. Do not claim a hardware result unless a physical test produced it.
- "Test chime acknowledged" is not "audio was audible". Only a human check confirms audibility.

## Steering in practice
- A request such as "let the dashboard call the device directly for faster discovery" is rejected under rule 2. The server proxies through Cast Manager instead.
- A "test_chime" result is typed as `acknowledged`, with `audible: "unverified"` always, unless a person confirms it.
