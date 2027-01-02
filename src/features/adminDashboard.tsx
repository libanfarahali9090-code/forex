import { ArrowRight, ChartColumn, Clock, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import useTraderSummaries from './admin/summaries';
import { Announcements } from './dashboardExtras';
import { DashboardHeader, Panel } from '../components/dashboardParts';
import { signed } from '../components/tradeViews';
import Sessions from '../components/Sessions';
import { Badge, Empty, ErrorNote, Spinner } from '../components/ui';
import { formatDate, supabase, type Profile } from '../lib/supabase';
import { tone } from './records';

type Newest = Pick<Profile, 'id' | 'full_name' | 'email' | 'status' | 'created_at'>;
type Data = {
  total: number; active: number; pending: number; suspended: number;
  records: [string, number][];
  days: { date: Date; count: number }[];
  newest: Newest[];
};

const head = { count: 'exact', head: true } as const;

/** The last seven calendar days on this device, oldest first. */
function lastWeek() {
  return Array.from({ length: 7 }, (_, i) => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + i);
  });
}

function total({ count, error }: { count: number | null; error: unknown }) {
  if (error) throw error;
  return count ?? 0;
}

async function load(): Promise<Data> {
  const traders = () => supabase.from('profiles').select('id', head).eq('role', 'trader');
  const dates = lastWeek();
  const [counts, records, days, newest] = await Promise.all([
    Promise.all([traders(), traders().eq('status', 'active'), traders().eq('status', 'pending'), traders().eq('status', 'suspended')]),
    Promise.all([
      supabase.from('trades').select('id', head).is('archived_at', null),
      supabase.from('backtest_projects').select('id', head),
      supabase.from('backtest_trades').select('id', head),
    ]),
    Promise.all(dates.map((day) => {
      const next = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
      return supabase.from('activity_logs').select('id', head)
        .gte('created_at', day.toISOString()).lt('created_at', next.toISOString());
    })),
    supabase.from('profiles').select('id, full_name, email, status, created_at').eq('role', 'trader')
      .order('created_at', { ascending: false }).limit(5),
  ]);
  if (newest.error) throw newest.error;
  const [all, active, pending, suspended] = counts.map(total);
  const [trades, projects, history] = records.map(total);
  return {
    total: all, active, pending, suspended,
    records: [['Journal records', trades], ['Backtest projects', projects], ['Historical records', history]],
    days: days.map((result, i) => ({ date: dates[i], count: total(result) })),
    newest: newest.data as Newest[],
  };
}

function WeekBars({ days }: { days: Data['days'] }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'short' });
  return (
    <ul className="flex h-40 items-stretch gap-2">
      {days.map(({ date, count }, i) => (
        <li key={date.getTime()} className="flex min-w-0 flex-1 flex-col items-center gap-1 text-xs">
          <span className="font-medium tabular-nums">{count}</span>
          <span className="flex w-full flex-1 items-end justify-center border-b border-line" aria-hidden>
            <span className={`w-full max-w-12 rounded-t-md ${i === days.length - 1 ? 'bg-accent' : 'bg-accent/45'}`} style={{ height: `${(count / max) * 100}%` }} />
          </span>
          <span className={i === days.length - 1 ? 'font-semibold' : 'text-muted'}>{i === days.length - 1 ? 'Today' : weekday.format(date)}</span>
        </li>
      ))}
    </ul>
  );
}

const avatar = (name: string) => (
  <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent/12 text-sm font-semibold text-accent">
    {name.charAt(0).toUpperCase()}
  </span>
);

