import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MonthCalendar, Pager, plainLink, primaryLink, searchTerm, useQuery } from '../../components/research';
import { Card, Empty, ErrorNote, Input, PageHeader, Select, Spinner } from '../../components/ui';
import { periodRange, todayIn } from '../../lib/stats';
import { formatDate, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { Tabs } from '../records';
import { signedUrls } from '../journal/data';
import { authorNames, FIELDS, PAIRS, type Analysis } from './data';

const PAGE = 12;

export default function AnalysisPage() {
  const profile = useAuth().profile!;
  const { get, set, key } = useQuery();
  const pair = PAIRS.includes(get('instrument')) ? get('instrument') : PAIRS[0];
  const view = ['calendar', 'gallery'].includes(get('view')) ? get('view') : 'archive';
  const month = get('month') || todayIn(profile.timezone).slice(0, 7);
  const page = Math.max(0, Number(get('page')) || 0);
  const [data, setData] = useState<{ key: string; rows: Analysis[]; total: number; urls: Record<string, string>; names: Record<string, string> }>();
  const [error, setError] = useState('');

  useEffect(() => {
    let stale = false;
    async function load() {
      const q = new URLSearchParams(key);
      let query = supabase.from('market_analyses').select('*', { count: 'exact' }).eq('instrument', pair);
      // "Mine" must filter by owner: shared rows from others are also readable.
      query = q.get('scope') === 'shared' ? query.eq('visibility', 'shared') : query.eq('owner_id', profile.id);
      if (q.get('period')) query = query.eq('period', q.get('period')!);
      const term = searchTerm(q.get('q') ?? '');
      if (term) query = query.or(FIELDS.map(([f]) => `${f}.ilike.%${term}%`).join(','));
      if (view === 'gallery') query = query.not('screenshot_path', 'is', null);
      if (view === 'calendar') {
        const range = periodRange('month', `${month}-01`);
        query = query.gte('analysis_date', range.from).lte('analysis_date', range.to);
      }
      const start = view === 'calendar' ? 0 : (Math.max(0, Number(q.get('page')) || 0)) * PAGE;
      const { data, count, error } = await query.order('analysis_date', { ascending: false })
        .order('created_at', { ascending: false }).range(start, start + (view === 'calendar' ? 999 : PAGE - 1));
      if (error) throw error;
      const rows = data as Analysis[];
      const urls = view === 'gallery' ? await signedUrls(rows.map((r) => r.screenshot_path!)) : {};
      const names = q.get('scope') === 'shared' ? await authorNames() : {};
      if (stale) return;
      setError('');
      setData({ key, rows, total: count ?? 0, urls, names });
    }
    load().catch(() => { if (!stale) { setError('Could not load analyses.'); setData({ key, rows: [], total: 0, urls: {}, names: {} }); } });
    return () => { stale = true; };
  }, [key, pair, view, month, profile.id]);

  const day = get('day');
  const shared = get('scope') === 'shared';
  const rows = view === 'calendar' && day ? data?.rows.filter((r) => r.analysis_date === day) : data?.rows;
  const summary = (a: Analysis) => [a.daily_trend, a.observations, a.h4_structure].find(Boolean) ?? 'No summary';

  return (
    <>
      <PageHeader title="Market Analysis" action={
        <div className="flex gap-2">
          <Link to="/analysis/templates" className={plainLink}>Templates</Link>
          <Link to={`/analysis/new?instrument=${pair}`} className={primaryLink}>New analysis</Link>
        </div>
      } />
      <div className="mb-3"><Tabs label="Instrument" value={pair} options={PAIRS.map((p) => [p, p])} onChange={(v) => set({ instrument: v, day: '' })} /></div>
      {pair === 'DXY' && <p className="mb-3 text-xs text-muted">The dollar index is for research only.</p>}
      <Card className="mb-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="col-span-2 md:col-span-1">
            <Input label="Search" type="search" placeholder="Any field" value={get('q')} onChange={(e) => set({ q: e.target.value })} />
          </div>
          <Select label="View" value={view} onChange={(e) => set({ view: e.target.value === 'archive' ? '' : e.target.value, day: '' })}>
            <option value="archive">Archive</option><option value="calendar">Calendar</option><option value="gallery">Screenshots</option>
          </Select>
          <Select label="Period" value={get('period')} onChange={(e) => set({ period: e.target.value })}>
            <option value="">Daily and weekly</option><option value="daily">Daily</option><option value="weekly">Weekly</option>
          </Select>
          <Select label="Whose" value={get('scope')} onChange={(e) => set({ scope: e.target.value })}>
            <option value="">Mine</option><option value="shared">Shared by traders</option>
          </Select>
        </div>
      </Card>
      <ErrorNote>{error}</ErrorNote>
      {!data || data.key !== key ? <Spinner /> : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          {view === 'calendar' && (
            <Card>
              <MonthCalendar month={month} selected={day} onMonth={(m) => set({ month: m, day: '' })} onSelect={(d) => set({ day: d })}
                marks={data.rows.map((r) => ({ date: r.analysis_date }))} />
            </Card>
          )}
          <Card>
            {rows!.length === 0 ? <Empty>No {pair} analyses to show.</Empty> : view === 'gallery' ? (
              <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                {rows!.map((a) => (
                  <li key={a.id}>
                    <Link to={`/analysis/${a.id}`} className="block overflow-hidden rounded-md border border-line">
                      <img src={data.urls[a.screenshot_path!]} alt={`${a.instrument} chart`} loading="lazy" className="aspect-video w-full bg-bg-2 object-cover" />
                      <span className="block truncate px-2 py-1.5 text-xs text-muted">{formatDate(a.analysis_date)} · {a.period}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="divide-y divide-line">
                {rows!.map((a) => (
                  <li key={a.id}>
                    <Link to={`/analysis/${a.id}`} className="block py-3 text-sm hover:bg-bg-2">
                      <span className="flex flex-wrap gap-x-2">
                        <span className="font-medium">{formatDate(a.analysis_date)}</span>
                        <span className="text-muted capitalize">{a.period}</span>
                        {a.visibility === 'shared' && <span className="text-accent">Shared</span>}
                        {shared && <span className="text-muted">by {a.owner_id === profile.id ? 'you' : data.names[a.owner_id] || 'a trader'}</span>}
                      </span>
                      <span className="block truncate text-muted">{summary(a)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {view !== 'calendar' && <Pager page={page} size={PAGE} total={data.total} onPage={(p) => set({ page: String(p) })} />}
          </Card>
        </div>
      )}
    </>
  );
}
