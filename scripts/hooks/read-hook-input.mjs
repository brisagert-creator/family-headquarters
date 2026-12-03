// Shared helpers for Kiro command hooks.
// Kiro passes session context as JSON on stdin. Its exact shape is not documented in detail, so
// callers search string values instead of relying on field names.
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const FILE_TOOLS = ['fs_write', 'str_replace', 'fs_append', 'delete_file', 'smart_relocate', 'semantic_rename'];
export const SHELL_TOOLS = ['execute_pwsh', 'control_pwsh_process'];

export function readHookInput() {
  let raw = '';
  try {
    raw = readFileSync(0, 'utf8');
  } catch {
    return { raw: '', data: undefined, strings: [], tool: undefined };
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { raw, data: undefined, strings: [raw], tool: undefined };
  }
  const strings = [];
  const walk = (v, depth) => {
    if (depth > 12) return;
    if (typeof v === 'string') strings.push(v);
    else if (Array.isArray(v)) v.forEach((x) => walk(x, depth + 1));
    else if (v && typeof v === 'object') Object.values(v).forEach((x) => walk(x, depth + 1));
  };
  walk(data, 0);
  const tool = strings.find((s) => FILE_TOOLS.includes(s) || SHELL_TOOLS.includes(s));
  return { raw, data, strings, tool };
}

/**
 * Evidence log: one JSON line per hook run in data/hook-log.jsonl (git-ignored).
 * Records hook name, decision, tool, and top-level input keys. Never input values.
 */
export function logHook(hook, decision, input, extra = {}) {
  try {
    const dir = join(import.meta.dirname, '..', '..', 'data');
    mkdirSync(dir, { recursive: true });
    const keys = input?.data && typeof input.data === 'object' ? Object.keys(input.data).slice(0, 20) : [];
    appendFileSync(
      join(dir, 'hook-log.jsonl'),
      `${JSON.stringify({ at: new Date().toISOString(), hook, decision, tool: input?.tool ?? null, inputKeys: keys, ...extra })}\n`,
    );
  } catch {
    /* logging must never break a hook */
  }
}
