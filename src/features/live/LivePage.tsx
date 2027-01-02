import { ChevronRight, Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Card, Empty, ErrorNote, Input, PageHeader, Select, Spinner } from '../../components/ui';
import { counts, gainOf, room, simulate } from '../../lib/propfirm';
import { todayIn } from '../../lib/stats';
import { formatDate, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { PhaseBlock, useFirms, VerdictChip, type Firm } from '../backtest/prop';
import { RESULTS, type Trade } from '../journal/data';

const SETUP = 'Live accounts need the latest database update (20270102000009_live_prop_accounts.sql).';
type Account = { id: string; name: string; prop_firm_id: string | null };

const money = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const linkButton = 'inline-flex h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium md:h-9';

function NewAccount({ firms, onAdded }: { firms: Firm[]; onAdded: (id: string) => void }) {
  const [name, setName] = useState('');
  const [firm, setFirm] = useState(firms[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError('Give the account a name.');
    setBusy(true);
    const { data, error } = await supabase.from('trading_accounts').insert({ name: name.trim(), prop_firm_id: firm }).select('id').single();
    setBusy(false);
    if (error) return setError('Could not add the account.');
    onAdded(data.id as string);
  }

  if (!firms.length) {
    return (
      <div className="grid justify-items-start gap-3">
        <p className="text-sm text-muted">First add your firm's rules.</p>
        <Link to="/backtest/propfirms" className={`${linkButton} bg-accent-btn text-on-accent`}>Add prop firm rules</Link>
      </div>
    );
  }
  return (
    <form onSubmit={add} className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="Account name" placeholder="FTMO 100K" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
        <Select label="Rules" value={firm} onChange={(e) => setFirm(e.target.value)}>
          {firms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </Select>
      </div>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/backtest/propfirms" className="inline-flex min-h-11 items-center text-sm font-medium text-accent">Edit rules</Link>
        <Button type="submit" busy={busy}>Add account</Button>
      </div>
    </form>
  );
}

function Figure({ label, value, tone = '' }: { label: string; value: string; tone?: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-bg p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className={`mt-0.5 truncate text-lg font-semibold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}

function AccountView({ account, firms, onChange }: { account: Account; firms: Firm[]; onChange: () => void }) {
  const profile = useAuth().profile!;
  const [trades, setTrades] = useState<Trade[]>();
  const [error, setError] = useState('');
  const firm = firms.find((f) => f.id === account.prop_firm_id);

  useEffect(() => {
    void supabase.from('trades').select('*').eq('owner_id', profile.id).eq('account_id', account.id).is('archived_at', null)
      .order('trade_date', { ascending: false }).order('created_at', { ascending: false }).limit(1000)
      .then(({ data, error }) => { if (error) setError('Could not load the trades.'); setTrades((data as Trade[] | null) ?? []); });
  }, [account.id, profile.id]);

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
  return (
    <>
      <ErrorNote>{error}</ErrorNote>
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold">{account.name}</h2>
            <p className="truncate text-xs text-muted">{firm?.name ?? 'No rules chosen'}</p>
          </div>
          {outcome && <VerdictChip outcome={outcome} />}
        </div>
        {outcome && left && (
          <>
            <p className="mt-3 text-xs text-muted">Balance</p>
            <p className="text-3xl font-semibold tracking-tight tabular-nums">{money(outcome.balance)}</p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {left.today !== null && <Figure label="Can lose today" value={money(left.today)} tone={left.today > 0 ? '' : 'text-danger'} />}
              <Figure label="Can lose in total" value={money(left.total)} tone={left.total > 0 ? '' : 'text-danger'} />
              {left.target !== null && <Figure label="Still to make" value={money(left.target)} tone="text-success" />}
            </div>
          </>
        )}
        {skipped > 0 && <p className="mt-3 text-sm text-warn">{skipped} closed {skipped === 1 ? 'trade has' : 'trades have'} no money amount, so not counted.</p>}
        <Link to={`/journal/new?account=${account.id}`} className={`${linkButton} mt-4 w-full bg-accent-btn text-on-accent sm:w-auto`}>
          <Plus className="size-4" aria-hidden />Add trade
        </Link>
      </Card>

      {firm && outcome && (
        <Card title="Rules">
          <div className={`grid gap-3 ${outcome.phases.length > 1 ? 'xl:grid-cols-2' : ''}`}>
            {outcome.phases.map((p) => <PhaseBlock key={p.label} phase={p} rules={firm} />)}
          </div>
          <p className="mt-3 text-xs text-muted">From closed trades only. Check open losses with your firm.</p>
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
                  <Link to={`/journal/${t.id}`} className="flex min-h-12 items-center gap-3 py-2 text-sm">
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{t.instrument} <span className={t.direction === 'buy' ? 'text-success' : 'text-danger'}>{t.direction.toUpperCase()}</span></span>
                      <span className="block text-xs text-muted">{formatDate(t.trade_date)} · {RESULTS[t.result]}</span>
                    </span>
                    {gain !== null && <span className={`font-semibold tabular-nums ${gain < 0 ? 'text-danger' : gain > 0 ? 'text-success' : ''}`}>{gain > 0 ? '+' : ''}{money(Number(gain))}</span>}
                    <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <details className="rounded-xl border border-line bg-card p-4 shadow-card">
        <summary className="cursor-pointer text-sm font-semibold">Account settings</summary>
        <div className="mt-4 grid gap-3 sm:max-w-sm">
          <Select label="Rules" value={firm?.id ?? ''} onChange={(e) => update({ prop_firm_id: e.target.value || null })}>
            {!firm && <option value="">Choose rules</option>}
            {firms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </Select>
          <Link to="/backtest/propfirms" className="inline-flex min-h-11 items-center text-sm font-medium text-accent">Edit rules</Link>
          <Button variant="danger" onClick={remove}>Delete account</Button>
        </div>
      </details>
    </>
  );
}

export default function LivePage() {
  const profile = useAuth().profile!;
  const { firms, missing } = useFirms(profile.id);
  const [accounts, setAccounts] = useState<Account[]>();
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [params, setParams] = useSearchParams();

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('trading_accounts').select('id, name, prop_firm_id').eq('owner_id', profile.id).order('created_at');
    setFailed(Boolean(error));
    setAccounts((data as Account[] | null) ?? []);
  }, [profile.id]);
  useEffect(() => { void load(); }, [load]);

  const current = accounts?.find((a) => a.id === params.get('account')) ?? accounts?.[0];
  const open = (id: string) => setParams({ account: id }, { replace: true });

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:max-w-4xl">
      <PageHeader title="Live prop firm" />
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
            <Card title="Add your live account">
              <NewAccount firms={firms} onAdded={(id) => { setAdding(false); open(id); void load(); }} />
            </Card>
          ) : <AccountView key={current.id} account={current} firms={firms} onChange={load} />}
        </>
      )}
    </div>
  );
}
