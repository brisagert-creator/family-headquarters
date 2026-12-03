// PreToolUse hook: before the agent runs `git push` (publication), run the privacy scan with
// history. Findings block the push (exit 2). Other commands pass through untouched.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { logHook, readHookInput } from './read-hook-input.mjs';

const input = await readHookInput();
if (!input.strings.some((s) => /\bgit\b[^\n|;&]*\bpush\b/i.test(s))) process.exit(0); // not logged: every shell call passes here

const scan = spawnSync(process.execPath, [join(import.meta.dirname, '..', 'privacy-scan.mjs'), '--history'], {
  encoding: 'utf8',
});
const summary = scan.stdout.trim().split('\n').pop() ?? '';
logHook('gate-push', scan.status === 0 ? 'allowed' : 'blocked', input, { summary });
if (scan.status === 0) {
  process.stdout.write(`Pre-push privacy scan passed. ${summary}\n`);
  process.exit(0);
}
process.stderr.write(`BLOCKED by hook gate-push: the privacy scan found problems. Fix them before publishing.\n${scan.stdout}${scan.stderr}`);
process.exit(2);
