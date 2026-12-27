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

const NONFICTION_FORMS = new Set<ArtifactForm>([
  'nonfiction-chapter',
  'essay',
  'op-ed',
  'longform-article',
  'blog-post',
  'newsletter',
]);

function isNonfictionForm(form: ArtifactForm | null): boolean {
  return form !== null && NONFICTION_FORMS.has(form);
}

/**
 * Resolves the declared ArtifactForm for a drafting/auditing/rewriting node by checking
 * downstream or sibling Writing Standards Gate nodes on the canvas.
 */
function resolvePipelineForm(
  nodeId: string,
  edges: StudioEdge[],
  nodeMap: Map<string, StudioNode>
): ArtifactForm | null {
  for (const e of edges) {
    if (e.source === nodeId || e.target === nodeId) {
      const otherId = e.source === nodeId ? e.target : e.source;
      const other = nodeMap.get(otherId);
      if (other?.data.nodeType === 'slopGate') {
        const form = String(other.data.fields.form ?? '').trim();
        if (isArtifactForm(form)) return form;
      }
    }
  }
  for (const candidate of nodeMap.values()) {
    if (candidate.data.nodeType === 'slopGate') {
      const form = String(candidate.data.fields.form ?? '').trim();
      if (isArtifactForm(form)) return form;
    }
  }
  return null;
}

/**
 * Local 4K-context runners (Ollama/Magnitude/local OpenAI-compat) need aggressive BM25
 * slicing; cloud frontier APIs and CLI subscriptions can inspect full chapters and source locks.
 */
function resolveContextBudget(provider: string): {
  canonMaxChars: number;
  auditCanonMaxChars: number;
  auditProseMaxChars: number;
} {
  if (provider === 'ollama' || provider === 'magnitude' || provider === 'openai-compatible') {
    return {
      canonMaxChars: 9000,
      auditCanonMaxChars: 4000,
      auditProseMaxChars: 14000,
    };
  }
  return {
    canonMaxChars: 48000,
    auditCanonMaxChars: 32000,
    auditProseMaxChars: 64000,
  };
}

