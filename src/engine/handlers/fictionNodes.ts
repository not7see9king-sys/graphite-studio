// AUTO-EXTRACTED from dagRunner.ts executeSingleNode (fictionNodes). Branch bodies are byte-identical;
// the split moved them, it did not rewrite them. NodeHandlers are looked up by node type.
import type { NodeExecContext, NodeExecResult, NodeHandler } from './context';
import { countWords } from '../voiceDnaAnalyzer';

// one entry per node type; compound conditions map every type they matched
export const HANDLERS: Record<string, NodeHandler> = {
  worldSetting: worldSettingHandler,
  deepCharacter: deepCharacterHandler,
  loreHistory: loreHistoryHandler,
  itemArtifact: itemArtifactHandler,
  faction: factionHandler,
  timelineState: timelineStateHandler,
  beatSheet: beatSheetHandler,
  dndEncounter: dndEncounterHandler,
  comicPageGuide: comicPageGuideHandler,
  whatIfSplitter: whatIfSplitterHandler,
  memoryBank: memoryBankHandler,
};

async function worldSettingHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const out = `[WORLD SETTING: ${f.worldName || 'Untitled World'}]\nGenre/Tone: ${f.genre || ''}\nCore Laws: ${f.coreLaws || ''}\nSensory Grounding: ${f.sensoryDetails || ''}\nNotes: ${f.notes || ''}`.trim();
    return { primary: out };
}

async function deepCharacterHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const out = `[CHARACTER: ${f.name || 'Unnamed'} — ${f.role || 'Protagonist'}]\nPublic Mask: ${f.publicMask || ''}\nCore Wound / Lie: ${f.coreWound || ''}\nWant vs Need: ${f.want || ''} / ${f.need || ''}\nVoice Tics: ${f.speechPattern || ''}\nPhysical Tell: ${f.physicalTell || ''}`.trim();
    return { primary: out };
}

async function loreHistoryHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const out = `[LORE / HISTORY: ${f.eraTitle || 'Era'}]\nOfficial Record: ${f.officialRecord || ''}\nHidden Truth: ${f.hiddenTruth || ''}\nPresent Consequence: ${f.consequence || ''}`.trim();
    return { primary: out };
}

async function itemArtifactHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const out = `[ARTIFACT / ITEM: ${f.itemName || 'Relic'}]\nForm & Material: ${f.appearance || ''}\nFunction / Power: ${f.function || ''}\nCost / Limitation: ${f.cost || ''}`.trim();
    return { primary: out };
}

async function factionHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const out = `[FACTION: ${f.factionName || 'Order'}]\nGoal: ${f.goal || ''}\nLeverage / Resources: ${f.resources || ''}\nInternal Fracture: ${f.weakness || ''}`.trim();
    return { primary: out };
}

async function timelineStateHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const out = `[CONTINUITY & TIMELINE STATE]\nClock / Location: ${f.sceneClock || ''}\nCharacter Conditions / Injuries: ${f.conditions || ''}\nInventory & Objects: ${f.inventory || ''}\nWho Knows What: ${f.secretsState || ''}`.trim();
    return { primary: out };
}

async function beatSheetHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const out = `[BEAT SHEET — ${f.templateName || 'Custom'}]\nScene Goal: ${f.sceneGoal || ''}\nBeats:\n${f.beats || ''}`.trim();
    return { primary: out };
}

async function dndEncounterHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const out = `[D&D / TTRPG ENCOUNTER: ${f.locationName || 'Location'}]\nParty Level & System: ${f.system || '5e'}\nThree Clues: ${f.threeClues || ''}\nThreat / Clock: ${f.threat || ''}\nRead-Aloud Sensory Hook: ${f.sensoryHook || ''}`.trim();
    return { primary: out };
}

async function comicPageGuideHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const out = `[COMIC SCRIPT SPEC: Page ${f.pageNumber || 1}]\nPanel Count: ${f.panelCount || 5}\nVisual Style: ${f.artStyle || ''}\nPanel Breakdown:\n${f.panels || ''}`.trim();
    return { primary: out };
}

async function whatIfSplitterHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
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

async function memoryBankHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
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

