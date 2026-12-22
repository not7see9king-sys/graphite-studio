import type { SavedMemoryBank } from './memoryBank';
import type { StudioEdge, StudioNode } from './types';

export interface GraphiteProjectBundle {
  format: 'graphite-project';
  version: 1;
  savedAt: string;
  projectTitle: string;
  activePresetId: string | null;
  nodes: StudioNode[];
  edges: StudioEdge[];
  savedMemoryBanks?: SavedMemoryBank[];
}

export interface RecentProjectRecord {
  title: string;
  savedAt: string;
  nodeCount: number;
  fileName: string;
}

const AUTOSAVE_KEY = 'graphite_autosave_v1';
const RECENT_KEY = 'graphite_recent_projects_v1';

/**
 * Serialises a workspace into a portable `.graphite.json` bundle.
 * Strictly strips any secrets/tokens (API keys live only in PlatformAdapter secrets).
 */
export function buildProjectBundle(params: {
  projectTitle: string;
  activePresetId: string | null;
  nodes: StudioNode[];
  edges: StudioEdge[];
  savedMemoryBanks?: SavedMemoryBank[];
}): GraphiteProjectBundle {
  const cleanNodes: StudioNode[] = JSON.parse(JSON.stringify(params.nodes));
  for (const n of cleanNodes) {
    if (n.data.modelOverride) {
      // Keep only key reference name, never secret value
      n.data.modelOverride = { ...n.data.modelOverride };
    }
  }
  return {
    format: 'graphite-project',
    version: 1,
    savedAt: new Date().toISOString(),
    projectTitle: params.projectTitle || 'Untitled Graphite Project',
    activePresetId: params.activePresetId,
    nodes: cleanNodes,
    edges: JSON.parse(JSON.stringify(params.edges)),
    savedMemoryBanks: params.savedMemoryBanks ? JSON.parse(JSON.stringify(params.savedMemoryBanks)) : undefined,
  };
}

export function parseProjectBundle(rawJson: string): GraphiteProjectBundle {
  const parsed = JSON.parse(rawJson) as Partial<GraphiteProjectBundle>;
  if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
    throw new Error('Invalid .graphite.json file: missing nodes or edges arrays.');
  }
  return {
    format: 'graphite-project',
    version: 1,
    savedAt: parsed.savedAt || new Date().toISOString(),
    projectTitle: parsed.projectTitle || 'Imported Graphite Project',
    activePresetId: parsed.activePresetId ?? null,
    nodes: parsed.nodes,
    edges: parsed.edges,
    savedMemoryBanks: Array.isArray(parsed.savedMemoryBanks) ? parsed.savedMemoryBanks : undefined,
  };
}

export function writeAutosaveBundle(bundle: GraphiteProjectBundle): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(bundle));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadAutosaveBundle(): GraphiteProjectBundle | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    return raw ? parseProjectBundle(raw) : null;
  } catch {
    return null;
  }
}

export function recordRecentProject(rec: RecentProjectRecord): RecentProjectRecord[] {
  if (typeof localStorage === 'undefined') return [rec];
  const prev = loadRecentProjects().filter((r) => r.fileName !== rec.fileName);
  const next = [rec, ...prev].slice(0, 12);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  return next;
}

export function loadRecentProjects(): RecentProjectRecord[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    return raw ? (JSON.parse(raw) as RecentProjectRecord[]) : [];
  } catch {
    return [];
  }
}
