import express, { type RequestHandler, Router } from 'express';
import type { ChimeRunner } from '../chime/runner';
import { localControlGuard } from './guard';

export interface ChimeRouterOptions {
  runner: ChimeRunner;
  /** Access control for settings and preview. Defaults to localControlGuard. */
  guard?: RequestHandler;
  /** See localControlGuard (used only when no guard is given). */
  controlEnabled: boolean;
  allowedOrigins: readonly string[];
}

/** Scheduler status (read-only, used by the MCP server) and chime settings (spec 05). */
export function schedulerRouter(opts: ChimeRouterOptions): Router {
  const r = Router();
  r.get('/scheduler', (_req, res) => {
    res.json(opts.runner.status());
  });

  const guarded = Router();
  guarded.use(opts.guard ?? localControlGuard(opts.controlEnabled, opts.allowedOrigins));
  guarded.get('/config', (_req, res) => {
    res.json(opts.runner.getConfig());
  });
  guarded.put('/config', express.json({ limit: '8kb' }), (req, res) => {
    const result = opts.runner.setConfig(req.body);
    if (!result.ok) {
      res.status(422).json({ error: { code: 'invalid_config', message: result.issues.join('; ').slice(0, 200) } });
      return;
    }
    res.json(result.config);
  });
  guarded.post('/preview', (_req, res) => {
    res.json({ sent: opts.runner.preview() });
  });
  r.use('/chimes', guarded);

  // Malformed JSON bodies: structured 400 instead of an HTML stack trace.
  r.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err && typeof err === 'object' && 'type' in err && (err as { type: string }).type === 'entity.parse.failed') {
      res.status(400).json({ error: { code: 'invalid_json', message: 'Body is not valid JSON.' } });
      return;
    }
    if (err && typeof err === 'object' && 'type' in err && (err as { type: string }).type === 'entity.too.large') {
      res.status(413).json({ error: { code: 'too_large', message: 'Body too large.' } });
      return;
    }
    next(err);
  });
  return r;
}
