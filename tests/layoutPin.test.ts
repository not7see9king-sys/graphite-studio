import { describe, expect, it } from 'vitest';
import { layoutNodesNoOverlap } from '@/engine/layoutGraph';
import type { StudioNode, StudioEdge } from '@/engine/types';

/**
 * Pinned position must survive Tidy.
 *
 * `pinned` in this codebase already meant "pin the output cache", which is why the position
 * lock is a separate flag: `layoutPinned`. These tests exist because the two are easy to
 * conflate, and because a layout function that ignores pinned nodes silently reflows the
 * one thing the user asked to keep.
 */

function node(id: string, x: number, y: number, extra: Record<string, unknown> = {}): StudioNode {
  return {
    id,
    type: 'prose',
    position: { x, y },
    data: {
      nodeType: 'worldSetting',
      title: id,
      fields: {},
      ...extra,
    },
  } as unknown as StudioNode;
}

function edge(source: string, target: string): StudioEdge {
  return {
    id: `${source}->${target}`,
    source,
    target,
    sourceHandle: 'out-prose',
    targetHandle: 'in-prose',
    type: 'prose',
    data: { portType: 'PROSE' },
  } as unknown as StudioEdge;
}

describe('layoutNodesNoOverlap with pinned positions', () => {
  it('leaves a pinned node at its exact coordinates', () => {
    const pinned = node('pinned', 1234, 567, { layoutPinned: true });
    const a = node('a', 0, 0);
    const b = node('b', 10, 10);
    const edges = [edge('a', 'b')];

    const out = layoutNodesNoOverlap([pinned, a, b], edges, new Set(['pinned']));
    const after = out.find((n) => n.id === 'pinned')!;

    expect(after.position).toEqual({ x: 1234, y: 567 });
  });

  it('still moves unpinned nodes', () => {
    const pinned = node('pinned', 4000, 4000, { layoutPinned: true });
    const a = node('a', 0, 0);
    const b = node('b', 5, 5);

    const out = layoutNodesNoOverlap([pinned, a, b], [edge('a', 'b')], new Set(['pinned']));
    const a2 = out.find((n) => n.id === 'a')!;
    const b2 = out.find((n) => n.id === 'b')!;

    expect(a2.position.x).not.toBe(0);
    expect(b2.position.x).toBeGreaterThan(a2.position.x);
  });

  it('does not drop unpinned nodes onto a pinned one', () => {
    // Pinned node sits exactly where the flow would put the first column.
    const pinned = node('pinned', 0, 0, { layoutPinned: true });
    const a = node('a', 0, 0);
    const b = node('b', 0, 0);

    const out = layoutNodesNoOverlap([pinned, a, b], [edge('a', 'b')], new Set(['pinned']));
    const p = out.find((n) => n.id === 'pinned')!;
    const a2 = out.find((n) => n.id === 'a')!;

    const overlaps =
      a2.position.x < p.position.x + 300 &&
      a2.position.x + 300 > p.position.x &&
      a2.position.y < p.position.y + 300 &&
      a2.position.y + 300 > p.position.y;
    expect(overlaps).toBe(false);
  });

  it('changes nothing when every node is pinned', () => {
    const nodes = [
      node('a', 11, 22, { layoutPinned: true }),
      node('b', 33, 44, { layoutPinned: true }),
    ];
    const out = layoutNodesNoOverlap(nodes, [edge('a', 'b')], new Set(['a', 'b']));
    expect(out.map((n) => n.position)).toEqual([
      { x: 11, y: 22 },
      { x: 33, y: 44 },
    ]);
  });

  it('behaves exactly as before when nothing is pinned', () => {
    const nodes = [node('a', 0, 0), node('b', 0, 0)];
    const withArgument = layoutNodesNoOverlap(nodes, [edge('a', 'b')], new Set());
    const withoutArgument = layoutNodesNoOverlap(nodes, [edge('a', 'b')]);
    expect(withArgument).toEqual(withoutArgument);
  });
});
