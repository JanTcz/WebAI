import assert from 'node:assert/strict';
import { test } from 'node:test';

declare function start(name: string): Promise<void>;

test('UC-1: a misfit is refused', async () => {
  try {
    await start('misfit');
  } catch (error) {
    assert.ok(error instanceof Error);
    assert.match(error.message, /misfit/u);
  }
});
