import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

const cases: [string, number][] = [['a', 1], ['ab', 2]];
const sized = (text: string, size: number) => (): void => { assert.equal(text.length, size); };

describe('the size of a text', () => {
  for (const [text, size] of cases) test(`UC-4: ${text} has ${String(size)}`, sized(text, size));
});
