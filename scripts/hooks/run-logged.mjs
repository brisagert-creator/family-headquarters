// Runs an npm script for a PostFileSave hook and records the outcome in data/hook-log.jsonl.
// Usage: node scripts/hooks/run-logged.mjs <hook-name> <npm-script>
// Prints a short summary first (what ran, pass/fail, skipped hardware tests), then the output.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { logHook, readHookInput } from './read-hook-input.mjs';

const [hook, script] = process.argv.slice(2);
if (!hook || !script) {
  console.error('usage: run-logged.mjs <hook-name> <npm-script>');
  process.exit(1);
}
const input = await readHookInput();
const started = Date.now();
const r = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', '--silent', script], {
  cwd: join(import.meta.dirname, '..', '..'),
  encoding: 'utf8',
  shell: process.platform === 'win32',
  maxBuffer: 64 * 1024 * 1024,
});
const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
const ok = r.status === 0;
const skips = [...out.matchAll(/SKIPPED \[(\d+)\] ([^\n:]+)[^\n]*?: ([^\n]+)/g)].map((m) => `${m[1]} in ${m[2].trim()} (${m[3].trim()})`);
const tail = out.trim().split('\n').slice(-3).join(' | ').slice(0, 300);
logHook(hook, ok ? 'passed' : 'failed', input, { script, ms: Date.now() - started, skipped: skips, tail });

console.log(`[hook ${hook}] npm run ${script}: ${ok ? 'PASSED' : 'FAILED'} in ${Math.round((Date.now() - started) / 1000)}s`);
if (skips.length) console.log(`[hook ${hook}] hardware-dependent tests skipped: ${skips.join('; ')}`);
console.log(out.trim().split('\n').slice(-40).join('\n'));
process.exit(ok ? 0 : 1);
