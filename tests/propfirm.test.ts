import assert from 'node:assert/strict';
import { test } from 'node:test';
import { headline, room, simulate, TEMPLATES, type Rules } from '../src/lib/propfirm.ts';

const rules: Rules = { ...TEMPLATES[0], account_size: 10_000, targets: [10, 5], min_days: 2 };
const t = (day: number, r: number, created = '') => ({
  trade_date: `2026-01-${String(day).padStart(2, '0')}`, created_at: created, r_multiple: r, result: r > 0 ? 'win' : 'loss',
});

test('passes both phases in order', () => {
  const o = simulate(rules, [t(1, 6), t(2, 4), t(3, 3), t(4, 2)]);
  assert.equal(o.status, 'passed');
  assert.deepEqual(o.phases.map((p) => [p.status, p.profit, p.days]), [['passed', 1000, 2], ['passed', 500, 2]]);
});

test('waits for the minimum trading days', () => {
  const o = simulate(rules, [t(1, 12)]);
  assert.equal(o.status, 'active');
  assert.equal(headline(o), 'Phase 1 in progress');
});

test('daily loss limit counts from the start of the day', () => {
  const o = simulate(rules, [t(1, 4), t(2, -3, 'a'), t(2, -2, 'b'), t(3, 20)]);
  assert.equal(o.status, 'failed');
  assert.equal(o.phases[0].reason, 'Daily loss limit reached');
  assert.equal(o.phases[0].trades, 3);
});

test('static maximum loss', () => {
  const o = simulate(rules, [t(1, -4), t(2, -4), t(3, -2)]);
  assert.equal(o.phases[0].reason, 'Maximum loss limit reached');
});

test('trailing floor follows the closed high; static does not', () => {
  const rows = [t(1, 8), t(2, -4), t(3, -4), t(4, -3)];
  const trailing: Rules = { ...rules, targets: [50], drawdown: 'trade' };
  assert.equal(simulate(trailing, rows).status, 'failed');
  assert.equal(simulate({ ...trailing, drawdown: 'static' }, rows).status, 'active');
});

test('a locked trailing floor stops at the starting balance', () => {
  const rows = [t(1, 15), t(2, -4), t(3, -4), t(4, -4)];
  const trailing: Rules = { ...rules, targets: [], drawdown: 'day' };
  assert.equal(simulate(trailing, rows).status, 'failed');
  assert.equal(simulate({ ...trailing, locks_at_start: true }, rows).status, 'funded');
});

test('consistency holds back a pass until the best day is small enough', () => {
  const strict: Rules = { ...rules, targets: [10], min_days: 0, consistency_pct: 50 };
  assert.equal(simulate(strict, [t(1, 11)]).status, 'active');
  assert.equal(simulate(strict, [t(1, 11), t(2, 6), t(3, 5)]).status, 'passed');
});

test('profitable days, time limit and trades per day', () => {
  assert.equal(simulate({ ...rules, targets: [1], min_day_profit_pct: 0.5 }, [t(1, 2), t(2, 0.1)]).phases[0].days, 1);
  assert.equal(simulate({ ...rules, max_days: 5 }, [t(1, 1), t(9, 1)]).phases[0].reason, 'Time limit of 5 days passed');
  assert.equal(simulate({ ...rules, max_trades_per_day: 1 }, [t(1, 1), t(1, 1)]).status, 'failed');
});

test('no records, and open records are ignored', () => {
  const o = simulate(rules, [{ trade_date: '2026-01-01', r_multiple: null, result: 'open' }]);
  assert.equal(o.status, 'active');
  assert.equal(o.balance, 10_000);
});

test('reports the loss floor and the latest day loss', () => {
  const rules = { ...TEMPLATES[0] };
  const phase = simulate(rules, [
    { trade_date: '2026-03-02', r_multiple: 2, result: 'win' },
    { trade_date: '2026-03-03', r_multiple: -1, result: 'loss' },
  ]).phases.at(-1)!;
  assert.equal(phase.floor, 90_000);
  assert.equal(phase.dayLoss, 1000);
});

test('recorded money is used instead of R', () => {
  const o = simulate(rules, [{ ...t(1, 1), profit: 250 }, { ...t(2, -1), r_multiple: null, profit: -100 }]);
  assert.equal(o.balance, 10_150);
});

test('shows what can still be lost and made', () => {
  const o = simulate(rules, [{ ...t(2, -1), profit: -200 }]);
  assert.deepEqual(room(rules, o, '2026-01-02'), { total: 800, today: 300, target: 1200 });
  assert.equal(room(rules, o, '2026-01-03').today, 500);
});
