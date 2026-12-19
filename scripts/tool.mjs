// Outside programs of the checks, pinned by version and SHA-256, kept in .tools/ (not in git, not in the npm package).
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const gitleaks = (file, sha256) => ({ file, sha256, member: 'gitleaks' });
const TOOLS = {
  // LGPL-2.1, only run: what the code looks like (rules/).
  opengrep: {
    version: 'v2.0.0',
    base: 'https://github.com/opengrep/opengrep/releases/download/v2.0.0/',
    assets: {
      'darwin-arm64': { file: 'opengrep_osx_arm64', sha256: 'b51b3d83f165a2e0934497b8f1b08abb1c3041ef20ef911c97e04cb39af1ad55' },
      'darwin-x64': { file: 'opengrep_osx_x86', sha256: '51d2f918d7aad0afc1426bb4fbf56e32fc70c3ffd5ddb78e32e7d61e51c029a2' },
      'linux-x64': { file: 'opengrep_linux_x86', sha256: '37e93f4da5fd04a18c5c1febbdd12f7e98dfccd4d0c9cf2593bcb25eeb462da0' },
      'linux-arm64': { file: 'opengrep_linux_aarch64', sha256: '6257b65423a744b704af2ff9beeb8f222c2f6925236af386b56b031d4c06d6d8' },
    },
  },
  // MIT: keys and tokens in the history or a commit.
  gitleaks: {
    version: 'v8.30.1',
    base: 'https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/',
    assets: {
      'darwin-arm64': gitleaks('gitleaks_8.30.1_darwin_arm64.tar.gz', 'b40ab0ae55c505963e365f271a8d3846efbc170aa17f2607f13df610a9aeb6a5'),
      'darwin-x64': gitleaks('gitleaks_8.30.1_darwin_x64.tar.gz', 'dfe101a4db2255fc85120ac7f3d25e4342c3c20cf749f2c20a18081af1952709'),
      'linux-x64': gitleaks('gitleaks_8.30.1_linux_x64.tar.gz', '551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb'),
      'linux-arm64': gitleaks('gitleaks_8.30.1_linux_arm64.tar.gz', 'e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080'),
    },
  },
};

export const ROOT = path.resolve(import.meta.dirname, '..');

/** The program's path; downloaded and verified the first time. */
export async function tool(name) {
  const { version, base, assets } = TOOLS[name];
  const asset = assets[`${process.platform}-${process.arch}`];
  if (!asset) throw new Error(`${name} has no build for ${process.platform}-${process.arch}.`);
  const dir = path.join(ROOT, '.tools');
  const bin = path.join(dir, `${name}-${version}`);
  if (fs.existsSync(bin)) return bin;
  console.log(`Downloading ${name} ${version}…`);
  const res = await fetch(base + asset.file);
  if (!res.ok) throw new Error(`${base}${asset.file}: HTTP ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  const sum = createHash('sha256').update(bytes).digest('hex');
  if (sum !== asset.sha256) throw new Error(`${asset.file}: checksum ${sum}, expected ${asset.sha256}.`);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(dir, 'new-'));
  try {
    let file = path.join(tmp, asset.file);
    fs.writeFileSync(file, bytes);
    if (asset.member) {
      const { status, stderr } = spawnSync('tar', ['-xzf', file, '-C', tmp, asset.member], { encoding: 'utf8' });
      if (status !== 0) throw new Error(`${asset.file}: ${stderr}`);
      file = path.join(tmp, asset.member);
    }
    fs.chmodSync(file, 0o755);
    fs.renameSync(file, bin);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return bin;
}
