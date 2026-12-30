import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, Empty, ErrorNote, PageHeader, Spinner } from '../components/ui';
import { formatDateTime, supabase } from '../lib/supabase';
import { useAuth } from './auth';

type Activity = { id: number; action: string; entity: string; created_at: string; profiles: { full_name: string; email: string } | null };

function AdminDashboard() {
  const [data, setData] = useState<{ counts: number[]; activity: Activity[] }>();
  const [error, setError] = useState('');

  useEffect(() => {
    const count = () => supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'trader');
    void Promise.all([
      count(),
      count().eq('status', 'active'),
      count().eq('status', 'suspended'),
      supabase.from('activity_logs')
        .select('id, action, entity, created_at, profiles(full_name, email)')
        .order('created_at', { ascending: false }).limit(10),
    ]).then(([total, active, suspended, activity]) => {
      if (total.error || active.error || suspended.error || activity.error) return setError('Could not load the dashboard.');
      setData({
        counts: [total.count ?? 0, active.count ?? 0, suspended.count ?? 0],
        activity: activity.data as unknown as Activity[],
      });
    });
  }, []);

  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!data) return <Spinner />;
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {['Total traders', 'Active traders', 'Suspended traders'].map((label, i) => (
          <Card key={label}>
            <p className="text-xs text-muted">{label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{data.counts[i]}</p>
          </Card>
        ))}
      </div>
      <Card title="Recent activity">
        {data.activity.length === 0 ? <Empty>No activity recorded yet.</Empty> : (
          <ul className="divide-y divide-line">
            {data.activity.map((a) => (
              <li key={a.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2 text-sm">
                <span className="break-all">
                  {a.profiles?.full_name || a.profiles?.email || 'System'}: {a.action.replace('_', ' ')} on {a.entity.replace('_', ' ')}
                </span>
                <time className="text-muted" dateTime={a.created_at}>{formatDateTime(a.created_at)}</time>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export default function Dashboard() {
  const { profile } = useAuth();
  return (
    <>
      <PageHeader title={profile?.role === 'admin' ? 'Admin dashboard' : `Welcome, ${profile?.full_name || 'trader'}`} />
      {profile?.role === 'admin' ? <AdminDashboard /> : (
        <Card title="Your workspace">
          <p className="max-w-prose text-sm text-muted">
            Your account is ready. The trading journal and performance statistics arrive in the next release.
          </p>
          <Link to="/profile" className="mt-3 inline-block py-2 text-sm text-accent">Check your profile</Link>
        </Card>
      )}
    </>
  );
}
