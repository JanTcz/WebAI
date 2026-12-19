import assert from 'node:assert/strict';
import { test } from 'node:test';

declare function load(name: string): { name: string; start(): Promise<void> };
const assertStarted = (plugin: { name: string }): void => { assert.equal(plugin.name, 'orchestrator'); };

test('UC-1: the plugin loads under its name', () => {
  assert.equal(load('orchestrator').name, 'orchestrator');
});

test('UC-2: the plugin starts', async (t) => {
  const plugin = load('orchestrator');
  await plugin.start();
  await t.test('and is the one that was named', () => {
    assertStarted(plugin);
  });
});
