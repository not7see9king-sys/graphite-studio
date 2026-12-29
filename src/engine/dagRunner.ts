import type { PlatformAdapter } from '@/adapters/types';
import { formatScheduleBrief, loadCalendarEvents } from './calendarEngine';
import { buildEpubBytes } from './epubExporter';
import { buildLockPromptRule, extractHumanLocks, rehydrateHumanLocks } from './lockGuard';
import { resolveModelConfig } from './modelRouter';
import {
  assembleLegalDocument,
  buildFactChronology,
  extractMeetingMinutes,
  runBatchChapterAudit,
  runContractPlaybookAudit,
  runDeterministicVectorSearch,
  runKanbanBoard,
  runModelArenaComparison,
  runPiiRedaction,
  runRaidMatrix,
  runSopApprovalGate,
  verifyCitationsAndExhibits,
} from './proLegalPmEngines';
import { NODE_HANDLERS } from './handlers/registry';
import { runSlopGate } from './slopGate';
import { evaluateWritingStandards, isArtifactForm, type ArtifactForm } from './writingStandards';
import {
  buildChapterContinuityLine,
  buildStyleBlueprint,
  buildTransposerPrompts,
  extractInvariantAnchors,
  resolveAuthorProfile,
  splitBookIntoChapters,
  verifyPlotFidelity,
} from './styleTransposer';
import { enforceProseQualityFloor, normalizeStudioProseOutput, retrieveRelevantContext } from './studioHarness';
import type {
  GlobalEngineConfig,
  GraphNodeData,
  StudioEdge,
  StudioMode,
  StudioNode,
  VoiceDnaMetrics,
} from './types';
import { analyzeVoiceDna, countWords } from './voiceDnaAnalyzer';
import { reviewCode, type CodeLanguage } from './codeReview';
import type { CodeRunRequest, PageRenderMode, SculptOp } from '@/adapters/types';

export interface DagRunCallbacks {
  onNodeStart?: (nodeId: string) => void;
  onNodeStream?: (nodeId: string, accumulated: string) => void;
  onNodeComplete?: (nodeId: string, patch: Partial<GraphNodeData>) => void;
  onNodeError?: (nodeId: string, errorMessage: string) => void;
}

export interface DagRunOptions {
  nodes: StudioNode[];
  edges: StudioEdge[];
  mode: StudioMode;
  engineConfig: GlobalEngineConfig;
  adapter: PlatformAdapter;
  projectRoot?: string | null;
  startFromNodeId?: string;
  forceRerun?: boolean;
  signal?: AbortSignal;
  callbacks?: DagRunCallbacks;
}

/**
 * Pure deterministic hash (FNV-1a 64-bit hex) for node-level caching.
 */
export function computeCacheHash(input: unknown): string {
  const str = JSON.stringify(input);
  let h1 = 0xdeadbeef ^ str.length;
  let h2 = 0x41c6ce57 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

/**
 * Kahn's algorithm topological sort with explicit cycle detection.
 */
export function topologicalSort(nodes: StudioNode[], edges: StudioEdge[]): string[] {
  const inDegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  for (const n of nodes) {
    inDegree.set(n.id, 0);
    adjacency.set(n.id, []);
  }

  for (const e of edges) {
    // Sticky Note visual pins never create execution dependencies or cycles
    if (e.data?.portType === 'NOTE' || e.sourceHandle === 'out-note' || e.targetHandle === 'in-note') continue;
    if (!inDegree.has(e.source) || !inDegree.has(e.target)) continue;
    adjacency.get(e.source)!.push(e.target);
    inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1);
  }

  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const order: string[] = [];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    order.push(curr);
    for (const next of adjacency.get(curr) ?? []) {
      const nextDeg = (inDegree.get(next) ?? 1) - 1;
      inDegree.set(next, nextDeg);
      if (nextDeg === 0) queue.push(next);
    }
  }

  if (order.length !== nodes.length) {
    throw new Error('Cycle detected in Graphite Studio pipeline. Disconnect circular wires before running.');
  }
  return order;
}

