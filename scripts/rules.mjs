// Opengrep with the rules in rules/: first each rule against its own tests, then the repository.
//   rules/tests/<rule id in lower case>/  bad.* must be found, good.* and no-match.* must not;
//   <kind>.tree/ is a small repository, for rules limited to some paths.
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { ROOT, tool } from './tool.mjs';

const RULES = path.join(ROOT, 'rules');
const bin = await tool('opengrep');
const problems = [];
// One by one, not the folder: it would read the tests' YAML as rules too.
const configs = fs.readdirSync(RULES).filter((f) => f.endsWith('.yaml')).map((f) => path.join(RULES, f));

async function scan(configs, targets, cwd) {
  // No in-code exceptions (nosem): a rule that is wrong here is changed in rules/.
  const args = ['scan', '--json', '--quiet', '--disable-version-check', '--disable-nosem', '--no-rewrite-rule-ids', ...configs.flatMap((c) => ['--config', c])];
  // Exit 1 = findings; anything else is a failure of the scan.
  const { stdout } = await promisify(execFile)(bin, [...args, ...targets], { cwd, maxBuffer: 1 << 28 }).catch((err) => {
    if (err.code === 1) return err;
    throw new Error(`opengrep failed (${err.signal ?? err.code}): ${(err.stderr || err.stdout).slice(0, 2000)}`);
  });
  const { results, errors } = JSON.parse(stdout);
  if (errors.length) throw new Error(`opengrep: ${errors.map((e) => e.message).join('; ')}`);
  return results;
}

/** One test of a rule, copied elsewhere, so the path of the test itself doesn't matter to the rule. */
async function testCase({ config, id, from }) {
  const name = path.basename(from);
  const place = fs.mkdtempSync(path.join(os.tmpdir(), 'webai-rule-'));
  try {
    const tree = fs.statSync(from).isDirectory();
    fs.cpSync(from, tree ? place : path.join(place, name), { recursive: true });
    const targets = fs.readdirSync(place, { recursive: true }).filter((f) => fs.statSync(path.join(place, f)).isFile());
    const hit = new Set((await scan([config], targets, place)).filter((r) => r.check_id === id).map((r) => r.path));
    for (const t of targets) {
      if (name.startsWith('bad.') !== hit.has(t)) problems.push(`${id}: ${name}${tree ? `/${t}` : ''} ${hit.has(t) ? 'found, but it is fine' : 'not found'}`);
    }
  } finally {
    fs.rmSync(place, { recursive: true, force: true });
  }
}

async function repository() {
  const listed = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' });
  const files = listed.split('\0').filter((f) => f && !f.startsWith('rules/') && fs.existsSync(path.join(ROOT, f)));
  for (const r of await scan(configs, files, ROOT)) {
    const text = `${r.path}:${r.start.line} ${r.check_id}`;
    if (r.extra.severity === 'ERROR') problems.push(`${text}\n    ${r.extra.message}`);
    else console.log(`warning: ${text}`);
  }
}

const jobs = [repository];
for (const config of configs) {
  for (const [, id] of fs.readFileSync(config, 'utf8').matchAll(/^\s*- id:\s*(\S+)\s*$/gm)) {
    const dir = path.join(RULES, 'tests', id.toLowerCase());
    const cases = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
    if (!cases.some((c) => c.startsWith('bad.')) || !cases.some((c) => c.startsWith('good.'))) problems.push(`${id}: needs a bad.* and a good.* test`);
    jobs.push(...cases.map((name) => () => testCase({ config, id, from: path.join(dir, name) })));
  }
}
// A few at a time: each scan is a process of its own.
const total = jobs.length;
await Promise.all(Array.from({ length: Math.min(4, os.availableParallelism()) }, async () => {
  while (jobs.length) await jobs.shift()();
}));

for (const p of problems) console.log(p);
console.log(problems.length ? `rules: ${problems.length} to fix` : `rules: clean (${total - 1} rule tests and the repository)`);
process.exitCode = problems.length ? 1 : 0;
