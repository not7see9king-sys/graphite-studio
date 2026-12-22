import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { topologicalSort } from '@/engine/dagRunner';
import { isPortCompatible } from '@/engine/portRules';
import type { StudioEdge, StudioNode } from '@/engine/types';
import { NODE_REGISTRY } from '@/nodes/registry';
import { PresetDefinitionSchema } from '@/presets/schema';

function collectPresetFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectPresetFiles(full));
    else if (entry.name.endsWith('.json')) out.push(full);
  }
  return out.sort();
}

describe('All 26 Pre-Wired Presets Integrity Suite', () => {
  const presetFiles = collectPresetFiles(path.resolve(__dirname, '../src/presets'));

  it('contains at least 26 preset JSON files', () => {
    expect(presetFiles.length).toBeGreaterThanOrEqual(26);
  });

  for (const filePath of presetFiles) {
    const relName = path.relative(path.resolve(__dirname, '../src/presets'), filePath);
    it(`validates schema, port types, and acyclic wiring for ${relName}`, () => {
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      const preset = PresetDefinitionSchema.parse(raw);

      const nodeMap = new Map(preset.nodes.map((n) => [n.id, n]));
      expect(nodeMap.size).toBe(preset.nodes.length);

      for (const edge of preset.edges) {
        const src = nodeMap.get(edge.source);
        const tgt = nodeMap.get(edge.target);
        expect(src, `Missing source node ${edge.source}`).toBeDefined();
        expect(tgt, `Missing target node ${edge.target}`).toBeDefined();

        const srcDef = NODE_REGISTRY[src!.nodeType];
        const tgtDef = NODE_REGISTRY[tgt!.nodeType];
        const srcPort = srcDef.outputs.find((p) => p.id === edge.sourceHandle);
        const tgtPort = tgtDef.inputs.find((p) => p.id === edge.targetHandle);

        expect(srcPort, `Invalid sourceHandle ${edge.sourceHandle} on ${src!.nodeType}`).toBeDefined();
        expect(tgtPort, `Invalid targetHandle ${edge.targetHandle} on ${tgt!.nodeType}`).toBeDefined();
        expect(isPortCompatible(srcPort!.type, tgtPort!.type)).toBe(true);
      }

      // Assert DAG has zero cycles
      const studioNodes: StudioNode[] = preset.nodes.map((n) => ({
        id: n.id,
        type: 'proseNode',
        position: n.position,
        data: { nodeType: n.nodeType, title: n.title, fields: n.fields },
      }));
      const studioEdges: StudioEdge[] = preset.edges.map((e) => ({
        id: e.id,
        source: e.source,
        sourceHandle: e.sourceHandle,
        target: e.target,
        targetHandle: e.targetHandle,
        data: { portType: e.portType },
      }));
      expect(() => topologicalSort(studioNodes, studioEdges)).not.toThrow();
    });
  }
});
