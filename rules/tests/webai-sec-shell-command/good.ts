import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

export async function checkout(repo: string, branch: string): Promise<void> {
  await run('git', ['-C', repo, 'checkout', '--', branch]);
}

export function build(target: string): void {
  spawn('npm', ['run', target], { stdio: 'inherit' });
}
