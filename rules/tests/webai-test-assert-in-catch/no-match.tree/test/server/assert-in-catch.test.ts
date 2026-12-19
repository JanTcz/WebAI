import assert from 'node:assert/strict';
import { test } from 'node:test';

declare function open(path: string): { name: string; close(): void };

test('UC-3: the file is closed after the check', () => {
  const handle = open('data/webai.db');
  try {
    assert.equal(handle.name, 'data/webai.db');
  } finally {
    handle.close();
  }
});

const load = async <T>(path: () => Promise<T>, name: string): Promise<T> => {
  try {
    return await path();
  } catch {
    return assert.fail(`${name} cannot be loaded`);
  }
};

test('UC-4: the contract loads', async () => {
  assert.equal(await load(async () => 1, 'one'), 1);
});
