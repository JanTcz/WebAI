// Gitleaks: keys and tokens in the history, or with `staged` in the commit being made (scripts/hooks/pre-commit).
// Values are never printed. A fake one in a test is marked with `gitleaks:allow` on its line.
import { spawnSync } from 'node:child_process';
import { ROOT, tool } from './tool.mjs';

const scope = process.argv[2] === 'staged' ? ['--pre-commit', '--staged'] : [];
const { status } = spawnSync(await tool('gitleaks'), ['git', ...scope, '--no-banner', '--redact', '--verbose', '.'], { cwd: ROOT, stdio: 'inherit' });
process.exitCode = status ?? 1;
