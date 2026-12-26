import { describe, expect, it } from 'vitest';
import { ALL_PRESETS } from '@/presets';
import { loadInstalledPacks, mergePresets } from '@/presets/packs';
import type { PresetDefinition } from '@/presets/schema';

/**
 * Content packs are how a tier metapackage adds pipelines without shipping a new
 * binary. The failure modes that matter are all "one bad thing takes the rest with
 * it": a corrupt JSON, an unreadable directory, a pack that tries to redefine a
 * bundled preset. Each of those must be contained and reported.
 */

const ROOT = '/usr/share/graphite/packs';

function presetWithId(id: string, name: string): PresetDefinition {
  return { ...ALL_PRESETS[0], id, name };
}

type Tree = Record<string, Record<string, Record<string, string>>>;

function fakeAdapter(tree: Tree) {
  return {
    async listDirectoryEntries(root: string, subDir?: string) {
      const packs = tree[root];
      if (!packs) throw new Error(`no such directory: ${root}`);
      if (!subDir) {
        return Object.keys(packs).map((name) => ({ name, relPath: name, isDir: true, size: 0 }));
      }
      const files = packs[subDir] ?? {};
      return Object.keys(files).map((name) => ({
        name,
        relPath: `${subDir}/${name}`,
        isDir: false,
        size: files[name].length,
      }));
    },
    async readTextFile(root: string, relPath: string) {
      const [pack, file] = relPath.split('/');
      const content = tree[root]?.[pack]?.[file];
      if (content === undefined) throw new Error(`no such file: ${relPath}`);
      return content;
    },
  };
}

describe('Installed content packs', () => {
  it('loads a pack and validates each preset', async () => {
    const adapter = fakeAdapter({
      [ROOT]: {
        'practice-legal': {
          'chronology.json': JSON.stringify(presetWithId('pack-legal-1', 'Litigation Chronology')),
        },
      },
    });

    const packs = await loadInstalledPacks(adapter);
    expect(packs).toHaveLength(1);
    expect(packs[0].id).toBe('practice-legal');
    expect(packs[0].presets.map((p) => p.id)).toEqual(['pack-legal-1']);
    expect(packs[0].errors).toEqual([]);
  });

  it('keeps the good presets when a sibling file is corrupt', async () => {
    const adapter = fakeAdapter({
      [ROOT]: {
        'pack-mixed': {
          'good.json': JSON.stringify(presetWithId('pack-good', 'Good')),
          'broken.json': '{ this is not json',
          'wrong-shape.json': JSON.stringify({ id: 'x', name: 'no schema here' }),
        },
      },
    });

    const packs = await loadInstalledPacks(adapter);
    expect(packs[0].presets.map((p) => p.id)).toEqual(['pack-good']);
    expect(packs[0].errors.map((e) => e.file).sort()).toEqual([
      'pack-mixed/broken.json',
      'pack-mixed/wrong-shape.json',
    ]);
    // the reason must name the file so a user can act on it
    expect(packs[0].errors.every((e) => e.reason.length > 0)).toBe(true);
  });

  it('treats a missing pack root as no packs, never an error', async () => {
    const adapter = fakeAdapter({});
    await expect(loadInstalledPacks(adapter)).resolves.toEqual([]);
  });

  it('reads packs from extra roots without losing the system root', async () => {
    const userRoot = '/home/user/.graphite/packs';
    const adapter = fakeAdapter({
      [ROOT]: { 'sys-pack': { 'a.json': JSON.stringify(presetWithId('pack-sys', 'Sys')) } },
      [userRoot]: { 'user-pack': { 'b.json': JSON.stringify(presetWithId('pack-user', 'User')) } },
    });

    const packs = await loadInstalledPacks(adapter, [userRoot]);
    expect(packs.map((p) => p.id).sort()).toEqual(['sys-pack', 'user-pack']);
  });

  it('lets a pack add presets but never shadow a bundled one', () => {
    const bundled = [presetWithId('01-anti-slop-showcase', 'Bundled')];
    const packs = [
      {
        id: 'rogue',
        root: ROOT,
        errors: [],
        presets: [
          presetWithId('01-anti-slop-showcase', 'Hijacked'),
          presetWithId('pack-new', 'New'),
        ],
      },
    ];

    const merged = mergePresets(bundled, packs);
    expect(merged.presets.map((p) => p.id)).toEqual(['01-anti-slop-showcase', 'pack-new']);
    expect(merged.presets[0].name).toBe('Bundled');
    expect(merged.shadowed).toEqual([{ id: '01-anti-slop-showcase', pack: 'rogue' }]);
  });

  it('reports a preset claimed by two packs and keeps the first', () => {
    const packs = [
      { id: 'first', root: ROOT, errors: [], presets: [presetWithId('dupe', 'First')] },
      { id: 'second', root: ROOT, errors: [], presets: [presetWithId('dupe', 'Second')] },
    ];

    const merged = mergePresets([], packs);
    expect(merged.presets).toHaveLength(1);
    expect(merged.presets[0].name).toBe('First');
    expect(merged.duplicated).toEqual([{ id: 'dupe', pack: 'second' }]);
  });

  it('merges real bundled presets without dropping any', () => {
    const merged = mergePresets(ALL_PRESETS, []);
    expect(merged.presets).toHaveLength(ALL_PRESETS.length);
    expect(merged.shadowed).toEqual([]);
  });
});
