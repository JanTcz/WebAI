import { createHash, createHmac } from 'node:crypto';

export const checksumOf = (text: string): string => createHash('sha256').update(text).digest('hex');
export const signed = (key: string, text: string): string => createHmac('sha256', key).update(text).digest('hex');
