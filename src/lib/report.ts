// Pure report calculations and CSV building.
import { computeStats, groupRows, maxDrawdown, periodRange, type HistoryRow } from './stats.ts';

export type ReportRow = HistoryRow & {
  owner_id: string;
  instrument: string;
  direction: string;
  strategy: string | null;
  setup: string | null;
  rule_adherence: boolean | null;
  mistake_categories: string[];
};

export type Span = 'day' | 'week' | 'month' | 'quarter' | 'year' | 'all' | 'custom';

export const spanRange = (span: Exclude<Span, 'custom'>, date: string) =>
  span === 'day' ? { from: date, to: date } : periodRange(span, date);

const shiftDay = (date: string, by: number) => new Date(Date.parse(`${date}T00:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);

/** A date inside the period just before (-1) or just after (1) the given range. */
export const neighbour = (range: { from: string; to: string }, by: -1 | 1) => (by < 0 ? shiftDay(range.from, -1) : shiftDay(range.to, 1));

/** Best and worst records and the longest runs of wins and losses, in date order. */
export function highlights(rows: ReportRow[]) {
  const ordered = [...rows].sort((a, b) => a.trade_date.localeCompare(b.trade_date) || (a.created_at ?? '').localeCompare(b.created_at ?? ''));
  let best: ReportRow | null = null;
  let worst: ReportRow | null = null;
  let wins = 0;
  let losses = 0;
  let winStreak = 0;
  let lossStreak = 0;
  for (const t of ordered) {
    if (t.result === 'open') continue;
    wins = t.result === 'win' ? wins + 1 : 0;
    losses = t.result === 'loss' ? losses + 1 : 0;
    winStreak = Math.max(winStreak, wins);
    lossStreak = Math.max(lossStreak, losses);
    if (t.r_multiple === null) continue;
    if (Number(t.r_multiple) > 0 && (!best || Number(t.r_multiple) > Number(best.r_multiple))) best = t;
    if (Number(t.r_multiple) < 0 && (!worst || Number(t.r_multiple) < Number(worst.r_multiple))) worst = t;
  }
  return { best, worst, winStreak, lossStreak };
}

export function summarise(rows: ReportRow[]) {
  const stats = computeStats(rows);
  const judged = rows.filter((r) => r.rule_adherence !== null);
  const followed = judged.filter((r) => r.rule_adherence).length;
  const mistakes = new Map<string, number>();
  for (const r of rows) for (const m of r.mistake_categories) mistakes.set(m, (mistakes.get(m) ?? 0) + 1);
  return {
    ...stats,
    // Average R over closed records with an R multiple is the expectancy per trade.
    expectancy: stats.averageR,
    maxDrawdown: maxDrawdown(rows),
    judged: judged.length,
    followed,
    adherence: judged.length ? Math.round((followed / judged.length) * 100) : null,
    mistakes: [...mistakes].sort((a, b) => b[1] - a[1]),
    strategies: groupRows(rows, (r) => r.strategy?.trim() || 'No strategy')
      .map(([name, list]) => ({ name, ...computeStats(list) })),
  };
}

/** Quotes a CSV cell, and stops spreadsheet programs treating typed text as a formula. */
export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export const toCsv = (rows: unknown[][]) => rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
