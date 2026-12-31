// Presentation shared by the trading journal and the backtesting laboratory.
import { ArrowDownRight, ArrowUpRight, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cumulativeR, type Outcome, type StatRow } from '../lib/stats';
import { formatDate } from '../lib/supabase';
import { RESULTS, rText } from './journal/data';

export const tone = (n: number) => (n > 0 ? 'text-success' : n < 0 ? 'text-danger' : 'text-text');
const signed = (n: number | null) => (n === null ? '—' : `${n > 0 ? '+' : ''}${n}R`);

export type Figures = {
  total: number; wins: number; losses: number; breakeven: number;
  winRate: number | null; averageR: number | null; profitFactor: number | null; netR: number; maxDrawdown?: number;
};

/** The headline figures, in one ruled panel so they read as a single statement. */
export function Summary({ figures: f }: { figures: Figures }) {
  const closed = f.wins + f.losses + f.breakeven;
  const cells: { label: string; value: string; color?: string; detail?: string }[] = [
    { label: 'Net result', value: signed(f.netR), color: tone(f.netR), detail: `${f.total} ${f.total === 1 ? 'record' : 'records'}` },
    { label: 'Win rate', value: f.winRate === null ? '—' : `${f.winRate}%`, detail: `${f.wins} won, ${f.losses} lost, ${f.breakeven} even` },
    { label: 'Average per trade', value: signed(f.averageR), color: tone(f.averageR ?? 0) },
    { label: 'Profit factor', value: f.profitFactor === null ? '—' : String(f.profitFactor), detail: f.maxDrawdown === undefined ? undefined : `Max drawdown ${f.maxDrawdown}R` },
  ];
  return (
    <dl className="shadow-card grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line lg:grid-cols-4">
      {cells.map((c, i) => (
        <div key={c.label} className="min-w-0 bg-card p-4">
          <dt className="text-xs text-muted">{c.label}</dt>
          <dd className={`mt-1 text-2xl font-semibold tracking-tight tabular-nums ${c.color ?? ''}`}>{c.value}</dd>
          {c.detail && <dd className="mt-1 text-xs text-muted">{c.detail}</dd>}
          {i === 1 && closed > 0 && (
            <dd className="mt-2 flex h-1 gap-px overflow-hidden rounded-full bg-line" aria-hidden>
              <span className="bg-success" style={{ width: `${(f.wins / closed) * 100}%` }} />
              <span className="bg-muted" style={{ width: `${(f.breakeven / closed) * 100}%` }} />
              <span className="bg-danger" style={{ width: `${(f.losses / closed) * 100}%` }} />
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}

export function Tabs({ label, value, options, onChange }: {
  label: string; value: string; options: [string, string][]; onChange: (value: string) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg border border-line bg-bg-2 p-1">
      {options.map(([key, text]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}
          className={`h-9 rounded-md px-4 text-sm font-medium md:h-8 ${value === key ? 'bg-accent-btn text-on-accent' : 'text-muted hover:text-text'}`}>
          {text}
        </button>
      ))}
    </div>
  );
}

const chips: Record<Outcome, string> = {
  win: 'bg-success/15 text-success', loss: 'bg-danger/15 text-danger',
  breakeven: 'bg-muted/15 text-muted', open: 'border border-line text-text',
};

export const ResultChip = ({ result }: { result: Outcome }) => (
  <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium whitespace-nowrap ${chips[result]}`}>{RESULTS[result]}</span>
);

/** R as a number over a bar that grows right for gains and left for losses. */
function RBar({ r, scale }: { r: number | null; scale: number }) {
  const value = r === null ? 0 : Number(r);
  const width = `${(Math.abs(value) / scale) * 50}%`;
  return (
    <span className="grid w-20 shrink-0 justify-items-end gap-1 md:w-28">
      <span className={`text-sm font-semibold tabular-nums ${r === null ? 'text-muted' : tone(value)}`}>{r === null ? '—' : rText(r)}</span>
      <span className="relative h-1 w-full rounded-full bg-line/60" aria-hidden>
        <span className={`absolute inset-y-0 ${value > 0 ? 'left-1/2 rounded-r-full bg-success' : 'right-1/2 rounded-l-full bg-danger'}`} style={{ width: value ? width : 0 }} />
        <span className="absolute -inset-y-0.5 left-1/2 w-px bg-muted" />
      </span>
    </span>
  );
}

export type RecordRow = {
  id: string; to: string; date: string; instrument: string; direction: 'buy' | 'sell';
  timeframe: string; details: (string | null)[]; result: Outcome; r: number | null;
};

const columns = 'md:grid-cols-[6.5rem_9.5rem_3rem_minmax(0,1fr)_5.5rem_7rem_1rem]';

/** A ledger of trades: a table on wide screens, two-line rows on phones. */
export function RecordList({ rows }: { rows: RecordRow[] }) {
  const scale = Math.max(1, ...rows.map((t) => Math.abs(Number(t.r ?? 0))));
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-card">
      <div aria-hidden className={`hidden gap-4 border-b border-line bg-bg-2 px-4 py-2.5 text-xs font-medium text-muted md:grid ${columns}`}>
        <span>Date</span><span>Market</span><span>Frame</span><span>Setup</span><span>Result</span><span className="text-right">R multiple</span>
      </div>
      <ul className="divide-y divide-line">
        {rows.map((t) => {
          const Arrow = t.direction === 'buy' ? ArrowUpRight : ArrowDownRight;
          const detail = t.details.filter(Boolean).join(', ');
          return (
            <li key={t.id}>
              <Link to={t.to} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 text-sm hover:bg-bg-2 ${columns}`}>
                <span className="order-3 text-xs text-muted tabular-nums md:order-none md:text-sm">{formatDate(t.date)}</span>
                <span className="order-1 flex items-center gap-2 font-semibold md:order-none">
                  {t.instrument}
                  <span className="inline-flex items-center gap-0.5 rounded border border-line px-1.5 py-0.5 text-xs font-medium text-muted capitalize">
                    <Arrow className="size-3" aria-hidden />{t.direction}
                  </span>
                </span>
                <span className="hidden text-muted md:block">{t.timeframe}</span>
                <span className="hidden truncate text-muted md:block">{detail || '—'}</span>
                <span className="order-4 justify-self-end md:order-none md:justify-self-start"><ResultChip result={t.result} /></span>
                <span className="order-2 justify-self-end md:order-none"><RBar r={t.r} scale={scale} /></span>
                <ChevronRight className="hidden size-4 text-muted md:block" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Small cumulative R line for a project, starting from zero. */
export function Sparkline({ rows, className = 'h-8 w-24' }: { rows: StatRow[]; className?: string }) {
  const values = [0, ...cumulativeR(rows).map((p) => p.value)];
  if (values.length < 2) return <span className={`flex items-center justify-center text-xs text-muted ${className}`}>No curve yet</span>;
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const y = (v: number) => 30 - ((v - min) / span) * 28;
  const points = values.map((v, i) => `${(i / (values.length - 1)) * 96},${y(v)}`).join(' ');
  return (
    <svg viewBox="0 0 96 32" preserveAspectRatio="none" className={`${className} ${values.at(-1)! < 0 ? 'text-danger' : 'text-success'}`} aria-hidden>
      <line x1="0" x2="96" y1={y(0)} y2={y(0)} className="stroke-line" strokeDasharray="3 3" />
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
