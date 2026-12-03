import {
  type Audience,
  AVATAR_KEYS,
  HOUSEHOLD_TYPE_INFO,
  HOUSEHOLD_TYPES,
  type HouseholdType,
  PROFILE_COLORS,
  suggestHousehold,
  type TemplatePack,
  type TemplateRoutine,
  templatesFor,
} from '@family-hq/shared';
import { useEffect, useMemo, useState } from 'react';
import { avatar, taskIcon } from '../icons';
import { api, ApiError } from './api';

interface DraftMember {
  key: string;
  displayName: string;
  role: 'parent' | 'child' | 'guest';
  audience: Audience;
  avatar: string;
  color: string;
  templateKeys: string[];
}

const AUDIENCE_LABEL: Record<Audience, string> = {
  'young-child': 'Young child',
  'school-age': 'School-age',
  teen: 'Teen',
  adult: 'Adult',
};

const STEPS = ['Household', 'People', 'Routines', 'Finish'] as const;

let keySeq = 0;
const nextKey = () => `k${++keySeq}`;

/** Onboarding (R1.10): suggestions by household type that the parent can accept, edit, or skip. */
export function Onboarding({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [pack, setPack] = useState<TemplatePack | null>(null);
  const [step, setStep] = useState(0);
  const [type, setType] = useState<HouseholdType | null>(null);
  const [members, setMembers] = useState<DraftMember[]>([]);
  const [name, setName] = useState('Our Family');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<{ packs: TemplatePack[] }>('GET', '/api/templates')
      .then((r) => setPack(mergePacks(r.packs)))
      .catch(() => setError('Could not load the routine library.'));
  }, []);

  const chooseType = (t: HouseholdType) => {
    if (!pack) return;
    setType(t);
    setMembers(suggestHousehold(t, pack).map((m) => ({ ...m, key: nextKey() })));
    setName(t === 'individual' ? 'My Home' : t === 'roommates' ? 'Our Place' : 'Our Family');
    setStep(1);
  };

  const patch = (key: string, p: Partial<DraftMember>) => setMembers((ms) => ms.map((m) => (m.key === key ? { ...m, ...p } : m)));

  const addPerson = () => {
    if (!pack) return;
    const i = members.length;
    const audience: Audience = type === 'young-children' ? 'young-child' : type === 'school-age' ? 'school-age' : 'adult';
    setMembers((ms) => [
      ...ms,
      {
        key: nextKey(),
        displayName: `Person ${i + 1}`,
        role: audience === 'adult' ? 'parent' : 'child',
        audience,
        avatar: AVATAR_KEYS[(i * 3 + 2) % AVATAR_KEYS.length] ?? 'owl',
        color: PROFILE_COLORS[i % PROFILE_COLORS.length] ?? '#7c5cff',
        templateKeys: [],
      },
    ]);
  };

  const names = members.map((m) => m.displayName.trim().toLowerCase());
  const peopleProblem =
    members.length === 0
      ? 'Add at least one person.'
      : names.some((n) => !n)
        ? 'Everyone needs a name.'
        : new Set(names).size !== names.length
          ? 'Each person needs a different name.'
          : !members.some((m) => m.role === 'parent')
            ? 'At least one person should be a parent or adult.'
            : null;

  const finish = async () => {
    setSaving(true);
    setError(null);
    try {
      await api('POST', '/api/admin/setup', {
        householdName: name.trim() || 'Our Family',
        members: members.map((m) => ({
          displayName: m.displayName.trim(),
          avatar: m.avatar,
          color: m.color,
          role: m.role,
          templateKeys: m.templateKeys,
        })),
      });
      onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="devices-screen onboarding">
      <header className="devices-head">
        <button type="button" className="btn btn-ghost" onClick={step === 0 ? onCancel : () => setStep(step - 1)}>
          ← {step === 0 ? 'Cancel' : 'Back'}
        </button>
        <ol className="steps" aria-label="Setup steps">
          {STEPS.map((s, i) => (
            <li key={s} className={i === step ? 'current' : i < step ? 'done' : ''} aria-current={i === step ? 'step' : undefined}>
              {s}
            </li>
          ))}
        </ol>
      </header>

      {error && (
        <div className="callout callout-error" role="alert">
          {error}
        </div>
      )}

      {step === 0 && (
        <section>
          <h1 className="step-title">Who lives here?</h1>
          <p className="muted">We'll suggest people and routines. You can change or skip any of it.</p>
          <div className="type-grid">
            {HOUSEHOLD_TYPES.map((t) => (
              <button key={t} type="button" className="type-card" disabled={!pack} onClick={() => chooseType(t)}>
                <span className="type-icon" aria-hidden="true">
                  {HOUSEHOLD_TYPE_INFO[t].icon}
                </span>
                <strong>{HOUSEHOLD_TYPE_INFO[t].title}</strong>
                <span className="muted">{HOUSEHOLD_TYPE_INFO[t].description}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {step === 1 && (
        <section>
          <h1 className="step-title">The people</h1>
          <p className="muted">Use first names or nicknames. They stay on your own computer.</p>
          <div className="people-grid">
            {members.map((m) => (
              <PersonEditor key={m.key} m={m} onChange={(p) => patch(m.key, p)} onRemove={() => setMembers((ms) => ms.filter((x) => x.key !== m.key))} pack={pack} />
            ))}
            <button type="button" className="hub-card add-card" onClick={addPerson}>
              <span className="hub-icon" aria-hidden="true">
                ＋
              </span>
              <strong>Add a person</strong>
            </button>
          </div>
          {peopleProblem && <div className="callout callout-info">{peopleProblem}</div>}
          <div className="wizard-nav">
            <button type="button" className="btn btn-big btn-primary" disabled={!!peopleProblem} onClick={() => setStep(2)}>
              Next: routines →
            </button>
          </div>
        </section>
      )}

      {step === 2 && pack && (
        <section>
          <h1 className="step-title">Routines</h1>
          <p className="muted">Suggested routines are ticked. Tap to add or remove. You can edit them later in Settings → Family.</p>
          {members.map((m) => (
            <RoutinePicker key={m.key} m={m} pack={pack} onChange={(keys) => patch(m.key, { templateKeys: keys })} />
          ))}
          <div className="wizard-nav">
            <button type="button" className="btn btn-big btn-primary" onClick={() => setStep(3)}>
              Next →
            </button>
          </div>
        </section>
      )}

      {step === 3 && (
        <section>
          <h1 className="step-title">Almost done</h1>
          <label className="field household-name">
            Household name
            <input type="text" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <ul className="summary">
            {members.map((m) => (
              <li key={m.key} style={{ ['--member' as string]: m.color }}>
                <span className="summary-avatar" aria-hidden="true">
                  {avatar(m.avatar)}
                </span>
                <strong>{m.displayName}</strong>
                <span className="muted">
                  {m.templateKeys.length} routine{m.templateKeys.length === 1 ? '' : 's'}
                </span>
              </li>
            ))}
          </ul>
          <div className="callout">This replaces the demo family. Today's ticks for the demo are removed.</div>
          <div className="wizard-nav">
            <button type="button" className="btn btn-big btn-primary" disabled={saving} onClick={() => void finish()}>
              {saving ? 'Saving…' : 'Create our household'}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

function PersonEditor({ m, onChange, onRemove, pack }: { m: DraftMember; onChange: (p: Partial<DraftMember>) => void; onRemove: () => void; pack: TemplatePack | null }) {
  return (
    <section className="device-card person" style={{ ['--member' as string]: m.color }}>
      <div className="person-top">
        <span className="person-avatar" aria-hidden="true">
          {avatar(m.avatar)}
        </span>
        <label className="field grow">
          Name
          <input type="text" maxLength={40} value={m.displayName} onChange={(e) => onChange({ displayName: e.target.value })} />
        </label>
      </div>
      <fieldset className="choice-group">
        <legend>Age group</legend>
        {(Object.keys(AUDIENCE_LABEL) as Audience[]).map((a) => (
          <label key={a} className={`choice${m.audience === a ? ' selected' : ''}`}>
            <input
              type="radio"
              name={`aud-${m.key}`}
              checked={m.audience === a}
              onChange={() =>
                onChange({
                  audience: a,
                  role: a === 'adult' ? 'parent' : 'child',
                  // Re-suggest routines for the new age group.
                  ...(pack ? { templateKeys: suggestHouseholdFor(pack, a) } : {}),
                })
              }
            />
            {AUDIENCE_LABEL[a]}
          </label>
        ))}
      </fieldset>
      <div className="swatches" role="radiogroup" aria-label="Avatar">
        {AVATAR_KEYS.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={m.avatar === k} aria-label={k} className={`swatch-avatar${m.avatar === k ? ' on' : ''}`} onClick={() => onChange({ avatar: k })}>
            {avatar(k)}
          </button>
        ))}
      </div>
      <div className="swatches" role="radiogroup" aria-label="Color">
        {PROFILE_COLORS.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={m.color === c} aria-label={`Color ${c}`} className={`swatch${m.color === c ? ' on' : ''}`} style={{ background: c }} onClick={() => onChange({ color: c })} />
        ))}
      </div>
      <button type="button" className="btn btn-ghost" onClick={onRemove}>
        Remove {m.displayName || 'person'}
      </button>
    </section>
  );
}

function suggestHouseholdFor(pack: TemplatePack, a: Audience): string[] {
  const t = a === 'young-child' ? 'young-children' : a === 'adult' ? 'individual' : 'school-age';
  const roster = suggestHousehold(t, pack);
  return (roster.find((r) => r.audience === a) ?? roster[0])?.templateKeys ?? [];
}

function RoutinePicker({ m, pack, onChange }: { m: DraftMember; pack: TemplatePack; onChange: (keys: string[]) => void }) {
  const options = useMemo(() => templatesFor(pack, m.audience), [pack, m.audience]);
  const toggle = (k: string) => onChange(m.templateKeys.includes(k) ? m.templateKeys.filter((x) => x !== k) : [...m.templateKeys, k]);
  return (
    <section className="device-card routine-picker" style={{ ['--member' as string]: m.color }}>
      <h2 className="card-title">
        <span aria-hidden="true">{avatar(m.avatar)}</span> {m.displayName}
      </h2>
      <div className="routine-options">
        {options.map((t) => (
          <RoutineOption key={t.key} t={t} on={m.templateKeys.includes(t.key)} onToggle={() => toggle(t.key)} />
        ))}
      </div>
    </section>
  );
}

function RoutineOption({ t, on, onToggle }: { t: TemplateRoutine; on: boolean; onToggle: () => void }) {
  return (
    <button type="button" className={`routine-option${on ? ' on' : ''}`} aria-pressed={on} onClick={onToggle}>
      <span className="routine-check" aria-hidden="true">
        {on ? '✓' : ''}
      </span>
      <span className="routine-text">
        <strong>{t.name}</strong>
        <span className="muted">
          {t.tasks.slice(0, 3).map((x) => `${taskIcon(x.icon)} ${x.title}`).join(' · ')}
          {t.tasks.length > 3 ? ' …' : ''}
        </span>
      </span>
      <span className="routine-cat">{t.category.replace('-', ' ')}</span>
    </button>
  );
}

/** One pack view with keys unique across packs (first wins, as on the server). */
export function mergePacks(packs: TemplatePack[]): TemplatePack {
  const seen = new Set<string>();
  const routines: TemplateRoutine[] = [];
  for (const p of packs) {
    for (const r of p.routines) {
      if (seen.has(r.key)) continue;
      seen.add(r.key);
      routines.push(r);
    }
  }
  return { id: 'all', name: 'All templates', version: 1, routines };
}
