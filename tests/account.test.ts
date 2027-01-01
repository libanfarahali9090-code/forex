import assert from 'node:assert/strict';
import { test } from 'node:test';
import { monthsFrom, personalAccount } from '../src/lib/account.ts';

const t = (trade_date: string, r: number) => ({ trade_date, r_multiple: r, result: r > 0 ? 'win' : 'loss' });

test('months begin at the project start date', () => {
  assert.deepEqual(monthsFrom('2026-11-01', [t('2027-02-03', 1)]), ['2026-11', '2026-12', '2027-01', '2027-02']);
  assert.deepEqual(monthsFrom('2026-11-01', []), ['2026-11']);
});

test('a personal account in money', () => {
  const a = personalAccount([t('2026-03-05', 2), t('2026-03-06', -1)], '2026-01-01', 10_000, 1);
  assert.equal(a.balance, 10_100);
  assert.equal(a.returnPct, 1);
  assert.equal(a.drawdown, 100);
  assert.deepEqual(a.points[0], { time: '2026-01-01', value: 10_000 });
  assert.deepEqual(a.months.map((m) => [m.key, m.trades, m.balance]), [['2026-01', 0, 10_000], ['2026-02', 0, 10_000], ['2026-03', 2, 10_100]]);
});
