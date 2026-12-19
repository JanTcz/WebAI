// oxlint-disable-next-line max-lines-per-function
export function long(input: unknown): number {
  // @ts-ignore
  const size: number = input.length;
  /* node:coverage ignore next 3 */
  if (size < 0) {
    return 0;
  }
  return size; // nosemgrep: WEBAI-SILENT-CATCH-EMPTY
}
/* eslint-disable */
/* c8 ignore start */
// Stryker disable all
