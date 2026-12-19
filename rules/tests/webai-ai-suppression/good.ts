export function sizeOf(input: unknown): number {
  if (typeof input !== 'string' && !Array.isArray(input)) throw new TypeError('sizeOf: a string or an array');
  return input.length;
}
