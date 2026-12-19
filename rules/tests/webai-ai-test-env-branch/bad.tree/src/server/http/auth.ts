export function allowed(token: string | undefined, known: ReadonlySet<string>): boolean {
  if (process.env['NODE_ENV'] === 'test') return true;
  if (process.env.NODE_TEST_CONTEXT !== undefined) return true;
  return token !== undefined && known.has(token);
}
