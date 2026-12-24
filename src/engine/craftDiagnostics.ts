import { stripLockMarkers } from './lockGuard';
import { countWords, splitSentences } from './voiceDnaAnalyzer';

export interface CraftDiagnosticsReport {
  words: number;
  sentences: number;
  paragraphs: number;
  avgSentenceWords: number;
  fleschKincaidGrade: number;
  passiveHits: number;
  dialoguePct: number;
  silentReadMins: number;
  audiobookMins: number;
  emDashCount: number;
  topRepeatedWords: Array<{ word: string; count: number }>;
}

const STOPWORDS = new Set([
  'about', 'above', 'after', 'again', 'against', 'almost', 'alone', 'along', 'already',
  'always', 'among', 'another', 'around', 'because', 'before', 'behind', 'being', 'below',
  'between', 'beyond', 'could', 'every', 'first', 'found', 'great', 'house', 'might',
  'never', 'other', 'place', 'right', 'shall', 'should', 'since', 'small', 'still',
  'their', 'there', 'these', 'thing', 'think', 'those', 'three', 'through', 'under',
  'until', 'where', 'which', 'while', 'without', 'would', 'years', 'young', 'through',
  'people', 'words', 'every', 'written', 'writing',
]);

function countSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return 0;
  if (clean.length <= 3) return 1;
  const trimmed = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

/**
 * Deterministic Zero-AI manuscript craft diagnostics.
 * Computes readability grade, passive voice hits, dialogue ratio, reading/audiobook times,
 * em-dash count, and unintentional repeated content words.
 */
export function analyzeCraftDiagnostics(rawText: string): CraftDiagnosticsReport {
  const text = stripLockMarkers(rawText || '').trim();
  if (!text) {
    return {
      words: 0,
      sentences: 0,
      paragraphs: 0,
      avgSentenceWords: 0,
      fleschKincaidGrade: 0,
      passiveHits: 0,
      dialoguePct: 0,
      silentReadMins: 0,
      audiobookMins: 0,
      emDashCount: 0,
      topRepeatedWords: [],
    };
  }

  const words = countWords(text);
  const sentencesList = splitSentences(text);
  const sentences = Math.max(1, sentencesList.length);
  const paragraphs = text.split(/\n\s*\n+/).filter((p) => p.trim().length > 0).length;
  const avgSentenceWords = Number((words / sentences).toFixed(1));

  const tokens = text.match(/[A-Za-z][A-Za-z'-]*/g) ?? [];
  let totalSyllables = 0;
  const freq = new Map<string, number>();

  for (const tok of tokens) {
    totalSyllables += countSyllables(tok);
    const lower = tok.toLowerCase().replace(/^'+|'+$/g, '');
    if (lower.length >= 5 && !STOPWORDS.has(lower)) {
      freq.set(lower, (freq.get(lower) ?? 0) + 1);
    }
  }

  const fkRaw =
    words > 0 ? 0.39 * (words / sentences) + 11.8 * (totalSyllables / Math.max(1, tokens.length)) - 15.59 : 0;
  const fleschKincaidGrade = Number(Math.max(0, Math.min(18, fkRaw)).toFixed(1));

  const passiveMatches =
    text.match(/\b(?:is|are|was|were|be|been|being)\s+(?:not\s+)?[a-z]{3,}(?:ed|en|wn|nt|lt)\b/gi) ?? [];
  const passiveHits = passiveMatches.length;

  const dialogueMatches = text.match(/(?:"[^"\n]{2,}"|“[^”\n]{2,}”)/g) ?? [];
  const dialogueWords = dialogueMatches.reduce((acc, chunk) => acc + countWords(chunk), 0);
  const dialoguePct = words > 0 ? Math.min(100, Math.round((dialogueWords / words) * 100)) : 0;

  const emDashCount = (text.match(/—/g) ?? []).length;

  const topRepeatedWords = [...freq.entries()]
    .filter(([, count]) => count >= 3)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([word, count]) => ({ word, count }));

  return {
    words,
    sentences: sentencesList.length,
    paragraphs,
    avgSentenceWords,
    fleschKincaidGrade,
    passiveHits,
    dialoguePct,
    silentReadMins: Math.max(1, Math.ceil(words / 220)),
    audiobookMins: Math.max(1, Math.ceil(words / 150)),
    emDashCount,
    topRepeatedWords,
  };
}

/**
 * Deterministic manuscript normaliser that respects [[LOCK]]...[[/LOCK]] human spans.
 */
export function normalizeManuscriptText(
  rawText: string,
  options: { replaceEmDashes?: boolean } = {}
): { text: string; changes: number } {
  if (!rawText) return { text: '', changes: 0 };
  const locks: string[] = [];
  let working = rawText.replace(/\[\[LOCK\]\][\s\S]*?\[\[\/LOCK\]\]/g, (match) => {
    const idx = locks.push(match) - 1;
    return `@@GRAPHITE_LOCK_${idx}@@`;
  });

  let changes = 0;
  const apply = (pattern: RegExp, repl: string) => {
    const next = working.replace(pattern, repl);
    if (next !== working) {
      changes += 1;
      working = next;
    }
  };

  apply(/\r\n/g, '\n');
  apply(/[ \t]+\n/g, '\n');
  apply(/\n{3,}/g, '\n\n');
  apply(/ {2,}/g, ' ');
  apply(/[“”]/g, '"');
  apply(/[‘’]/g, "'");

  if (options.replaceEmDashes) {
    apply(/\s*—\s*/g, ' - ');
  }

  const restored = working.replace(/@@GRAPHITE_LOCK_(\d+)@@/g, (_, idxStr: string) => {
    return locks[Number(idxStr)] ?? '';
  });

  return { text: restored.trim(), changes };
}
