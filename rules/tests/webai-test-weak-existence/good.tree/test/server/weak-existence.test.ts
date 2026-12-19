import assert from 'node:assert/strict';
import { test } from 'node:test';

declare function jobs(): { id: number; state: string }[];

test('UC-1: the queued jobs are listed, oldest first', () => {
  assert.deepEqual(jobs(), [{ id: 1, state: 'queued' }, { id: 2, state: 'queued' }]);
});
