import { ArrowLeft, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { TextArea } from '../../components/research';
import { Button, Card, ErrorNote, Input, PageHeader, Spinner, useToast } from '../../components/ui';
import { TEMPLATES, type Rules } from '../../lib/propfirm';
import { supabase } from '../../lib/supabase';
import { PROP_SETUP, useFirms, usePropOwner, type Firm } from './prop';

const size = (n: number) => `$${Number(n).toLocaleString('en-US')}`;
const DRAWDOWNS: [Rules['drawdown'], string][] = [['static', 'Fixed'], ['day', 'Trails daily'], ['trade', 'Trails trades']];
const iconButton = 'flex size-11 shrink-0 items-center justify-center rounded-lg border border-line md:size-9';

function Limit({ label, value, tone = '' }: { label: string; value: string; tone?: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-bg p-2.5 text-center">
      <dd className={`truncate text-sm font-semibold tabular-nums ${tone}`}>{value}</dd>
      <dt className="text-xs text-muted">{label}</dt>
    </div>
  );
}

export default function PropFirmsPage() {
  const { owner, admin } = usePropOwner();
  const toast = useToast();
  const navigate = useNavigate();
  const { firms, missing, reload } = useFirms(owner);
  const [draft, setDraft] = useState<{ id?: string; rules: Rules; round: number }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [inUse, setInUse] = useState('');
  const open = (rules: Rules, id?: string) => { setError(''); setInUse(''); setDraft((d) => ({ id, rules, round: (d?.round ?? 0) + 1 })); };

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!draft) return;
    const form = new FormData(e.currentTarget);
    const text = (n: string) => String(form.get(n) ?? '').trim();
    const optional = (n: string) => (text(n) === '' ? null : Number(text(n)));
    const targets = text('targets') ? text('targets').split(/[,;\s]+/).filter(Boolean).map(Number) : [];
    const rules = {
      name: text('name'), account_size: Number(text('account_size')), risk_pct: Number(text('risk_pct')), targets,
      daily_loss_pct: optional('daily_loss_pct'), max_loss_pct: Number(text('max_loss_pct')), drawdown: text('drawdown') as Rules['drawdown'],
      locks_at_start: form.get('locks_at_start') === 'on', min_days: Number(text('min_days') || 0),
      min_day_profit_pct: Number(text('min_day_profit_pct') || 0), max_days: optional('max_days'),
      consistency_pct: optional('consistency_pct'), max_trades_per_day: optional('max_trades_per_day'), notes: text('notes') || null,
    };
    if (!rules.name) return setError('Enter a name.');
    if (targets.length > 4 || targets.some((t) => !(t > 0))) return setError('Enter up to four profit targets above zero, such as 10, 5.');
    setBusy(true);
    setError('');
    const saved = draft.id
      ? await supabase.from('prop_firms').update(rules).eq('id', draft.id).select('id').single()
      : await supabase.from('prop_firms').insert({ ...rules, owner_id: owner }).select('id').single();
    setBusy(false);
    if (saved.error) return setError('Could not save. Check that every number is in range.');
    toast('Rules saved');
    setDraft(undefined);
    reload();
  }

  async function remove(f: Firm) {
    // Deleting rules in use would move those projects into the personal account figures.
    setInUse('');
    const used = await supabase.from('backtest_projects').select('id', { count: 'exact', head: true }).eq('prop_firm_id', f.id);
    if (used.error) return setError('Could not delete these rules.');
    if (used.count) return setInUse(`"${f.name}" is used by ${used.count} ${used.count === 1 ? 'project' : 'projects'}. Give them other rules or delete them first.`);
    if (!window.confirm(`Delete "${f.name}"?`)) return;
    const { error } = await supabase.from('prop_firms').delete().eq('id', f.id);
    if (error) return setError('Could not delete these rules.');
    reload();
  }

  // With no rule sets yet, the form is shown straight away.
  const editing = draft ?? (firms && !firms.length ? { rules: TEMPLATES[0], round: 0, id: undefined } : undefined);
  const r = editing?.rules ?? TEMPLATES[0];
  const num = (label: string, name: keyof Rules, props: { placeholder?: string; required?: boolean; step?: string } = {}) => (
    <Input label={label} name={name} type="number" inputMode="decimal" min={0} step={props.step ?? '0.01'} required={props.required}
      placeholder={props.placeholder} defaultValue={r[name] === null ? '' : Number(r[name])} />
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:max-w-4xl">
      <div>
        <button type="button" onClick={() => (draft && firms?.length ? setDraft(undefined) : navigate(-1))}
          className="mb-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-accent">
          <ArrowLeft className="size-4" aria-hidden />Back
        </button>
        <PageHeader title={editing ? (editing.id ? 'Edit rules' : 'New rules') : 'Prop firm rules'}
          action={!editing && firms && <Button onClick={() => open(TEMPLATES[0])}><Plus className="size-4" aria-hidden />New</Button>} />
      </div>
      {missing ? <ErrorNote>{PROP_SETUP}</ErrorNote> : !firms ? <Spinner /> : !editing ? (
        <>
          <ErrorNote>{inUse || error}</ErrorNote>
          <ul className="grid gap-3 sm:grid-cols-2">
            {firms.map((f) => (
              <li key={f.id} className="min-w-0 rounded-xl border border-line bg-card p-4 shadow-card">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent/12 text-accent"><ShieldCheck className="size-5" aria-hidden /></span>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-sm font-semibold">{f.name}</h2>
                    <p className="text-xs text-muted tabular-nums">{size(f.account_size)}</p>
                  </div>
                  {admin && <>
                  <button type="button" className={`${iconButton} text-accent`} aria-label={`Edit ${f.name}`} onClick={() => open(f, f.id)}><Pencil className="size-4" aria-hidden /></button>
                  <button type="button" className={`${iconButton} text-danger`} aria-label={`Delete ${f.name}`} onClick={() => remove(f)}><Trash2 className="size-4" aria-hidden /></button>
                  </>}
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2">
                  <Limit label="Target" value={f.targets.length ? f.targets.map((t) => `${Number(t)}%`).join(' · ') : 'Funded'} tone="text-success" />
                  <Limit label="Day loss" value={f.daily_loss_pct ? `${Number(f.daily_loss_pct)}%` : 'None'} tone="text-warn" />
                  <Limit label="Max loss" value={`${Number(f.max_loss_pct)}%`} tone="text-danger" />
                </dl>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          {!editing.id && (
            <div>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Templates">
                {TEMPLATES.map((t) => (
                  <button key={t.name} type="button" aria-pressed={r.name === t.name} onClick={() => open(t)}
                    className={`min-h-11 rounded-full border px-3 text-sm md:min-h-9 ${r.name === t.name ? 'border-accent bg-accent/12 font-semibold text-accent' : 'border-line text-muted'}`}>
                    {t.name}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">Check the numbers with your firm.</p>
            </div>
          )}
          <form key={editing.round} onSubmit={submit} className="grid gap-4">
            <Card>
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2"><Input label="Name" name="name" defaultValue={r.name} maxLength={80} required /></div>
                {num('Account size ($)', 'account_size', { required: true })}
                {num('Risk per trade (%)', 'risk_pct', { required: true })}
                <div className="col-span-2"><Input label="Profit target (%)" name="targets" placeholder="10, 5 for two phases" defaultValue={r.targets.map(Number).join(', ')} /></div>
                {num('Daily loss (%)', 'daily_loss_pct', { placeholder: 'None' })}
                {num('Max loss (%)', 'max_loss_pct', { required: true })}
              </div>
            </Card>
            <details className="rounded-xl border border-line bg-card p-4 shadow-card">
              <summary className="cursor-pointer text-sm font-semibold">More rules</summary>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <fieldset className="col-span-2">
                  <legend className="mb-1.5 text-sm font-medium">Max loss type</legend>
                  <div className="grid grid-cols-3 gap-1 rounded-xl bg-bg p-1">
                    {DRAWDOWNS.map(([key, text]) => (
                      <label key={key} className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-transparent px-1 text-center text-sm text-muted has-checked:border-accent has-checked:bg-card has-checked:font-semibold has-checked:text-accent has-focus-visible:outline-2 md:min-h-9">
                        <input type="radio" name="drawdown" value={key} defaultChecked={r.drawdown === key} className="sr-only" />{text}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <label className="col-span-2 flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" name="locks_at_start" className="size-4" defaultChecked={r.locks_at_start} />
                  Trailing stops at the start balance
                </label>
                {num('Min. trading days', 'min_days', { step: '1' })}
                {num('Min. day profit (%)', 'min_day_profit_pct')}
                {num('Time limit (days)', 'max_days', { step: '1', placeholder: 'None' })}
                {num('Best day max (%)', 'consistency_pct', { placeholder: 'None' })}
                {num('Max trades a day', 'max_trades_per_day', { step: '1', placeholder: 'None' })}
                <div className="col-span-2">
                  <TextArea label="Notes" name="notes" maxLength={2000} defaultValue={r.notes ?? ''} />
                </div>
              </div>
            </details>
            <ErrorNote>{error}</ErrorNote>
            <Button type="submit" busy={busy} className="sm:justify-self-end">Save</Button>
          </form>
        </>
      )}
    </div>
  );
}
