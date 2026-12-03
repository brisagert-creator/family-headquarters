// Privacy and secret scan for files that would be published (tracked + untracked, not ignored).
// Usage: node scripts/privacy-scan.mjs [--history]
//   --history  also scan every commit's diff for real .env values and private keys.
// Exit 1 if any error-level finding. Findings never print the matched secret itself.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });

/** Values from the local .env that must never appear in published files. */
function localSecrets() {
  const file = join(root, '.env');
  if (!existsSync(file)) return [];
  const out = [];
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m) continue;
    const [, key, raw] = m;
    const value = raw.replace(/^['"]|['"]$/g, '');
    if (/APP_ID|TOKEN|SECRET|PASSWORD|PASS|PIN|KEY|SERIAL/.test(key) && value.length >= 4) out.push({ key, value });
  }
  return out;
}

/** Optional git-ignored list of real names, places, Wi-Fi names, etc. One per line. */
function denylist() {
  const file = join(root, 'scripts', 'privacy-denylist.txt');
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith('#') && s.length >= 3);
}

// Test files deliberately contain fake addresses to prove redaction works.
const isTestFile = (f) => /(^|\/)tests?\/|\.test\.[cm]?[jt]sx?$|(^|\/)test_[^/]+\.py$/.test(f);
const SKIP = /(^|\/)(package-lock\.json|\.checksums)$|\.(png|jpe?g|gif|webp|ico|woff2?|sqlite)$/i;
const ALLOWED_EMAIL = /@(example\.(com|org|net|invalid)|[a-z0-9.-]+\.invalid|users\.noreply\.github\.com)$/i;

const RULES = [
  { id: 'private-key', level: 'error', re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/ },
  { id: 'github-token', level: 'error', re: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})\b/ },
  { id: 'aws-access-key', level: 'error', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { id: 'google-api-key', level: 'error', re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { id: 'slack-token', level: 'error', re: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/ },
  { id: 'generic-api-key', level: 'error', re: /\bsk-[A-Za-z0-9]{24,}\b/ },
  {
    id: 'private-ip',
    level: 'error',
    tests: false,
    re: /\b(?:10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])|192\.168)\.\d{1,3}\.\d{1,3}\b/,
  },
  { id: 'mac-address', level: 'error', tests: false, re: /\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b/ },
  { id: 'email', level: 'warning', tests: false, re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/, allow: ALLOWED_EMAIL },
];

const mask = (s) => (s.length <= 4 ? '****' : `${s.slice(0, 2)}...${s.slice(-1)} (${s.length} chars)`);

function scanText(text, file, findings, secrets, names) {
  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    const at = `${file}:${i + 1}`;
    for (const r of RULES) {
      if (r.tests === false && isTestFile(file)) continue;
      const m = r.re.exec(line);
      if (!m) continue;
      if (r.allow && r.allow.test(m[0])) continue;
      findings.push({ level: r.level, rule: r.id, at, hint: mask(m[0]) });
    }
    for (const s of secrets) {
      if (line.includes(s.value)) findings.push({ level: 'error', rule: 'local-env-value', at, hint: `value of ${s.key} from .env` });
    }
    for (const n of names) {
      if (line.toLowerCase().includes(n.toLowerCase())) findings.push({ level: 'error', rule: 'denylisted-term', at, hint: mask(n) });
    }
  });
}

const findings = [];
const secrets = localSecrets();
const names = denylist();
const files = git('ls-files', '-co', '--exclude-standard').split('\n').filter(Boolean);

for (const f of files) {
  const base = f.split('/').pop() ?? '';
  if (/^\.env(\..*)?$/.test(base) && base !== '.env.example') {
    findings.push({ level: 'error', rule: 'env-file-published', at: f, hint: 'environment files must stay git-ignored' });
    continue;
  }
  if (SKIP.test(f)) continue;
  const p = join(root, f);
  if (!existsSync(p)) continue; // deleted in the working tree
  const buf = readFileSync(p);
  if (buf.includes(0)) continue; // binary
  scanText(buf.toString('utf8'), f, findings, secrets, names);
}

if (process.argv.includes('--history')) {
  // Added lines from every commit: catches values that were committed and later removed.
  const log = git('log', '--all', '-p', '--no-color', '--unified=0', '--format=commit %h');
  let commit = '?';
  let file = '?';
  const keyRule = RULES[0];
  for (const line of log.split('\n')) {
    if (line.startsWith('commit ')) commit = line.slice(7);
    else if (line.startsWith('+++ b/')) file = line.slice(6);
    else if (line.startsWith('+') && !line.startsWith('+++')) {
      const at = `history ${commit} ${file}`;
      for (const s of secrets) if (line.includes(s.value)) findings.push({ level: 'error', rule: 'local-env-value-in-history', at, hint: `value of ${s.key}` });
      for (const n of names) if (line.toLowerCase().includes(n.toLowerCase())) findings.push({ level: 'error', rule: 'denylisted-term-in-history', at, hint: mask(n) });
      if (keyRule.re.test(line)) findings.push({ level: 'error', rule: 'private-key-in-history', at, hint: '' });
    }
  }
}

// Established scanner too, when available.
let gitleaks = 'not installed (optional; install for broader rules)';
if (spawnSync('gitleaks', ['version'], { encoding: 'utf8' }).status === 0) {
  const r = spawnSync('gitleaks', ['detect', '--no-banner', '--redact', '--source', root, ...(process.argv.includes('--history') ? [] : ['--no-git'])], { encoding: 'utf8' });
  gitleaks = r.status === 0 ? 'no leaks found' : 'FINDINGS (run gitleaks detect --redact for details)';
  if (r.status !== 0) findings.push({ level: 'error', rule: 'gitleaks', at: '(see gitleaks output)', hint: '' });
}

const errors = findings.filter((f) => f.level === 'error');
const warnings = findings.filter((f) => f.level === 'warning');
for (const f of [...errors, ...warnings]) console.log(`${f.level.toUpperCase()} ${f.rule} ${f.at}${f.hint ? ` (${f.hint})` : ''}`);
console.log(
  `privacy-scan: ${files.length} files${process.argv.includes('--history') ? ' + git history' : ''}, ` +
    `${secrets.length} local .env values checked, ${names.length} denylist terms, gitleaks: ${gitleaks}. ` +
    `${errors.length} error(s), ${warnings.length} warning(s).`,
);
process.exit(errors.length ? 1 : 0);
