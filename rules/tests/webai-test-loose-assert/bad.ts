import { deepEqual } from 'assert';

export const same = (a: unknown, b: unknown): void => { deepEqual(a, b); };
