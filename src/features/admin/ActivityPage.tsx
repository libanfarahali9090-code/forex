import { useEffect, useState } from 'react';
import { Pager, useQuery } from '../../components/research';
import { Card, Empty, ErrorNote, PageHeader, Select, Spinner } from '../../components/ui';
import { formatDateTime, supabase } from '../../lib/supabase';

const PAGE = 25;
const ENTITIES: Record<string, string> = {
  trades: 'Journal record', backtest_projects: 'Backtest project', backtest_trades: 'Historical record', market_analyses: 'Market analysis',
  news_events: 'News event', books: 'Book upload', journal_entries: 'Personal journal entry', goals: 'Goal',
  shared_resources: 'Shared resource', categories: 'Category', prop_firms: 'Prop firm rules', profiles: 'Trader account',
};
const ACTIONS: Record<string, string> = { insert: 'Created', update: 'Updated', delete: 'Deleted', admin_update: 'Changed by admin' };

type Log = { id: number; actor_id: string | null; action: string; entity: string; details: { before?: Record<string, unknown>; after?: Record<string, unknown> }; created_at: string };

/** For account changes only: which settings changed, from what to what. */
const changes = (log: Log) =>
  Object.entries(log.details.after ?? {}).filter(([k, v]) => log.details.before?.[k] !== v)
    .map(([k, v]) => `${k.replaceAll('_', ' ')}: ${String(log.details.before?.[k])} → ${String(v)}`).join(', ');

export default function ActivityPage() {
  const { get, set, key } = useQuery();
  const page = Math.max(0, Number(get('page')) || 0);
  const [data, setData] = useState<{ key: string; logs: Log[]; total: number }>();
  const [names, setNames] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  useEffect(() => {
    void supabase.from('profiles').select('id, full_name, email').limit(1000)
      .then(({ data }) => setNames(Object.fromEntries((data ?? []).map((p) => [p.id, p.full_name || p.email]))));
  }, []);

  useEffect(() => {
    let stale = false;
    const q = new URLSearchParams(key);
    let query = supabase.from('activity_logs').select('*', { count: 'exact' });
    for (const column of ['actor_id', 'action', 'entity']) {
      const v = q.get(column);
      if (v) query = query.eq(column, v);
    }
    const start = (Math.max(0, Number(q.get('page')) || 0)) * PAGE;
    void query.order('created_at', { ascending: false }).order('id', { ascending: false }).range(start, start + PAGE - 1)
      .then(({ data, count, error }) => {
        if (stale) return;
        setError(error ? 'Could not load activity.' : '');
        setData({ key, logs: (data as Log[] | null) ?? [], total: count ?? 0 });
      });
    return () => { stale = true; };
  }, [key]);

  const filter = (label: string, name: string, options: Record<string, string>) => (
    <Select label={label} value={get(name)} onChange={(e) => set({ [name]: e.target.value })}>
      <option value="">All</option>{Object.entries(options).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </Select>
  );

  return (
    <>
      <PageHeader title="Platform activity" />
      <p className="-mt-3 mb-4 text-sm text-muted">Who did what and when. The contents of records are never logged.</p>
      <Card className="mb-4">
        <div className="grid gap-3 sm:grid-cols-3">
          {filter('User', 'actor_id', names)}
          {filter('Action', 'action', ACTIONS)}
          {filter('Item', 'entity', ENTITIES)}
        </div>
      </Card>
      <ErrorNote>{error}</ErrorNote>
      {!data || data.key !== key ? <Spinner /> : (
        <Card>
          {data.logs.length === 0 ? <Empty>No activity matches these filters.</Empty> : (
            <ul className="divide-y divide-line">
              {data.logs.map((l) => (
                <li key={l.id} className="py-2 text-sm break-words">
                  <span className="font-medium">{(l.actor_id && names[l.actor_id]) || 'System'}</span>{' '}
                  <span className="text-muted">{ACTIONS[l.action]?.toLowerCase() ?? l.action}: {ENTITIES[l.entity] ?? l.entity}</span>
                  <span className="block text-xs text-muted">{formatDateTime(l.created_at)}{l.action === 'admin_update' && changes(l) && ` · ${changes(l)}`}</span>
                </li>
              ))}
            </ul>
          )}
          <Pager page={page} size={PAGE} total={data.total} onPage={(p) => set({ page: String(p) })} />
        </Card>
      )}
    </>
  );
}
