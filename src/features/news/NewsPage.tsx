import { ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MonthCalendar, Pager, primaryLink, searchTerm, useQuery } from '../../components/research';
import { Card, Empty, ErrorNote, Input, PageHeader, Select, Spinner } from '../../components/ui';
import { periodRange, todayIn } from '../../lib/stats';
import { formatDate, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { Tabs } from '../records';
import { CURRENCIES, evidence, type NewsEvent } from './data';

const PAGE = 15;

// Myfxbook's published news widget. This app cannot read anything from it.
const NEWS_WIDGET = 'https://widget.mfbcdn.net/widget/news.html';
const SOURCES = [
  ['Forex Factory calendar', 'https://www.forexfactory.com/calendar'],
  ['Myfxbook calendar', 'https://www.myfxbook.com/forex-economic-calendar'],
];

function LiveNews() {
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        {SOURCES.map(([name, url]) => (
          <a key={url} href={url} target="_blank" rel="noopener noreferrer"
            className="inline-flex h-11 items-center gap-2 rounded-md border border-line bg-card px-3 text-sm font-medium hover:border-accent md:h-9">
            {name} <ExternalLink className="size-4" aria-hidden />
          </a>
        ))}
      </div>
      <iframe src={NEWS_WIDGET} title="Live forex news from Myfxbook" loading="lazy"
        sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        className="h-[70dvh] min-h-96 w-full rounded-xl border border-line bg-white shadow-card" />
      <p className="text-xs text-muted">Live news by Myfxbook.com, for information only. If it stays blank, use the buttons above.</p>
    </div>
  );
}

