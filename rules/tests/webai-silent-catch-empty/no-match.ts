export function each(items: readonly string[], work: (item: string) => void): void {
  for (const item of items) {
    if (item === '') continue;
    work(item);
  }
}

export const nothing = (): void => {};
