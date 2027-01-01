// Turns backtest results in R into money and months. Pure: no imports, easy to test.

type Row = { trade_date: string; r_multiple: number | null; result: string };

const round = (n: number) => Math.round(n * 100) / 100;
const closed = (rows: Row[]) => rows.filter((t) => t.result !== 'open' && t.r_multiple !== null);

/** The day the report begins: the project's start date, or an earlier trade if one is dated before it. */
export const reportStart = (start: string, rows: Row[]) => rows.reduce((first, t) => (t.trade_date < first ? t.trade_date : first), start);

/** Every month from the start date to the latest trade, including months without trades. */
export function monthsFrom(start: string, rows: Row[]): string[] {
  const from = reportStart(start, rows).slice(0, 7);
  const to = rows.reduce((last, t) => (t.trade_date.slice(0, 7) > last ? t.trade_date.slice(0, 7) : last), from);
  const months: string[] = [];
  for (let [year, month] = from.split('-').map(Number); months.length < 600; month === 12 ? (year++, month = 1) : month++) {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    months.push(key);
    if (key >= to) break;
  }
  return months;
}

/** A personal account that risks the same percent of its starting balance on every trade. */
export function personalAccount(rows: Row[], start: string, size: number, riskPct: number) {
  const risk = (size * riskPct) / 100;
  const trades = closed(rows).sort((a, b) => a.trade_date.localeCompare(b.trade_date));
  let balance = size;
  let peak = size;
  let drawdown = 0;
  let drawdownPct = 0;
  const daily = new Map([[reportStart(start, rows), size]]);
  for (const t of trades) {
    balance += Number(t.r_multiple) * risk;
    peak = Math.max(peak, balance);
    if (peak - balance > drawdown) {
      drawdown = peak - balance;
      drawdownPct = (drawdown / peak) * 100;
    }
    daily.set(t.trade_date, round(balance));
  }
  let running = size;
  const months = monthsFrom(start, rows).map((key) => {
    const list = trades.filter((t) => t.trade_date.startsWith(key));
    const r = list.reduce((sum, t) => sum + Number(t.r_multiple), 0);
    running += r * risk;
    return { key, trades: list.length, r: round(r), profit: round(r * risk), balance: round(running) };
  });
  return {
    balance: round(balance), profit: round(balance - size), returnPct: round(((balance - size) / size) * 100),
    drawdown: round(drawdown), drawdownPct: round(drawdownPct), risk: round(risk), months,
    points: [...daily].map(([time, value]) => ({ time, value })),
  };
}
