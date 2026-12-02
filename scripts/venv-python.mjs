// Runs the Cast Manager virtualenv's Python on any OS: node scripts/venv-python.mjs <python args...>
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const bin = process.platform === 'win32' ? join('Scripts', 'python.exe') : join('bin', 'python');
const python = join(root, 'cast-manager', '.venv', bin);

if (!existsSync(python)) {
  console.error(
    'Cast Manager venv not found. Create it with:\n' +
      '  python -m venv cast-manager/.venv\n' +
      '  cast-manager/.venv/<Scripts|bin>/python -m pip install -e "cast-manager[dev]"',
  );
  process.exit(2);
}
const result = spawnSync(python, process.argv.slice(2), { stdio: 'inherit', cwd: root });
process.exit(result.status ?? 1);
