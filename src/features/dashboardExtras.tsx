// Dashboard cards for announcements, goals and study reminders.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Panel } from '../components/dashboardParts';
import { Empty, ErrorNote, Spinner } from '../components/ui';
import { todayIn } from '../lib/stats';
import { formatDate, supabase } from '../lib/supabase';
import { useAuth } from './auth';
import { fetchGoals, isDone, percent, type Goal } from './goals/data';

export function Announcements() {
  const [items, setItems] = useState<{ id: string; title: string; body: string | null; created_at: string }[]>([]);

  useEffect(() => {
    void Promise.all([
      supabase.from('platform_settings').select('notifications_enabled').maybeSingle(),
      supabase.from('shared_resources').select('id, title, body, created_at').eq('kind', 'announcement')
        .order('created_at', { ascending: false }).limit(3),
    ]).then(([settings, list]) => {
      if (settings.data?.notifications_enabled !== false) setItems(list.data ?? []);
    });
  }, []);

  if (!items.length) return null;
  return (
    <Panel title="Announcements">
      <ul className="divide-y divide-line">
        {items.map((a) => (
          <li key={a.id} className="py-2 text-sm break-words">
            <span className="font-medium">{a.title}</span> <span className="text-xs text-muted">{formatDate(a.created_at)}</span>
            {a.body && <p className="whitespace-pre-wrap text-muted">{a.body}</p>}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

type Reading = { book_id: string; progress: number; books: { title: string } | null };

export function GoalsAndReminders() {
  const profile = useAuth().profile!;
  const [data, setData] = useState<{ goals: Goal[]; reading: Reading[] }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    Promise.all([
      fetchGoals(profile.id),
      supabase.from('reading_progress').select('book_id, progress, books(title)').eq('owner_id', profile.id).eq('status', 'reading').limit(3),
    ]).then(([goals, reading]) => {
      if (reading.error) throw reading.error;
      setData({ goals, reading: reading.data as unknown as Reading[] });
    }).catch(() => setFailed(true));
  }, [profile.id]);

  const soon = todayIn(profile.timezone, new Date(Date.now() + 7 * 86_400_000));
  const open = data?.goals.filter((g) => !isDone(g, profile.timezone)) ?? [];
  const personal = open.filter((g) => g.kind !== 'checklist' && g.kind !== 'weekly_review').slice(0, 4);
  const due = open.filter((g) => g.due_date && g.due_date <= soon).slice(0, 4);
  const checklist = open.filter((g) => g.kind === 'checklist').length;
  const state = failed ? <ErrorNote>Could not load your goals.</ErrorNote> : !data ? <Spinner /> : null;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
      <Panel title="Personal goals" link={{ to: '/goals', label: 'Open goals' }}>
        {state ?? (personal.length === 0 ? <Empty>No open goals.</Empty> : (
          <ul className="grid gap-3 text-sm">
            {personal.map((g) => (
              <li key={g.id} className="grid gap-1.5">
                <span className="flex justify-between gap-3">
                  <span className="min-w-0 truncate">{g.title}</span>
                  <span className="text-muted tabular-nums">{g.target ? `${percent(g)}%` : 'Open'}</span>
                </span>
                {Boolean(g.target) && (
                  <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-bg">
                    <span className="block h-full rounded-full bg-accent-btn" style={{ width: `${Math.min(100, percent(g))}%` }} />
                  </span>
                )}
              </li>
            ))}
          </ul>
        ))}
      </Panel>
      <Panel title="Study reminders">
        {state ?? (!due.length && !checklist && !data!.reading.length ? <Empty>Nothing due this week.</Empty> : (
          <ul className="grid gap-2 text-sm">
            {due.map((g) => (
              <li key={g.id}>
                <Link to="/goals" className="tap flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate">{g.title}</span>
                  <span className={g.due_date! < todayIn(profile.timezone) ? 'text-danger' : 'text-muted'}>{formatDate(g.due_date!)}</span>
                </Link>
              </li>
            ))}
            {checklist > 0 && <li><Link to="/goals" className="tap text-accent">{checklist} checklist {checklist === 1 ? 'item' : 'items'} left today</Link></li>}
            {data!.reading.map((r) => (
              <li key={r.book_id}><Link to={`/library/${r.book_id}`} className="tap block truncate py-3 md:py-0">Continue reading {r.books?.title} <span className="text-muted">({r.progress}%)</span></Link></li>
            ))}
          </ul>
        ))}
      </Panel>
    </div>
  );
}
