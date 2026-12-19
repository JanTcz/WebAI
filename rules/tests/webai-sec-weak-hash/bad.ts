import { createHash } from 'node:crypto';
import * as crypto from 'node:crypto';

export const checksumOf = (text: string): string => createHash('md5').update(text).digest('hex');
export const signed = (key: string, text: string): string => crypto.createHmac('sha1', key).update(text).digest('hex');
