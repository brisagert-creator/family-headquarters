import {
  AGE_BANDS,
  type AgeBand,
  AVATAR_KEYS,
  DEFAULT_OVER_PERCENT,
  defaultFoodGoals,
  defaultFoodPlan,
  FOOD_GROUP_INFO,
  FOOD_GROUPS,
  type FoodGoals,
  type FoodPlan,
  MAX_SERVINGS,
  MYPLATE_DAILY,
  type Member,
  PROFILE_COLORS,
  type Recurrence,
  type Routine,
  SWEETS_INFO,
  TEMPLATE_CATEGORIES,
  type TemplatePack,
} from '@family-hq/shared';
import { useCallback, useEffect, useState } from 'react';
import { avatar, taskIcon } from '../icons';
import { api, ApiError } from './api';
import { mergePacks } from './Onboarding';

interface HouseholdView {
  householdName: string;
  demo: boolean;
  members: Member[];
  routines: Routine[];
  announcements: { id: string; body: string }[];
  foodPlans: Record<string, FoodPlan>;
}

const BAND_LABEL: Record<AgeBand, string> = { '2-3': 'Ages 2-3', '4-8': 'Ages 4-8', '9-13': 'Ages 9-13', '14-18': 'Ages 14-18' };

function FoodPlanEditor({ plan, onSave }: { plan: FoodPlan | undefined; onSave: (p: FoodPlan) => void }) {
  const current: FoodPlan = plan ?? defaultFoodPlan('4-8', false);
  const [goals, setGoals] = useState<FoodGoals>(current.goals);
  useEffect(() => setGoals(plan?.goals ?? defaultFoodGoals('4-8')), [plan]);
  return (
    <div className="food-plan">
      <label className="switch-row">
        <span>
          <strong>Food groups</strong>
          <br />
          <span className="muted">{current.enabled ? `On · ${BAND_LABEL[current.band]}` : 'Off'}</span>
        </span>
        <input type="checkbox" className="switch" checked={current.enabled} onChange={(e) => onSave({ ...current, goals, enabled: e.target.checked })} />
      </label>
      {current.enabled && (
        <>
          <label className="field">
            Age band (sets MyPlate goals)
            <select value={current.band} onChange={(e) => onSave({ ...current, band: e.target.value as AgeBand, goals: defaultFoodGoals(e.target.value as AgeBand) })}>
              {AGE_BANDS.map((b) => (
                <option key={b} value={b}>
                  {BAND_LABEL[b]}
                </option>
              ))}
            </select>
          </label>
          <div className="goal-grid">
            {FOOD_GROUPS.map((g) => (
              <label key={g} className="goal" title={`MyPlate for ${BAND_LABEL[current.band]}: ${MYPLATE_DAILY[current.band][g]} a day. One tap = ${FOOD_GROUP_INFO[g].serving}.`}>
                <span aria-hidden="true">{FOOD_GROUP_INFO[g].icon}</span>
                <input
                  type="number"
                  min={0}
                  max={MAX_SERVINGS}
                  aria-label={`${FOOD_GROUP_INFO[g].label} goal`}
                  value={goals[g]}
                  onChange={(e) => setGoals({ ...goals, [g]: Math.max(0, Math.min(MAX_SERVINGS, Math.round(Number(e.target.value) || 0))) })}
                  onBlur={() => goals[g] !== current.goals[g] && onSave({ ...current, goals })}
                />
                <span className="muted">{FOOD_GROUP_INFO[g].label}</span>
              </label>
            ))}
          </div>
          <div className="goal-grid">
            <label className="goal" title={`One tap = ${SWEETS_INFO.serving}`}>
              <span aria-hidden="true">{SWEETS_INFO.icon}</span>
              <input
                type="number"
                min={0}
                max={10}
                aria-label="Sweets limit per day"
                defaultValue={current.sweetsLimit}
                key={`s${current.sweetsLimit}`}
                onBlur={(e) => {
                  const v = Math.max(0, Math.min(10, Math.round(Number(e.target.value) || 0)));
                  if (v !== current.sweetsLimit) onSave({ ...current, goals, sweetsLimit: v });
                }}
              />
              <span className="muted">Sweets limit</span>
            </label>
            <label className="goal" title="A group is highlighted as 'Lots!' when it goes this many percent past its goal. Vegetables never warn.">
              <span aria-hidden="true">⚠️</span>
              <input
                type="number"
                min={10}
                max={300}
                step={10}
                aria-label="Highlight a group when this percent over its goal"
                defaultValue={current.overPercent}
                key={`o${current.overPercent}`}
                onBlur={(e) => {
                  const v = Math.max(10, Math.min(300, Math.round(Number(e.target.value) || DEFAULT_OVER_PERCENT)));
                  if (v !== current.overPercent) onSave({ ...current, goals, overPercent: v });
                }}
              />
              <span className="muted">% over</span>
            </label>
          </div>
          <p className="fine-print">
            Sweets: one tap is one small treat (about 2 tsp, 8 g added sugar). The default limit of 3 stays under the American Heart
            Association's 25 g a day for ages 2-18 (none under 2). "% over" highlights a group as "Lots!" once it passes its goal by that
            much; MyPlate amounts are targets, not maximums, so this threshold is your choice. Vegetables never warn.
          </p>
          <p className="fine-print">
            Goals are taps per day: ½ cup fruit or veg, 1 oz grains or protein, 1 cup dairy. Defaults follow USDA MyPlate for the age band
            (the lower amount where boys' and girls' amounts differ). General guidance, not medical advice; follow your child's doctor.
          </p>
        </>
      )}
    </div>
  );
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function describe(r: Recurrence): string {
  switch (r.kind) {
    case 'daily':
      return 'Every day';
    case 'weekdays':
      return 'School days';
    case 'weekends':
      return 'Weekends';
    case 'weekly':
      return [...r.days].sort().map((d) => DAYS[d]).join(', ');
    case 'once':
      return `On ${r.date}`;
  }
}

export function FamilyScreen({ onBack }: { onBack: () => void }) {
  const [view, setView] = useState<HouseholdView | null>(null);
  const [pack, setPack] = useState<TemplatePack | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(() => {
    api<HouseholdView>('GET', '/api/admin/household')
      .then(setView)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load the family.'));
  }, []);

  useEffect(() => {
    load();
    api<{ packs: TemplatePack[] }>('GET', '/api/templates')
      .then((r) => setPack(mergePacks(r.packs)))
      .catch(() => undefined);
  }, [load]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setError(null);
    try {
      await fn();
      setNotice(ok);
      load();
    } catch (e) {
      setNotice(null);
      setError(e instanceof ApiError ? e.message : 'Something went wrong.');
    }
  };

  return (
    <div className="devices-screen">
      <header className="devices-head">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          ← Settings
        </button>
        <div className="devices-title">
          <h1>Family</h1>
          <p>Changes show on every dashboard right away.</p>
        </div>
      </header>

      {error && (
        <div className="callout callout-error" role="alert">
          {error}
        </div>
      )}
      {notice && !error && (
        <div className="callout callout-ok" role="status">
          {notice}
        </div>
      )}
      {view === null && !error && <div className="callout">Loading…</div>}

      {view && (
        <>
          <HouseholdName name={view.householdName} onSave={(n) => void run(() => api('PUT', '/api/admin/household-name', { householdName: n }), 'Name saved.')} />

          <div className="family-grid">
            {view.members.map((m) => (
              <MemberPanel
                key={m.id}
                member={m}
                routines={view.routines.filter((r) => r.memberId === m.id)}
                pack={pack}
                foodPlan={view.foodPlans?.[m.id]}
                onSaveFood={(p) => void run(() => api('PUT', `/api/admin/members/${m.id}/food`, p), 'Food groups saved.')}
                onAddRoutine={(key) => void run(() => api('POST', `/api/admin/members/${m.id}/routines`, { templateKey: key }), 'Routine added.')}
                onRemoveRoutine={(id) => void run(() => api('DELETE', `/api/admin/routines/${id}`), 'Routine removed.')}
                onRemove={() => {
                  if (confirm(`Remove ${m.displayName} and their routines?`)) void run(() => api('DELETE', `/api/admin/members/${m.id}`), `${m.displayName} removed.`);
                }}
              />
            ))}
            <AddMember count={view.members.length} onAdd={(m) => void run(() => api('POST', '/api/admin/members', m), `${m.displayName} added.`)} />
          </div>

          <Announcements
            items={view.announcements}
            onAdd={(body) => void run(() => api('POST', '/api/admin/announcements', { body }), 'Announcement posted.')}
            onRemove={(id) => void run(() => api('DELETE', `/api/admin/announcements/${id}`), 'Announcement removed.')}
          />
        </>
      )}
    </div>
  );
}

function HouseholdName({ name, onSave }: { name: string; onSave: (n: string) => void }) {
  const [value, setValue] = useState(name);
  useEffect(() => setValue(name), [name]);
  return (
    <section className="device-card name-row">
      <label className="field grow">
        Household name
        <input type="text" maxLength={60} value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      <button type="button" className="btn" disabled={!value.trim() || value === name} onClick={() => onSave(value.trim())}>
        Save
      </button>
    </section>
  );
}

function MemberPanel({
  member,
  routines,
  pack,
  foodPlan,
  onSaveFood,
  onAddRoutine,
  onRemoveRoutine,
  onRemove,
}: {
  member: Member;
  routines: Routine[];
  pack: TemplatePack | null;
  foodPlan: FoodPlan | undefined;
  onSaveFood: (p: FoodPlan) => void;
  onAddRoutine: (key: string) => void;
  onRemoveRoutine: (id: string) => void;
  onRemove: () => void;
}) {
  const [category, setCategory] = useState<string>('');
  const options = pack?.routines.filter((t) => !category || t.category === category) ?? [];
  return (
    <section className="device-card member-panel" style={{ ['--member' as string]: member.color }}>
      <div className="person-top">
        <span className="person-avatar" aria-hidden="true">
          {avatar(member.avatar)}
        </span>
        <div className="grow">
          <h2 className="card-title">{member.displayName}</h2>
          <span className="muted">{member.role === 'parent' ? 'Parent / adult' : member.role === 'child' ? 'Child' : 'Guest'}</span>
        </div>
      </div>

      {routines.length === 0 ? (
        <p className="muted">No routines yet.</p>
      ) : (
        <ul className="routine-list">
          {routines.map((r) => (
            <li key={r.id}>
              <div className="grow">
                <strong>{r.name}</strong> <span className="muted">· {describe(r.recurrence)}</span>
                <div className="muted">{r.tasks.map((t) => `${taskIcon(t.icon)} ${t.title}`).join('  ')}</div>
              </div>
              <button type="button" className="icon-btn" aria-label={`Remove ${r.name} from ${member.displayName}`} onClick={() => onRemoveRoutine(r.id)}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="add-routine">
        <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {TEMPLATE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c.replace('-', ' ')}
            </option>
          ))}
        </select>
        <select
          aria-label={`Add a routine for ${member.displayName}`}
          value=""
          onChange={(e) => e.target.value && onAddRoutine(e.target.value)}
        >
          <option value="">＋ Add a routine…</option>
          {options.map((t) => (
            <option key={t.key} value={t.key}>
              {t.name} ({t.category.replace('-', ' ')}, {describe(t.recurrence)})
            </option>
          ))}
        </select>
      </div>

      <FoodPlanEditor plan={foodPlan} onSave={onSaveFood} />

      <button type="button" className="btn btn-ghost danger" onClick={onRemove}>
        Remove {member.displayName}
      </button>
    </section>
  );
}

function AddMember({ count, onAdd }: { count: number; onAdd: (m: Omit<Member, 'id'>) => void }) {
  const [name, setName] = useState('');
  const [role, setRole] = useState<Member['role']>('child');
  return (
    <section className="device-card add-member">
      <h2 className="card-title">Add a person</h2>
      <label className="field">
        Name
        <input type="text" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <fieldset className="choice-group">
        <legend>Role</legend>
        {(['child', 'parent', 'guest'] as const).map((r) => (
          <label key={r} className={`choice${role === r ? ' selected' : ''}`}>
            <input type="radio" name="new-role" checked={role === r} onChange={() => setRole(r)} />
            {r === 'parent' ? 'Parent / adult' : r === 'child' ? 'Child' : 'Guest'}
          </label>
        ))}
      </fieldset>
      <button
        type="button"
        className="btn btn-primary"
        disabled={!name.trim()}
        onClick={() => {
          onAdd({
            displayName: name.trim(),
            role,
            avatar: AVATAR_KEYS[(count * 3 + 2) % AVATAR_KEYS.length] ?? 'owl',
            color: PROFILE_COLORS[count % PROFILE_COLORS.length] ?? '#7c5cff',
          });
          setName('');
        }}
      >
        Add
      </button>
    </section>
  );
}

function Announcements({ items, onAdd, onRemove }: { items: { id: string; body: string }[]; onAdd: (b: string) => void; onRemove: (id: string) => void }) {
  const [text, setText] = useState('');
  return (
    <section className="device-card announcements-admin">
      <h2 className="card-title">📣 Announcements</h2>
      <ul className="routine-list">
        {items.map((a) => (
          <li key={a.id}>
            <span className="grow">{a.body}</span>
            <button type="button" className="icon-btn" aria-label={`Remove announcement: ${a.body}`} onClick={() => onRemove(a.id)}>
              ×
            </button>
          </li>
        ))}
      </ul>
      <div className="add-time">
        <input type="text" maxLength={500} placeholder="e.g. Pizza night on Friday!" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && text.trim() && (onAdd(text.trim()), setText(''))} />
        <button type="button" className="btn" disabled={!text.trim()} onClick={() => (onAdd(text.trim()), setText(''))}>
          Post
        </button>
      </div>
    </section>
  );
}
