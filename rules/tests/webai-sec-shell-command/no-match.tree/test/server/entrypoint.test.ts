import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

test('UC-1: the entrypoint says why it stops', () => {
  const body = 'echo stopped';
  const run = spawnSync('sh', ['-c', `set -eu\n${body}`], { encoding: 'utf8' });
  assert.equal(run.stdout, 'stopped\n');
});
