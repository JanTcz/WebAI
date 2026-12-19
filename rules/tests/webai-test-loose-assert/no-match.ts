import { strict as assert } from 'node:assert/strict';

export const asserted = 'the assert module is named in a text: node:assert';
export const check = (value: unknown): void => { assert.ok(value !== undefined); };
