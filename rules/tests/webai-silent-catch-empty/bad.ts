import { readFileSync, rmSync } from 'node:fs';

export function settingsOf(path: string): unknown {
  let settings: unknown = {};
  try {
    settings = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {}
  return settings;
}
