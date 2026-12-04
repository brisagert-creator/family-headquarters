import type { FoodGroup, SnapshotMember, SnapshotTask } from '@family-hq/shared';
import { FoodRow } from './FoodRow';
import { HomeworkList } from './HomeworkList';
import { TutorialCard } from './TutorialCard';
import { useEffect, useMemo, useReducer, useState } from 'react';
import { playChime } from './audio';
import { avatar, taskIcon } from './icons';
import { type Connection, initialState, reducer, viewMembers } from './store';
import type { Transport } from './transport/types';

interface AppProps {
  transport: Transport;
  /** Receiver mode: touch-only kiosk on a Cast display. */
  kiosk?: boolean;
  /** Shows the "Displays" button (browser mode with a server). */
  onOpenDisplays?: () => void;
  /** Shows the "Settings" button (browser mode with a server). */
  onOpenSettings?: () => void;
}

export function App({ transport, kiosk = false, onOpenDisplays, onOpenSettings }: AppProps) {
  const [state, dispatch] = useReducer(reducer, initialState);

  useEffect(() => {
    transport.start({
      onMessage: (msg) => dispatch({ type: 'message', msg }),
      onConnection: (connection) => dispatch({ type: 'connection', connection }),
    });
    const t = setInterval(() => dispatch({ type: 'expire', now: Date.now() }), 1000);
    return () => {
      clearInterval(t);
      transport.stop();
    };
  }, [transport]);

  // Play each new chime once (the reducer already dropped repeats) and show it for a few seconds.
  const [chimeBanner, setChimeBanner] = useState<string | null>(null);
  useEffect(() => {
    const c = state.chime;
    if (!c) return;
    void playChime(c.sound, c.repetitions, c.volume);
    setChimeBanner(c.preview ? 'Chime preview' : formatChimeTime(c.localTime));
    const t = setTimeout(() => setChimeBanner(null), 6000);
    return () => clearTimeout(t);
  }, [state.chime]);

  useEffect(() => {
    if (!state.notice) return;
    const t = setTimeout(() => dispatch({ type: 'dismiss' }), 5000);
    return () => clearTimeout(t);
  }, [state.notice]);

  // Hide at once on tap; reset when the server shows the card again.
  const [tutorialHidden, setTutorialHidden] = useState(false);
  const tutorialOn = state.snapshot?.tutorial === true;
  useEffect(() => {
    if (!tutorialOn) setTutorialHidden(false);
  }, [tutorialOn]);

  const members = useMemo(() => viewMembers(state), [state]);
  const snap = state.snapshot;
  const timeZone = snap?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

  const toggle = (m: SnapshotMember, t: SnapshotTask) => {
    const id = crypto.randomUUID();
    const done = !t.done;
    dispatch({ type: 'toggle', pending: { id, memberId: m.id, taskId: t.taskId, done, at: Date.now() } });
    transport.setTask({ v: 1, type: 'task.set', id, memberId: m.id, taskId: t.taskId, done });
  };

  return (
    <div className={`app${kiosk ? ' kiosk' : ''}`}>
      <header className="topbar">
        <Clock timeZone={timeZone} />
        <div className="topbar-info">
          <div className="household">{snap?.householdName ?? 'Family HQ'}</div>
          <TodayLine timeZone={timeZone} />
        </div>
        <div className="topbar-status">
          {snap?.demo && <span className="pill pill-demo">Demo</span>}
          <ConnectionPill connection={state.connection} />
          {onOpenSettings && (
            <button type="button" className="btn btn-displays" onClick={onOpenSettings}>
              <span aria-hidden="true">⚙️</span> Settings
            </button>
          )}
          {onOpenDisplays && (
            <button type="button" className="btn btn-displays" onClick={onOpenDisplays}>
              <span aria-hidden="true">📺</span> Displays
            </button>
          )}
        </div>
      </header>

      <main className="members" aria-label="Household members">
        {snap === null ? (
          <div className="empty">
            {state.connection === 'offline' ? 'Waiting for Family HQ…' : 'Loading…'}
          </div>
        ) : (
          members.map((m) => (
            <MemberCard
              key={m.id}
              member={m}
              onToggle={(t) => toggle(m, t)}
              onFood={(group, count) => transport.setFood({ v: 1, type: 'food.set', id: crypto.randomUUID(), memberId: m.id, group, count })}
              onHomework={(homeworkId, done) => transport.setHomework({ v: 1, type: 'homework.set', id: crypto.randomUUID(), homeworkId, done })}
            />
          ))
        )}
      </main>

      {snap && snap.announcements.length > 0 && (
        <footer className="announcements" aria-label="Announcements">
          <span className="announce-icon" aria-hidden="true">📣</span>
          <ul>
            {snap.announcements.map((a) => (
              <li key={a.id}>{a.body}</li>
            ))}
          </ul>
        </footer>
      )}

      {snap?.tutorial && !tutorialHidden && (
        <TutorialCard
          onDismiss={() => {
            setTutorialHidden(true);
            transport.dismissTutorial({ v: 1, type: 'tutorial.dismiss', id: crypto.randomUUID() });
          }}
        />
      )}

      <div className="notice" role="status" aria-live="polite">
        {state.notice}
      </div>

      {chimeBanner && (
        <div className="chime-banner" role="status" aria-live="polite">
          <span className="chime-bell" aria-hidden="true">🔔</span>
          <span>{chimeBanner}</span>
        </div>
      )}
    </div>
  );
}

