import { parseProjectBundle, type GraphiteProjectBundle } from '@/engine/projectFile';

export type ValidShowcaseId =
  | 'gemini-neon'
  | 'gemini-helium'
  | 'gemini-hydrogen'
  | 'gemini-carbon'
  | 'gemma4-12b'
  | 'gemma4-heretic-12b'
  | 'gemma3-abliterated-12b'
  | 'qwen35-latest'
  | 'wayfarer2-12b'
  | 'qwen3-abliterated-14b'
  | 'graphite-architect-8b'
  | 'graphite-architect-4b'
  | 'graphite-ssp-8b'
  | 'granite42-abliterated-8b'
  | 'dolphin3-8b'
  | 'magnum-v4-12b'
  | 'qwen35-abliterated-4b'
  | 'mistral-nemo-12b'
  | 'llama31-8b'
  | 'glm4-9b';

export interface LoadedPhilosophyShowcase {
  id: ValidShowcaseId;
  bundle: GraphiteProjectBundle;
  essayText: string;
  slopGateReport: string;
  auditorCritique: string;
  nodeCount: number;
  edgeCount: number;
}

const SHOWCASE_IMPORTERS: Record<ValidShowcaseId, () => Promise<{ default: unknown }>> = {
  'gemini-neon': () => import('./showcases/gemini-neon.json'),
  'gemini-helium': () => import('./showcases/gemini-helium.json'),
  'gemini-hydrogen': () => import('./showcases/gemini-hydrogen.json'),
  'gemini-carbon': () => import('./showcases/gemini-carbon.json'),
  'gemma4-12b': () => import('./showcases/gemma4-12b.json'),
  'gemma4-heretic-12b': () => import('./showcases/gemma4-heretic-12b.json'),
  'gemma3-abliterated-12b': () => import('./showcases/gemma3-abliterated-12b.json'),
  'qwen35-latest': () => import('./showcases/qwen35-latest.json'),
  'wayfarer2-12b': () => import('./showcases/wayfarer2-12b.json'),
  'qwen3-abliterated-14b': () => import('./showcases/qwen3-abliterated-14b.json'),
  'graphite-architect-8b': () => import('./showcases/graphite-architect-8b.json'),
  'graphite-architect-4b': () => import('./showcases/graphite-architect-4b.json'),
  'graphite-ssp-8b': () => import('./showcases/graphite-ssp-8b.json'),
  'granite42-abliterated-8b': () => import('./showcases/granite42-abliterated-8b.json'),
  'dolphin3-8b': () => import('./showcases/dolphin3-8b.json'),
  'magnum-v4-12b': () => import('./showcases/magnum-v4-12b.json'),
  'qwen35-abliterated-4b': () => import('./showcases/qwen35-abliterated-4b.json'),
  'mistral-nemo-12b': () => import('./showcases/mistral-nemo-12b.json'),
  'llama31-8b': () => import('./showcases/llama31-8b.json'),
  'glm4-9b': () => import('./showcases/glm4-9b.json'),
};

export function isValidShowcaseId(id: string): id is ValidShowcaseId {
  return Object.prototype.hasOwnProperty.call(SHOWCASE_IMPORTERS, id);
}

export async function loadPhilosophyShowcase(id: ValidShowcaseId): Promise<LoadedPhilosophyShowcase> {
  const mod = await SHOWCASE_IMPORTERS[id]();
  const raw = JSON.stringify(mod.default);
  const bundle = parseProjectBundle(raw);

  const msNode = bundle.nodes.find((n) => n.data.nodeType === 'manuscriptStudio');
  const gateNode = bundle.nodes.find((n) => n.data.nodeType === 'slopGate');
  const auditorNode = bundle.nodes.find((n) => n.data.nodeType === 'hostileAuditor');

  const essayText =
    msNode?.data.output ||
    String(msNode?.data.fields?.manualDraft || '') ||
    '';
  const slopGateReport = gateNode?.data.output || 'No Slop Gate report recorded.';
  const auditorCritique = auditorNode?.data.output || 'No Auditor critique recorded.';

  return {
    id,
    bundle,
    essayText,
    slopGateReport,
    auditorCritique,
    nodeCount: bundle.nodes.length,
    edgeCount: bundle.edges.length,
  };
}
