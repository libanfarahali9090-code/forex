import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { NotebookPen, Scale, Target, TrendingDown, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import Donut from '../components/Donut';
import { Card, Empty, ErrorNote, Input, Spinner, StatTile } from '../components/ui';
import { computeStats, cumulativeR, periodRange, todayIn, type Period, type StatRow } from '../lib/stats';
import { formatDate, supabase } from '../lib/supabase';
import { useAuth } from './auth';
import { Announcements, GoalsAndReminders } from './dashboardExtras';
import type { Trade } from './journal/data';
import { ResultText } from './journal/JournalPage';

const RChart = lazy(() => import('./RChart'));
const PERIODS: [Period | 'custom', string][] = [
  ['week', 'This week'], ['month', 'This month'], ['quarter', 'This quarter'], ['year', 'This year'], ['custom', 'Custom'],
];
type Recent = Pick<Trade, 'id' | 'instrument' | 'direction' | 'trade_date' | 'result' | 'r_multiple'>;

// Kept apart from the journal figures: a different table, its own card and its own label.
function BacktestProgress() {
  const owner = useAuth().profile!.id;
  const [data, setData] = useState<{ records: number; status: string[] }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void Promise.all([
      supabase.from('backtest_trades').select('id', { count: 'exact', head: true }).eq('owner_id', owner),
      supabase.from('backtest_projects').select('status').eq('owner_id', owner).limit(1000),
    ]).then(([trades, projects]) => {
      if (trades.error || projects.error) return setFailed(true);
      setData({ records: trades.count ?? 0, status: projects.data.map((p) => p.status as string) });
    });
  }, [owner]);

  const count = (s: string) => data?.status.filter((x) => x === s).length ?? 0;
  return (
    <Card title="Backtesting progress (historical simulation)">
      {failed ? <ErrorNote>Could not load backtesting progress.</ErrorNote> : !data ? <Spinner /> : (
        <p className="text-sm text-muted">
          {data.status.length} projects: {count('in_progress')} in progress, {count('completed')} completed, {count('planned')} planned.
          {' '}{data.records} historical records.
        </p>
      )}
      <Link to="/backtest" className="mt-2 inline-block py-2 text-sm text-accent tap">Open the laboratory</Link>
    </Card>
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
    <Card title="Recent market analysis">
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
    </Card>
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
  const points = useMemo(() => cumulativeR(data?.rows ?? []), [data]);
  const show = (n: number | null, suffix = '') => (n === null ? '—' : `${n}${suffix}`);
  return (
    <div className="grid gap-4">
      <Announcements />
      <div className="flex flex-wrap gap-2" role="group" aria-label="Date range">
        {PERIODS.map(([value, label]) => (
          <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)}
            className={`h-11 rounded-md border px-3 text-sm font-medium md:h-9 ${period === value ? 'border-transparent bg-accent-btn text-on-accent' : 'border-line bg-card text-muted'}`}>
            {label}
          </button>
        ))}
      </div>
      {period === 'custom' && (
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <Input label="From" type="date" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
          <Input label="To" type="date" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
        </div>
      )}
      <ErrorNote>{invalid ? 'The start date is after the end date.' : error}</ErrorNote>
      {!data || (data.key !== key && !error) ? <Spinner /> : (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <StatTile label="Total records" value={stats.total} icon={NotebookPen} />
            <StatTile label="Win rate" value={show(stats.winRate, '%')} icon={Target} tone="info" />
            <StatTile label="Average R" value={show(stats.averageR, 'R')} icon={Scale} tone="warn" />
            <StatTile label="Net R" value={`${stats.netR}R`} icon={stats.netR < 0 ? TrendingDown : TrendingUp} tone={stats.netR < 0 ? 'danger' : 'success'} />
          </div>
          <p className="text-xs text-muted">
            Demo journal records only. Archived records are left out. Win rate covers closed records.
          </p>
          <div className="grid gap-4 xl:grid-cols-3">
            <Card title="Outcomes">
              <Donut caption="records" slices={[
                { label: 'Wins', value: stats.wins, color: 'var(--success)' },
                { label: 'Losses', value: stats.losses, color: 'var(--danger)' },
                { label: 'Break-even', value: stats.breakeven, color: 'var(--warn)' },
                { label: 'Open', value: stats.open, color: 'var(--info)' },
              ]} />
              <p className="mt-4 flex justify-between border-t border-line pt-3 text-sm">
                <span className="text-muted">Profit factor</span>
                <span className="font-medium tabular-nums">{show(stats.profitFactor)}</span>
              </p>
            </Card>
            <Card title="Performance trend (cumulative R)" className="xl:col-span-2">
              {points.length ? <Suspense fallback={<Spinner />}><RChart points={points} theme={profile.theme} /></Suspense>
                : <Empty>No closed records with an R multiple in this period.</Empty>}
            </Card>
          </div>
        </>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <BacktestProgress />
        <RecentAnalysis />
      </div>
      <GoalsAndReminders />
      <Card title="Recent activity">
        {!recent ? <Spinner /> : recent.length === 0 ? (
          <Empty>Nothing recorded yet. <Link to="/journal/new" className="text-accent">Add your first record</Link></Empty>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-line text-left text-xs text-muted">
              <tr>
                <th scope="col" className="py-2 font-medium">Instrument</th>
                <th scope="col" className="py-2 font-medium">Direction</th>
                <th scope="col" className="py-2 font-medium">Date</th>
                <th scope="col" className="py-2 text-right font-medium">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {recent.map((t) => (
                <tr key={t.id}>
                  <td><Link to={`/journal/${t.id}`} className="block py-3 font-medium hover:text-accent">{t.instrument}</Link></td>
                  <td className={`uppercase ${t.direction === 'buy' ? 'text-success' : 'text-danger'}`}>{t.direction}</td>
                  <td className="text-muted">{formatDate(t.trade_date)}</td>
                  <td className="text-right"><ResultText trade={t} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
