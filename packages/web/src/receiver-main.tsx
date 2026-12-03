import { createRoot } from 'react-dom/client';
import { App } from './App';
import { CastTransport } from './receiver/castTransport';
import './styles.css';
import { DemoTransport } from './transport/demo';
import type { Transport } from './transport/types';

// Cast receiver entry. Outside a Cast device (no framework loaded) it falls back to the
// fictional demo so the page can be previewed in a normal browser.
const onCast = typeof cast !== 'undefined' && typeof cast.framework !== 'undefined';
const transport: Transport = onCast ? new CastTransport() : new DemoTransport();

// Burn-in protection (R2.13): nudge the whole layout a few pixels every 3 minutes.
const offsets = [
  [0, 0],
  [3, 2],
  [-2, 3],
  [2, -3],
  [-3, -2],
] as const;
let i = 0;
setInterval(() => {
  i = (i + 1) % offsets.length;
  const [x, y] = offsets[i] ?? [0, 0];
  document.documentElement.style.setProperty('--shift-x', `${x}px`);
  document.documentElement.style.setProperty('--shift-y', `${y}px`);
}, 180_000);

const root = document.getElementById('root');
if (!root) throw new Error('missing #root');
// No StrictMode here: its double effect run would start the Cast context twice.
createRoot(root).render(<App transport={transport} kiosk />);
