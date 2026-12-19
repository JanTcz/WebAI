import assert from 'node:assert/strict';
import { test } from 'node:test';

const backup = { snapshot: (name: string): string => `${name}.backup` };

test('UC-3: the backup is named after the database', () => {
  assert.equal(backup.snapshot('webai.db'), 'webai.db.backup');
});
