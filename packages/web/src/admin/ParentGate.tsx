import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { ApiError, type AuthStatus, authStatus, login, setupPin } from './api';

/**
 * Shows its children only to a signed-in parent (spec 07). First run: create the PIN, which is
 * possible only on the computer running Family HQ (the server enforces this too).
 */
export function ParentGate({ children, onBack }: { children: ReactNode; onBack: () => void }) {
  const [status, setStatus] = useState<AuthStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    authStatus()
      .then(setStatus)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not reach Family HQ.'));
  }, []);
  useEffect(refresh, [refresh]);

  // Re-check when the tab comes back, so an expired session shows the PIN pad again.
  useEffect(() => {
    const on = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [refresh]);

  if (status?.signedIn) return <>{children}</>;

  return (
    <div className="devices-screen gate">
      <header className="devices-head">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          ← Dashboard
        </button>
      </header>
      {error && (
        <div className="callout callout-error" role="alert">
          {error}
        </div>
      )}
      {status === null && !error && <div className="callout">Loading…</div>}
      {status && !status.pinSet && !status.canSetUpHere && (
        <div className="gate-card">
          <h1>Parent PIN needed</h1>
          <p>Create the parent PIN on the computer that runs Family HQ. Then you can sign in from here.</p>
        </div>
      )}
      {status && !status.pinSet && status.canSetUpHere && <CreatePin onDone={refresh} />}
      {status?.pinSet && <PinLogin onDone={refresh} />}
    </div>
  );
}

function PinPad({ value, onChange, onSubmit, label }: { value: string; onChange: (v: string) => void; onSubmit: () => void; label: string }) {
  const press = (d: string) => value.length < 12 && onChange(value + d);
  return (
    <div className="pinpad" role="group" aria-label={label}>
      <input
        className="pin-field"
        type="password"
        inputMode="numeric"
        autoComplete="current-password"
        aria-label={label}
        value={value}
        maxLength={128}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && onSubmit()}
        autoFocus
      />
      <div className="pin-dots" aria-hidden="true">
        {Array.from({ length: Math.max(6, value.length) }, (_, i) => (
          <span key={i} className={i < value.length ? 'on' : ''} />
        ))}
      </div>
      <div className="pin-keys">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" className="pin-key" onClick={() => press(d)}>
            {d}
          </button>
        ))}
        <button type="button" className="pin-key pin-key-muted" aria-label="Delete" onClick={() => onChange(value.slice(0, -1))}>
          ⌫
        </button>
        <button type="button" className="pin-key" onClick={() => press('0')}>
          0
        </button>
        <button type="button" className="pin-key pin-key-go" aria-label="Continue" onClick={onSubmit}>
          ✓
        </button>
      </div>
    </div>
  );
}

function PinLogin({ onDone }: { onDone: () => void }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (!pin) return;
    try {
      await login(pin);
      onDone();
    } catch (e) {
      setPin('');
      setError(e instanceof ApiError ? e.message : 'Could not sign in.');
    }
  };
  return (
    <div className="gate-card">
      <h1>Parents only</h1>
      <p>Enter the parent PIN to change settings.</p>
      {error && (
        <div className="callout callout-error" role="alert">
          {error}
        </div>
      )}
      <PinPad value={pin} onChange={setPin} onSubmit={() => void submit()} label="Parent PIN" />
    </div>
  );
}

function CreatePin({ onDone }: { onDone: () => void }) {
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [step, setStep] = useState<1 | 2>(1);
  const [error, setError] = useState<string | null>(null);
  const next = async () => {
    setError(null);
    if (step === 1) {
      if (!/^\d{6,12}$/.test(first) && first.length < 8) {
        setError('Use 6 to 12 digits (or a password of 8 or more characters).');
        return;
      }
      setStep(2);
      return;
    }
    if (second !== first) {
      setError("Those didn't match. Try again.");
      setFirst('');
      setSecond('');
      setStep(1);
      return;
    }
    try {
      await setupPin(first);
      onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save the PIN.');
    }
  };
  return (
    <div className="gate-card">
      <h1>{step === 1 ? 'Create a parent PIN' : 'Enter it again'}</h1>
      <p>
        {step === 1
          ? 'The PIN protects settings, displays, and the family list. Kids can still tick off their tasks without it.'
          : 'Just to be sure.'}
      </p>
      {error && (
        <div className="callout callout-error" role="alert">
          {error}
        </div>
      )}
      <PinPad
        key={step}
        value={step === 1 ? first : second}
        onChange={step === 1 ? setFirst : setSecond}
        onSubmit={() => void next()}
        label={step === 1 ? 'New parent PIN' : 'Repeat parent PIN'}
      />
    </div>
  );
}
