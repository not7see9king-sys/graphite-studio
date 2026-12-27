import type { AIRequestPayload, PlatformAdapter } from '@/adapters/types';
import { runSlopGate } from './slopGate';
import type { SlopGateReport, VoiceDnaMetrics } from './types';
import { countWords } from './voiceDnaAnalyzer';

export interface IndexedChunk {
  index: number;
  heading: string;
  text: string;
  wordCount: number;
}

export interface RetrievalResult {
  toc: string;
  selectedChunks: IndexedChunk[];
  totalWords: number;
  totalChunks: number;
  estimatedTokens: number;
  summaryText: string;
  traceLine: string;
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'have', 'were', 'been', 'into',
  'your', 'about', 'what', 'which', 'when', 'where', 'would', 'could', 'should', 'there',
  'their', 'they', 'them', 'then', 'than', 'some', 'more', 'very', 'just', 'like', 'want',
  'please', 'draft', 'review', 'audit', 'edit', 'check', 'chapter', 'section', 'canvas',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
}

/**
 * Splits a manuscript or long document into heading-aware chunks (~420 words each)
 * completely offline in milliseconds.
 */
export function indexDocumentChunks(raw: string, targetChunkWords = 420): {
  headings: Array<{ title: string; wordCount: number; charStart: number }>;
  chunks: IndexedChunk[];
  totalWords: number;
} {
  const lines = raw.split('\n');
  const sections: Array<{ heading: string; lines: string[]; charStart: number }> = [];
  let currentHeading = 'Opening / Front Matter';
  let currentLines: string[] = [];
  let charOffset = 0;
  let sectionStart = 0;

  for (const line of lines) {
    const hMatch = line.match(/^#{1,3}\s+(.+)$/);
    if (hMatch) {
      if (currentLines.join('\n').trim().length > 0) {
        sections.push({ heading: currentHeading, lines: currentLines, charStart: sectionStart });
      }
      currentHeading = hMatch[1].trim();
      currentLines = [line];
      sectionStart = charOffset;
    } else {
      currentLines.push(line);
    }
    charOffset += line.length + 1;
  }
  if (currentLines.join('\n').trim().length > 0) {
    sections.push({ heading: currentHeading, lines: currentLines, charStart: sectionStart });
  }

  const headings: Array<{ title: string; wordCount: number; charStart: number }> = [];
  const chunks: IndexedChunk[] = [];
  let totalWords = 0;

  for (const sec of sections) {
    const secText = sec.lines.join('\n').trim();
    const secWords = countWords(secText);
    totalWords += secWords;
    if (sec.heading !== 'Opening / Front Matter' || sections.length === 1) {
      headings.push({ title: sec.heading, wordCount: secWords, charStart: sec.charStart });
    }

    // Split large chapters into ~targetChunkWords paragraph-aligned chunks
    const paragraphs = secText.split(/\n{2,}/).filter((p) => p.trim().length > 0);
    let buf: string[] = [];
    let bufWords = 0;
    let partNum = 1;

    const flush = () => {
      if (buf.length === 0) return;
      const body = buf.join('\n\n').trim();
      const label = partNum === 1 ? sec.heading : `${sec.heading} (part ${partNum})`;
      chunks.push({
        index: chunks.length,
        heading: label,
        text: body,
        wordCount: countWords(body),
      });
      partNum += 1;
      buf = [];
      bufWords = 0;
    };

    for (const para of paragraphs) {
      const pw = countWords(para);
      if (bufWords + pw > targetChunkWords && buf.length > 0) {
        flush();
      }
      // Hard cap a single giant paragraph
      if (pw > targetChunkWords * 1.5) {
        const words = para.split(/\s+/);
        for (let i = 0; i < words.length; i += targetChunkWords) {
          buf.push(words.slice(i, i + targetChunkWords).join(' '));
          bufWords = targetChunkWords;
          flush();
        }
      } else {
        buf.push(para);
        bufWords += pw;
      }
    }
    flush();
  }

  return { headings, chunks, totalWords };
}

/**
 * Zero-AI offline BM25 + chapter-targeting retrieval engine.
 * Lets 4K-context local models work accurately on 50K-300K word manuscripts without context overflow.
 */
export function retrieveRelevantContext(
  raw: string,
  query: string,
  options?: { maxChars?: number; maxChunks?: number }
): RetrievalResult {
  const maxChars = options?.maxChars ?? 5200;
  const maxChunks = options?.maxChunks ?? 3;
  const { headings, chunks, totalWords } = indexDocumentChunks(raw);

  const toc =
    headings.length > 0
      ? headings
          .slice(0, 28)
          .map((h, i) => `  ${i + 1}. ${h.title} (~${h.wordCount}w)`)
          .join('\n')
      : '  (Unstructured document - indexed by sequential passages)';

  if (chunks.length === 0) {
    return {
      toc,
      selectedChunks: [],
      totalWords: 0,
      totalChunks: 0,
      estimatedTokens: 0,
      summaryText: '',
      traceLine: 'Harness RAG: Empty source (0 chunks)',
    };
  }

  // Compute document frequency for BM25
  const queryTerms = tokenize(query);
  const N = chunks.length;
  const avgdl = chunks.reduce((a, c) => a + Math.max(1, c.wordCount), 0) / Math.max(1, N);
  const df = new Map<string, number>();

  const chunkTokenLists = chunks.map((c) => {
    const toks = tokenize(`${c.heading} ${c.text}`);
    const seen = new Set(toks);
    for (const t of seen) df.set(t, (df.get(t) ?? 0) + 1);
    return toks;
  });

  // Explicit chapter number boost (e.g. "chapter 3", "ch 7")
  const chapMatch = query.match(/\b(?:chapter|ch\.?|part|section)\s+(\d{1,2})\b/i);
  const requestedChapNum = chapMatch ? parseInt(chapMatch[1], 10) : null;
  const lowerQuery = query.toLowerCase();

  const k1 = 1.5;
  const b = 0.75;
  const scored = chunks.map((chunk, i) => {
    const toks = chunkTokenLists[i];
    const tf = new Map<string, number>();
    for (const t of toks) tf.set(t, (tf.get(t) ?? 0) + 1);

    let score = 0;
    for (const q of queryTerms) {
      const f = tf.get(q) ?? 0;
      if (f === 0) continue;
      const nq = df.get(q) ?? 0;
      const idf = Math.log(1 + (N - nq + 0.5) / (nq + 0.5));
      const dl = Math.max(1, toks.length);
      score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * dl) / avgdl)));
    }

    // Boost explicit chapter number or title match strongly
    if (requestedChapNum !== null) {
      const chapRe = new RegExp(`\\b(?:chapter|ch\\.?|part|section)?\\s*0?${requestedChapNum}\\b`, 'i');
      if (chapRe.test(chunk.heading)) score += 25;
      else if (headings[requestedChapNum - 1] && chunk.heading.startsWith(headings[requestedChapNum - 1].title)) {
        score += 22;
      }
    }
    const cleanHeading = chunk.heading.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
    if (cleanHeading.length >= 5 && lowerQuery.includes(cleanHeading)) {
      score += 20;
    }

    return { chunk, score };
  });

  scored.sort((a, b) => b.score - a.score || a.chunk.index - b.chunk.index);

  // If no strong keyword/chapter hits, pick the opening chunk(s) sequentially
  const hasRealHit = scored[0] && scored[0].score > 0.25;
  const candidates = hasRealHit ? scored.map((s) => s.chunk) : chunks;

  const selected: IndexedChunk[] = [];
  let usedChars = 0;
  for (const c of candidates) {
    if (selected.length >= maxChunks) break;
    if (usedChars + c.text.length > maxChars && selected.length > 0) continue;
    const clipped = c.text.length > maxChars ? `${c.text.slice(0, maxChars)}\n...` : c.text;
    selected.push({ ...c, text: clipped });
    usedChars += clipped.length;
  }

  // Re-order selected passages in narrative reading order
  selected.sort((a, b) => a.index - b.index);

  const passagesText = selected
    .map((c) => `--- PASSAGE [${c.heading}] (~${c.wordCount}w) ---\n${c.text}`)
    .join('\n\n');

  const summaryText = [
    `[INDEXED DOCUMENT: ${totalWords} words across ${chunks.length} passages - BM25 Context Harness active]`,
    `TABLE OF CONTENTS:\n${toc}`,
    `RETRIEVED PASSAGES (${selected.length} of ${chunks.length}):\n${passagesText}`,
  ].join('\n\n');

  const estTokens = Math.ceil(summaryText.length / 4);
  const traceLine = `Harness RAG: Indexed ${totalWords} words (${chunks.length} chunks) -> retrieved ${selected.length} passage(s) (~${estTokens} tokens)`;

  return {
    toc,
    selectedChunks: selected,
    totalWords,
    totalChunks: chunks.length,
    estimatedTokens: estTokens,
    summaryText,
    traceLine,
  };
}

