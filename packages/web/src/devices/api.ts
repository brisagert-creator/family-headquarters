import {
  ApiErrorSchema,
  type Device,
  type DeviceAction,
  type DeviceActionResult,
  DeviceActionResultSchema,
  DeviceSchema,
} from '@family-hq/shared';
import { z } from 'zod';

export class ApiFailure extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(method: 'GET' | 'POST', path: string, schema: z.ZodType<T>): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { method });
  } catch {
    throw new ApiFailure('server_unavailable', 'Family HQ server is not reachable.');
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const e = ApiErrorSchema.safeParse(body);
    throw new ApiFailure(e.success ? e.data.error.code : 'http_error', e.success ? e.data.error.message : `HTTP ${res.status}`);
  }
  return schema.parse(body);
}

export const listDevices = () => call('GET', '/api/devices', z.array(DeviceSchema));
export const discoverDevices = () => call('POST', '/api/devices/discover', z.array(DeviceSchema));
export const deviceStatus = (id: string) => call('GET', `/api/devices/${encodeURIComponent(id)}/status`, DeviceSchema);
export const deviceAction = (id: string, action: DeviceAction): Promise<DeviceActionResult> =>
  call('POST', `/api/devices/${encodeURIComponent(id)}/${action}`, DeviceActionResultSchema);

export async function setDeviceKeepOn(id: string, on: boolean): Promise<void> {
  const res = await fetch(`/api/devices/${encodeURIComponent(id)}/keep-on`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ on }),
  }).catch(() => {
    throw new ApiFailure('server_unavailable', 'Family HQ server is not reachable.');
  });
  if (!res.ok) {
    const e = ApiErrorSchema.safeParse(await res.json().catch(() => null));
    throw new ApiFailure(e.success ? e.data.error.code : 'http_error', e.success ? e.data.error.message : `HTTP ${res.status}`);
  }
}

export type { Device, DeviceAction, DeviceActionResult };

/** Plain-language explanation for an error code or launch rejection reason (R4.3, R4.4). */
export function explain(code: string, message = ''): string {
  if (code === 'cast_manager_unavailable')
    return "The Cast Manager isn't running. Start it on this computer with: npm run start:cast";
  if (code === 'server_unavailable') return "Can't reach the Family HQ server.";
  if (code === 'requires_parent_auth') return message;
  if (code === 'auth_required' || code === 'pin_required') return 'Your parent sign-in expired. Go back and open Settings again.';
  if (code === 'launch_rejected') {
    if (message.includes('NOT_FOUND'))
      return "This display doesn't recognize the Family HQ app ID. Check FHQ_CAST_APP_ID, and restart the display if you registered it recently.";
    if (message.includes('NOT_ALLOWED'))
      return "This display isn't allowed to run the development receiver. Register its serial number in the Cast Developer Console.";
    if (message.includes('CANCELLED'))
      return 'Another app took over the display while launching. Close other Cast apps and try again.';
    return message || 'The display rejected the launch.';
  }
  if (code === 'unreachable') return "Couldn't reach the display. Is it powered on and on the same Wi-Fi?";
  if (code === 'timeout') return 'The display took too long to answer. Try again.';
  if (code === 'not_found') return 'Family HQ no longer knows this display. Search again.';
  if (code === 'not_running') return 'Family HQ is not running on this display. Launch it first.';
  if (code === 'misconfigured') return 'FHQ_CAST_APP_ID is not set in .env.';
  return message || 'Something went wrong.';
}
