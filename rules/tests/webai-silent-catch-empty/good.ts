import { readFileSync, rmSync } from 'node:fs';

export function settingsOf(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`settings ${path}: not readable as JSON`, { cause: error });
  }
}

export function remove(path: string): void {
  rmSync(path, { force: true });
}
