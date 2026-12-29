// AUTO-EXTRACTED from dagRunner.ts executeSingleNode (voiceNodes). Branch bodies are byte-identical;
// the split moved them, it did not rewrite them. NodeHandlers are looked up by node type.
import type { NodeExecContext, NodeExecResult, NodeHandler } from './context';
import { buildStyleBlueprint } from '../styleTransposer';
import { analyzeVoiceDna } from '../voiceDnaAnalyzer';

// one entry per node type; compound conditions map every type they matched
export const HANDLERS: Record<string, NodeHandler> = {
  voiceDna: voiceDnaHandler,
  voiceRules: voiceRulesHandler,
  authorStyleProfile: authorStyleProfileHandler,
};

async function voiceDnaHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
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

async function voiceRulesHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const out = `[VOICE & POV RULES]\nPOV & Tense: ${f.pov || 'Third-person limited, past tense'}\nSyntax Rules: ${f.syntaxRules || ''}\nSensory Rule: ${f.sensoryRule || 'Sensation before interpretation.'}`.trim();
    return { primary: out };
}

async function authorStyleProfileHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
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

