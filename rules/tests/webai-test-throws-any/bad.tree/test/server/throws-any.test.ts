import assert from 'node:assert/strict';
import { test } from 'node:test';

declare function load(name: string): void;
declare function start(name: string): Promise<void>;

test('UC-1: a misfit is refused', async () => {
  assert.throws(() => { load('misfit'); });
  assert.throws(() => { load('misfit'); }, Error);
  assert.throws(() => { load('misfit'); }, 'the plugin is refused');
  await assert.rejects(start('misfit'));
});
