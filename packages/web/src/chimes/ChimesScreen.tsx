import { type ChimeConfig, ChimeConfigSchema, CHIME_SOUNDS, type ChimeSound } from '@family-hq/shared';
import { useEffect, useRef, useState } from 'react';
import { playChime } from '../audio';

interface SchedulerStatus {
  enabled: boolean;
  timeZone: string;
  next: { localDate: string; localTime: string } | null;
  lastFired: { localDate: string; localTime: string; firedAt: string } | null;
}

const MODE_LABEL: Record<ChimeConfig['mode'], string> = {
  hourly: 'Every hour',
  'half-hour': 'Every half hour',
  'quarter-hour': 'Every 15 minutes',
  custom: 'At set times',
};

const SOUND_LABEL: Record<ChimeSound, string> = {
  bell: 'Bell',
  'soft-bell': 'Soft bell',
  wood: 'Wood block',
  rising: 'Low tone',
};

async function api<T>(method: 'GET' | 'PUT' | 'POST', path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = (json as { error?: { message?: string } } | null)?.error?.message;
    throw new Error(msg ?? `HTTP ${res.status}`);
  }
  return json as T;
}

const fmt = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2000, 0, 1, h ?? 0, m ?? 0)),
  );
};

export function ChimesScreen({ onBack }: { onBack: () => void }) {
  const [config, setConfig] = useState<ChimeConfig | null>(null);
  const [status, setStatus] = useState<SchedulerStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  /** Why the current edits are not saved yet (e.g. custom mode without any time). */
  const [hint, setHint] = useState<string | null>(null);
  const [newTime, setNewTime] = useState('');
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const refresh = () => api<SchedulerStatus>('GET', '/api/scheduler').then(setStatus).catch(() => undefined);

  useEffect(() => {
    api<ChimeConfig>('GET', '/api/chimes/config')
      .then(setConfig)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load chime settings.'));
    void refresh();
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, []);

  const save = async (next: ChimeConfig) => {
    setError(null);
    try {
      await api<ChimeConfig>('PUT', '/api/chimes/config', next);
      setSaved('Saved.');
      void refresh();
    } catch (e) {
      setSaved(null);
      setError(e instanceof Error ? e.message : 'Could not save.');
    }
  };

  /**
   * `config` is the on-screen draft. Edits apply immediately on screen, are checked with the
   * same schema the server uses, and are saved (debounced) only when valid. Saving each partial
   * edit made "At set times" impossible to choose: the server correctly rejected custom mode
   * with no times, so the times field never appeared (found by the owner, 2026-12-02).
   */
  const update = (patch: Partial<ChimeConfig>) => {
    if (!config) return;
    const next = { ...config, ...patch };
    setConfig(next);
    setSaved(null);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    const parsed = ChimeConfigSchema.safeParse(next);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setHint(
        issue?.path[0] === 'customTimes'
          ? 'Add at least one time below. Settings save as soon as there is one.'
          : issue?.path[0] === 'quietHours'
            ? 'Enter complete quiet-hour times (hours and minutes).'
            : (issue?.message ?? 'Check the settings.'),
      );
      return;
    }
    setHint(null);
    saveTimer.current = setTimeout(() => void save(parsed.data), 350);
  };

  const addTime = () => {
    if (!config || !/^([01]\d|2[0-3]):[0-5]\d$/.test(newTime)) return;
    const times = [...new Set([...config.customTimes, newTime])].sort();
    update({ customTimes: times.slice(0, 48) });
    setNewTime('');
  };

  const preview = async () => {
    setError(null);
    // Play here too: clicking unlocks audio in this browser, and the display plays it via Cast.
    if (config) void playChime(config.sound, config.repetitions, config.volume);
    try {
      await api('POST', '/api/chimes/preview');
      setSaved('Preview sent to the dashboard and any connected display.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send preview.');
    }
  };

  return (
    <div className="devices-screen">
      <header className="devices-head">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          ← Dashboard
        </button>
        <div className="devices-title">
          <h1>Chimes</h1>
          <p>A gentle sound on the hour, so everyone knows the time without looking.</p>
        </div>
      </header>

      {error && (
        <div className="callout callout-error" role="alert">
          {error}
        </div>
      )}
      {hint && !error && (
        <div className="callout callout-info" role="status">
          {hint}
        </div>
      )}
      {saved && !error && !hint && (
        <div className="callout callout-ok" role="status">
          {saved}
        </div>
      )}

      {config === null ? (
        !error && <div className="callout">Loading…</div>
      ) : (
        <div className="settings-grid">
          <section className="device-card">
            <label className="switch-row">
              <span>
                <strong>Chimes</strong>
                <br />
                <span className="muted">{config.enabled ? 'On' : 'Off'}</span>
              </span>
              <input
                type="checkbox"
                className="switch"
                checked={config.enabled}
                onChange={(e) => update({ enabled: e.target.checked })}
              />
            </label>

            <fieldset className="choice-group">
              <legend>How often</legend>
              {(Object.keys(MODE_LABEL) as ChimeConfig['mode'][]).map((m) => (
                <label key={m} className={`choice${config.mode === m ? ' selected' : ''}`}>
                  <input type="radio" name="mode" checked={config.mode === m} onChange={() => update({ mode: m })} />
                  {MODE_LABEL[m]}
                </label>
              ))}
            </fieldset>

            {config.mode === 'custom' && (
              <div className="field">
                Chime at
                {config.customTimes.length > 0 && (
                  <ul className="time-chips">
                    {config.customTimes.map((t) => (
                      <li key={t}>
                        <span>{fmt(t)}</span>
                        <button
                          type="button"
                          aria-label={`Remove ${fmt(t)}`}
                          onClick={() => update({ customTimes: config.customTimes.filter((x) => x !== t) })}
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="add-time">
                  <input
                    type="time"
                    aria-label="New chime time"
                    value={newTime}
                    onChange={(e) => setNewTime(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && addTime()}
                  />
                  <button type="button" className="btn" disabled={!/^\d\d:\d\d$/.test(newTime)} onClick={addTime}>
                    Add time
                  </button>
                </div>
              </div>
            )}

            <div className="field-row">
              <label className="field">
                Quiet from
                <input type="time" value={config.quietHours.start} onChange={(e) => update({ quietHours: { ...config.quietHours, start: e.target.value } })} />
              </label>
              <label className="field">
                until
                <input type="time" value={config.quietHours.end} onChange={(e) => update({ quietHours: { ...config.quietHours, end: e.target.value } })} />
              </label>
            </div>
            <p className="muted">Same start and end means no quiet hours.</p>
          </section>

          <section className="device-card">
            <fieldset className="choice-group">
              <legend>Sound</legend>
              {CHIME_SOUNDS.map((s) => (
                <label key={s} className={`choice${config.sound === s ? ' selected' : ''}`}>
                  <input type="radio" name="sound" checked={config.sound === s} onChange={() => update({ sound: s })} />
                  {SOUND_LABEL[s]}
                </label>
              ))}
            </fieldset>

            <label className="field">
              Repeat {config.repetitions} {config.repetitions === 1 ? 'time' : 'times'}
              <input type="range" min={1} max={5} step={1} value={config.repetitions} onChange={(e) => update({ repetitions: Number(e.target.value) })} />
            </label>
            <label className="field">
              Volume {Math.round(config.volume * 100)}%
              <input type="range" min={0} max={1} step={0.05} value={config.volume} onChange={(e) => update({ volume: Number(e.target.value) })} />
            </label>
            <p className="muted">Displays may limit volume. Their own volume setting still applies.</p>

            <button type="button" className="btn btn-big btn-primary" onClick={() => void preview()}>
              🔔 Play a preview
            </button>
          </section>

          <section className="device-card">
            <h2 className="card-title">Schedule</h2>
            <dl className="status-list">
              <dt>Next chime</dt>
              <dd>{status?.enabled ? (status.next ? `${fmt(status.next.localTime)}, ${status.next.localDate}` : 'none in the next two weeks') : 'Chimes are off'}</dd>
              <dt>Last chime</dt>
              <dd>{status?.lastFired ? `${fmt(status.lastFired.localTime)}, ${status.lastFired.localDate}` : 'none yet'}</dd>
              <dt>Time zone</dt>
              <dd>{config.timeZone}</dd>
            </dl>
            {localZone !== config.timeZone && (
              <button type="button" className="btn" onClick={() => update({ timeZone: localZone })}>
                Use this computer&apos;s time zone ({localZone})
              </button>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
