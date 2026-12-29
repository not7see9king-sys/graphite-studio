import type { GraphSnapshot } from './useStudioStore';
// Module-scope helpers shared between slices and the store root.
// Moved verbatim by scripts/split-store.py.
import { ChatTurnMessage, WorkspacePackId } from '@/engine/types';

export const SNAPSHOT_STORAGE_KEY = 'graphite_snapshots_v1';

export const WORKSPACE_PACKS_KEY = 'graphite_workspace_packs_v1';

export const ALL_WORKSPACE_PACKS: WorkspacePackId[] = ['core', 'pro', 'legal', 'pm'];

export function loadEnabledWorkspacePacks(): WorkspacePackId[] {
  if (typeof localStorage === 'undefined') return [...ALL_WORKSPACE_PACKS];
  try {
    const raw = localStorage.getItem(WORKSPACE_PACKS_KEY);
    if (!raw) return [...ALL_WORKSPACE_PACKS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...ALL_WORKSPACE_PACKS];
    const valid = parsed.filter((p): p is WorkspacePackId => ALL_WORKSPACE_PACKS.includes(p));
    return valid.includes('core') ? valid : ['core', ...valid];
  } catch {
    return [...ALL_WORKSPACE_PACKS];
  }
}

export const CHAT_STARTER_POOL: string[] = [
  'Build a grounded fantasy world with strict physical laws',
  'Forge a deep protagonist with a public mask and hidden wound',
  'Plan a tense heist chapter with Anti-Slop guardrails',
  'Prep a D&D Three-Clue investigation session',
  'Outline a contrarian long-form essay backed by real evidence',
  'Design a rival faction with real leverage and an internal crack',
  'Create a noir detective mystery set in a rainy port city',
  'Audit my existing chapter for filter verbs, clichés, and flat pacing',
  'Script a 6-panel comic page with crisp visual beats',
  'Build a sci-fi colony setting where air and water dictate politics',
  'Map out a morally grey villain who believes they are right',
  'Draft a sharp executive memo or client proposal with zero fluff',
  'Design a cursed artifact with a steep personal cost',
  'Plan a bottle-episode dialogue scene built entirely on subtext',
  'Cross-reference two contracts or testimonies for contradictions',
  'Start a personal memoir chapter anchored in one concrete object',
  'Run a live D&D tavern encounter with escalating threat clocks',
  'Build an investigative journalism outline with verifiable citations',
  'Craft an opening chapter hook that begins mid-action',
  'Organise a multi-chapter novel bible with a reusable Memory Bank',
];

export function pickRandomChatStarters(count = 4): string[] {
  const pool = [...CHAT_STARTER_POOL];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

export function buildWelcomeChatMessage(nodeId: string): ChatTurnMessage {
  return {
    id: `welcome_${nodeId}`,
    role: 'assistant',
    timestamp: new Date().toISOString(),
    content:
      'What would you like to build? Tell me your idea (a world, a character, a novel scene, a D&D session, or an essay) and I will populate and wire the right nodes onto the canvas while guiding each next step.',
    nextSteps: pickRandomChatStarters(4),
  };
}

export function loadStoredSnapshots(): GraphSnapshot[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SNAPSHOT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function persistSnapshots(snaps: GraphSnapshot[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(snaps.slice(0, 25)));
  } catch {
    // Ignore storage quota errors
  }
}
