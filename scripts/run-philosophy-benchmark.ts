import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { WebAdapter } from '@/adapters/webAdapter';
import { runDagPipeline } from '@/engine/dagRunner';
import type { GlobalEngineConfig, StudioEdge, StudioNode } from '@/engine/types';
import { runSlopGate } from '@/engine/slopGate';
import { countWords } from '@/engine/voiceDnaAnalyzer';

const modelName = process.argv[2];
const slug = process.argv[3];
if (!modelName || !slug) {
  console.error('Usage: vite-node run_philosophy_model.ts <ollama-model> <slug>');
  process.exit(1);
}

const DOCKER_URL = 'http://127.0.0.1:4173';
const OLLAMA_PROXY_URL = `${DOCKER_URL}/ollama`;

// 1. Verify isolated clean Docker container is live & serving the app + Ollama proxy
const appResp = await fetch(`${DOCKER_URL}/`);
if (!appResp.ok) {
  throw new Error(`Clean Docker container at ${DOCKER_URL} returned HTTP ${appResp.status}`);
}
const tagsResp = await fetch(`${OLLAMA_PROXY_URL}/api/tags`);
if (!tagsResp.ok) {
  throw new Error(`Clean Docker Ollama proxy at ${OLLAMA_PROXY_URL} returned HTTP ${tagsResp.status}`);
}
const tagsJson = (await tagsResp.json()) as { models?: Array<{ name: string }> };
const available = (tagsJson.models ?? []).map((m) => m.name);
if (!available.includes(modelName)) {
  throw new Error(`Model "${modelName}" not found in Ollama via Docker proxy. Available: ${available.join(', ')}`);
}

// 2. Load the exact Philosophy of Writing input template and scrub ALL previous outputs/state (100% clean slate)
const templatePath = resolve('/mnt/q/Projects/prosegraph-studio/docs/showcase/the_philosophy_of_writing.graphite.json');
const rawBundle = JSON.parse(readFileSync(templatePath, 'utf-8')) as {
  format: string;
  version: number;
  projectTitle: string;
  activePresetId: string | null;
  nodes: StudioNode[];
  edges: StudioEdge[];
};

const cleanNodes: StudioNode[] = rawBundle.nodes.map((n) => {
  const fields = { ...n.data.fields };
  let title = n.data.title;
  if (n.data.nodeType === 'memoryBank') {
    fields.rollingSummary = 'Comparative essay tracing writing from two heavy stone tablets to Graphite Studio.';
    fields.lockedFacts =
      '- Title: The Philosophy of Writing\n- Core contrast: Two stone tablets were heavy to carry everywhere yet publicly authoritative; modern devices put words in every pocket yet not all choose to follow them.\n- Cover all 6 eras with concrete benefits and drawbacks.';
    fields.styleDirectives =
      "Dry, concrete, tactile prose; South African spelling; plain hyphens; never use 'sovereign' (use 'foundational').";
    fields.openThreads =
      'Ensure Graphite Studio is presented honestly as structured craft architecture with real human responsibility.';
  } else if (n.data.nodeType === 'aiSynthesizer') {
    title = `Essay Drafter (${modelName})`;
  } else if (n.data.nodeType === 'manuscriptStudio') {
    fields.author = `Graphite Studio (${modelName}) [Clean Docker]`;
    fields.manualDraft = '';
  }
  return {
    ...n,
    data: {
      nodeType: n.data.nodeType,
      title,
      fields,
      status: 'idle',
      output: undefined,
      metrics: undefined,
      errorMessage: undefined,
      cacheHash: undefined,
    },
  };
});

// Keep clean linear edges so Manuscript Studio receives Surgical Rewriter output (and remove duplicate SlopGate->Manuscript edge if present)
const cleanEdges = rawBundle.edges.filter(
  (e) =>
    !(
      e.source.startsWith('slopGate_') &&
      e.target.startsWith('manuscriptStudio_')
    )
);

const engineConfig: GlobalEngineConfig = {
  provider: 'ollama',
  baseUrl: OLLAMA_PROXY_URL,
  model: modelName,
  temperature: 0.65,
  effort: 'medium',
  requestTimeoutSec: 300,
  apiKeyRef: '',
};

const adapter = new WebAdapter();
const t0 = Date.now();
console.log(`[CLEAN DOCKER TEST] Running "${modelName}" through ${OLLAMA_PROXY_URL}...`);

const nodeStatusMap = new Map<string, { ms: number; status: string }>();
const nodeStarts = new Map<string, number>();

