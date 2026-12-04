import express, { type NextFunction, type Request, type RequestHandler, type Response, Router } from 'express';
import { AdminError, type HouseholdAdmin } from '../household/admin';
import type { TemplateLibrary } from '../household/templates';

const STATUS: Record<AdminError['code'], number> = {
  invalid_input: 422,
  not_found: 404,
  duplicate_name: 409,
  unknown_template: 422,
};

/** /api/admin: parent-only household management. */
export function adminRouter(admin: HouseholdAdmin, guard: RequestHandler, today: () => string = () => new Date().toISOString().slice(0, 10)): Router {
  const r = Router();
  r.use(guard);
  r.use(express.json({ limit: '32kb' }));

  const handle =
    (fn: (req: Request) => unknown) =>
    (req: Request, res: Response): void => {
      try {
        const out = fn(req);
        res.json(out ?? { ok: true });
      } catch (e) {
        if (e instanceof AdminError) {
          res.status(STATUS[e.code]).json({ error: { code: e.code, message: e.message } });
          return;
        }
        res.status(500).json({ error: { code: 'internal', message: 'Something went wrong.' } });
      }
    };
  const id = (req: Request) => String(req.params['id'] ?? '').slice(0, 64);
  const body = (req: Request) => (req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {});

  r.get('/household', handle(() => admin.view()));
  r.post('/setup', handle((req) => admin.setup(req.body)));
  r.put('/household-name', handle((req) => ({ householdName: admin.setHouseholdName(body(req)['householdName']) })));
  r.post('/members', handle((req) => admin.addMember(req.body)));
  r.put('/members/:id', handle((req) => admin.updateMember(id(req), req.body)));
  r.delete('/members/:id', handle((req) => admin.removeMember(id(req))));
  r.post('/members/:id/routines', handle((req) => admin.addRoutine(id(req), body(req)['templateKey'])));
  r.delete('/routines/:id', handle((req) => admin.removeRoutine(id(req))));
  r.put('/members/:id/food', handle((req) => admin.setFoodPlan(id(req), req.body)));
  r.post('/tutorial', handle(() => admin.showTutorial()));
  r.get('/homework', handle(() => admin.listHomework(today())));
  r.post('/homework', handle((req) => admin.addHomework(req.body)));
  r.delete('/homework/:id', handle((req) => admin.removeHomework(id(req))));
  r.post('/announcements', handle((req) => admin.addAnnouncement(body(req)['body'])));
  r.delete('/announcements/:id', handle((req) => admin.removeAnnouncement(id(req))));

  r.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err && typeof err === 'object' && 'type' in err) {
      res.status(400).json({ error: { code: 'invalid_json', message: 'Body is not valid JSON or too large.' } });
      return;
    }
    next(err);
  });
  return r;
}

/** /api/templates: the routine library (read-only, no household data). */
export function templatesRouter(lib: TemplateLibrary): Router {
  const r = Router();
  r.get('/', (_req, res) => {
    res.json({ packs: lib.packs });
  });
  return r;
}
