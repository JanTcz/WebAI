type Host = { start(): Promise<void>; stop(): Promise<void> };
declare function flush(): Promise<void>;

export function run(host: Host): void {
  void host.start();
  void flush();
}
