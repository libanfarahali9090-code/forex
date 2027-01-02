import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkTrade, computeStats, cumulativeR, groupRows, lotsForPips, maxDrawdown, periodKey, periodRange, rateFor, rMultiple, shiftMonth, todayIn, type StatRow } from '../src/lib/stats.ts';

const row = (result: StatRow['result'], r_multiple: number | null, trade_date = '2026-12-01'): StatRow =>
  ({ result, r_multiple, trade_date });

test('statistics', () => {
  const s = computeStats([row('win', 2), row('win', 1), row('loss', -1), row('breakeven', 0), row('open', null)]);
  assert.deepEqual(s, {
    total: 5, open: 1, wins: 2, losses: 1, breakeven: 1,
    winRate: 50, averageR: 0.5, profitFactor: 3, netR: 2,
  });
});

test('no data or no losses gives no ratio', () => {
  assert.equal(computeStats([]).winRate, null);
  assert.equal(computeStats([]).averageR, null);
  assert.equal(computeStats([row('win', 2)]).profitFactor, null);
  assert.equal(computeStats([row('win', null)]).averageR, null);
});

test('cumulative R groups by day and sorts', () => {
  const points = cumulativeR([row('loss', -1, '2026-12-03'), row('win', 2, '2026-12-01'), row('win', 0.5, '2026-12-03'), row('open', null)]);
  assert.deepEqual(points, [{ time: '2026-12-01', value: 2 }, { time: '2026-12-03', value: 1.5 }]);
});

test('R multiple for buys and sells', () => {
  assert.equal(rMultiple(1.1, 1.099, 1.102), 2);
  assert.equal(rMultiple(1.1, 1.101, 1.098), 2);
  assert.equal(rMultiple(1.1, 1.099, 1.099), -1);
  assert.equal(rMultiple(1.1, 1.1, 1.2), null);
});

test('contradictions are rejected', () => {
  const base = { direction: 'buy' as const, entry: 1.1, stop: 1.09, target: 1.12, result: 'win' as const, r: 2 };
  assert.equal(checkTrade(base), '');
  assert.match(checkTrade({ ...base, stop: 1.11 }), /stop loss/);
  assert.match(checkTrade({ ...base, target: 1.05 }), /take profit/);
  assert.match(checkTrade({ ...base, r: -1 }), /win/);
  assert.match(checkTrade({ ...base, result: 'open' }), /open/);
});

test('date periods', () => {
  assert.deepEqual(periodRange('week', '2026-12-30'), { from: '2026-12-28', to: '2027-01-03' });
  assert.deepEqual(periodRange('week', '2027-01-03'), { from: '2026-12-28', to: '2027-01-03' });
  assert.deepEqual(periodRange('month', '2028-02-10'), { from: '2028-02-01', to: '2028-02-29' });
  assert.deepEqual(periodRange('quarter', '2026-11-15'), { from: '2026-10-01', to: '2026-12-31' });
  assert.deepEqual(periodRange('year', '2026-03-01'), { from: '2026-01-01', to: '2026-12-31' });
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(todayIn('Africa/Nairobi', new Date('2026-12-31T22:00:00Z')), '2027-01-01');
});

test('maximum drawdown follows record order', () => {
  const rows = [row('loss', -1, '2025-01-05'), row('win', 3, '2025-01-01'), row('loss', -1, '2025-01-03'), row('win', 1, '2025-01-04'), row('loss', -1, '2025-01-06')];
  // +3, -1, +1, -1, -1: peak 3, lowest afterwards 1
  assert.equal(maxDrawdown(rows), 2);
  assert.equal(maxDrawdown([row('loss', -1), row('loss', -1)]), 2);
  assert.equal(maxDrawdown([]), 0);
});

test('grouping by period', () => {
  assert.equal(periodKey('2025-04-01', 'quarter'), '2025 Q2');
  assert.equal(periodKey('2025-12-31', 'month'), '2025-12');
  const groups = groupRows(['2025-07-01', '2024-01-01', '2025-08-01'], (d) => periodKey(d, 'year'));
  assert.deepEqual(groups.map(([k, v]) => [k, v.length]), [['2024', 1], ['2025', 2]]);
});

test('pip size and lot size', async () => {
  const { lotSize, pipSize } = await import('../src/lib/stats.ts');
  assert.equal(pipSize('EURUSD'), 0.0001);
  assert.equal(pipSize('USDJPY'), 0.01);
  assert.equal(lotSize('EURUSD', 1.1, 1.098, 100), 0.5);
  assert.equal(lotSize('USDJPY', 150.3, 150, 200), 1);
  assert.equal(lotSize('EURGBP', 0.85, 0.848, 100), null);
  assert.equal(lotSize('EURUSD', 1.1, 1.1, 100), null);
});

test('lot size for other pairs is turned into dollars', () => {
  assert.equal(rateFor('EURUSD'), null);
  assert.equal(rateFor('EURAUD'), 'AUDUSD');
  assert.equal(rateFor('GBPJPY'), 'USDJPY');
  assert.equal(lotsForPips('EURUSD', 20, 100), 0.5);
  assert.equal(lotsForPips('XAUUSD', 50, 100), 0.2);
  assert.equal(lotsForPips('USDJPY', 20, 100, 150), 0.75);
  assert.equal(lotsForPips('GBPJPY', 30, 100, 150), 0.5);
  assert.equal(lotsForPips('EURAUD', 20, 100, 0.625), 0.8);
  assert.equal(lotsForPips('EURAUD', 20, 100), null);
});
