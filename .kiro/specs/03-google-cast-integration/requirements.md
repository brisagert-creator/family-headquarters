# Spec 03: Google Cast Integration. Requirements

**R3.1** The Cast Manager shall be the only component that communicates with Cast devices.
**R3.2** The Cast Manager shall expose a local HTTP API: list devices, get device, launch, stop, status, send message, capabilities, health.
**R3.3** The Cast Manager shall use a `CastAdapter` interface with a `simulated` and a `pychromecast` adapter, selected by `FHQ_CAST_ADAPTER`.
**R3.4** Every device and result returned shall include `source: "simulated" | "physical"`.
**R3.5** When launch is requested, the Cast Manager shall launch the receiver using the configured `FHQ_CAST_APP_ID` only, and shall return the real outcome (`launched`, `already_running`, `failed` with reason).
**R3.6** If launch is requested for a device that already runs Family HQ, then the Cast Manager shall return `already_running` and shall not start a second session (idempotent).
**R3.7** When stop is requested for a device with no Family HQ session, the Cast Manager shall return `not_running` without error.
**R3.8** If a device connection drops, then the Cast Manager shall reconnect with bounded retries (max 5, exponential backoff, cap 30 s) and then mark the device `unreachable`.
**R3.9** The Cast Manager shall track per device: connection state, active app, session id, last heartbeat time, and last error.
**R3.10** Every device operation shall time out after a configured bound (default 10 s) and return a structured `timeout` error.
**R3.11** The custom Web Receiver shall render the Family HQ dashboard directly, handle touch input natively, and play audio, and shall not use screen mirroring or video streaming.
**R3.12** The receiver shall report capabilities it can observe (display size, touch support, audio support) over a custom Cast namespace, and the system shall label unobserved capabilities `unknown`.
**R3.13** The configuration shall distinguish `development` (unpublished app ID, registered test devices) from `published` receivers and document the difference.
**R3.14** The system shall not accept arbitrary receiver URLs or app IDs from API callers.
**R3.15** The system shall document Cast limitations (HTTPS receiver hosting, Google infrastructure dependency, developer registration, Nest Hub display constraints).

## Correctness properties (Hypothesis, simulated adapter)
- **P3.1** Device state machine: any sequence of operations leaves each device in a valid state; illegal transitions are rejected with errors, not silent changes (R3.9).
- **P3.2** Launch twice == launch once; stop twice == stop once (R3.6, R3.7).
- **P3.3** Retry count never exceeds the bound; total delay never exceeds the cap sum (R3.8).
- **P3.4** Invalid inputs (bad ids, oversized strings) never reach the adapter (R3.14).
- **P3.5** Adapter exceptions become structured errors; the service stays healthy (R3.10).
