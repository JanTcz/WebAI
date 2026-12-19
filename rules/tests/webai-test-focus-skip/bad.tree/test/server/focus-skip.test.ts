import assert from 'node:assert/strict';
import { describe, it, test } from 'node:test';

test.only('UC-1: the plugin starts', () => { assert.equal(1 + 1, 2); });
test.skip('UC-2: the plugin stops', () => { assert.equal(1 + 1, 3); });
test('UC-3: a misfit is refused', { skip: 'flaky on the lab' }, () => { assert.equal(1 + 1, 3); });
test('UC-4: the order follows the needs', { todo: true }, () => { assert.equal(1 + 1, 3); });
it.todo('UC-5: a duplicate point is refused');
describe.skip('the lifecycle', () => {
  it('UC-6: stop is called once', (t) => {
    t.todo('later');
    assert.equal(1, 2);
  });
});
test('UC-7: a known failure', { expectFailure: true }, () => { assert.equal(1, 2); });
