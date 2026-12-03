/**
 * Removes network addresses, MAC addresses, UUIDs, and token-like strings from any value
 * before it leaves the MCP server (R8.11). Applied to every tool result.
 */
const PATTERNS: [RegExp, string][] = [
  [/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[uuid]'],
  [/\b(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}\b/gi, '[mac]'],
  [/\b(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3}(?::\d+)?\b/g, '[ip]'],
  // Full IPv6 (6-8 groups) or compressed (contains "::"). Requiring this many groups keeps
  // clock times such as 01:39:16 inside ISO timestamps from matching.
  [/\b(?:[0-9a-f]{1,4}:){5,7}[0-9a-f]{1,4}\b/gi, '[ip6]'],
  [/(?:\b[0-9a-f]{1,4})?(?::[0-9a-f]{1,4})*::(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4})*)?\b/gi, '[ip6]'],
  [/\b(?:bearer|token|secret|password|pin)[=: ]+\S+/gi, '[secret]'],
];

/** Keys that are dropped entirely. */
const DROP_KEYS = new Set([
  'host',
  'ip',
  'address',
  'uuid',
  'serial',
  'mac',
  'session_id',
  'active_app_id',
  'app_id',
  'cast_info',
]);

export function redactString(s: string): string {
  return PATTERNS.reduce((acc, [re, rep]) => acc.replace(re, rep), s);
}

export function redact(value: unknown, depth = 0): unknown {
  if (depth > 8) return '[truncated]';
  if (typeof value === 'string') return redactString(value);
  if (Array.isArray(value)) return value.slice(0, 100).map((v) => redact(v, depth + 1));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (DROP_KEYS.has(k.toLowerCase())) continue;
      out[k] = redact(v, depth + 1);
    }
    return out;
  }
  return value;
}
