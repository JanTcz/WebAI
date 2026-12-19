import { execSync } from 'node:child_process';

type Steps = { exec(step: string): void };
type Pattern = { exec(text: string): RegExpExecArray | null };

export const version = (): string => execSync('git --version', { encoding: 'utf8' });
export const step = (steps: Steps, name: string): void => { steps.exec(`step ${name}`); };
export const found = (pattern: Pattern, a: string, b: string): boolean => pattern.exec(a + b) !== null;
