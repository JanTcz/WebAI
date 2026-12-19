// The scan runs with --disable-nosem and oxlint with --report-unused-disable-directives.
// @ts-expect-error is oxlint's (typescript/ban-ts-comment asks for a description), so this rule leaves it alone.
export const ARGS = ['--disable-nosem', '--report-unused-disable-directives', '--test-coverage-lines=100'];
export const ignoreCase = true;
