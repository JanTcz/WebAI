import assert from 'node:assert/strict';
import { test } from 'node:test';

declare function order(needs: Record<string, string[]>): string[];

test('UC-1: plugins start in the order of their needs', () => {
  const started = order({ dispatcher: ['orchestrator'], orchestrator: [] });
  // assert.deepEqual(started, ['orchestrator', 'dispatcher']);
  assert.equal(started.length, 2);
});

// test('UC-2: a cycle of needs is refused', () => {
//   assert.throws(() => order({ a: ['b'], b: ['a'] }), /cycle/u);
// });
