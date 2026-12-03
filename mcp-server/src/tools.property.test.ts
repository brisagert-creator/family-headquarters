import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { type Backend, ToolError } from './client';
import { redact } from './redact';
import { TOOLS } from './tools';

const DEVICE = {
  id: 'sim-kitchen',
  friendly_name: 'Simulated Kitchen Display',
  model: 'Simulated Nest Hub',
  source: 'simulated',
  state: 'app_running',
  family_hq_running: true,
  last_heartbeat: '2026-12-03T01:39:16.718625Z',
  last_error: 'could not reach 192.168.1.50:8009',
  capabilities: { touch: 'unknown' },
  host: '192.168.1.50',
  uuid: '0c6c2e4f-1111-2222-3333-1234567890ab',
  active_app_id: 'PRIVATE1',
};

/** Fake backend. Records calls so tests can prove invalid input never reaches hardware. */
function fakeBackend(overrides: Partial<Record<string, unknown>> = {}) {
  const calls: string[] = [];
  const b: Backend = {
    async cast(method, path) {
      calls.push(`${method} ${path}`);
      if (path in overrides) {
        const v = overrides[path];
        if (v instanceof Error) throw v;
        return v;
      }
      // Shape of the real Cast Manager /health reply, plus a field that must never leak.
      if (path === '/health')
        return { status: 'ok', version: '0.1.0', adapter: 'simulated', source: 'simulated', app_id_configured: true, app_id: 'SECRETID' };
      if (path === '/devices/discover') return [DEVICE];
      if (path.endsWith('/status')) return DEVICE;
      if (path.endsWith('/launch')) return { device_id: 'sim-kitchen', source: 'simulated', outcome: 'already_running', state: 'app_running' };
      if (path.endsWith('/stop')) return { device_id: 'sim-kitchen', source: 'simulated', outcome: 'stopped' };
      if (path.includes('/messages/')) {
        const type = path.split('/').pop();
        const reply =
          type === 'capabilities'
            ? { type: 'capabilities', capabilities: { receiverVersion: 5, screen: { width: 1280, height: 800 } } }
            : type === 'chime-test'
              ? { type: 'ack', audio: { contextState: 'running', started: true } }
              : { type: 'ack' };
        return { device_id: 'sim-kitchen', source: 'simulated', acknowledged: true, reply };
      }
      throw new ToolError('not_found', 'no route');
    },
    async server(path) {
      calls.push(`SERVER ${path}`);
      if (path === '/api/health') return { status: 'ok', bridge: 'connected' };
      throw new ToolError('http_404', 'not found');
    },
  };
  return { b, calls };
}

const tool = (name: string) => {
  const t = TOOLS.find((x) => x.name === name);
  if (!t) throw new Error(name);
  return t;
};

const ADDRESS = /\b\d{1,3}(\.\d{1,3}){3}\b|[0-9a-f]{8}-[0-9a-f]{4}-|PRIVATE1|SECRETID/i;

