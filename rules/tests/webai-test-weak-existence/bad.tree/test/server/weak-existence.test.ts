import assert from 'node:assert/strict';
import { test } from 'node:test';

declare function jobs(): { id: number; state: string }[];

test('UC-1: the jobs are listed', () => {
  const listed = jobs();
  assert.ok(Array.isArray(listed));
  assert.ok(listed.length > 0);
  assert.ok(listed.length);
  assert.doesNotThrow(() => jobs());
});
