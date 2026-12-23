import type { AIRequestPayload, PlatformAdapter } from '@/adapters/types';
import { stripLockMarkers } from './lockGuard';
import { countWords, splitSentences } from './voiceDnaAnalyzer';

export interface SavedMemoryBank {
  id: string;
  name: string;
  rollingSummary: string;
  lockedFacts: string;
  styleDirectives: string;
  openThreads: string;
  updatedAt: string;
}

const MEMORY_BANK_STORAGE_KEY = 'graphite_memory_banks_v1';

export function loadSavedMemoryBanks(): SavedMemoryBank[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(MEMORY_BANK_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SavedMemoryBank[]) : [];
  } catch {
    return [];
  }
}

export function persistSavedMemoryBanks(banks: SavedMemoryBank[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(MEMORY_BANK_STORAGE_KEY, JSON.stringify(banks.slice(0, 50)));
  } catch {
    // Ignore quota errors
  }
}

export interface MemoryCompressionInput {
  bankName: string;
  incomingSources: string[];
  existing: {
    rollingSummary: string;
    lockedFacts: string;
    styleDirectives: string;
    openThreads: string;
  };
  modelCfg: Omit<AIRequestPayload, 'systemPrompt' | 'userPrompt'> | null;
  adapter: PlatformAdapter;
}

export interface MemoryCompressionResult {
  rollingSummary: string;
  lockedFacts: string;
  styleDirectives: string;
  openThreads: string;
  wordCount: number;
  mode: 'ai' | 'offline';
}

function cleanNoiseForMemory(raw: string): string {
  return raw
    .replace(/What would you like to build\?[^\n]*/gi, '')
    .replace(/([\p{Emoji_Presentation}\p{Extended_Pictographic}]{1,4})\1{4,}/gu, '')
    .replace(/(\b[a-zA-Z]{1,12}\b)(?:\s+\1){5,}/gi, '$1')
    .replace(/(.)\1{14,}/g, '$1$1$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function deterministicCompress(
  sources: string[],
  existing: MemoryCompressionInput['existing']
): MemoryCompressionResult {
  const joined = cleanNoiseForMemory(stripLockMarkers(sources.join('\n\n'))).trim();
  const sentences = splitSentences(joined);

  const summarySentences = sentences.slice(0, 5).join(' ');
  const factHits = sentences.filter((s) =>
    /\b(\d+%|\d{4}|rule|law|cost|called|named|syndicate|vial|locked|fact|evidence|owns|controls)\b/i.test(s)
  );
  const styleHits = sentences.filter((s) =>
    /\b(terse|tactile|short sentences|declarative|pov|third-person|first-person|no throat-clearing|banned|voice)\b/i.test(s)
  );
  const questionHits = sentences.filter((s) => s.endsWith('?') || /\b(next|unresolved|todo|must|needs to|pending)\b/i.test(s));

  const mergeText = (prev: string, added: string) => {
    const p = prev.trim();
    const a = added.trim();
    if (!a) return p;
    if (!p) return a;
    if (p.includes(a.slice(0, 32))) return p;
    return `${p}\n${a}`.slice(0, 1400);
  };

  const rollingSummary = mergeText(existing.rollingSummary, summarySentences);
  const lockedFacts = mergeText(existing.lockedFacts, factHits.slice(0, 5).map((s) => `- ${s}`).join('\n'));
  const styleDirectives = mergeText(existing.styleDirectives, styleHits.slice(0, 4).map((s) => `- ${s}`).join('\n'));
  const openThreads = mergeText(existing.openThreads, questionHits.slice(0, 4).map((s) => `- ${s}`).join('\n'));

  const combined = `${rollingSummary} ${lockedFacts} ${styleDirectives} ${openThreads}`;
  return {
    rollingSummary,
    lockedFacts,
    styleDirectives,
    openThreads,
    wordCount: countWords(combined),
    mode: 'offline',
  };
}

/**
 * Compresses upstream Chat transcripts, Manuscripts, and Canon cards into a compact,
 * reusable Memory Bank so local 9B-14B models stay sharp without context bloat.
 */
export async function compressIntoMemoryBank(
  params: MemoryCompressionInput
): Promise<MemoryCompressionResult> {
  const { incomingSources, existing, modelCfg, adapter } = params;
  const rawJoined = incomingSources.filter((s) => s.trim().length > 0).join('\n\n---\n\n');
  if (!rawJoined) {
    const combined = `${existing.rollingSummary} ${existing.lockedFacts} ${existing.styleDirectives} ${existing.openThreads}`;
    return { ...existing, wordCount: countWords(combined), mode: 'offline' };
  }

  if (!modelCfg) {
    return deterministicCompress(incomingSources, existing);
  }

  const systemPrompt = [
    `You are a Memory Compression Engine inside Graphite Studio. Reply strictly in English.`,
    `Distill the supplied chat/manuscript/canon material into a compact, high-signal Memory Bank so future turns stay consistent without repeating old chatter.`,
    `Output ONLY valid JSON with keys: "rollingSummary" (<= 90 words), "lockedFacts" (concise bullet list of canonical facts/names/numbers), "styleDirectives" (voice/rhythm rules), "openThreads" (unresolved questions or next beats).`,
  ].join('\n');

  const userPrompt = [
    `EXISTING MEMORY BANK:`,
    JSON.stringify(existing, null, 2),
    ``,
    `NEW MATERIAL TO ABSORB:`,
    rawJoined.slice(0, 9000),
  ].join('\n');

  try {
    const raw = await adapter.streamCompletion(
      { ...modelCfg, temperature: 0.2, systemPrompt, userPrompt },
      () => {}
    );
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return deterministicCompress(incomingSources, existing);
    const parsed = JSON.parse(match[0]) as Partial<MemoryCompressionResult>;
    const rollingSummary = String(parsed.rollingSummary || existing.rollingSummary || '');
    const lockedFacts = String(parsed.lockedFacts || existing.lockedFacts || '');
    const styleDirectives = String(parsed.styleDirectives || existing.styleDirectives || '');
    const openThreads = String(parsed.openThreads || existing.openThreads || '');
    return {
      rollingSummary,
      lockedFacts,
      styleDirectives,
      openThreads,
      wordCount: countWords(`${rollingSummary} ${lockedFacts} ${styleDirectives} ${openThreads}`),
      mode: 'ai',
    };
  } catch {
    return deterministicCompress(incomingSources, existing);
  }
}
