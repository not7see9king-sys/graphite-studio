// AUTO-EXTRACTED from dagRunner.ts executeSingleNode (publishNodes). Branch bodies are byte-identical;
// the split moved them, it did not rewrite them. NodeHandlers are looked up by node type.
import type { NodeExecContext, NodeExecResult, NodeHandler } from './context';
import { buildEpubBytes } from '../epubExporter';
import { runBatchChapterAudit, runDeterministicVectorSearch, runModelArenaComparison } from '../proLegalPmEngines';

// one entry per node type; compound conditions map every type they matched
export const HANDLERS: Record<string, NodeHandler> = {
  batchChapterRunner: batchChapterRunnerHandler,
  vectorVaultSearch: vectorVaultSearchHandler,
  modelArenaComparator: modelArenaComparatorHandler,
  epubTypesetter: epubTypesetterHandler,
};

async function batchChapterRunnerHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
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

async function vectorVaultSearchHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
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

async function modelArenaComparatorHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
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

async function epubTypesetterHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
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