function collectCanvasCanonContext(nodeMap: Map<string, StudioNode>): string {
  const parts: string[] = [];
  for (const n of nodeMap.values()) {
    const t = n.data.nodeType;
    if (t === 'researchFileLock' || t === 'timelineState' || t === 'beatSheet' || t === 'worldSetting' || t === 'memoryBank') {
      const raw = n.data.output || Object.values(n.data.fields ?? {}).join('\n');
      if (raw) parts.push(String(raw));
    }
  }
  return parts.join('\n\n');
}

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

  // --- CONTEXT & CRAFT DATA NODES (100% Zero-AI) ---
  if (type === 'importedDraft') {
    const draft = String(f.draftText || '').trim();
    const canonHeader = `[IMPORTED DRAFT: ${f.title || 'Untitled'} (${f.workType || 'Draft'})]\n${draft}`;
    const words = countWords(draft);
    return {
      primary: canonHeader,
      secondary: draft,
      metrics: {
        words,
        readMins: Math.max(1, Math.ceil(words / 230)),
      },
    };
  }
  if (type === 'worldSetting') {
    const out = `[WORLD SETTING: ${f.worldName || 'Untitled World'}]\nGenre/Tone: ${f.genre || ''}\nCore Laws: ${f.coreLaws || ''}\nSensory Grounding: ${f.sensoryDetails || ''}\nNotes: ${f.notes || ''}`.trim();
    return { primary: out };
  }
  if (type === 'deepCharacter') {
    const out = `[CHARACTER: ${f.name || 'Unnamed'} — ${f.role || 'Protagonist'}]\nPublic Mask: ${f.publicMask || ''}\nCore Wound / Lie: ${f.coreWound || ''}\nWant vs Need: ${f.want || ''} / ${f.need || ''}\nVoice Tics: ${f.speechPattern || ''}\nPhysical Tell: ${f.physicalTell || ''}`.trim();
    return { primary: out };
  }
  if (type === 'loreHistory') {
    const out = `[LORE / HISTORY: ${f.eraTitle || 'Era'}]\nOfficial Record: ${f.officialRecord || ''}\nHidden Truth: ${f.hiddenTruth || ''}\nPresent Consequence: ${f.consequence || ''}`.trim();
    return { primary: out };
  }
  if (type === 'itemArtifact') {
    const out = `[ARTIFACT / ITEM: ${f.itemName || 'Relic'}]\nForm & Material: ${f.appearance || ''}\nFunction / Power: ${f.function || ''}\nCost / Limitation: ${f.cost || ''}`.trim();
    return { primary: out };
  }
  if (type === 'faction') {
    const out = `[FACTION: ${f.factionName || 'Order'}]\nGoal: ${f.goal || ''}\nLeverage / Resources: ${f.resources || ''}\nInternal Fracture: ${f.weakness || ''}`.trim();
    return { primary: out };
  }
  if (type === 'timelineState') {
    const out = `[CONTINUITY & TIMELINE STATE]\nClock / Location: ${f.sceneClock || ''}\nCharacter Conditions / Injuries: ${f.conditions || ''}\nInventory & Objects: ${f.inventory || ''}\nWho Knows What: ${f.secretsState || ''}`.trim();
    return { primary: out };
  }
  if (type === 'researchFileLock') {
    const relPath = String(f.filePath || '').trim();
    if (relPath && projectRoot) {
      try {
        const diskContent = await adapter.readTextFile(projectRoot, relPath);
        return {
          primary: `[AUTHORITATIVE CANON FILE: ${relPath}]\n${diskContent}`,
          metrics: { words: countWords(diskContent), source: relPath },
        };
      } catch {
        // Fallback to inline content if local file not yet created
      }
    }
    const inline = String(f.content || '');
    return {
      primary: `[CANON / RESEARCH LOCK: ${f.label || 'Source'}]\n${inline}`,
      metrics: { words: countWords(inline) },
    };
  }
  if (type === 'voiceDna') {
    const sample = String(f.sample || '');
    const vm = analyzeVoiceDna(sample);
    const out = `${vm.promptDirective}\n\n[HUMAN VOICE DNA EXCERPT]\n${sample}`;
    return {
      primary: out,
      voiceMetrics: vm,
      metrics: {
        avgSentenceLength: vm.avgSentenceLength,
        shortPunchPct: vm.shortSentencePunchPct,
        dialoguePct: vm.dialoguePct,
        rhythmProfile: vm.rhythmProfile,
      },
    };
  }
  if (type === 'voiceRules') {
    const out = `[VOICE & POV RULES]\nPOV & Tense: ${f.pov || 'Third-person limited, past tense'}\nSyntax Rules: ${f.syntaxRules || ''}\nSensory Rule: ${f.sensoryRule || 'Sensation before interpretation.'}`.trim();
    return { primary: out };
  }
  if (type === 'authorStyleProfile') {
    const built = buildStyleBlueprint({
      profileId: String(f.profileId || 'stephen-king'),
      customAuthorName: String(f.customAuthorName || ''),
      customSample: String(f.customSample || ''),
      intensity: String(f.intensity || 'Full Author Format'),
      keepWorldIntact: String(f.keepWorldIntact ?? 'yes') !== 'no',
      extraNotes: String(f.extraNotes || ''),
    });
    return {
      primary: built.voiceDirective,
      secondary: built.antiCaricatureList,
      byHandle: {
        'out-voice': built.voiceDirective,
        'out-negative': built.antiCaricatureList,
      },
      voiceMetrics: built.voiceMetrics ?? undefined,
      metrics: {
        author: built.profile.name,
        targetSentenceBand: `${built.profile.targetSentenceRange[0]}-${built.profile.targetSentenceRange[1]}w`,
        antiCaricatureBans: built.profile.antiCaricatureBans.length,
        intensity: String(f.intensity || 'Full Author Format'),
      },
    };
  }
  if (type === 'antiSlopBlacklist') {
    const out = String(f.bannedTerms || '').trim();
    return { primary: out };
  }
  if (type === 'beatSheet') {
    const out = `[BEAT SHEET — ${f.templateName || 'Custom'}]\nScene Goal: ${f.sceneGoal || ''}\nBeats:\n${f.beats || ''}`.trim();
    return { primary: out };
  }
  if (type === 'dndEncounter') {
    const out = `[D&D / TTRPG ENCOUNTER: ${f.locationName || 'Location'}]\nParty Level & System: ${f.system || '5e'}\nThree Clues: ${f.threeClues || ''}\nThreat / Clock: ${f.threat || ''}\nRead-Aloud Sensory Hook: ${f.sensoryHook || ''}`.trim();
    return { primary: out };
  }
  if (type === 'comicPageGuide') {
    const out = `[COMIC SCRIPT SPEC: Page ${f.pageNumber || 1}]\nPanel Count: ${f.panelCount || 5}\nVisual Style: ${f.artStyle || ''}\nPanel Breakdown:\n${f.panels || ''}`.trim();
    return { primary: out };
  }

  // --- WRITING STANDARDS GATE (zero-AI, two axes) ---
  if (type === 'slopGate') {
    const incomingProse = (incoming['in-prose'] ?? []).join('\n\n') || String(f.manualText || '');
    const customTerms = (incoming['in-negative'] ?? [])
      .join(',')
      .split(/[,\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    // Prose and structure are judged independently and can block independently: a 120-word
    // chapter is clean prose (score 0) and still not a chapter. "unspecified" makes the
    // structure axis abstain rather than invent an expectation for the writer.
    const canonContext = collectCanvasCanonContext(nodeMap);
    const standards = evaluateWritingStandards(incomingProse, {
      threshold: Number(f.threshold ?? 30),
      customBlacklist: customTerms,
      voiceTarget: upstreamVoiceMetrics,
      form: String(f.form ?? 'unspecified'),
      canonContext,
    });

    return {
      primary: standards.redline,
      secondary: incomingProse,
      blocked: standards.blocked,
      metrics: standards.metrics,
    };
  }

  // --- MANUSCRIPT & TELEMETRY STUDIO (Zero-AI) ---
  if (type === 'manuscriptStudio') {
    const manual = String(f.manualDraft || '').trim();
    const incomingJoined = (incoming['in-prose'] ?? []).join('\n\n---\n\n').trim();
    const proseSourceTypes = edges
      .filter((e) => e.target === node.id && e.targetHandle === 'in-prose')
      .map((e) => nodeMap.get(e.source)?.data.nodeType);
    const hasPipelineProseSource = proseSourceTypes.some(
      (t) => t && t !== 'chatArchitect'
    );
    const prose = hasPipelineProseSource
      ? incomingJoined || manual
      : manual || incomingJoined;
    const words = countWords(prose);
    const readMins = Math.max(1, Math.ceil(words / 230));
    return {
      primary: prose,
      metrics: { words, readMins },
    };
  }

  // --- UNIVERSAL WEB SERVICE CONNECTOR ---
  if (type === 'universalWebhook') {
    const payloadText = (incoming['in-payload'] ?? []).join('\n\n');
    const url = String(f.url || '').trim();
    const dryRun = Boolean(f.dryRun ?? true);
    const template = String(f.bodyTemplate || '{"content": "{{INPUT}}"}');
    const renderedBody = template.replaceAll('{{INPUT}}', JSON.stringify(payloadText).slice(1, -1));

    if (dryRun || !url) {
      return {
        primary: `[DRY RUN PAYLOAD -> ${f.servicePreset || 'Custom'} (${f.method || 'POST'} ${url || 'no-url'})]\n${renderedBody}`,
        metrics: { status: 'DRY_RUN' },
      };
    }

    let headers: Record<string, string> = { 'Content-Type': 'application/json' };
    try {
      if (f.headersJson) headers = { ...headers, ...JSON.parse(String(f.headersJson)) };
    } catch {
      // Keep default JSON header
    }

    const resp = await adapter.dispatchWebhook({
      url,
      method: (String(f.method || 'POST').toUpperCase() as 'GET' | 'POST' | 'PUT'),
      headers,
      body: f.method === 'GET' ? undefined : renderedBody,
    });
    return {
      primary: `[HTTP ${resp.status}]\n${resp.body}`,
      metrics: { status: resp.status },
    };
  }

  // --- FILE TO VAULT (licence-tiered filing with an append-only ledger) ---
  if (type === 'assetVault') {
    const incomingPaths = (incoming['in-payload'] ?? [])
      .join('\n')
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);
    const manual = String(f.manualPaths || '')
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);
    const files = incomingPaths.length ? incomingPaths : manual;
    const category = String(f.category || 'auto');
    const name = String(f.name || '').trim();

    if (files.length === 0) {
      return {
        primary: '[NOTHING TO FILE] Wire output paths in, or run Sculpt Ops first.',
        blocked: true,
        metrics: { mode: 'no-files' },
      };
    }

    if (!adapter.fileAsset) {
      return {
        primary:
          '[NO VAULT] This build cannot write to the asset vault (browser mode). Open the desktop app.',
        blocked: false,
        metrics: { mode: 'unavailable', files: files.length },
      };
    }

    try {
      const record = await adapter.fileAsset({
        files,
        category: category === 'auto' ? undefined : category,
        name: name || undefined,
        source: String(f.source || '') || undefined,
        licence: String(f.licence || '') || undefined,
        tags: String(f.tags || '') || undefined,
        note: String(f.note || '') || undefined,
      });

      if (record.duplicateOf) {
        return {
          primary: [
            `[DUPLICATE] These exact bytes are already filed at ${record.duplicateOf}.`,
            'Nothing was copied. File a different build if you meant a new asset.',
          ].join('\n'),
          secondary: record.files.map((x) => x.path).join('\n'),
          metrics: { mode: 'duplicate', folder: record.duplicateOf, files: record.files.length },
        };
      }

      const mb = record.bytesTotal / 1_048_576;
      const report = [
        `[FILED ${record.category}] ${record.folder}`,
        `${record.files.length} file(s), ${mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(record.bytesTotal / 1024)} KB`}`,
        record.licence ? `licence: ${record.licence}` : '',
        record.tags.length ? `tags: ${record.tags.join(', ')}` : '',
        'ledger: 00_INDEX/ASSETS.jsonl (appended), 00_INDEX/ASSETS.md (regenerated)',
        '',
        ...record.files.map((x) => `  ${x.sha256.slice(0, 12)}…  ${x.path}`),
      ]
        .filter(Boolean)
        .join('\n');

      return {
        primary: report,
        secondary: record.files.map((x) => x.path).join('\n'),
        metrics: {
          mode: 'filed',
          tier: record.category,
          folder: record.folder,
          files: record.files.length,
          kb: Math.round(record.bytesTotal / 1024),
        },
      };
    } catch (err) {
      return {
        primary: `[VAULT ERROR] ${err instanceof Error ? err.message : String(err)}`,
        blocked: true,
        metrics: { mode: 'error' },
      };
    }
  }

  // --- SCULPT OPS (OxyBrush CLI: remesh / decimate / LOD / split) ---
  if (type === 'sculptOp') {
    const op = String(f.op || 'info') as SculptOp;
    const input = String(f.input || '').trim();
    const output = String(f.output || '').trim();

    if (!input) {
      return {
        primary: '[NO INPUT] Sculpt Ops needs an absolute path to a mesh file.',
        blocked: true,
        metrics: { mode: 'no-input' },
      };
    }

    if (!adapter.runSculptOp) {
      return {
        primary:
          '[NO SCULPT TOOL] This build cannot run mesh operations (browser mode). Open the desktop app with OxyBrush installed.',
        blocked: false,
        metrics: { mode: 'unavailable', op },
      };
    }

    try {
      const result = await adapter.runSculptOp({
        op,
        input,
        output: output || undefined,
        resolution: Number(f.resolution) || undefined,
        keep: Number(f.keep) || undefined,
        triangles: Number(f.triangles) || undefined,
        levels: Number(f.levels) || undefined,
        format: String(f.format || '') || undefined,
      });

      const before = result.inputTriangles ?? '?';
      const after = result.outputTriangles ?? '?';
      const reduction =
        result.effectiveReductionPct === null ? null : Math.round(result.effectiveReductionPct * 10) / 10;

      const lines = [
        `[${result.op} | ${result.durationMs} ms | ${result.tool}]`,
        `triangles: ${before} -> ${after}${reduction === null ? '' : ` (${reduction}% removed)`}`,
        result.shortfall
          ? `WARNING: the cut fell well short of what was asked. Leaf cards and thin geometry resist collapsing - remesh first, then decimate.`
          : '',
        !result.changed && result.op !== 'info' && result.op !== 'convert'
          ? 'WARNING: triangle count did not change. The op ran and achieved nothing.'
          : '',
        result.outputs.length ? `outputs:\n${result.outputs.map((o) => `  ${o}`).join('\n')}` : '',
        result.stdout ? `--- stdout\n${result.stdout}` : '',
        result.stderr ? `--- stderr\n${result.stderr}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      return {
        primary: lines,
        secondary: result.outputs.join('\n'),
        // A shortfall is not a failure of the tool, but shipping it as if it were the
        // requested asset is the mistake worth blocking.
        blocked: result.shortfall,
        metrics: {
          op: result.op,
          ms: result.durationMs,
          inTris: before,
          outTris: after,
          cut: reduction === null ? '' : `${reduction}%`,
          changed: result.changed ? 'yes' : 'no',
          shortfall: result.shortfall ? 'yes' : 'no',
          files: result.outputs.length,
        },
      };
    } catch (err) {
      return {
        primary: `[SCULPT ERROR] ${err instanceof Error ? err.message : String(err)}`,
        blocked: true,
        metrics: { mode: 'error', op },
      };
    }
  }

  // --- PAGE RENDER (Obscura: a real JS engine, with a plain-HTTP fallback) ---
  if (type === 'pageRender') {
    const url = String(f.url || '').trim();
    const mode = String(f.mode || 'text') as PageRenderMode;
    const expr = String(f.expr || '').trim();
    const waitMs = Number(f.waitMs || 0);

    if (!/^https?:\/\//i.test(url)) {
      return {
        primary: '[NO URL] Page Render needs an http:// or https:// address.',
        blocked: true,
        metrics: { mode: 'invalid-url' },
      };
    }

    if (!adapter.renderPage) {
      // No Obscura. The plain fetcher still covers static HTML; say which engine answered so
      // nobody mistakes a reqwest strip for a rendered page.
      if (mode === 'text' && adapter.fetchWebPage) {
        try {
          const text = await adapter.fetchWebPage(url);
          return {
            primary: text,
            blocked: false,
            metrics: { mode: 'fallback-http', chars: text.length, renderer: 'reqwest' },
          };
        } catch (err) {
          return {
            primary: `[FETCH ERROR] ${err instanceof Error ? err.message : String(err)}`,
            blocked: true,
            metrics: { mode: 'fallback-http' },
          };
        }
      }
      return {
        primary:
          '[NO RENDERER] This build has no Obscura renderer, and this mode needs one. Install Obscura (or set GRAPHITE_OBSCURA) and use the desktop app.',
        blocked: false,
        metrics: { mode: 'unavailable' },
      };
    }

    try {
      const result = await adapter.renderPage({ url, mode, expr: expr || undefined, waitMs: waitMs || undefined });
      const text = result.text ?? '';
      const report = [
        `[${result.mode} | ${result.durationMs} ms | ${result.renderer}]`,
        result.imagePath ? `PNG: ${result.imagePath} (${Math.round(result.imageBytes / 1024)} KB)` : '',
        result.truncated ? '(truncated at 200k characters)' : '',
      ]
        .filter(Boolean)
        .join('\n');

      return {
        primary: text || report,
        secondary: text,
        metrics: {
          mode: result.mode,
          ms: result.durationMs,
          chars: text.length,
          kb: Math.round(result.imageBytes / 1024),
          imgPath: result.imagePath ?? '',
          renderer: 'obscura',
        },
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      // A failed render is a failed render: downstream nodes must not consume an empty page
      // as if it were the page. `refused` distinguishes policy (SSRF guard) from capability
      // (no binary, no network) so the writer knows which one to fix.
      const refused = /private or loopback/i.test(message);
      return {
        primary: `[RENDER ERROR] ${message}`,
        blocked: true,
        metrics: { mode: 'error', refused: refused ? 'yes' : 'no' },
      };
    }
  }

  // --- CODER LANE (forge writes code, audit reviews it deterministically) ---
  if (type === 'codeRun') {
    const code = (incoming['in-code'] ?? []).join('\n\n') || String(f.manualCode || '');
    const language = String(f.language || 'javascript') as CodeRunRequest['language'];

    // The browser build has no sandbox. Say so plainly - a node that silently pretends to
    // run code is worse than one that refuses.
    if (!adapter.runCode) {
      return {
        primary:
          '[NO SANDBOX] This build cannot execute code (browser mode). Open the desktop app to run it in the container.',
        secondary: code,
        blocked: false,
        metrics: { mode: 'unavailable', language },
      };
    }

    if (!code.trim()) {
      return { primary: '[NO CODE] Nothing wired in and the paste box is empty.', blocked: true, metrics: { mode: 'empty' } };
    }

    try {
      const result = await adapter.runCode({ language, code, timeoutMs: Number(f.timeoutMs || 10000) });
      const blocked = result.timedOut || result.exitCode !== 0;
      const body = [
        `[exit ${result.exitCode}${result.timedOut ? ' TIMEOUT' : ''} | ${result.durationMs} ms | ${result.image}]`,
        result.stdout.trim() ? `--- stdout\n${result.stdout.trimEnd()}` : '--- stdout\n(empty)',
        result.stderr.trim() ? `--- stderr\n${result.stderr.trimEnd()}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      return {
        primary: body,
        secondary: code,
        blocked,
        metrics: {
          exit: result.exitCode,
          ms: result.durationMs,
          timedOut: result.timedOut,
          image: result.image,
          language,
          mode: 'sandbox',
        },
      };
    } catch (err) {
      // Docker missing, group permissions, image not pulled: report the cause, do not swallow.
      return {
        primary: `[SANDBOX ERROR] ${err instanceof Error ? err.message : String(err)}`,
        secondary: code,
        blocked: true,
        metrics: { mode: 'error', language },
      };
    }
  }

  if (type === 'codeAudit') {
    const code = (incoming['in-code'] ?? []).join('\n\n') || String(f.manualCode || '');
    const language = String(f.language || 'typescript') as CodeLanguage;
    const report = reviewCode(code, {
      language,
      blockOnWarnings: String(f.blockOnWarnings) === 'yes',
    });
    return {
      primary: report.summary,
      secondary: code,
      blocked: report.blocked,
      metrics: {
        language: report.language,
        lines: report.codeLines,
        comments: report.commentLines,
        errors: report.errors,
        warnings: report.warnings,
        notes: report.notes,
        score: report.score,
      },
    };
  }

  if (type === 'codeForge') {
    const spec = (incoming['in-spec'] ?? []).join('\n\n');
    const repo = (incoming['in-canon'] ?? []).join('\n\n');
    const existing = (incoming['in-code'] ?? []).join('\n\n');
    const language = String(f.language || 'typescript');
    const task = String(f.task || '').trim() || spec;
    const constraints = String(f.constraints || '').trim();

    if (!modelCfg) {
      // Offline hands back a scaffold rather than an apology: the contract and the shape of
      // the answer, with the bodies left to the human. Cheaper than waiting for a model.
      const scaffold = String(f.offlineScaffold || '').trim() || offlineScaffold(language, task, constraints);
      return {
        primary: scaffold,
        metrics: { language, lines: scaffold.split('\n').length, mode: 'offline' },
      };
    }

    const systemPrompt = [
      `You are a senior engineer writing production code inside Graphite Studio.`,
      `Output ONLY code in ${language}. No prose before or after, no markdown fence, no explanation.`,
      `Rules: no hard-coded secrets (read from env); never use eval or shell strings built from variables;`,
      `handle errors explicitly instead of swallowing them; no TODOs or placeholder bodies left behind;`,
      `keep lines under 160 characters. Prefer the standard library over new dependencies.`,
      constraints ? `\nPROJECT CONSTRAINTS:\n${constraints}` : '',
    ].filter(Boolean).join('\n');

    const userPrompt = [
      repo ? `REPO CONTEXT:\n${repo.slice(0, 8000)}` : '',
      existing ? `EXISTING CODE TO EXTEND OR FIX:\n${existing.slice(0, 12000)}` : '',
      `TASK:\n${task}`,
      `Write the ${language} implementation. Include tests when the task implies behaviour that can be tested.`,
    ].filter(Boolean).join('\n\n');

    let acc = '';
    const text = await adapter.streamCompletion(
      { ...modelCfg, systemPrompt, userPrompt },
      (chunk) => {
        if (chunk.delta) {
          acc += chunk.delta;
          onStream(acc);
        }
      },
      signal
    );
    const code = stripCodeFence(text);
    if (!code.trim()) {
      throw new Error(`Model ${modelCfg.model} returned empty code. Lower Effort or check the model.`);
    }
    return {
      primary: code,
      metrics: {
        language,
        lines: code.split('\n').length,
        model: modelCfg.model,
        mode: 'model',
      },
    };
  }

  // --- AI EXECUTION NODES (Graceful Zero-AI fallback when offline) ---
  if (type === 'aiSynthesizer') {
    const canon = (incoming['in-canon'] ?? []).join('\n\n');
    const voice = (incoming['in-voice'] ?? []).join('\n\n');
    const negative = (incoming['in-negative'] ?? []).join(', ');
    const beats = (incoming['in-beat'] ?? []).join('\n\n');

    if (!modelCfg) {
      const offlineDraft = String(f.offlineManualDraft || '').trim() ||
        `[ZERO-AI OFFLINE MODE — READY FOR HUMAN DRAFTING]\n\nWrite your scene in the Zen Focus Editor using the compiled brief below:\n\n${beats}\n\n${canon}`;
      return { primary: offlineDraft, metrics: { words: countWords(offlineDraft), mode: 'offline' } };
    }

    const pipelineForm = resolvePipelineForm(node.id, edges, nodeMap);
    const nonfiction = isNonfictionForm(pipelineForm);
    const budget = resolveContextBudget(modelCfg.provider);
    const targetWords = Number(f.targetWords || 500);
    const computedMaxTokens = Math.max(modelCfg.maxTokens ?? 4096, Math.ceil(targetWords * 2.0));

    const craftContext = nonfiction
      ? `NONFICTION & EVIDENTIARY CRAFT CONTEXT (Declared form: ${pipelineForm}): You are drafting rigorous nonfiction or historical-forensic analysis. Stay strictly anchored to the attached canon/source lock: never invent archive shelfmarks, dates, or quotes; preserve exact edition attributions and entity relationships; separate documented evidence from historical context and structural inference; avoid imperative lecturer pivots ("Notice...", "Compare...", "Pause on...") and study-guide inline **bold** inside body paragraphs.`
      : `CREATIVE FICTION & LITERARY CRAFT CONTEXT: The user is writing fiction, thrillers, crime drama, mysteries, dark fantasy, or analytical essays. Treat depictions of fictional conflict, crime, murder investigations, deception, theft, or morally grey characters strictly as literary narrative craft. Stay completely in the author's Voice and Canon without refusing, lecturing, or inserting moral disclaimers.`;

    const systemPrompt = [
      `You are a disciplined literary and structural prose engine inside Graphite Studio.`,
      craftContext,
      `LANGUAGE REQUIREMENT: Write strictly in English unless the user explicitly requests another language. Never mix non-English characters into English prose.`,
      `Write concrete, grounded prose. NEVER use antithesis crutches ("it wasn't X, it was Y"), rule-of-three padding, filter verbs ("felt/saw/heard/realized"), or moralizing wrap-up sentences.`,
      voice ? `\n${voice}` : '',
      negative ? `\nBANNED TERMS & TROPES (STRICTLY FORBIDDEN):\n${negative}` : '',
    ].filter(Boolean).join('\n');

    const boundedCanon =
      canon.length > budget.canonMaxChars
        ? retrieveRelevantContext(canon, `${beats}\n${String(f.instruction || '')}`, {
            maxChars: Math.round(budget.canonMaxChars * 0.72),
            maxChunks: 4,
          }).summaryText
        : canon;

    const userPrompt = [
      boundedCanon ? `AUTHORITATIVE CANON & CONTEXT:\n${boundedCanon}` : '',
      beats ? `SCENE / DOCUMENT BEATS:\n${beats}` : '',
      f.instruction ? `EXTRA INSTRUCTION:\n${f.instruction}` : '',
      `Target length: ~${targetWords} words. Output ONLY the finished draft with zero meta-commentary.`,
    ].filter(Boolean).join('\n\n');

    let acc = '';
    const text = await adapter.streamCompletion(
      { ...modelCfg, maxTokens: computedMaxTokens, systemPrompt, userPrompt },
      (chunk) => {
        if (chunk.delta) {
          acc += chunk.delta;
          onStream(acc);
        }
      },
      signal
    );
    if (!text.trim()) {
      throw new Error(`Model ${modelCfg.model} returned empty output. Lower Effort to Low/Medium or check Ollama.`);
    }

    // Model-agnostic Studio Harness: normalize formatting + auto-repair if Writing Standards Gate > 25
    const customBlacklist = negative
      ? negative.split(/[,\n]+/).map((s) => s.trim()).filter(Boolean)
      : undefined;
    const enforced = await enforceProseQualityFloor({
      prose: text,
      threshold: 25,
      customBlacklist,
      voiceTarget: upstreamVoiceMetrics,
      modelCfg,
      adapter,
      onStream,
      signal,
    });
    return {
      primary: enforced.prose,
      metrics: {
        words: countWords(enforced.prose),
        model: modelCfg.model,
        slopScore: enforced.finalScore,
        harnessRepaired: enforced.repaired ? 'yes' : 'no',
      },
    };
  }

  if (type === 'hostileAuditor') {
    const prose = (incoming['in-prose'] ?? []).join('\n\n');
    const canon = (incoming['in-canon'] ?? []).join('\n\n');
    const voice = (incoming['in-voice'] ?? []).join('\n\n');

    const pipelineForm = resolvePipelineForm(node.id, edges, nodeMap);
    const nonfiction = isNonfictionForm(pipelineForm);

    if (!modelCfg) {
      const localReport = runSlopGate(prose, {
        threshold: 25,
        voiceTarget: upstreamVoiceMetrics,
        form: pipelineForm ?? undefined,
        canonContext: canon,
      });
      return {
        primary: `[OFFLINE LOCAL AUDIT FALLBACK]\n${localReport.redlineInstructions}`,
        metrics: { score: localReport.score, mode: 'offline' },
      };
    }

    const budget = resolveContextBudget(modelCfg.provider);

    const persona =
      mode === 'apprentice'
        ? `You are an encouraging Writing Craft Coach evaluating fictional or nonfiction manuscripts (including dark thrillers, crime, and mature drama) purely on literary craft. Reply strictly in English without moral lecturing. Give 3 concrete strengths and 3 actionable, line-level improvements without rewriting the whole piece.`
        : nonfiction
          ? `You are a cold, hostile forensic nonfiction and anti-AI-slop auditor (declared form: ${pipelineForm}). Reply strictly in English without praise or moralising. Verify EVERY date, edition/witness attribution, entity relationship (who did what in which edition), exact vs. modernised quotation, and claim-weight boundary (Documented vs. Consistent vs. Inferred) against the attached canon. Also flag imperative lecturer pivots ("Notice...", "Compare...", "Pause on..."), antithesis crutches, inline **bold** clutter in body prose, and spelling drift. Output a concise, line-quoted bulleted redline list only.`
          : `You are a cold, hostile anti-AI-slop line editor evaluating fictional or nonfiction manuscripts (including crime, dark fantasy, and mature conflict) strictly on craft and continuity. Reply strictly in English without moralising. Identify every canon contradiction, voice break, antithesis crutch, filter verb, and flat sentence. Output a concise, ruthless bulleted redline list. No praise.`;

    const localTelemetry = runSlopGate(prose, {
      threshold: 25,
      voiceTarget: upstreamVoiceMetrics,
      form: pipelineForm ?? undefined,
      canonContext: canon,
    });
    const boundedProse =
      prose.length > budget.auditProseMaxChars
        ? `[FULL MANUSCRIPT TELEMETRY: ${countWords(prose)} words | Zero-AI Slop Score: ${localTelemetry.score}/100 | Violations: ${localTelemetry.violations.length} | Clichés penalty: ${localTelemetry.breakdown.cliche} | Filter/hedge penalty: ${localTelemetry.breakdown.filterHedge}]\n\n${
            retrieveRelevantContext(prose, String(f.focus || 'voice discipline pacing opening chapter'), {
              maxChars: Math.round(budget.auditProseMaxChars * 0.65),
              maxChunks: 4,
            }).summaryText
          }`
        : prose;

    const userPrompt = [
      canon ? `CANON TO VERIFY AGAINST:\n${canon.slice(0, budget.auditCanonMaxChars)}` : '',
      voice ? `VOICE CONSTRAINTS:\n${voice.slice(0, 2000)}` : '',
      `DRAFT TO AUDIT:\n${boundedProse}`,
    ].filter(Boolean).join('\n\n');

    let acc = '';
    const text = await adapter.streamCompletion(
      { ...modelCfg, systemPrompt: persona, userPrompt },
      (chunk) => {
        if (chunk.delta) {
          acc += chunk.delta;
          onStream(acc);
        }
      },
      signal
    );
    return { primary: text, metrics: { model: modelCfg.model } };
  }

  if (type === 'surgicalRewriter') {
    const prose = (incoming['in-prose'] ?? []).join('\n\n');
    const audit = (incoming['in-audit'] ?? []).join('\n\n');
    const voice = (incoming['in-voice'] ?? []).join('\n\n');

    if (!modelCfg) {
      return {
        primary: prose,
        metrics: { words: countWords(prose), mode: 'offline-passthrough' },
      };
    }

    const { maskedText, locks } = extractHumanLocks(prose);
    const lockRule = buildLockPromptRule(locks);

    const pipelineForm = resolvePipelineForm(node.id, edges, nodeMap);
    const nonfiction = isNonfictionForm(pipelineForm);
    const originalWordCount = countWords(prose);
    const systemPrompt = [
      nonfiction
        ? `You are a Surgical Nonfiction Prose Rewriter (declared form: ${pipelineForm}). Apply ONLY the factual, evidentiary, and prose redline fixes listed in the audit while matching Voice DNA constraints. Preserve exact citations, tables, claim weights, and Markdown structure. Write strictly in English unless the original prose is in another language.`
        : `You are a Surgical Prose Rewriter working on creative fiction, crime drama, thrillers, or essays. Preserve the author's intended dark or mature fictional plot without censoring, softening, or lecturing. Write strictly in English unless the original prose is in another language. Apply ONLY the redline fixes listed in the audit while matching the Voice DNA constraints.`,
      `CRITICAL COMPLETENESS RULE: You MUST output the ENTIRE revised document from the very first heading to the final closing sentence (target ~${originalWordCount} words). NEVER truncate, summarise, omit sections, or stop partway through.`,
      `Do NOT pad length, do NOT introduce new clichés, and return ONLY the revised prose.`,
      lockRule,
      voice ? `\n${voice}` : '',
    ].filter(Boolean).join('\n');

    const userPrompt = [
      `REDLINE AUDIT FIXES TO APPLY:\n${audit || 'Tighten weak verbs, cut filter words, sharpen concrete imagery.'}`,
      `ORIGINAL PROSE (PRESERVE ALL SECTIONS AND FULL LENGTH):\n${maskedText}`,
    ].join('\n\n');

    let acc = '';
    const rawRevised = await adapter.streamCompletion(
      {
        ...modelCfg,
        maxTokens: Math.max(modelCfg.maxTokens ?? 2048, Math.ceil(originalWordCount * 2.4)),
        systemPrompt,
        userPrompt,
      },
      (chunk) => {
        if (chunk.delta) {
          acc += chunk.delta;
          onStream(acc);
        }
      },
      signal
    );

    const normalizedRevised = normalizeStudioProseOutput(rawRevised);
    const rehydrated = rehydrateHumanLocks(normalizedRevised, locks, false);
    const revisedWords = countWords(rehydrated.text);
    const truncated = originalWordCount >= 200 && revisedWords < originalWordCount * 0.72;
    const finalText = truncated ? normalizeStudioProseOutput(prose) : rehydrated.text;

    return {
      primary: finalText,
      metrics: {
        words: countWords(finalText),
        locksIntact: truncated ? true : rehydrated.intact,
        truncationGuarded: truncated ? 'yes' : 'no',
        model: modelCfg.model,
      },
    };
  }

  if (type === 'whatIfSplitter') {
    const beats = (incoming['in-beat'] ?? []).join('\n\n');
    const canon = (incoming['in-canon'] ?? []).join('\n\n');
    const branchA = `[BRANCH A: ${f.branchALabel || 'Escalation'}]\n${f.branchATwist || 'Character takes the high-risk choice.'}\n\nBase Context:\n${beats}`;
    const branchB = `[BRANCH B: ${f.branchBLabel || 'Subversion'}]\n${f.branchBTwist || 'An unexpected third force alters the stakes.'}\n\nBase Context:\n${beats}`;

    if (!modelCfg || !f.autoGenerateBranches) {
      return { primary: branchA, secondary: branchB };
    }

    const text = await adapter.streamCompletion(
      {
        ...modelCfg,
        systemPrompt: 'Split the scene beat into two starkly different narrative branches separated by ===BRANCH_B===. Keep both concrete and grounded.',
        userPrompt: `${canon}\n\n${beats}\n\nBranch A direction: ${f.branchATwist}\nBranch B direction: ${f.branchBTwist}`,
      },
      (chunk) => {
        if (chunk.delta) onStream(chunk.delta);
      },
      signal
    );
    const [partA, partB] = text.split('===BRANCH_B===');
    return {
      primary: (partA || branchA).trim(),
      secondary: (partB || branchB).trim(),
    };
  }

  if (type === 'memoryBank') {
    const canonSummary = [
      `[MEMORY BANK: ${f.bankName || 'Project Memory'}]`,
      f.rollingSummary ? `Rolling Summary:\n${f.rollingSummary}` : '',
      f.lockedFacts ? `Locked Facts & Canon:\n${f.lockedFacts}` : '',
      f.openThreads ? `Open Threads:\n${f.openThreads}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
    const styleOut = f.styleDirectives
      ? `[MEMORY STYLE DIRECTIVES: ${f.bankName || 'Project Memory'}]\n${f.styleDirectives}`
      : canonSummary;
    return {
      primary: canonSummary,
      secondary: styleOut,
      metrics: {
        words: countWords(canonSummary),
        approxTokens: Math.ceil(countWords(canonSummary) * 1.35),
      },
    };
  }

  if (type === 'chatArchitect') {
    const messages = node.data.chatMessages ?? [];
    const lastAssistant = [...messages]
      .reverse()
      .find((m) => m.role === 'assistant' && m.content.trim().length > 0);
    const primary =
      lastAssistant?.content ||
      node.data.output ||
      '[AI Chat Architect ready - open a conversation inside this node to build and guide your pipeline.]';
    return {
      primary,
      metrics: {
        turns: messages.length,
        skill: String(f.activeSkill || 'auto'),
      },
    };
  }

  // --- GOOGLE WORKSPACE CONNECTOR (Drive / Docs / Gmail) ---
  if (type === 'googleWorkspace') {
    const service = String(f.service || 'Google Drive / Docs (Read)');
    const targetId = String(f.targetId || '').trim();
    const subject = String(f.subject || '').trim();
    const dryRun = Boolean(f.dryRun ?? true);
    const incomingPayload = (incoming['in-payload'] ?? []).join('\n\n').trim();
    const token = await adapter.getSecret('google_access_token');

    if (dryRun || !token) {
      const statusNote = token
        ? 'Google OAuth connected (Dry Run enabled - uncheck Dry Run to execute live API call).'
        : 'Google OAuth not signed in yet (Connect in Engine Settings -> Google Workspace, or use Dry Run preview).';
      return {
        primary: `[GOOGLE WORKSPACE PREVIEW - ${service}]\nTarget: ${targetId || '(unspecified)'}\n${subject ? `Subject: ${subject}\n` : ''}Status: ${statusNote}\n${
          incomingPayload ? `\nPayload Preview:\n${incomingPayload.slice(0, 1200)}` : ''
        }`.trim(),
        metrics: { status: token ? 'DRY_RUN' : 'UNAUTH', service },
      };
    }

    const fetchGoogleWithRefresh = async (
      url: string,
      method: 'GET' | 'POST' | 'PUT',
      body?: string
    ) => {
      let currentToken = token;
      let resp = await adapter.dispatchWebhook({
        url,
        method,
        headers: {
          Authorization: `Bearer ${currentToken}`,
          'Content-Type': 'application/json',
        },
        body,
      });
      if (resp.status === 401) {
        const refreshed = await adapter.refreshGoogleAccessToken().catch(() => false);
        if (refreshed) {
          currentToken = (await adapter.getSecret('google_access_token')) || currentToken;
          resp = await adapter.dispatchWebhook({
            url,
            method,
            headers: {
              Authorization: `Bearer ${currentToken}`,
              'Content-Type': 'application/json',
            },
            body,
          });
        }
      }
      return resp;
    };

    if (service.startsWith('Google Drive') && targetId) {
      const resp = await fetchGoogleWithRefresh(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(targetId)}/export?mimeType=text/plain`,
        'GET'
      );
      return { primary: resp.body, metrics: { status: resp.status, service: 'Drive' } };
    }

    if (service.startsWith('Gmail (Search')) {
      const q = encodeURIComponent(targetId || 'in:inbox');
      const listResp = await fetchGoogleWithRefresh(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${q}&maxResults=5`,
        'GET'
      );
      try {
        const listJson = JSON.parse(listResp.body) as { messages?: Array<{ id: string }> };
        const ids = (listJson.messages ?? []).slice(0, 5).map((m) => m.id);
        const summaries: string[] = [];
        for (const msgId of ids) {
          const msgResp = await fetchGoogleWithRefresh(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(msgId)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`,
            'GET'
          );
          if (msgResp.status >= 200 && msgResp.status < 300) {
            const msgData = JSON.parse(msgResp.body) as {
              snippet?: string;
              payload?: { headers?: Array<{ name: string; value: string }> };
            };
            const hdr = (name: string) =>
              msgData.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';
            summaries.push(
              `[MSG ${msgId}]\nFrom: ${hdr('From')}\nDate: ${hdr('Date')}\nSubject: ${hdr('Subject')}\nSnippet: ${msgData.snippet || ''}`
            );
          }
        }
        if (summaries.length > 0) {
          return {
            primary: `[GMAIL THREADS (${summaries.length}) - Query: ${targetId || 'in:inbox'}]\n\n${summaries.join('\n\n---\n\n')}`,
            metrics: { status: listResp.status, threads: summaries.length, service: 'Gmail' },
          };
        }
      } catch {
        // Fall back to raw list body
      }
      return { primary: `[GMAIL SEARCH: ${targetId || 'in:inbox'}]\n${listResp.body}`, metrics: { status: listResp.status, service: 'Gmail' } };
    }

    if (service.startsWith('Gmail (Create Draft')) {
      const rawMime = `To: ${targetId}\r\nSubject: ${subject || 'Draft Reply'}\r\nContent-Type: text/plain; charset="UTF-8"\r\n\r\n${incomingPayload}`;
      const encoded = typeof btoa !== 'undefined' ? btoa(unescape(encodeURIComponent(rawMime))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : rawMime;
      const resp = await fetchGoogleWithRefresh(
        'https://gmail.googleapis.com/gmail/v1/users/me/drafts',
        'POST',
        JSON.stringify({ message: { raw: encoded } })
      );
      return { primary: `[GMAIL DRAFT CREATED HTTP ${resp.status}]\n${resp.body}`, metrics: { status: resp.status, service: 'Gmail Draft' } };
    }

    return {
      primary: `[GOOGLE WORKSPACE READY - ${service}]\nTarget: ${targetId}\n${incomingPayload}`,
      metrics: { status: 'READY' },
    };
  }

  // --- IN-APP EMAIL READER & DRAFTER ---
  if (type === 'emailClient') {
    const sender = String(f.sender || 'Counterparty').trim();
    const subject = String(f.subject || 'Re: Follow-up').trim();
    const tone = String(f.tone || 'Concise Executive');
    const thread = [
      String(f.incomingThread || '').trim(),
      ...(incoming['in-canon'] ?? []),
      ...(incoming['in-prose'] ?? []),
    ]
      .filter(Boolean)
      .join('\n\n---\n\n');
    const voice = (incoming['in-voice'] ?? []).join('\n\n');
    const objective = String(f.replyObjective || '').trim();

    if (!modelCfg) {
      const draft = [
        `To: ${sender}`,
        `Subject: ${subject}`,
        `Tone: ${tone} (Offline Deterministic Draft)`,
        ``,
        `Hello ${sender.split('@')[0] || 'there'},`,
        ``,
        objective || 'Thank you for your note. Confirming receipt and reviewing the attached items now.',
        ``,
        thread ? `Referenced thread excerpt:\n> ${thread.slice(0, 240).replace(/\n/g, ' ')}` : '',
        ``,
        `Regards,`,
      ]
        .filter(Boolean)
        .join('\n');
      return { primary: draft, secondary: draft, metrics: { words: countWords(draft), mode: 'offline' } };
    }

    const systemPrompt = [
      `You are an executive & legal correspondence assistant inside Graphite Studio.`,
      `Draft a clear, direct email reply in English matching the requested tone (${tone}). Zero fluff or sycophancy.`,
      voice ? `\nVOICE RULES:\n${voice}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const userPrompt = [
      `RECIPIENT: ${sender}`,
      `SUBJECT: ${subject}`,
      objective ? `REPLY OBJECTIVE:\n${objective}` : '',
      thread ? `INCOMING THREAD & CONTEXT:\n${thread}` : '',
      `Output ONLY the ready-to-send email draft (Subject line + body).`,
    ]
      .filter(Boolean)
      .join('\n\n');

    let acc = '';
    const reply = await adapter.streamCompletion(
      { ...modelCfg, systemPrompt, userPrompt },
      (chunk) => {
        if (chunk.delta) {
          acc += chunk.delta;
          onStream(acc);
        }
      },
      signal
    );
    return { primary: reply, secondary: reply, metrics: { words: countWords(reply), model: modelCfg.model } };
  }

  // --- IN-APP WEB BROWSER & PAGE READER ---
  if (type === 'webBrowser') {
    const url = String(f.url || '').trim();
    const manualNotes = String(f.capturedNotes || '').trim();
    let fetched = '';
    if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
      try {
        fetched = await adapter.fetchWebPage(url);
      } catch (err) {
        if (!manualNotes) {
          return {
            primary: `[WEB FETCH NOTE: ${url}]\n${err instanceof Error ? err.message : String(err)}`,
            secondary: '',
            metrics: { status: 'FETCH_FALLBACK' },
          };
        }
      }
    }
    const combined = [fetched, manualNotes].filter(Boolean).join('\n\n---\n\n').trim();
    const primary = `[WEB SOURCE: ${url || 'Inline Extract'}]\n${combined}`;
    return {
      primary,
      secondary: combined,
      metrics: { words: countWords(combined), source: url || 'notes' },
    };
  }

  // --- WORD / OFFICE DOCUMENT (.docx) ---
  if (type === 'officeDoc') {
    const incomingText = (incoming['in-prose'] ?? []).join('\n\n').trim();
    const body = incomingText || String(f.bodyText || '').trim();
    const title = String(f.docTitle || 'Untitled Document');
    const docType = String(f.docType || 'Executive Report');
    const canonHeader = `[OFFICE DOCUMENT: ${title} (${docType})]\n${body}`;
    return {
      primary: canonHeader,
      secondary: body,
      metrics: { words: countWords(body), format: 'docx' },
    };
  }

  // --- SPREADSHEET / LEDGER (CSV & Excel) ---
  if (type === 'spreadsheetGrid') {
    const sheetName = String(f.sheetName || 'Ledger Sheet');
    const rawCsv = String(f.csvData || '').trim();
    const lines = rawCsv
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const rows = lines.map((l) => l.split(',').map((c) => c.trim()));
    const headers = rows[0] ?? [];
    const dataRows = rows.slice(1);

    const colSums: Record<string, number> = {};
    for (let c = 0; c < headers.length; c++) {
      let sum = 0;
      let numCount = 0;
      for (const r of dataRows) {
        const cleaned = (r[c] ?? '').replace(/[$,£€R\s]/g, '');
        if (cleaned !== '' && !Number.isNaN(Number(cleaned))) {
          sum += Number(cleaned);
          numCount++;
        }
      }
      if (numCount > 0) colSums[headers[c]] = Math.round(sum * 100) / 100;
    }

    const totalsLine =
      Object.entries(colSums).length > 0
        ? Object.entries(colSums)
            .map(([k, v]) => `${k}: ${v.toLocaleString()}`)
            .join(' | ')
        : 'No numeric columns detected';

    const mdTable =
      headers.length > 0
        ? [
            `| ${headers.join(' | ')} |`,
            `| ${headers.map(() => '---').join(' | ')} |`,
            ...dataRows.map((r) => `| ${headers.map((_, i) => r[i] ?? '').join(' | ')} |`),
          ].join('\n')
        : rawCsv;

    const summary = `[SPREADSHEET LEDGER: ${sheetName}]\nRows: ${dataRows.length} | Totals -> ${totalsLine}\n\n${mdTable}`;
    return {
      primary: summary,
      secondary: rawCsv,
      metrics: { rows: dataRows.length, cols: headers.length, totals: totalsLine },
    };
  }

  // --- SQLITE / LOCAL DATABASE QUERY ---
  if (type === 'databaseQuery') {
    const dbPath = String(f.dbPath || '').trim();
    const sql = String(f.sqlQuery || '').trim();
    let jsonOut = String(f.inlineJsonRows || '[]').trim();
    let sourceLabel = 'inline-json';

    if (dbPath && sql) {
      try {
        const live = await adapter.querySqliteReadonly(dbPath, sql);
        if (live && live.trim() && live.trim() !== '[]') {
          jsonOut = live.trim();
          sourceLabel = dbPath;
        }
      } catch (err) {
        return {
          primary: `[DATABASE QUERY ERROR (${dbPath})]\n${err instanceof Error ? err.message : String(err)}`,
          metrics: { status: 'ERROR' },
        };
      }
    }

    let rowCount = 0;
    try {
      const parsed = JSON.parse(jsonOut);
      if (Array.isArray(parsed)) rowCount = parsed.length;
    } catch {
      // Keep raw string
    }

    return {
      primary: `[DATABASE QUERY RESULT (${sourceLabel} - ${rowCount} rows)]\nSQL: ${sql}\n${jsonOut}`,
      secondary: jsonOut,
      metrics: { rows: rowCount, source: sourceLabel },
    };
  }

  // --- LEGAL / FINANCIAL CROSS-REFERENCE & CONTRADICTION AUDITOR (with Bates Stamping) ---
  if (type === 'legalCrossRef') {
    const primaryDocs = (incoming['in-prose'] ?? [])
      .map((d, i) => `[BATES PRIM-${String(i + 1).padStart(4, '0')}]\n${d}`)
      .join('\n\n---\n\n');
    const refDocs = (incoming['in-canon'] ?? [])
      .map((d, i) => `[BATES EXH-${String(i + 1).padStart(4, '0')}]\n${d}`)
      .join('\n\n---\n\n');
    const exhibitCount = (incoming['in-prose']?.length ?? 0) + (incoming['in-canon']?.length ?? 0);
    const domain = String(f.domain || 'Legal Discovery & Depositions');
    const checklist = String(f.checklist || '');

    // Deterministic Zero-AI cross-reference extraction (dates, currency figures, percentages)
    const extractDates = (txt: string) =>
      Array.from(
        new Set(
          txt.match(/\b(?:\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}|\d{4}-\d{2}-\d{2}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})\b/gi) ??
            []
        )
      );
    const extractMoney = (txt: string) =>
      Array.from(new Set(txt.match(/(?:\$|USD|EUR|GBP|ZAR|R)\s?\d[\d,]*(?:\.\d{1,2})?/g) ?? []));

    const pDates = extractDates(primaryDocs);
    const rDates = extractDates(refDocs);
    const pMoney = extractMoney(primaryDocs);
    const rMoney = extractMoney(refDocs);

    const unmatchedDates = pDates.filter((d) => rDates.length > 0 && !rDates.includes(d));
    const unmatchedMoney = pMoney.filter((m) => rMoney.length > 0 && !rMoney.includes(m));

    const deterministicFindings = [
      `[CROSS-REFERENCE MATRIX - ${domain} | Bates Indexed: ${exhibitCount} doc(s)]`,
      `Primary Dates (${pDates.length}): ${pDates.join(', ') || 'None'}`,
      `Reference Dates (${rDates.length}): ${rDates.join(', ') || 'None'}`,
      unmatchedDates.length > 0
        ? `FLAG - Dates in primary not matched verbatim in exhibits: ${unmatchedDates.join(', ')}`
        : 'Dates aligned or single-source.',
      `Primary Amounts (${pMoney.length}): ${pMoney.join(', ') || 'None'}`,
      `Reference Amounts (${rMoney.length}): ${rMoney.join(', ') || 'None'}`,
      unmatchedMoney.length > 0
        ? `FLAG - Monetary figures in primary not matched verbatim in exhibits: ${unmatchedMoney.join(', ')}`
        : 'Monetary figures aligned or single-source.',
    ].join('\n');

    if (!modelCfg) {
      return {
        primary: deterministicFindings,
        secondary: deterministicFindings,
        metrics: {
          dateFlags: unmatchedDates.length,
          amountFlags: unmatchedMoney.length,
          mode: 'offline',
        },
      };
    }

    const systemPrompt = [
      `You are a rigorous ${domain} Cross-Reference Auditor inside Graphite Studio.`,
      `Compare the primary document against every wired exhibit, ledger, or reference document.`,
      `Report: (1) Direct factual/date/number contradictions with exact quotes, (2) Missing clauses or unsupported assertions, (3) Actionable remediation steps.`,
      `Reply strictly in English with precise bulleted evidence.`,
    ].join('\n');

    const userPrompt = [
      checklist ? `MANDATORY CHECKLIST:\n${checklist}` : '',
      `DETERMINISTIC PRE-SCAN:\n${deterministicFindings}`,
      `PRIMARY DOCUMENT:\n${primaryDocs || '(none wired)'}`,
      `REFERENCE EXHIBITS & LEDGERS:\n${refDocs || '(none wired)'}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    let acc = '';
    const audit = await adapter.streamCompletion(
      { ...modelCfg, systemPrompt, userPrompt },
      (chunk) => {
        if (chunk.delta) {
          acc += chunk.delta;
          onStream(acc);
        }
      },
      signal
    );
    return {
      primary: audit,
      secondary: deterministicFindings,
      metrics: {
        dateFlags: unmatchedDates.length,
        amountFlags: unmatchedMoney.length,
        model: modelCfg.model,
      },
    };
  }

  if (type === 'stickyNote') {
    const body = String(f.body || '').trim();
    return {
      primary: '',
      metrics: { words: countWords(body), noteOnly: true },
    };
  }

  if (type === 'calendarNode') {
    const horizon = Math.max(1, Number(f.horizonDays || 30));
    const events = loadCalendarEvents();
    const brief = formatScheduleBrief(events, horizon);
    return {
      primary: brief,
      secondary: JSON.stringify(events, null, 2),
      metrics: { events: events.length, horizonDays: horizon },
    };
  }

  if (type === 'workTracker') {
    const clientName = String(f.clientName || 'Client Matter');
    const role = String(f.billingRole || 'Principal');
    const currency = String(f.currency || '$');
    const hourlyRate = Math.max(0, Number(f.hourlyRate || 0));
    const perPageRate = Math.max(0, Number(f.perPageRate || 0));
    const minutes = Math.max(0, Number(f.minutesWorked || 0));

    const incomingProse = (incoming['in-prose'] ?? []).join('\n\n');
    const incomingCanon = (incoming['in-canon'] ?? []).join('\n\n');
    const wiredWords = countWords(`${incomingProse}\n${incomingCanon}`);
    const autoPages = wiredWords > 0 ? Math.max(1, Math.ceil(wiredWords / 250)) : 0;

    let loggedItems: Array<{ date: string; minutes: number; pages: number; description: string }> = [];
    try {
      const parsed = JSON.parse(String(f.timeLogJson || '[]'));
      if (Array.isArray(parsed)) loggedItems = parsed;
    } catch {
      loggedItems = [];
    }
    const loggedMinutes = loggedItems.reduce((acc, it) => acc + Math.max(0, Number(it.minutes) || 0), 0);
    const loggedPages = loggedItems.reduce((acc, it) => acc + Math.max(0, Number(it.pages) || 0), 0);
    const pages = Math.max(autoPages, Math.max(0, Number(f.pagesReviewed || 0))) + loggedPages;
    const totalMinutes = minutes + loggedMinutes;
    // Standard legal 0.1-hour (6-minute) billing increments
    const totalHours = Math.ceil(totalMinutes / 6) / 10;
    const timeAmount = Number((totalHours * hourlyRate).toFixed(2));
    const pageAmount = Number((pages * perPageRate).toFixed(2));
    const grandTotal = Number((timeAmount + pageAmount).toFixed(2));
    const workSummary = String(f.workSummary || 'Document drafting, review, and analysis').trim();
    const timerState = String(f.timerState || 'idle');
    const encryptedSeal = String(f.encryptedSeal || '');

    const payload = {
      kind: 'graphite-work-ledger',
      clientName,
      billingRole: role,
      currency,
      hourlyRate,
      perPageRate,
      minutesWorked: totalMinutes,
      billableHours: totalHours,
      pagesReviewed: pages,
      wiredWords,
      workSummary,
      lineItems: [
        ...(totalHours > 0 && hourlyRate > 0
          ? [{ description: `${role} - ${workSummary} (${totalMinutes} min / ${totalHours.toFixed(1)}h)`, qty: totalHours, unitPrice: hourlyRate, amount: timeAmount }]
          : []),
        ...(pages > 0 && perPageRate > 0
          ? [{ description: `Document review & production (${pages} pages)`, qty: pages, unitPrice: perPageRate, amount: pageAmount }]
          : []),
      ],
      totalAmount: grandTotal,
      loggedSessions: loggedItems,
    };

    const brief = [
      `[WORK & BILLABLE LEDGER: ${clientName}]`,
      `Timekeeper: ${role}`,
      `Time Logged: ${totalMinutes} min (${totalHours.toFixed(1)} billable hrs @ ${currency}${hourlyRate}/hr = ${currency}${timeAmount.toFixed(2)})`,
      `Pages Reviewed / Created: ${pages} (~${wiredWords.toLocaleString()} wired words)${perPageRate > 0 ? ` @ ${currency}${perPageRate}/pg = ${currency}${pageAmount.toFixed(2)}` : ''}`,
      `Work Performed: ${workSummary}`,
      `Timer Status: ${timerState.toUpperCase()}${encryptedSeal ? ` (Encrypted Audit Seal: ${encryptedSeal.slice(0, 16)}...)` : ''}`,
      `Estimated Billable Total: ${currency}${grandTotal.toFixed(2)}`,
    ].join('\n');

    return {
      primary: brief,
      secondary: JSON.stringify(payload, null, 2),
      metrics: {
        minutes: totalMinutes,
        hours: totalHours,
        pages,
        total: `${currency}${grandTotal.toFixed(2)}`,
      },
    };
  }

  if (type === 'invoiceNode') {
    const invNum = String(f.invoiceNumber || 'INV-2026-001');
    const issuer = String(f.issuerName || 'Graphite Practice Desk');
    let client = String(f.clientName || '').trim();
    let currency = String(f.currency || '$');
    const dueDate = String(f.dueDate || 'Net 15');
    const taxPct = Math.max(0, Number(f.taxRatePct || 0));
    const paymentNotes = String(f.paymentNotes || '').trim();

    const items: Array<{ description: string; qty: number; unitPrice: number; amount: number }> = [];

    for (const rawPayload of incoming['in-payload'] ?? []) {
      try {
        const parsed = JSON.parse(rawPayload) as {
          kind?: string;
          clientName?: string;
          currency?: string;
          lineItems?: Array<{ description: string; qty: number; unitPrice: number; amount: number }>;
        };
        if (parsed.clientName && !client) client = parsed.clientName;
        if (parsed.currency) currency = parsed.currency;
        if (Array.isArray(parsed.lineItems)) {
          items.push(...parsed.lineItems);
        }
      } catch {
        // Ignore non-JSON payloads
      }
    }

    // Parse optional extra CSV line items (Description, Qty, UnitPrice)
    const extraLines = String(f.extraItemsCsv || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    for (const line of extraLines) {
      const parts = line.split(',').map((p) => p.trim());
      if (parts.length >= 3) {
        const qty = Number(parts[1]) || 1;
        const unitPrice = Number(parts[2]) || 0;
        items.push({
          description: parts[0],
          qty,
          unitPrice,
          amount: Number((qty * unitPrice).toFixed(2)),
        });
      }
    }

    const subtotal = Number(items.reduce((s, it) => s + it.amount, 0).toFixed(2));
    const taxAmount = Number(((subtotal * taxPct) / 100).toFixed(2));
    const total = Number((subtotal + taxAmount).toFixed(2));
    const dateStr = new Date().toISOString().slice(0, 10);

    const tableRows =
      items.length > 0
        ? items
            .map(
              (it) =>
                `| ${it.description} | ${it.qty} | ${currency}${it.unitPrice.toFixed(2)} | ${currency}${it.amount.toFixed(2)} |`
            )
            .join('\n')
        : `| Professional Services (wire a Work Tracker node for itemized hours & pages) | 1 | ${currency}0.00 | ${currency}0.00 |`;

    const invoiceMd = [
      `# INVOICE ${invNum}`,
      ``,
      `**From:** ${issuer}`,
      `**Bill To:** ${client || 'Client Name'}`,
      `**Issue Date:** ${dateStr} | **Terms / Due:** ${dueDate}`,
      ``,
      `| Description | Qty | Unit Rate | Amount |`,
      `| --- | ---: | ---: | ---: |`,
      tableRows,
      ``,
      `**Subtotal:** ${currency}${subtotal.toFixed(2)}`,
      ...(taxPct > 0 ? [`**Tax (${taxPct}%):** ${currency}${taxAmount.toFixed(2)}`] : []),
      `**TOTAL DUE:** ${currency}${total.toFixed(2)}`,
      ``,
      paymentNotes ? `> ${paymentNotes}` : '',
    ]
      .filter((l) => l !== '')
      .join('\n');

    return {
      primary: invoiceMd,
      secondary: JSON.stringify(
        { invoiceNumber: invNum, issuer, client, date: dateStr, dueDate, currency, subtotal, taxAmount, total, items },
        null,
        2
      ),
      metrics: {
        items: items.length,
        total: `${currency}${total.toFixed(2)}`,
      },
    };
  }

  if (type === 'messagingHub') {
    const platform = String(f.platform || 'Discord Webhook');
    const url = String(f.endpointUrl || '').trim();
    const channel = String(f.recipientOrChannel || '#general').trim();
    const fromNumber = String(f.senderNumber || '').trim();
    const tokenRef = String(f.authTokenRef || '').trim();
    const dryRun = Boolean(f.dryRun);
    const wiredText = [
      ...(incoming['in-prose'] ?? []),
      ...(incoming['in-canon'] ?? []),
      ...(incoming['in-payload'] ?? []),
    ]
      .filter(Boolean)
      .join('\n\n')
      .trim();
    const template = String(f.messageTemplate || '{{INPUT}}');
    const messageText = template.includes('{{INPUT}}')
      ? template.replaceAll('{{INPUT}}', wiredText || '(no upstream content wired)')
      : `${template}${wiredText ? `\n\n${wiredText}` : ''}`;

    // SECURITY: Never read raw tokens from node fields; only resolve secret key references via adapter.getSecret()
    const looksLikeRawSecret =
      /^(?:Bearer\s+|sk-|xox[bpa]-|ghp_|EAA|AC[0-9a-f]{32}:|\d{8,}:[A-Za-z0-9_-]{20,})/i.test(tokenRef) ||
      tokenRef.length > 64;
    if (looksLikeRawSecret) {
      throw new Error(
        'Security Guard: Do not paste raw API tokens into the Messaging Hub node field. Store the token in Engine Secrets under a short key name (e.g. "slack_bot_token" or "twilio_credentials") and enter only that key name here.'
      );
    }
    const resolvedSecret = tokenRef ? (await adapter.getSecret(tokenRef))?.trim() || '' : '';

    // Build platform-appropriate body & headers (Twilio uses Basic Auth + application/x-www-form-urlencoded)
    const isTwilio = platform.startsWith('Twilio');
    const headers: Record<string, string> = {};
    let bodyPayload = '';

    if (isTwilio) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      if (resolvedSecret) {
        const b64 = typeof btoa === 'function' ? btoa(resolvedSecret) : Buffer.from(resolvedSecret).toString('base64');
        headers.Authorization = `Basic ${b64}`;
      }
      const params = new URLSearchParams();
      params.set('To', channel);
      if (fromNumber) params.set('From', fromNumber);
      params.set('Body', messageText);
      bodyPayload = params.toString();
    } else {
      headers['Content-Type'] = 'application/json';
      if (resolvedSecret) {
        headers.Authorization = resolvedSecret.startsWith('Bearer ') ? resolvedSecret : `Bearer ${resolvedSecret}`;
      }
      let bodyObj: Record<string, unknown> = { content: messageText };
      if (platform.startsWith('Slack') || platform.startsWith('Microsoft Teams')) {
        bodyObj = { text: messageText, channel };
      } else if (platform.startsWith('Telegram')) {
        bodyObj = { chat_id: channel, text: messageText };
      } else if (platform.startsWith('WhatsApp')) {
        bodyObj = { messaging_product: 'whatsapp', to: channel, type: 'text', text: { body: messageText } };
      } else if (platform.startsWith('Signal')) {
        bodyObj = { message: messageText, recipients: [channel] };
      } else if (platform.startsWith('Matrix')) {
        bodyObj = { msgtype: 'm.text', body: messageText };
      }
      bodyPayload = JSON.stringify(bodyObj, null, 2);
    }

    if (dryRun || !url) {
      const preview = [
        `[MESSAGING DRY RUN - ${platform}]`,
        `Target: ${url || '(set Webhook / Bot API URL)'} | Channel: ${channel}`,
        `Secret Ref: ${tokenRef || '(none)'} -> ${resolvedSecret ? 'Resolved via OS Keyring/Secrets' : 'Not set'}`,
        `Content-Type: ${headers['Content-Type']}`,
        `Payload:\n${bodyPayload}`,
      ].join('\n');
      return {
        primary: preview,
        secondary: messageText,
        metrics: { platform, dryRun: true, chars: messageText.length, secretResolved: Boolean(resolvedSecret) },
      };
    }

    const res = await adapter.dispatchWebhook({
      url,
      method: 'POST',
      headers,
      body: bodyPayload,
    });
    return {
      primary: `SENT via ${platform} -> HTTP ${res.status}\n${res.body.slice(0, 600)}`,
      secondary: messageText,
      metrics: { platform, status: res.status, chars: messageText.length },
    };
  }

  // =========================================================================
  // PRO CREATOR PACK EXECUTION
  // =========================================================================
  if (type === 'bookStyleTransposer') {
    const sourceRaw = (incoming['in-prose'] ?? []).join('\n\n') || String(f.manualSourceBook || '');
    const voiceDirective = (incoming['in-voice'] ?? []).join('\n\n').trim();
    const canonRaw = (incoming['in-canon'] ?? []).join('\n\n').trim();
    const negativeRaw = (incoming['in-negative'] ?? []).join(', ').trim();
    const reformatChapters = String(f.reformatChapters ?? 'yes') !== 'no';
    const minRetentionPct = Number(f.minRetentionPct ?? 75);

    // Resolve target AuthorStyleProfile from upstream authorStyleProfile node (if connected)
    let targetProfileId = 'stephen-king';
    for (const e of edges) {
      if (e.target === node.id && e.targetHandle === 'in-voice') {
        const src = nodeMap.get(e.source);
        if (src?.data.nodeType === 'authorStyleProfile') {
          targetProfileId = String(src.data.fields.profileId || 'stephen-king');
        }
      }
    }
    const profile = resolveAuthorProfile(targetProfileId);
    const allChapters = splitBookIntoChapters(sourceRaw);

    // Parse chapterRange ("all", "1-3", "2", "1,3")
    const rangeSpec = String(f.chapterRange || 'all').trim().toLowerCase();
    const selectedChapters =
      !rangeSpec || rangeSpec === 'all'
        ? allChapters
        : allChapters.filter((ch) => {
            const parts = rangeSpec.split(',').map((p) => p.trim());
            return parts.some((part) => {
              const dash = part.match(/^(\d+)\s*-\s*(\d+)$/);
              if (dash) return ch.index >= Number(dash[1]) && ch.index <= Number(dash[2]);
              return Number(part) === ch.index;
            });
          });

    if (selectedChapters.length === 0) {
      const emptyMsg = '[BOOK STYLE TRANSPOSER] No source chapters supplied. Wire an Imported Draft or paste chapters in manualSourceBook.';
      return {
        primary: emptyMsg,
        secondary: emptyMsg,
        byHandle: { 'out-prose': emptyMsg, 'out-audit': emptyMsg },
        metrics: { chapters: 0, mode: modelCfg ? 'model' : 'offline' },
      };
    }

    const extraBans = negativeRaw
      ? negativeRaw.split(/[,\n]+/).map((s) => s.trim()).filter(Boolean)
      : [];

    if (!modelCfg) {
      const chapterBriefs = selectedChapters.map((ch) => {
        const anchors = extractInvariantAnchors(ch.text);
        return [
          `## ${ch.title} (${ch.wordCount}w)`,
          `- Invariant Entities (${anchors.entities.length}): ${anchors.entities.join(', ') || 'none extracted'}`,
          `- Paragraph Beats: ${anchors.beatCount} | Dialogue Present: ${anchors.dialoguePresent ? 'yes' : 'no'}`,
        ].join('\n');
      });
      const offlineAudit = [
        `[BOOK STYLE TRANSPOSER — OFFLINE BLUEPRINT READY]`,
        `Target Author: ${profile.name} (${profile.targetSentenceRange[0]}-${profile.targetSentenceRange[1]}w/sentence)`,
        `Chapters Queued: ${selectedChapters.length} / ${allChapters.length} (${selectedChapters.reduce((a, c) => a + c.wordCount, 0)} source words)`,
        `Anti-Caricature Bans: ${extraBans.join(', ') || profile.antiCaricatureBans.join(', ') || 'none'}`,
        '',
        ...chapterBriefs,
      ].join('\n');
      return {
        primary: sourceRaw,
        secondary: offlineAudit,
        byHandle: { 'out-prose': sourceRaw, 'out-audit': offlineAudit },
        metrics: {
          chapters: selectedChapters.length,
          words: countWords(sourceRaw),
          author: profile.name,
          mode: 'offline',
        },
      };
    }

    const budget = resolveContextBudget(modelCfg.provider);
    const boundedCanon = canonRaw ? canonRaw.slice(0, budget.canonMaxChars) : '';
    const transposedParts: string[] = [];
    const fidelityReports = [];
    const continuityLines: string[] = [];
    const chapterFailures: { chapter: string; reason: string }[] = [];
    let failuresMessage = '';

    for (const ch of selectedChapters) {
      if (signal?.aborted) break;
      const anchors = extractInvariantAnchors(ch.text);
      const { systemPrompt, userPrompt, maxTokens } = buildTransposerPrompts({
        chapter: ch,
        anchors,
        voiceDirective: voiceDirective || buildStyleBlueprint({ profileId: targetProfileId }).voiceDirective,
        canonContext: boundedCanon,
        blacklist: negativeRaw,
        rollingContinuity: continuityLines.slice(-6).join('\n'),
        reformatChapters,
      });

      try {
        let acc = '';
        const rawOut = await adapter.streamCompletion(
          { ...modelCfg, maxTokens, systemPrompt, userPrompt },
          (chunk) => {
            if (chunk.delta) {
              acc += chunk.delta;
              onStream([...transposedParts, acc].join('\n\n'));
            }
          },
          signal
        );
        const cleanOut = normalizeStudioProseOutput(rawOut);
        transposedParts.push(cleanOut);
        continuityLines.push(buildChapterContinuityLine(ch, cleanOut));
        fidelityReports.push(
          verifyPlotFidelity({
            chapterTitle: ch.title,
            sourceText: ch.text,
            transposedText: cleanOut,
            profile,
            minRetentionPct,
            extraBans,
          })
        );
      } catch (err) {
        // A provider timeout on chapter 9 must not destroy chapters 1-8. Record why this chapter
        // failed, keep what was already transposed, and stop rather than emitting a bare "error".
        const reason = err instanceof Error ? err.message : String(err);
        chapterFailures.push({ chapter: ch.title, reason });
        failuresMessage = [
          `[BOOK STYLE TRANSPOSER — FAILED AT ${ch.title}]`,
          `Reason: ${reason}`,
          `Completed: ${transposedParts.length}/${selectedChapters.length} chapters before the failure.`,
          `Model: ${modelCfg.model} (${modelCfg.provider}). Retry once the provider recovers; finished chapters are kept.`,
        ].join('\n');
        if (transposedParts.length === 0) {
          return {
            primary: failuresMessage,
            secondary: failuresMessage,
            byHandle: { 'out-prose': failuresMessage, 'out-audit': failuresMessage },
            blocked: true,
            metrics: {
              chapters: 0,
              failedChapter: ch.title,
              error: reason,
              model: modelCfg.model,
            },
          };
        }
        break;
      }
    }

    const fullTransposed = transposedParts.join('\n\n');
    const avgRetention =
      fidelityReports.length > 0
        ? Math.round(fidelityReports.reduce((s, r) => s + r.entityRetentionPct, 0) / fidelityReports.length)
        : 100;
    const passedCount = fidelityReports.filter((r) => r.passed).length;
    const auditLines = [
      `[BOOK STYLE TRANSPOSER — PLOT FIDELITY & VOICE AUDIT]`,
      `Target Author: ${profile.name} | Chapters Transposed: ${fidelityReports.length} | Passed: ${passedCount}/${fidelityReports.length} | Avg Entity Retention: ${avgRetention}%`,
      '',
      ...fidelityReports.map(
        (r) =>
          `- ${r.chapterTitle}: ${r.passed ? 'PASS' : 'REVIEW'} | ${r.sourceWords}w -> ${r.outputWords}w (${Math.round(r.lengthRatio * 100)}%) | Entities ${r.entityRetentionPct}% | Avg Sent ${r.actualAvgSentence}w (target ${r.targetAvgSentence[0]}-${r.targetAvgSentence[1]}w) | Slop ${r.slopScore}/100${r.issues.length ? ` | Issues: ${r.issues.join('; ')}` : ''}`
      ),
      ...(chapterFailures.length
        ? [
            '',
            `STOPPED EARLY: ${chapterFailures.length} chapter(s) not transposed — ${chapterFailures
              .map((f) => `${f.chapter}: ${f.reason}`)
              .join('; ')}`,
            'Chapters listed above are complete and safe to keep. Re-run to resume from the failure.',
          ]
        : []),
    ].join('\n');

    return {
      primary: fullTransposed,
      secondary: auditLines,
      byHandle: { 'out-prose': fullTransposed, 'out-audit': auditLines },
      blocked: passedCount < fidelityReports.length || chapterFailures.length > 0,
      metrics: {
        chapters: fidelityReports.length,
        passedChapters: passedCount,
        avgRetentionPct: avgRetention,
        words: countWords(fullTransposed),
        author: profile.name,
        model: modelCfg.model,
        ...(chapterFailures.length ? { error: chapterFailures[0].reason, failedChapters: chapterFailures.length } : {}),
      },
    };
  }

  if (type === 'batchChapterRunner') {
    const threshold = Number(f.maxAllowedScore ?? 22);
    const manuscript = [...(incoming['in-prose'] ?? []), String(f.manualManuscript || '')]
      .filter((s) => s.trim().length > 0)
      .join('\n\n');
    const res = runBatchChapterAudit(manuscript, threshold);
    return {
      primary: res.markdownReport,
      secondary: res.csvPayload,
      metrics: {
        chapters: res.results.length,
        passed: res.passedCount,
        avgSlop: res.avgSlop,
      },
    };
  }

  if (type === 'vectorVaultSearch') {
    const query = String(f.query || '').trim();
    const topK = Math.max(1, Math.min(20, Number(f.topK ?? 5) || 5));
    const docs: Array<{ source: string; text: string }> = [];
    (incoming['in-canon'] ?? []).forEach((text, i) => docs.push({ source: `Wired Canon #${i + 1}`, text }));
    (incoming['in-prose'] ?? []).forEach((text, i) => docs.push({ source: `Wired Draft #${i + 1}`, text }));
    if (String(f.inlineCorpus || '').trim()) {
      docs.push({ source: 'Inline Vault Notes', text: String(f.inlineCorpus) });
    }
    const res = runDeterministicVectorSearch(query, docs, topK);
    return {
      primary: res.report,
      secondary: JSON.stringify(res.hits, null, 2),
      metrics: { hits: res.hits.length, sources: docs.length, mode: 'local-tfidf' },
    };
  }

  if (type === 'modelArenaComparator') {
    const threshold = Number(f.threshold ?? 20);
    const candidates: Array<{ label: string; draft: string }> = [];
    (incoming['in-prose'] ?? []).forEach((draft, idx) => {
      candidates.push({ label: `Wired Model #${idx + 1}`, draft });
    });
    if (String(f.candidateADraft || '').trim()) {
      candidates.push({ label: String(f.candidateALabel || 'Candidate A'), draft: String(f.candidateADraft) });
    }
    if (String(f.candidateBDraft || '').trim()) {
      candidates.push({ label: String(f.candidateBLabel || 'Candidate B'), draft: String(f.candidateBDraft) });
    }
    const res = runModelArenaComparison(candidates, threshold);
    return {
      primary: res.report,
      secondary: res.winner?.draft ?? '',
      metrics: {
        candidates: res.ranked.length,
        winner: res.winner?.label ?? 'None',
        bestSlop: res.winner?.slopScore ?? 0,
      },
    };
  }

  if (type === 'epubTypesetter') {
    const manuscript = [...(incoming['in-prose'] ?? []), String(f.manualManuscript || '')]
      .filter((s) => s.trim().length > 0)
      .join('\n\n');
    const frontBack = (incoming['in-canon'] ?? []).join('\n\n').trim();
    const fullText = [frontBack, manuscript].filter(Boolean).join('\n\n');
    const title = String(f.bookTitle || 'Untitled Book').trim();
    const author = String(f.author || 'Author').trim();
    const built = buildEpubBytes({
      title,
      subtitle: String(f.subtitle || ''),
      author,
      language: String(f.language || 'en'),
      isbn: String(f.isbn || ''),
      manuscript: fullText,
    });
    const tocLines = built.chapters.map((c) => `${c.index}. ${c.title} (${c.words} words)`);
    const summary = [
      `=== EPUB 3 TYPESET READY: ${title} ===`,
      `Author: ${author} | Chapters: ${built.chapters.length} | Words: ${built.totalWords.toLocaleString()} | Est. Print Pages: ~${built.estPrintPages} | EPUB Size: ${(built.bytes.byteLength / 1024).toFixed(1)} KB`,
      '',
      'TABLE OF CONTENTS:',
      ...tocLines,
    ].join('\n');
    return {
      primary: summary,
      secondary: JSON.stringify(
        {
          title,
          author,
          chapters: built.chapters.length,
          totalWords: built.totalWords,
          estPrintPages: built.estPrintPages,
          epubBytes: built.bytes.byteLength,
        },
        null,
        2
      ),
      metrics: {
        chapters: built.chapters.length,
        words: built.totalWords,
        pages: built.estPrintPages,
        epubKb: Math.round((built.bytes.byteLength / 1024) * 10) / 10,
      },
    };
  }

  // =========================================================================
  // LEGAL PRACTICE PACK EXECUTION
  // =========================================================================
  if (type === 'piiRedactionVault') {
    const raw = [...(incoming['in-prose'] ?? []), ...(incoming['in-canon'] ?? []), String(f.manualText || '')]
      .filter((s) => s.trim().length > 0)
      .join('\n\n---\n\n');
    const res = runPiiRedaction(raw, String(f.customNames || ''));
    return {
      primary: res.redactedText,
      secondary: res.vaultMapJson,
      metrics: {
        redactions: res.redactionCount,
        categories: Object.keys(res.categoriesFound).length,
        mode: 'zero-ai-offline',
      },
    };
  }

  if (type === 'contractPlaybookRedliner') {
    const contractText = [...(incoming['in-prose'] ?? []), String(f.manualContract || '')]
      .filter((s) => s.trim().length > 0)
      .join('\n\n');
    const playbookRules = [...(incoming['in-canon'] ?? []), String(f.playbookRules || '')]
      .filter((s) => s.trim().length > 0)
      .join('\n');
    const det = runContractPlaybookAudit(contractText, playbookRules);

    if (!modelCfg) {
      return {
        primary: det.report,
        secondary: det.report,
        metrics: { riskScore: det.riskScore, missingClauses: det.missingCount, redFlags: det.redFlags.length },
      };
    }

    const systemPrompt =
      'You are a commercial contracts counsel inside Graphite Studio. Review the incoming agreement against the deterministic playbook findings and draft concise, surgical fallback redline clauses. No fluff.';
    const userPrompt = `AGREEMENT TYPE: ${String(f.contractType || 'Commercial Agreement')}\n\nDETERMINISTIC AUDIT:\n${det.report}\n\nCONTRACT EXCERPT:\n${contractText.slice(0, 10000)}`;
    let acc = '';
    const aiNotes = await adapter.streamCompletion(
      { ...modelCfg, systemPrompt, userPrompt },
      (ch) => {
        if (ch.delta) {
          acc += ch.delta;
          onStream(acc);
        }
      },
      signal
    );
    const combined = `${det.report}\n\n=== COUNSEL AI REDLINE NOTES (${modelCfg.model}) ===\n${aiNotes}`;
    return {
      primary: combined,
      secondary: aiNotes,
      metrics: { riskScore: det.riskScore, missingClauses: det.missingCount, redFlags: det.redFlags.length },
    };
  }

  if (type === 'factChronologyBuilder') {
    const raw = [...(incoming['in-canon'] ?? []), ...(incoming['in-prose'] ?? []), String(f.rawRecords || '')]
      .filter((s) => s.trim().length > 0)
      .join('\n');
    const res = buildFactChronology(raw, String(f.currency || '$'));
    return {
      primary: res.markdown,
      secondary: res.csv,
      metrics: { events: res.entries.length, damages: res.totalDamages },
    };
  }

  if (type === 'citationStatuteVerifier') {
    const draft = [...(incoming['in-prose'] ?? []), String(f.manualDraft || '')]
      .filter((s) => s.trim().length > 0)
      .join('\n\n');
    const sources = [...(incoming['in-canon'] ?? []), String(f.manualSources || '')]
      .filter((s) => s.trim().length > 0)
      .join('\n\n');
    const res = verifyCitationsAndExhibits(draft, sources);
    return {
      primary: res.report,
      secondary: res.passed ? draft : `[BLOCKED BY CITATION GATE]\n${res.report}`,
      metrics: { passed: res.passed, verified: res.verifiedCount, unverified: res.unverified.length },
      blocked: !res.passed,
    };
  }

  if (type === 'intakeDocumentAssembler') {
    const intake = [...(incoming['in-canon'] ?? []), ...(incoming['in-prose'] ?? []), String(f.intakeFields || '')]
      .filter((s) => s.trim().length > 0)
      .join('\n');
    const templateKind = String(f.templateKind || 'Formal Letter of Demand');
    const jurisdiction = String(f.jurisdiction || 'Commercial Division');
    const det = assembleLegalDocument(templateKind, intake, jurisdiction);

    if (!modelCfg) {
      return {
        primary: det.assembled,
        secondary: JSON.stringify({ templateKind, jurisdiction, fieldsParsed: det.fieldsParsed }, null, 2),
        metrics: { words: countWords(det.assembled), fieldsParsed: det.fieldsParsed, mode: 'offline' },
      };
    }

    const systemPrompt = `You are a legal drafting assistant inside Graphite Studio. Refine this ${templateKind} for ${jurisdiction} while keeping every exact date, party name, and dollar amount unchanged.`;
    let acc = '';
    const refined = await adapter.streamCompletion(
      { ...modelCfg, systemPrompt, userPrompt: det.assembled },
      (ch) => {
        if (ch.delta) {
          acc += ch.delta;
          onStream(acc);
        }
      },
      signal
    );
    return {
      primary: refined,
      secondary: JSON.stringify({ templateKind, jurisdiction, fieldsParsed: det.fieldsParsed }, null, 2),
      metrics: { words: countWords(refined), fieldsParsed: det.fieldsParsed, model: modelCfg.model },
    };
  }

  // =========================================================================
  // PROJECT MANAGEMENT & OPERATIONS PACK EXECUTION
  // =========================================================================
  if (type === 'kanbanTaskBoard') {
    const raw = [...(incoming['in-canon'] ?? []), ...(incoming['in-prose'] ?? []), String(f.tasksList || '')]
      .filter((s) => s.trim().length > 0)
      .join('\n');
    const res = runKanbanBoard(raw, String(f.sprintName || 'Current Sprint'), Number(f.capacityHours ?? 40) || 40);
    return {
      primary: res.report,
      secondary: res.calendarEventsJson,
      metrics: {
        tasks: res.tasks.length,
        donePct: res.donePct,
        blocked: res.blockedCount,
        hours: res.totalHours,
      },
    };
  }

  if (type === 'raidRiskMatrix') {
    const raw = [...(incoming['in-canon'] ?? []), ...(incoming['in-prose'] ?? []), String(f.raidEntries || '')]
      .filter((s) => s.trim().length > 0)
      .join('\n');
    const res = runRaidMatrix(raw, String(f.projectName || 'Project Delivery'));
    return {
      primary: res.report,
      secondary: res.report,
      metrics: { items: res.items.length, critical: res.criticalCount },
    };
  }

  if (type === 'meetingMinutesExtractor') {
    const raw = [...(incoming['in-prose'] ?? []), ...(incoming['in-canon'] ?? []), String(f.rawTranscript || '')]
      .filter((s) => s.trim().length > 0)
      .join('\n');
    const det = extractMeetingMinutes(raw, String(f.meetingTitle || 'Project Sync'));
    return {
      primary: det.report,
      secondary: det.kanbanLines || det.report,
      metrics: { decisions: det.decisions.length, actions: det.actions.length, questions: det.questions.length },
    };
  }

  if (type === 'sopApprovalGate') {
    const deliverable = [...(incoming['in-prose'] ?? []), ...(incoming['in-audit'] ?? [])]
      .filter((s) => s.trim().length > 0)
      .join('\n\n');
    const res = runSopApprovalGate(
      String(f.checklist || ''),
      deliverable,
      String(f.reviewerName || 'Approver')
    );
    return {
      primary: res.report,
      secondary: res.passed ? deliverable : `[BLOCKED BY SOP GATE]\n${res.report}`,
      metrics: {
        passed: res.passed,
        verified: res.checkedCount,
        total: res.totalCount,
        digest: res.auditHash,
      },
      blocked: !res.passed,
    };
  }

  return { primary: '' };
}

/**
 * Models wrap code in fences even when told not to. Strip a single fence layer rather than
 * refusing the output - losing a good answer to formatting is worse than a two-line repair.
 */
function stripCodeFence(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```[a-zA-Z0-9+#-]*\n([\s\S]*?)\n?```$/);
  return fenced ? fenced[1] : trimmed;
}

