import { Check, ChevronRight, Plus, Settings2, ShieldCheck, Trophy } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Card, Empty, ErrorNote, Input, PageHeader, Select, Spinner } from '../../components/ui';
import { counts, gainOf, room, simulate, type Outcome } from '../../lib/propfirm';
import { todayIn } from '../../lib/stats';
import { formatDate, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { useFirms, usePropOwner, VerdictChip, type Firm } from '../backtest/prop';
import { RESULTS, type Trade } from '../journal/data';

const SETUP = 'Live accounts need the latest database update (20270102000009_live_prop_accounts.sql).';
type Account = { id: string; name: string; prop_firm_id: string | null };

const money = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const linkButton = 'inline-flex h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium md:h-9';

function NewAccount({ firms, onAdded }: { firms: Firm[]; onAdded: (id: string) => void }) {
  const { owner, admin, suffix } = usePropOwner();
  const [name, setName] = useState('');
  const [firm, setFirm] = useState(firms[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError('Give the account a name.');
    setBusy(true);
    const { data, error } = await supabase.from('trading_accounts').insert({ name: name.trim(), prop_firm_id: firm, owner_id: owner }).select('id').single();
    setBusy(false);
    if (error) return setError('Could not add the account.');
    onAdded(data.id as string);
  }

  if (!firms.length) {
    return (
      <div className="grid justify-items-start gap-3">
        <p className="text-sm text-muted">First add your firm's rules.</p>
        <Link to={`/backtest/propfirms${suffix}`} className={`${linkButton} bg-accent-btn text-on-accent`}>Add prop firm rules</Link>
      </div>
    );
  }
  return (
    <form onSubmit={add} className="grid gap-3">
      <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-warn/15 text-warn"><Trophy className="size-7" aria-hidden /></span>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="Account name" placeholder="FTMO 100K" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
        <Select label="Rules" value={firm} onChange={(e) => setFirm(e.target.value)}>
          {firms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </Select>
      </div>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to={`/backtest/propfirms${suffix}`} className="inline-flex min-h-11 items-center text-sm font-medium text-accent">{admin ? 'Edit rules' : 'Prop firm rules'}</Link>
        <Button type="submit" busy={busy}>Add account</Button>
      </div>
    </form>
  );
}

/** Profit target as a ring: how far the current phase has come. */
function Ring({ share, children }: { share: number; children: ReactNode }) {
  return (
    <div className="relative size-36 shrink-0">
      <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden>
        <circle cx="60" cy="60" r="52" fill="none" strokeWidth="11" className="stroke-line" />
        {share > 0 && <circle cx="60" cy="60" r="52" fill="none" strokeWidth="11" strokeLinecap="round" pathLength="100" strokeDasharray={`${Math.min(100, share)} 100`} className="stroke-success" />}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">{children}</div>
    </div>
  );
}

/** What is left of a loss limit. The bar empties, and turns amber then red, as it is used up. */
function Room({ label, left, limit }: { label: string; left: number; limit: number }) {
  const share = limit > 0 ? Math.min(100, Math.max(0, (left / limit) * 100)) : 0;
  const color = share <= 25 ? 'bg-danger' : share <= 50 ? 'bg-warn' : 'bg-success';
  return (
    <div className="rounded-lg bg-bg p-3">
      <p className="flex items-baseline justify-between gap-3">
        <span className="text-sm text-muted">{label}</span>
        <span className={`text-xl font-semibold tabular-nums ${left > 0 ? '' : 'text-danger'}`}>{money(left)}</span>
      </p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" role="meter" aria-label={label} aria-valuenow={Math.round(share)} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full rounded-full ${color}`} style={{ width: `${share}%` }} />
      </div>
    </div>
  );
}

/** Phase 1, Phase 2, Funded: where the account is now. */
function Steps({ firm, outcome }: { firm: Firm; outcome: Outcome }) {
  const names = [...firm.targets.map((_, i) => `Phase ${i + 1}`), 'Funded'];
  const passed = outcome.phases.filter((p) => p.status === 'passed').length;
  const now = firm.targets.length ? passed : 0;
  return (
    <ol className="flex gap-2" aria-label="Phases">
      {names.map((name, i) => {
        const done = i < passed;
        const current = i === now;
        const failed = current && outcome.status === 'failed';
        return (
          <li key={name} aria-current={current ? 'step' : undefined} className="min-w-0 flex-1">
            <div className={`h-1.5 rounded-full ${failed ? 'bg-danger' : done ? 'bg-success' : current ? 'bg-accent' : 'bg-line'}`} />
            <p className={`mt-1.5 flex items-center gap-1 text-xs ${current || done ? 'font-semibold' : 'text-muted'}`}>
              {done && <Check className="size-3.5 text-success" aria-hidden />}{name}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

function Row({ to, children }: { to: string | null; children: ReactNode }) {
  const look = 'flex min-h-12 items-center gap-3 py-2 text-sm';
  return to ? <Link to={to} className={look}>{children}</Link> : <div className={look}>{children}</div>;
}

function AccountView({ account, firms, onChange }: { account: Account; firms: Firm[]; onChange: () => void }) {
  const profile = useAuth().profile!;
  const { owner, admin, other, suffix } = usePropOwner();
  const [trades, setTrades] = useState<Trade[]>();
  const [error, setError] = useState('');
  const firm = firms.find((f) => f.id === account.prop_firm_id);

  useEffect(() => {
    void supabase.from('trades').select('*').eq('owner_id', owner).eq('account_id', account.id).is('archived_at', null)
      .order('trade_date', { ascending: false }).order('created_at', { ascending: false }).limit(1000)
      .then(({ data, error }) => { if (error) setError('Could not load the trades.'); setTrades((data as Trade[] | null) ?? []); });
  }, [account.id, owner]);

  const outcome = useMemo(() => (firm && trades ? simulate(firm, trades) : null), [firm, trades]);
  const left = firm && outcome ? room(firm, outcome, todayIn(profile.timezone)) : null;
  const risk = firm ? (Number(firm.account_size) * Number(firm.risk_pct)) / 100 : 0;
  const skipped = trades?.filter((t) => t.result !== 'open' && !counts(t)).length ?? 0;

  async function update(values: Partial<Account>) {
    const { error } = await supabase.from('trading_accounts').update(values).eq('id', account.id);
    if (error) return setError('Could not save the change.');
    onChange();
  }
  async function remove() {
    if (!window.confirm(`Delete "${account.name}"? Its trades stay in your journal.`)) return;
    const { error } = await supabase.from('trading_accounts').delete().eq('id', account.id);
    if (error) return setError('Could not delete the account.');
    onChange();
  }

  if (!trades) return <Spinner />;
  const size = firm ? Number(firm.account_size) : 0;
  const pct = (n: number) => (size * Number(n)) / 100;
  const phase = outcome?.phases.at(-1);
  const change = outcome ? Math.round((outcome.balance - size) * 100) / 100 : 0;
  const rules = firm && phase ? [
    firm.min_days > 0 && [Number(firm.min_day_profit_pct) ? 'Profit days' : 'Days traded', `${phase.days} / ${firm.min_days}`],
    firm.consistency_pct && ['Best day', `${phase.bestDayShare ?? 0}% / ${Number(firm.consistency_pct)}%`],
    firm.max_days && ['Time limit', `${firm.max_days} days`],
    firm.max_trades_per_day && ['Trades a day', `max ${firm.max_trades_per_day}`],
  ].filter((x): x is string[] => Boolean(x)) : [];
  return (
    <>
      <ErrorNote>{error}</ErrorNote>
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-xs text-muted">{firm ? `${firm.name} · ${money(size)}` : 'No rules chosen'}</p>
            <h2 className="truncate text-base font-semibold">{account.name}</h2>
          </div>
          {outcome && <VerdictChip outcome={outcome} />}
        </div>

        {firm && outcome && left && phase && (
          <div className="mt-4 grid gap-4">
            <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 sm:justify-start">
              {phase.target !== null && (
                <Ring share={(phase.profit / pct(phase.target)) * 100}>
                  <span className="text-2xl font-semibold tabular-nums">{Math.max(0, Math.round((phase.profit / pct(phase.target)) * 100))}%</span>
                  <span className="text-xs text-muted">of target</span>
                </Ring>
              )}
              <div className="text-center sm:text-left">
                <p className="text-xs text-muted">Balance</p>
                <p className="text-3xl font-semibold tracking-tight tabular-nums">{money(outcome.balance)}</p>
                <p className={`text-sm font-semibold tabular-nums ${change < 0 ? 'text-danger' : change > 0 ? 'text-success' : 'text-muted'}`}>{change > 0 ? '+' : ''}{money(change)}</p>
                {left.target !== null && left.target > 0 && <p className="mt-1 text-sm text-muted">{money(left.target)} to pass</p>}
              </div>
            </div>
            <Steps firm={firm} outcome={outcome} />
            {phase.reason && <p className="rounded-lg bg-danger/12 p-3 text-sm font-medium text-danger">{phase.reason} on {formatDate(phase.to || phase.from)}.</p>}
          </div>
        )}
        {skipped > 0 && <p className="mt-3 text-sm text-warn">{skipped} closed {skipped === 1 ? 'trade has' : 'trades have'} no money amount, so not counted.</p>}
        {!other && (
          <Link to={`/journal/new?account=${account.id}`} className={`${linkButton} mt-4 w-full bg-accent-btn text-on-accent`}>
            <Plus className="size-4" aria-hidden />Add trade
          </Link>
        )}
      </Card>

      {firm && left && phase && (
        <Card>
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="size-4 text-accent" aria-hidden />Can still lose</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {left.today !== null && firm.daily_loss_pct && <Room label="Today" left={left.today} limit={pct(firm.daily_loss_pct)} />}
            <Room label="In total" left={left.total} limit={pct(firm.max_loss_pct)} />
          </div>
          {rules.length > 0 && (
            <dl className="mt-3 flex flex-wrap gap-2">
              {rules.map(([name, value]) => (
                <div key={name} className="flex gap-1.5 rounded-full border border-line px-3 py-1 text-xs">
                  <dt className="text-muted">{name}</dt><dd className="font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="mt-3 text-xs text-muted">Closed trades only.</p>
          {firm.notes && <p className="mt-2 text-sm whitespace-pre-wrap break-words">{firm.notes}</p>}
        </Card>
      )}

      <Card title="Trades">
        {!trades.length ? <p className="text-sm text-muted">No trades yet.</p> : (
          <ul className="divide-y divide-line">
            {trades.map((t) => {
              const gain = firm && counts(t) ? gainOf(t, risk) : t.profit ?? null;
              return (
                <li key={t.id}>
                  <Row to={other ? null : `/journal/${t.id}`}>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{t.instrument} <span className={t.direction === 'buy' ? 'text-success' : 'text-danger'}>{t.direction.toUpperCase()}</span></span>
                      <span className="block text-xs text-muted">{formatDate(t.trade_date)} · {RESULTS[t.result]}</span>
                    </span>
                    {gain !== null && <span className={`font-semibold tabular-nums ${gain < 0 ? 'text-danger' : gain > 0 ? 'text-success' : ''}`}>{gain > 0 ? '+' : ''}{money(Number(gain))}</span>}
                    {!other && <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />}
                  </Row>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {admin && <details className="rounded-xl border border-line bg-card p-4 shadow-card">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden"><Settings2 className="size-4 text-muted" aria-hidden />Settings</summary>
        <div className="mt-4 grid gap-3 sm:max-w-sm">
          <Select label="Rules" value={firm?.id ?? ''} onChange={(e) => update({ prop_firm_id: e.target.value || null })}>
            {!firm && <option value="">Choose rules</option>}
            {firms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </Select>
          <Link to={`/backtest/propfirms${suffix}`} className="inline-flex min-h-11 items-center text-sm font-medium text-accent">Edit rules</Link>
          <Button variant="danger" onClick={remove}>Delete account</Button>
        </div>
      </details>}
    </>
  );
}

export default function LivePage() {
  const { owner, other } = usePropOwner();
  const { firms, missing } = useFirms(owner);
  const [name, setName] = useState('');
  useEffect(() => {
    if (other) void supabase.from('profiles').select('full_name').eq('id', owner).maybeSingle().then(({ data }) => setName(data?.full_name ?? ''));
  }, [other, owner]);
  const [accounts, setAccounts] = useState<Account[]>();
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [params, setParams] = useSearchParams();

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('trading_accounts').select('id, name, prop_firm_id').eq('owner_id', owner).order('created_at');
    setFailed(Boolean(error));
    setAccounts((data as Account[] | null) ?? []);
  }, [owner]);
  useEffect(() => { void load(); }, [load]);

  const current = accounts?.find((a) => a.id === params.get('account')) ?? accounts?.[0];
  const open = (id: string) => setParams((old) => { old.set('account', id); return old; }, { replace: true });

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:max-w-4xl">
      <PageHeader title={other ? `Live prop firm: ${name}` : 'Live prop firm'} />
      {failed || missing ? <Empty>{SETUP}</Empty> : !accounts || !firms ? <Spinner /> : (
        <>
          {current && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Accounts">
              {accounts.map((a) => (
                <button key={a.id} type="button" aria-pressed={!adding && a.id === current.id} onClick={() => { setAdding(false); open(a.id); }}
                  className={`min-h-11 max-w-full truncate rounded-full border px-4 text-sm font-medium md:min-h-9 ${!adding && a.id === current.id ? 'border-accent bg-accent/12 text-accent' : 'border-line text-muted'}`}>
                  {a.name}
                </button>
              ))}
              <button type="button" aria-pressed={adding} onClick={() => setAdding(!adding)}
                className="inline-flex min-h-11 items-center gap-1 rounded-full border border-dashed border-line px-4 text-sm font-medium text-muted md:min-h-9">
                <Plus className="size-4" aria-hidden />Account
              </button>
            </div>
          )}
          {!current || adding ? (
            <Card title={other ? 'Add a live account' : 'Add your live account'}>
              <NewAccount firms={firms} onAdded={(id) => { setAdding(false); open(id); void load(); }} />
            </Card>
          ) : <AccountView key={current.id} account={current} firms={firms} onChange={load} />}
        </>
      )}
    </div>
  );
}
