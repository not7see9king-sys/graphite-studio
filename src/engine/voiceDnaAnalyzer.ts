import type { VoiceDnaMetrics } from './types';

/**
 * Strips Markdown non-prose syntax (fenced code blocks, headings, pipe tables, horizontal
 * rules, blockquote markers) so Voice DNA measures real prose rhythm instead of table cells.
 */
function extractVoiceProse(text: string): string {
  const withoutCode = text.replace(/\[\[\/?LOCK\]\]/g, '').replace(/```[\s\S]*?```/g, '');
  const kept: string[] = [];
  for (const line of withoutCode.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) {
      kept.push('');
      continue;
    }
    if (/^#{1,6}\s+/.test(trimmed)) continue;
    if (trimmed.startsWith('|')) continue;
    if (/^[\s*#~_=\-—–·•.]{3,}$/.test(trimmed)) continue;
    if (trimmed.startsWith('>')) continue;
    kept.push(line);
  }
  return kept.join('\n').trim();
}

export function splitSentences(text: string): string[] {
  const cleaned = extractVoiceProse(text).replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const raw = cleaned.match(/[^.!?\n]+[.!?]*/g) ?? [];
  return raw.map((s) => s.trim()).filter((s) => s.length > 0 && /[a-zA-Z0-9]/.test(s));
}

export function countWords(text: string): number {
  const matches = text.replace(/\[\[\/?LOCK\]\]/g, '').match(/[A-Za-z0-9'’-]+/g);
  return matches ? matches.length : 0;
}

export function analyzeVoiceDna(sample: string): VoiceDnaMetrics {
  const proseOnly = extractVoiceProse(sample);
  const sentences = splitSentences(sample);
  const wordCount = countWords(proseOnly);

  if (sentences.length === 0 || wordCount === 0) {
    return {
      wordCount: 0,
      sentenceCount: 0,
      avgSentenceLength: 0,
      sentenceStdDev: 0,
      shortSentencePunchPct: 0,
      dialoguePct: 0,
      declarativeRatio: 0,
      rhythmProfile: 'balanced',
      promptDirective: 'No Voice DNA sample provided. Use concrete nouns, active verbs, and avoid abstract filler.',
    };
  }

  const lengths = sentences.map((s) => countWords(s)).filter((n) => n > 0);
  const avg = lengths.reduce((a, b) => a + b, 0) / lengths.length;
  const variance = lengths.reduce((sum, n) => sum + Math.pow(n - avg, 2), 0) / lengths.length;
  const stdDev = Math.sqrt(variance);

  const shortCount = lengths.filter((n) => n <= 9).length;
  const shortPct = Math.round((shortCount / lengths.length) * 100);

  const quotedMatches = proseOnly.match(/["“][^"”]+["”]/g) ?? [];
  const dialogueWords = quotedMatches.reduce((acc, q) => acc + countWords(q), 0);
  const dialoguePct = Math.min(100, Math.round((dialogueWords / wordCount) * 100));

  const declarativeCount = sentences.filter((s) => !s.endsWith('?') && !s.endsWith('!')).length;
  const declarativeRatio = Math.round((declarativeCount / sentences.length) * 100);

  let rhythmProfile: VoiceDnaMetrics['rhythmProfile'] = 'balanced';
  if (avg <= 9 && shortPct >= 55) rhythmProfile = 'staccato';
  else if (avg <= 13 && declarativeRatio >= 85) rhythmProfile = 'punchy-declarative';
  else if (avg >= 18) rhythmProfile = 'flowing-literary';

  const avgFixed = Number(avg.toFixed(1));
  const stdFixed = Number(stdDev.toFixed(1));

  const promptDirective = [
    `VOICE DNA TARGETS (MATCH STRICTLY):`,
    `- Rhythm Profile: ${rhythmProfile}`,
    `- Target Average Sentence Length: ~${avgFixed} words (cadence variance +/- ${Math.max(3, stdFixed)} words)`,
    `- Short-Sentence Punch (<= 9 words): ~${shortPct}% of sentences`,
    `- Declarative Ratio: ~${declarativeRatio}% (avoid excessive rhetorical questions or exclamation marks)`,
    `- Dialogue Density: ~${dialoguePct}%`,
    `- Mimic the exact syntactic restraint, concrete sensory grounding, and pacing of the attached Voice DNA excerpt without copying its plot details.`,
  ].join('\n');

  return {
    wordCount,
    sentenceCount: lengths.length,
    avgSentenceLength: avgFixed,
    sentenceStdDev: stdFixed,
    shortSentencePunchPct: shortPct,
    dialoguePct,
    declarativeRatio,
    rhythmProfile,
    promptDirective,
  };
}
