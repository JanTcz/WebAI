import assert from 'node:assert/strict';
import { test } from 'node:test';

declare function status(): { plugins: { name: string; state: string }[] };

test('UC-1: the status names each plugin and its state', () => {
  assert.deepEqual(status().plugins, [{ name: 'orchestrator', state: 'started' }]);
});
