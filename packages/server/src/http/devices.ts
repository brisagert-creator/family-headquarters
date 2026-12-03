import { DEVICE_ACTIONS, type Device, type DeviceAction, DeviceIdSchema } from '@family-hq/shared';
import express, { type Request, type RequestHandler, type Response, Router } from 'express';
import { z, ZodError } from 'zod';
import { CastManagerError } from '../cast/castManagerClient';
import type { CastManagerClient } from '../cast/castManagerClient';
import type { KeepAlive } from '../cast/keepAlive';
import { localControlGuard } from './guard';

export interface DeviceRouterOptions {
  client: CastManagerClient;
  /** Access control for every route. Defaults to localControlGuard(enabled, allowedOrigins). */
  guard?: RequestHandler;
  /** Used only by the default guard: loopback-only control when no parent PIN exists. */
  enabled: boolean;
  allowedOrigins: readonly string[];
  /** "Keep Family HQ on this display" settings. */
  keepAlive?: KeepAlive;
}

function sendError(res: Response, status: number, code: string, message: string): void {
  res.status(status).json({ error: { code, message } });
}

/** Proxies the Cast Manager for the device screen (spec 04). Never talks to devices itself. */
export function deviceRouter(opts: DeviceRouterOptions): Router {
  const r = Router();
  r.use(opts.guard ?? localControlGuard(opts.enabled, opts.allowedOrigins));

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

  const withKeepOn = (d: Device): Device => ({ ...d, keep_on: opts.keepAlive?.list().includes(d.id) ?? false });

  r.get('/', handle(async () => (await opts.client.listDevices()).map(withKeepOn)));
  r.post('/discover', handle(async () => (await opts.client.discover()).map(withKeepOn)));
  r.get('/:id/status', handle(async (req) => withKeepOn(await opts.client.status(deviceId(req)))));

  r.put(
    '/:id/keep-on',
    express.json({ limit: '1kb' }),
    handle(async (req) => {
      if (!opts.keepAlive) throw new CastManagerError('not_available', 'Keep-alive is not enabled on this server', 404);
      const body = z.object({ on: z.boolean() }).strict().safeParse(req.body);
      if (!body.success) throw new CastManagerError('invalid_input', 'Expected {"on": true|false}', 422);
      const id = deviceId(req);
      opts.keepAlive.set(id, body.data.on);
      // Act right away, so turning it on for an idle display relaunches without waiting a minute.
      if (body.data.on) void opts.keepAlive.check();
      return { device_id: id, keep_on: body.data.on };
    }),
  );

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
