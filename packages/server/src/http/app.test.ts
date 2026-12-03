import type { AddressInfo } from 'node:net';
import type { ServerMessage } from '@family-hq/shared';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { CastBridge } from '../cast/bridge';
import { makeService } from '../household/test-util';
import { createAppServer } from './app';

const servers: { close: () => void }[] = [];
afterEach(() => {
  while (servers.length) servers.pop()?.close();
});

async function start() {
  const { service } = makeService();
  const { server, wss } = createAppServer({ service });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  servers.push({
    close: () => {
      for (const c of wss.clients) c.terminate();
      server.close();
    },
  });
  const { port } = server.address() as AddressInfo;
  return { service, port };
}

function connect(port: number, origin?: string) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, origin ? { origin } : {});
  const inbox: ServerMessage[] = [];
  const waiters: (() => void)[] = [];
  ws.on('message', (d) => {
    inbox.push(JSON.parse(d.toString()));
    waiters.splice(0).forEach((w) => w());
  });
  const next = async (type: ServerMessage['type']): Promise<ServerMessage> => {
    for (;;) {
      const i = inbox.findIndex((m) => m.type === type);
      if (i >= 0) return inbox.splice(i, 1)[0] as ServerMessage;
      await new Promise<void>((r) => waiters.push(r));
    }
  };
  return { ws, next, opened: new Promise<void>((r, j) => (ws.on('open', r), ws.on('error', j))) };
}

describe('HTTP + WebSocket server', () => {
  it('sends a snapshot on connect, applies task.set, broadcasts the change', async () => {
    const { port } = await start();
    const a = connect(port);
    const b = connect(port);
    await Promise.all([a.opened, b.opened]);
    await a.next('snapshot');
    await b.next('snapshot');
    a.ws.send(
      JSON.stringify({ v: 1, type: 'task.set', id: 'c1', memberId: 'm-sam', taskId: 't-sam-feed-cat', done: true }),
    );
    expect(await a.next('task.result')).toEqual({ v: 1, type: 'task.result', id: 'c1', ok: true });
    const snap = await b.next('snapshot');
    if (snap.type !== 'snapshot') throw new Error('expected snapshot');
    const sam = snap.members.find((m) => m.id === 'm-sam');
    expect(sam?.tasks.find((t) => t.taskId === 't-sam-feed-cat')?.done).toBe(true);
  });

  it('malformed and unknown messages get an error and the connection stays open', async () => {
    const { port } = await start();
    const c = connect(port);
    await c.opened;
    await c.next('snapshot');
    c.ws.send('{not json');
    expect((await c.next('error')).type).toBe('error');
    c.ws.send(JSON.stringify({ v: 1, type: 'launch.device' }));
    expect((await c.next('error')).type).toBe('error');
    c.ws.send(JSON.stringify({ v: 1, type: 'task.set', id: 'x', memberId: 'm-nobody', taskId: 't', done: true }));
    expect(await c.next('task.result')).toMatchObject({ ok: false, error: 'not_found' });
    expect(c.ws.readyState).toBe(WebSocket.OPEN);
  });

  it('rejects WebSocket upgrades from foreign origins', async () => {
    const { port } = await start();
    const c = connect(port, 'https://evil.example');
    await expect(c.opened).rejects.toThrow();
  });

  it('serves a snapshot over REST', async () => {
    const { port } = await start();
    const res = await fetch(`http://127.0.0.1:${port}/api/snapshot`);
    const body = (await res.json()) as { type: string; members: unknown[] };
    expect(body.type).toBe('snapshot');
    expect(body.members).toHaveLength(3);
  });
});

describe('CastBridge.handle', () => {
  it('applies valid receiver task.set events and ignores everything else', () => {
    const { service, repo } = makeService();
    const bridge = new CastBridge(service, 'ws://127.0.0.1:1/bridge');
    const ev = (payload: unknown) => JSON.stringify({ type: 'receiver', deviceId: 'd1', payload });
    bridge.handle(ev({ v: 1, type: 'task.set', id: 'r1', memberId: 'm-alex', taskId: 't-alex-bed', done: true }));
    bridge.handle(ev({ v: 1, type: 'task.set', id: 'r2', memberId: 'm-sam', taskId: 't-alex-dress', done: true }));
    bridge.handle(ev({ v: 1, type: 'open-url', url: 'x' }));
    bridge.handle('not json');
    bridge.handle(JSON.stringify({ type: 'published', sent: 1, failed: 0 }));
    expect(repo.listCompletions('2026-12-02')).toEqual([
      { taskId: 't-alex-bed', memberId: 'm-alex', localDate: '2026-12-02' },
    ]);
  });
});
