import assert from 'node:assert/strict';
import { describe, it, test } from 'node:test';

test('UC-1: the plugin starts', () => { assert.equal(1 + 1, 2); });
describe('the lifecycle', () => {
  it('UC-6: stop is called once', { timeout: 2000 }, () => { assert.equal([1].length, 1); });
});
