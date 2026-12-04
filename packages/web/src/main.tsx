import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { FamilyScreen } from './admin/FamilyScreen';
import { HomeworkScreen } from './admin/HomeworkScreen';
import { Onboarding } from './admin/Onboarding';
import { ParentGate } from './admin/ParentGate';
import { SettingsScreen } from './admin/SettingsScreen';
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

const PARENT_SCREENS = ['/settings', '/family', '/setup', '/displays', '/chimes', '/homework'];

function Root() {
  const [route, go] = useHashRoute();
  const screen = demo ? '' : route;
  const onParentScreen = PARENT_SCREENS.includes(screen);
  const home = () => go('');
  const toSettings = () => go('/settings');
  return (
    <>
      {/* The dashboard stays mounted so its live connection (and chimes) survive navigation. */}
      <div hidden={onParentScreen} style={{ height: '100%' }}>
        <App
          transport={transport}
          {...(demo ? {} : { onOpenDisplays: () => go('/displays'), onOpenSettings: toSettings })}
        />
      </div>
      {onParentScreen && (
        // Every parent screen sits behind the PIN (spec 07); the server enforces it as well.
        <ParentGate onBack={home}>
          {screen === '/settings' && <SettingsScreen go={go} onBack={home} />}
          {screen === '/family' && <FamilyScreen onBack={toSettings} />}
          {screen === '/setup' && <Onboarding onDone={home} onCancel={toSettings} />}
          {screen === '/displays' && <DevicesScreen onBack={home} />}
          {screen === '/chimes' && <ChimesScreen onBack={toSettings} />}
          {screen === '/homework' && <HomeworkScreen onBack={toSettings} />}
        </ParentGate>
      )}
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
