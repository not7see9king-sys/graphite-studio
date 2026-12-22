import { describe, expect, it } from 'vitest';
import { WebAdapter } from '@/adapters/webAdapter';
import { runDagPipeline, topologicalSort } from '@/engine/dagRunner';
import type { StudioEdge, StudioNode } from '@/engine/types';

describe('DAG Execution Engine & Deterministic Caching', () => {
  const sampleNodes: StudioNode[] = [
    {
      id: 'voice',
      type: 'proseNode',
      position: { x: 0, y: 0 },
      data: {
        nodeType: 'voiceDna',
        title: 'Voice DNA',
        fields: { sample: 'Dusk emptied the canal bed. The gear did not turn.' },
      },
    },
    {
      id: 'gate',
      type: 'proseNode',
      position: { x: 400, y: 0 },
      data: {
        nodeType: 'slopGate',
        title: 'Slop Gate',
        fields: { threshold: 25, manualText: 'Dusk emptied the canal bed. The gear did not turn.' },
      },
    },
    {
      id: 'ms',
      type: 'proseNode',
      position: { x: 800, y: 0 },
      data: {
        nodeType: 'manuscriptStudio',
        title: 'Manuscript',
        fields: { title: 'Test Chapter', manualDraft: '' },
      },
    },
  ];

  const sampleEdges: StudioEdge[] = [
    { id: 'e1', source: 'voice', sourceHandle: 'out-voice', target: 'gate', targetHandle: 'in-voice', data: { portType: 'VOICE' } },
    { id: 'e2', source: 'gate', sourceHandle: 'out-prose', target: 'ms', targetHandle: 'in-prose', data: { portType: 'PROSE' } },
  ];

  it('sorts DAG topologically and throws on circular edges', () => {
    expect(topologicalSort(sampleNodes, sampleEdges)).toEqual(['voice', 'gate', 'ms']);
    const cyclic = [
      ...sampleEdges,
      { id: 'e3', source: 'ms', sourceHandle: 'out-payload', target: 'voice', targetHandle: 'in-any', data: { portType: 'PAYLOAD' as const } },
    ];
    expect(() => topologicalSort(sampleNodes, cyclic)).toThrow(/Cycle detected/i);
  });

  it('executes cleanly in Zero-AI Offline mode and caches identical re-runs', async () => {
    const adapter = new WebAdapter();
    const firstRun = await runDagPipeline({
      nodes: sampleNodes,
      edges: sampleEdges,
      mode: 'architect',
      engineConfig: { provider: 'offline', baseUrl: '', model: '', temperature: 0.7, apiKeyRef: '' },
      adapter,
    });

    expect(firstRun.get('gate')?.status).toBe('done');
    expect(firstRun.get('gate')?.metrics?.passed).toBe(true);

    const nodesWithCache = sampleNodes.map((n) => ({ ...n, data: firstRun.get(n.id)! }));
    const secondRun = await runDagPipeline({
      nodes: nodesWithCache,
      edges: sampleEdges,
      mode: 'architect',
      engineConfig: { provider: 'offline', baseUrl: '', model: '', temperature: 0.7, apiKeyRef: '' },
      adapter,
    });
    expect(secondRun.get('gate')?.status).toBe('cached');
    expect(secondRun.get('ms')?.status).toBe('cached');
  });
});
