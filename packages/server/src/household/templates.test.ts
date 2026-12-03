import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadTemplates } from './templates';

describe('template loader (R1.11)', () => {
  it('loads the repo starter pack', () => {
    const lib = loadTemplates(join(import.meta.dirname, '..', '..', '..', '..', 'templates'));
    expect(lib.warnings).toEqual([]);
    expect(lib.find('school-prep')?.category).toBe('school-prep');
  });

  it('skips invalid packs and duplicate keys with warnings, never throws', () => {
    const dir = mkdtempSync(join(tmpdir(), 'fhq-templates-'));
    writeFileSync(join(dir, 'a.json'), JSON.stringify({ id: 'a', name: 'A', version: 1, routines: [{ key: 'x', name: 'X', category: 'morning', recurrence: { kind: 'daily' }, tasks: [{ title: 'T' }] }] }));
    writeFileSync(join(dir, 'b.json'), '{ not json');
    writeFileSync(join(dir, 'c.json'), JSON.stringify({ id: 'c', name: 'C', version: 1, routines: [{ key: 'x', name: 'Dup', category: 'evening', recurrence: { kind: 'daily' }, tasks: [{ title: 'T' }] }] }));
    const lib = loadTemplates(dir);
    expect(lib.packs.map((p) => p.id)).toEqual(['a', 'c']);
    expect(lib.find('x')?.name).toBe('X');
    expect(lib.warnings).toHaveLength(2);
  });

  it('missing directory gives an empty library', () => {
    expect(loadTemplates(join(tmpdir(), 'does-not-exist-fhq')).packs).toEqual([]);
  });
});