function TraderOverview({ data }: { data: Data }) {
  const parts = [
    { label: 'Active', value: data.active, bar: 'bg-success' },
    { label: 'Pending', value: data.pending, bar: 'bg-warn' },
    { label: 'Suspended', value: data.suspended, bar: 'bg-danger' },
  ];
  const share = (n: number) => (data.total ? (n / data.total) * 100 : 0);
  return (
    <section aria-label="Traders overview" className="rounded-xl border border-line bg-card p-4 shadow-card md:px-5">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <p><span className="text-3xl font-semibold tracking-tight tabular-nums">{data.total}</span> <span className="text-sm text-muted">traders</span></p>
        <dl className="flex gap-4 text-sm">
          {parts.map((p) => (
            <div key={p.label} className="flex items-center gap-1.5">
              <span aria-hidden className={`size-2 rounded-full ${p.bar}`} />
              <dt className="text-muted">{p.label}</dt>
              <dd className="font-semibold tabular-nums">{p.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full bg-line" aria-hidden>
        {parts.map((p) => <span key={p.label} className={p.bar} style={{ width: `${share(p.value)}%` }} />)}
      </div>
    </section>
  );
}

/** One list of traders, seen by results or by when they joined. */
function Traders({ newest, summaries }: { newest: Newest[]; summaries: ReturnType<typeof useTraderSummaries> }) {
  const [view, setView] = useState<'results' | 'newest'>('results');
  const { data, failed } = summaries;
  return (
    <Panel title="Traders" note={view === 'results' ? 'Journal records, best net R first' : 'Most recently joined'} link={{ to: '/admin/traders', label: 'Manage' }}>
      <div role="group" aria-label="Trader list" className="mb-2 grid grid-cols-2 gap-1 rounded-lg border border-line p-1 sm:w-72">
        {([['results', 'Results'], ['newest', 'Newest']] as const).map(([value, label]) => (
          <button key={value} type="button" aria-pressed={view === value} onClick={() => setView(value)}
            className={`h-10 rounded-md text-sm font-medium md:h-8 ${view === value ? 'bg-accent-btn text-on-accent' : 'text-muted hover:text-text'}`}>
            {label}
          </button>
        ))}
      </div>
      {view === 'newest' ? (newest.length === 0 ? <Empty>No traders yet.</Empty> : (
        <ul className="divide-y divide-line">
          {newest.map((t) => (
            <li key={t.id} className="flex items-center gap-3 py-2 text-sm">
              {avatar(t.full_name || t.email)}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{t.full_name || 'Unnamed'}</span>
                <span className="block truncate text-xs text-muted">Joined {formatDate(t.created_at)}</span>
              </span>
              <Badge status={t.status} />
            </li>
          ))}
        </ul>
      )) : failed ? <ErrorNote>Could not load trader summaries.</ErrorNote> : !data ? <Spinner /> : data.people.length === 0 ? <Empty>No traders yet.</Empty> : (
        <ul className="max-h-96 divide-y divide-line overflow-auto" tabIndex={0} aria-label="Trader performance">
          {data.people.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-2 text-sm">
              {avatar(p.full_name || p.email)}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{p.full_name || p.email}</span>
                <span className="block text-xs text-muted">
                  {p.total} {p.total === 1 ? 'record' : 'records'}{p.winRate !== null && ` · ${p.winRate}% won`}
                </span>
              </span>
              <span className={`shrink-0 font-semibold tabular-nums ${tone(p.netR)}`}>{signed(p.netR)}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Tiles({ list }: { list: [string, number | string][] }) {
  return (
    <dl className="grid grid-cols-3 gap-2 text-center">
      {list.map(([label, value]) => (
        <div key={label} className="rounded-lg bg-bg px-1 py-2.5">
          <dd className="text-xl font-semibold tabular-nums">{value}</dd>
          <dt className="text-xs text-muted">{label}</dt>
        </div>
      ))}
    </dl>
  );
}

export default function AdminDashboard() {
  const [data, setData] = useState<Data>();
  const [failed, setFailed] = useState(false);
  const summaries = useTraderSummaries();

  useEffect(() => {
    load().then(setData, () => setFailed(true));
  }, []);

  if (failed) return <ErrorNote>Could not load the dashboard.</ErrorNote>;
  if (!data) return <Spinner />;
  const week = data.days.reduce((sum, d) => sum + d.count, 0);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <DashboardHeader actions={[
        { to: '/admin/traders', label: 'Manage traders', icon: <Users className="size-4" aria-hidden /> },
        { to: '/reports', label: 'Reports', icon: <ChartColumn className="size-4" aria-hidden /> },
      ]} />
      {data.pending > 0 && (
        <Link to="/admin/traders" className="flex items-center gap-3 rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm md:px-5">
          <Clock className="size-5 shrink-0 text-warn" aria-hidden />
          <span className="min-w-0 flex-1 font-medium">{data.pending} {data.pending === 1 ? 'trader is' : 'traders are'} waiting for approval</span>
          <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-warn">Review<ArrowRight className="size-3.5" aria-hidden /></span>
        </Link>
      )}
      <TraderOverview data={data} />
      <Announcements />

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-3">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:col-span-2">
          <Traders newest={data.newest} summaries={summaries} />
          <Panel title="Activity" note={`${week} actions in the last 7 days`}>
            <WeekBars days={data.days} />
          </Panel>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          <Panel title="Platform records" link={{ to: '/reports', label: 'Reports' }}>
            <Tiles list={data.records.map(([label, value]) => [label.replace(' records', '').replace('Backtest projects', 'Projects'), value])} />
          </Panel>
          <Panel title="Shared research">
            {summaries.data ? <Tiles list={summaries.data.research.map(([label, value]) => [label.replace('Shared ', '').replace('market ', '').replace(' events', ''), value])} />
              : summaries.failed ? <Empty>Not available.</Empty> : <Spinner />}
          </Panel>
          <Sessions />
        </div>
      </div>
    </div>
  );
}
