// The results card and trade card shared by the trading journal and the backtest pages.
import { ArrowDownRight, ArrowUpRight, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ResultChip, Sparkline, tone, type RecordRow } from '../features/records';
import { rText } from '../features/journal/data';
import { maxDrawdown, type Stats, type StatRow } from '../lib/stats';
import { formatDate } from '../lib/supabase';

export const signed = (n: number | null) => (n === null ? '—' : `${n > 0 ? '+' : ''}${n}R`);
export const eyebrow = 'text-xs font-semibold tracking-wider text-muted uppercase';
const stripe = { win: 'border-l-success', loss: 'border-l-danger', breakeven: 'border-l-muted', open: 'border-l-info' };
const monthName = (value: string) => new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}-01`));

export function ResultsCard({ stats, rows, noun = 'trade' }: { stats: Stats; rows: StatRow[]; noun?: string }) {
  return (
    <section aria-label="Results" className="overflow-hidden rounded-xl border border-line bg-card shadow-card">
      <div className="flex items-end justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className={eyebrow}>Net result</p>
          <p className={`text-3xl font-semibold tracking-tight tabular-nums ${tone(stats.netR)}`}>{signed(stats.netR)}</p>
          <p className="text-xs text-muted">{stats.total} {noun}{stats.total === 1 ? '' : 's'} · {stats.wins} won, {stats.losses} lost, {stats.breakeven} even</p>
        </div>
        <div className="shrink-0"><Sparkline rows={rows} /></div>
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
      <p className="border-t border-line px-4 py-2 text-xs text-muted">Largest drawdown: {maxDrawdown(rows)}R</p>
    </section>
  );
}

/** Trades as cards, newest first, with a heading for each month. */
export function TradeCards({ rows }: { rows: RecordRow[] }) {
  return (
    <ul className="grid gap-2">
      {rows.map((t, i) => {
        const Arrow = t.direction === 'buy' ? ArrowUpRight : ArrowDownRight;
        const month = t.date.slice(0, 7);
        const detail = t.details.filter(Boolean).join(', ');
        return (
          <li key={t.id} className="grid gap-2">
            {rows[i - 1]?.date.slice(0, 7) !== month && <h2 className={`${eyebrow} pt-1`}>{monthName(month)}</h2>}
            <Link to={t.to} className={`flex items-center gap-3 rounded-xl border border-l-4 border-line bg-card p-3 shadow-card hover:bg-bg-2 ${stripe[t.result]}`}>
              <span className="grid min-w-0 flex-1 gap-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{t.instrument}</span>
                  <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-medium capitalize ${t.direction === 'buy' ? 'bg-success/12 text-success' : 'bg-danger/12 text-danger'}`}>
                    <Arrow className="size-3" aria-hidden />{t.direction}
                  </span>
                  <span className="text-xs text-muted">{t.timeframe}</span>
                </span>
                <span className="truncate text-xs text-muted">{formatDate(t.date)}{detail && ` · ${detail}`}</span>
              </span>
              <span className="grid shrink-0 justify-items-end gap-1">
                <span className={`font-semibold tabular-nums ${t.r === null ? 'text-muted' : tone(Number(t.r))}`}>{t.r === null ? '—' : rText(t.r)}</span>
                <ResultChip result={t.result} />
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
