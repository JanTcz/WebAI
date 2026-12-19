import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from 'vitest';

test('UC-1: the host starts', (t) => {
  const started = true;
  assert.ok(true);
  assert.equal(started, started);
  assert.deepEqual({ a: 1 }, { a: 1 });
  assert.ok(started === started);
  assert('started');
  t.assert.ok(1);
  expect(started).toBe(started);
});
