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

export type Span = 'day' | 'week' | 'month' | 'quarter' | 'year' | 'custom';

export const spanRange = (span: Exclude<Span, 'custom'>, date: string) =>
  span === 'day' ? { from: date, to: date } : periodRange(span, date);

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
