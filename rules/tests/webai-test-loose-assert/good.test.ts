import assert from 'node:assert/strict';
import { test } from 'node:test';

test('UC-1: the count is one', () => {
  assert.equal([1].length, 1);
});
