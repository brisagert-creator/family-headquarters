import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import { CastManagerClient } from '../cast/castManagerClient';
import { makeService } from '../household/test-util';
import { createAppServer } from './app';

const closers: (() => void)[] = [];
afterEach(() => {
  while (closers.length) closers.pop()?.();
});

async function listen(server: Server): Promise<number> {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  closers.push(() => server.close());
  return (server.address() as AddressInfo).port;
}

/** Fake Cast Manager that leaks private-looking fields; the server must strip them. */
async function fakeCastManager(extra: Record<string, unknown> = {}): Promise<string> {
  const device = {
    id: 'sim-kitchen',
    friendly_name: 'Simulated Kitchen Display',
    model: 'Simulated Nest Hub',
    source: 'simulated',
    state: 'connected',
    family_hq_running: false,
    last_heartbeat: null,
    last_error: null,
    capabilities: { touch: 'unknown' },
    active_app_id: 'PRIVATEAPP',
    session_id: 'secret-session',
    host: '192.168.1.23',
    uuid: '0c6c2e4f-aaaa-bbbb-cccc-1234567890ab',
    ...extra,
  };
  const server = createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    if (req.url === '/devices' || req.url === '/devices/discover') return res.end(JSON.stringify([device]));
    if (req.url === '/devices/sim-kitchen/launch')
      return res.end(JSON.stringify({ device_id: 'sim-kitchen', source: 'simulated', outcome: 'launched', reason: null, message: null, state: 'app_running' }));
    if (req.url === '/devices/sim-kitchen/messages/chime-test')
      return res.end(JSON.stringify({ device_id: 'sim-kitchen', source: 'simulated', type: 'chime-test', acknowledged: true, reply: { audio: { contextState: 'running', started: true } }, audible: 'unverified', message: null }));
    res.statusCode = 404;
    res.end(JSON.stringify({ error: { code: 'not_found', message: 'Unknown device. Run discovery first.', retryable: false } }));
  });
  return `http://127.0.0.1:${await listen(server)}`;
}

async function appWith(castUrl: string, enabled = true): Promise<string> {
  const { service } = makeService();
  const { server, wss } = createAppServer({
    service,
    devices: { client: new CastManagerClient(castUrl, 2000), enabled, allowedOrigins: [] },
  });
  closers.push(() => wss.close());
  return `http://127.0.0.1:${await listen(server)}`;
}

const PRIVATE = ['192.168', 'PRIVATEAPP', 'secret-session', '0c6c2e4f', 'host', 'uuid', 'active_app_id'];

describe('device routes', () => {
  it('R4.9 / P4.3 device lists never contain addresses, uuids, or other apps, whatever upstream sends', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.dictionary(fc.constantFrom('ip', 'serial', 'mac', 'address', 'cast_info'), fc.string({ maxLength: 20 })),
        async (extra) => {
          const base = await appWith(await fakeCastManager(extra));
          const text = await (await fetch(`${base}/api/devices`)).text();
          for (const p of PRIVATE) expect(text).not.toContain(p);
          for (const k of Object.keys(extra)) expect(text).not.toContain(`"${k}"`);
          expect(JSON.parse(text)[0].source).toBe('simulated');
        },
      ),
      { numRuns: 15 },
    );
  });

  it('launch and chime-test pass through, and chime results never claim audibility', async () => {
    const base = await appWith(await fakeCastManager());
    const launch = await (await fetch(`${base}/api/devices/sim-kitchen/launch`, { method: 'POST' })).json();
    expect(launch).toMatchObject({ outcome: 'launched', state: 'app_running', source: 'simulated' });
    const chime = await (await fetch(`${base}/api/devices/sim-kitchen/chime-test`, { method: 'POST' })).json();
    expect(chime).toMatchObject({ outcome: 'acknowledged', audible: 'unverified', audio_state: 'running' });
  });

  it('upstream structured errors keep their code and status', async () => {
    const base = await appWith(await fakeCastManager());
    const res = await fetch(`${base}/api/devices/sim-other/launch`, { method: 'POST' });
    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe('not_found');
  });

  it('R4.10 Cast Manager down -> 503 cast_manager_unavailable; the dashboard API keeps working', async () => {
    const base = await appWith('http://127.0.0.1:1');
    const res = await fetch(`${base}/api/devices`);
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe('cast_manager_unavailable');
    expect((await fetch(`${base}/api/snapshot`)).status).toBe(200);
  });

  it('rejects malformed ids, unknown actions, foreign origins, and is off when LAN-bound', async () => {
    const cm = await fakeCastManager();
    const base = await appWith(cm);
    expect((await fetch(`${base}/api/devices/BAD_ID/launch`, { method: 'POST' })).status).toBe(422);
    expect((await fetch(`${base}/api/devices/sim-kitchen/open-url`, { method: 'POST' })).status).toBe(404);
    const foreign = await fetch(`${base}/api/devices/sim-kitchen/launch`, {
      method: 'POST',
      headers: { origin: 'https://evil.example' },
    });
    expect(foreign.status).toBe(403);
    const off = await appWith(cm, false);
    const r = await fetch(`${off}/api/devices`);
    expect(r.status).toBe(403);
    expect((await r.json()).error.code).toBe('requires_parent_auth');
  });
});
