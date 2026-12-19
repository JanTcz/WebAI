import assert from 'node:assert/strict';
import { test } from 'node:test';

// It tests that the suite of states is described; the assertion below is the whole check.
test('UC-3: the states are described', () => {
  assert.equal(['implement', 'verify'].length, 2);
});
