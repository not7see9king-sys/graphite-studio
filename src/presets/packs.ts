import type { PlatformAdapter } from '@/adapters/types';
import { PresetDefinitionSchema, type PresetDefinition } from './schema';

/**
 * Content packs installed on disk.
 *
 * A pack is a directory of preset JSON under one of PACK_DIRS. This is the channel a
 * tier metapackage (or a pack the user bought) delivers content through, so a new
 * vertical pack does not require shipping a new binary. The bundled presets stay
 * bundled: a pack can add presets, never shadow one the app already ships.
 */

/** Where metapackages install content. Order is precedence for pack-level metadata only. */
export const PACK_DIRS = ['/usr/share/graphite/packs'];

/** One malformed file must not take the whole pack down with it. */
export interface PackFileError {
  file: string;
  reason: string;
}

export interface InstalledPack {
  /** Directory name, e.g. `practice-legal`. */
  id: string;
  /** Where it came from, for provenance in the UI. */
  root: string;
  presets: PresetDefinition[];
  errors: PackFileError[];
}

export interface MergeResult {
  presets: PresetDefinition[];
  /** Ids a pack tried to override that the app already ships. Reported, never applied. */
  shadowed: Array<{ id: string; pack: string }>;
  /** Ids present in more than one installed pack; the first pack wins. */
  duplicated: Array<{ id: string; pack: string }>;
}

function packRoots(extra: string[] = []): string[] {
  return [...PACK_DIRS, ...extra];
}

/**
 * Reads every pack under the given roots.
 *
 * Failures are collected per file rather than thrown: a user with one corrupt JSON in
 * a pack should still get the rest of that pack, and should be told which file failed.
 * A missing root (no packs installed, or the browser build) is simply no packs.
 */
export async function loadInstalledPacks(
  adapter: Pick<PlatformAdapter, 'listDirectoryEntries' | 'readTextFile'>,
  extraRoots: string[] = []
): Promise<InstalledPack[]> {
  const packs: InstalledPack[] = [];

  for (const root of packRoots(extraRoots)) {
    let entries;
    try {
      entries = await adapter.listDirectoryEntries(root, '');
    } catch {
      continue;
    }

    for (const dir of entries.filter((e) => e.isDir)) {
      const pack: InstalledPack = { id: dir.name, root, presets: [], errors: [] };
      let files;
      try {
        files = await adapter.listDirectoryEntries(root, dir.name);
      } catch (err) {
        pack.errors.push({ file: dir.name, reason: `unreadable pack directory: ${String(err)}` });
        packs.push(pack);
        continue;
      }

      for (const file of files.filter((f) => !f.isDir && f.name.endsWith('.json'))) {
        const rel = `${dir.name}/${file.name}`;
        try {
          const raw = await adapter.readTextFile(root, rel);
          const parsed = PresetDefinitionSchema.safeParse(JSON.parse(raw));
          if (!parsed.success) {
            pack.errors.push({
              file: rel,
              reason: parsed.error.issues[0]?.message ?? 'does not match preset schema',
            });
            continue;
          }
          pack.presets.push(parsed.data);
        } catch (err) {
          pack.errors.push({ file: rel, reason: err instanceof Error ? err.message : String(err) });
        }
      }

      if (pack.presets.length > 0 || pack.errors.length > 0) packs.push(pack);
    }
  }

  return packs;
}

/**
 * Merges installed packs over the bundled set. Bundled always wins: a pack that
 * reuses a shipped id is reported as shadowed and dropped, so an installed file can
 * never silently redefine a pipeline the app documents.
 */
export function mergePresets(bundled: PresetDefinition[], packs: InstalledPack[]): MergeResult {
  const seen = new Set(bundled.map((p) => p.id));
  const shadowed: MergeResult['shadowed'] = [];
  const duplicated: MergeResult['duplicated'] = [];
  const presets = [...bundled];

  for (const pack of packs) {
    for (const preset of pack.presets) {
      if (seen.has(preset.id)) {
        const claimedByBundled = bundled.some((b) => b.id === preset.id);
        if (claimedByBundled) shadowed.push({ id: preset.id, pack: pack.id });
        else duplicated.push({ id: preset.id, pack: pack.id });
        continue;
      }
      seen.add(preset.id);
      presets.push(preset);
    }
  }

  return { presets, shadowed, duplicated };
}
