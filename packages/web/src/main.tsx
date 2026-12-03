import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ChimesScreen } from './chimes/ChimesScreen';
import { DevicesScreen } from './devices/DevicesScreen';
import './styles.css';
import { DemoTransport } from './transport/demo';
import type { Transport } from './transport/types';
import { WsTransport } from './transport/ws';

// Browser mode. `?demo=1` (or a static host without the server) uses fictional in-memory data.
const demo = new URLSearchParams(location.search).has('demo') || import.meta.env.VITE_DEMO === '1';
const transport: Transport = demo ? new DemoTransport() : new WsTransport();

function useHashRoute(): [string, (r: string) => void] {
  const [route, setRoute] = useState(() => location.hash.replace(/^#/, ''));
  useEffect(() => {
    const on = () => setRoute(location.hash.replace(/^#/, ''));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return [route, (r) => (location.hash = r)];
}

function Root() {
  const [route, go] = useHashRoute();
  const screen = demo ? '' : route;
  const other = screen === '/displays' || screen === '/chimes';
  return (
    <>
      {/* The dashboard stays mounted so its live connection (and chimes) survive navigation. */}
      <div hidden={other} style={{ height: '100%' }}>
        <App
          transport={transport}
          {...(demo ? {} : { onOpenDisplays: () => go('/displays'), onOpenChimes: () => go('/chimes') })}
        />
      </div>
      {screen === '/displays' && <DevicesScreen onBack={() => go('')} />}
      {screen === '/chimes' && <ChimesScreen onBack={() => go('')} />}
    </>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('missing #root');
createRoot(root).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
