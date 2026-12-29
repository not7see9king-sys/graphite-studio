/**
 * The one-time fitView, expressed as rules instead of an effect body.
 *
 * Two failures had to be answered, and they pull in opposite directions:
 *
 * 1. Re-queueing `fitView` on every animation frame until it reported success never converged,
 *    because each attempt recomputed bounds from a different set of mounted cards while
 *    `onlyRenderVisibleElements` culls them. The viewport oscillated visibly (measured on the
 *    desktop build: ten alternations between zoom 0.2839 and 0.2912 in 3.5 s) and a drag started
 *    inside that window was carried by the viewport moving under the cursor.
 * 2. A single attempt is not enough either - the pane is not measured at first commit, so the
 *    fit is a no-op and the canvas is left at zoom 1 with the graph hanging off it (measured:
 *    same build, same board, fitted on one load and not the next).
 *
 * So: attempt, retry on a timer, and stop the moment one attempt actually applies. The graph
 * signature is only spent when a fit lands, which is what makes case 2 recoverable. Worst case is
 * MAX_FIT_ATTEMPTS (1.2 s) of trying; the first attempt is animated, every retry is silent,
 * because a second animation queued over the first is what made the canvas pulse.
 */

export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

export type FitDecision = 'skip' | 'fit';

export interface FitInput {
  /**
   * Is the canvas pane measured? NOT `useNodesInitialized`: that requires every node to be
   * measured, and `onlyRenderVisibleElements` unmounts the cards off-screen, so a canvas stuck
   * at zoom 1 reports "not initialized" forever and never fits itself out of that state.
   */
  paneMeasured: boolean;
  nodeCount: number;
  signature: string;
  lastFitted: string | null;
}

/** Exactly one fit per graph signature: no graph, no fit; already fitted, no fit. */
export function planFit(input: FitInput): FitDecision {
  if (!input.paneMeasured) return 'skip';
  if (input.nodeCount === 0) return 'skip';
  if (input.lastFitted === input.signature) return 'skip';
  return 'fit';
}

/** Hard cap on attempts, so a graph that never fits cannot spin. */
export const MAX_FIT_ATTEMPTS = 6;

export type FitAttempt = 'apply-animated' | 'apply-silent' | 'stop-user-moved' | 'stop-exhausted';

/**
 * What to do next, given how many attempts have run and whether the viewport already moved on
 * its own.
 * - moved  -> a human (or another effect) is driving the canvas: stop, never fit over them;
 * - out of attempts -> stop, leaving the viewport where it is;
 * - first attempt -> animated;
 * - later attempts -> silent, so two animations never run at once.
 */
export function nextFitAttempt(input: { tries: number; moved: boolean; max?: number }): FitAttempt {
  const max = input.max ?? MAX_FIT_ATTEMPTS;
  if (input.moved) return 'stop-user-moved';
  if (input.tries >= max) return 'stop-exhausted';
  return input.tries === 0 ? 'apply-animated' : 'apply-silent';
}

export function viewportUnchanged(before: Viewport, after: Viewport, epsilon = 1e-4): boolean {
  return (
    Math.abs(before.x - after.x) < epsilon &&
    Math.abs(before.y - after.y) < epsilon &&
    Math.abs(before.zoom - after.zoom) < epsilon
  );
}

export interface FitRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FitBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Bounds over rectangles we measured ourselves (React Flow's `measured`, else the registry's
 * estimate). The studio cannot ask xyflow to do this: `fitView` only counts nodes it considers
 * visible, and `onlyRenderVisibleElements` unmounts the rest, so the fit either no-ops on an
 * empty set or fits a couple of cards and leaves the graph hanging off the canvas.
 */
export function boundsOfRects(rects: FitRect[]): FitBounds | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let counted = 0;
  for (const rect of rects) {
    if (!(rect.width > 0) || !(rect.height > 0)) continue;
    counted += 1;
    if (rect.x < minX) minX = rect.x;
    if (rect.y < minY) minY = rect.y;
    if (rect.x + rect.width > maxX) maxX = rect.x + rect.width;
    if (rect.y + rect.height > maxY) maxY = rect.y + rect.height;
  }
  if (counted === 0) return null;
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
