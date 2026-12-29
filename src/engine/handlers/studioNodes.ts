// AUTO-EXTRACTED from dagRunner.ts executeSingleNode (studioNodes). Branch bodies are byte-identical;
// the split moved them, it did not rewrite them. NodeHandlers are looked up by node type.
import type { NodeExecContext, NodeExecResult, NodeHandler } from './context';
import { isNonfictionForm, resolveContextBudget, resolvePipelineForm } from './context';
import { enforceProseQualityFloor, normalizeStudioProseOutput, retrieveRelevantContext } from '../studioHarness';
import { buildChapterContinuityLine, buildStyleBlueprint, buildTransposerPrompts, extractInvariantAnchors, resolveAuthorProfile, splitBookIntoChapters, verifyPlotFidelity } from '../styleTransposer';
import { countWords } from '../voiceDnaAnalyzer';

// one entry per node type; compound conditions map every type they matched
export const HANDLERS: Record<string, NodeHandler> = {
  manuscriptStudio: manuscriptStudioHandler,
  aiSynthesizer: aiSynthesizerHandler,
  chatArchitect: chatArchitectHandler,
  bookStyleTransposer: bookStyleTransposerHandler,
};

async function manuscriptStudioHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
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

async function aiSynthesizerHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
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

async function chatArchitectHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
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

async function bookStyleTransposerHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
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

