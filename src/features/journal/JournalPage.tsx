import { ArrowDownRight, ArrowUpRight, Check, ChevronDown, ChevronLeft, ChevronRight, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Card, Empty, ErrorNote, Input, Spinner } from '../../components/ui';
import { computeStats, maxDrawdown, periodRange, shiftMonth, todayIn, type HistoryRow } from '../../lib/stats';
import { formatDate, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { ResultChip, Sparkline, tone } from '../records';
import { INSTRUMENTS, RESULTS, rText, signedUrls, type Attachment, type Trade } from './data';

const PAGE = 15;
const GALLERY_PAGE = 12;
type Shot = Attachment & { url?: string; trades: Pick<Trade, 'trade_date' | 'instrument'> };
const primary = 'inline-flex h-11 shrink-0 items-center gap-2 rounded-lg bg-accent-btn px-4 text-sm font-medium text-on-accent md:h-9';
const stripe = { win: 'border-l-success', loss: 'border-l-danger', breakeven: 'border-l-muted', open: 'border-l-info' };
const monthName = (value: string) => new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}-01`));
const signed = (n: number | null) => (n === null ? '—' : `${n > 0 ? '+' : ''}${n}R`);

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
          const v = q.get(k)?.split(',').filter(Boolean);
          if (v?.length) query = query.in(prefix + k, v);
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
  const list = (k: string) => get(k).split(',').filter(Boolean);
  const toggle = (k: string, value: string) => set({ [k]: (list(k).includes(value) ? list(k).filter((v) => v !== value) : [...list(k), value]).join(',') });
  const choices: [string, string, [string, string][]][] = [
    ['result', 'Result', Object.entries(RESULTS)],
    ['direction', 'Direction', [['buy', 'Buy'], ['sell', 'Sell']]],
    ['instrument', 'Pair', INSTRUMENTS.map((i) => [i, i])],
  ];
  const picked = [
    ...choices.flatMap(([k, , options]) => options.filter(([v]) => list(k).includes(v)).map(([, label]) => label)),
    ...(get('from') || get('to') ? ['Dates'] : []),
    ...(get('archived') ? ['Archived'] : []),
  ];
  const clear = () => setParams(view === 'gallery' ? { view } : {}, { replace: true });
  const loading = !data || (data.key !== key && !error);
  const stats = data && computeStats(data.all);
  const step = 'flex size-11 shrink-0 items-center justify-center text-muted hover:text-text md:size-9';
  const chip = (on: boolean) => `flex h-10 items-center justify-center gap-1 rounded-lg border px-3 text-sm font-medium md:h-9 ${on ? 'border-accent bg-accent/12 text-accent' : 'border-line text-muted hover:text-text'}`;
  const heading = 'text-xs font-semibold tracking-wider text-muted uppercase';
  const dates = get('from') || get('to');
  const whole = periodRange('month', `${month}-01`);
  const period = !dates ? 'All dates' : get('from') !== whole.from || get('to') !== whole.to ? 'Custom dates' : monthName(month);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <div className="flex items-center justify-between gap-3">
        <h1 className="min-w-0 text-2xl font-semibold tracking-tight">Trading Journal</h1>
        <Link to="/journal/new" className={primary}><Plus className="size-4" aria-hidden />Add trade</Link>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-card p-1 sm:w-80" role="group" aria-label="Journal view">
        {([['list', 'Trades'], ['gallery', 'Screenshots']] as const).map(([value, label]) => (
          <button key={value} type="button" aria-pressed={view === value} onClick={() => set({ view: value === 'gallery' ? value : '' })}
            className={`h-10 rounded-lg text-sm font-medium md:h-8 ${view === value ? 'bg-accent-btn text-on-accent' : 'text-muted hover:text-text'}`}>
            {label}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-card shadow-card">
        <div className="flex items-center border-b border-line">
          <button type="button" className={step} aria-label="Previous month" onClick={() => goMonth(shiftMonth(month, -1))}><ChevronLeft className="size-4" /></button>
          <button type="button" className="h-11 min-w-0 flex-1 text-sm font-semibold md:h-9" title="Show one month" onClick={() => goMonth(month)}>{period}</button>
          <button type="button" className={step} aria-label="Next month" onClick={() => goMonth(shiftMonth(month, 1))}><ChevronRight className="size-4" /></button>
        </div>
        <div className="flex gap-2 p-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search strategy, setup or notes</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input type="search" placeholder="Search notes" value={get('q')} onChange={(e) => set({ q: e.target.value })}
              className="h-11 w-full rounded-lg border border-line bg-bg-2 pr-3 pl-9 text-base placeholder:text-muted md:h-9 md:text-sm" />
          </label>
          <button type="button" aria-expanded={open} aria-controls="journal-filters" onClick={() => setOpen(!open)} className={`${chip(picked.length > 0)} h-11 shrink-0`}>
            <SlidersHorizontal className="size-4" aria-hidden />Filters{picked.length > 0 && ` (${picked.length})`}
            <ChevronDown className={`size-4 ${open ? 'rotate-180' : ''}`} aria-hidden />
          </button>
        </div>
        {!open && picked.length > 0 && <p className="truncate px-3 pb-2 text-xs text-muted">{picked.join(', ')}</p>}
        {open && (
          <div id="journal-filters" className="grid gap-4 border-t border-line p-3">
            {choices.map(([k, title, options]) => (
              <div key={k} className="grid gap-2" role="group" aria-label={title}>
                <p aria-hidden className={heading}>{title}</p>
                <div className="flex flex-wrap gap-2">
                  {options.map(([value, label]) => {
                    const on = list(k).includes(value);
                    return (
                      <button key={value} type="button" aria-pressed={on} onClick={() => toggle(k, value)} className={chip(on)}>
                        {on && <Check className="size-3.5" aria-hidden />}{label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            <div className="grid grid-cols-2 gap-3 sm:max-w-md">
              <Input label="From" type="date" value={get('from')} onChange={(e) => set({ from: e.target.value })} />
              <Input label="To" type="date" value={get('to')} onChange={(e) => set({ to: e.target.value })} />
            </div>
            <button type="button" aria-pressed={!!get('archived')} onClick={() => set({ archived: get('archived') ? '' : '1' })} className={`${chip(!!get('archived'))} justify-self-start`}>
              {get('archived') && <Check className="size-3.5" aria-hidden />}Archived trades
            </button>
            <div className="flex gap-2">
              <button type="button" disabled={!filtered} onClick={clear} className="h-11 flex-1 rounded-lg border border-line text-sm font-medium disabled:opacity-50 sm:flex-none sm:px-6 md:h-9">Clear all</button>
              <button type="button" onClick={() => setOpen(false)} className="h-11 flex-1 rounded-lg bg-accent-btn text-sm font-medium text-on-accent sm:flex-none sm:px-6 md:h-9">
                {data && !loading ? `Show ${data.total} ${view === 'gallery' ? 'screenshot' : 'trade'}${data.total === 1 ? '' : 's'}` : 'Done'}
              </button>
            </div>
          </div>
        )}
      </div>

      <ErrorNote>{error}</ErrorNote>
      {loading ? <Spinner /> : !data || !stats ? null : (
        <>
          {view === 'list' && data.total > 0 && (
            <section aria-label="Results" className="overflow-hidden rounded-xl border border-line bg-card shadow-card">
              <div className="flex items-end justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className={heading}>Net result</p>
                  <p className={`text-3xl font-semibold tracking-tight tabular-nums ${tone(stats.netR)}`}>{signed(stats.netR)}</p>
                  <p className="text-xs text-muted">{stats.total} {stats.total === 1 ? 'trade' : 'trades'} · {stats.wins} won, {stats.losses} lost, {stats.breakeven} even</p>
                </div>
                <div className="shrink-0"><Sparkline rows={data.all} /></div>
              </div>
              <dl className="grid grid-cols-3 divide-x divide-line border-t border-line text-center">
                {[['Win rate', stats.winRate === null ? '—' : `${stats.winRate}%`], ['Average', signed(stats.averageR)],
                  ['Profit factor', stats.profitFactor === null ? '—' : String(stats.profitFactor)]].map(([label, value]) => (
                  <div key={label} className="min-w-0 px-1 py-2.5">
                    <dt className="text-xs text-muted">{label}</dt>
                    <dd className="truncate font-semibold tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="border-t border-line px-4 py-2 text-xs text-muted">Largest drawdown: {maxDrawdown(data.all)}R</p>
            </section>
          )}
          {data.total === 0 ? (
            <Card>
              <Empty>
                {view === 'gallery' ? 'No screenshots to show.' : filtered ? 'No trades match these filters.' : 'No trades yet.'}
              </Empty>
              {filtered ? <button type="button" onClick={clear} className="mx-auto block py-2 text-sm font-medium text-accent">Clear filters</button>
                : view === 'list' && <Link to="/journal/new" className={`${primary} mx-auto flex w-fit`}>Add your first trade</Link>}
            </Card>
          ) : view === 'gallery' ? (
            <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              {data.shots.map((s) => (
                <li key={s.id}>
                  <Link to={`/journal/${s.trade_id}`} className="block overflow-hidden rounded-xl border border-line bg-card shadow-card hover:border-accent">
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
            <ul className="grid gap-2">
              {data.trades.map((t, i) => {
                const Arrow = t.direction === 'buy' ? ArrowUpRight : ArrowDownRight;
                const title = t.trade_date.slice(0, 7);
                const detail = [t.strategy, t.setup].filter(Boolean).join(', ');
                return (
                  <li key={t.id} className="grid gap-2">
                    {data.trades[i - 1]?.trade_date.slice(0, 7) !== title && <h2 className={`${heading} pt-1`}>{monthName(title)}</h2>}
                    <Link to={`/journal/${t.id}`} className={`flex items-center gap-3 rounded-xl border border-l-4 border-line bg-card p-3 shadow-card hover:bg-bg-2 ${stripe[t.result]}`}>
                      <span className="grid min-w-0 flex-1 gap-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">{t.instrument}</span>
                          <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-medium capitalize ${t.direction === 'buy' ? 'bg-success/12 text-success' : 'bg-danger/12 text-danger'}`}>
                            <Arrow className="size-3" aria-hidden />{t.direction}
                          </span>
                          <span className="text-xs text-muted">{t.timeframe}</span>
                        </span>
                        <span className="truncate text-xs text-muted">{formatDate(t.trade_date)}{detail && ` · ${detail}`}</span>
                      </span>
                      <span className="grid shrink-0 justify-items-end gap-1">
                        <span className={`font-semibold tabular-nums ${t.r_multiple === null ? 'text-muted' : tone(Number(t.r_multiple))}`}>{t.r_multiple === null ? '—' : rText(t.r_multiple)}</span>
                        <ResultChip result={t.result} />
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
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
