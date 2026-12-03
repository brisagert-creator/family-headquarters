// Fails if the frozen hardware proof of concept changed. Usage: node scripts/poc-guard.mjs [--update]
// The expected hashes live in hardware-poc/.checksums. --update rewrites them (use only with
// the project owner's approval, and say why in the commit message).
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(import.meta.dirname, '..');
const pocDir = join(root, 'hardware-poc', 'receiver-bootstrap');
const sumsFile = join(root, 'hardware-poc', '.checksums');

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

// Normalize line endings so Windows checkouts (CRLF) hash the same as Linux.
const hash = (p) =>
  createHash('sha256').update(readFileSync(p, 'utf8').replace(/\r\n/g, '\n')).digest('hex');

const actual = files(pocDir)
  .map((p) => `${hash(p)}  ${relative(root, p).replaceAll('\\', '/')}`)
  .sort()
  .join('\n');

if (process.argv.includes('--update')) {
  writeFileSync(sumsFile, `${actual}\n`);
  console.log('Updated hardware-poc/.checksums');
  process.exit(0);
}

const expected = readFileSync(sumsFile, 'utf8').trim();
if (actual !== expected) {
  console.error('hardware-poc/ is frozen, but its contents changed:');
  console.error(`expected:\n${expected}\nactual:\n${actual}`);
  console.error('Revert the change, or get owner approval and run: node scripts/poc-guard.mjs --update');
  process.exit(1);
}
console.log('hardware-poc unchanged');
