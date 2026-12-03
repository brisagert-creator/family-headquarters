import type { AddressInfo } from 'node:net';
import type { ChimeMessage } from '@family-hq/shared';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { ChimeRunner } from '../chime/runner';
import { makeService } from '../household/test-util';
import { type AppServer, createAppServer } from './app';

const open: AppServer[] = [];
afterEach(() => {
  for (const a of open.splice(0)) {
    for (const c of a.wss.clients) c.terminate();
    a.server.close();
  }
});

async function start(controlEnabled = true) {
  const { service, repo } = makeService();
  let app: AppServer | null = null;
  const runner = new ChimeRunner(repo, {
    defaultTimeZone: 'America/Chicago',
    publish: (m: ChimeMessage) => app?.broadcast(m),
    now: () => Date.parse('2026-12-02T18:00:00Z'),
  });
  app = createAppServer({ service, chimes: { runner, controlEnabled, allowedOrigins: [] } });
  open.push(app);
  await new Promise<void>((r) => app?.server.listen(0, '127.0.0.1', r));
  return { base: `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`, runner };
}

const put = (base: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${base}/api/chimes/config`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

describe('chime routes', () => {
  it('R5.14 /api/scheduler reports status; chimes start disabled', async () => {
    const { base } = await start();
    const s = await (await fetch(`${base}/api/scheduler`)).json();
    expect(s).toMatchObject({ enabled: false, timeZone: 'America/Chicago', quietHours: { start: '21:00', end: '07:00' } });
    expect(s.duplicatePrevention.catchUpWindowSeconds).toBe(60);
  });

  it('valid config is saved; invalid config gets 422 and keeps the old one (R5.15)', async () => {
    const { base } = await start();
    const cfg = await (await fetch(`${base}/api/chimes/config`)).json();
    const ok = await put(base, { ...cfg, enabled: true, mode: 'half-hour' });
    expect(ok.status).toBe(200);
    const bad = await put(base, { ...cfg, repetitions: 99 });
    expect(bad.status).toBe(422);
    expect((await bad.json()).error.code).toBe('invalid_config');
    expect((await (await fetch(`${base}/api/chimes/config`)).json()).mode).toBe('half-hour');
    const s = await (await fetch(`${base}/api/scheduler`)).json();
    expect(s.next).toMatchObject({ localTime: '12:30' }); // 12:00 in Chicago -> next half hour
  });

  it('malformed or oversized bodies get structured errors', async () => {
    const { base } = await start();
    const r1 = await put(base, '{not json');
    expect(r1.status).toBe(400);
    expect((await r1.json()).error.code).toBe('invalid_json');
    const r2 = await put(base, JSON.stringify({ pad: 'x'.repeat(20_000) }));
    expect(r2.status).toBe(413);
  });

  it('R5.12 preview reaches connected browsers and does not move the cursor', async () => {
    const { base, runner } = await start();
    const ws = new WebSocket(`${base.replace('http', 'ws')}/ws`);
    const got = new Promise<ChimeMessage>((resolve) =>
      ws.on('message', (d) => {
        const m = JSON.parse(d.toString());
        if (m.type === 'chime') resolve(m);
      }),
    );
    await new Promise((r) => ws.on('open', r));
    const before = runner.status().duplicatePrevention.cursor;
    const res = await fetch(`${base}/api/chimes/preview`, { method: 'POST' });
    expect(res.status).toBe(200);
    expect(await got).toMatchObject({ type: 'chime', preview: true, localTime: '12:00' });
    expect(runner.status().duplicatePrevention.cursor).toBe(before);
  });

  it('settings are locked when LAN-bound (no parent auth yet) and reject foreign origins', async () => {
    const off = await start(false);
    expect((await fetch(`${off.base}/api/chimes/config`)).status).toBe(403);
    expect((await fetch(`${off.base}/api/scheduler`)).status).toBe(200); // read-only status stays available
    const on = await start(true);
    const cfg = await (await fetch(`${on.base}/api/chimes/config`)).json();
    expect((await put(on.base, cfg, { origin: 'https://evil.example' })).status).toBe(403);
  });
});
