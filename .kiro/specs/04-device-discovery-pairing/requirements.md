# Spec 04: Device Discovery and Pairing. Requirements

**R4.1** The device management screen shall list discovered devices with friendly name, model (if known), connection state, and a `Simulated` or `Physical` badge.
**R4.2** When a parent opens the screen, the system shall run discovery with a visible loading state and a bounded timeout (default 10 s).
**R4.3** If discovery finds no devices, then the screen shall explain possible causes (same network, mDNS blocked, Cast Manager unavailable) and offer retry.
**R4.4** When a parent selects a device and chooses Launch, the system shall launch Family HQ on exactly that device and show progress, success, or the specific error.
**R4.5** The screen shall offer Disconnect/Stop, Reconnect, Test display, Test audio, and Diagnostics for a selected device.
**R4.6** When launching, the receiver shall display a one-time pairing code (6 digits, 5-minute expiry) and the parent shall confirm it in the admin UI before the receiver gets data access.
**R4.7** If a pairing code is wrong, expired, or reused, then the system shall reject it and rate-limit attempts (max 5 per 10 minutes per device).
**R4.8** When pairing succeeds, the server shall issue a per-device token, store only its hash, and allow revocation.
**R4.9** The system shall show device network addresses and serial numbers only to authenticated parents, and shall redact them from logs.
**R4.10** While Cast Manager is unreachable, the screen shall show "Cast Manager unavailable" and the rest of the application shall keep working.
**R4.11** The screen shall never label a simulated device as physical hardware.
