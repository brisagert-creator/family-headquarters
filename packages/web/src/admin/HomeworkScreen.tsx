import { addDays, formatDate, type Homework, type Member, SUBJECT_INFO, SUBJECTS, type Subject } from '@family-hq/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { avatar } from '../icons';
import { api, ApiError } from './api';

function localToday() {
  const d = new Date();
  return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() };
}

/** Quick add from a parent's phone: who, what, subject, when. Shows on the dashboards at once. */
export function HomeworkScreen({ onBack }: { onBack: () => void }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [items, setItems] = useState<Homework[]>([]);
  const [memberId, setMemberId] = useState('');
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState<Subject>('math');
  const [due, setDue] = useState(() => formatDate(addDays(localToday(), 1)));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const dates = useMemo(() => {
    const t = localToday();
    return [
      { label: 'Today', value: formatDate(t) },
      { label: 'Tomorrow', value: formatDate(addDays(t, 1)) },
      ...[2, 3, 4, 5, 6].map((n) => {
        const d = addDays(t, n);
        const v = formatDate(d);
        return { label: new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${v}T00:00:00Z`)), value: v };
      }),
    ];
  }, []);

  const load = useCallback(() => {
    api<{ members: Member[] }>('GET', '/api/admin/household')
      .then((v) => {
        const kids = v.members.filter((m) => m.role === 'child');
        const list = kids.length ? kids : v.members;
        setMembers(list);
        setMemberId((id) => id || list[0]?.id || '');
      })
      .catch(() => undefined);
    api<Homework[]>('GET', '/api/admin/homework').then(setItems).catch(() => undefined);
  }, []);
  useEffect(load, [load]);

  const add = async () => {
    try {
      await api('POST', '/api/admin/homework', { memberId, title: title.trim(), subject, due });
      setMsg({ ok: true, text: `Added "${title.trim()}".` });
      setTitle('');
      load();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof ApiError ? e.message : 'Could not add homework.' });
    }
  };
  const remove = async (id: string) => {
    await api('DELETE', `/api/admin/homework/${id}`).catch(() => undefined);
    load();
  };

  const name = (id: string) => members.find((m) => m.id === id)?.displayName ?? '';

  return (
    <div className="devices-screen">
      <header className="devices-head">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          ← Settings
        </button>
        <div className="devices-title">
          <h1>Homework</h1>
          <p>Add it here; kids tick it off on the dashboard or the Nest Hub.</p>
        </div>
      </header>

      <section className="device-card homework-add">
        <div className="swatches" role="radiogroup" aria-label="For">
          {members.map((m) => (
            <button key={m.id} type="button" role="radio" aria-checked={memberId === m.id} className={`choice${memberId === m.id ? ' selected' : ''}`} onClick={() => setMemberId(m.id)}>
              <span aria-hidden="true">{avatar(m.avatar)}</span> {m.displayName}
            </button>
          ))}
        </div>
        <label className="field">
          What
          <input type="text" maxLength={80} placeholder="e.g. Math worksheet p. 14" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && title.trim() && void add()} />
        </label>
        <div className="swatches" role="radiogroup" aria-label="Subject">
          {SUBJECTS.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={subject === s} className={`choice${subject === s ? ' selected' : ''}`} onClick={() => setSubject(s)}>
              <span aria-hidden="true">{SUBJECT_INFO[s].icon}</span> {SUBJECT_INFO[s].label}
            </button>
          ))}
        </div>
        <div className="swatches" role="radiogroup" aria-label="Due">
          {dates.map((d) => (
            <button key={d.value} type="button" role="radio" aria-checked={due === d.value} className={`choice${due === d.value ? ' selected' : ''}`} onClick={() => setDue(d.value)}>
              {d.label}
            </button>
          ))}
          <input type="date" aria-label="Other due date" value={due} onChange={(e) => e.target.value && setDue(e.target.value)} className="date-pick" />
        </div>
        {msg && <div className={`callout ${msg.ok ? 'callout-ok' : 'callout-error'}`}>{msg.text}</div>}
        <button type="button" className="btn btn-big btn-primary" disabled={!memberId || !title.trim()} onClick={() => void add()}>
          Add homework
        </button>
      </section>

      <section className="device-card homework-open">
        <h2 className="card-title">Open now</h2>
        {items.length === 0 ? (
          <p className="muted">Nothing open. 🎉</p>
        ) : (
          <ul className="routine-list">
            {items.map((h) => (
              <li key={h.id}>
                <span aria-hidden="true">{SUBJECT_INFO[h.subject].icon}</span>
                <span className="grow">
                  <strong>{h.title}</strong> <span className="muted">· {name(h.memberId)} · due {h.due}{h.done ? ' · done' : ''}</span>
                </span>
                <button type="button" className="icon-btn" aria-label={`Delete ${h.title}`} onClick={() => void remove(h.id)}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
