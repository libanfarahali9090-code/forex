import { Clock, UserCheck, Users, UserX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Donut from '../components/Donut';
import { Badge, Card, Empty, ErrorNote, Spinner, StatTile } from '../components/ui';
import { formatDate, formatDateTime, supabase, type Profile } from '../lib/supabase';

type Activity = { id: number; action: string; entity: string; created_at: string; profiles: { full_name: string; email: string } | null };
type Newest = Pick<Profile, 'id' | 'full_name' | 'email' | 'status' | 'created_at'>;
type Data = {
  total: number; active: number; pending: number; suspended: number;
  records: [string, number][];
  days: { date: Date; count: number }[];
  newest: Newest[];
  activity: Activity[];
};

const head = { count: 'exact', head: true } as const;
const words = (s: string) => s.replaceAll('_', ' ');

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
  const [counts, records, days, newest, activity] = await Promise.all([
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
    supabase.from('activity_logs')
      .select('id, action, entity, created_at, profiles(full_name, email)')
      .order('created_at', { ascending: false }).limit(10),
  ]);
  if (newest.error) throw newest.error;
  if (activity.error) throw activity.error;
  const [all, active, pending, suspended] = counts.map(total);
  const [trades, projects, history] = records.map(total);
  return {
    total: all, active, pending, suspended,
    records: [['Journal records', trades], ['Backtest projects', projects], ['Historical records', history]],
    days: days.map((result, i) => ({ date: dates[i], count: total(result) })),
    newest: newest.data as Newest[],
    activity: activity.data as unknown as Activity[],
  };
}

function WeekBars({ days }: { days: Data['days'] }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'short' });
  return (
    <ul className="flex h-48 items-stretch gap-2">
      {days.map(({ date, count }) => (
        <li key={date.getTime()} className="flex min-w-0 flex-1 flex-col items-center gap-1 text-xs">
          <span className="font-medium tabular-nums">{count}</span>
          <span className="flex w-full flex-1 items-end justify-center border-b border-line" aria-hidden>
            <span className="w-full max-w-10 rounded-t-md bg-accent" style={{ height: `${(count / max) * 100}%` }} />
          </span>
          <span className="text-muted">{weekday.format(date)}</span>
        </li>
      ))}
    </ul>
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
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatTile label="Total traders" value={data.total} icon={Users} />
        <StatTile label="Active traders" value={data.active} icon={UserCheck} tone="success" />
        <StatTile label="Pending traders" value={data.pending} icon={Clock} tone="warn" />
        <StatTile label="Suspended traders" value={data.suspended} icon={UserX} tone="danger" />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="Trader status">
          <Donut caption="traders" slices={[
            { label: 'Active', value: data.active, color: 'var(--success)' },
            { label: 'Pending', value: data.pending, color: 'var(--warn)' },
            { label: 'Suspended', value: data.suspended, color: 'var(--danger)' },
          ]} />
        </Card>
        <Card title="Activity in the last 7 days" className="xl:col-span-2">
          <WeekBars days={data.days} />
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="Platform records">
          <dl className="divide-y divide-line text-sm">
            {data.records.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3 py-3">
                <dt className="text-muted">{label}</dt>
                <dd className="font-medium tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <Card title="Newest traders" className="xl:col-span-2">
          {data.newest.length === 0 ? <Empty>No traders yet.</Empty> : (
            <ul className="divide-y divide-line">
              {data.newest.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-2 text-sm">
                  <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent/12 font-semibold text-accent">
                    {(t.full_name || t.email).charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{t.full_name || 'Unnamed'}</span>
                    <span className="block truncate text-xs text-muted">{t.email}</span>
                  </span>
                  <span className="hidden text-xs text-muted sm:block">{formatDate(t.created_at)}</span>
                  <Badge status={t.status} />
                </li>
              ))}
            </ul>
          )}
          <Link to="/admin/traders" className="mt-2 inline-block py-2 text-sm text-accent">Manage traders</Link>
        </Card>
      </div>

      <Card title="Recent activity">
        {data.activity.length === 0 ? <Empty>No activity recorded yet.</Empty> : (
          <table className="w-full table-fixed text-sm">
            <thead className="border-b border-line text-left text-xs text-muted">
              <tr>
                <th scope="col" className="py-2 pr-2 font-medium">Who</th>
                <th scope="col" className="py-2 pr-2 font-medium">Action</th>
                <th scope="col" className="py-2 text-right font-medium">When</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.activity.map((a) => (
                <tr key={a.id}>
                  <td className="truncate py-3 pr-2 font-medium">{a.profiles?.full_name || a.profiles?.email || 'System'}</td>
                  <td className="py-3 pr-2 break-words">{words(a.action)} on {words(a.entity)}</td>
                  <td className="py-3 text-right text-muted"><time dateTime={a.created_at}>{formatDateTime(a.created_at)}</time></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
