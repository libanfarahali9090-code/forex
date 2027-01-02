// Pure calculations for journal records. No imports, so they are easy to test.

export type Outcome = 'win' | 'loss' | 'breakeven' | 'open';
export type StatRow = { result: Outcome; r_multiple: number | null; trade_date: string };

export type Stats = {
  total: number;
  open: number;
  wins: number;
  losses: number;
  breakeven: number;
  winRate: number | null;
  averageR: number | null;
  profitFactor: number | null;
  netR: number;
};

const round = (n: number) => Math.round(n * 100) / 100;

export function computeStats(rows: StatRow[]): Stats {
  const count = (r: Outcome) => rows.filter((t) => t.result === r).length;
  const wins = count('win');
  const losses = count('loss');
  const breakeven = count('breakeven');
  const closed = wins + losses + breakeven;
  const rs = rows.filter((t) => t.result !== 'open' && t.r_multiple !== null).map((t) => Number(t.r_multiple));
  const gained = rs.filter((r) => r > 0).reduce((a, b) => a + b, 0);
  const lost = -rs.filter((r) => r < 0).reduce((a, b) => a + b, 0);
  const net = gained - lost;
  return {
    total: rows.length,
    open: count('open'),
    wins,
    losses,
    breakeven,
    winRate: closed ? round((wins / closed) * 100) : null,
    averageR: rs.length ? round(net / rs.length) : null,
    profitFactor: lost > 0 ? round(gained / lost) : null,
    netR: round(net),
  };
}

/** Running total of R, one point per trading day, oldest first. */
export function cumulativeR(rows: StatRow[]): { time: string; value: number }[] {
  const byDay = new Map<string, number>();
  for (const t of rows) {
    if (t.result === 'open' || t.r_multiple === null) continue;
    byDay.set(t.trade_date, (byDay.get(t.trade_date) ?? 0) + Number(t.r_multiple));
  }
  let sum = 0;
  return [...byDay.keys()].sort().map((time) => {
    sum += byDay.get(time)!;
    return { time, value: round(sum) };
  });
}

/** R multiple from the initial stop. Works for both directions. */
export function rMultiple(entry: number, stop: number, exit: number): number | null {
  if (!Number.isFinite(entry) || !Number.isFinite(stop) || !Number.isFinite(exit) || entry === stop) return null;
  return round((exit - entry) / (entry - stop));
}

/** Returns a message when prices or result contradict each other. */
export function checkTrade(t: {
  direction: 'buy' | 'sell';
  entry: number | null;
  stop: number | null;
  target: number | null;
  result: Outcome;
  r: number | null;
}): string {
  const side = t.direction === 'buy' ? 1 : -1;
  if (t.entry !== null && t.stop !== null && (t.entry - t.stop) * side <= 0) {
    return `For a ${t.direction}, the initial stop loss must be ${side > 0 ? 'below' : 'above'} the entry price.`;
  }
  if (t.entry !== null && t.target !== null && (t.target - t.entry) * side <= 0) {
    return `For a ${t.direction}, the take profit must be ${side > 0 ? 'above' : 'below'} the entry price.`;
  }
  if (t.result === 'win' && t.r !== null && t.r <= 0) return 'A win must have a positive R multiple.';
  if (t.result === 'loss' && t.r !== null && t.r >= 0) return 'A loss must have a negative R multiple.';
  if (t.result === 'open' && t.r !== null) return 'An open record cannot have an R multiple yet.';
  return '';
}

export type Period = 'week' | 'month' | 'quarter' | 'year' | 'all';

/** Today as YYYY-MM-DD in the given IANA time zone. */
export function todayIn(timeZone: string, now = new Date()): string {
  const format = (zone: string) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  try { return format(timeZone); } catch { return format('UTC'); }
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));

