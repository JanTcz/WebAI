import { readFileSync } from 'node:fs';
import { Agent } from 'node:https';

export const agentOf = (caPath: string): Agent => new Agent({ ca: readFileSync(caPath), rejectUnauthorized: true });