/** "15:00" -> "3:00 PM" (or the locale's own format). */
function formatChimeTime(localTime: string): string {
  const [h, m] = localTime.split(':').map(Number);
  const d = new Date(Date.UTC(2000, 0, 1, h ?? 0, m ?? 0));
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(d);
}

function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

function Clock({ timeZone }: { timeZone: string }) {
  const now = useNow(1000);
  const parts = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone })
    .formatToParts(now);
  const time = parts.filter((p) => p.type !== 'dayPeriod').map((p) => p.value).join('').trim();
  const period = parts.find((p) => p.type === 'dayPeriod')?.value;
  return (
    <div className="clock" role="timer" aria-live="off">
      <span className="clock-time">{time}</span>
      {period && <span className="clock-period">{period}</span>}
    </div>
  );
}

function TodayLine({ timeZone }: { timeZone: string }) {
  const now = useNow(30_000);
  const text = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', timeZone })
    .format(now);
  return <div className="today">{text}</div>;
}

const CONNECTION_LABEL: Record<Connection, string> = {
  connecting: 'Connecting…',
  online: 'Live',
  offline: 'Reconnecting…',
  demo: 'Offline demo',
};

function ConnectionPill({ connection }: { connection: Connection }) {
  return <span className={`pill pill-${connection}`}>{CONNECTION_LABEL[connection]}</span>;
}

function ProgressRing({ value, color }: { value: number; color: string }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <svg className="ring" viewBox="0 0 72 72" aria-hidden="true">
      <circle cx="36" cy="36" r={r} className="ring-track" />
      <circle
        cx="36"
        cy="36"
        r={r}
        className="ring-value"
        style={{ stroke: color, strokeDasharray: c, strokeDashoffset: c * (1 - value) }}
      />
    </svg>
  );
}

function MemberCard({
  member,
  onToggle,
  onFood,
  onHomework,
}: {
  member: SnapshotMember;
  onToggle: (t: SnapshotTask) => void;
  onFood: (group: FoodGroup, count: number) => void;
  onHomework: (id: string, done: boolean) => void;
}) {
  const done = member.tasks.filter((t) => t.done).length;
  const total = member.tasks.length;
  const allDone = total > 0 && done === total;
  const [tab, setTab] = useState<'chores' | 'food'>('chores');
  const foodWarn = member.sweets?.level === 'over' || (member.food ?? []).some((f) => f.warnAbove != null && f.count > f.warnAbove);
  const tabId = `tabs-${member.id}`;
  return (
    <section className="member" style={{ ['--member' as string]: member.color }} aria-label={member.displayName}>
      <div className="member-head">
        <div className="avatar-wrap">
          <ProgressRing value={member.progress} color={member.color} />
          <span className="avatar" aria-hidden="true">{avatar(member.avatar)}</span>
        </div>
        <div>
          <h2 className="member-name">{member.displayName}</h2>
          <div className="member-progress">
            {total === 0 ? 'Nothing today' : allDone ? 'All done! 🎉' : `${done} of ${total} done`}
          </div>
        </div>
      </div>
      {member.food && (
        <div className="tabs" role="tablist" aria-label={`${member.displayName}'s view`}>
          {(
            [
              ['chores', '✅', 'Chores'],
              ['food', '🍎', foodWarn ? 'Food ⚠️' : 'Food'],
            ] as const
          ).map(([key, icon, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              id={`${tabId}-${key}-tab`}
              aria-selected={tab === key}
              aria-controls={`${tabId}-${key}`}
              tabIndex={tab === key ? 0 : -1}
              className={`tab${tab === key ? ' active' : ''}`}
              onClick={() => setTab(key)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') setTab(key === 'chores' ? 'food' : 'chores');
              }}
            >
              <span aria-hidden="true">{icon}</span> {label}
            </button>
          ))}
        </div>
      )}
      <div
        className="chores"
        role={member.food ? 'tabpanel' : undefined}
        id={`${tabId}-chores`}
        aria-labelledby={member.food ? `${tabId}-chores-tab` : undefined}
        hidden={member.food ? tab !== 'chores' : false}
      >
        <ul className="tasks">
          {member.tasks.map((t) => (
            <li key={t.taskId}>
              <button
                type="button"
                className={`task${t.done ? ' done' : ''}`}
                aria-pressed={t.done}
                aria-label={`${t.title}${t.done ? ', done' : ''}. ${member.displayName}`}
                onClick={() => onToggle(t)}
              >
                <span className="task-icon" aria-hidden="true">{taskIcon(t.icon)}</span>
                <span className="task-title">{t.title}</span>
                <span className="task-check" aria-hidden="true">{t.done ? '✓' : ''}</span>
              </button>
            </li>
          ))}
        </ul>
        {member.homework && <HomeworkList items={member.homework} onSet={onHomework} />}
      </div>
      {member.food && (
        <div className="food-panel" role="tabpanel" id={`${tabId}-food`} aria-labelledby={`${tabId}-food-tab`} hidden={tab !== 'food'}>
          <FoodRow member={{ ...member, food: member.food }} onSet={onFood} />
        </div>
      )}
    </section>
  );
}
