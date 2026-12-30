import { ChevronLeft, ChevronRight, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Card, Empty, ErrorNote, Input, Select, Spinner } from '../../components/ui';
import { computeStats, maxDrawdown, periodRange, shiftMonth, todayIn, type HistoryRow } from '../../lib/stats';
import { formatDate, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { RecordList, Summary, Tabs } from '../records';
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
  const [data, setData] = useState<{ key: string; trades: Trade[]; shots: Shot[]; total: number; all: HistoryRow[] }>();
  const [open, setOpen] = useState(false);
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
      // Strip characters that have meaning in PostgREST filter syntax.
      const term = (q.get('q') ?? '').replace(/[,()*%\\"]/g, ' ').trim();
      function build(columns: string, prefix: string) {
        // Always filter by owner: administrators can read other traders' rows.
        let query = supabase.from(prefix ? 'trade_attachments' : 'trades')
          .select(columns, { count: 'exact' }).eq('owner_id', profile.id);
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
        if (term) {
          query = query.or(`strategy.ilike.%${term}%,setup.ilike.%${term}%,notes.ilike.%${term}%`,
            prefix ? { referencedTable: 'trades' } : undefined);
        }
        return query;
      }

      let query = gallery ? build('*, trades!inner(trade_date, instrument)', 'trades.') : build('*', '');
      if (!gallery) query = query.order('trade_date', { ascending: false });
      const { data, count, error } = await query
        .order('created_at', { ascending: false }).range(start, start + size - 1);
      if (error) throw error;

      // Totals cover every matching record, not only this page.
      const all: HistoryRow[] = [];
      for (let from = 0; !gallery; from += 1000) {
        const rows = await build('result, r_multiple, trade_date, created_at', '').order('id').range(from, from + 999);
        if (rows.error) throw rows.error;
        all.push(...(rows.data as unknown as HistoryRow[]));
        if (rows.data.length < 1000) break;
      }

      let shots = (gallery ? data : []) as unknown as Shot[];
      if (shots.length) {
        const urls = await signedUrls(shots.map((s) => s.storage_path));
        shots = shots.map((s) => ({ ...s, url: urls[s.storage_path] }));
      }
      if (stale) return;
      setError('');
      setData({ key, trades: (gallery ? [] : data) as unknown as Trade[], shots, total: count ?? 0, all });
    }
    load().catch(() => { if (!stale) setError('Could not load your records. Check your connection and reload.'); });
    return () => { stale = true; };
  }, [key, profile.id]);

  const month = get('from') ? get('from').slice(0, 7) : todayIn(profile.timezone).slice(0, 7);
  const goMonth = (value: string) => set(periodRange('month', `${value}-01`));
  const filtered = ['q', 'instrument', 'result', 'direction', 'from', 'to', 'archived'].some((k) => get(k));
  const size = view === 'gallery' ? GALLERY_PAGE : PAGE;
  const extra = ['instrument', 'result', 'direction', 'from', 'to', 'archived'].filter((k) => get(k)).length;
  const loading = !data || (data.key !== key && !error);
  const step = 'flex size-11 items-center justify-center text-muted hover:text-text md:size-9';

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Trading Journal</h1>
          <p className="text-sm text-muted">Your demo and manual trades, and what you learned from them.</p>
        </div>
        <Link to="/journal/new" className="inline-flex h-11 items-center gap-2 rounded-md bg-accent-btn px-4 text-sm font-medium text-on-accent md:h-9">
          <Plus className="size-4" aria-hidden />Add record
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs label="Journal view" value={view} options={[['list', 'Records'], ['gallery', 'Screenshots']]}
          onChange={(v) => set({ view: v === 'gallery' ? v : '' })} />
        <div className="flex items-center rounded-lg border border-line bg-bg-2">
          <button type="button" className={step} aria-label="Previous month" onClick={() => goMonth(shiftMonth(month, -1))}><ChevronLeft className="size-4" /></button>
          <button type="button" className="h-11 min-w-32 text-sm font-medium md:h-9" title="Show one month" onClick={() => goMonth(month)}>
            {!get('from') && !get('to') ? 'All dates'
              : get('from') !== periodRange('month', `${month}-01`).from || get('to') !== periodRange('month', `${month}-01`).to ? 'Custom dates'
              : new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01`))}
          </button>
          <button type="button" className={step} aria-label="Next month" onClick={() => goMonth(shiftMonth(month, 1))}><ChevronRight className="size-4" /></button>
        </div>
      </div>

      <div className="grid gap-3">
        <div className="flex gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search strategy, setup or notes</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input type="search" placeholder="Search strategy, setup or notes" value={get('q')} onChange={(e) => set({ q: e.target.value })}
              className="h-11 w-full rounded-md border border-line bg-bg-2 pr-3 pl-9 text-base placeholder:text-muted md:h-9 md:text-sm" />
          </label>
          <Button variant="secondary" aria-expanded={open} onClick={() => setOpen(!open)}>
            <SlidersHorizontal className="size-4" aria-hidden />Filters{extra > 0 && ` (${extra})`}
          </Button>
        </div>
        {open && (
          <Card>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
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
              <Input label="From" type="date" value={get('from')} onChange={(e) => set({ from: e.target.value })} />
              <Input label="To" type="date" value={get('to')} onChange={(e) => set({ to: e.target.value })} />
              <Select label="Records" value={get('archived')} onChange={(e) => set({ archived: e.target.value })}>
                <option value="">Current</option>
                <option value="1">Archived</option>
              </Select>
            </div>
          </Card>
        )}
        {filtered && (
          <button type="button" className="justify-self-start py-1 text-sm text-accent"
            onClick={() => setParams(view === 'gallery' ? { view } : {}, { replace: true })}>Clear filters</button>
        )}
      </div>

      <ErrorNote>{error}</ErrorNote>
      {loading ? <Spinner /> : !data ? null : (
        <>
          {view === 'list' && data.total > 0 && <Summary figures={{ ...computeStats(data.all), maxDrawdown: maxDrawdown(data.all) }} />}
          {data.total === 0 ? (
            <Card>
              <Empty>
                {view === 'gallery' ? 'No screenshots to show.' : filtered ? 'No records match these filters.' : 'No records yet. Add your first demo trade.'}
              </Empty>
            </Card>
          ) : view === 'gallery' ? (
            <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              {data.shots.map((s) => (
                <li key={s.id}>
                  <Link to={`/journal/${s.trade_id}`} className="block overflow-hidden rounded-lg border border-line bg-card hover:border-accent">
                    <img src={s.url} alt={`${s.kind} screenshot, ${s.trades.instrument}`} loading="lazy" className="aspect-video w-full bg-bg-2 object-cover" />
                    <span className="block px-3 py-2">
                      <span className="block text-sm font-medium">{s.trades.instrument}</span>
                      <span className="block truncate text-xs text-muted capitalize">{s.kind}, {formatDate(s.trades.trade_date)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <RecordList rows={data.trades.map((t) => ({
              id: t.id, to: `/journal/${t.id}`, date: t.trade_date, instrument: t.instrument, direction: t.direction,
              timeframe: t.timeframe, details: [t.strategy, t.setup], result: t.result, r: t.r_multiple,
            }))} />
          )}
          {data.total > size && (
            <div className="flex items-center justify-between gap-3 text-sm">
              <Button variant="secondary" disabled={page === 0} onClick={() => set({ page: String(page - 1) })}>Previous</Button>
              <span className="text-muted">Page {page + 1} of {Math.ceil(data.total / size)}</span>
              <Button variant="secondary" disabled={(page + 1) * size >= data.total} onClick={() => set({ page: String(page + 1) })}>Next</Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
