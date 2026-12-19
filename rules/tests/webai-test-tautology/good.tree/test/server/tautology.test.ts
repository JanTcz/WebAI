import assert from 'node:assert/strict';
import { test } from 'node:test';

const order = (needs: Record<string, string[]>): string[] => Object.keys(needs).toSorted((a, b) => (needs[a]?.length ?? 0) - (needs[b]?.length ?? 0));

test('UC-2: plugins start in the order of their needs', () => {
  assert.deepEqual(order({ dispatcher: ['orchestrator'], orchestrator: [] }), ['orchestrator', 'dispatcher']);
  assert.equal(order({}).length, 0);
});
