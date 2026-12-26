import { describe, expect, it } from 'vitest';
import {
  createRouteCache,
  routeAllEdges,
  type EdgeEndpointSpec,
  type NodeRect,
} from '@/engine/edgeRouter';

/**
 * The canvas re-renders for reasons that do not move geometry: hover, streaming chat,
 * run progress, a theme swap. Each of those used to re-run the full obstacle-aware
 * routing pass. These tests pin both halves of the contract: a repeat of identical
 * input is free, and any real geometry change still recomputes.
 */

function buildGraph(nodeCount: number, edgeCount: number) {
  const rects: NodeRect[] = [];
  const cols = Math.ceil(Math.sqrt(nodeCount));
  for (let i = 0; i < nodeCount; i += 1) {
    rects.push({
      id: `n${i}`,
      x: (i % cols) * 320,
      y: Math.floor(i / cols) * 220,
      width: 280,
      height: 170,
    });
  }
  const specs: EdgeEndpointSpec[] = [];
  for (let i = 0; i < edgeCount; i += 1) {
    const a = rects[i % nodeCount];
    const b = rects[(i * 7 + 3) % nodeCount];
    specs.push({
      id: `e${i}`,
      source: a.id,
      sourceHandle: 'out-canon',
      target: b.id,
      targetHandle: 'in-canon',
      sourceX: a.x + a.width,
      sourceY: a.y + a.height / 2,
      targetX: b.x,
      targetY: b.y + b.height / 2,
    });
  }
  return { rects, specs };
}

describe('Route cache', () => {
  it('returns the identical result for identical geometry, without re-routing', () => {
    const { rects, specs } = buildGraph(100, 60);
    const cache = createRouteCache();

    const cold = cache.route(rects, specs);
    expect(cache.stats.misses).toBe(1);
    expect(cache.stats.hits).toBe(0);
    expect(cache.stats.lastMs).toBeGreaterThan(0);
    expect(cold.size).toBe(60);

    const warm = cache.route(rects, specs);
    expect(cache.stats.hits).toBe(1);
    expect(cache.stats.misses).toBe(1);
    // same instance: the caller cannot tell the pass did not happen
    expect(warm).toBe(cold);
  });

  it('keeps 30 identical re-renders cheap', () => {
    const { rects, specs } = buildGraph(100, 60);
    const cache = createRouteCache();
    cache.route(rects, specs);
    const coldMs = cache.stats.lastMs;

    const started = performance.now();
    for (let i = 0; i < 30; i += 1) cache.route(rects, specs);
    const warmTotalMs = performance.now() - started;

    expect(cache.stats.hits).toBe(30);
    // the whole point: 30 renders cost far less than one routing pass
    expect(warmTotalMs).toBeLessThan(coldMs);
  });

  it('recomputes when a node actually moves', () => {
    const { rects, specs } = buildGraph(40, 20);
    const cache = createRouteCache();
    const first = cache.route(rects, specs);

    const moved = rects.map((r) => (r.id === 'n5' ? { ...r, x: r.x + 240 } : r));
    const second = cache.route(moved, specs);
    expect(cache.stats.misses).toBe(2);
    expect(second).not.toBe(first);
  });

  it('treats sub-pixel jitter as the same geometry', () => {
    const { rects, specs } = buildGraph(20, 10);
    const cache = createRouteCache();
    cache.route(rects, specs);

    const jittered = rects.map((r) => ({ ...r, x: r.x + 0.4, y: r.y - 0.3 }));
    const again = cache.route(jittered, specs);
    expect(cache.stats.hits).toBe(1);
    expect(cache.stats.misses).toBe(1);
    expect(again.size).toBe(10);
  });

  it('recomputes when a wire is added or rewired', () => {
    const { rects, specs } = buildGraph(20, 10);
    const cache = createRouteCache();
    cache.route(rects, specs);

    cache.route(rects, [...specs, { ...specs[0], id: 'e-extra' }]);
    expect(cache.stats.misses).toBe(2);

    const rewired = specs.map((s) => (s.id === 'e0' ? { ...s, target: 'n9' } : s));
    cache.route(rects, rewired);
    expect(cache.stats.misses).toBe(3);
  });

  it('clear() forgets the memo', () => {
    const { rects, specs } = buildGraph(10, 5);
    const cache = createRouteCache();
    cache.route(rects, specs);
    cache.clear();
    cache.route(rects, specs);
    expect(cache.stats.misses).toBe(2);
  });

  it('does not change what the uncached pass produces', () => {
    const { rects, specs } = buildGraph(50, 30);
    const cache = createRouteCache();
    const cached = cache.route(rects, specs);
    const direct = routeAllEdges(rects, specs);

    expect([...cached.keys()].sort()).toEqual([...direct.keys()].sort());
    for (const [id, route] of direct) {
      expect(cached.get(id)?.svgPath).toBe(route.svgPath);
    }
  });
});
