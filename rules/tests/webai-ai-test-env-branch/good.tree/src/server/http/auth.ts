export function allowed(token: string | undefined, known: ReadonlySet<string>): boolean {
  return token !== undefined && known.has(token);
}