describe('MCP tools', () => {
  it('R8.2 exposes exactly the specified tools', () => {
    expect(TOOLS.map((t) => t.name).sort()).toEqual(
      [
        'discover_cast_devices',
        'get_application_health',
        'get_cast_device_status',
        'get_receiver_health',
        'get_scheduler_status',
        'launch_family_hq',
        'run_hardware_smoke_test',
        'stop_family_hq',
        'test_chime',
      ].sort(),
    );
  });

  it('P8.1 arbitrary input never throws; every result is structured', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom(...TOOLS), fc.anything(), async (t, args) => {
        const r = await t.run(args, fakeBackend().b);
        expect(typeof r.ok).toBe('boolean');
        if (!r.ok) expect(typeof r.error.code).toBe('string');
      }),
      { numRuns: 300 },
    );
  });

  it('P8.2 hardware-changing tools reject missing or invalid device ids and never call the backend', async () => {
    const bad = fc.oneof(
      fc.constant(undefined),
      fc.constant({}),
      fc.record({ deviceId: fc.oneof(fc.string(), fc.integer(), fc.constant('all'), fc.constant('*'), fc.constant('../x')) }),
      fc.record({ deviceId: fc.constant('sim-kitchen'), url: fc.webUrl() }),
      fc.record({ deviceId: fc.constant('sim-kitchen'), appId: fc.string() }),
    );
    await fc.assert(
      fc.asyncProperty(fc.constantFrom(...TOOLS.filter((t) => t.changesHardware)), bad, async (t, args) => {
        fc.pre(!(typeof args === 'object' && args && 'deviceId' in args && /^[a-z0-9][a-z0-9-]{2,31}$/.test(String(args.deviceId)) && Object.keys(args).length === 1));
        const { b, calls } = fakeBackend();
        const r = await t.run(args, b);
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error.code).toBe('invalid_input');
        expect(calls).toEqual([]);
      }),
      { numRuns: 300 },
    );
  });

  it('P8.3 no tool output contains addresses, UUIDs, or other app ids', async () => {
    for (const t of TOOLS) {
      const r = await t.run(t.input.shape && 'deviceId' in t.input.shape ? { deviceId: 'sim-kitchen' } : {}, fakeBackend().b);
      expect(JSON.stringify(r)).not.toMatch(ADDRESS);
    }
  });

  it('P8.3b redaction keeps timestamps intact and strips addresses inside text', () => {
    fc.assert(
      fc.property(fc.ipV4(), fc.uuid(), fc.date({ noInvalidDate: true }), (ip, uuid, date) => {
        const iso = date.toISOString();
        const out = JSON.stringify(redact({ note: `peer ${ip} id ${uuid}`, at: iso }));
        expect(out).not.toContain(ip);
        expect(out).not.toContain(uuid);
        expect(out).toContain(iso);
      }),
    );
  });

  it('P8.4 device-related results always carry source', async () => {
    for (const name of ['get_cast_device_status', 'test_chime', 'get_receiver_health', 'run_hardware_smoke_test']) {
      const r = await tool(name).run({ deviceId: 'sim-kitchen' }, fakeBackend().b);
      expect(r.ok && r.data['source']).toBe('simulated');
    }
    const d = await tool('discover_cast_devices').run({}, fakeBackend().b);
    expect(d.ok && (d.data['devices'] as { source: string }[]).every((x) => x.source === 'simulated')).toBe(true);
  });

  it('R8.9 test_chime never claims audibility', async () => {
    const r = await tool('test_chime').run({ deviceId: 'sim-kitchen' }, fakeBackend().b);
    expect(r.ok && r.data).toMatchObject({ acknowledged: true, audible: 'unverified', audioContextState: 'running' });
  });

  it('R8.10 smoke test reports each check separately and needs a human for display and audio', async () => {
    const r = await tool('run_hardware_smoke_test').run({ deviceId: 'sim-kitchen', includeAudio: true }, fakeBackend().b);
    if (!r.ok) throw new Error(JSON.stringify(r));
    const checks = r.data['checks'] as { name: string; result: string }[];
    const by = Object.fromEntries(checks.map((c) => [c.name, c.result]));
    expect(by).toMatchObject({
      cast_manager_reachable: 'passed',
      device_reachable: 'passed',
      family_hq_running: 'passed',
      receiver_round_trip: 'passed',
      relay_connected: 'passed',
      display_test: 'needs_human_verification',
      audio_test: 'needs_human_verification',
    });
    expect(by['stop']).toBeUndefined(); // stopAfter defaults to false
  });

  it('smoke test without includeAudio plays nothing', async () => {
    const { b, calls } = fakeBackend();
    await tool('run_hardware_smoke_test').run({ deviceId: 'sim-kitchen' }, b);
    expect(calls.some((c) => c.includes('chime-test'))).toBe(false);
  });

  it('smoke test stops at the first blocking failure and reports it', async () => {
    const { b } = fakeBackend({ '/health': new ToolError('cast_manager_unavailable', 'down', true) });
    const r = await tool('run_hardware_smoke_test').run({ deviceId: 'sim-kitchen' }, b);
    if (!r.ok) throw new Error('expected structured report');
    expect(r.data['checks']).toEqual([
      { name: 'cast_manager_reachable', result: 'failed', detail: 'cast_manager_unavailable: down' },
    ]);
  });

  it('get_application_health does not mistake a different program on the port for Family HQ', async () => {
    const { b } = fakeBackend();
    const foreign: Backend = {
      ...b,
      endpoints: { cast: 'http://127.0.0.1:8765', server: 'http://127.0.0.1:8080' },
      server: async () => ({ ok: true, db: 'ok' }), // the reply actually observed on port 8080
    };
    const r = await tool('get_application_health').run({}, foreign);
    if (!r.ok) throw new Error('expected a report');
    expect(r.data['server']).toMatchObject({ reachable: false, port: '8080', error: 'unexpected_response' });
    expect(r.data['castManager']).toMatchObject({ reachable: true, port: '8765', adapter: 'simulated' });
  });

  it('get_scheduler_status reports honestly that the scheduler is not built yet', async () => {
    const r = await tool('get_scheduler_status').run({}, fakeBackend().b);
    expect(r).toMatchObject({ ok: false, error: { code: 'not_implemented' } });
  });
});
