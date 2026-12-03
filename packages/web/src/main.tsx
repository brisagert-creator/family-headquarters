import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import { DemoTransport } from './transport/demo';
import type { Transport } from './transport/types';
import { WsTransport } from './transport/ws';

// Browser mode. `?demo=1` (or a static host without the server) uses fictional in-memory data.
const demo = new URLSearchParams(location.search).has('demo') || import.meta.env.VITE_DEMO === '1';
const transport: Transport = demo ? new DemoTransport() : new WsTransport();

const root = document.getElementById('root');
if (!root) throw new Error('missing #root');
createRoot(root).render(
  <StrictMode>
    <App transport={transport} />
  </StrictMode>,
);
