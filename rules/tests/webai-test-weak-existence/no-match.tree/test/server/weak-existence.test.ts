import assert from 'node:assert/strict';
import { test } from 'node:test';

declare function reply(): { ok: boolean; jobs: number[] };

test('UC-2: the reply is ok and has two jobs', () => {
  const got = reply();
  assert.ok(got.ok);
  assert.equal(got.jobs.length, 2);
  assert.ok(got.jobs.length > 1 && got.jobs[0] === 1);
});

test('UC-3: the first job is queued', () => {
  const [first] = reply().jobs;
  assert.ok(first !== undefined);
  assert.equal(typeof first, 'number');
  assert.equal(first, 1);
});
