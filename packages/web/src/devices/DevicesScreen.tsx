import { useCallback, useEffect, useState } from 'react';
import {
  ApiFailure,
  type Device,
  type DeviceAction,
  deviceAction,
  deviceStatus,
  discoverDevices,
  explain,
  listDevices,
  setDeviceKeepOn,
} from './api';

type Feedback = { kind: 'ok' | 'error' | 'info'; text: string };

const STATE_LABEL: Record<Device['state'], string> = {
  discovered: 'Found',
  connecting: 'Connecting…',
  connected: 'Ready',
  app_launching: 'Launching…',
  app_running: 'Showing Family HQ',
  stopping: 'Stopping…',
  unreachable: 'Not reachable',
};

const ACTION_BUSY: Record<DeviceAction, string> = {
  launch: 'Launching Family HQ…',
  stop: 'Stopping…',
  reconnect: 'Reconnecting…',
  'display-test': 'Sending display test…',
  'chime-test': 'Sending test chime…',
};

function failureText(e: unknown): string {
  return e instanceof ApiFailure ? explain(e.code, e.message) : 'Something went wrong.';
}

export function DevicesScreen({ onBack }: { onBack: () => void }) {
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [screenError, setScreenError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Record<string, DeviceAction | undefined>>({});
  const [feedback, setFeedback] = useState<Record<string, Feedback | undefined>>({});

  const search = useCallback(async () => {
    setSearching(true);
    setScreenError(null);
    try {
      setDevices(await discoverDevices());
    } catch (e) {
      setScreenError(failureText(e));
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    // Show what the Cast Manager already knows; search the network only if it knows nothing (R4.2).
    listDevices()
      .then((known) => (known.length ? setDevices(known) : search()))
      .catch((e: unknown) => setScreenError(failureText(e)));
  }, [search]);

  const replace = (d: Device) => setDevices((list) => list?.map((x) => (x.id === d.id ? d : x)) ?? [d]);

  const setKeepOn = async (d: Device, on: boolean) => {
    replace({ ...d, keep_on: on });
    try {
      await setDeviceKeepOn(d.id, on);
      setFeedback((f) => ({
        ...f,
        [d.id]: { kind: 'ok', text: on ? 'Family HQ will come back if the display drops it.' : 'Keep-on is off for this display.' },
      }));
      replace(await deviceStatus(d.id));
    } catch (e) {
      replace({ ...d, keep_on: !on });
      setFeedback((f) => ({ ...f, [d.id]: { kind: 'error', text: failureText(e) } }));
    }
  };

  const run = async (d: Device, action: DeviceAction) => {
    setBusy((b) => ({ ...b, [d.id]: action }));
    setFeedback((f) => ({ ...f, [d.id]: undefined }));
    try {
      const r = await deviceAction(d.id, action);
      let fb: Feedback;
      if (r.outcome === 'failed') fb = { kind: 'error', text: explain(r.reason ?? '', r.message ?? '') };
      else if (action === 'launch')
        fb = { kind: 'ok', text: r.outcome === 'already_running' ? 'Family HQ is already on this display.' : `Family HQ is now on ${d.friendly_name}.` };
      else if (action === 'stop')
        fb = { kind: 'ok', text: r.outcome === 'not_running' ? 'Family HQ was not running.' : 'Stopped.' };
      else if (action === 'reconnect') fb = { kind: 'ok', text: 'Connected.' };
      else if (action === 'display-test')
        fb = r.acknowledged
          ? { kind: 'info', text: 'Sent. The display should show a striped test pattern for a moment.' }
          : { kind: 'error', text: 'The display did not answer.' };
      else
        fb = r.acknowledged
          ? {
              kind: 'info',
              text:
                r.audio_state === 'running'
                  ? 'Chime sent and audio is running on the display. Did you hear it? Only you can confirm that.'
                  : `Chime sent, but the display reports audio as "${r.audio_state ?? 'unknown'}". It may be muted or blocked.`,
            }
          : { kind: 'error', text: 'The display did not answer.' };
      setFeedback((f) => ({ ...f, [d.id]: fb }));
      replace(await deviceStatus(d.id));
    } catch (e) {
      setFeedback((f) => ({ ...f, [d.id]: { kind: 'error', text: failureText(e) } }));
    } finally {
      setBusy((b) => ({ ...b, [d.id]: undefined }));
    }
  };

  return (
    <div className="devices-screen">
      <header className="devices-head">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          ← Dashboard
        </button>
        <div className="devices-title">
          <h1>Displays</h1>
          <p>Turn a Google Nest Hub on your Wi-Fi into a Family HQ screen.</p>
        </div>
        <button type="button" className="btn" onClick={() => void search()} disabled={searching}>
          {searching ? 'Searching…' : 'Search again'}
        </button>
      </header>

      {screenError && (
        <div className="callout callout-error" role="alert">
          {screenError}
        </div>
      )}

      {searching && devices === null && (
        <div className="callout" role="status">
          <span className="spinner" aria-hidden="true" /> Looking for Cast displays on your network…
        </div>
      )}

      {devices !== null && devices.length === 0 && !searching && (
        <div className="callout">
          <strong>No displays found.</strong>
          <ul>
            <li>Is the display powered on and on the same Wi-Fi as this computer?</li>
            <li>Guest networks and some routers block device discovery (mDNS).</li>
            <li>Is the Cast Manager running with the right adapter?</li>
          </ul>
        </div>
      )}

      <div className="device-grid">
        {devices?.map((d) => {
          const action = busy[d.id];
          const fb = feedback[d.id];
          const running = d.family_hq_running;
          return (
            <article key={d.id} className={`device-card state-${d.state}`} aria-busy={action !== undefined}>
              <div className="device-top">
                <div className="device-icon" aria-hidden="true">
                  🖼️
                </div>
                <div className="device-names">
                  <h2>{d.friendly_name}</h2>
                  <div className="device-model">{d.model ?? 'Cast display'}</div>
                </div>
                <span className={`badge badge-${d.source}`}>{d.source === 'physical' ? 'Physical' : 'Simulated'}</span>
              </div>

              <div className="device-state">
                <span className="state-dot" aria-hidden="true" />
                {action ? ACTION_BUSY[action] : STATE_LABEL[d.state]}
              </div>

              <div className="device-actions">
                {running ? (
                  <button type="button" className="btn btn-big" disabled={!!action} onClick={() => void run(d, 'stop')}>
                    Stop Family HQ
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-big btn-primary"
                    disabled={!!action}
                    onClick={() => void run(d, d.state === 'unreachable' ? 'reconnect' : 'launch')}
                  >
                    {d.state === 'unreachable' ? 'Reconnect' : 'Launch Family HQ'}
                  </button>
                )}
                <div className="device-tests">
                  <button type="button" className="btn" disabled={!!action || !running} onClick={() => void run(d, 'display-test')}>
                    Test display
                  </button>
                  <button type="button" className="btn" disabled={!!action || !running} onClick={() => void run(d, 'chime-test')}>
                    Test audio
                  </button>
                </div>
                <label className="switch-row keep-on">
                  <span>
                    <strong>Keep Family HQ on this display</strong>
                    <br />
                    <span className="muted">Relaunch within a minute when the display goes back to its home screen. Never interrupts another app.</span>
                  </span>
                  <input
                    type="checkbox"
                    className="switch"
                    checked={d.keep_on}
                    disabled={!!action}
                    onChange={(e) => void setKeepOn(d, e.target.checked)}
                  />
                </label>
              </div>

              {fb && (
                <div className={`callout callout-${fb.kind}`} role={fb.kind === 'error' ? 'alert' : 'status'}>
                  {fb.text}
                </div>
              )}

              <details className="diagnostics">
                <summary>Diagnostics</summary>
                <dl>
                  <dt>State</dt>
                  <dd>{d.state}</dd>
                  <dt>Source</dt>
                  <dd>{d.source}</dd>
                  <dt>Last contact</dt>
                  <dd>{d.last_heartbeat ? new Date(d.last_heartbeat).toLocaleTimeString() : 'never'}</dd>
                  <dt>Last error</dt>
                  <dd>{d.last_error ?? 'none'}</dd>
                  {Object.entries(d.capabilities).map(([k, v]) => (
                    <div key={k} className="dl-row">
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            </article>
          );
        })}
      </div>
    </div>
  );
}
