import type { NodeCategory } from '@/engine/types';

/** Collapsed category ids. An absent id means expanded, which is the default. */
export type FoldState = Partial<Record<NodeCategory, boolean>>;

/**
 * Tolerant read of the persisted fold state. Anything unparseable, non-object or
 * carrying a non-boolean value is dropped rather than thrown: a corrupt localStorage
 * entry must never take the palette down with it.
 */
export function readFoldState(raw: string | null | undefined): FoldState {
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const out: FoldState = {};
  for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (value === true) out[key as NodeCategory] = true;
  }
  return out;
}

export function toggleCategoryFold(state: FoldState, id: NodeCategory): FoldState {
  const next: FoldState = { ...state };
  if (next[id]) delete next[id];
  else next[id] = true;
  return next;
}

export function foldAllCategories(ids: NodeCategory[]): FoldState {
  const next: FoldState = {};
  for (const id of ids) next[id] = true;
  return next;
}

export function areAllFolded(state: FoldState, ids: NodeCategory[]): boolean {
  return ids.length > 0 && ids.every((id) => Boolean(state[id]));
}

/**
 * A filter always wins. While a query is active every matching group is drawn open,
 * so a result can never hide inside a category the writer folded earlier.
 */
export function isCategoryFolded(
  state: FoldState,
  id: NodeCategory,
  searching: boolean
): boolean {
  if (searching) return false;
  return Boolean(state[id]);
}
