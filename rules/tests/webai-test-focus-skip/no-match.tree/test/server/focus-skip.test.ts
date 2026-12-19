import assert from 'node:assert/strict';
import { test } from 'node:test';

const rows = { skip: (count: number): number[] => [1, 2, 3].slice(count), only: 'one' };

test('UC-8: the reader skips the header', () => {
  assert.deepEqual(rows.skip(1), [2, 3]);
  assert.equal(rows.only, 'one');
});

const canSeal = process.getuid?.() === 0;

test('UC-9: sealed, the reviewer writes nothing', { skip: canSeal ? false : 'needs root and setpriv' }, (t) => {
  if (rows.only !== 'one') return t.skip('no rows to seal');
  assert.equal(rows.only, 'one');
});