const finalMap = await runDagPipeline({
  nodes: cleanNodes,
  edges: cleanEdges,
  mode: 'architect',
  engineConfig,
  adapter,
  forceRerun: true,
  callbacks: {
    onNodeStart: (id) => {
      nodeStarts.set(id, Date.now());
      const nd = cleanNodes.find((x) => x.id === id);
      console.log(`  -> [${nd?.data.nodeType}] ${nd?.data.title}`);
    },
    onNodeComplete: (id, patch) => {
      const ms = Date.now() - (nodeStarts.get(id) ?? Date.now());
      nodeStatusMap.set(id, { ms, status: String(patch.status ?? 'done') });
      const nd = cleanNodes.find((x) => x.id === id);
      console.log(`  <- [${nd?.data.nodeType}] ${patch.status} (${(ms / 1000).toFixed(1)}s)`);
    },
    onNodeError: (id, err) => {
      const nd = cleanNodes.find((x) => x.id === id);
      console.error(`  !! [${nd?.data.nodeType}] ERROR: ${err}`);
    },
  },
});

const totalSec = Number(((Date.now() - t0) / 1000).toFixed(1));

// Merge final node data back into full snapshot bundle
const finishedNodes: StudioNode[] = cleanNodes.map((n) => {
  const res = finalMap.get(n.id);
  if (!res) return n;
  const fields = { ...res.fields };
  if (n.data.nodeType === 'manuscriptStudio' && res.output) {
    fields.manualDraft = res.output;
  }
  return {
    ...n,
    data: {
      ...res,
      fields,
    },
  };
});

const draftNode = finishedNodes.find((n) => n.data.nodeType === 'aiSynthesizer')!;
const gateNode = finishedNodes.find((n) => n.data.nodeType === 'slopGate')!;
const auditNode = finishedNodes.find((n) => n.data.nodeType === 'hostileAuditor')!;
const rewriteNode = finishedNodes.find((n) => n.data.nodeType === 'surgicalRewriter')!;
const msNode = finishedNodes.find((n) => n.data.nodeType === 'manuscriptStudio')!;

// Also score the final rewritten Manuscript with Zero-AI Slop Gate for post-polish telemetry
const blacklistNode = finishedNodes.find((n) => n.data.nodeType === 'antiSlopBlacklist');
const customBanned = String(blacklistNode?.data.fields.bannedTerms || '')
  .split(/[,\n]/)
  .map((s) => s.trim())
  .filter(Boolean);
const finalProse = String(msNode.data.output || draftNode.data.output || '').trim();
const finalSlop = runSlopGate(finalProse, { customBlacklist: customBanned, threshold: 20 });
const finalWords = countWords(finalProse);

const outDir = resolve('/mnt/q/Projects/prosegraph-studio/docs/showcase');
mkdirSync(outDir, { recursive: true });

const snapshotPath = resolve(outDir, `the_philosophy_of_writing_${slug}.graphite.json`);
const essayPath = resolve(outDir, `the_philosophy_of_writing_${slug}.md`);
const summaryPath = resolve(outDir, `the_philosophy_of_writing_${slug}.summary.json`);

const snapshotBundle = {
  format: 'graphite-project',
  version: 1,
  savedAt: new Date().toISOString(),
  projectTitle: `The Philosophy of Writing (${modelName})`,
  activePresetId: null,
  nodes: finishedNodes,
  edges: cleanEdges,
  savedMemoryBanks: [],
};

writeFileSync(snapshotPath, JSON.stringify(snapshotBundle, null, 2), 'utf-8');
writeFileSync(essayPath, finalProse + '\n', 'utf-8');

const summary = {
  model: modelName,
  slug,
  environment: 'Clean Isolated Docker Container (graphite-studio:0.9.0-beta -> http://127.0.0.1:4173/ollama)',
  totalSec,
  draftWords: countWords(String(draftNode.data.output || '')),
  draftSlopScore: Number(gateNode.data.metrics?.score ?? -1),
  draftSlopPassed: Boolean(gateNode.data.metrics?.passed),
  draftSlopViolations: Number(gateNode.data.metrics?.violations ?? 0),
  draftSlopReport: String(gateNode.data.output || ''),
  auditorOutput: String(auditNode.data.output || ''),
  rewriterStatus: rewriteNode.data.status,
  finalWords,
  finalSlopScore: finalSlop.score,
  finalSlopPassed: finalSlop.passed,
  finalSlopViolations: finalSlop.violations.length,
  finalSlopReport: finalSlop.summary,
  snapshotPath,
  essayPath,
  timings: Object.fromEntries(nodeStatusMap.entries()),
};
writeFileSync(summaryPath, JSON.stringify(summary, null, 2), 'utf-8');

console.log('\n=== BENCHMARK COMPLETE ===');
console.log(
  JSON.stringify(
    {
      model: modelName,
      totalSec,
      draftWords: summary.draftWords,
      draftSlopScore: summary.draftSlopScore,
      finalWords: summary.finalWords,
      finalSlopScore: summary.finalSlopScore,
      rewriterStatus: summary.rewriterStatus,
      snapshotPath,
    },
    null,
    2
  )
);
