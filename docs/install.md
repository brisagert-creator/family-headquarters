# Install

Two levels:
1. **Browser only**: any computer runs the server; any browser on it (or on your Wi-Fi) shows the dashboard. No Google account or hardware.
2. **Nest Hub**: adds the Cast Manager and a registered Cast receiver so a Google Nest Hub becomes a touch dashboard.

Tested on Windows 11 with Node.js 24.21 and Python 3.14.8, with a Google Nest Hub Max. Other platforms should work but have not been tested. Docker files are not provided yet.

## 1. Browser only
```powershell
git clone <this repository>
cd family-headquarters
npm install
npm run build
Copy-Item .env.example .env
```
Edit `.env`:
- `FHQ_TIMEZONE`: your IANA time zone, for example `America/Chicago`. This sets what "today" is and when chimes play.

Start the server:
```powershell
npm run start:server
```
Open http://127.0.0.1:18080.

**First run**: you see a fictional demo family. Open **⚙️ Settings** on the same computer, create a parent PIN (6 to 12 digits), then choose **Set up your own household**. The PIN can only be created on the computer running Family HQ.

**Other devices on your Wi-Fi** (tablet, phone, old laptop): set in `.env`
```
FHQ_HOST=0.0.0.0
FHQ_ALLOW_LAN=true
```
and open `http://<this computer's name or IP>:18080` on the device. Anyone on your Wi-Fi can then see the dashboard and tick tasks; settings still need the PIN. Traffic is plain HTTP on your network (see [security.md](security.md)).

**Demo without a server**: `npm run dev:web` and open http://localhost:5173/?demo=1.

## 2. Nest Hub

### 2a. Register a Cast receiver (one time, at Google)
1. Sign in to the [Google Cast SDK Developer Console](https://cast.google.com/publish).
2. **Add New Application → Custom Receiver.** Receiver URL: the HTTPS address of the receiver page (2b).
3. **Add New Device**: your Nest Hub's serial number (Google Home app → device → settings → device information, or the label on the device). Unpublished receivers only run on registered devices.
4. Note the **Application ID**.
5. **Restart the Nest Hub** (unplug 10 seconds). It loads its list of registered apps when it boots; without a restart, launches fail with `NOT_FOUND`.

### 2b. Host the receiver page
The receiver must be served over HTTPS. This repo deploys it to GitHub Pages with `.github/workflows/receiver-pages.yml` (on every push to `main` that touches `packages/web` or `packages/shared`):
1. GitHub → repository **Settings → Pages → Source: GitHub Actions**.
2. Push. The receiver is published at `https://<user>.github.io/<repo>/`.

The receiver page contains no household data; it receives everything over the Cast connection.

The same workflow also publishes the browser dashboard in demo mode at `https://<user>.github.io/<repo>/demo/?demo=1`. It uses fictional in-memory data, needs no server, and stores nothing (it is for people without a Nest Hub, such as hackathon judges). It exists only after the workflow has run once with this step.

### 2c. Cast Manager (Python)
Python 3.12 or newer (3.14.8 used in development).
```powershell
python -m venv cast-manager/.venv
cast-manager/.venv/Scripts/python -m pip install -e "cast-manager[dev]"   # macOS/Linux: cast-manager/.venv/bin/python
```
In `.env`:
```
FHQ_CAST_ADAPTER=pychromecast
FHQ_CAST_APP_ID=<your Application ID>
FHQ_RECEIVER_URL=https://<user>.github.io/<repo>/
```
Run (in its own terminal):
```powershell
npm run start:cast
```
Keep `npm run start:server` running too. Then open **📺 Displays** on the dashboard, find your Hub, and tap **Launch Family HQ**.

The PC and the Hub must be on the same network segment, and mDNS must not be blocked (guest networks often block it).

### 2d. Kiro MCP server (optional, for development)
See [mcp.md](mcp.md).

## Configuration reference
| Variable | Default | Used by | Meaning |
|---|---|---|---|
| `FHQ_HOST` | `127.0.0.1` | server | Address to listen on |
| `FHQ_PORT` | `18080` | server, MCP | Server port |
| `FHQ_ALLOW_LAN` | `false` | server | Required to listen beyond this computer |
| `FHQ_DB_PATH` | `./data/family-hq.sqlite` | server | SQLite file |
| `FHQ_TIMEZONE` | `UTC` | server | Household time zone |
| `FHQ_HOUSEHOLD_NAME` | `The Demo Household` | server | Name before setup chooses one |
| `FHQ_TEMPLATES_DIR` | `./templates` | server | Routine template packs |
| `FHQ_WEB_DIST` | `./packages/web/dist` | server | Built dashboard to serve |
| `FHQ_CAST_BRIDGE` | `true` | server | Relay to the Cast Manager |
| `FHQ_CAST_MANAGER_URL` | `http://127.0.0.1:18765` | all | Cast Manager address |
| `FHQ_CAST_ADAPTER` | `simulated` | Cast Manager | `simulated` or `pychromecast` |
| `FHQ_CAST_APP_ID` | (none) | Cast Manager | Your Cast Application ID |
| `FHQ_RECEIVER_URL` | (none) | Cast Manager | HTTPS receiver URL (informational) |
| `FHQ_CAST_ALLOW_LAN` | `false` | Cast Manager | Required to listen beyond this computer |

## Backup and restore
The household lives in one file, `data/family-hq.sqlite`. To back up, stop the server and copy the file (plus any `-wal`/`-shm` files next to it). To restore, stop the server and put the copy back. An in-app backup button is not built yet.

## Updating
`git pull`, `npm install`, `npm run build`, restart. Database migrations run automatically at start; the server refuses to start on a database newer than it understands.
