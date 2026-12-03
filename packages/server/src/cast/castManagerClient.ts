import {
  type DeviceAction,
  type DeviceActionResult,
  DeviceActionResultSchema,
  type Device,
  DeviceSchema,
} from '@family-hq/shared';
import { z } from 'zod';

/** Error with a code safe to show in the UI. Never contains addresses or secrets. */
export class CastManagerError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status = 502,
  ) {
    super(message);
  }
}

const ErrorBody = z.object({ error: z.object({ code: z.string(), message: z.string() }) });

const MessageResultSchema = z.object({
  device_id: z.string(),
  source: z.enum(['simulated', 'physical']),
  acknowledged: z.boolean(),
  message: z.string().max(200).nullable().optional(),
  reply: z
    .object({ audio: z.object({ contextState: z.string().max(24) }).partial().optional() })
    .nullable()
    .optional(),
});

/** Typed HTTP client for the Cast Manager. The server's only path to hardware. */
export class CastManagerClient {
  constructor(
    private readonly baseUrl: string,
    private readonly timeoutMs = 30_000,
  ) {}

  private async request(method: 'GET' | 'POST', path: string, timeoutMs = this.timeoutMs): Promise<unknown> {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl.replace(/\/$/, '')}${path}`, {
        method,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (e) {
      const timedOut = e instanceof Error && e.name === 'TimeoutError';
      throw new CastManagerError(
        timedOut ? 'timeout' : 'cast_manager_unavailable',
        timedOut ? 'The Cast Manager did not answer in time.' : 'Cast Manager unavailable. Is it running?',
        timedOut ? 504 : 503,
      );
    }
    const body: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      const parsed = ErrorBody.safeParse(body);
      throw new CastManagerError(
        parsed.success ? parsed.data.error.code : 'cast_manager_error',
        parsed.success ? parsed.data.error.message : `Cast Manager returned HTTP ${res.status}`,
        res.status >= 400 && res.status < 600 ? res.status : 502,
      );
    }
    return body;
  }

  async health(): Promise<unknown> {
    return this.request('GET', '/health', 3000);
  }

  async listDevices(): Promise<Device[]> {
    return z.array(DeviceSchema).parse(await this.request('GET', '/devices'));
  }

  async discover(): Promise<Device[]> {
    return z.array(DeviceSchema).parse(await this.request('POST', '/devices/discover', 45_000));
  }

  async status(id: string): Promise<Device> {
    return DeviceSchema.parse(await this.request('GET', `/devices/${encodeURIComponent(id)}/status`));
  }

  async action(id: string, action: DeviceAction): Promise<DeviceActionResult> {
    const path =
      action === 'display-test' || action === 'chime-test'
        ? `/devices/${encodeURIComponent(id)}/messages/${action}`
        : `/devices/${encodeURIComponent(id)}/${action}`;
    const raw = await this.request('POST', path, 60_000);
    if (action === 'display-test' || action === 'chime-test') {
      const msg = MessageResultSchema.parse(raw);
      return DeviceActionResultSchema.parse({
        device_id: msg.device_id,
        source: msg.source,
        outcome: msg.acknowledged ? 'acknowledged' : 'no_reply',
        message: msg.message,
        acknowledged: msg.acknowledged,
        audible: 'unverified',
        ...(msg.reply?.audio?.contextState ? { audio_state: msg.reply.audio.contextState } : {}),
      });
    }
    return DeviceActionResultSchema.parse(raw);
  }
}
