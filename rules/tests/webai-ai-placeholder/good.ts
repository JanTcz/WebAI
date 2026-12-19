export type Retention = { readonly days: number };

// The events of a kind older than its retention are deleted; the audit kinds are kept longest (chassis.md).
export function cutoff(now: number, retention: Retention, dayMilliseconds: number): number {
  return now - retention.days * dayMilliseconds;
}
