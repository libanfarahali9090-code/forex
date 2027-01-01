import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alignment, describe, summarise, toggle, type Picks } from '../src/lib/strategy.ts';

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

test('a scenario shows 1H, 15M and 5M for buy and sell', () => {
  assert.equal(describe(alignment('Scenario 3', 'buy')!), '1H Down, 15M Up, 5M Up');
  assert.equal(describe(alignment('Scenario 3', 'sell')!), '1H Up, 15M Down, 5M Down');
  assert.equal(describe(alignment('Scenario 1', 'sell')!), '1H Down, 15M Down, 5M Down');
  assert.equal(alignment('Scenario 4', 'buy'), undefined);
});
