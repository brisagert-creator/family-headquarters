import { DEVICE_ACTIONS, type DeviceAction, DeviceIdSchema } from '@family-hq/shared';
import { type Request, type Response, Router } from 'express';
import { ZodError } from 'zod';
import { CastManagerError } from '../cast/castManagerClient';
import type { CastManagerClient } from '../cast/castManagerClient';
import { originAllowed } from './origin';

export interface DeviceRouterOptions {
  client: CastManagerClient;
  /**
   * Device control changes hardware state, and parent authentication (spec 07) is not built yet.
   * Until it is, the routes only work while the server is bound to loopback.
   */
  enabled: boolean;
  allowedOrigins: readonly string[];
}

function sendError(res: Response, status: number, code: string, message: string): void {
  res.status(status).json({ error: { code, message } });
}

/** Proxies the Cast Manager for the device screen (spec 04). Never talks to devices itself. */
export function deviceRouter(opts: DeviceRouterOptions): Router {
  const r = Router();

  r.use((req, res, next) => {
    if (!opts.enabled) {
      sendError(
        res,
        403,
        'requires_parent_auth',
        'Display control is only available on this computer until parent PINs are added.',
      );
      return;
    }
    // CSRF guard: state-changing calls must come from our own page (R7.9).
    if (req.method !== 'GET' && !originAllowed(req, opts.allowedOrigins)) {
      sendError(res, 403, 'bad_origin', 'Request origin not allowed.');
      return;
    }
    next();
  });

  const handle =
    (fn: (req: Request) => Promise<unknown>) =>
    async (req: Request, res: Response): Promise<void> => {
      try {
        res.json(await fn(req));
      } catch (e) {
        if (e instanceof CastManagerError) sendError(res, e.status, e.code, e.message);
        else if (e instanceof ZodError) sendError(res, 502, 'bad_upstream', 'Unexpected reply from the Cast Manager.');
        else sendError(res, 500, 'internal', 'Something went wrong.');
      }
    };

  const deviceId = (req: Request): string => {
    const parsed = DeviceIdSchema.safeParse(req.params['id']);
    if (!parsed.success) throw new CastManagerError('invalid_input', 'Malformed device id', 422);
    return parsed.data;
  };

  r.get('/', handle(() => opts.client.listDevices()));
  r.post('/discover', handle(() => opts.client.discover()));
  r.get('/:id/status', handle((req) => opts.client.status(deviceId(req))));
  r.post(
    '/:id/:action',
    handle(async (req) => {
      const action = req.params['action'];
      if (!DEVICE_ACTIONS.includes(action as DeviceAction)) {
        throw new CastManagerError('invalid_input', 'Unknown action', 404);
      }
      return opts.client.action(deviceId(req), action as DeviceAction);
    }),
  );
  return r;
}