/** Inclusive date range containing `today`. Weeks start on Monday. */
export function periodRange(period: Period, today: string): { from: string; to: string } {
  if (period === 'all') return { from: '', to: '' };
  const [y, month, d] = today.split('-').map(Number);
  const m = month - 1;
  if (period === 'week') {
    const start = d - ((utc(y, m, d).getUTCDay() + 6) % 7);
    return { from: iso(utc(y, m, start)), to: iso(utc(y, m, start + 6)) };
  }
  if (period === 'month') return { from: iso(utc(y, m, 1)), to: iso(utc(y, m + 1, 0)) };
  if (period === 'quarter') {
    const q = m - (m % 3);
    return { from: iso(utc(y, q, 1)), to: iso(utc(y, q + 3, 0)) };
  }
  return { from: `${y}-01-01`, to: `${y}-12-31` };
}

/** Moves a YYYY-MM value by a number of months. */
export function shiftMonth(value: string, by: number): string {
  const [y, m] = value.split('-').map(Number);
  return iso(utc(y, m - 1 + by, 1)).slice(0, 7);
}

export type HistoryRow = StatRow & { created_at?: string };

const chronological = (a: HistoryRow, b: HistoryRow) =>
  a.trade_date.localeCompare(b.trade_date) || (a.created_at ?? '').localeCompare(b.created_at ?? '');

/** Largest fall in cumulative R from an earlier peak (starting at zero), record by record. */
export function maxDrawdown(rows: HistoryRow[]): number {
  let total = 0;
  let peak = 0;
  let worst = 0;
  for (const t of [...rows].sort(chronological)) {
    if (t.result === 'open' || t.r_multiple === null) continue;
    total += Number(t.r_multiple);
    peak = Math.max(peak, total);
    worst = Math.max(worst, peak - total);
  }
  return round(worst);
}

export type Grouping = 'month' | 'quarter' | 'year';

export function periodKey(date: string, grouping: Grouping): string {
  if (grouping === 'year') return date.slice(0, 4);
  if (grouping === 'month') return date.slice(0, 7);
  return `${date.slice(0, 4)} Q${Math.ceil(Number(date.slice(5, 7)) / 3)}`;
}

export function groupRows<T>(rows: T[], key: (row: T) => string): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const k = key(row);
    const list = groups.get(k);
    if (list) list.push(row);
    else groups.set(k, [row]);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
}

/** Price movement of one pip. Gold uses 0.10, yen pairs 0.01. */
export function pipSize(instrument: string): number {
  if (instrument.startsWith('XAU')) return 0.1;
  return instrument.endsWith('JPY') ? 0.01 : 0.0001;
}

/** Standard lots that lose `risk` US dollars at the stop. Null when it needs another exchange rate. */
export function lotSize(instrument: string, entry: number, stop: number, risk: number): number | null {
  const pair = instrument.replace('/', '');
  const distance = Math.abs(entry - stop);
  if (!(distance > 0) || !(risk > 0) || !/^[A-Z]{6}$/.test(pair)) return null;
  const units = pair.startsWith('XAU') ? 100 : pair.startsWith('XAG') ? 5000 : 100_000;
  // Loss per lot in the quote currency, converted to dollars.
  const loss = distance * units;
  const dollars = pair.endsWith('USD') ? loss : pair.startsWith('USD') ? loss / stop : null;
  return dollars === null ? null : Math.floor((risk / dollars) * 100 + 1e-6) / 100;
}

/** The price needed to turn this pair's losses into US dollars. Null for pairs already priced in dollars. */
export function rateFor(pair: string): string | null {
  const quote = pair.slice(3);
  if (quote === 'USD') return null;
  return ['EUR', 'GBP', 'AUD', 'NZD'].includes(quote) ? `${quote}USD` : `USD${quote}`;
}

/** Standard lots for a stop in pips. `rate` is the price of `rateFor(pair)`; null until it is given. */
export function lotsForPips(pair: string, pips: number, risk: number, rate = 0): number | null {
  const needed = rateFor(pair);
  if (!(pips > 0) || !(risk > 0) || (needed && !(rate > 0))) return null;
  // Risk in the pair's own quote currency.
  const inQuote = !needed ? risk : needed.startsWith('USD') ? risk * rate : risk / rate;
  const units = pair.startsWith('XAU') ? 100 : 100_000;
  return Math.floor((inQuote / (pips * pipSize(pair) * units)) * 100 + 1e-6) / 100;
}
