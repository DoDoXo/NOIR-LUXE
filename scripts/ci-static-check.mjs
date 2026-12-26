/**
 * Static repository checks:
 * 1. JavaScript syntax checks (`node --check`)
 * 2. package.json <-> package-lock.json consistency (zero stale Capacitor entries)
 * 3. GitHub Actions SHA pinning (40-char commit SHA on every `uses:`)
 * 4. Sensitive token / private key / keystore leak scan across tracked files
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const errors = [];

function fail(msg) {
  errors.push(msg);
  console.error(`FAIL: ${msg}`);
}

function pass(msg) {
  console.log(`PASS: ${msg}`);
}

// 1. JS syntax checks
const jsFiles = [
  'script.js',
  'sw.js',
  'worker/cloudflare-worker.js',
  'scripts/refresh-feed.mjs',
  'scripts/sync-www.mjs',
  'scripts/ci-static-check.mjs'
];
for (const rel of jsFiles) {
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) {
    fail(`Missing expected JS file: ${rel}`);
    continue;
  }
  try {
    execFileSync(process.execPath, ['--check', full], { stdio: 'pipe' });
    pass(`Syntax valid: ${rel}`);
  } catch (err) {
    fail(`Syntax error in ${rel}: ${err.stderr?.toString() || err.message}`);
  }
}

// 2. package.json <-> package-lock.json consistency
try {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  if (lock.name !== pkg.name || lock.version !== pkg.version) {
    fail(`package-lock.json name/version mismatch (${lock.name}@${lock.version} vs ${pkg.name}@${pkg.version})`);
  }
  const lockKeys = Object.keys(lock.packages || {});
  const depCount = Object.keys(pkg.dependencies || {}).length + Object.keys(pkg.devDependencies || {}).length;
  if (depCount === 0 && (lockKeys.length !== 1 || lockKeys[0] !== '')) {
    fail(`package-lock.json contains stale packages: ${lockKeys.filter(k => k !== '').slice(0, 5).join(', ')}`);
  }
  const lockRaw = JSON.stringify(lock);
  if (/@capacitor\/|@ionic\//.test(lockRaw)) {
    fail('package-lock.json still contains deprecated @capacitor/@ionic entries');
  }
  if (!errors.length) pass('package.json and package-lock.json are consistent');
} catch (err) {
  fail(`Lockfile check failed: ${err.message}`);
}

// 3. GitHub Actions SHA pinning
const wfDir = path.join(root, '.github', 'workflows');
if (fs.existsSync(wfDir)) {
  for (const name of fs.readdirSync(wfDir).filter(f => f.endsWith('.yml') || f.endsWith('.yaml'))) {
    const rel = `.github/workflows/${name}`;
    const lines = fs.readFileSync(path.join(wfDir, name), 'utf8').split(/\r?\n/);
    let ok = true;
    lines.forEach((line, idx) => {
      const m = line.match(/^\s*(?:-\s*)?uses:\s*([^\s#]+)/);
      if (!m) return;
      const target = m[1];
      if (target.startsWith('./')) return;
      if (!/@[0-9a-f]{40}$/i.test(target)) {
        ok = false;
        fail(`${rel}:${idx + 1} action not pinned to 40-char SHA: ${target}`);
      }
    });
    if (ok) pass(`Workflow SHA pinning valid: ${rel}`);
  }
}

// 4. Sensitive token / private key / keystore leak scan
const leakedToken = ['f84ao9lMF', '_q7husBWRfgUw'].join('');
const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' })
  .split(/\r?\n/)
  .map(s => s.trim())
  .filter(Boolean);

const textExt = /\.(js|mjs|cjs|ts|json|html|css|yml|yaml|kt|java|gradle|xml|md|txt|sh|ps1)$/i;
let secretClean = true;

for (const rel of tracked) {
  if (/\.(keystore|jks|p12|pfx|pem|key)$/i.test(rel)) {
    secretClean = false;
    fail(`Tracked keystore/private-key file forbidden: ${rel}`);
    continue;
  }
  if (!textExt.test(rel)) continue;
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) continue;
  const content = fs.readFileSync(full, 'utf8');
  if (content.includes(leakedToken)) {
    secretClean = false;
    fail(`Leaked JOOX token found in tracked file: ${rel}`);
  }
  if (/-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/.test(content)) {
    secretClean = false;
    fail(`Private key block found in tracked file: ${rel}`);
  }
}
if (secretClean) pass('No leaked tokens, private keys, or keystores found in tracked files');

if (errors.length) {
  console.error(`\nStatic checks failed with ${errors.length} error(s).`);
  process.exit(1);
}
console.log('\nAll static checks passed.');
