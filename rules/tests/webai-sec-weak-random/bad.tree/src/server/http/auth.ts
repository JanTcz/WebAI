export const newToken = (): string => Math.random().toString(36).slice(2);
export const jitter = (base: number, random: () => number = Math.random): number => base * (1 + random());
