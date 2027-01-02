import { ArrowRight, ChartColumn, Clock, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import useTraderSummaries from './admin/summaries';
import { Announcements } from './dashboardExtras';
import { Panel } from '../components/dashboardParts';
import { signed } from '../components/tradeViews';
import Sessions from '../components/Sessions';
import { Empty, ErrorNote, Spinner } from '../components/ui';
import { supabase } from '../lib/supabase';
import { tone } from './records';

type Data = {
  total: number; active: number; pending: number; suspended: number;
  records: [string, number][];
  days: { date: Date; count: number }[];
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
  const [counts, records, days] = await Promise.all([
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
  ]);
  const [all, active, pending, suspended] = counts.map(total);
  const [trades, projects, history] = records.map(total);
  return {
    total: all, active, pending, suspended,
    records: [['Journal records', trades], ['Backtest projects', projects], ['Historical records', history]],
    days: days.map((result, i) => ({ date: dates[i], count: total(result) })),
  };
}

/** The week's activity as a line, with each day's count under it. */
function ActivityLine({ days }: { days: Data['days'] }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'short' });
  // Points sit in the middle of seven equal columns, matching the labels below.
  const points = days.map((d, i) => [i * 100 + 50, 104 - (d.count / max) * 96]);
  const line = points.map(([x, y]) => `${x},${y}`).join(' ');
  return (
    <>
      <svg viewBox="0 0 700 112" preserveAspectRatio="none" aria-hidden className="h-28 w-full text-accent md:h-40">
        <polygon points={`50,104 ${line} 650,104`} fill="currentColor" opacity="0.12" />
        <polyline points={line} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <ul className="grid grid-cols-7 text-center text-xs">
        {days.map(({ date, count }, i) => (
          <li key={date.getTime()} className="min-w-0">
            <span className="block font-semibold tabular-nums">{count}</span>
            <span className="block text-muted">{i === days.length - 1 ? 'Today' : weekday.format(date)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

const avatar = (name: string) => (
  <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent/12 text-sm font-semibold text-accent">
    {name.charAt(0).toUpperCase()}
  </span>
);

function Figure({ label, value, detail, to, highlight }: { label: string; value: number; detail: string; to: string; highlight?: string }) {
  return (
    <Link to={to} className="grid min-w-0 content-start gap-1 rounded-2xl border border-line bg-card p-3.5 shadow-card hover:border-accent md:p-4">
      <span className="text-sm text-muted">{label}</span>
      <span className="text-3xl font-bold tracking-tight tabular-nums">{value}</span>
      <span className={`text-xs ${highlight ?? 'text-muted'}`}>{detail}</span>
    </Link>
  );
}

/** Traders by net R from their journals. */
function Traders({ summaries }: { summaries: ReturnType<typeof useTraderSummaries> }) {
  const { data, failed } = summaries;
  return (
    <Panel title="Traders" note="Journal records, best net R first" link={{ to: '/admin/traders', label: 'Manage' }}>
      {failed ? <ErrorNote>Could not load trader summaries.</ErrorNote> : !data ? <Spinner /> : data.people.length === 0 ? <Empty>No traders yet.</Empty> : (
        <ul className="-my-2 max-h-96 divide-y divide-line overflow-auto" tabIndex={0} aria-label="Trader performance">
          {data.people.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-2.5 text-sm">
              {avatar(p.full_name || p.email)}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{p.full_name || p.email}</span>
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
  const [journal, projects, history] = data.records.map(([, value]) => value);
  const today = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  // At the bottom on a phone, beside the title on a wide screen.
  const actions = (className: string) => (
    <div className={className}>
      <Link to="/admin/traders" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-accent-btn px-2 text-sm font-semibold whitespace-nowrap text-on-accent md:px-4 hover:brightness-110 md:h-10">
        <Users className="size-4" aria-hidden />Manage traders
      </Link>
      <Link to="/reports" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-line bg-card px-4 text-sm font-semibold hover:bg-bg-2 md:h-10">
        <ChartColumn className="size-4" aria-hidden />Reports
      </Link>
    </div>
  );
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{today}</p>
          <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
        </div>
        {actions('hidden gap-2 md:flex')}
      </header>
      {data.pending > 0 && (
        <Link to="/admin/traders" className="flex items-center gap-3 rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm md:px-5">
          <Clock className="size-5 shrink-0 text-warn" aria-hidden />
          <span className="min-w-0 flex-1 font-medium">{data.pending} {data.pending === 1 ? 'trader is' : 'traders are'} waiting for approval</span>
          <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-warn">Review<ArrowRight className="size-3.5" aria-hidden /></span>
        </Link>
      )}
      <Announcements />
      <section aria-label="Key figures" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Figure label="Traders" value={data.total} to="/admin/traders" highlight="font-semibold text-accent"
          detail={`${data.active} active${data.suspended ? ` · ${data.suspended} suspended` : ''}`} />
        <Figure label="Waiting approval" value={data.pending} to="/admin/traders" detail={data.pending ? 'Needs your review' : 'Nothing to review'} />
        <Figure label="Backtest records" value={history} to="/reports" detail={`in ${projects} ${projects === 1 ? 'project' : 'projects'}`} />
        <Figure label="Journal records" value={journal} to="/reports" detail={journal ? 'All traders' : 'None yet'} />
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-3">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:col-span-2">
          <Panel title="Activity" note={`${week} actions in the last 7 days`}>
            <ActivityLine days={data.days} />
          </Panel>
          <Traders summaries={summaries} />
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          <Panel title="Shared research">
            {summaries.data ? <Tiles list={summaries.data.research.map(([label, value]) => [label.replace('Shared ', '').replace('market ', '').replace(' events', ''), value])} />
              : summaries.failed ? <Empty>Not available.</Empty> : <Spinner />}
          </Panel>
          <Sessions />
        </div>
      </div>
      {actions('grid grid-cols-2 gap-2 md:hidden')}
    </div>
  );
}