export function getDownstreamNodeIds(startId: string, edges: StudioEdge[]): Set<string> {
  const visited = new Set<string>([startId]);
  const queue = [startId];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const e of edges) {
      if (e.source === curr && !visited.has(e.target)) {
        visited.add(e.target);
        queue.push(e.target);
      }
    }
  }
  return visited;
}




/**
 * Resolves the declared ArtifactForm for a drafting/auditing/rewriting node by checking
 * downstream or sibling Writing Standards Gate nodes on the canvas.
 */


/**
 * Local 4K-context runners (Ollama/Magnitude/local OpenAI-compat) need aggressive BM25
 * slicing; cloud frontier APIs and CLI subscriptions can inspect full chapters and source locks.
 */




function collectIncomingByHandle(
  nodeId: string,
  edges: StudioEdge[],
  outputs: Map<string, { primary: string; secondary?: string; byHandle?: Record<string, string>; voiceMetrics?: VoiceDnaMetrics }>,
  nodeMap?: Map<string, StudioNode>
): Record<string, string[]> {
  const grouped: Record<string, string[]> = {};
  const targetType = nodeMap?.get(nodeId)?.data.nodeType;
  const hasNonChatProseForMs =
    targetType === 'manuscriptStudio' &&
    edges.some(
      (e) =>
        e.target === nodeId &&
        e.targetHandle === 'in-prose' &&
        nodeMap?.get(e.source)?.data.nodeType !== 'chatArchitect' &&
        Boolean(outputs.get(e.source)?.primary || outputs.get(e.source)?.secondary)
    );
  for (const e of edges) {
    if (e.target !== nodeId) continue;
    // Sticky Note attachments are strictly visual and NEVER alter downstream node inputs
    if (e.data?.portType === 'NOTE' || e.sourceHandle === 'out-note' || e.targetHandle === 'in-note') continue;
    if (
      hasNonChatProseForMs &&
      e.targetHandle === 'in-prose' &&
      nodeMap?.get(e.source)?.data.nodeType === 'chatArchitect'
    ) {
      continue;
    }
    const srcOut = outputs.get(e.source);
    if (!srcOut) continue;
    const explicit = srcOut.byHandle?.[e.sourceHandle];
    const value =
      explicit !== undefined
        ? explicit
        : e.sourceHandle === 'out-branch-b' ||
            e.sourceHandle === 'out-prose' ||
            e.sourceHandle === 'out-voice' ||
            e.sourceHandle === 'out-payload'
          ? srcOut.secondary ?? srcOut.primary
          : srcOut.primary;
    if (!value) continue;
    if (!grouped[e.targetHandle]) grouped[e.targetHandle] = [];
    grouped[e.targetHandle].push(value);
  }
  return grouped;
}

