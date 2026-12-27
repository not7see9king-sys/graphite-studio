import { topologicalSort } from './dagRunner';
import type { StudioEdge, StudioNode } from './types';
import { NODE_REGISTRY } from '@/nodes/registry';

export const DEFAULT_NODE_WIDTH = 340;
export const CHAT_NODE_WIDTH = 440;
export const COLUMN_GAP_X = 150;
export const ROW_GAP_Y = 84;
export const START_X = 48;
export const START_Y = 48;

export function estimateNodeSize(node: StudioNode): { width: number; height: number } {
  const measured = (node as unknown as { measured?: { width?: number; height?: number } }).measured;
  if (measured?.width && measured?.height) {
    return { width: measured.width, height: measured.height };
  }

  if (node.data.nodeType === 'chatArchitect') {
    return { width: CHAT_NODE_WIDTH, height: 760 };
  }

  const def = NODE_REGISTRY[node.data.nodeType];
  const portRows = Math.max(def.inputs.length, def.outputs.length);
  const fieldHeight = Math.min(290, def.fields.length * 64 + 24);
  const headerAndControls = 108;
  const portsHeight = portRows > 0 ? portRows * 28 + 20 : 0;
  const tipHeight = 68;
  const footerHeight = node.data.nodeType === 'memoryBank'
    ? 92
    : ['manuscriptStudio', 'aiSynthesizer', 'surgicalRewriter', 'slopGate'].includes(node.data.nodeType)
    ? 52
    : 12;

  return {
    width: DEFAULT_NODE_WIDTH,
    height: headerAndControls + portsHeight + tipHeight + fieldHeight + footerHeight,
  };
}

/**
 * Computes clean, non-overlapping left-to-right column positions for any DAG.
 * Preserves relative vertical intent of nodes within the same topological layer.
 */
export function layoutNodesNoOverlap(
  nodes: StudioNode[],
  edges: StudioEdge[],
  pinnedIds: Set<string> = new Set()
): StudioNode[] {
  if (nodes.length === 0) return [];

  // Pinned nodes are position-locked: they keep their coordinates and are excluded from
  // the flow entirely. Everything else is laid out around them.
  const pinned = nodes.filter((n) => pinnedIds.has(n.id));
  const movable = nodes.filter((n) => !pinnedIds.has(n.id));
  if (movable.length === 0) return nodes;

  let order: string[];
  try {
    order = topologicalSort(movable, edges);
  } catch {
    order = movable.map((n) => n.id);
  }

  const nodeMap = new Map(movable.map((n) => [n.id, n]));
  const layerMap = new Map<string, number>();

  for (const id of order) {
    let maxParentLayer = -1;
    for (const e of edges) {
      if (e.target === id && layerMap.has(e.source)) {
        maxParentLayer = Math.max(maxParentLayer, layerMap.get(e.source)!);
      }
    }
    layerMap.set(id, maxParentLayer + 1);
  }

  const columns = new Map<number, StudioNode[]>();
  for (const id of order) {
    const node = nodeMap.get(id);
    if (!node) continue;
    const col = layerMap.get(id) ?? 0;
    const bucket = columns.get(col) ?? [];
    bucket.push(node);
    columns.set(col, bucket);
  }

  const sortedCols = Array.from(columns.keys()).sort((a, b) => a - b);

  // Sort nodes inside each column by their original Y coordinate so preset ordering stays intuitive
  for (const col of sortedCols) {
    columns.get(col)!.sort((a, b) => a.position.y - b.position.y || a.id.localeCompare(b.id));
  }

  // Compute column widths and total heights so shorter columns can centre vertically
  const colWidths = new Map<number, number>();
  const colHeights = new Map<number, number>();
  let maxColumnHeight = 0;

  for (const col of sortedCols) {
    const colNodes = columns.get(col)!;
    let maxW = DEFAULT_NODE_WIDTH;
    let totalH = 0;
    colNodes.forEach((n, idx) => {
      const sz = estimateNodeSize(n);
      maxW = Math.max(maxW, sz.width);
      totalH += sz.height + (idx > 0 ? ROW_GAP_Y : 0);
    });
    colWidths.set(col, maxW);
    colHeights.set(col, totalH);
    maxColumnHeight = Math.max(maxColumnHeight, totalH);
  }

  const posMap = new Map<string, { x: number; y: number }>();
  let cursorX = START_X;

  for (const col of sortedCols) {
    const colNodes = columns.get(col)!;
    const colH = colHeights.get(col) ?? 0;
    let cursorY = START_Y + Math.max(0, Math.round((maxColumnHeight - colH) / 2));

    for (const n of colNodes) {
      const sz = estimateNodeSize(n);
      posMap.set(n.id, { x: cursorX, y: cursorY });
      cursorY += sz.height + ROW_GAP_Y;
    }

    cursorX += (colWidths.get(col) ?? DEFAULT_NODE_WIDTH) + COLUMN_GAP_X;
  }

  // Place the flowed nodes around the pinned ones. The flow above ignored pinned nodes, so
  // a computed slot can land on top of a locked card; walk each one down until it is clear.
  // Padding matches findNonOverlappingPosition so the two disagree about "touching".
  const overlapPadX = 32;
  const overlapPadY = 36;
  const placed: StudioNode[] = [...pinned];
  const result = new Map<string, StudioNode>();

  for (const n of movable) {
    const size = estimateNodeSize(n);
    let pos = posMap.get(n.id) ?? n.position;
    for (let attempt = 0; attempt < 200; attempt++) {
      const clash = placed.some((o) => {
        const os = estimateNodeSize(o);
        return (
          pos.x < o.position.x + os.width + overlapPadX &&
          pos.x + size.width + overlapPadX > o.position.x &&
          pos.y < o.position.y + os.height + overlapPadY &&
          pos.y + size.height + overlapPadY > o.position.y
        );
      });
      if (!clash) break;
      pos = { x: pos.x, y: pos.y + size.height + ROW_GAP_Y };
    }
    const resolved = { ...n, position: pos };
    placed.push(resolved);
    result.set(n.id, resolved);
  }

  return nodes.map((n) => result.get(n.id) ?? n);
}

