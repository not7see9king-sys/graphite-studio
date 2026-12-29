import { describe, expect, it } from 'vitest';
import { DRAG_LIVE_ROUTE_CAP, planDragRoutes } from '@/canvas/dragRoutes';

/**
 * Wires must not snap the instant a card is grabbed.
 *
 * The drag path used to replace the route map with an empty one, which forced every edge onto
 * its fallback path: measured on the desktop build, 12 of 12 edge paths changed at grab and 10
 * of 12 changed again on drop. Only the wires attached to the dragged card can move, so the
 * rest must keep the path they already had.
 */
const specs = [
  { id: 'e1', source: 'voice', target: 'beats' },
  { id: 'e2', source: 'beats', target: 'neg' },
  { id: 'e3', source: 'gate', target: 'ms' },
];

describe('planDragRoutes', () => {
  it('routes everything when nothing is being dragged', () => {
    const plan = planDragRoutes(specs, []);
    expect(plan.live).toEqual(['e1', 'e2', 'e3']);
    expect(plan.stale).toEqual([]);
    expect(plan.fallback).toEqual([]);
  });

  it('re-routes only the wires attached to the dragged card', () => {
    const plan = planDragRoutes(specs, ['beats']);
    expect(plan.live).toEqual(['e1', 'e2']);
    expect(plan.stale).toEqual(['e3']);
    expect(plan.fallback).toEqual([]);
  });

  it('matches on either endpoint, so a wire is never left behind by a drag', () => {
    expect(planDragRoutes(specs, ['ms']).live).toEqual(['e3']);
    expect(planDragRoutes(specs, ['gate']).live).toEqual(['e3']);
  });

  it('handles a multi-select drag by name, not by count', () => {
    const plan = planDragRoutes(specs, ['voice', 'gate']);
    expect(plan.live).toEqual(['e1', 'e3']);
    expect(plan.stale).toEqual(['e2']);
  });

  it('falls back rather than freeze a stale path once the live cap is exceeded', () => {
    const many = Array.from({ length: DRAG_LIVE_ROUTE_CAP + 3 }, (_, i) => ({ id: `e${i}`, source: 'hub', target: `n${i}` }));
    const plan = planDragRoutes(many, ['hub']);
    expect(plan.live).toHaveLength(DRAG_LIVE_ROUTE_CAP);
    expect(plan.fallback).toHaveLength(3);
    expect(plan.stale).toHaveLength(0);
  });

  it('keeps a heavy board cheap: a dragged card over the cap costs zero route passes', () => {
    const heavy = Array.from({ length: 60 }, (_, i) => ({ id: `e${i}`, source: 'hub', target: `n${i}` }));
    const plan = planDragRoutes(heavy, ['hub'], 0);
    expect(plan.live).toHaveLength(0);
    expect(plan.fallback).toHaveLength(60);
  });
});
