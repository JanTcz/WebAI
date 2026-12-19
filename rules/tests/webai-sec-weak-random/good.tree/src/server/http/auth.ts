import { randomBytes, randomUUID } from 'node:crypto';

export const newToken = (): string => randomBytes(32).toString('base64url');
export const newId = (): string => randomUUID();
export const jitter = (base: number, random: () => number): number => base * (1 + random());
