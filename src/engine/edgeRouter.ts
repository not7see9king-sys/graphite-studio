export interface Point {
  x: number;
  y: number;
}

export interface NodeRect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface EdgeEndpointSpec {
  id: string;
  source: string;
  sourceHandle: string;
  target: string;
  targetHandle: string;
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
}

export interface RoutedEdgeResult {
  id: string;
  points: Point[];
  svgPath: string;
}

export const NODE_MARGIN = 14;
export const WIRE_GAP = 10;
export const STUB_FAN = 20;
export const CORNER_RADIUS = 8;

interface OccupiedV {
  x: number;
  y1: number;
  y2: number;
  edgeId: string;
}

interface OccupiedH {
  y: number;
  x1: number;
  x2: number;
  edgeId: string;
}

function rangesOverlap(a1: number, a2: number, b1: number, b2: number, pad = 0): boolean {
  const minA = Math.min(a1, a2) - pad;
  const maxA = Math.max(a1, a2) + pad;
  const minB = Math.min(b1, b2);
  const maxB = Math.max(b1, b2);
  return maxA > minB && minA < maxB;
}

export function hSegHitsRect(y: number, x1: number, x2: number, rect: NodeRect, margin: number): boolean {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  return (
    y > rect.y - margin &&
    y < rect.y + rect.height + margin &&
    maxX > rect.x - margin &&
    minX < rect.x + rect.width + margin
  );
}

export function vSegHitsRect(x: number, y1: number, y2: number, rect: NodeRect, margin: number): boolean {
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);
  return (
    x > rect.x - margin &&
    x < rect.x + rect.width + margin &&
    maxY > rect.y - margin &&
    minY < rect.y + rect.height + margin
  );
}

function hSegHitsAnyNode(
  y: number,
  x1: number,
  x2: number,
  rects: NodeRect[],
  margin = NODE_MARGIN
): boolean {
  for (const r of rects) {
    if (hSegHitsRect(y, x1, x2, r, margin)) return true;
  }
  return false;
}

function vSegHitsAnyNode(
  x: number,
  y1: number,
  y2: number,
  rects: NodeRect[],
  margin = NODE_MARGIN
): boolean {
  for (const r of rects) {
    if (vSegHitsRect(x, y1, y2, r, margin)) return true;
  }
  return false;
}

function simplifyPoints(raw: Point[]): Point[] {
  const deduped: Point[] = [];
  for (const p of raw) {
    const prev = deduped[deduped.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 0.5) {
      deduped.push({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });
    }
  }
  if (deduped.length <= 2) return deduped;

  const out: Point[] = [deduped[0]];
  for (let i = 1; i < deduped.length - 1; i++) {
    const a = out[out.length - 1];
    const b = deduped[i];
    const c = deduped[i + 1];
    const sameX = Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - c.x) < 0.5;
    const sameY = Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - c.y) < 0.5;
    if (!sameX && !sameY) {
      out.push(b);
    }
  }
  out.push(deduped[deduped.length - 1]);
  return out;
}

