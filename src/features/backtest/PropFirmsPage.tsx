import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { TextArea } from '../../components/research';
import { Button, Card, Empty, ErrorNote, Input, PageHeader, Select, Spinner, useToast } from '../../components/ui';
import { TEMPLATE_DATE, TEMPLATES, type Rules } from '../../lib/propfirm';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { PROP_SETUP, useFirms, type Firm } from './prop';

const summary = (f: Rules) => [
  `$${Number(f.account_size).toLocaleString('en-US')}`,
  f.targets.length ? `target ${f.targets.map((t) => `${Number(t)}%`).join(' then ')}` : 'instant funding',
  f.daily_loss_pct ? `daily loss ${Number(f.daily_loss_pct)}%` : 'no daily limit',
  `max loss ${Number(f.max_loss_pct)}%${f.drawdown === 'static' ? '' : ' trailing'}`,
].join(', ');

export default function PropFirmsPage() {
  const owner = useAuth().profile!.id;
  const toast = useToast();
  const { firms, missing, reload } = useFirms(owner);
  const [draft, setDraft] = useState<{ id?: string; rules: Rules; round: number }>({ rules: TEMPLATES[0], round: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [inUse, setInUse] = useState('');
  const open = (rules: Rules, id?: string) => { setError(''); setDraft((d) => ({ id, rules, round: d.round + 1 })); };

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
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
      : await supabase.from('prop_firms').insert(rules).select('id').single();
    setBusy(false);
    if (saved.error) return setError('Could not save. Check that every number is in range.');
    toast('Rules saved');
    open(rules, saved.data.id as string);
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
    if (draft.id === f.id) open(TEMPLATES[0]);
    reload();
  }

  const r = draft.rules;
  const num = (label: string, name: keyof Rules, props: { hint?: string; required?: boolean; step?: string } = {}) => (
    <Input label={label} name={name} type="number" min={0} step={props.step ?? '0.01'} required={props.required}
      defaultValue={r[name] === null ? '' : Number(r[name])} hint={props.hint} />
  );

  return (
    <>
      <Link to="/backtest?account=prop" className="mb-2 inline-block py-2 text-sm text-accent">Back to the laboratory</Link>
      <PageHeader title="Prop firm rules" />
      {missing ? <ErrorNote>{PROP_SETUP}</ErrorNote> : !firms ? <Spinner /> : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[20rem_minmax(0,1fr)]">
          <div className="grid content-start gap-4">
            <ErrorNote>{inUse}</ErrorNote>
            <Card title="My rule sets">
              {firms.length === 0 ? <Empty>None yet. Pick a template, adjust it and save.</Empty> : (
                <ul className="divide-y divide-line">
                  {firms.map((f) => (
                    <li key={f.id} className={`py-2 text-sm ${draft.id === f.id ? 'text-accent' : ''}`}>
                      <span className="block font-medium break-words">{f.name}</span>
                      <span className="block text-xs text-muted">{summary(f)}</span>
                      <span className="flex gap-4">
                        <button type="button" className="py-2 text-accent" aria-label={`Edit ${f.name}`} onClick={() => open(f, f.id)}>Edit</button>
                        <button type="button" className="py-2 text-danger" aria-label={`Delete ${f.name}`} onClick={() => remove(f)}>Delete</button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card title="Start from a template">
              <div className="grid gap-2">
                {TEMPLATES.map((t) => <Button key={t.name} variant="secondary" onClick={() => open(t)}>{t.name}</Button>)}
              </div>
              <p className="mt-3 text-xs text-muted">Based on published rules as read on {TEMPLATE_DATE}. Firms change them and they differ by account, so check your firm's site.</p>
            </Card>
          </div>
          <Card title={draft.id ? 'Edit rules' : 'New rule set'}>
            <form key={draft.round} onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2"><Input label="Firm or plan name" name="name" defaultValue={r.name} maxLength={80} required /></div>
              {num('Account size ($)', 'account_size', { required: true })}
              {num('Risk per record (%)', 'risk_pct', { required: true, hint: 'What 1R is worth, as a share of the account.' })}
              <Input label="Profit target per phase (%)" name="targets" defaultValue={r.targets.map(Number).join(', ')} hint="10, 5 means two phases. Leave empty for instant funding." />
              {num('Maximum daily loss (%)', 'daily_loss_pct', { hint: 'Empty for no daily limit.' })}
              {num('Maximum total loss (%)', 'max_loss_pct', { required: true })}
              <Select label="Maximum loss type" name="drawdown" defaultValue={r.drawdown}>
                <option value="static">Fixed from the starting balance</option>
                <option value="day">Trails the highest end-of-day balance</option>
                <option value="trade">Trails the highest closed balance</option>
              </Select>
              <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2">
                <input type="checkbox" name="locks_at_start" className="size-4" defaultChecked={r.locks_at_start} />
                A trailing limit stops rising at the starting balance
              </label>
              {num('Minimum trading days', 'min_days', { step: '1' })}
              {num('Day counts only with this profit (%)', 'min_day_profit_pct', { hint: '0 counts every traded day.' })}
              {num('Time limit per phase (days)', 'max_days', { step: '1', hint: 'Empty for no limit.' })}
              {num('Consistency: best day at most (%)', 'consistency_pct', { hint: 'Share of total profit. Empty for none.' })}
              {num('Maximum records per day', 'max_trades_per_day', { step: '1', hint: 'Empty for no limit.' })}
              <div className="sm:col-span-2">
                <TextArea label="Other rules to check yourself" name="notes" maxLength={2000} defaultValue={r.notes ?? ''} placeholder="News trading, weekend holding, lot limits" />
              </div>
              <div className="grid gap-3 sm:col-span-2">
                <ErrorNote>{error}</ErrorNote>
                <Button type="submit" busy={busy} className="sm:justify-self-start">{draft.id ? 'Save changes' : 'Save rule set'}</Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </>
  );
}
