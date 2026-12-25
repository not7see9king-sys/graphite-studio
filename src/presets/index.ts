import { PresetDefinitionSchema, type PresetDefinition } from './schema';

const rawModules = import.meta.glob('./**/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;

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