export function EventList({ events }: { events: NewsEvent[] }) {
  return (
    <ul className="divide-y divide-line">
      {events.map((e) => {
        const trust = evidence(e);
        return (
          <li key={e.id}>
            <Link to={`/news/${e.id}`}
              className={`block border-l-4 py-3 pl-3 text-sm hover:bg-bg-2 ${e.importance === 'high' ? 'border-danger' : 'border-transparent'}`}>
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-muted">{formatDate(e.published_on)}</span>
                <span className="font-semibold">{e.currency}</span>
                <span className={e.importance === 'high' ? 'font-semibold text-danger uppercase' : 'text-muted capitalize'}>
                  {e.importance === 'high' ? 'High impact' : e.importance}
                </span>
                {e.is_shared && <span className="text-accent">Shared</span>}
              </span>
              <span className="block break-words font-medium">{e.title}</span>
              <span className="block text-muted">
                Previous {e.previous || '—'} · Forecast {e.forecast || '—'} · Actual {e.actual || '—'}
              </span>
              <span className={`block text-xs ${trust.tone}`}>{trust.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export default function NewsPage() {
  const profile = useAuth().profile!;
  const { get, set, key } = useQuery();
  // A plain visit shows the live feed. Links that carry filters open the events list.
  const live = key === '' || get('tab') === 'live';
  const view = get('view') === 'calendar' ? 'calendar' : 'list';
  const today = todayIn(profile.timezone);
  const month = get('month') || today.slice(0, 7);
  const page = Math.max(0, Number(get('page')) || 0);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [data, setData] = useState<{ key: string; events: NewsEvent[]; total: number }>();
  const [error, setError] = useState('');

  useEffect(() => {
    void supabase.from('categories').select('id, name').eq('kind', 'news').order('name')
      .then(({ data }) => setCategories(data ?? []));
  }, []);

  useEffect(() => {
    let stale = false;
    const q = new URLSearchParams(key);
    const calendar = q.get('view') === 'calendar';
    let query = supabase.from('news_events').select('*, categories(name)', { count: 'exact' });
    for (const [param, column] of [['currency', 'currency'], ['importance', 'importance'], ['category', 'category_id']]) {
      const v = q.get(param);
      if (v) query = query.eq(column, v);
    }
    const term = searchTerm(q.get('q') ?? '');
    if (term) query = query.or(`title.ilike.%${term}%,source.ilike.%${term}%`);
    if (calendar) {
      const range = periodRange('month', `${month}-01`);
      query = query.gte('published_on', range.from).lte('published_on', range.to);
    } else {
      if (q.get('when') === 'upcoming') query = query.gte('published_on', today);
      if (q.get('when') === 'past') query = query.lt('published_on', today);
      if (q.get('from')) query = query.gte('published_on', q.get('from')!);
      if (q.get('to')) query = query.lte('published_on', q.get('to')!);
    }
    const start = calendar ? 0 : (Math.max(0, Number(q.get('page')) || 0)) * PAGE;
    void query
      .order('published_on', { ascending: q.get('when') === 'upcoming' || calendar })
      .order('created_at', { ascending: false })
      .range(start, start + (calendar ? 999 : PAGE - 1))
      .then(({ data, count, error }) => {
        if (stale) return;
        setError(error ? 'Could not load news events.' : '');
        setData({ key, events: (data as NewsEvent[] | null) ?? [], total: count ?? 0 });
      });
    return () => { stale = true; };
  }, [key, month, today]);

  const selected = get('day');
  const shown = view === 'calendar' && selected ? data?.events.filter((e) => e.published_on === selected) : data?.events;

  return (
    <>
      <PageHeader title="News & Economic Calendar" action={<Link to="/news/new" className={primaryLink}>Add event</Link>} />
      <div className="mb-3"><Tabs label="Section" value={live ? 'live' : 'events'} options={[['live', 'Live news'], ['events', 'My events']]} onChange={(v) => set({ tab: v })} /></div>
      {live ? <LiveNews /> : (
      <>
      <p className="mb-3 text-xs text-muted">Events in this list are entered by hand.</p>
      <div className="mb-3"><Tabs label="View" value={view} options={[['list', 'List'], ['calendar', 'Calendar']]} onChange={(v) => set({ view: v === 'list' ? '' : v, day: '' })} /></div>
      <Card className="mb-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="col-span-2">
            <Input label="Search" type="search" placeholder="Title or source" value={get('q')} onChange={(e) => set({ q: e.target.value })} />
          </div>
          <Select label="Currency" value={get('currency')} onChange={(e) => set({ currency: e.target.value })}>
            <option value="">All</option>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </Select>
          <Select label="Importance" value={get('importance')} onChange={(e) => set({ importance: e.target.value })}>
            <option value="">All</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
          </Select>
          <Select label="Category" value={get('category')} onChange={(e) => set({ category: e.target.value })}>
            <option value="">All</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          {view === 'list' && (
            <>
              <Select label="When" value={get('when')} onChange={(e) => set({ when: e.target.value })}>
                <option value="">All dates</option><option value="upcoming">Upcoming</option><option value="past">Past (archive)</option>
              </Select>
              <Input label="From" type="date" value={get('from')} onChange={(e) => set({ from: e.target.value })} />
              <Input label="To" type="date" value={get('to')} onChange={(e) => set({ to: e.target.value })} />
            </>
          )}
        </div>
      </Card>
      <ErrorNote>{error}</ErrorNote>
      {!data || data.key !== key ? <Spinner /> : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          {view === 'calendar' && (
            <Card>
              <MonthCalendar month={month} selected={selected} onMonth={(m) => set({ month: m, day: '' })} onSelect={(d) => set({ day: d })}
                marks={data.events.map((e) => ({ date: e.published_on, strong: e.importance === 'high' }))} />
            </Card>
          )}
          <Card title={view === 'calendar' ? (selected ? formatDate(selected) : 'This month') : undefined}>
            {shown!.length === 0 ? <Empty>No events to show.</Empty> : <EventList events={shown!} />}
            {view === 'list' && <Pager page={page} size={PAGE} total={data.total} onPage={(p) => set({ page: String(p) })} />}
          </Card>
        </div>
      )}
      </>
      )}
    </>
  );
}
