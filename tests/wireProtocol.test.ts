import { describe, expect, it } from 'vitest';
import {
  FrameDecoder,
  WIRE_VERSION,
  WireError,
  applyPatchOps,
  assertCompatible,
  encodeFrame,
  type WireEdge,
  type WireMessage,
  type WireNode,
  type WirePosition,
} from '@/wire/protocol';

/**
 * The wire is the line between two processes that cannot see each other's memory.
 * These tests pin the three ways that goes wrong: a frame split across reads, a peer
 * on another version, and a patch that references things the engine does not have.
 */

function node(id: string): WireNode {
  return {
    id,
    type: 'manuscriptStudio',
    title: `Node ${id}`,
    fields: {},
    output: null,
    status: 'idle',
    pinned: false,
    cacheHash: null,
  };
}

describe('Graphite wire v1', () => {
  it('round-trips every message through the frame codec', () => {
    const messages: WireMessage[] = [
      { type: 'hello', version: WIRE_VERSION, role: 'renderer', capabilities: ['canvas', 'zen'] },
      {
        type: 'open',
        bundle: {
          schemaVersion: 1,
          projectTitle: 'Serpent Court',
          nodes: [node('n1'), node('n2')],
          edges: [],
          positions: [{ nodeId: 'n1', x: 0, y: 0 }],
        },
      },
      { type: 'run', runId: 'r1', fromNodeId: null, forceRerun: false },
      { type: 'nodeDelta', runId: 'r1', nodeId: 'n1', text: 'The verdict is read aloud' },
      { type: 'patched', revision: 4, accepted: 2, rejected: [] },
      { type: 'fault', code: 'revision', message: 'stale base' },
    ];

    const decoder = new FrameDecoder();
    const frames = messages.map(encodeFrame).join('');
    const decoded = decoder.push(frames);

    expect(decoded).toHaveLength(messages.length);
    expect(decoded[0].type).toBe('hello');
    expect(decoded[3]).toMatchObject({ type: 'nodeDelta', text: 'The verdict is read aloud' });
    expect(decoder.pending).toBe(0);
  });

  it('reassembles a message split mid-token across reads', () => {
    const frame = encodeFrame({ type: 'nodeDone', runId: 'r1', nodeId: 'n9', output: 'done', cacheHash: 'abc' });
    const decoder = new FrameDecoder();

    // split inside the JSON string, the way a socket would
    expect(decoder.push(frame.slice(0, 17))).toEqual([]);
    expect(decoder.push(frame.slice(17, 40))).toEqual([]);
    expect(decoder.pending).toBeGreaterThan(0);

    const rest = decoder.push(frame.slice(40));
    expect(rest).toHaveLength(1);
    expect(rest[0]).toMatchObject({ type: 'nodeDone', cacheHash: 'abc' });
  });

  it('decodes several frames arriving in one chunk', () => {
    const decoder = new FrameDecoder();
    const chunk = encodeFrame({ type: 'runFinished', runId: 'a', ok: true }) + encodeFrame({ type: 'runFinished', runId: 'b', ok: false });
    const out = decoder.push(chunk);
    expect(out.map((m) => (m.type === 'runFinished' ? m.ok : null))).toEqual([true, false]);
  });

  it('refuses a malformed frame instead of dropping it', () => {
    const decoder = new FrameDecoder();
    expect(() => decoder.push('{"type":"nodeDelta","runId":"r"}\n')).toThrow(WireError);
    expect(() => decoder.push('not json at all\n')).toThrow(/not JSON/);
  });

  it('refuses a peer on another version', () => {
    expect(() => assertCompatible({ type: 'hello', version: WIRE_VERSION + 1, role: 'engine', capabilities: [] })).toThrow(
      /version mismatch/
    );
    expect(() => assertCompatible({ type: 'run', runId: 'x', fromNodeId: null, forceRerun: false })).toThrow(
      /must be hello/
    );
    expect(() => assertCompatible({ type: 'hello', version: WIRE_VERSION, role: 'engine', capabilities: [] })).not.toThrow();
  });

  it('applies patch ops and reports the ones it rejected', () => {
    const graph: { nodes: WireNode[]; edges: WireEdge[]; positions: Map<string, WirePosition> } = {
      nodes: [node('n1')],
      edges: [],
      positions: new Map([['n1', { nodeId: 'n1', x: 10, y: 20 }]]),
    };

    const edge: WireEdge = {
      id: 'e1',
      source: 'n1',
      sourceHandle: 'out-prose',
      target: 'n2',
      targetHandle: 'in-prose',
      portType: 'PROSE',
    };

    const result = applyPatchOps(graph, [
      { op: 'addNode', node: node('n2'), position: { nodeId: 'n2', x: 300, y: 0 } },
      { op: 'connect', edge },
      { op: 'moveNode', position: { nodeId: 'n1', x: 44, y: 55 } },
      { op: 'setField', nodeId: 'n1', key: 'manualDraft', value: 'text' },
      { op: 'connect', edge }, // duplicate id -> rejected
      { op: 'removeNode', nodeId: 'ghost' }, // missing -> rejected
    ]);

    expect(result.accepted).toBe(4);
    expect(result.rejected.map((r) => r.index)).toEqual([4, 5]);
    expect(graph.nodes.map((n) => n.id).sort()).toEqual(['n1', 'n2']);
    expect(graph.edges).toHaveLength(1);
    expect(graph.positions.get('n1')).toMatchObject({ x: 44, y: 55 });

    // removing a node takes its wires with it, so the two sides cannot disagree
    applyPatchOps(graph, [{ op: 'removeNode', nodeId: 'n1' }]);
    expect(graph.edges).toHaveLength(0);
    expect(graph.positions.has('n1')).toBe(false);
  });
});
