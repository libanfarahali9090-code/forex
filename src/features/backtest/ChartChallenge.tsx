// The prop firm challenge beside the chart: each saved trade is replayed against the chosen rules.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ErrorNote } from '../../components/ui';
import { simulate, TEMPLATES } from '../../lib/propfirm';
import { formatDate, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import type { useJournal } from '../chartJournal';
import { PROP_SETUP, useFirms, VerdictChip } from './prop';

const money = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

export function useChallenge(journal: ReturnType<typeof useJournal>) {
  const owner = useAuth().profile!.id;
  const { firms, missing, reload } = useFirms(owner);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const project = journal.data?.project;
  const rows = journal.data?.rows;
  const firm = firms?.find((f) => f.id === project?.prop_firm_id);
  const outcome = useMemo(() => (firm && rows ? simulate(firm, rows) : null), [firm, rows]);

  /** Takes a saved rule set's id, or a template's name. A template is saved the first time it is used. */
  async function choose(value: string) {
    if (!project) return;
    setBusy(true);
    setError('');
    let id = value;
    const template = TEMPLATES.find((t) => t.name === value);
    if (template) {
      const saved = await supabase.from('prop_firms').insert(template).select('id').single();
      if (saved.error) {
        setBusy(false);
        return setError('Could not save these rules.');
      }
      id = saved.data.id as string;
      reload();
    }
    const { error } = await supabase.from('backtest_projects').update({ prop_firm_id: id }).eq('id', project.id);
    if (error) setError('Could not add the challenge to this project.');
    else await journal.reload();
    setBusy(false);
  }

  return { ready: Boolean(project && firms), firms: firms ?? [], missing, firm, outcome, busy, error, choose };
}
type Challenge = ReturnType<typeof useChallenge>;

/** One line above the chart, so the standing is visible while the panel is closed. */
export function ChallengeStrip({ challenge: { firm, outcome }, onOpen }: { challenge: Challenge; onOpen: () => void }) {
  if (!firm || !outcome) return null;
  return (
    <button type="button" onClick={onOpen} className="flex h-10 shrink-0 items-center gap-2 border-b border-line bg-card px-3 text-left text-xs">
      <span className="min-w-0 flex-1 truncate font-medium">{firm.name}</span>
      <span className="font-semibold tabular-nums">{money(outcome.balance)}</span>
      <VerdictChip outcome={outcome} />
    </button>
  );
}

export function ChallengePanel({ challenge: c }: { challenge: Challenge }) {
  if (c.missing) return <p className="rounded-xl border border-line p-3 text-xs text-muted">{PROP_SETUP}</p>;
  // Personal account projects have no firm rules to show.
  if (!c.ready || !c.firm) return null;
  const unsaved = TEMPLATES.filter((t) => t.name !== 'My own rules' && !c.firms.some((f) => f.name === t.name));
  const { firm, outcome } = c;
  const phase = outcome?.phases.at(-1);
  const of = (n: number) => (Number(firm!.account_size) * Number(n)) / 100;

  const figures: [string, string, string?][] = firm && outcome && phase ? [
    ['Balance', money(outcome.balance)],
    ['Each trade risks', money(of(firm.risk_pct))],
    ...(phase.target === null ? [] : [['Still needed', money(Math.max(0, of(phase.target) - phase.profit))] as [string, string]]),
    ['Room to max loss', money(Math.max(0, outcome.balance - phase.floor))],
    ...(firm.daily_loss_pct ? [[phase.to ? `Day room, ${formatDate(phase.to)}` : 'Daily loss limit', money(Math.max(0, of(firm.daily_loss_pct) - phase.dayLoss))] as [string, string]] : []),
    ...(firm.min_days ? [[Number(firm.min_day_profit_pct) ? 'Profitable days' : 'Trading days', `${phase.days} of ${firm.min_days}`] as [string, string]] : []),
    ...(firm.consistency_pct ? [['Best day share', `${phase.bestDayShare ?? 0}% (max ${Number(firm.consistency_pct)}%)`] as [string, string]] : []),
  ] : [];

  return (
    <details className="rounded-xl border border-line px-3">
      <summary className="cursor-pointer py-3 text-sm font-semibold">Prop firm challenge</summary>
      <div className="grid gap-2 pb-3">
        <select aria-label="Prop firm challenge" value={firm?.id ?? ''} disabled={c.busy} onChange={(e) => void c.choose(e.target.value)}
          className="h-11 w-full min-w-0 rounded-lg border border-line bg-bg-2 px-3 text-base font-normal md:h-9 md:text-sm">
          {c.firms.length > 0 && <optgroup label="My rule sets">{c.firms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</optgroup>}
          {unsaved.length > 0 && <optgroup label="Templates">{unsaved.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}</optgroup>}
        </select>
      <ErrorNote>{c.error}</ErrorNote>
      {outcome && phase && (
        <div className="grid gap-2" aria-live="polite">
          <div className="flex items-center justify-between gap-2 text-xs text-muted">
            <span>{phase.label}, {phase.trades} {phase.trades === 1 ? 'trade' : 'trades'}</span>
            <VerdictChip outcome={outcome} />
          </div>
          {outcome.status === 'failed' ? (
            <p className="rounded-lg bg-danger/12 p-2 text-sm text-danger">
              {phase.reason} on {formatDate(phase.to || phase.from)}. Trades after this do not count. <Link to="/backtest/new?account=prop" target="_blank" className="font-medium underline">Start a new attempt</Link>
            </p>
          ) : outcome.status === 'passed' && <p className="rounded-lg bg-success/12 p-2 text-sm text-success">Challenge passed on {formatDate(phase.to)}.</p>}
          <dl className="grid grid-cols-2 gap-2">
            {figures.map(([label, value]) => (
              <div key={label} className="min-w-0 rounded-lg bg-bg px-2 py-1.5">
                <dt className="truncate text-xs text-muted">{label}</dt>
                <dd className="truncate text-sm font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      <Link to="/backtest/propfirms" target="_blank" className="py-1 text-xs font-medium text-accent">Change the rules</Link>
      </div>
    </details>
  );
}
