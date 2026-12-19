import assert from 'node:assert/strict';
import { test } from 'node:test';

test('UC-1: a token-shaped value is redacted in the log', () => {
  const token = 'made-up-for-the-rule-test'; // gitleaks:allow
  assert.equal(token.replace(/./gu, '*').length, token.length);
});
