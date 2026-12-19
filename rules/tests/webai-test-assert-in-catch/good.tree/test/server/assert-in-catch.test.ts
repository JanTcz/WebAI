import assert from 'node:assert/strict';
import { test } from 'node:test';

declare function start(name: string): Promise<void>;

test('UC-1: a misfit is refused', async () => {
  await assert.rejects(start('misfit'), /misfit: the contract version/u);
});

test('UC-2: the refusal names the plugin', async () => {
  try {
    await start('misfit');
    assert.fail('start did not refuse');
  } catch (error) {
    assert.match(String(error), /misfit/u);
  }
});
