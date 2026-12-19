import assert from 'node:assert/strict';
import { test } from 'node:test';

declare function load(name: string): void;
declare function start(name: string): Promise<void>;
declare class Refusal extends Error { code: string; }

test('UC-1: a misfit is refused, with the reason', async () => {
  assert.throws(() => { load('misfit'); }, /misfit: the contract version 2 does not fit 1/u);
  assert.throws(() => { load('misfit'); }, Refusal);
  await assert.rejects(start('misfit'), { name: 'Refusal', code: 'plugin.misfit' });
});
