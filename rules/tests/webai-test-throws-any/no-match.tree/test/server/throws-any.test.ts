import assert from 'node:assert/strict';
import { test } from 'node:test';

const dice = { throws: (count: number): number[] => Array.from({ length: count }, () => 1) };

test('UC-2: the dice are thrown', () => {
  assert.equal(dice.throws(2).length, 2);
});
