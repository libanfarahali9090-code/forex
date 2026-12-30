import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Card, Empty, ErrorNote, Input, PageHeader, Select, Spinner } from '../../components/ui';
import { periodRange, shiftMonth, todayIn } from '../../lib/stats';
import { formatDate, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { INSTRUMENTS, RESULTS, rText, signedUrls, type Attachment, type Trade } from './data';

const PAGE = 15;
const GALLERY_PAGE = 12;
type Shot = Attachment & { url?: string; trades: Pick<Trade, 'trade_date' | 'instrument'> };

export const ResultText = ({ trade }: { trade: Pick<Trade, 'result' | 'r_multiple'> }) => (
  <span className={trade.result === 'win' ? 'text-success' : trade.result === 'loss' ? 'text-danger' : 'text-muted'}>
    {RESULTS[trade.result]}{trade.r_multiple !== null && ` ${rText(trade.r_multiple)}`}
  </span>
);

export default function JournalPage() {
  const profile = useAuth().profile!;
  const [params, setParams] = useSearchParams();
  const get = (k: string) => params.get(k) ?? '';
  const view = get('view') === 'gallery' ? 'gallery' : 'list';
  const page = Math.max(0, Number(get('page')) || 0);
  const [data, setData] = useState<{ key: string; trades: Trade[]; shots: Shot[]; total: number }>();
  const [error, setError] = useState('');
  const key = params.toString();

  function set(values: Record<string, string>) {
    // Read the live URL so two quick changes cannot overwrite each other.
    const next = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries({ page: '', ...values })) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  }

  useEffect(() => {
    let stale = false;
    const q = new URLSearchParams(key);
    const gallery = q.get('view') === 'gallery';
    const size = gallery ? GALLERY_PAGE : PAGE;
    const start = (Math.max(0, Number(q.get('page')) || 0)) * size;

    async function load() {
      // Always filter by owner: administrators can read other traders' rows.
      const prefix = gallery ? 'trades.' : '';
      let query = gallery
        ? supabase.from('trade_attachments')
            .select('*, trades!inner(trade_date, instrument)', { count: 'exact' })
        : supabase.from('trades').select('*', { count: 'exact' });
      query = query.eq('owner_id', profile.id);
      query = q.get('archived') === '1'
        ? query.not(`${prefix}archived_at`, 'is', null)
        : query.is(`${prefix}archived_at`, null);
      for (const k of ['instrument', 'result', 'direction']) {
        const v = q.get(k);
        if (v) query = query.eq(prefix + k, v);
      }
      const from = q.get('from');
      const to = q.get('to');
      if (from) query = query.gte(`${prefix}trade_date`, from);
      if (to) query = query.lte(`${prefix}trade_date`, to);
      // Strip characters that have meaning in PostgREST filter syntax.
      const term = (q.get('q') ?? '').replace(/[,()*%\\"]/g, ' ').trim();
      if (term) {
        query = query.or(`strategy.ilike.%${term}%,setup.ilike.%${term}%,notes.ilike.%${term}%`,
          gallery ? { referencedTable: 'trades' } : undefined);
      }
      if (!gallery) query = query.order('trade_date', { ascending: false });
      const { data, count, error } = await query
        .order('created_at', { ascending: false }).range(start, start + size - 1);
      if (error) throw error;

      let shots = (gallery ? data : []) as unknown as Shot[];
      if (shots.length) {
        const urls = await signedUrls(shots.map((s) => s.storage_path));
        shots = shots.map((s) => ({ ...s, url: urls[s.storage_path] }));
      }
      if (stale) return;
      setError('');
      setData({ key, trades: (gallery ? [] : data) as unknown as Trade[], shots, total: count ?? 0 });
    }
    load().catch(() => { if (!stale) setError('Could not load your records. Check your connection and reload.'); });
    return () => { stale = true; };
  }, [key, profile.id]);

  const month = get('from') ? get('from').slice(0, 7) : todayIn(profile.timezone).slice(0, 7);
  const goMonth = (value: string) => set(periodRange('month', `${value}-01`));
  const filtered = ['q', 'instrument', 'result', 'direction', 'from', 'to', 'archived'].some((k) => get(k));
  const size = view === 'gallery' ? GALLERY_PAGE : PAGE;
  const tab = (active: boolean) =>
    `inline-flex h-11 items-center border-b-2 px-3 text-sm font-medium md:h-9 ${active ? 'border-accent text-text' : 'border-transparent text-muted'}`;

  return (
    <>
      <PageHeader title="Trading Journal" action={
        <Link to="/journal/new" className="inline-flex h-11 items-center rounded-md bg-accent-btn px-4 text-sm font-medium text-white md:h-9">Add record</Link>
      } />
      <div className="mb-3 flex gap-1 border-b border-line">
        <button type="button" className={tab(view === 'list')} onClick={() => set({ view: '' })}>Records</button>
        <button type="button" className={tab(view === 'gallery')} onClick={() => set({ view: 'gallery' })}>Screenshots</button>
      </div>

      <Card className="mb-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="col-span-2">
            <Input label="Search" type="search" placeholder="Strategy, setup or notes" value={get('q')} onChange={(e) => set({ q: e.target.value })} />
          </div>
          <Select label="Instrument" value={get('instrument')} onChange={(e) => set({ instrument: e.target.value })}>
            <option value="">All</option>
            {INSTRUMENTS.map((i) => <option key={i}>{i}</option>)}
          </Select>
          <Select label="Result" value={get('result')} onChange={(e) => set({ result: e.target.value })}>
            <option value="">All</option>
            {Object.entries(RESULTS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </Select>
          <Select label="Direction" value={get('direction')} onChange={(e) => set({ direction: e.target.value })}>
            <option value="">All</option>
            <option value="buy">Buy</option>
            <option value="sell">Sell</option>
          </Select>
          <Select label="Records" value={get('archived')} onChange={(e) => set({ archived: e.target.value })}>
            <option value="">Current</option>
            <option value="1">Archived</option>
          </Select>
          <Input label="From" type="date" value={get('from')} onChange={(e) => set({ from: e.target.value })} />
          <Input label="To" type="date" value={get('to')} onChange={(e) => set({ to: e.target.value })} />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button variant="secondary" aria-label="Previous month" onClick={() => goMonth(shiftMonth(month, -1))}><ChevronLeft className="size-4" /></Button>
          <Button variant="secondary" onClick={() => goMonth(month)} className="min-w-32">
            {new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01`))}
          </Button>
          <Button variant="secondary" aria-label="Next month" onClick={() => goMonth(shiftMonth(month, 1))}><ChevronRight className="size-4" /></Button>
          {filtered && <Button variant="secondary" onClick={() => setParams(view === 'gallery' ? { view } : {}, { replace: true })}>Clear filters</Button>}
        </div>
      </Card>

      <ErrorNote>{error}</ErrorNote>
      {!data || (data.key !== key && !error) ? <Spinner /> : (
        <Card>
          {data.total === 0 ? (
            <Empty>
              {view === 'gallery' ? 'No screenshots to show.' : filtered ? 'No records match these filters.' : 'No records yet. Add your first demo trade.'}
            </Empty>
          ) : view === 'gallery' ? (
            <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              {data.shots.map((s) => (
                <li key={s.id}>
                  <Link to={`/journal/${s.trade_id}`} className="block overflow-hidden rounded-md border border-line">
                    <img src={s.url} alt={`${s.kind} screenshot, ${s.trades.instrument}`} loading="lazy" className="aspect-video w-full bg-bg-2 object-cover" />
                    <span className="block truncate px-2 py-1.5 text-xs text-muted capitalize">
                      {s.trades.instrument} · {formatDate(s.trades.trade_date)} · {s.kind}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="divide-y divide-line">
              {data.trades.map((t) => (
                <li key={t.id}>
                  <Link to={`/journal/${t.id}`} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-3 text-sm hover:bg-bg-2 md:grid-cols-[7rem_9rem_3rem_1fr_9rem] md:px-2">
                    <span className="text-muted md:order-1">{formatDate(t.trade_date)}</span>
                    <span className="text-right font-medium tabular-nums md:order-5"><ResultText trade={t} /></span>
                    <span className="font-medium md:order-2">{t.instrument} <span className="text-muted uppercase">{t.direction}</span></span>
                    <span className="text-right text-muted md:order-3 md:text-left">{t.timeframe}</span>
                    <span className="col-span-2 truncate text-muted md:order-4 md:col-span-1">{[t.strategy, t.setup].filter(Boolean).join(' · ')}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {data.total > size && (
            <div className="mt-4 flex items-center justify-between gap-3 text-sm">
              <Button variant="secondary" disabled={page === 0} onClick={() => set({ page: String(page - 1) })}>Previous</Button>
              <span className="text-muted">Page {page + 1} of {Math.ceil(data.total / size)}</span>
              <Button variant="secondary" disabled={(page + 1) * size >= data.total} onClick={() => set({ page: String(page + 1) })}>Next</Button>
            </div>
          )}
        </Card>
      )}
    </>
  );
}
