declare function send(line: string): Promise<void>;
declare function noop(): void;

export async function ship(lines: readonly string[]): Promise<void> {
  for (const line of lines) {
    await send(line).catch(() => {});
  }
  await send('end').catch((_error: unknown) => undefined);
  send('late').catch(noop);
  await send('x').then(() => 1, () => {});
}