/**
 * Model-agnostic deterministic normalizer so weak/chatty models and frontier models
 * produce the same clean prose artefact free of preambles, fences, CJK leaks, and repetition loops.
 */
export function normalizeStudioProseOutput(raw: string, allowNonLatin = false): string {
  let text = raw.trim();

  // Strip surrounding markdown code fence if the model wrapped prose inside ```markdown ... ```
  const fenceMatch = text.match(/^```(?:markdown|md|text|prose|fountain)?\s*\n([\s\S]*?)\n```$/i);
  if (fenceMatch) {
    text = fenceMatch[1].trim();
  }

  // Strip common chatty lead-ins ("Sure! Here is the drafted scene:")
  const lines = text.split('\n');
  if (
    lines.length > 1 &&
    lines[0].trim().length <= 120 &&
    /^(?:sure|certainly|of course|here(?:'s| is)|below is|i(?:'ve| have) (?:written|drafted|revised|updated))[\s!,:.-]*.*[:]\s*$/i.test(
      lines[0].trim()
    )
  ) {
    lines.shift();
    text = lines.join('\n').trim();
  }

  // Strip common trailing sign-offs ("Let me know if you'd like me to adjust anything!")
  const tailLines = text.split('\n');
  while (
    tailLines.length > 1 &&
    tailLines[tailLines.length - 1].trim().length <= 130 &&
    /^(?:let me know if|hope this helps|feel free to ask|would you like me to (?:adjust|expand|change)|i hope this)/i.test(
      tailLines[tailLines.length - 1].trim()
    )
  ) {
    tailLines.pop();
  }
  text = tailLines.join('\n').trim();

  // Strip runaway repetition loops
  text = text
    .replace(/([\p{Emoji_Presentation}\p{Extended_Pictographic}]{1,4})\1{4,}/gu, '')
    .replace(/(\b[a-zA-Z]{1,12}\b)(?:\s+\1){5,}/gi, '$1')
    .replace(/(.)\1{14,}/g, '$1$1$1');

  // Strip stray CJK leakage on English prompts unless explicitly requested
  if (!allowNonLatin) {
    text = text.replace(/[\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]+/g, '');
  }

  return text
    .replace(/ {2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export interface QualityFloorResult {
  prose: string;
  report: SlopGateReport;
  repaired: boolean;
  initialScore: number;
  finalScore: number;
}

/**
 * Model-agnostic deterministic quality floor:
 * Runs Writing Standards Gate on generated prose; if the draft scores above the threshold,
 * executes 1 surgical repair pass using the exact mechanical redline list and keeps
 * whichever draft scores cleaner.
 */
export async function enforceProseQualityFloor(params: {
  prose: string;
  threshold?: number;
  customBlacklist?: string[];
  voiceTarget?: VoiceDnaMetrics | null;
  modelCfg: Omit<AIRequestPayload, 'systemPrompt' | 'userPrompt'> | null;
  adapter: PlatformAdapter;
  onStream?: (partial: string) => void;
  signal?: AbortSignal;
}): Promise<QualityFloorResult> {
  const threshold = params.threshold ?? 25;
  const cleaned = normalizeStudioProseOutput(params.prose);
  const initialReport = runSlopGate(cleaned, {
    threshold,
    customBlacklist: params.customBlacklist,
    voiceTarget: params.voiceTarget,
  });

  if (initialReport.passed || !params.modelCfg || countWords(cleaned) < 25) {
    return {
      prose: cleaned,
      report: initialReport,
      repaired: false,
      initialScore: initialReport.score,
      finalScore: initialReport.score,
    };
  }

  // Trigger 1 targeted deterministic anti-slop repair pass
  const repairSystem = [
    `You are a strict line editor inside Graphite Studio's Quality Harness.`,
    `Fix ONLY the exact mechanical violations listed below while preserving every plot beat, character name, fact, and perspective.`,
    `Output ONLY the cleaned prose in English. Zero commentary, zero preamble.`,
  ].join('\n');

  const repairUser = [
    `VIOLATIONS TO ELIMINATE (Score ${initialReport.score}/100, target <= ${threshold}):`,
    initialReport.redlineInstructions,
    ``,
    `DRAFT TO CLEAN:`,
    cleaned,
  ].join('\n');

  try {
    let acc = '';
    const rawRepaired = await params.adapter.streamCompletion(
      {
        ...params.modelCfg,
        temperature: Math.min(0.45, params.modelCfg.temperature),
        systemPrompt: repairSystem,
        userPrompt: repairUser,
      },
      (chunk) => {
        if (chunk.delta) {
          acc += chunk.delta;
          params.onStream?.(acc);
        }
      },
      params.signal
    );
    const candidate = normalizeStudioProseOutput(rawRepaired);
    if (countWords(candidate) >= Math.max(20, countWords(cleaned) * 0.55)) {
      const repairedReport = runSlopGate(candidate, {
        threshold,
        customBlacklist: params.customBlacklist,
        voiceTarget: params.voiceTarget,
      });
      if (repairedReport.score <= initialReport.score) {
        return {
          prose: candidate,
          report: repairedReport,
          repaired: true,
          initialScore: initialReport.score,
          finalScore: repairedReport.score,
        };
      }
    }
  } catch {
    // Keep original normalized draft if repair pass fails or is cancelled
  }

  return {
    prose: cleaned,
    report: initialReport,
    repaired: false,
    initialScore: initialReport.score,
    finalScore: initialReport.score,
  };
}
