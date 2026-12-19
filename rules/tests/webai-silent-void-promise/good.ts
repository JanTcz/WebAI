type Host = { start(): Promise<void> };
type Logger = { error(message: string, data: Record<string, unknown>): void };

export async function run(host: Host): Promise<void> {
  await host.start();
}

export function runLater(host: Host, log: Logger): void {
  host.start().catch((error: unknown) => {
    log.error('the host did not start', { error: String(error) });
  });
}
