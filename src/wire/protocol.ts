/**
 * Graphite wire v1 — the contract between the headless engine and any renderer.
 *
 * Both sides of the product speak this: the Makepad canvas (track B) and the React
 * canvas can use the same engine, and a future web build gets it for free. The engine
 * owns meaning (graph validation, DAG execution, node handlers, slop gate, exporters,
 * providers, presets, memory). The renderer owns pixels and input (positions, viewport,
 * focus, text layout).
 *
 * Framing is newline-delimited JSON on a local socket or stdio. One message per line,
 * UTF-8, no pretty printing: a partial line is a partial frame, which is what makes
 * streaming deltas cheap on both ends.
 *
 * Versioning rule: a new field goes at the end and the version stays; a removed or
 * retyped field bumps `WIRE_VERSION`. Both sides exchange `hello` and refuse to talk on
 * a version they do not implement, rather than decoding half of each other's state.
 */
import { z } from 'zod';

export const WIRE_VERSION = 1;

const NodeId = z.string().min(1);
const EdgeId = z.string().min(1);

/** A node as the engine sees it: identity and meaning, never position. */
export const WireNodeSchema = z.object({
  id: NodeId,
  type: z.string().min(1),
  title: z.string(),
  fields: z.record(z.string(), z.unknown()).default({}),
  output: z.string().nullable().default(null),
  status: z.enum(['idle', 'running', 'cached', 'done', 'blocked', 'error']).default('idle'),
  pinned: z.boolean().default(false),
  cacheHash: z.string().nullable().default(null),
});

/** Position is the renderer's authority; the engine stores it without interpreting it. */
export const WirePositionSchema = z.object({
  nodeId: NodeId,
  x: z.number(),
  y: z.number(),
});

export const WireEdgeSchema = z.object({
  id: EdgeId,
  source: NodeId,
  sourceHandle: z.string(),
  target: NodeId,
  targetHandle: z.string(),
  portType: z.string(),
});

const Hello = z.object({
  type: z.literal('hello'),
  version: z.number().int().positive(),
  role: z.enum(['engine', 'renderer']),
  capabilities: z.array(z.string()).default([]),
});

const Open = z.object({
  type: z.literal('open'),
  bundle: z.object({
    schemaVersion: z.number().int().positive(),
    projectTitle: z.string(),
    nodes: z.array(WireNodeSchema),
    edges: z.array(WireEdgeSchema),
    positions: z.array(WirePositionSchema).default([]),
  }),
});

const Patch = z.object({
  type: z.literal('patch'),
  baseRevision: z.number().int().nonnegative(),
  ops: z.array(
    z.discriminatedUnion('op', [
      z.object({ op: z.literal('addNode'), node: WireNodeSchema, position: WirePositionSchema.partial({ nodeId: true }) }),
      z.object({ op: z.literal('removeNode'), nodeId: NodeId }),
      z.object({ op: z.literal('moveNode'), position: WirePositionSchema }),
      z.object({ op: z.literal('setField'), nodeId: NodeId, key: z.string(), value: z.unknown() }),
      z.object({ op: z.literal('connect'), edge: WireEdgeSchema }),
      z.object({ op: z.literal('disconnect'), edgeId: EdgeId }),
    ])
  ),
});

const Run = z.object({
  type: z.literal('run'),
  runId: z.string().min(1),
  fromNodeId: NodeId.nullable().default(null),
  forceRerun: z.boolean().default(false),
});

const Cancel = z.object({ type: z.literal('cancel'), runId: z.string().min(1) });

const ExportRequest = z.object({
  type: z.literal('export'),
  requestId: z.string().min(1),
  kind: z.enum(['markdown', 'text', 'fountain', 'docx', 'epub', 'xlsx', 'bundle']),
  nodeId: NodeId.nullable().default(null),
});

const MemoryRequest = z.object({
  type: z.literal('memory'),
  requestId: z.string().min(1),
  action: z.enum(['read', 'write', 'search']),
  scope: z.enum(['soul', 'memory', 'user']),
  text: z.string().default(''),
});

/* ---------- engine -> renderer ---------- */

const PatchAck = z.object({
  type: z.literal('patched'),
  revision: z.number().int().nonnegative(),
  accepted: z.number().int().nonnegative(),
  rejected: z.array(z.object({ index: z.number().int(), reason: z.string() })).default([]),
});

const NodeStarted = z.object({ type: z.literal('nodeStarted'), runId: z.string(), nodeId: NodeId });
const NodeDelta = z.object({
  type: z.literal('nodeDelta'),
  runId: z.string(),
  nodeId: NodeId,
  text: z.string(),
});
const NodeDone = z.object({
  type: z.literal('nodeDone'),
  runId: z.string(),
  nodeId: NodeId,
  output: z.string(),
  cacheHash: z.string().nullable().default(null),
});
const NodeError = z.object({
  type: z.literal('nodeError'),
  runId: z.string(),
  nodeId: NodeId,
  message: z.string(),
});
const RunFinished = z.object({ type: z.literal('runFinished'), runId: z.string(), ok: z.boolean() });

const ExportResult = z.object({
  type: z.literal('exportResult'),
  requestId: z.string(),
  ok: z.boolean(),
  path: z.string().nullable().default(null),
  bytes: z.number().int().nonnegative().default(0),
  error: z.string().nullable().default(null),
});

