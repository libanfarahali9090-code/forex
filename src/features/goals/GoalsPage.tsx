import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button, Card, Empty, ErrorNote, Input, PageHeader, Select, Spinner, useToast } from '../../components/ui';
import { formatDate, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { fetchGoals, GOAL_KINDS, isDone, percent, type Goal, type GoalKind } from './data';

const link = 'tap py-1 text-sm';

export default function GoalsPage() {
  const profile = useAuth().profile!;
  const toast = useToast();
  const [goals, setGoals] = useState<Goal[]>();
  const [kind, setKind] = useState<GoalKind>('study');
  const [editing, setEditing] = useState<Goal | null>(null);
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const counted = kind !== 'checklist' && kind !== 'weekly_review';

  const load = useCallback(async () => {
    try { setGoals(await fetchGoals(profile.id)); } catch { setError('Could not load your goals.'); }
  }, [profile.id]);
  useEffect(() => { void load(); }, [load]);

  function reset() {
    setEditing(null);
    setRound((n) => n + 1);
    setError('');
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const title = String(form.get('title') ?? '').trim();
    const target = counted ? Number(form.get('target')) || null : null;
    if (!title) return setError('Enter a title.');
    if (target !== null && (!Number.isInteger(target) || target < 1)) return setError('The target must be a whole number above zero.');
    const row = { kind, title, target, due_date: kind === 'checklist' ? null : String(form.get('due_date') ?? '') || null };
    setBusy(true);
    const saved = editing
      ? await supabase.from('goals').update(row).eq('id', editing.id)
      : await supabase.from('goals').insert(row);
    setBusy(false);
    if (saved.error) return setError('Could not save this goal.');
    toast('Goal saved');
    reset();
    await load();
  }

  async function change(goal: Goal, values: Partial<Goal>) {
    // Show the change at once; reloading afterwards restores the saved value if it failed.
    setGoals((list) => list?.map((g) => (g.id === goal.id ? { ...g, ...values } : g)));
    const { error } = await supabase.from('goals').update(values).eq('id', goal.id);
    setError(error ? 'Could not update this goal.' : '');
    await load();
  }

  async function remove(goal: Goal) {
    if (!window.confirm(`Delete "${goal.title}"?`)) return;
    const { error } = await supabase.from('goals').delete().eq('id', goal.id);
    if (error) return setError('Could not delete this goal.');
    if (editing?.id === goal.id) reset();
    await load();
  }

  const row = (g: Goal) => {
    const done = isDone(g, profile.timezone);
    return (
      <li key={g.id} className="grid gap-2 py-3 text-sm">
        <label className="flex min-h-8 items-start gap-3">
          <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-accent" checked={done}
            onChange={(e) => change(g, { completed_at: e.target.checked ? new Date().toISOString() : null })} />
          <span className="min-w-0">
            <span className={`block font-medium break-words ${done ? 'text-muted line-through' : ''}`}>{g.title}</span>
            {g.due_date && <span className="block text-xs text-muted">Due {formatDate(g.due_date)}</span>}
          </span>
        </label>
        {g.target !== null && (
          <div className="flex items-center gap-3 pl-7">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-label={g.title} aria-valuenow={percent(g)} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full bg-accent" style={{ width: `${percent(g)}%` }} />
            </div>
            <span className="tabular-nums text-muted">{g.progress} / {g.target}</span>
            <Button variant="secondary" aria-label={`One less for ${g.title}`} disabled={g.progress === 0} onClick={() => change(g, { progress: g.progress - 1 })}>−</Button>
            <Button variant="secondary" aria-label={`One more for ${g.title}`} onClick={() => change(g, { progress: g.progress + 1 })}>+</Button>
          </div>
        )}
        <span className="flex gap-4 pl-7">
          <button type="button" className={`${link} text-accent`} onClick={() => { setEditing(g); setKind(g.kind); setError(''); }}>Edit</button>
          <button type="button" className={`${link} text-danger`} onClick={() => remove(g)}>Delete</button>
        </span>
      </li>
    );
  };

  const group = (title: string, kinds: GoalKind[], empty: string) => {
    const list = goals!.filter((g) => kinds.includes(g.kind));
    return (
      <Card title={title}>
        {list.length === 0 ? <Empty>{empty}</Empty> : <ul className="divide-y divide-line">{list.map(row)}</ul>}
      </Card>
    );
  };

  return (
    <>
      <PageHeader title="Goals & Discipline" />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <Card title={editing ? 'Edit goal' : 'Add a goal'}>
          <form key={`${editing?.id ?? 'new'}-${round}`} onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
            <Select label="Type" value={kind} onChange={(e) => setKind(e.target.value as GoalKind)}>
              {Object.entries(GOAL_KINDS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
            <Input label="Goal" name="title" defaultValue={editing?.title} maxLength={200} required />
            {counted && <Input label="Target (optional)" name="target" type="number" min={1} defaultValue={editing?.target ?? ''} hint="For example 3 books or 50 historical records." />}
            {kind !== 'checklist' && <Input label="Due date (optional)" name="due_date" type="date" defaultValue={editing?.due_date ?? ''} />}
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit" busy={busy}>{editing ? 'Update goal' : 'Add goal'}</Button>
              {editing && <Button variant="secondary" onClick={reset}>Cancel</Button>}
            </div>
          </form>
        </Card>
        <ErrorNote>{error}</ErrorNote>
        {!goals ? !error && <Spinner /> : (
          <div className="grid gap-4 lg:grid-cols-2">
            {group('Learning goals', ['study', 'reading', 'backtesting', 'research'], 'No goals yet.')}
            <div className="grid content-start gap-4">
              {group('Today\'s checklist', ['checklist'], 'Add the things you want to do every day.')}
              {group('Weekly reviews', ['weekly_review'], 'No weekly reviews planned.')}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
