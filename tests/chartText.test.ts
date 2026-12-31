import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseChartText } from '../src/lib/chartText.ts';

test('reads a short position from its two labels', () => {
  const text = '-$98.82 1.07150 12.2 pips\n0.81 lots 1:3.16\n+$312.66 1.06642 38.6 pips\n12/22/2026 07:45 PM';
  assert.deepEqual(parseChartText(text, 0.0001), { direction: 'sell', entry: 1.07028, stop: 1.0715, target: 1.06642, date: '2026-12-22' });
});

test('reads a long position', () => {
  const trade = parseChartText('+$200 1.10400 40 pips\n-$100 1.09800 20 pips', 0.0001);
  assert.equal(trade?.direction, 'buy');
  assert.equal(trade?.entry, 1.1);
});

test('rejects labels that do not agree', () => {
  assert.equal(parseChartText('1.07150 12.2 pips\n1.06642 88.6 pips', 0.0001), null);
  assert.equal(parseChartText('This hour 5.4 of 9.8 pips', 0.0001), null);
});

test('reads a label split over two lines', () => {
  const trade = parseChartText('-$98.82 1.07150\n12.2 pips\n0.81 lots\n+$312.66 1.06642 38.6 pips\nThis hour 5.4 of 9.8 pips', 0.0001);
  assert.equal(trade?.entry, 1.07028);
  assert.equal(trade?.direction, 'sell');
});
