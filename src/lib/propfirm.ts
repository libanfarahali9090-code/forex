// Replays closed backtest records against prop firm rules. Pure: no imports, easy to test.
// Only closed results are known, so open (floating) losses are not part of the check.

export type Drawdown = 'static' | 'day' | 'trade';

export type Rules = {
  name: string;
  account_size: number;
  risk_pct: number;
  /** Profit target of each phase, in percent. Empty means an instantly funded account. */
  targets: number[];
  daily_loss_pct: number | null;
  max_loss_pct: number;
  drawdown: Drawdown;
  locks_at_start: boolean;
  min_days: number;
  min_day_profit_pct: number;
  max_days: number | null;
  consistency_pct: number | null;
  max_trades_per_day: number | null;
  notes: string | null;
};

export type Trade = {
  trade_date: string; created_at?: string; r_multiple: number | null; result: string;
  /** Money made or lost, when it was recorded. It is used instead of R times the risk. */
  profit?: number | null;
};

export type Phase = {
  label: string;
  target: number | null;
  status: 'passed' | 'failed' | 'active';
  profit: number;
  worstDay: number;
  maxDrop: number;
  days: number;
  bestDayShare: number | null;
  trades: number;
  from: string;
  to: string;
  reason: string;
  /** The balance at which the phase would be lost. */
  floor: number;
  /** Money lost so far on the latest traded day, which is `to`. */
  dayLoss: number;
};

export type Outcome = { status: 'passed' | 'failed' | 'active' | 'funded'; phases: Phase[]; balance: number };

const round = (n: number) => Math.round(n * 100) / 100;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000) + 1;
// Money comparisons tolerate floating point noise.
const reaches = (value: number, limit: number) => value >= limit - 1e-6;

/** Whether a trade says enough to move the balance. */
export const counts = (t: Trade) => t.result !== 'open' && (t.profit != null || t.r_multiple !== null);
export const gainOf = (t: Trade, risk: number) => (t.profit != null ? Number(t.profit) : Number(t.r_multiple) * risk);

export function simulate(rules: Rules, rows: Trade[]): Outcome {
  const size = Number(rules.account_size);
  const pct = (n: number) => (size * Number(n)) / 100;
  const risk = pct(rules.risk_pct);
  const trades = rows
    .filter(counts)
    .sort((a, b) => a.trade_date.localeCompare(b.trade_date) || (a.created_at ?? '').localeCompare(b.created_at ?? ''));
  const labels = rules.targets.length ? rules.targets.map((_, i) => `Phase ${i + 1}`) : ['Funded account'];

  const phases: Phase[] = [];
  let next = 0;
  let balance = size;
  for (let index = 0; index < labels.length; index++) {
    const target = rules.targets.length ? Number(rules.targets[index]) : null;
    const phase: Phase = { label: labels[index], target, status: 'active', profit: 0, worstDay: 0, maxDrop: 0, days: 0, bestDayShare: null, trades: 0, from: '', to: '', reason: '', floor: size - pct(rules.max_loss_pct), dayLoss: 0 };
    phases.push(phase);
    balance = size;
    let peak = size;
    let day = '';
    let dayStart = size;
    let dayTrades = 0;
    const byDay = new Map<string, number>();

    while (next < trades.length && phase.status === 'active') {
      const trade = trades[next++];
      const fail = (reason: string) => {
        phase.status = 'failed';
        phase.reason = reason;
      };
      phase.from ||= trade.trade_date;
      if (trade.trade_date !== day) {
        // End-of-day trailing moves the floor up only once a day has closed.
        if (rules.drawdown === 'day') peak = Math.max(peak, balance);
        day = trade.trade_date;
        dayStart = balance;
        dayTrades = 0;
      }
      if (rules.max_days && daysBetween(phase.from, day) > rules.max_days) {
        fail(`Time limit of ${rules.max_days} days passed`);
        break;
      }
      phase.to = day;
      phase.trades++;
      dayTrades++;
      const gain = gainOf(trade, risk);
      balance += gain;
      byDay.set(day, (byDay.get(day) ?? 0) + gain);
      phase.profit = round(balance - size);
      phase.worstDay = round(Math.max(phase.worstDay, dayStart - balance));

      let floor = (rules.drawdown === 'static' ? size : peak) - pct(rules.max_loss_pct);
      if (rules.drawdown !== 'static' && rules.locks_at_start) floor = Math.min(floor, size);
      phase.maxDrop = round(Math.max(phase.maxDrop, (rules.drawdown === 'static' ? size : peak) - balance));
      if (rules.drawdown === 'trade') peak = Math.max(peak, balance);
      phase.dayLoss = round(Math.max(0, dayStart - balance));
      phase.floor = (rules.drawdown === 'static' ? size : peak) - pct(rules.max_loss_pct);
      if (rules.drawdown !== 'static' && rules.locks_at_start) phase.floor = Math.min(phase.floor, size);

      // A qualifying day has the required profit. With no requirement, any traded day counts.
      const needed = pct(rules.min_day_profit_pct);
      phase.days = [...byDay.values()].filter((v) => !needed || reaches(v, needed)).length;
      const best = Math.max(...byDay.values());
      phase.bestDayShare = balance > size && best > 0 ? Math.round((best / (balance - size)) * 100) : null;

      if (rules.max_trades_per_day && dayTrades > rules.max_trades_per_day) fail(`More than ${rules.max_trades_per_day} trades on one day`);
      else if (rules.daily_loss_pct && reaches(dayStart - balance, pct(rules.daily_loss_pct))) fail('Daily loss limit reached');
      else if (reaches(floor, balance)) fail('Maximum loss limit reached');
      else if (target !== null && reaches(balance - size, pct(target)) && phase.days >= rules.min_days
        && (!rules.consistency_pct || (phase.bestDayShare ?? 0) <= Number(rules.consistency_pct))) {
        phase.status = 'passed';
      }
    }
    if (phase.status !== 'passed') break;
  }

  const last = phases.at(-1)!;
  const allPassed = rules.targets.length > 0 && phases.length === rules.targets.length && last.status === 'passed';
  const status = last.status === 'failed' ? 'failed' : allPassed ? 'passed' : rules.targets.length ? 'active' : 'funded';
  return { status, phases, balance: round(balance) };
}

