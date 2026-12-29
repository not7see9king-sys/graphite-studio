// AUTO-EXTRACTED from dagRunner.ts executeSingleNode (legalNodes). Branch bodies are byte-identical;
// the split moved them, it did not rewrite them. NodeHandlers are looked up by node type.
import type { NodeExecContext, NodeExecResult, NodeHandler } from './context';
import { assembleLegalDocument, buildFactChronology, runContractPlaybookAudit, runPiiRedaction, verifyCitationsAndExhibits } from '../proLegalPmEngines';
import { countWords } from '../voiceDnaAnalyzer';

// one entry per node type; compound conditions map every type they matched
export const HANDLERS: Record<string, NodeHandler> = {
  legalCrossRef: legalCrossRefHandler,
  piiRedactionVault: piiRedactionVaultHandler,
  contractPlaybookRedliner: contractPlaybookRedlinerHandler,
  factChronologyBuilder: factChronologyBuilderHandler,
  citationStatuteVerifier: citationStatuteVerifierHandler,
  intakeDocumentAssembler: intakeDocumentAssemblerHandler,
};

async function legalCrossRefHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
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

async function piiRedactionVaultHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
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

async function contractPlaybookRedlinerHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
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

async function factChronologyBuilderHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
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

async function citationStatuteVerifierHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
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

async function intakeDocumentAssemblerHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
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

