import { ChartLine, Settings2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Card, ErrorNote, Select, Spinner } from '../../components/ui';
import { headline, simulate, type Outcome, type Phase, type Rules, type Trade } from '../../lib/propfirm';
import { formatDate, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';

export type Firm = Rules & { id: string };
export const PROP_SETUP = 'Prop firm rules need the latest database update (20261231000006_propfirm.sql).';

/** Whose rules and accounts are on screen. Only an administrator may change them, or open a trader's (?trader=). */
export function usePropOwner() {
  const profile = useAuth().profile!;
  const [params] = useSearchParams();
  const admin = profile.role === 'admin';
  const trader = admin ? params.get('trader') : null;
  return { owner: trader ?? profile.id, admin, other: Boolean(trader && trader !== profile.id), suffix: trader ? `?trader=${trader}` : '' };
}

export function useFirms(owner: string) {
  const [firms, setFirms] = useState<Firm[]>();
  const [missing, setMissing] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    void supabase.from('prop_firms').select('*').eq('owner_id', owner).order('name')
      .then(({ data, error }) => { setMissing(Boolean(error)); setFirms((data as Firm[] | null) ?? []); });
  }, [owner, version]);
  return { firms, missing, reload: () => setVersion((v) => v + 1) };
}

export function VerdictChip({ outcome }: { outcome: Outcome }) {
  const color = outcome.status === 'passed' ? 'bg-success/12 text-success' : outcome.status === 'failed' ? 'bg-danger/12 text-danger'
    : outcome.status === 'funded' ? 'bg-info/12 text-info' : 'bg-warn/15 text-warn';
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${color}`}>{headline(outcome)}</span>;
}

/** One rule as a bar: how much of the allowance or target has been used. */
function Meter({ label, used, limit, text, danger }: { label: string; used: number; limit: number; text: string; danger?: boolean }) {
  const share = limit > 0 ? Math.min(100, Math.max(0, (used / limit) * 100)) : 0;
  return (
    <div className="min-w-0">
      <p className="flex justify-between gap-3 text-xs"><span className="text-muted">{label}</span><span className="font-medium tabular-nums">{text}</span></p>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-line" role="meter" aria-label={label} aria-valuenow={Math.round(share)} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full rounded-full ${danger ? (share >= 100 ? 'bg-danger' : share >= 70 ? 'bg-warn' : 'bg-accent') : 'bg-success'}`} style={{ width: `${share}%` }} />
      </div>
    </div>
  );
}

function PhaseBlock({ phase, rules }: { phase: Phase; rules: Rules }) {
  const size = Number(rules.account_size);
  const of = (n: number) => (size * Number(n)) / 100;
  const money = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  const status = { passed: ['Passed', 'text-success'], failed: ['Failed', 'text-danger'], active: ['In progress', 'text-warn'] }[phase.status];
  return (
    <section aria-label={phase.label} className="rounded-lg border border-line p-3">
      <h3 className="flex flex-wrap items-baseline justify-between gap-2 text-sm font-semibold">
        {phase.label}<span className={status[1]}>{status[0]}</span>
      </h3>
      <p className="mb-3 text-xs text-muted">
        {phase.reason && <span className="text-danger">{phase.reason} on {formatDate(phase.to || phase.from)}. </span>}
        {phase.trades ? `${phase.trades} records, ${formatDate(phase.from)} to ${formatDate(phase.to || phase.from)}. Profit ${money(phase.profit)}.` : 'No records in this phase yet.'}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {phase.target !== null && <Meter label="Profit target" used={phase.profit} limit={of(phase.target)} text={`${money(phase.profit)} of ${money(of(phase.target))}`} />}
        {rules.daily_loss_pct && <Meter danger label="Worst day loss" used={phase.worstDay} limit={of(rules.daily_loss_pct)} text={`${money(phase.worstDay)} of ${money(of(rules.daily_loss_pct))}`} />}
        <Meter danger label={rules.drawdown === 'static' ? 'Maximum loss' : 'Trailing drawdown'} used={phase.maxDrop} limit={of(rules.max_loss_pct)} text={`${money(phase.maxDrop)} of ${money(of(rules.max_loss_pct))}`} />
        {rules.min_days > 0 && <Meter label={Number(rules.min_day_profit_pct) ? 'Profitable days' : 'Trading days'} used={phase.days} limit={rules.min_days} text={`${phase.days} of ${rules.min_days}`} />}
        {rules.consistency_pct && <Meter danger label="Best day share of profit" used={phase.bestDayShare ?? 0} limit={Number(rules.consistency_pct)} text={`${phase.bestDayShare ?? 0}% (limit ${Number(rules.consistency_pct)}%)`} />}
      </div>
    </section>
  );
}

/** The prop firm test of one project. */
export function ChallengeCard({ owner, projectId, firmId, rows, onChange }: {
  owner: string; projectId: string; firmId: string | null; rows: Trade[]; onChange: (id: string) => void;
}) {
  const admin = useAuth().profile!.role === 'admin';
  const { firms, missing } = useFirms(owner);
  const [error, setError] = useState('');
  const firm = firms?.find((f) => f.id === firmId);
  const outcome = useMemo(() => (firm ? simulate(firm, rows) : null), [firm, rows]);

  async function choose(id: string) {
    const { error } = await supabase.from('backtest_projects').update({ prop_firm_id: id }).eq('id', projectId);
    if (error) return setError('Could not save the rule set.');
    setError('');
    onChange(id);
  }

  return (
    <Card title="Prop firm challenge">
      {missing ? <p className="text-sm text-muted">{PROP_SETUP}</p> : !firms ? <Spinner /> : (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-full min-w-0 sm:w-72">
              <Select label="Test against" value={firm?.id ?? ''} onChange={(e) => choose(e.target.value)}>
                {firms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </Select>
            </div>
            <Link to="/backtest/propfirms" className="inline-flex h-11 items-center gap-2 rounded-md border border-line px-3 text-sm font-medium md:h-9">
              <Settings2 className="size-4" aria-hidden />{!firms.length ? 'Add prop firm rules' : admin ? 'Edit rules' : 'Prop firm rules'}
            </Link>
            <Link to={`/chart?project=${projectId}`} className="inline-flex h-11 items-center gap-2 rounded-md bg-accent-btn px-3 text-sm font-medium text-on-accent md:h-9">
              <ChartLine className="size-4" aria-hidden />Backtest on chart
            </Link>
            {outcome && <span className="pb-2.5 md:pb-1.5"><VerdictChip outcome={outcome} /></span>}
          </div>
          <ErrorNote>{error}</ErrorNote>
          {firm && outcome && (
            <>
              <p className="text-sm">
                ${Number(firm.account_size).toLocaleString('en-US')} account, risking {Number(firm.risk_pct)}% on every record.
                Balance in this phase: <span className="font-semibold tabular-nums">${outcome.balance.toLocaleString('en-US')}</span>
              </p>
              <div className="grid gap-3 xl:grid-cols-2">
                {outcome.phases.map((p) => <PhaseBlock key={p.label} phase={p} rules={firm} />)}
              </div>
              {firm.notes && (
                <div className="text-sm">
                  <p className="text-xs text-muted">Rules to check yourself</p>
                  <p className="whitespace-pre-wrap break-words">{firm.notes}</p>
                </div>
              )}
              <p className="text-xs text-muted">A simulation from closed results only. It cannot see losses on open positions, so a real firm may judge the same trades more strictly.</p>
            </>
          )}
        </div>
      )}
    </Card>
  );
}
