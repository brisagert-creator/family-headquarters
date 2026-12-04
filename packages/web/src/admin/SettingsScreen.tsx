import { useEffect, useState } from 'react';
import { api, ApiError, changePin, logout } from './api';

interface HouseholdView {
  householdName: string;
  demo: boolean;
  members: unknown[];
}

const CARDS = [
  { route: '/family', icon: '👨‍👩‍👧', title: 'Family', text: 'People, routines, and announcements' },
  { route: '/homework', icon: '📚', title: 'Homework', text: 'Add assignments with due dates' },
  { route: '/displays', icon: '📺', title: 'Displays', text: 'Put Family HQ on a Nest Hub' },
  { route: '/chimes', icon: '🔔', title: 'Chimes', text: 'Hourly sounds and quiet hours' },
  { route: '/setup', icon: '✨', title: 'Set up again', text: 'Start over with suggestions for your household' },
] as const;

export function SettingsScreen({ go, onBack }: { go: (route: string) => void; onBack: () => void }) {
  const [view, setView] = useState<HouseholdView | null>(null);
  const [pinOpen, setPinOpen] = useState(false);
  const [tutorialMsg, setTutorialMsg] = useState<string | null>(null);

  useEffect(() => {
    api<HouseholdView>('GET', '/api/admin/household').then(setView).catch(() => undefined);
  }, []);

  return (
    <div className="devices-screen">
      <header className="devices-head">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          ← Dashboard
        </button>
        <div className="devices-title">
          <h1>Settings</h1>
          <p>{view ? view.householdName : ' '}</p>
        </div>
        <button
          type="button"
          className="btn"
          onClick={() => {
            void logout().finally(onBack);
          }}
        >
          Sign out
        </button>
      </header>

      {view?.demo && (
        <button type="button" className="welcome-card" onClick={() => go('/setup')}>
          <span className="welcome-icon" aria-hidden="true">
            👋
          </span>
          <span>
            <strong>You're looking at the demo family.</strong>
            <br />
            Set up your own household in about a minute. You can change everything later.
          </span>
          <span className="welcome-go" aria-hidden="true">
            →
          </span>
        </button>
      )}

      <div className="settings-hub">
        {CARDS.map((c) => (
          <button key={c.route} type="button" className="hub-card" onClick={() => go(c.route)}>
            <span className="hub-icon" aria-hidden="true">
              {c.icon}
            </span>
            <strong>{c.title}</strong>
            <span className="muted">{c.text}</span>
          </button>
        ))}
        <button type="button" className="hub-card" onClick={() => setPinOpen((v) => !v)} aria-expanded={pinOpen}>
          <span className="hub-icon" aria-hidden="true">
            🔑
          </span>
          <strong>Change PIN</strong>
          <span className="muted">Signs out other devices</span>
        </button>
        <button
          type="button"
          className="hub-card"
          onClick={() => {
            api('POST', '/api/admin/tutorial')
              .then(() => setTutorialMsg('The how-it-works card will show on every screen.'))
              .catch(() => setTutorialMsg('Could not show the tutorial.'));
          }}
        >
          <span className="hub-icon" aria-hidden="true">
            💡
          </span>
          <strong>Show tutorial</strong>
          <span className="muted">Show "How it works" on every screen</span>
        </button>
      </div>
      {tutorialMsg && (
        <div className="callout callout-ok" role="status">
          {tutorialMsg}
        </div>
      )}
      {pinOpen && <ChangePin onDone={() => setPinOpen(false)} />}
    </div>
  );
}

function ChangePin({ onDone }: { onDone: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const submit = async () => {
    try {
      await changePin(current, next);
      setMsg({ ok: true, text: 'PIN changed. Other devices were signed out.' });
      setTimeout(onDone, 1500);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof ApiError ? e.message : 'Could not change the PIN.' });
    }
  };
  return (
    <section className="device-card change-pin">
      <label className="field">
        Current PIN
        <input type="password" inputMode="numeric" value={current} onChange={(e) => setCurrent(e.target.value)} />
      </label>
      <label className="field">
        New PIN (6-12 digits)
        <input type="password" inputMode="numeric" value={next} onChange={(e) => setNext(e.target.value)} />
      </label>
      {msg && <div className={`callout ${msg.ok ? 'callout-ok' : 'callout-error'}`}>{msg.text}</div>}
      <button type="button" className="btn btn-primary" onClick={() => void submit()}>
        Change PIN
      </button>
    </section>
  );
}