/**
 * Finds a clean non-overlapping coordinate near an anchor node (used when Chat Architect spawns nodes).
 * `side: 'left'` places upstream Context/Craft nodes cleanly to the left of the Chat node;
 * `side: 'right'` places downstream Execution/Output nodes cleanly to the right.
 */
export function findNonOverlappingPosition(
  existingNodes: StudioNode[],
  anchor: StudioNode,
  side: 'left' | 'right',
  newWidth = DEFAULT_NODE_WIDTH,
  newHeight = 460
): { x: number; y: number } {
  const anchorSize = estimateNodeSize(anchor);
  const baseX =
    side === 'left'
      ? Math.max(40, anchor.position.x - newWidth - COLUMN_GAP_X)
      : anchor.position.x + anchorSize.width + COLUMN_GAP_X;

  const overlapsAny = (x: number, y: number): boolean => {
    for (const other of existingNodes) {
      const sz = estimateNodeSize(other);
      const padX = 32;
      const padY = 36;
      const hitX = x < other.position.x + sz.width + padX && x + newWidth + padX > other.position.x;
      const hitY = y < other.position.y + sz.height + padY && y + newHeight + padY > other.position.y;
      if (hitX && hitY) return true;
    }
    return false;
  };

  // Try stacking cleanly in the preferred column first, then shift horizontally if needed
  for (let colOffset = 0; colOffset < 5; colOffset++) {
    const candidateX =
      side === 'left'
        ? Math.max(40, baseX - colOffset * (newWidth + COLUMN_GAP_X))
        : baseX + colOffset * (newWidth + COLUMN_GAP_X);

    for (let row = 0; row < 12; row++) {
      const candidateY = Math.max(START_Y, anchor.position.y + row * (newHeight + ROW_GAP_Y));
      if (!overlapsAny(candidateX, candidateY)) {
        return { x: Math.round(candidateX), y: Math.round(candidateY) };
      }
    }
  }

  return { x: Math.round(baseX), y: Math.round(anchor.position.y + existingNodes.length * 60) };
}

/**
 * Utility used in tests to confirm zero bounding-box overlaps across a set of nodes.
 */
export function detectNodeOverlaps(nodes: StudioNode[]): Array<[string, string]> {
  const hits: Array<[string, string]> = [];
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    const sa = estimateNodeSize(a);
    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j];
      const sb = estimateNodeSize(b);
      const overlapX = a.position.x < b.position.x + sb.width && a.position.x + sa.width > b.position.x;
      const overlapY = a.position.y < b.position.y + sb.height && a.position.y + sa.height > b.position.y;
      if (overlapX && overlapY) {
        hits.push([a.id, b.id]);
      }
    }
  }
  return hits;
}
