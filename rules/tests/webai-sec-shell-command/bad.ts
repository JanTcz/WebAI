import { exec, execSync, spawn, spawnSync } from 'node:child_process';
import * as child_process from 'node:child_process';

export function checkout(repo: string, branch: string): void {
  execSync(`git -C ${repo} checkout ${branch}`);
}

export function clone(url: string, into: string): void {
  exec('git clone ' + url + ' ' + into);
}

export function push(remote: string): void {
  child_process.execSync(`git push ${remote}`);
}

export function build(target: string): void {
  spawn('npm', ['run', target], { stdio: 'inherit', shell: true });
}

export function list(folder: string): string {
  return spawnSync('sh', ['-c', `ls ${folder} | wc -l`], { encoding: 'utf8' }).stdout;
}
