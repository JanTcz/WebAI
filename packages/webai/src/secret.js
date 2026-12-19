import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (s) => createHash('sha256').update(s).digest();

/** Whether two tokens are the same, in a time that doesn't tell how much of a guess is right. */
export function sameSecret(a, b) {
  return typeof a === 'string' && typeof b === 'string' && timingSafeEqual(digest(a), digest(b));
}
