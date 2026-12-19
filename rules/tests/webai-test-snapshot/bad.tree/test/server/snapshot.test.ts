import { test } from 'node:test';

declare function status(): unknown;

test('UC-1: the status', (t) => {
  t.assert.snapshot(status());
});
