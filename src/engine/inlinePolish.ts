import type { AIRequestPayload, PlatformAdapter } from '@/adapters/types';
import { runSlopGate } from './slopGate';
import type { CodexEntry } from './types';

export type InlinePolishAction = 'tighten' | 'strip-filters' | 'show-dont-tell' | 'check-canon';

export interface InlinePolishResult {
  action: InlinePolishAction;
  original: string;
  proposed: string;
  notes: string;
  mode: 'ai' | 'offline';
}

function offlineStripFilters(text: string): { proposed: string; notes: string } {
  let out = text;
  // Strip common narrator-filter lead-ins cleanly
  out = out
    .replace(/\b(?:he|she|they|I)\s+(?:felt|noticed|realized|saw|heard)\s+(?:that\s+)?/gi, '')
    .replace(/\b(?:suddenly|just|somewhat|slightly|merely|nearly)\s+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  // Capitalise sentence start if a filter lead-in was trimmed
  out = out.replace(/(^|[.!?]\s+)([a-z])/g, (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);
  const changed = out !== text;
  return {
    proposed: out,
    notes: changed
      ? 'Offline pass stripped filter verbs and hedging qualifiers.'
      : 'No common filter verbs or hedges found in selection.',
  };
}

function offlineTighten(text: string): { proposed: string; notes: string } {
  const out = text
    .replace(/\b(?:in order to)\b/gi, 'to')
    .replace(/\b(?:due to the fact that|because of the fact that)\b/gi, 'because')
    .replace(/\b(?:at this point in time|at that point in time)\b/gi, 'now')
    .replace(/\b(?:was able to|were able to)\b/gi, 'could')
    .replace(/\b(?:began to|started to)\s+/gi, '')
    .replace(/\b(?:very|really|quite|rather|extremely|completely|totally)\s+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return {
    proposed: out,
    notes:
      out !== text
        ? 'Offline tightening cut filler intensifiers and wordy verb phrases.'
        : 'Selection is already tight; enable a local Ollama or cloud model for deeper sentence compression.',
  };
}

function offlineCanonCheck(text: string, codex: CodexEntry[]): { proposed: string; notes: string } {
  if (codex.length === 0) {
    return {
      proposed: text,
      notes: 'No Canon nodes in Codex yet. Add World, Character, or Timeline nodes to cross-check continuity.',
    };
  }
  const lower = text.toLowerCase();
  const matched = codex.filter((c) => c.name && lower.includes(c.name.toLowerCase()));
  const report = runSlopGate(text, { threshold: 25 });
  const notes = [
    matched.length > 0
      ? `Matched Codex entries: ${matched.map((m) => `${m.name} (${m.kind})`).join(', ')}.`
      : `No named Codex entities (${codex.slice(0, 4).map((c) => c.name).join(', ')}) referenced in this selection.`,
    report.violations.length > 0
      ? `Slop flags in selection: ${report.violations.map((v) => v.rule).slice(0, 3).join('; ')}.`
      : 'Slop Gate: 0 flags in selection.',
  ].join(' ');
  return { proposed: text, notes };
}

export async function runInlinePolish(params: {
  action: InlinePolishAction;
  selection: string;
  codex: CodexEntry[];
  modelCfg: Omit<AIRequestPayload, 'systemPrompt' | 'userPrompt'> | null;
  adapter: PlatformAdapter;
}): Promise<InlinePolishResult> {
  const { action, selection, codex, modelCfg, adapter } = params;
  const trimmed = selection.trim();

  if (!modelCfg) {
    if (action === 'strip-filters') {
      const r = offlineStripFilters(trimmed);
      return { action, original: trimmed, proposed: r.proposed, notes: r.notes, mode: 'offline' };
    }
    if (action === 'tighten') {
      const r = offlineTighten(trimmed);
      return { action, original: trimmed, proposed: r.proposed, notes: r.notes, mode: 'offline' };
    }
    if (action === 'check-canon') {
      const r = offlineCanonCheck(trimmed, codex);
      return { action, original: trimmed, proposed: r.proposed, notes: r.notes, mode: 'offline' };
    }
    // show-dont-tell offline
    const r = offlineStripFilters(trimmed);
    const report = runSlopGate(trimmed, { threshold: 25 });
    return {
      action,
      original: trimmed,
      proposed: r.proposed,
      notes:
        report.violations.length > 0
          ? `Offline X-Ray flags: ${report.violations.map((v) => v.suggestion).slice(0, 2).join(' ')}`
          : 'Enable Local Ollama (e.g. qwen3.5) or a cloud model for generative Show-Don\'t-Tell rewrites.',
      mode: 'offline',
    };
  }

  const instructions: Record<InlinePolishAction, string> = {
    tighten:
      'Cut roughly 20-30% of word count while keeping every concrete sensory detail and plot beat. Output ONLY the tightened text.',
    'strip-filters':
      'Eliminate filter verbs (felt/saw/heard/noticed/realized/seemed) and weak hedges. Put physical sensation directly on the page. Output ONLY the revised text.',
    'show-dont-tell':
      'Replace abstract emotion labels or telling summaries with concrete physical action, posture, and sensory evidence. Zero AI clichés or antithesis crutches. Output ONLY the revised text.',
    'check-canon':
      'Check the selected excerpt strictly against the supplied Canon Codex. If it contradicts canon, rewrite ONLY the conflicting detail to match canon; if consistent, return the text unchanged.',
  };

  const codexBlock =
    codex.length > 0
      ? `\nCANON CODEX:\n${codex.map((c) => `- [${c.kind}] ${c.name}: ${c.summary}`).join('\n')}`
      : '';

  const systemPrompt = [
    `You are a surgical line editor inside Graphite Studio. Write strictly in English.`,
    instructions[action],
    `Never wrap output in quotes or add preamble. Preserve any [[LOCK]]...[[/LOCK]] spans verbatim.`,
    codexBlock,
  ]
    .filter(Boolean)
    .join('\n');

  const revised = await adapter.streamCompletion(
    {
      ...modelCfg,
      temperature: action === 'check-canon' ? 0.2 : 0.5,
      systemPrompt,
      userPrompt: trimmed,
    },
    () => {}
  );

  return {
    action,
    original: trimmed,
    proposed: revised.trim() || trimmed,
    notes: `Polished via ${modelCfg.provider}:${modelCfg.model}`,
    mode: 'ai',
  };
}
