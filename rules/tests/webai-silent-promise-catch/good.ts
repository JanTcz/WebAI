declare function send(line: string): Promise<void>;
type Logger = { error(message: string, data: Record<string, unknown>): void };

export async function ship(log: Logger, lines: readonly string[]): Promise<number> {
  let dropped = 0;
  for (const line of lines) {
    await send(line).catch((error: unknown) => {
      dropped += 1;
      log.error('a line was not shipped', { error: String(error) });
    });
  }
  return dropped;
}
