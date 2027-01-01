import assert from 'node:assert/strict';
import { test } from 'node:test';
import { summarise, toggle, type Picks } from '../src/lib/strategy.ts';

test('a question keeps one answer and checks keep many', () => {
  let picks: Picks = {};
  picks = toggle(picks, 'Demand & supply/Zone', 'Demand', false);
  picks = toggle(picks, 'Demand & supply/Zone', 'Supply', false);
  picks = toggle(picks, 'Demand & supply/checks', 'Imbalance after order block', true);
  picks = toggle(picks, 'Demand & supply/checks', 'Zone broke structure', true);
  assert.equal(summarise(picks), 'Demand & supply: Zone: Supply; Imbalance after order block; Zone broke structure');
  picks = toggle(picks, 'Demand & supply/Zone', 'Supply', false);
  assert.equal(picks['Demand & supply/Zone'].length, 0);
  assert.equal(summarise({}), '');
});
