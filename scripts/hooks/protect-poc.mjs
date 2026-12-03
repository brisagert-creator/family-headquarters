// PreToolUse hook: blocks agent edits to the frozen hardware proof of concept (hardware-poc/).
// Exit 2 = block (Kiro forwards stderr to the agent). Reading it is allowed.
// Backstop for humans and CI: scripts/poc-guard.mjs (checksums), run by `npm run check`.
import { FILE_TOOLS, logHook, readHookInput } from './read-hook-input.mjs';

const input = await readHookInput();
// Folder name as a path segment or a bare shell argument (preceded by space or quote too).
const POC = /(^|[\s\\/"'])hardware-poc([\s\\/"']|$)/i;
// Shell verbs that can modify files.
const WRITE =
  /\b(Set-Content|Add-Content|Out-File|New-Item|Remove-Item|Move-Item|Copy-Item|Rename-Item|rm|del|mv|cp|git\s+(mv|rm|checkout|restore|reset|apply|clean))\b|>{1,2}|\bsed\s+-i\b/i;

/** A single-line string that looks like a path (not prose that merely mentions the folder). */
const isPath = (s) => !s.includes('\n') && s.length < 500 && (!/\s/.test(s) || /^[A-Za-z]:[\\/]/.test(s));

let blocked = false;
if (input.tool && FILE_TOOLS.includes(input.tool)) {
  blocked = input.strings.some((s) => isPath(s) && POC.test(s));
} else {
  // Shell or unknown tool: block only when one string both names the folder and writes.
  blocked = input.strings.some((s) => POC.test(s) && WRITE.test(s));
}

logHook('protect-poc', blocked ? 'blocked' : 'allowed', input);
if (!blocked) process.exit(0);
process.stderr.write(
  'BLOCKED by hook protect-poc: hardware-poc/ is the frozen hardware proof of concept (see hardware-poc/README.md). ' +
    'Make receiver changes in packages/web/ instead. Changing it needs the project owner\'s approval ' +
    '(then: node scripts/poc-guard.mjs --update).\n',
);
process.exit(2);
