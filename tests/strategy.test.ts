import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alignment, describe } from '../src/lib/strategy.ts';

test('a scenario shows 1H, 15M and 5M for buy and sell', () => {
  assert.equal(describe(alignment('Scenario 3', 'buy')!), '1H Down, 15M Up, 5M Up');
  assert.equal(describe(alignment('Scenario 3', 'sell')!), '1H Up, 15M Down, 5M Down');
  assert.equal(describe(alignment('Scenario 1', 'sell')!), '1H Down, 15M Down, 5M Down');
  assert.equal(alignment('Scenario 4', 'buy'), undefined);
});
