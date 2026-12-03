import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { ChimeMessage } from '@family-hq/shared';
import { CastBridge } from './cast/bridge';
import { CastManagerClient } from './cast/castManagerClient';
import { ChimeRunner } from './chime/runner';
import { loadConfig } from './config';
import { HouseholdRepo } from './db/householdRepo';
import { migrate, openDatabase } from './db/migrate';
import { migrations } from './db/migrations';
import { HouseholdService } from './household/service';
import { createAppServer } from './http/app';

const config = loadConfig();
const dbPath = resolve(config.FHQ_DB_PATH);
mkdirSync(dirname(dbPath), { recursive: true });
const db = openDatabase(dbPath);
const applied = migrate(db, migrations);
if (applied.length) console.log(`Applied migrations: ${applied.join(', ')}`);

const repo = new HouseholdRepo(db);
const service = new HouseholdService(repo, {
  timeZone: config.FHQ_TIMEZONE,
  householdName: config.FHQ_HOUSEHOLD_NAME,
});
if (repo.isEmpty()) {
  service.seedDemo();
  console.log('Empty database: seeded the fictional demo household.');
}

const bridge = config.FHQ_CAST_BRIDGE
  ? new CastBridge(
      service,
      `${config.FHQ_CAST_MANAGER_URL.replace(/^http/, 'ws').replace(/\/$/, '')}/bridge`,
      (m) => console.log(m),
    )
  : null;

// Chimes go to browser dashboards and, through the Cast Manager, to receivers (spec 05, R5.13).
let broadcast: (msg: ChimeMessage) => void = () => {};
const chimes = new ChimeRunner(repo, {
  defaultTimeZone: config.FHQ_TIMEZONE,
  publish: (msg) => {
    broadcast(msg);
    const relayed = bridge?.publish(msg) ?? false;
    console.log(`Chime ${msg.preview ? 'preview' : msg.slotId}: sent to browsers${relayed ? ' and displays' : ' (no display relay)'}`);
  },
});

const allowedOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173'];
// No parent auth yet (spec 07): hardware and settings control only while bound to loopback.
const controlEnabled = !config.FHQ_ALLOW_LAN;
const app = createAppServer({
  service,
  webDist: config.FHQ_WEB_DIST,
  allowedOrigins,
  bridgeStatus: () => bridge?.state ?? 'disabled',
  devices: { client: new CastManagerClient(config.FHQ_CAST_MANAGER_URL), enabled: controlEnabled, allowedOrigins },
  chimes: { runner: chimes, controlEnabled, allowedOrigins },
});
broadcast = app.broadcast;

app.server.listen(config.FHQ_PORT, config.FHQ_HOST, () => {
  console.log(`Family HQ server on http://${config.FHQ_HOST}:${config.FHQ_PORT}`);
  bridge?.start();
  chimes.start();
});

const shutdown = () => {
  chimes.stop();
  bridge?.stop();
  app.server.close(() => db.close());
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
