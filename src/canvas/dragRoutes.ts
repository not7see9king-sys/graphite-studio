/**
 * Which wires get re-routed while a card is being dragged.
 *
 * The canvas stores an all-or-nothing route cache: any node moving invalidates every path, so
 * routing the whole board per drag frame is the A* cost that a drag cannot pay. The old answer
 * was to blank the map for the duration of the drag, which made every wire on the board snap to
 * a fallback path the instant a card was grabbed (measured: 12 of 12 paths changed at grab,
 * 10 of 12 changed again on drop).
 *
 * Only the wires attached to the dragged card actually move, so:
 *  - attached wires are re-routed live while they are few enough to afford it;
 *  - past that cap they fall back (endpoints still follow, a live path is not faked);
 *  - every other wire keeps the last full path, because nothing about it changed.
 */

export interface RouteSpecRef {
  id: string;
  source: string;
  target: string;
}

export interface DragRoutePlan {
  /** Re-route these now, from the live rectangles. */
  live: string[];
  /** Keep the last full route: neither endpoint is moving. */
  stale: string[];
  /** No route at all: let the edge draw from live handle positions. */
  fallback: string[];
}

/** Upper bound on live A* passes per drag frame. A card rarely carries more than a few wires. */
export const DRAG_LIVE_ROUTE_CAP = 12;

export function planDragRoutes(
  specs: RouteSpecRef[],
  draggingNodeIds: string[],
  maxLive: number = DRAG_LIVE_ROUTE_CAP
): DragRoutePlan {
  const plan: DragRoutePlan = { live: [], stale: [], fallback: [] };
  if (draggingNodeIds.length === 0) {
    for (const spec of specs) plan.live.push(spec.id);
    return plan;
  }
  const dragging = new Set(draggingNodeIds);
  for (const spec of specs) {
    const attached = dragging.has(spec.source) || dragging.has(spec.target);
    if (!attached) plan.stale.push(spec.id);
    else if (plan.live.length < maxLive) plan.live.push(spec.id);
    else plan.fallback.push(spec.id);
  }
  return plan;
}
