import { existsSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { resolve } from 'node:path';
import {
  MAX_MESSAGE_BYTES,
  parseClientMessage,
  serialize,
  type ServerMessage,
} from '@family-hq/shared';
import express from 'express';
import { type WebSocket, WebSocketServer } from 'ws';
import type { HouseholdService } from '../household/service';

export interface AppOptions {
  service: HouseholdService;
  /** Built web app to serve at "/", if present. */
  webDist?: string;
  /** Extra Origins allowed for WebSocket connections (e.g. the Vite dev server). */
  allowedOrigins?: readonly string[];
  /** Reports the Cast bridge state for /api/health. */
  bridgeStatus?: () => string;
}

/** Same-origin, or listed. Browsers always send Origin on WebSocket upgrades. */
export function originAllowed(req: IncomingMessage, allowed: readonly string[]): boolean {
  const origin = req.headers.origin;
  if (origin === undefined) return true; // non-browser clients (tests, CLI)
  if (allowed.includes(origin)) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

export function createAppServer(opts: AppOptions): { server: Server; wss: WebSocketServer } {
  const { service } = opts;
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', bridge: opts.bridgeStatus?.() ?? 'disabled' });
  });
  app.get('/api/snapshot', (_req, res) => {
    res.json(service.snapshot());
  });

  if (opts.webDist && existsSync(resolve(opts.webDist, 'index.html'))) {
    const dist = resolve(opts.webDist);
    app.use(express.static(dist, { index: 'index.html' }));
  }

  const server = createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });

  server.on('upgrade', (req, socket, head) => {
    const path = new URL(req.url ?? '/', 'http://x').pathname;
    if (path !== '/ws' || !originAllowed(req, opts.allowedOrigins ?? [])) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  const send = (ws: WebSocket, msg: ServerMessage) => {
    if (ws.readyState === ws.OPEN) ws.send(serialize(msg));
  };

  wss.on('connection', (ws) => {
    send(ws, service.snapshot());
    ws.on('message', (data, isBinary) => {
      const parsed = parseClientMessage(isBinary ? null : data.toString());
      if (!parsed.ok) {
        send(ws, parsed.error); // connection stays open
        return;
      }
      const msg = parsed.value;
      if (msg.type === 'hello') {
        send(ws, service.snapshot());
        return;
      }
      const r = service.setTask(msg);
      send(ws, {
        v: 1,
        type: 'task.result',
        id: msg.id,
        ok: r.ok,
        ...(r.ok ? {} : { error: r.error }),
      });
    });
  });

  service.on('change', () => {
    const snap = serialize(service.snapshot());
    for (const ws of wss.clients) if (ws.readyState === ws.OPEN) ws.send(snap);
  });

  return { server, wss };
}
