import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { suggestHousehold } from '@family-hq/shared';
import fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import { AuthService } from '../auth/authService';
import { HouseholdAdmin } from '../household/admin';
import { loadTemplates } from '../household/templates';
import { makeService } from '../household/test-util';
import { type AppServer, createAppServer } from './app';

const open: AppServer[] = [];
afterEach(() => {
  for (const a of open.splice(0)) a.server.close();
});

const templates = loadTemplates(join(import.meta.dirname, '..', '..', '..', '..', 'templates'));
const starter = templates.packs[0];

async function start() {
  const { service, repo } = makeService();
  const auth = new AuthService(repo, { scrypt: { N: 2 ** 10, r: 8, p: 1 } });
  const admin = new HouseholdAdmin(repo, service, templates);
  const app = createAppServer({ service, auth, admin, templates, allowedOrigins: [] });
  open.push(app);
  await new Promise<void>((r) => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  let cookie = '';
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(cookie ? { cookie } : {}), ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0] ?? '';
    return { status: res.status, body: (await res.json().catch(() => null)) as Record<string, unknown> & { error?: { code: string } } };
  };
  const rawSetup = async (pin: string) =>
    (
      await fetch(`${base}/api/auth/setup`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ pin }),
      })
    ).headers.get('set-cookie') ?? '';
  return { call, service, rawSetup, clearCookie: () => (cookie = '') };
}

describe('auth routes', () => {
  it('first run: admin needs a PIN; setup signs in; logout signs out; login works; wrong PIN 401', async () => {
    const { call, clearCookie } = await start();
    expect((await call('GET', '/api/auth/status')).body).toMatchObject({ pinSet: false, signedIn: false, canSetUpHere: true });
    expect((await call('GET', '/api/admin/household')).body.error?.code).toBe('pin_required');
    expect((await call('POST', '/api/auth/setup', { pin: '12345' })).status).toBe(422);
    expect((await call('POST', '/api/auth/setup', { pin: '246810' })).status).toBe(200);
    expect((await call('GET', '/api/auth/status')).body).toMatchObject({ pinSet: true, signedIn: true });
    expect((await call('GET', '/api/admin/household')).status).toBe(200);
    expect((await call('POST', '/api/auth/setup', { pin: '111111' })).status).toBe(409);
    await call('POST', '/api/auth/logout');
    clearCookie();
    expect((await call('GET', '/api/admin/household')).body.error?.code).toBe('auth_required');
    expect((await call('POST', '/api/auth/login', { pin: '000000' })).status).toBe(401);
    expect((await call('POST', '/api/auth/login', { pin: '246810' })).status).toBe(200);
    expect((await call('GET', '/api/admin/household')).status).toBe(200);
  });

  it('R7.9 rejects cross-site POSTs; R7.3 the session cookie is httpOnly + SameSite=Strict', async () => {
    const { call, rawSetup } = await start();
    expect((await call('POST', '/api/auth/setup', { pin: '246810' }, { origin: 'https://evil.example' })).status).toBe(403);
    expect((await call('GET', '/api/auth/status')).body['pinSet']).toBe(false); // nothing happened
    const setCookie = await rawSetup('246810');
    expect(setCookie).toMatch(/^fhq_session=/);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Strict/i);
    expect(setCookie).not.toContain('246810');
  });

  it('rate limits repeated wrong PINs (R7.4)', async () => {
    const { call, clearCookie } = await start();
    await call('POST', '/api/auth/setup', { pin: '246810' });
    clearCookie();
    for (let i = 0; i < 5; i++) expect((await call('POST', '/api/auth/login', { pin: '999999' })).status).toBe(401);
    const blocked = await call('POST', '/api/auth/login', { pin: '246810' });
    expect(blocked.status).toBe(429);
  });
});

