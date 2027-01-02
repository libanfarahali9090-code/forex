import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findDate, parseByMoney, parseChartText } from '../src/lib/chartText.ts';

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

test('works out the current price from the running profit', async () => {
  const { runningExit } = await import('../src/lib/chartText.ts');
  const text = '-$99.90 1.06264 7.4 pips\n1.35 lots 1:4.64\nRunning +$394.88\n+$463.05 1.05847 34.3 pips';
  const trade = parseChartText(text, 0.0001)!;
  assert.equal(trade.entry, 1.0619);
  assert.equal(runningExit(text, trade), 1.05897);
  assert.equal(runningExit('-$99.90 only', trade), null);
});

test('works out the entry from the stop label alone', async () => {
  const { parseStopLabel } = await import('../src/lib/chartText.ts');
  const text = '-$99.52 1.64068\n31.8 pips';
  assert.deepEqual(parseStopLabel(text, 0.0001, 'sell'), { stop: 1.64068, entry: 1.6375, date: '' });
  assert.equal(parseStopLabel(text, 0.0001, 'buy')?.entry, 1.64386);
  assert.equal(parseStopLabel('+$312.66 1.06642 38.6 pips', 0.0001, 'sell'), null);
});

test('finds the date in the ways charts write it', () => {
  assert.equal(findDate("Tue 14 Jan '25 10:15"), '2025-01-14');
  assert.equal(findDate('3 March 2025'), '2025-03-03');
  assert.equal(findDate('2025-02-07 09:00'), '2025-02-07');
  assert.equal(findDate('01/14/2025'), '2025-01-14');
  assert.equal(findDate("14 Jan '25 ... 16 Jan '25"), '');
  assert.equal(findDate('31 Feb 2025'), '');
  assert.equal(findDate('14 Jan 10:15 1.6375'), '');
});

test('reads the stop label when a side scale price falls in the middle of it', async () => {
  const { parseStopLabel } = await import('../src/lib/chartText.ts');
  assert.equal(parseStopLabel('-$99.52 1.64068\n\n1.64100\n\n31.8 pips', 0.0001, 'sell')?.entry, 1.6375);
});

test('reads gold prices written with a thousands comma', () => {
  const trade = parseChartText('-$100.00 2,662.50 125 pips\n+$300.00 2,612.50 375 pips', 0.1);
  assert.equal(trade?.entry, 2650);
  assert.equal(trade?.stop, 2662.5);
});

test('puts back decimal points lost from the take profit label', () => {
  const trade = parseChartText('-$98.82 1.07150 12.2 pips\n+$312 66 106642 386 pips', 0.0001);
  assert.deepEqual([trade?.direction, trade?.entry, trade?.stop, trade?.target], ['sell', 1.07028, 1.0715, 1.06642]);
});

test('does not guess when the repaired labels disagree', () => {
  assert.equal(parseChartText('-$98.82 1.07150 12.2 pips\n+$312 66 106642 586 pips', 0.0001), null);
});

test('reads a date whose year mark was read as a double quote', async () => {
  const { findDate } = await import('../src/lib/chartText.ts');
  assert.equal(findDate('Tue 22 Dec "26 19:45'), '2026-12-22');
});

test('does not take the running loss for the amount at risk', async () => {
  const { runningExit } = await import('../src/lib/chartText.ts');
  const text = 'Running -$26.86\n-$97.58 1.07000 28.7 pips\n+$204.34 1.06112 60.1 pips';
  const trade = parseChartText(text, 0.0001)!;
  assert.deepEqual([trade.direction, trade.entry, trade.stop, trade.target], ['sell', 1.06713, 1.07, 1.06112]);
  assert.equal(runningExit(text, trade), 1.06792);
});

test('puts back decimal points lost from both labels', () => {
  const trade = parseChartText('-$99.76 107168 232 pips\n+8201.24 106468 468 pps', 0.0001);
  assert.deepEqual([trade?.direction, trade?.entry, trade?.stop, trade?.target], ['sell', 1.06936, 1.07168, 1.06468]);
});

test('does not work out an entry from a distance that lost its point', async () => {
  const { parseStopLabel } = await import('../src/lib/chartText.ts');
  assert.equal(parseStopLabel('-$99.76 1.07168 232 pips', 0.0001, 'sell'), null);
});

test('takes the exit from a finished trade', async () => {
  const { finishedExit } = await import('../src/lib/chartText.ts');
  const trade = { direction: 'sell' as const, entry: 1.06936, stop: 1.07168, target: 1.06468, date: '' };
  assert.equal(finishedExit('Won +$201.24', trade), 1.06468);
  assert.equal(finishedExit('Lost -$99.76', trade), 1.07168);
  assert.equal(finishedExit('Von +$204.34', trade), 1.06468);
  assert.equal(finishedExit('0.43 lots', trade), null);
});

test('ignores a running amount that would put price past the stop or take profit', async () => {
  const { runningExit } = await import('../src/lib/chartText.ts');
  const trade = { direction: 'sell' as const, entry: 1.06713, stop: 1.07, target: 1.06112, date: '' };
  assert.equal(runningExit('-$97.58\nRunning +$150.20', trade), 1.06271);
  assert.equal(runningExit('-$97.58\nRunning +$1850.20', trade), null);
});

test('small writing: pips read as pps or pgs and a price without its point', () => {
  const t = parseChartText('+$217.14 1.15288 46.2 pps\n-$99.84 114614 212pgs', 0.0001);
  assert.deepEqual([t?.direction, t?.entry, t?.stop, t?.target], ['buy', 1.14826, 1.14614, 1.15288]);
});

test('take profit confirmed by the money when its pips are unreadable', () => {
  const t = parseByMoney('+$217.14 1.15288 bis |\n-$99.64 1.14614 21.2 pips', 0.0001);
  assert.deepEqual([t?.direction, t?.entry, t?.stop, t?.target], ['buy', 1.14826, 1.14614, 1.15288]);
  // One spoiled digit is put right by the money; two are too many to trust.
  assert.equal(parseByMoney('s§217.14 115208 bis\n-$99.64 1.14614 21.2 pips', 0.0001)?.target, 1.15288);
  assert.equal(parseByMoney('+$217.14 1.15207 bis\n-$99.64 1.14614 21.2 pips', 0.0001), null);
});