const MemoryResult = z.object({
  type: z.literal('memoryResult'),
  requestId: z.string(),
  entries: z.array(z.string()).default([]),
});

const Fault = z.object({
  type: z.literal('fault'),
  code: z.enum(['version', 'notOpen', 'revision', 'internal']),
  message: z.string(),
});

export const WireMessageSchema = z.discriminatedUnion('type', [
  Hello,
  Open,
  Patch,
  Run,
  Cancel,
  ExportRequest,
  MemoryRequest,
  PatchAck,
  NodeStarted,
  NodeDelta,
  NodeDone,
  NodeError,
  RunFinished,
  ExportResult,
  MemoryResult,
  Fault,
]);

export type WireMessage = z.infer<typeof WireMessageSchema>;
export type WireNode = z.infer<typeof WireNodeSchema>;
export type WireEdge = z.infer<typeof WireEdgeSchema>;
export type WirePosition = z.infer<typeof WirePositionSchema>;

export class WireError extends Error {
  constructor(
    message: string,
    readonly code: 'version' | 'frame' | 'schema'
  ) {
    super(message);
    this.name = 'WireError';
  }
}

/** One message, one line. JSON.stringify never emits a raw newline. */
export function encodeFrame(message: WireMessage): string {
  return `${JSON.stringify(message)}\n`;
}

/**
 * Reassembles framed messages from arbitrarily chunked input.
 *
 * A renderer reads a socket in whatever sizes the kernel hands it, so a message can
 * arrive split mid-token. Anything that does not parse as schema-valid wire JSON is
 * refused loudly: silently dropping a frame desynchronises two processes that both
 * believe they are in sync.
 */
export class FrameDecoder {
  private buffer = '';

  push(chunk: string): WireMessage[] {
    this.buffer += chunk;
    const out: WireMessage[] = [];
    let newline = this.buffer.indexOf('\n');
    while (newline !== -1) {
      const line = this.buffer.slice(0, newline).trim();
      this.buffer = this.buffer.slice(newline + 1);
      if (line.length > 0) {
        let raw: unknown;
        try {
          raw = JSON.parse(line);
        } catch {
          throw new WireError(`Frame is not JSON: ${line.slice(0, 120)}`, 'frame');
        }
        const parsed = WireMessageSchema.safeParse(raw);
        if (!parsed.success) {
          throw new WireError(`Frame does not match wire v${WIRE_VERSION}: ${parsed.error.issues[0]?.message}`, 'schema');
        }
        out.push(parsed.data);
      }
      newline = this.buffer.indexOf('\n');
    }
    return out;
  }

  /** Bytes held back waiting for a newline. */
  get pending(): number {
    return this.buffer.length;
  }
}

/**
 * Both peers must agree before anything else is sent. An engine older than the
 * renderer refuses rather than answering a question it does not understand.
 */
export function assertCompatible(peer: WireMessage): void {
  if (peer.type !== 'hello') {
    throw new WireError('First frame must be hello.', 'version');
  }
  if (peer.version !== WIRE_VERSION) {
    throw new WireError(
      `Wire version mismatch: peer speaks v${peer.version}, this build speaks v${WIRE_VERSION}.`,
      'version'
    );
  }
}

/** Applies a patch op list to a graph, returning rejected ops instead of throwing. */
export function applyPatchOps(
  graph: { nodes: WireNode[]; edges: WireEdge[]; positions: Map<string, WirePosition> },
  ops: Extract<WireMessage, { type: 'patch' }>['ops']
): { accepted: number; rejected: Array<{ index: number; reason: string }> } {
  const rejected: Array<{ index: number; reason: string }> = [];
  let accepted = 0;

  ops.forEach((op, index) => {
    const hasNode = (id: string) => graph.nodes.some((n) => n.id === id);
    switch (op.op) {
      case 'addNode':
        if (hasNode(op.node.id)) return rejected.push({ index, reason: `node ${op.node.id} already exists` });
        graph.nodes.push(op.node);
        break;
      case 'removeNode':
        if (!hasNode(op.nodeId)) return rejected.push({ index, reason: `node ${op.nodeId} not found` });
        graph.nodes = graph.nodes.filter((n) => n.id !== op.nodeId);
        graph.edges = graph.edges.filter((e) => e.source !== op.nodeId && e.target !== op.nodeId);
        graph.positions.delete(op.nodeId);
        break;
      case 'moveNode':
        graph.positions.set(op.position.nodeId, op.position);
        break;
      case 'setField': {
        const node = graph.nodes.find((n) => n.id === op.nodeId);
        if (!node) return rejected.push({ index, reason: `node ${op.nodeId} not found` });
        node.fields = { ...node.fields, [op.key]: op.value };
        break;
      }
      case 'connect':
        if (!hasNode(op.edge.source) || !hasNode(op.edge.target)) {
          return rejected.push({ index, reason: `edge ${op.edge.id} references a missing node` });
        }
        if (graph.edges.some((e) => e.id === op.edge.id)) {
          return rejected.push({ index, reason: `edge ${op.edge.id} already exists` });
        }
        graph.edges.push(op.edge);
        break;
      case 'disconnect':
        if (!graph.edges.some((e) => e.id === op.edgeId)) {
          return rejected.push({ index, reason: `edge ${op.edgeId} not found` });
        }
        graph.edges = graph.edges.filter((e) => e.id !== op.edgeId);
        break;
    }
    accepted += 1;
  });

  return { accepted, rejected };
}