describe('admin routes', () => {
  async function signedIn() {
    const s = await start();
    await s.call('POST', '/api/auth/setup', { pin: '246810' });
    return s;
  }

  it('setup from an onboarding suggestion replaces the demo household', async () => {
    const { call, service } = await signedIn();
    if (!starter) throw new Error('no starter pack');
    const members = suggestHousehold('school-age', starter).map((m) => ({
      displayName: m.displayName,
      avatar: m.avatar,
      color: m.color,
      role: m.role,
      templateKeys: m.templateKeys,
    }));
    const r = await call('POST', '/api/admin/setup', { householdName: 'The Test Family', members });
    expect(r.status).toBe(200);
    const snap = service.snapshot();
    expect(snap.demo).toBe(false);
    expect(snap.householdName).toBe('The Test Family');
    expect(snap.members.map((m) => m.displayName)).toEqual(['Parent', 'Child 1', 'Child 2']);
    expect(snap.members.every((m) => m.tasks.length > 0)).toBe(true);
  });

  it('setup is all-or-nothing: duplicate names or unknown templates change nothing', async () => {
    const { call, service } = await signedIn();
    const before = service.snapshot().members.map((m) => m.id);
    const m = { displayName: 'Sam', avatar: 'fox', color: '#112233', role: 'child', templateKeys: [] };
    expect((await call('POST', '/api/admin/setup', { householdName: 'X', members: [m, { ...m, displayName: 'SAM' }] })).status).toBe(409);
    expect((await call('POST', '/api/admin/setup', { householdName: 'X', members: [{ ...m, templateKeys: ['nope'] }] })).status).toBe(422);
    expect(service.snapshot().members.map((x) => x.id)).toEqual(before);
  });

  it('members, routines, and announcements can be added and removed', async () => {
    const { call, service } = await signedIn();
    const added = await call('POST', '/api/admin/members', { displayName: 'Robin', avatar: 'panda', color: '#2f80ed', role: 'child' });
    expect(added.status).toBe(200);
    const id = String(added.body['id']);
    const routine = await call('POST', `/api/admin/members/${id}/routines`, { templateKey: 'reading-school' });
    expect(routine.status).toBe(200);
    expect(service.snapshot().members.find((m) => m.id === id)?.tasks.length).toBeGreaterThan(0);
    expect((await call('POST', '/api/admin/members', { displayName: 'robin', avatar: 'panda', color: '#2f80ed', role: 'child' })).status).toBe(409);
    expect((await call('DELETE', `/api/admin/routines/${String(routine.body['id'])}`)).status).toBe(200);
    expect((await call('DELETE', `/api/admin/members/${id}`)).status).toBe(200);
    expect((await call('DELETE', `/api/admin/members/${id}`)).status).toBe(404);
    const a = await call('POST', '/api/admin/announcements', { body: 'Dentist on Tuesday' });
    expect(service.snapshot().announcements.some((x) => x.body === 'Dentist on Tuesday')).toBe(true);
    expect((await call('DELETE', `/api/admin/announcements/${String(a.body['id'])}`)).status).toBe(200);
  });

  it('property: arbitrary admin bodies never crash the server and never change data when rejected', async () => {
    const { call, service } = await signedIn();
    const state = () => {
      const s = service.snapshot();
      return JSON.stringify({ m: s.members, a: s.announcements, n: s.householdName });
    };
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('/api/admin/setup', '/api/admin/members', '/api/admin/announcements', '/api/admin/members/m-alex/routines'),
        fc.anything(),
        async (path, body) => {
          const before = state();
          const r = await call('POST', path, body);
          expect(r.status).toBeLessThan(500);
          if (r.status !== 200) {
            expect(typeof r.body.error?.code).toBe('string');
            expect(state()).toBe(before);
          }
        },
      ),
      { numRuns: 60 },
    );
  });

  it('the Family-screen food switch saves through PUT /members/:id/food', async () => {
    const { call, service } = await signedIn();
    const goals = { fruit: 2, veg: 3, grains: 5, protein: 4, dairy: 3 };
    expect((await call('PUT', '/api/admin/members/m-alex/food', { enabled: false, band: '4-8', goals })).status).toBe(200);
    expect(service.snapshot().members.find((m) => m.id === 'm-alex')?.food).toBeUndefined();
    expect((await call('PUT', '/api/admin/members/m-morgan/food', { enabled: true, band: '14-18', goals })).status).toBe(200);
    expect(service.snapshot().members.find((m) => m.id === 'm-morgan')?.food?.length).toBe(5);
    expect((await call('PUT', '/api/admin/members/m-alex/food', { enabled: true, band: '4-8', goals: { ...goals, veg: 99 } })).status).toBe(422);
    expect((await call('GET', '/api/admin/household')).body['foodPlans']).toMatchObject({ 'm-morgan': { enabled: true } });
  });

  it('templates are public and contain no household data', async () => {
    const { call } = await start();
    const r = await call('GET', '/api/templates');
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.body)).not.toContain('m-alex');
  });
});