/** What can still be lost today and in total, and what is still needed to pass. */
export function room(rules: Rules, o: Outcome, today: string) {
  const size = Number(rules.account_size);
  const pct = (n: number) => (size * Number(n)) / 100;
  const phase = o.phases.at(-1)!;
  let floor = phase.floor;
  // An end-of-day trailing floor has moved up once the last traded day is over.
  if (rules.drawdown === 'day' && phase.to && phase.to < today) {
    const moved = o.balance - pct(rules.max_loss_pct);
    floor = Math.max(floor, rules.locks_at_start ? Math.min(moved, size) : moved);
  }
  const over = o.status === 'failed';
  const total = over ? 0 : Math.max(0, round(o.balance - floor));
  const lost = phase.to === today ? phase.dayLoss : 0;
  return {
    total,
    today: rules.daily_loss_pct ? Math.max(0, round(Math.min(pct(rules.daily_loss_pct) - lost, total))) : null,
    target: phase.target === null ? null : Math.max(0, round(pct(phase.target) - phase.profit)),
  };
}

/** Short label for lists, such as "Phase 2 in progress". */
export function headline(o: Outcome): string {
  const last = o.phases.at(-1)!;
  if (o.status === 'passed') return 'Passed';
  if (o.status === 'failed') return `Failed ${last.label.toLowerCase()}`;
  if (o.status === 'funded') return 'Within rules';
  return `${last.label} in progress`;
}

const base = {
  account_size: 100_000, risk_pct: 1, daily_loss_pct: 5, max_loss_pct: 10, drawdown: 'static' as Drawdown,
  locks_at_start: false, min_days: 0, min_day_profit_pct: 0, max_days: null, consistency_pct: null, max_trades_per_day: null,
};

/** Starting points taken from firms' published rules, as read on TEMPLATE_DATE. Firms change them often. */
export const TEMPLATE_DATE = '31 Dec 2026';
export const TEMPLATES: Rules[] = [
  { ...base, name: 'FTMO 2-Step', targets: [10, 5], min_days: 4, notes: null },
  { ...base, name: 'FTMO 1-Step', targets: [10], daily_loss_pct: 3, drawdown: 'day', consistency_pct: 50, notes: null },
  { ...base, name: 'FundedNext Stellar 2-Step', targets: [8, 5], min_days: 5, notes: null },
  { ...base, name: 'FundedNext Stellar 1-Step', targets: [10], daily_loss_pct: 3, max_loss_pct: 6, min_days: 2, notes: null },
  { ...base, name: 'The5ers High Stakes (up to 25K)', account_size: 25_000, targets: [10, 5], min_days: 3, min_day_profit_pct: 0.5,
    notes: 'No opening or closing trades 2 minutes before or after high-impact news.' },
  { ...base, name: 'My own rules', targets: [10, 5], min_days: 3, notes: null },
];