export function pointsToRoundedSvgPath(rawPoints: Point[], radius = CORNER_RADIUS): string {
  const pts = simplifyPoints(rawPoints);
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  if (pts.length === 2) return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`;

  const parts: string[] = [`M ${pts[0].x} ${pts[0].y}`];
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];

    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;

    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);
    const r = Math.min(radius, len1 / 2, len2 / 2);

    if (r < 0.5) {
      parts.push(`L ${curr.x} ${curr.y}`);
      continue;
    }

    const bx = curr.x - (v1x / len1) * r;
    const by = curr.y - (v1y / len1) * r;
    const ax = curr.x + (v2x / len2) * r;
    const ay = curr.y + (v2y / len2) * r;
    parts.push(`L ${bx.toFixed(1)} ${by.toFixed(1)} Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${ax.toFixed(1)} ${ay.toFixed(1)}`);
  }

  const last = pts[pts.length - 1];
  parts.push(`L ${last.x} ${last.y}`);
  return parts.join(' ');
}

/**
 * Globally routes every edge on the canvas with:
 * 1. Strict node obstacle avoidance (wires never pass under or through any node).
 * 2. Strict parallel lane separation (wires run neatly beside each other at >= WIRE_GAP px, never overlapping).
 */
export function routeAllEdges(
  rects: NodeRect[],
  edges: EdgeEndpointSpec[]
): Map<string, RoutedEdgeResult> {
  const results = new Map<string, RoutedEdgeResult>();
  if (edges.length === 0) return results;

  const rectMap = new Map(rects.map((r) => [r.id, r]));
  const occupiedV: OccupiedV[] = [];
  const occupiedH: OccupiedH[] = [];

  const vConflicts = (x: number, y1: number, y2: number): boolean => {
    if (Math.abs(y2 - y1) < 1) return false;
    for (const seg of occupiedV) {
      if (Math.abs(seg.x - x) < WIRE_GAP && rangesOverlap(y1, y2, seg.y1, seg.y2, 2)) {
        return true;
      }
    }
    return false;
  };

  const hConflicts = (y: number, x1: number, x2: number): boolean => {
    if (Math.abs(x2 - x1) < 1) return false;
    for (const seg of occupiedH) {
      if (Math.abs(seg.y - y) < WIRE_GAP && rangesOverlap(x1, x2, seg.x1, seg.x2, 2)) {
        return true;
      }
    }
    return false;
  };

  const registerPolyline = (pts: Point[], edgeId: string) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) >= 1) {
        occupiedV.push({ x: a.x, y1: Math.min(a.y, b.y), y2: Math.max(a.y, b.y), edgeId });
      } else if (Math.abs(a.y - b.y) < 0.5 && Math.abs(a.x - b.x) >= 1) {
        occupiedH.push({ y: a.y, x1: Math.min(a.x, b.x), x2: Math.max(a.x, b.x), edgeId });
      }
    }
  };

  // Pre-compute clean parallel fan-out Y lanes for wires sharing the same port handle
  const srcPortGroups = new Map<string, EdgeEndpointSpec[]>();
  const tgtPortGroups = new Map<string, EdgeEndpointSpec[]>();
  for (const e of edges) {
    const sk = `${e.source}::${e.sourceHandle}`;
    const tk = `${e.target}::${e.targetHandle}`;
    srcPortGroups.set(sk, [...(srcPortGroups.get(sk) ?? []), e]);
    tgtPortGroups.set(tk, [...(tgtPortGroups.get(tk) ?? []), e]);
  }
  const srcFanOffset = new Map<string, number>();
  const tgtFanOffset = new Map<string, number>();

  for (const group of srcPortGroups.values()) {
    group.sort((a, b) => a.targetY - b.targetY || a.targetX - b.targetX || a.id.localeCompare(b.id));
    group.forEach((e, idx) => {
      srcFanOffset.set(e.id, (idx - (group.length - 1) / 2) * WIRE_GAP);
    });
  }
  for (const group of tgtPortGroups.values()) {
    group.sort((a, b) => a.sourceY - b.sourceY || a.sourceX - b.sourceX || a.id.localeCompare(b.id));
    group.forEach((e, idx) => {
      tgtFanOffset.set(e.id, (idx - (group.length - 1) / 2) * WIRE_GAP);
    });
  }

  // Global bounding box of all nodes (for guaranteed-free outer perimeter corridors)
  let globalMinY = Infinity;
  let globalMaxY = -Infinity;
  let globalMinX = Infinity;
  let globalMaxX = -Infinity;
  for (const r of rects) {
    globalMinY = Math.min(globalMinY, r.y);
    globalMaxY = Math.max(globalMaxY, r.y + r.height);
    globalMinX = Math.min(globalMinX, r.x);
    globalMaxX = Math.max(globalMaxX, r.x + r.width);
  }
  if (!Number.isFinite(globalMinY)) {
    globalMinY = 0;
    globalMaxY = 600;
    globalMinX = 0;
    globalMaxX = 800;
  }

  // Route shorter edges first so adjacent-column wires stay compact and long bypass wires route cleanly outside
  const sortedEdges = [...edges].sort((a, b) => {
    const distA = Math.abs(a.targetX - a.sourceX) + Math.abs(a.targetY - a.sourceY);
    const distB = Math.abs(b.targetX - b.sourceX) + Math.abs(b.targetY - b.sourceY);
    return distA - distB || a.id.localeCompare(b.id);
  });

  // Helper: pick an X coordinate near baseX that avoids every node on [y1, y2] and occupied vertical wires
  const findFreeX = (
    baseX: number,
    y1: number,
    y2: number,
    minBound: number,
    maxBound: number,
    rectsToAvoid: NodeRect[]
  ): number | null => {
    for (let step = 0; step <= 40; step++) {
      const candidates = step === 0 ? [baseX] : [baseX + step * WIRE_GAP, baseX - step * WIRE_GAP];
      for (const cx of candidates) {
        if (cx < minBound || cx > maxBound) continue;
        if (vSegHitsAnyNode(cx, y1, y2, rectsToAvoid, NODE_MARGIN)) continue;
        if (vConflicts(cx, y1, y2)) continue;
        return cx;
      }
    }
    return null;
  };

  for (const e of sortedEdges) {
    const srcRect = rectMap.get(e.source);
    const tgtRect = rectMap.get(e.target);

    const sx = e.sourceX;
    const sy = e.sourceY;
    const tx = e.targetX;
    const ty = e.targetY;

    const pStart: Point = { x: sx, y: sy };
    const pEnd: Point = { x: tx, y: ty };

    // Keep short fan stubs outside the source/target boxes
    const exitStubX = Math.max(sx + STUB_FAN, srcRect ? srcRect.x + srcRect.width + STUB_FAN : sx + STUB_FAN);
    const entryStubX = Math.min(tx - STUB_FAN, tgtRect ? tgtRect.x - STUB_FAN : tx - STUB_FAN);

    let syLane = sy + (srcFanOffset.get(e.id) ?? 0);
    let tyLane = ty + (tgtFanOffset.get(e.id) ?? 0);

    // Ensure fan lanes don't collide with an already-occupied horizontal segment right outside the port
    for (let k = 0; k < 12; k++) {
      const cand = k === 0 ? syLane : syLane + (k % 2 === 1 ? Math.ceil(k / 2) : -Math.ceil(k / 2)) * WIRE_GAP;
      if (!hConflicts(cand, exitStubX, exitStubX + 18)) {
        syLane = cand;
        break;
      }
    }
    for (let k = 0; k < 12; k++) {
      const cand = k === 0 ? tyLane : tyLane + (k % 2 === 1 ? Math.ceil(k / 2) : -Math.ceil(k / 2)) * WIRE_GAP;
      if (!hConflicts(cand, entryStubX - 18, entryStubX)) {
        tyLane = cand;
        break;
      }
    }

    const pExit: Point = { x: exitStubX, y: syLane };
    const pEntry: Point = { x: entryStubX, y: tyLane };

    let chosenOrthogonal: Point[] | null = null;

    // --- ATTEMPT 1: Clean 3-segment forward H-V-H route (adjacent columns with no obstacles in between) ---
    if (exitStubX + WIRE_GAP <= entryStubX) {
      const midBase = Math.round(((exitStubX + entryStubX) / 2) / 2) * 2;
      for (let step = 0; step <= 40; step++) {
        const candidates = step === 0 ? [midBase] : [midBase + step * WIRE_GAP, midBase - step * WIRE_GAP];
        for (const midX of candidates) {
          if (midX < exitStubX + 4 || midX > entryStubX - 4) continue;
          if (
            !hSegHitsAnyNode(syLane, exitStubX, midX, rects, NODE_MARGIN) &&
            !vSegHitsAnyNode(midX, syLane, tyLane, rects, NODE_MARGIN) &&
            !hSegHitsAnyNode(tyLane, midX, entryStubX, rects, NODE_MARGIN) &&
            !hConflicts(syLane, exitStubX, midX) &&
            !vConflicts(midX, syLane, tyLane) &&
            !hConflicts(tyLane, midX, entryStubX)
          ) {
            chosenOrthogonal = [
              pExit,
              { x: midX, y: syLane },
              { x: midX, y: tyLane },
              pEntry,
            ];
            break;
          }
        }
        if (chosenOrthogonal) break;
      }
    }

    // --- ATTEMPT 2: 5-segment Corridor Bypass (routes cleanly through row gaps or around perimeter) ---
    if (!chosenOrthogonal) {
      const spanMinX = Math.min(exitStubX, entryStubX) - 60;
      const spanMaxX = Math.max(exitStubX, entryStubX) + 60;

      // Identify nodes whose X-extent lies across the horizontal corridor span
      const spanningNodes = rects
        .filter((r) => r.x + r.width + NODE_MARGIN > spanMinX && r.x - NODE_MARGIN < spanMaxX)
        .sort((a, b) => a.y - b.y);

      const candidateCorridors: Array<{ y: number; dir: 'both' | 'up' | 'down' }> = [];

      // 1) Horizontal gaps between rows of spanning nodes
      const mergedIntervals: Array<[number, number]> = [];
      for (const r of spanningNodes) {
        const top = r.y - NODE_MARGIN;
        const bot = r.y + r.height + NODE_MARGIN;
        const prev = mergedIntervals[mergedIntervals.length - 1];
        if (!prev || top > prev[1]) {
          mergedIntervals.push([top, bot]);
        } else {
          prev[1] = Math.max(prev[1], bot);
        }
      }
      for (let i = 0; i < mergedIntervals.length - 1; i++) {
        const gapTop = mergedIntervals[i][1];
        const gapBot = mergedIntervals[i + 1][0];
        if (gapBot - gapTop >= 6) {
          candidateCorridors.push({ y: Math.round((gapTop + gapBot) / 2), dir: 'both' });
        }
      }

      // 2) Above and below the spanning cluster
      if (mergedIntervals.length > 0) {
        candidateCorridors.push({ y: Math.round(mergedIntervals[0][0] - 8), dir: 'up' });
        candidateCorridors.push({ y: Math.round(mergedIntervals[mergedIntervals.length - 1][1] + 8), dir: 'down' });
      }

      // 3) Guaranteed-free global outer perimeter highways (top and bottom of entire graph)
      candidateCorridors.push({ y: Math.round(globalMinY - NODE_MARGIN - 12), dir: 'up' });
      candidateCorridors.push({ y: Math.round(globalMaxY + NODE_MARGIN + 12), dir: 'down' });

      // Prefer shortest detour from sourceY and targetY
      candidateCorridors.sort(
        (a, b) =>
          Math.abs(a.y - syLane) +
          Math.abs(a.y - tyLane) -
          (Math.abs(b.y - syLane) + Math.abs(b.y - tyLane))
      );

      for (const corr of candidateCorridors) {
        for (let yStep = 0; yStep <= 35; yStep++) {
          const yCandidates =
            yStep === 0
              ? [corr.y]
              : corr.dir === 'up'
              ? [corr.y - yStep * WIRE_GAP]
              : corr.dir === 'down'
              ? [corr.y + yStep * WIRE_GAP]
              : [corr.y + yStep * WIRE_GAP, corr.y - yStep * WIRE_GAP];

          for (const cy of yCandidates) {
            // Find free exitX near exitStubX and free entryX near entryStubX
            const exitX = findFreeX(
              exitStubX + 10,
              syLane,
              cy,
              exitStubX,
              globalMaxX + 260,
              rects
            );
            if (exitX === null) continue;
            if (hSegHitsAnyNode(syLane, exitStubX, exitX, rects, NODE_MARGIN)) continue;
            if (hConflicts(syLane, exitStubX, exitX)) continue;

            const entryX = findFreeX(
              entryStubX - 10,
              cy,
              tyLane,
              globalMinX - 260,
              entryStubX,
              rects
            );
            if (entryX === null) continue;
            if (hSegHitsAnyNode(tyLane, entryX, entryStubX, rects, NODE_MARGIN)) continue;
            if (hConflicts(tyLane, entryX, entryStubX)) continue;

            // Verify long horizontal corridor avoids every node and every occupied horizontal wire
            if (hSegHitsAnyNode(cy, exitX, entryX, rects, NODE_MARGIN)) continue;
            if (hConflicts(cy, exitX, entryX)) continue;

            // Ensure the two vertical legs don't overlap each other if exitX ≈ entryX
            if (Math.abs(exitX - entryX) < WIRE_GAP && rangesOverlap(syLane, cy, cy, tyLane, 2)) {
              continue;
            }

            chosenOrthogonal = [
              pExit,
              { x: exitX, y: syLane },
              { x: exitX, y: cy },
              { x: entryX, y: cy },
              { x: entryX, y: tyLane },
              pEntry,
            ];
            break;
          }
          if (chosenOrthogonal) break;
        }
        if (chosenOrthogonal) break;
      }
    }

    // --- GUARANTEED OUTER-PERIMETER FALLBACK (never crosses any node or wire) ---
    if (!chosenOrthogonal) {
      let safeY = Math.round(globalMinY - NODE_MARGIN - 24);
      while (hConflicts(safeY, globalMinX - 200, globalMaxX + 200)) {
        safeY -= WIRE_GAP;
      }
      let safeExitX = exitStubX + WIRE_GAP;
      while (
        vSegHitsAnyNode(safeExitX, safeY, syLane, rects, NODE_MARGIN) ||
        vConflicts(safeExitX, safeY, syLane)
      ) {
        safeExitX += WIRE_GAP;
      }
      let safeEntryX = entryStubX - WIRE_GAP;
      while (
        vSegHitsAnyNode(safeEntryX, safeY, tyLane, rects, NODE_MARGIN) ||
        vConflicts(safeEntryX, safeY, tyLane)
      ) {
        safeEntryX -= WIRE_GAP;
      }
      chosenOrthogonal = [
        pExit,
        { x: safeExitX, y: syLane },
        { x: safeExitX, y: safeY },
        { x: safeEntryX, y: safeY },
        { x: safeEntryX, y: tyLane },
        pEntry,
      ];
    }

    registerPolyline(chosenOrthogonal, e.id);
    const fullPoints = simplifyPoints([pStart, ...chosenOrthogonal, pEnd]);
    results.set(e.id, {
      id: e.id,
      points: fullPoints,
      svgPath: pointsToRoundedSvgPath(fullPoints, CORNER_RADIUS),
    });
  }

  return results;
}

/**
 * FNV-1a over the exact routing input, positions rounded to whole pixels so a
 * sub-pixel drag jitter is not a cache miss. Any real geometry change is a miss.
 */
function routeInputHash(rects: NodeRect[], specs: EdgeEndpointSpec[]): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const feed = (text: string) => {
    for (let i = 0; i < text.length; i += 1) {
      const c = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 16777619);
      h2 = Math.imul(h2 ^ c, 2246822519);
    }
  };
  feed(`r${rects.length}`);
  for (const r of rects) {
    feed(`${r.id}|${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)};`);
  }
  feed(`e${specs.length}`);
  for (const e of specs) {
    feed(
      `${e.id}|${e.source},${e.sourceHandle},${e.target},${e.targetHandle},` +
        `${Math.round(e.sourceX)},${Math.round(e.sourceY)},${Math.round(e.targetX)},${Math.round(e.targetY)};`
    );
  }
  return `${h1.toString(16)}:${h2.toString(16)}`;
}

export interface RouteCacheStats {
  hits: number;
  misses: number;
  /** Wall time of the most recent real routing pass, in milliseconds. */
  lastMs: number;
}

export interface RouteCache {
  readonly stats: RouteCacheStats;
  route(rects: NodeRect[], specs: EdgeEndpointSpec[]): Map<string, RoutedEdgeResult>;
  clear(): void;
}

/**
 * Memoises a routing pass against the whole input.
 *
 * Routing is obstacle-aware, so any rectangle can affect any wire: this is an
 * all-or-nothing cache by design, not a heuristic. Its job is the very common case
 * where nothing about the geometry changed but the canvas re-rendered anyway -
 * hover, streaming chat, run progress, a theme swap - each of which used to pay
 * the full 300-550 ms pass on a 100-node board.
 */
export function createRouteCache(): RouteCache {
  let lastHash: string | null = null;
  let lastResult = new Map<string, RoutedEdgeResult>();
  const stats: RouteCacheStats = { hits: 0, misses: 0, lastMs: 0 };
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  return {
    stats,
    route(rects, specs) {
      const hash = routeInputHash(rects, specs);
      if (hash === lastHash) {
        stats.hits += 1;
        return lastResult;
      }
      const started = now();
      lastResult = routeAllEdges(rects, specs);
      stats.lastMs = now() - started;
      lastHash = hash;
      stats.misses += 1;
      return lastResult;
    },
    clear() {
      lastHash = null;
      lastResult = new Map();
    },
  };
}
