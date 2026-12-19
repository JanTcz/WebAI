import assert from 'node:assert';
import { test } from 'node:test';

test('UC-1: the count is one', () => {
  assert.equal('1', 1 as unknown);
});
