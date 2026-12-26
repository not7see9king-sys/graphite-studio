import { PresetDefinitionSchema, type PresetDefinition } from './schema';

/**
 * Every preset in the repository, keyed by directory:
 *   core, audit, fiction            Personal
 *   nonfiction_pro, pro,            Pro
 *   worldbuilding, scripts_games    Pro
 *   legal, pm, verticals            Practice
 *
 * Which of those are compiled INTO a given build is decided by VITE_BUNDLE_TIER:
 *   unset / any value except 'personal'  -> everything (development, tests, CI)
 *   'personal'                            -> Personal only; the rest arrive as content
 *                                            packs installed by a tier metapackage
 * That way the shipped Personal binary is the same code as the full one, and the
 * tiers gate content rather than capability.
 */
const EVERY_DIR: Record<string, unknown> = import.meta.glob('./**/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, unknown>;

const PERSONAL_DIR: Record<string, unknown> = import.meta.glob(
  ['./core/**/*.json', './audit/**/*.json', './fiction/**/*.json'],
  { eager: true, import: 'default' }
) as Record<string, unknown>;

const bundleTier = (import.meta.env.VITE_BUNDLE_TIER as string | undefined) ?? '';
const rawModules = bundleTier === 'personal' ? PERSONAL_DIR : EVERY_DIR;

/** Directories that are Personal, i.e. compiled into the base application. */
export const PERSONAL_PRESET_DIRS = ['core', 'audit', 'fiction'] as const;

/** Directories a tier metapackage installs, by tier. */
export const TIER_PRESET_DIRS = {
  personal: PERSONAL_PRESET_DIRS,
  pro: ['nonfiction_pro', 'pro', 'worldbuilding', 'scripts_games'],
  practice: ['legal', 'pm', 'verticals'],
} as const;

export const ALL_PRESETS: PresetDefinition[] = Object.entries(rawModules)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, mod]) => PresetDefinitionSchema.parse(mod));

export const PRESET_CATEGORIES = [
  'Core & Anti-Slop',
  'Draft Audit & Editorial Review',
  'Pro Creator & Publishing',
  'Legal, Finance & Operations',
  'Project Management & Ops',
  'World & Entity Building',
  'Fiction & Creative',
  'Scripts, Comics & TTRPG',
  'Non-Fiction, Biz & Academic',
] as const;

export function getPresetById(id: string): PresetDefinition | undefined {
  return ALL_PRESETS.find((p) => p.id === id);
}

export function getDefaultPreset(): PresetDefinition {
  return getPresetById('01-anti-slop-showcase') ?? ALL_PRESETS[0];
}
