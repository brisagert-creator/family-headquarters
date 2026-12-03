import { DeviceIdSchema } from '@family-hq/shared';
import { z } from 'zod';
import { type Backend, ToolError } from './client';
import { redact } from './redact';

/** Every tool returns one of these. Tools never throw (R8.3, P8.1). */
export type ToolResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; error: { code: string; message: string; retryable: boolean } };

type Source = 'simulated' | 'physical' | 'unknown';

const DeviceArgs = z.object({ deviceId: DeviceIdSchema }).strict();
const NoArgs = z.object({}).strict();
const SmokeArgs = z
  .object({
    deviceId: DeviceIdSchema,
    includeAudio: z.boolean().default(false),
    stopAfter: z.boolean().default(false),
  })
  .strict();

const DeviceView = z.object({
  id: z.string(),
  friendly_name: z.string(),
  model: z.string().nullable().optional(),
  source: z.enum(['simulated', 'physical']),
  state: z.string(),
  family_hq_running: z.boolean(),
  last_heartbeat: z.string().nullable().optional(),
  last_error: z.string().nullable().optional(),
  capabilities: z.record(z.string(), z.string()).optional(),
});
type DeviceView = z.infer<typeof DeviceView>;

function fail(e: unknown): ToolResult {
  if (e instanceof ToolError) return { ok: false, error: { code: e.code, message: e.message, retryable: e.retryable } };
  if (e instanceof z.ZodError) {
    return {
      ok: false,
      error: { code: 'invalid_input', message: e.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; '), retryable: false },
    };
  }
  return { ok: false, error: { code: 'internal', message: 'Unexpected error', retryable: false } };
}

function ok(data: Record<string, unknown>): ToolResult {
  return { ok: true, data: redact(data) as Record<string, unknown> };
}

async function wrap(fn: () => Promise<Record<string, unknown>>): Promise<ToolResult> {
  try {
    return ok(await fn());
  } catch (e) {
    return fail(e);
  }
}

async function device(b: Backend, id: string): Promise<DeviceView> {
  return DeviceView.parse(await b.cast('GET', `/devices/${id}/status`));
}

export interface ToolDef {
  name: string;
  title: string;
  description: string;
  /** Changes hardware state; requires an explicit deviceId (R8.4). */
  changesHardware: boolean;
  input: z.ZodObject;
  run(args: unknown, b: Backend): Promise<ToolResult>;
}

export const TOOLS: ToolDef[] = [
  {
    name: 'discover_cast_devices',
    title: 'Discover Cast devices',
    description:
      'Search the local network for Cast displays through the Family HQ Cast Manager. Returns opaque device ids, friendly names, models, state, and whether each result is simulated or physical. Read-only.',
    changesHardware: false,
    input: NoArgs,
    run: (args, b) =>
      wrap(async () => {
        NoArgs.parse(args ?? {});
        const list = z.array(DeviceView).parse(await b.cast('POST', '/devices/discover', 30_000));
        return { count: list.length, devices: list, note: 'Use a device id from this list for other tools.' };
      }),
  },
  {
    name: 'get_cast_device_status',
    title: 'Get Cast device status',
    description:
      'Current state of one device: connection state, whether Family HQ is running, last successful contact, last error, and reported capabilities. Read-only.',
    changesHardware: false,
    input: DeviceArgs,
    run: (args, b) =>
      wrap(async () => {
        const { deviceId } = DeviceArgs.parse(args);
        const d = await device(b, deviceId);
        return { source: d.source, device: d };
      }),
  },
  {
    name: 'launch_family_hq',
    title: 'Launch Family HQ',
    description:
      'Launch the configured Family HQ receiver on one explicitly selected device. Replaces whatever app the display is showing. Returns the actual outcome reported by the device.',
    changesHardware: true,
    input: DeviceArgs,
    run: (args, b) =>
      wrap(async () => {
        const { deviceId } = DeviceArgs.parse(args);
        return { result: await b.cast('POST', `/devices/${deviceId}/launch`, 45_000) };
      }),
  },
  {
    name: 'stop_family_hq',
    title: 'Stop Family HQ',
    description: 'Stop the Family HQ receiver session on one explicitly selected device.',
    changesHardware: true,
    input: DeviceArgs,
    run: (args, b) =>
      wrap(async () => {
        const { deviceId } = DeviceArgs.parse(args);
        return { result: await b.cast('POST', `/devices/${deviceId}/stop`, 30_000) };
      }),
  },
  {
    name: 'test_chime',
    title: 'Play a test chime',
    description:
      'Ask the Family HQ receiver on one device to play a short chime. Reports whether the receiver acknowledged and its audio state. It cannot tell whether anyone heard it: audible is always "unverified".',
    changesHardware: true,
    input: DeviceArgs,
    run: (args, b) =>
      wrap(async () => {
        const { deviceId } = DeviceArgs.parse(args);
        const r = z
          .object({
            source: z.enum(['simulated', 'physical']),
            acknowledged: z.boolean(),
            reply: z.object({ audio: z.object({ contextState: z.string(), started: z.boolean() }).partial().optional() }).nullable().optional(),
          })
          .parse(await b.cast('POST', `/devices/${deviceId}/messages/chime-test`));
        return {
          source: r.source,
          acknowledged: r.acknowledged,
          audioContextState: r.reply?.audio?.contextState ?? 'unknown',
          playbackStarted: r.reply?.audio?.started ?? false,
          audible: 'unverified',
          note: 'Only a person near the display can confirm the chime was audible.',
        };
      }),
  },
  {
    name: 'get_receiver_health',
    title: 'Get receiver health',
    description:
      'Diagnostics for the Family HQ receiver on one device: receiver version, connection state, the server-to-Cast-Manager relay (WebSocket) status, last successful contact, and the last recoverable error. Sends one read-only capabilities message to the receiver.',
    changesHardware: false,
    input: DeviceArgs,
    run: (args, b) =>
      wrap(async () => {
        const { deviceId } = DeviceArgs.parse(args);
        const d = await device(b, deviceId);
        let receiver: Record<string, unknown> = { reachable: false, reason: 'Family HQ is not running on this device' };
        if (d.family_hq_running) {
          const m = z
            .object({ acknowledged: z.boolean(), reply: z.object({ capabilities: z.record(z.string(), z.unknown()) }).partial().nullable().optional() })
            .parse(await b.cast('POST', `/devices/${deviceId}/messages/capabilities`));
          receiver = { reachable: m.acknowledged, capabilities: m.reply?.capabilities ?? null };
        }
        const relay = await b.server('/api/health').then(
          (h) => z.object({ bridge: z.string() }).parse(h).bridge,
          () => 'server_unreachable',
        );
        return {
          source: d.source,
          connectionState: d.state,
          familyHqRunning: d.family_hq_running,
          lastSuccessfulCommunication: d.last_heartbeat ?? null,
          lastRecoverableError: d.last_error ?? null,
          relayWebSocket: relay,
          receiver,
        };
      }),
  },
  {
    name: 'get_scheduler_status',
    title: 'Get chime scheduler status',
    description: 'Next and last chime, time zone, quiet hours, and duplicate-prevention state of the chime scheduler.',
    changesHardware: false,
    input: NoArgs,
    run: (args, b) =>
      wrap(async () => {
        NoArgs.parse(args ?? {});
        try {
          return { scheduler: await b.server('/api/scheduler') };
        } catch (e) {
          if (e instanceof ToolError && e.code === 'http_404') {
            throw new ToolError('not_implemented', 'The chime scheduler runner is not built yet (spec 05 task 5.6).');
          }
          throw e;
        }
      }),
  },
  {
    name: 'run_hardware_smoke_test',
    title: 'Run hardware smoke test',
    description:
      'Run a fixed sequence of checks against one explicitly selected device and report each as passed, failed, needs_human_verification, or skipped. Launches Family HQ if it is not running. Plays audio only when includeAudio is true. Stops Family HQ afterwards only when stopAfter is true.',
    changesHardware: true,
    input: SmokeArgs,
    run: (args, b) => wrap(() => smokeTest(SmokeArgs.parse(args), b)),
  },
  {
    name: 'get_application_health',
    title: 'Get application health',
    description: 'Health of the Family HQ server and Cast Manager, without secrets, addresses, or household data.',
    changesHardware: false,
    input: NoArgs,
    run: (args, b) =>
      wrap(async () => {
        NoArgs.parse(args ?? {});
        // Allow-list, and the required fields double as an identity check: a different program
        // answering on the same port must not be reported as Family HQ (found 2026-12-02, when
        // an unrelated local app on the old default port answered the health check).
        const ServerHealth = z.object({ status: z.string(), bridge: z.string() });
        const CastHealth = z.object({
          status: z.string(),
          version: z.string(),
          adapter: z.string(),
          source: z.string(),
          cast_mode: z.string().optional(),
          app_id_configured: z.boolean(),
          receiver_url_configured: z.boolean().optional(),
          known_devices: z.number().optional(),
        });
        const settle = async (
          endpoint: string | undefined,
          p: Promise<unknown>,
          schema: z.ZodType<Record<string, unknown>>,
        ) => {
          const where = endpoint ? { port: new URL(endpoint).port } : {};
          try {
            const parsed = schema.safeParse(await p);
            if (!parsed.success) {
              return { reachable: false, ...where, error: 'unexpected_response', note: 'Something answered on this port, but it is not this Family HQ service. Check the port settings in .env.' };
            }
            return { reachable: true, ...where, ...parsed.data };
          } catch (e) {
            return { reachable: false, ...where, error: e instanceof ToolError ? e.code : 'error' };
          }
        };
        return {
          server: await settle(b.endpoints?.server, b.server('/api/health'), ServerHealth),
          castManager: await settle(b.endpoints?.cast, b.cast('GET', '/health'), CastHealth),
        };
      }),
  },
];

type CheckResult = 'passed' | 'failed' | 'needs_human_verification' | 'skipped';
interface Check {
  name: string;
  result: CheckResult;
  detail: string;
}

async function smokeTest(
  args: { deviceId: string; includeAudio: boolean; stopAfter: boolean },
  b: Backend,
): Promise<Record<string, unknown>> {
  const checks: Check[] = [];
  const add = (name: string, result: CheckResult, detail: string) => checks.push({ name, result, detail });
  const step = async (name: string, fn: () => Promise<[CheckResult, string]>): Promise<boolean> => {
    try {
      const [r, d] = await fn();
      add(name, r, d);
      return r !== 'failed';
    } catch (e) {
      add(name, 'failed', e instanceof ToolError ? `${e.code}: ${e.message}` : 'unexpected error');
      return false;
    }
  };
  let source: Source = 'unknown';
  let running = false;

  const up = await step('cast_manager_reachable', async () => {
    const h = z.object({ adapter: z.string(), app_id_configured: z.boolean() }).parse(await b.cast('GET', '/health'));
    return h.app_id_configured ? ['passed', `adapter=${h.adapter}`] : ['failed', 'FHQ_CAST_APP_ID is not configured'];
  });
  const known =
    up &&
    (await step('device_reachable', async () => {
      const d = await device(b, args.deviceId);
      source = d.source;
      running = d.family_hq_running;
      return d.state === 'unreachable' ? ['failed', d.last_error ?? 'unreachable'] : ['passed', `state=${d.state}`];
    }));
  const launched =
    known &&
    (await step('family_hq_running', async () => {
      if (running) return ['passed', 'already running'];
      const r = z.object({ outcome: z.string(), message: z.string().nullable().optional() }).parse(
        await b.cast('POST', `/devices/${args.deviceId}/launch`, 45_000),
      );
      running = r.outcome === 'launched' || r.outcome === 'already_running';
      return running ? ['passed', `launch ${r.outcome}`] : ['failed', r.message ?? r.outcome];
    }));
  const msg = async (type: string) =>
    z
      .object({ acknowledged: z.boolean(), reply: z.record(z.string(), z.unknown()).nullable().optional() })
      .parse(await b.cast('POST', `/devices/${args.deviceId}/messages/${type}`));
  if (launched) {
    await step('receiver_round_trip', async () => {
      const m = await msg('ping');
      return m.acknowledged ? ['passed', 'ping acknowledged'] : ['failed', 'no reply to ping'];
    });
    await step('receiver_capabilities', async () => {
      const m = await msg('capabilities');
      const caps = (m.reply?.['capabilities'] ?? {}) as Record<string, unknown>;
      return m.acknowledged
        ? ['passed', `receiverVersion=${String(caps['receiverVersion'])} screen=${JSON.stringify(caps['screen'])}`]
        : ['failed', 'no reply'];
    });
    await step('relay_connected', async () => {
      const h = z.object({ bridge: z.string() }).parse(await b.server('/api/health'));
      return h.bridge === 'connected' ? ['passed', 'server bridge connected'] : ['failed', `bridge=${h.bridge}`];
    });
    await step('display_test', async () => {
      const m = await msg('display-test');
      return m.acknowledged
        ? ['needs_human_verification', 'Acknowledged. Confirm a striped test pattern appeared on the display.']
        : ['failed', 'no reply'];
    });
    if (args.includeAudio) {
      await step('audio_test', async () => {
        const m = await msg('chime-test');
        const audio = (m.reply?.['audio'] ?? {}) as { contextState?: string };
        return m.acknowledged
          ? ['needs_human_verification', `Acknowledged (AudioContext ${audio.contextState ?? 'unknown'}). Confirm the chime was audible.`]
          : ['failed', 'no reply'];
      });
    } else add('audio_test', 'skipped', 'includeAudio was false');
    if (args.stopAfter) {
      await step('stop', async () => {
        const r = z.object({ outcome: z.string() }).parse(await b.cast('POST', `/devices/${args.deviceId}/stop`, 30_000));
        return r.outcome === 'stopped' ? ['passed', 'stopped'] : ['failed', r.outcome];
      });
    }
  }
  const count = (r: CheckResult) => checks.filter((c) => c.result === r).length;
  return {
    source,
    deviceId: args.deviceId,
    summary: {
      passed: count('passed'),
      failed: count('failed'),
      needs_human_verification: count('needs_human_verification'),
      skipped: count('skipped'),
    },
    checks,
  };
}