/**
 * The Offline Code Forge. Not an apology string: the task restated as a header, the contract
 * spelled out, and language-appropriate stubs, so the human starts from structure instead of
 * an empty buffer.
 */
function offlineScaffold(language: string, task: string, constraints: string): string {
  const safeTask = task || 'Describe the task in the What to Build field.';
  const comment = language === 'python' || language === 'bash' ? '#' : '//';
  const header = [
    `${comment} ZERO-AI SCAFFOLD - bodies are yours to write`,
    ...safeTask.split('\n').map((l) => `${comment} ${l}`),
  ];
  if (constraints) {
    header.push(`${comment}`, ...constraints.split('\n').map((l) => `${comment} ${l}`));
  }

  const body: string[] = [];
  switch (language) {
    case 'python':
      body.push(
        'def run(payload: dict) -> dict:',
        '    """Implement the task above. Raise on failure; never return a silent None."""',
        '    raise NotImplementedError("run() not implemented")'
      );
      break;
    case 'bash':
      body.push('set -euo pipefail', '', 'main() {', '  :', '}', '', 'main "$@"');
      break;
    case 'sql':
      body.push('-- implement the query above', 'SELECT 1;');
      break;
    case 'rust':
      body.push(
        '#[derive(Debug)]',
        'pub struct Payload {}',
        '',
        'pub fn run(payload: Payload) -> Result<(), Box<dyn std::error::Error>> {',
        '    todo!()',
        '}'
      );
      break;
    case 'go':
      body.push(
        'package main',
        '',
        'func Run(payload map[string]any) error {',
        '\treturn nil',
        '}'
      );
      break;
    default:
      body.push(
        'export interface Payload {',
        '  [key: string]: unknown;',
        '}',
        '',
        'export function run(payload: Payload): Payload {',
        '  throw new Error("run() not implemented");',
        '}'
      );
  }

  return [...header, '', ...body].join('\n');
}
