// AUTO-EXTRACTED from dagRunner.ts executeSingleNode (auditNodes). Branch bodies are byte-identical;
// the split moved them, it did not rewrite them. NodeHandlers are looked up by node type.
import type { NodeExecContext, NodeExecResult, NodeHandler } from './context';
import { collectCanvasCanonContext, isNonfictionForm, resolveContextBudget, resolvePipelineForm } from './context';
import { buildLockPromptRule, extractHumanLocks, rehydrateHumanLocks } from '../lockGuard';
import { runSlopGate } from '../slopGate';
import { normalizeStudioProseOutput, retrieveRelevantContext } from '../studioHarness';
import { countWords } from '../voiceDnaAnalyzer';
import { evaluateWritingStandards } from '../writingStandards';

// one entry per node type; compound conditions map every type they matched
export const HANDLERS: Record<string, NodeHandler> = {
  importedDraft: importedDraftHandler,
  researchFileLock: researchFileLockHandler,
  antiSlopBlacklist: antiSlopBlacklistHandler,
  slopGate: slopGateHandler,
  hostileAuditor: hostileAuditorHandler,
  surgicalRewriter: surgicalRewriterHandler,
};

async function importedDraftHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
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

async function researchFileLockHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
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

async function antiSlopBlacklistHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const out = String(f.bannedTerms || '').trim();
    return { primary: out };
}

async function slopGateHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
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

async function hostileAuditorHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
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

async function surgicalRewriterHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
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

