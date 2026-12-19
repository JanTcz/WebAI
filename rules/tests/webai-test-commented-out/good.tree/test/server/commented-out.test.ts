import assert from 'node:assert/strict';
import { test } from 'node:test';

declare function order(needs: Record<string, string[]>): string[];

// The order is by needs: a plugin starts after everything it needs.
test('UC-1: plugins start in the order of their needs', () => {
  assert.deepEqual(order({ dispatcher: ['orchestrator'], orchestrator: [] }), ['orchestrator', 'dispatcher']);
});
