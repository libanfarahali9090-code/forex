// Small charts for the reports page. They only draw figures worked out elsewhere.
import type { LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { signed } from '../../components/tradeViews';
import { computeStats, cumulativeR, groupRows } from '../../lib/stats';
import { formatDate } from '../../lib/supabase';
import { tone } from '../records';
import type { Row } from './data';

export function Ring({ value, label, size = 'size-16' }: { value: number | null; label: string; size?: string }) {
  return (
    <span className={`relative inline-block shrink-0 ${size}`} role="img" aria-label={`${label} ${value === null ? 'not available' : `${value}%`}`}>
      <svg viewBox="0 0 36 36" className="size-full -rotate-90" aria-hidden>
        <circle cx="18" cy="18" r="15.5" fill="none" strokeWidth="4" className="stroke-line" />
        {Boolean(value) && <circle cx="18" cy="18" r="15.5" fill="none" strokeWidth="4" strokeLinecap="round" pathLength="100" strokeDasharray={`${value} 100`} className="stroke-accent" />}
      </svg>
      <span aria-hidden className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="text-sm font-semibold tabular-nums">{value === null ? '—' : `${Math.round(value)}%`}</span>
        <span className="mt-0.5 text-[10px] text-muted">won</span>
      </span>
    </span>
  );
}

/** Cumulative R of one or more sets on the same dates and scale. The sets are drawn side by side, never added. */
export function Curves({ series, className = 'h-16' }: { series: { rows: Row[]; color: string }[]; className?: string }) {
  const lines = series.map((s) => ({ color: s.color, points: cumulativeR(s.rows) })).filter((l) => l.points.length);
  if (!lines.length) return null;
  const dates = [...new Set(lines.flatMap((l) => l.points.map((p) => p.time)))].sort();
  const values = [0, ...lines.flatMap((l) => l.points.map((p) => p.value))];
  const low = Math.min(...values);
  const range = Math.max(...values) - low || 1;
  const y = (v: number) => 38 - ((v - low) / range) * 36;
  // Every line starts at zero, one step before the first date.
  const x = (date: string) => ((dates.indexOf(date) + 1) / dates.length) * 100;
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className={`block w-full ${className}`} aria-hidden>
      <line x1="0" x2="100" y1={y(0)} y2={y(0)} className="stroke-line" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
      {lines.map((l) => (
        <polyline key={l.color} fill="none" stroke={l.color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke"
          points={[`0,${y(0)}`, ...l.points.map((p) => `${x(p.time)},${y(p.value)}`)].join(' ')} />
      ))}
    </svg>
  );
}

const MARK = { win: ['W', 'bg-success/15 text-success', 'Win'], loss: ['L', 'bg-danger/15 text-danger', 'Loss'], breakeven: ['E', 'bg-warn/15 text-warn', 'Break-even'] } as const;

/** The last closed results, oldest on the left. */
export function Form({ rows }: { rows: Row[] }) {
  const last = rows.filter((r) => r.result !== 'open')
    .sort((a, b) => a.trade_date.localeCompare(b.trade_date) || (a.created_at ?? '').localeCompare(b.created_at ?? '')).slice(-6);
  if (!last.length) return null;
  return (
    <span className="flex flex-wrap gap-1" role="img" aria-label={`Last results: ${last.map((r) => MARK[r.result as keyof typeof MARK][2]).join(', ')}`}>
      {last.map((r) => {
        const [letter, color] = MARK[r.result as keyof typeof MARK];
        return <span key={r.id} aria-hidden className={`grid size-6 place-items-center rounded-md text-[11px] font-bold ${color}`}>{letter}</span>;
      })}
    </span>
  );
}

const WEEKS = 15;
const DAY = 86_400_000;

/** One square per day, coloured by the day's net R. Covers the weeks up to the latest record. */
export function DayMap({ rows }: { rows: Row[] }) {
  const [picked, setPicked] = useState('');
  const days = new Map(groupRows(rows, (r) => r.trade_date).map(([date, list]) => [date, computeStats(list)]));
  const latest = [...days.keys()].sort().at(-1);
  if (!latest) return null;
  const end = Date.parse(`${latest}T00:00:00Z`);
  const start = end - (((new Date(end).getUTCDay() + 6) % 7) + (WEEKS - 1) * 7) * DAY;
  const dates = Array.from({ length: WEEKS * 7 }, (_, i) => new Date(start + i * DAY).toISOString().slice(0, 10));
  // Laid out row by row: one row for each weekday, one column for each week.
  const cells = Array.from({ length: 7 }, (_, weekday) => dates.filter((_date, i) => i % 7 === weekday)).flat();
  const day = days.get(picked);
  return (
    <div className="mx-auto max-w-md">
      <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${WEEKS}, minmax(0, 1fr))` }}>
        {cells.map((date) => {
          const s = days.get(date);
          if (!s) return <span key={date} aria-hidden className="aspect-square rounded-sm bg-line/40" />;
          const color = s.netR > 0 ? 'bg-success' : s.netR < 0 ? 'bg-danger' : 'bg-warn';
          return <button key={date} type="button" aria-label={`${formatDate(date)}, ${signed(s.netR)}`} aria-pressed={picked === date} onClick={() => setPicked(date)}
            className={`aspect-square min-h-0! min-w-0! rounded-sm ${color} ${picked === date ? 'ring-2 ring-text' : ''}`} />;
        })}
      </div>
      <p className="mt-2 flex justify-between gap-3 text-xs text-muted" aria-live="polite">
        {day ? <><span>{formatDate(picked)}</span><span className={`font-semibold ${tone(day.netR)}`}>{signed(day.netR)} · {day.total}</span></>
          : <><span>{formatDate(dates[0]!)}</span><span>{formatDate(latest)}</span></>}
      </p>
    </div>
  );
}

/** An icon, a figure and one or two words. */
export function Tile({ icon: Icon, label, value, color = '', hint }: { icon: LucideIcon; label: string; value: string; color?: string; hint?: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-xl border border-line bg-card p-3 shadow-card" title={hint}>
      <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-lg bg-bg ${color || 'text-accent'}`}><Icon className="size-4" /></span>
      <dl className="min-w-0">
        <dd className={`truncate text-lg leading-tight font-semibold tabular-nums ${color}`}>{value}</dd>
        <dt className="truncate text-xs text-muted">{label}</dt>
      </dl>
    </div>
  );
}
