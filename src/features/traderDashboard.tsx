import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, ChartLine, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DashboardHeader, Panel } from '../components/dashboardParts';
import Sessions from '../components/Sessions';
import { Empty, ErrorNote, Input, Spinner } from '../components/ui';
import { computeStats, cumulativeR, maxDrawdown, periodRange, todayIn, type Period, type StatRow } from '../lib/stats';
import { formatDate, supabase } from '../lib/supabase';
import { useAuth } from './auth';
import { accountOf, ACCOUNTS, fetchProjects, fetchRows } from './backtest/data';
import { Announcements, GoalsAndReminders } from './dashboardExtras';
import { signed } from '../components/tradeViews';
import { tone } from './records';
import type { Trade } from './journal/data';
import TradingDays from './traderDays';
import Today from './traderToday';
import { ResultText } from './journal/JournalPage';

const RChart = lazy(() => import('./RChart'));
const PERIODS: [Period | 'custom', string][] = [
  ['week', 'This week'], ['month', 'This month'], ['quarter', 'This quarter'], ['year', 'This year'], ['custom', 'Custom'],
];
type Recent = Pick<Trade, 'id' | 'instrument' | 'direction' | 'trade_date' | 'result' | 'r_multiple'>;

// Kept apart from the journal figures: a different table, its own card and its own label.
function BacktestProgress() {
  const owner = useAuth().profile!.id;
  const [data, setData] = useState<{ account: string; tiles: [string, number][] }[]>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void Promise.all([fetchRows(owner), fetchProjects(owner)]).then(([rows, projects]) => {
      setData(Object.entries(ACCOUNTS).map(([account, title]) => {
        const mine = projects.filter((p) => accountOf(p) === account);
        const ids = new Set(mine.map((p) => p.id));
        return {
          account: title,
          tiles: [['Projects', mine.length], ['In progress', mine.filter((p) => p.status === 'in_progress').length], ['Records', rows.filter((r) => ids.has(r.project_id)).length]],
        };
      }));
    }).catch(() => setFailed(true));
  }, [owner]);

  return (
    <Panel title="Backtesting" note="Historical simulation" link={{ to: '/backtest', label: 'Laboratory' }}>
      {failed ? <ErrorNote>Could not load backtesting progress.</ErrorNote> : !data ? <Spinner /> : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-muted">
              <th className="pb-1 text-left font-medium">Account</th>
              {data[0].tiles.map(([label]) => <th key={label} className="pb-1 pl-2 text-right font-medium">{label}</th>)}
            </tr>
          </thead>
          <tbody>
            {data.map((a) => (
              <tr key={a.account} className="border-t border-line">
                <th scope="row" className="py-2.5 text-left font-medium">{a.account}</th>
                {a.tiles.map(([label, value]) => <td key={label} className="pl-2 text-right text-base font-semibold tabular-nums">{value}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

function RecentAnalysis() {
  const owner = useAuth().profile!.id;
  const [rows, setRows] = useState<{ id: string; instrument: string; period: string; analysis_date: string }[]>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void supabase.from('market_analyses').select('id, instrument, period, analysis_date').eq('owner_id', owner)
      .order('analysis_date', { ascending: false }).limit(3)
      .then(({ data, error }) => { setFailed(Boolean(error)); setRows(data ?? []); });
  }, [owner]);

  return (
    <Panel title="Market analysis" link={{ to: '/analysis', label: 'All' }}>
      {failed ? <ErrorNote>Could not load your analyses.</ErrorNote> : !rows ? <Spinner /> : rows.length === 0 ? (
        <Empty>No analyses yet. <Link to="/analysis/new" className="text-accent">Write one</Link></Empty>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((a) => (
            <li key={a.id}>
              <Link to={`/analysis/${a.id}`} className="flex justify-between gap-3 py-3 text-sm">
                <span>{a.instrument} <span className="text-muted capitalize">{a.period}</span></span>
                <span className="text-muted">{formatDate(a.analysis_date)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export default function TraderDashboard() {
  const profile = useAuth().profile!;
  const today = todayIn(profile.timezone);
  const [period, setPeriod] = useState<Period | 'custom'>('month');
  const [custom, setCustom] = useState(() => periodRange('month', today));
  const { from, to } = period === 'custom' ? custom : periodRange(period, today);
  const invalid = Boolean(from && to && from > to);
  const [data, setData] = useState<{ key: string; rows: StatRow[] }>();
  const [recent, setRecent] = useState<Recent[]>();
  const [error, setError] = useState('');
  const key = `${from}:${to}`;

  useEffect(() => {
    let stale = false;
    async function load() {
      const rows: StatRow[] = [];
      // The API returns at most 1000 rows per request.
      for (let start = 0; ; start += 1000) {
        let query = supabase.from('trades').select('result, r_multiple, trade_date')
          .eq('owner_id', profile.id).is('archived_at', null);
        if (from) query = query.gte('trade_date', from);
        if (to) query = query.lte('trade_date', to);
        const { data, error } = await query.order('id').range(start, start + 999);
        if (error) throw error;
        rows.push(...(data as StatRow[]));
        if (data.length < 1000) break;
      }
      if (stale) return;
      setError('');
      setData({ key: `${from}:${to}`, rows });
    }
    load().catch(() => { if (!stale) setError('Could not load your statistics.'); });
    return () => { stale = true; };
  }, [from, to, profile.id]);

  useEffect(() => {
    void supabase.from('trades').select('id, instrument, direction, trade_date, result, r_multiple')
      .eq('owner_id', profile.id).is('archived_at', null)
      .order('updated_at', { ascending: false }).limit(5)
      .then(({ data, error }) => {
        if (error) setError('Could not load recent activity.');
        setRecent((data as Recent[] | null) ?? []);
      });
  }, [profile.id]);

  const stats = useMemo(() => computeStats(data?.rows ?? []), [data]);
  const points = useMemo(() => {
    const line = cumulativeR(data?.rows ?? []);
    if (!line.length) return line;
    // Start at zero the day before, so that even one record draws a line.
    const start = new Date(Date.parse(line[0].time) - 86_400_000).toISOString().slice(0, 10);
    return [{ time: start, value: 0 }, ...line];
  }, [data]);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <DashboardHeader actions={[
        { to: '/journal/new', label: 'New record', icon: <Plus className="size-4" aria-hidden /> },
        { to: '/chart', label: 'Open chart', icon: <ChartLine className="size-4" aria-hidden /> },
      ]} />
      <Today />
      <Sessions />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-3">
      <section aria-label="Results" className="flex min-w-0 flex-col overflow-hidden rounded-xl xl:col-span-2 border border-line bg-card shadow-card">
        <div className="grid gap-2 border-b border-line p-2">
        <div className="flex gap-1 overflow-x-auto rounded-xl bg-bg p-1 sm:w-fit" role="group" aria-label="Date range">
          {PERIODS.map(([value, label]) => (
            <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)}
              className={`h-10 flex-1 rounded-lg px-2 sm:px-3 text-sm font-medium whitespace-nowrap md:h-8 ${period === value ? 'bg-accent-btn text-on-accent' : 'text-muted hover:text-text'}`}>
              <span className="capitalize">{label.replace('This ', '')}</span>
            </button>
          ))}
        </div>
        {period === 'custom' && (
          <div className="grid grid-cols-2 gap-3 sm:max-w-md">
            <Input label="From" type="date" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
            <Input label="To" type="date" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
          </div>
        )}
        </div>
        <div className="px-4 pt-2"><ErrorNote>{invalid ? 'The start date is after the end date.' : error}</ErrorNote></div>
        {!data || (data.key !== key && !error) ? <Spinner /> : (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3 px-4 pb-2 md:px-5">
              <div>
                <p className="text-xs text-muted">Net result, demo journal</p>
                <p className={`text-4xl font-semibold tracking-tight tabular-nums ${tone(stats.netR)}`}>{signed(stats.netR)}</p>
              </div>
              <p className="pb-1 text-sm text-muted">
                <span className="font-medium text-success">{stats.wins} won</span> · <span className="font-medium text-danger">{stats.losses} lost</span> · {stats.breakeven} even{stats.open > 0 && ` · ${stats.open} open`}
              </p>
            </div>
            <div className="flex-1 px-2 md:px-3">
              {points.length ? <Suspense fallback={<Spinner />}><RChart points={points} theme={profile.theme} /></Suspense>
                : <Empty>No closed records in this period. <Link to="/journal/new" className="text-accent">Add one</Link></Empty>}
            </div>
            <dl className="grid grid-cols-4 divide-x divide-line border-t border-line text-center">
              {([['Win rate', stats.winRate === null ? '—' : `${stats.winRate}%`], ['Average', signed(stats.averageR)],
                ['Profit factor', stats.profitFactor === null ? '—' : String(stats.profitFactor)], ['Drawdown', `${maxDrawdown(data.rows)}R`]] as const).map(([label, value]) => (
                <div key={label} className="min-w-0 px-1 py-3">
                  <dd className="truncate text-base font-semibold tabular-nums sm:text-xl">{value}</dd>
                  <dt className="truncate text-xs text-muted">{label}</dt>
                </div>
              ))}
            </dl>
          </>
        )}
      </section>
        <TradingDays />
      </div>
      <Announcements />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-3">
        <Panel title="Recent records" className="xl:col-span-2" link={{ to: '/journal', label: 'Journal' }}>
          {!recent ? <Spinner /> : recent.length === 0 ? (
            <Empty>Nothing recorded yet. <Link to="/journal/new" className="text-accent">Add your first record</Link></Empty>
          ) : (
            <ul className="-my-2 divide-y divide-line">
              {recent.map((t) => (
                <li key={t.id}>
                  <Link to={`/journal/${t.id}`} className="flex items-center gap-3 py-3 text-sm hover:text-accent">
                    <span aria-hidden className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${t.direction === 'buy' ? 'bg-success/12 text-success' : 'bg-danger/12 text-danger'}`}>
                      {t.direction === 'buy' ? <ArrowUpRight className="size-4" /> : <ArrowDownRight className="size-4" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{t.instrument}</span>
                      <span className="block text-xs text-muted"><span className="capitalize">{t.direction}</span> · {formatDate(t.trade_date)}</span>
                    </span>
                    <span className="shrink-0 text-right"><ResultText trade={t} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <BacktestProgress />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-3">
        <GoalsAndReminders />
        <RecentAnalysis />
      </div>
    </div>
  );
}
