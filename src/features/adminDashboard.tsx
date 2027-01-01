import { ArrowRight, ChartColumn, Clock, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminSummaries from './admin/summaries';
import { Announcements } from './dashboardExtras';
import { DashboardHeader, Panel } from '../components/dashboardParts';
import Sessions from '../components/Sessions';
import { Badge, Empty, ErrorNote, Spinner } from '../components/ui';
import { formatDate, supabase, type Profile } from '../lib/supabase';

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
    <ul className="flex h-56 items-stretch gap-2">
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

function TraderOverview({ data }: { data: Data }) {
  const parts = [
    { label: 'Active', value: data.active, bar: 'bg-success' },
    { label: 'Pending', value: data.pending, bar: 'bg-warn' },
    { label: 'Suspended', value: data.suspended, bar: 'bg-danger' },
  ];
  const share = (n: number) => (data.total ? Math.round((n / data.total) * 100) : 0);
  return (
    <section aria-label="Traders overview" className="overflow-hidden rounded-xl border border-line bg-card shadow-card">
      <dl className="grid grid-cols-2 gap-px bg-line lg:grid-cols-4">
        <div className="bg-card p-4 md:px-5">
          <dt className="text-xs text-muted">Total traders</dt>
          <dd className="text-3xl font-semibold tracking-tight tabular-nums">{data.total}</dd>
        </div>
        {parts.map((p) => (
          <div key={p.label} className="bg-card p-4 md:px-5">
            <dt className="flex items-center gap-1.5 text-xs text-muted"><span aria-hidden className={`size-2 rounded-full ${p.bar}`} />{p.label}</dt>
            <dd className="flex items-baseline gap-2">
              <span className="text-3xl font-semibold tracking-tight tabular-nums">{p.value}</span>
              <span className="text-xs text-muted">{share(p.value)}%</span>
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex h-1.5 bg-line" aria-hidden>
        {parts.map((p) => <span key={p.label} className={p.bar} style={{ width: `${share(p.value)}%` }} />)}
      </div>
    </section>
  );
}

export default function AdminDashboard() {
  const [data, setData] = useState<Data>();
  const [failed, setFailed] = useState(false);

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
      <Announcements />
      {data.pending > 0 && (
        <Link to="/admin/traders" className="flex items-center gap-3 rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm md:px-5">
          <Clock className="size-5 shrink-0 text-warn" aria-hidden />
          <span className="min-w-0 flex-1 font-medium">{data.pending} {data.pending === 1 ? 'trader is' : 'traders are'} waiting for approval</span>
          <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-warn">Review<ArrowRight className="size-3.5" aria-hidden /></span>
        </Link>
      )}
      <TraderOverview data={data} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-3">
        <Panel title="Activity" note={`${week} actions in the last 7 days`} className="xl:col-span-2">
          <WeekBars days={data.days} />
        </Panel>
        <Panel title="Newest traders" link={{ to: '/admin/traders', label: 'All' }}>
          {data.newest.length === 0 ? <Empty>No traders yet.</Empty> : (
            <ul className="-my-2 divide-y divide-line">
              {data.newest.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-2 text-sm">
                  <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent/12 font-semibold text-accent">
                    {(t.full_name || t.email).charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{t.full_name || 'Unnamed'}</span>
                    <span className="block truncate text-xs text-muted">Joined {formatDate(t.created_at)}</span>
                  </span>
                  <Badge status={t.status} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <AdminSummaries records={data.records} />

      <Sessions large />
    </div>
  );
}
