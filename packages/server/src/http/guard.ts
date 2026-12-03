import type { NextFunction, Request, Response } from 'express';
import { originAllowed } from './origin';

/**
 * Gate for routes that change hardware or settings. Parent authentication (spec 07) is not
 * built yet, so these work only while the server is bound to loopback (`enabled`), and
 * state-changing requests must come from our own page (CSRF, R7.9).
 */
export function localControlGuard(enabled: boolean, allowedOrigins: readonly string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!enabled) {
      res.status(403).json({
        error: {
          code: 'requires_parent_auth',
          message: 'This setting can only be changed on this computer until parent PINs are added.',
        },
      });
      return;
    }
    if (req.method !== 'GET' && !originAllowed(req, allowedOrigins)) {
      res.status(403).json({ error: { code: 'bad_origin', message: 'Request origin not allowed.' } });
      return;
    }
    next();
  };
}
