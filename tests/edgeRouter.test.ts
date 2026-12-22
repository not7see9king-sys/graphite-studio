import { describe, expect, it } from 'vitest';
import {
  hSegHitsRect,
  routeAllEdges,
  vSegHitsRect,
  type EdgeEndpointSpec,
  type NodeRect,
} from '@/engine/edgeRouter';
import { estimateNodeSize, layoutNodesNoOverlap } from '@/engine/layoutGraph';
import type { StudioEdge, StudioNode } from '@/engine/types';
import { NODE_REGISTRY } from '@/nodes/registry';
import { ALL_PRESETS } from '@/presets';

function buildPresetGeometry(preset: (typeof ALL_PRESETS)[number]) {
  const rawNodes: StudioNode[] = preset.nodes.map((n) => ({
    id: n.id,
    type: 'proseNode',
    position: { ...n.position },
    data: {
      nodeType: n.nodeType,
      title: n.title,
      fields: { ...NODE_REGISTRY[n.nodeType].defaultFields, ...n.fields },
    },
  }));
  const edges: StudioEdge[] = preset.edges.map((e) => ({
    id: e.id,
    source: e.source,
    sourceHandle: e.sourceHandle,
    target: e.target,
    targetHandle: e.targetHandle,
    data: { portType: e.portType },
  }));
  const nodes = layoutNodesNoOverlap(rawNodes, edges);
  const rects: NodeRect[] = nodes.map((n) => {
    const sz = estimateNodeSize(n);
    return { id: n.id, x: n.position.x, y: n.position.y, width: sz.width, height: sz.height };
  });
  const rectMap = new Map(rects.map((r) => [r.id, r]));
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  const specs: EdgeEndpointSpec[] = edges.map((e) => {
    const srcRect = rectMap.get(e.source)!;
    const tgtRect = rectMap.get(e.target)!;
    const srcIdx = Math.max(0, NODE_REGISTRY[nodeMap.get(e.source)!.data.nodeType].outputs.findIndex((p) => p.id === e.sourceHandle));
    const tgtIdx = Math.max(0, NODE_REGISTRY[nodeMap.get(e.target)!.data.nodeType].inputs.findIndex((p) => p.id === e.targetHandle));
    return {
      id: e.id,
      source: e.source,
      sourceHandle: e.sourceHandle,
      target: e.target,
      targetHandle: e.targetHandle,
      sourceX: srcRect.x + srcRect.width,
      sourceY: srcRect.y + 104 + srcIdx * 26,
      targetX: tgtRect.x,
      targetY: tgtRect.y + 104 + tgtIdx * 26,
    };
  });

  return { rects, specs };
}

describe('Obstacle-Avoiding Parallel Edge Router', () => {
  it('routes every wire across all 26 presets without passing through any node or overlapping another wire', () => {
    for (const preset of ALL_PRESETS) {
      const { rects, specs } = buildPresetGeometry(preset);
      const routed = routeAllEdges(rects, specs);

      expect(routed.size).toBe(specs.length);

      const allH: Array<{ edgeId: string; y: number; x1: number; x2: number }> = [];
      const allV: Array<{ edgeId: string; x: number; y1: number; y2: number }> = [];

      for (const spec of specs) {
        const res = routed.get(spec.id)!;
        expect(res.svgPath.startsWith('M ')).toBe(true);
        expect(res.points.length).toBeGreaterThanOrEqual(2);

        // Inspect all interior orthogonal segments (indices 1 .. points.length - 3)
        for (let i = 1; i < res.points.length - 2; i++) {
          const a = res.points[i];
          const b = res.points[i + 1];
          const isH = Math.abs(a.y - b.y) < 0.5 && Math.abs(a.x - b.x) >= 1;
          const isV = Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) >= 1;

          for (const rect of rects) {
            if (isH) {
              expect(
                hSegHitsRect(a.y, a.x, b.x, rect, 0),
                `Preset ${preset.id} edge ${spec.id} horizontal segment crossed node ${rect.id}`
              ).toBe(false);
            }
            if (isV) {
              expect(
                vSegHitsRect(a.x, a.y, b.y, rect, 0),
                `Preset ${preset.id} edge ${spec.id} vertical segment crossed node ${rect.id}`
              ).toBe(false);
            }
          }

          if (isH) allH.push({ edgeId: spec.id, y: a.y, x1: Math.min(a.x, b.x), x2: Math.max(a.x, b.x) });
          if (isV) allV.push({ edgeId: spec.id, x: a.x, y1: Math.min(a.y, b.y), y2: Math.max(a.y, b.y) });
        }
      }

      // Assert zero collinear overlaps between distinct edges (parallel wires stay separated)
      for (let i = 0; i < allH.length; i++) {
        for (let j = i + 1; j < allH.length; j++) {
          const a = allH[i];
          const b = allH[j];
          if (a.edgeId === b.edgeId) continue;
          const sameY = Math.abs(a.y - b.y) < 2;
          const overlapX = Math.max(a.x1, b.x1) < Math.min(a.x2, b.x2) - 1;
          expect(
            sameY && overlapX,
            `Preset ${preset.id}: horizontal overlap between ${a.edgeId} and ${b.edgeId} at y=${a.y}`
          ).toBe(false);
        }
      }
      for (let i = 0; i < allV.length; i++) {
        for (let j = i + 1; j < allV.length; j++) {
          const a = allV[i];
          const b = allV[j];
          if (a.edgeId === b.edgeId) continue;
          const sameX = Math.abs(a.x - b.x) < 2;
          const overlapY = Math.max(a.y1, b.y1) < Math.min(a.y2, b.y2) - 1;
          expect(
            sameX && overlapY,
            `Preset ${preset.id}: vertical overlap between ${a.edgeId} and ${b.edgeId} at x=${a.x}`
          ).toBe(false);
        }
      }
    }
  });
});
