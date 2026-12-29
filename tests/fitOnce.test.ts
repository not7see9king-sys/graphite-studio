import { describe, expect, it } from 'vitest';
import { boundsOfRects, MAX_FIT_ATTEMPTS, nextFitAttempt, planFit, viewportUnchanged } from '@/canvas/fitOnce';

/**
 * The canvas fits its viewport exactly once per graph.
 *
 * The previous version re-queued fitView on every animation frame until it reported success.
 * xyflow's fitView is a QUEUE, not a call: each attempt recomputes bounds, and with
 * onlyRenderVisibleElements culling cards the bounds differ between attempts, so the loop never
 * converged. Measured on the desktop build: the viewport alternated between zoom 0.283908 and
 * 0.291196 ten times in 3.5 s after a load, and a drag started in that window was carried by
 * the viewport moving under the cursor.
 *
 * These are the rules that replaced the loop. They are pure so this suite (node env, no React
 * Flow, no DOM) can hold the behaviour.
 */
describe('planFit', () => {
  const ready = { paneMeasured: true, nodeCount: 9, signature: 'preset-1:voice', lastFitted: null as string | null };

  it('fits an initialized graph that has never been fitted', () => {
    expect(planFit(ready)).toBe('fit');
  });

  it('never fits twice for the same graph signature', () => {
    expect(planFit({ ...ready, lastFitted: 'preset-1:voice' })).toBe('skip');
  });

  it('fits again when the signature changes (preset load, undo, new first node)', () => {
    expect(planFit({ ...ready, lastFitted: 'preset-1:voice', signature: 'preset-2:world' })).toBe('fit');
  });

  it('refuses to fit while the pane has no box to fit into', () => {
    expect(planFit({ ...ready, paneMeasured: false })).toBe('skip');
  });

  it('does nothing on an empty canvas', () => {
    expect(planFit({ ...ready, nodeCount: 0 })).toBe('skip');
  });
});

describe('viewportUnchanged', () => {
  it('is true for an identical viewport: the only case where a silent retry is safe', () => {
    expect(viewportUnchanged({ x: 0, y: 0, zoom: 1 }, { x: 0, y: 0, zoom: 1 })).toBe(true);
  });

  it('is false once the fit moved anything, so a landed fit is never re-fitted', () => {
    expect(viewportUnchanged({ x: 0, y: 0, zoom: 1 }, { x: 382.7, y: 45.4, zoom: 0.284 })).toBe(false);
    expect(viewportUnchanged({ x: 10, y: 10, zoom: 1 }, { x: 10, y: 10, zoom: 0.95 })).toBe(false);
  });

  it('is false after a writer panned, so the retry never fights them', () => {
    expect(viewportUnchanged({ x: 0, y: 0, zoom: 1 }, { x: 0.5, y: 0, zoom: 1 })).toBe(false);
  });

  it('ignores float noise below the epsilon', () => {
    expect(viewportUnchanged({ x: 0, y: 0, zoom: 1 }, { x: 0.00001, y: -0.00001, zoom: 1.00001 })).toBe(true);
  });
});

describe('nextFitAttempt', () => {
  it('animates the first attempt', () => {
    expect(nextFitAttempt({ tries: 0, moved: false })).toBe('apply-animated');
  });

  it('retries silently after the first attempt, so two animations never run at once', () => {
    expect(nextFitAttempt({ tries: 1, moved: false })).toBe('apply-silent');
    expect(nextFitAttempt({ tries: 4, moved: false })).toBe('apply-silent');
  });

  it('stops the moment the viewport moves on its own: a landed fit is never re-fitted', () => {
    expect(nextFitAttempt({ tries: 0, moved: true })).toBe('stop-user-moved');
  });

  it('stops when a writer pans, rather than fitting over them', () => {
    expect(nextFitAttempt({ tries: 3, moved: true })).toBe('stop-user-moved');
  });

  it('gives up at the cap instead of spinning', () => {
    expect(nextFitAttempt({ tries: MAX_FIT_ATTEMPTS, moved: false })).toBe('stop-exhausted');
    expect(nextFitAttempt({ tries: 99, moved: false })).toBe('stop-exhausted');
  });

  it('is bounded: at most MAX_FIT_ATTEMPTS attempts for one pass', () => {
    let tries = 0;
    for (let i = 0; i < 100; i++) {
      const step = nextFitAttempt({ tries, moved: false });
      if (step === 'stop-exhausted' || step === 'stop-user-moved') break;
      tries += 1;
    }
    expect(tries).toBe(MAX_FIT_ATTEMPTS);
  });
});

describe('boundsOfRects', () => {
  it('returns null for an empty board, so the fit is skipped instead of fitting nothing', () => {
    expect(boundsOfRects([])).toBeNull();
  });

  it('covers every card, not just the ones in view', () => {
    const bounds = boundsOfRects([
      { x: 100, y: 200, width: 300, height: 400 },
      { x: 900, y: -50, width: 200, height: 100 },
      { x: 500, y: 2400, width: 320, height: 600 },
    ]);
    expect(bounds).toEqual({ x: 100, y: -50, width: 1000, height: 3050 });
  });

  it('ignores unmeasured rectangles rather than fitting a 0x0 point', () => {
    const bounds = boundsOfRects([
      { x: 0, y: 0, width: 0, height: 0 },
      { x: 40, y: 80, width: 320, height: 400 },
    ]);
    expect(bounds).toEqual({ x: 40, y: 80, width: 320, height: 400 });
  });

  it('returns null when nothing is measured yet, so the caller retries', () => {
    expect(boundsOfRects([{ x: 0, y: 0, width: 0, height: 0 }])).toBeNull();
  });
});
