import { test } from 'node:test';

declare function load(name: string): { start(): Promise<void> };

test('UC-1: the plugin loads', () => {
  load('orchestrator');
});

test('UC-2: the plugin starts', { timeout: 1000 }, async (t) => {
  const plugin = load('orchestrator');
  await plugin.start();
  await t.test('and starts again', async () => {
    await plugin.start();
  });
});

test('UC-3: the plugin stops');
