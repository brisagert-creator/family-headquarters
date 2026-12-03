/**
 * Cross-language API contract: Python Cast Manager <-> TypeScript server and MCP server.
 * Records real Cast Manager replies (simulated adapter) and serves them back over HTTP, then runs
 * the server's CastManagerClient and every MCP tool against them. Skipped (and reported) when the
 * Cast Manager virtualenv is missing.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { type ChimeMessage, ChimeMessageSchema, MAX_MESSAGE_BYTES, SnapshotSchema } from '@family-hq/shared';
import { ChimeRunner } from '../packages/server/src/chime/runner';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { httpBackend } from '../mcp-server/src/client';
import { TOOLS } from '../mcp-server/src/tools';
import { CastManagerClient, CastManagerError } from '../packages/server/src/cast/castManagerClient';
import { createAppServer } from '../packages/server/src/http/app';
import { makeService } from '../packages/server/src/household/test-util';

const root = join(import.meta.dirname, '..');
const python = join(root, 'cast-manager', '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const haveVenv = existsSync(python);

type Recorded = Record<string, { status: number; body: unknown }>;
let recorded: Recorded = {};
const servers: Server[] = [];
let castUrl = '';
let serverUrl = '';

async function listen(s: Server): Promise<string> {
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  servers.push(s);
  return `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
}

let chime: ChimeMessage | null = null;

beforeAll(async () => {
  if (!haveVenv) return;
  const { service, repo } = makeService();
  const runner = new ChimeRunner(repo, { defaultTimeZone: 'America/Chicago', publish: (m) => (chime = m) });
  runner.preview();
  recorded = JSON.parse(
    execFileSync(python, [join(root, 'cast-manager', 'tests', 'contract_dump.py')], {
      cwd: join(root, 'cast-manager'),
      input: JSON.stringify({ snapshot: service.snapshot(), chime }),
      encoding: 'utf8',
    }),
  ) as Recorded;
  // Replay server: answers each request with the reply the real Cast Manager gave.
  castUrl = await listen(
    createServer((req, res) => {
      const hit = recorded[`${req.method} ${req.url}`];
      res.setHeader('content-type', 'application/json');
      res.statusCode = hit?.status ?? 404;
      res.end(JSON.stringify(hit?.body ?? { error: { code: 'not_recorded', message: `${req.method} ${req.url}` } }));
    }),
  );
  const app = createAppServer({
    service,
    bridgeStatus: () => 'connected',
    chimes: { runner, controlEnabled: true, allowedOrigins: [] },
  });
  serverUrl = await listen(app.server);
}, 60_000);

afterAll(() => servers.forEach((s) => s.close()));

describe.skipIf(!haveVenv)('contract: Cast Manager <-> server and MCP', () => {
  it('server snapshot is valid, fits in one Cast message, and the real /bridge accepts it', () => {
    expect(SnapshotSchema.safeParse(makeService().service.snapshot()).success).toBe(true);
    expect(JSON.stringify(makeService().service.snapshot()).length).toBeLessThan(MAX_MESSAGE_BYTES);
    expect(recorded['WS publish snapshot']?.body).toEqual({ type: 'published', sent: 1, failed: 0 });
  });

  it('server chime messages are valid and the real /bridge relays them (R5.13)', () => {
    expect(ChimeMessageSchema.safeParse(chime).success).toBe(true);
    expect(recorded['WS publish chime']?.body).toEqual({ type: 'published', sent: 1, failed: 0 });
  });

  it('server CastManagerClient parses every recorded reply', async () => {
    const c = new CastManagerClient(castUrl, 5000);
    const devices = await c.listDevices();
    expect(devices.map((d) => d.source)).toEqual(['simulated', 'simulated']);
    expect((await c.discover()).length).toBe(2);
    expect((await c.status('sim-kitchen')).family_hq_running).toBe(true);
    expect((await c.action('sim-kitchen', 'launch')).outcome).toBe('launched');
    expect((await c.action('sim-kitchen', 'reconnect')).outcome).toBe('connected');
    expect(await c.action('sim-kitchen', 'chime-test')).toMatchObject({ outcome: 'acknowledged', audible: 'unverified' });
    expect((await c.action('sim-kitchen', 'display-test')).acknowledged).toBe(true);
    expect((await c.action('sim-hallway', 'stop')).outcome).toBe('not_running');
    expect((await c.action('sim-kitchen', 'stop')).outcome).toBe('stopped');
  });

  it('Cast Manager error bodies keep their code and status through the server client', async () => {
    const c = new CastManagerClient(castUrl, 5000);
    for (const [id, code, status] of [['sim-other', 'not_found', 404], ['NOT_VALID', 'invalid_input', 422]] as const) {
      const err = await c.action(id, 'launch').catch((e: unknown) => e);
      expect(err).toBeInstanceOf(CastManagerError);
      expect(err).toMatchObject({ code, status });
    }
  });

  it('every MCP tool parses the real replies (no schema drift)', async () => {
    const backend = httpBackend(castUrl, serverUrl);
    for (const t of TOOLS) {
      const args = 'deviceId' in t.input.shape ? { deviceId: 'sim-kitchen' } : {};
      const r = await t.run(args, backend);
      expect(r, t.name).toMatchObject({ ok: true });
      if (t.name === 'get_scheduler_status') {
        expect(r).toMatchObject({ data: { scheduler: { enabled: false, timeZone: 'America/Chicago' } } });
      }
    }
    const health = await TOOLS.find((t) => t.name === 'get_application_health')?.run({}, backend);
    expect(health).toMatchObject({ ok: true, data: { castManager: { reachable: true }, server: { reachable: true } } });
  });
});

describe.skipIf(haveVenv)('contract: skipped', () => {
  it.skip('Cast Manager virtualenv not found; contract checks did not run', () => {});
});
