import { parseProjectBundle, type GraphiteProjectBundle } from '@/engine/projectFile';

export type ValidShowcaseId =
  | 'gemini-neon'
  | 'gemma4-heretic-12b'
  | 'graphite-architect-8b'
  | 'graphite-architect-4b'
  | 'graphite-ssp-8b';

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
  'gemma4-heretic-12b': () => import('./showcases/gemma4-heretic-12b.json'),
  'graphite-architect-8b': () => import('./showcases/graphite-architect-8b.json'),
  'graphite-architect-4b': () => import('./showcases/graphite-architect-4b.json'),
  'graphite-ssp-8b': () => import('./showcases/graphite-ssp-8b.json'),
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
