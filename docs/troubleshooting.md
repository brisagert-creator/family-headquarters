# Troubleshooting

Problems below were all hit during development on a real Nest Hub Max unless marked otherwise.

## Launching on the Nest Hub
| Message | Cause | Fix |
|---|---|---|
| `Device rejected the launch (NOT_FOUND)` | The Hub doesn't know your Application ID. Usually it has not restarted since the receiver was registered, or `FHQ_CAST_APP_ID` has a typo. | Unplug the Hub for 10 seconds. Compare the full ID in `.env` with the Cast Developer Console. Make sure the device and app are in the same console account. |
| `Device rejected the launch (CANCELLED)` | Another sender launched a different app over yours, for example another Cast project still running on your network. | Close the other app and stop whatever server keeps relaunching it, then try again. |
| `NOT_ALLOWED` (not observed) | Device not registered for the unpublished receiver. | Register the serial number in the Cast Developer Console and restart the Hub. |
| "Couldn't reach the display" / `unreachable` | The Hub answers discovery but not the Cast connection. Observed once after the Hub had dropped the receiver overnight. | Unplug the Hub for 10 seconds, then **Search again** on the Displays screen. |
| Hub shows an old version of the receiver | GitHub Pages or the Hub cached the page. | Wait a few minutes after deploying, then Stop and Launch again. The receiver reports its version under Diagnostics. |

## Discovery finds nothing
- PC and Hub on the same network segment? Guest Wi-Fi and some mesh routers block mDNS.
- Cast Manager running with `FHQ_CAST_ADAPTER=pychromecast`? With `simulated` you only see devices labeled *Simulated*.
- Windows firewall prompt for Python dismissed? Allow it on private networks.

## Touch doesn't work on the Hub
The Cast framework adds an invisible `<touch-controls>` overlay for its media player; it captured every touch on the Nest Hub Max. Family HQ hides it in CSS and sets `touchScreenOptimizedApp`. If you build your own receiver page, do both.

## No sound
- **Nest Hub**: check the Hub's own volume. Use **Test audio** on the Displays screen; the result reports the Hub's audio state, but only you can confirm it was audible.
- **Desktop browser**: browsers block sound until the page has been clicked once. Click anywhere on the dashboard (or **Play a preview** on the Chimes screen).
- **Chimes not playing at all**: chimes are off on a fresh install; check quiet hours (default 21:00 to 07:00) and the time zone shown on the Chimes screen.

## Settings
- **"Create the parent PIN on the computer that runs Family HQ"**: by design; first-run setup only works from that computer.
- **"Too many tries"**: 5 wrong PINs within 10 minutes lock sign-in from that device until the window passes.
- **Forgot the PIN** (not built yet): stop the server and remove the `parent_credential` row from the `settings` table in `data/family-hq.sqlite` with any SQLite tool, then start again and create a new one.

## Chimes screen won't save
Fixed in this version: choosing **At set times** used to be impossible because the empty time list was rejected. Reload the page (Ctrl+F5) if you still see a red `customTimes` message.

## Ports already in use
Defaults are 18080 (server) and 18765 (Cast Manager). If something else uses them, change `FHQ_PORT` and `FHQ_CAST_MANAGER_URL` in `.env`.

## Kiro MCP server shows old settings
The MCP server reads `.env` once at start. Reconnecting from the MCP view did not restart it in testing; toggle `"disabled"` to `true` and back to `false` in `.kiro/settings/mcp.json`.
