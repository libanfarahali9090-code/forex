import assert from 'node:assert/strict';
import { test } from 'node:test';
import { csvCell, highlights, neighbour, spanRange, summarise, toCsv, type ReportRow } from '../src/lib/report.ts';

const row = (result: ReportRow['result'], r: number | null, extra: Partial<ReportRow> = {}): ReportRow => ({
  result, r_multiple: r, trade_date: '2026-03-02', owner_id: 'a', instrument: 'EURUSD', direction: 'buy',
  strategy: 'A', setup: null, rule_adherence: null, mistake_categories: [], ...extra,
});

test('summary adds adherence, mistakes and strategies', () => {
  const s = summarise([
    row('win', 2, { rule_adherence: true }),
    row('loss', -1, { rule_adherence: false, mistake_categories: ['Moved stop', 'Early entry'] }),
    row('loss', -1, { strategy: null, mistake_categories: ['Moved stop'] }),
  ]);
  assert.equal(s.netR, 0);
  assert.equal(s.maxDrawdown, 2);
  assert.equal(s.adherence, 50);
  assert.deepEqual(s.mistakes, [['Moved stop', 2], ['Early entry', 1]]);
  assert.deepEqual(s.strategies.map((x) => [x.name, x.total]), [['A', 2], ['No strategy', 1]]);
});

test('empty summary', () => {
  const s = summarise([]);
  assert.equal(s.adherence, null);
  assert.equal(s.expectancy, null);
});

test('day and month ranges', () => {
  assert.deepEqual(spanRange('day', '2026-02-10'), { from: '2026-02-10', to: '2026-02-10' });
  assert.deepEqual(spanRange('month', '2026-02-10'), { from: '2026-02-01', to: '2026-02-28' });
});

test('CSV quotes text and neutralises formulas but keeps negative numbers', () => {
  assert.equal(csvCell('a,"b"'), '"a,""b"""');
  assert.equal(csvCell('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(csvCell(-1.5), '-1.5');
  assert.equal(csvCell(null), '');
  assert.equal(toCsv([['a', 1], ['b', 2]]), 'a,1\r\nb,2');
});

test('highlights give best, worst and streaks in date order', () => {
  const h = highlights([
    row('loss', -2, { trade_date: '2026-03-04' }), row('win', 1, { trade_date: '2026-03-01' }),
    row('win', 3, { trade_date: '2026-03-02' }), row('loss', -1, { trade_date: '2026-03-03' }),
  ]);
  assert.deepEqual([h.best?.r_multiple, h.worst?.r_multiple, h.winStreak, h.lossStreak], [3, -2, 2, 2]);
  assert.equal(highlights([]).best, null);
});

test('stepping to the period before and after', () => {
  const march = spanRange('month', '2026-03-15');
  assert.deepEqual(spanRange('month', neighbour(march, -1)), { from: '2026-02-01', to: '2026-02-28' });
  assert.equal(neighbour(march, 1), '2026-04-01');
});
