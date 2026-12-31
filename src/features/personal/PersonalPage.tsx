import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MonthCalendar, Pager, primaryLink, searchTerm, useQuery } from '../../components/research';
import { Card, Empty, ErrorNote, Input, PageHeader, Spinner } from '../../components/ui';
import { periodRange, todayIn } from '../../lib/stats';
import { formatDate, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { Tabs } from '../records';
import { FIELDS, KINDS, type Entry } from './data';

const PAGE = 15;

export default function PersonalPage() {
  const profile = useAuth().profile!;
  const { get, set, key } = useQuery();
  const view = get('view') === 'calendar' ? 'calendar' : 'list';
  const month = get('month') || todayIn(profile.timezone).slice(0, 7);
  const page = Math.max(0, Number(get('page')) || 0);
  const selected = get('day');
  const [data, setData] = useState<{ key: string; entries: Entry[]; total: number }>();
  const [error, setError] = useState('');

  useEffect(() => {
    let stale = false;
    const q = new URLSearchParams(key);
    const calendar = q.get('view') === 'calendar';
    // Always filter by owner: an authorised administrator can read other traders' entries.
    let query = supabase.from('journal_entries').select('*', { count: 'exact' }).eq('owner_id', profile.id);
    if (q.get('kind')) query = query.eq('kind', q.get('kind')!);
    const term = searchTerm(q.get('q') ?? '');
    if (term) query = query.or(['title', ...FIELDS.map(([f]) => f)].map((f) => `${f}.ilike.%${term}%`).join(','));
    if (calendar) {
      const range = periodRange('month', `${month}-01`);
      query = query.gte('entry_date', range.from).lte('entry_date', range.to);
    }
    const start = calendar ? 0 : (Math.max(0, Number(q.get('page')) || 0)) * PAGE;
    void query.order('entry_date', { ascending: false }).order('created_at', { ascending: false })
      .range(start, start + (calendar ? 999 : PAGE - 1))
      .then(({ data, count, error }) => {
        if (stale) return;
        setError(error ? 'Could not load your journal.' : '');
        setData({ key, entries: (data as Entry[] | null) ?? [], total: count ?? 0 });
      });
    return () => { stale = true; };
  }, [key, month, profile.id]);

  const shown = view === 'calendar' && selected ? data?.entries.filter((e) => e.entry_date === selected) : data?.entries;

  return (
    <>
      <PageHeader title="Personal Journal" action={<Link to="/personal/new" className={primaryLink}>New entry</Link>} />
      <p className="-mt-3 mb-3 text-xs text-muted">Private. Only you, and an administrator given journal access, can read these.</p>
      <div className="mb-3 flex flex-wrap gap-3">
        <Tabs label="Entry type" value={get('kind')} options={[['', 'All'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']]}
          onChange={(v) => set({ kind: v })} />
        <Tabs label="View" value={view} options={[['list', 'List'], ['calendar', 'Calendar']]} onChange={(v) => set({ view: v === 'list' ? '' : v, day: '' })} />
      </div>
      <div className="mb-4">
        <Input label="Search" type="search" placeholder="Title or text" value={get('q')} onChange={(e) => set({ q: e.target.value })} />
      </div>
      <ErrorNote>{error}</ErrorNote>
      {!data || data.key !== key ? <Spinner /> : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          {view === 'calendar' && (
            <Card>
              <MonthCalendar month={month} selected={selected} onMonth={(m) => set({ month: m, day: '' })} onSelect={(d) => set({ day: d })}
                marks={data.entries.map((e) => ({ date: e.entry_date }))} />
            </Card>
          )}
          <Card title={view === 'calendar' ? (selected ? formatDate(selected) : 'This month') : undefined}>
            {shown!.length === 0 ? <Empty>No entries to show.</Empty> : (
              <ul className="divide-y divide-line">
                {shown!.map((e) => (
                  <li key={e.id}>
                    <Link to={`/personal/${e.id}`} className="block py-3 text-sm hover:bg-bg-2">
                      <span className="block text-xs text-muted">{formatDate(e.entry_date)} · {KINDS[e.kind]}</span>
                      <span className="block font-medium break-words">{e.title}</span>
                      <span className="block truncate text-muted">{FIELDS.map(([f]) => e[f]).find(Boolean)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {view === 'list' && <Pager page={page} size={PAGE} total={data.total} onPage={(p) => set({ page: String(p) })} />}
          </Card>
        </div>
      )}
    </>
  );
}