export async function runDagPipeline(options: DagRunOptions): Promise<Map<string, GraphNodeData>> {
  const { nodes, edges, mode, engineConfig, adapter, projectRoot, startFromNodeId, forceRerun, signal, callbacks } = options;
  const sortedIds = topologicalSort(nodes, edges);
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  const allowedSet = startFromNodeId ? getDownstreamNodeIds(startFromNodeId, edges) : null;
  const outputs = new Map<string, { primary: string; secondary?: string; byHandle?: Record<string, string>; voiceMetrics?: VoiceDnaMetrics }>();
  const finalData = new Map<string, GraphNodeData>();

  // Seed pre-existing outputs for upstream nodes when running partially
  for (const n of nodes) {
    finalData.set(n.id, { ...n.data });
    if (n.data.output) {
      outputs.set(n.id, { primary: n.data.output, secondary: n.data.secondaryOutput });
    }
  }

  for (const nodeId of sortedIds) {
    if (signal?.aborted) break;
    const node = nodeMap.get(nodeId);
    if (!node) continue;

    if (allowedSet && !allowedSet.has(nodeId)) {
      continue;
    }

    const incoming = collectIncomingByHandle(nodeId, edges, outputs, nodeMap);
    const modelCfg = resolveModelConfig(engineConfig, node.data.modelOverride);

    // Find upstream VoiceDNA metrics if connected
    let upstreamVoiceMetrics: VoiceDnaMetrics | null = null;
    for (const e of edges) {
      if (e.target === nodeId) {
        const vm = outputs.get(e.source)?.voiceMetrics;
        if (vm) upstreamVoiceMetrics = vm;
      }
    }

    const hash = computeCacheHash({
      nodeType: node.data.nodeType,
      fields: node.data.fields,
      incoming,
      mode,
      modelCfg: modelCfg ? { provider: modelCfg.provider, model: modelCfg.model, temp: modelCfg.temperature } : 'offline',
    });

    const isPinnedOrCached =
      !forceRerun &&
      Boolean(node.data.output) &&
      (node.data.pinned || node.data.cacheHash === hash);

    if (isPinnedOrCached) {
      const patch: Partial<GraphNodeData> = { status: 'cached', errorMessage: undefined };
      finalData.set(nodeId, { ...finalData.get(nodeId)!, ...patch });
      outputs.set(nodeId, {
        primary: node.data.output!,
        secondary: node.data.secondaryOutput,
        voiceMetrics: node.data.nodeType === 'voiceDna' ? analyzeVoiceDna(String(node.data.fields.sample ?? '')) : undefined,
      });
      callbacks?.onNodeComplete?.(nodeId, patch);
      continue;
    }

    callbacks?.onNodeStart?.(nodeId);

    try {
      const result = await executeSingleNode({
        node,
        edges,
        nodeMap,
        incoming,
        mode,
        modelCfg,
        adapter,
        projectRoot,
        upstreamVoiceMetrics,
        signal,
        onStream: (acc) => callbacks?.onNodeStream?.(nodeId, acc),
      });

      const patch: Partial<GraphNodeData> = {
        output: result.primary,
        secondaryOutput: result.secondary,
        metrics: result.metrics,
        cacheHash: hash,
        status: result.blocked ? 'blocked' : 'done',
        errorMessage: undefined,
      };
      finalData.set(nodeId, { ...finalData.get(nodeId)!, ...patch });
      outputs.set(nodeId, {
        primary: result.primary,
        secondary: result.secondary,
        byHandle: result.byHandle,
        voiceMetrics: result.voiceMetrics,
      });
      callbacks?.onNodeComplete?.(nodeId, patch);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const patch: Partial<GraphNodeData> = { status: 'error', errorMessage: msg };
      finalData.set(nodeId, { ...finalData.get(nodeId)!, ...patch });
      callbacks?.onNodeError?.(nodeId, msg);
      throw err;
    }
  }

  return finalData;
}

async function executeSingleNode(ctx: {
  node: StudioNode;
  edges: StudioEdge[];
  nodeMap: Map<string, StudioNode>;
  incoming: Record<string, string[]>;
  mode: StudioMode;
  modelCfg: ReturnType<typeof resolveModelConfig>;
  adapter: PlatformAdapter;
  projectRoot?: string | null;
  upstreamVoiceMetrics: VoiceDnaMetrics | null;
  signal?: AbortSignal;
  onStream: (accumulated: string) => void;
}): Promise<{
  primary: string;
  secondary?: string;
  byHandle?: Record<string, string>;
  metrics?: Record<string, string | number | boolean>;
  voiceMetrics?: VoiceDnaMetrics;
  blocked?: boolean;
}> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
  const type = node.data.nodeType;

  // Every node type dispatches through the handler registry (src/engine/handlers/).
  // Adding a vertical adds a handler file there; tests/handlerRegistry.test.ts fails this
  // file if a per-type branch is ever written here again.
  const handler = NODE_HANDLERS[type];
  if (handler) return handler(ctx);


  return { primary: '' };
}



// Moved into the handlers module with the dispatch split; re-exported so anything that
// imported them from the engine entry point keeps working.
export { collectCanvasCanonContext, resolveContextBudget, isNonfictionForm, resolvePipelineForm, stripCodeFence, offlineScaffold } from './handlers/context';
