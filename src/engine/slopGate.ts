import type { SlopGateReport, SlopViolation, VoiceDnaMetrics } from './types';
import { countWords, splitSentences } from './voiceDnaAnalyzer';

export interface SlopGateOptions {
  threshold?: number; // Default 30 (score <= threshold passes)
  customBlacklist?: string[];
  voiceTarget?: VoiceDnaMetrics | null;
}

const LEXICAL_CLICHES: Array<{ pattern: RegExp; label: string; weight: number }> = [
  { pattern: /\bdelve(?:s|d|ing)?\b/gi, label: 'AI buzzword "delve"', weight: 8 },
  { pattern: /\btapestry\b/gi, label: 'AI buzzword "tapestry"', weight: 8 },
  { pattern: /\btestament to\b/gi, label: 'Cliché "testament to"', weight: 8 },
  { pattern: /\bkaleidoscope\b/gi, label: 'Cliché "kaleidoscope"', weight: 7 },
  { pattern: /\bsymphony of\b/gi, label: 'Cliché "symphony of"', weight: 7 },
  { pattern: /\bweight of (?:the )?silence\b/gi, label: 'Abstract cliché "weight of silence"', weight: 9 },
  { pattern: /\b(?:chill|shiver) (?:ran|went|crept) down (?:his|her|their|my) spine\b/gi, label: 'Melodrama cliché "chill down spine"', weight: 9 },
  { pattern: /\blet out a breath (?:he|she|they|I) didn'?t know\b/gi, label: 'Cliché "breath didn\'t know they were holding"', weight: 10 },
  { pattern: /\bcouldn'?t help but\b/gi, label: 'Weak framing "couldn\'t help but"', weight: 6 },
  { pattern: /\bhaunting shadows?\b/gi, label: 'Generic purple prose "haunting shadow"', weight: 7 },
  { pattern: /\beyes widened\b/gi, label: 'Overused reaction "eyes widened"', weight: 5 },
  { pattern: /\bunspoken (?:truth|promise|understanding)\b/gi, label: 'Abstract filler "unspoken..."', weight: 7 },
  { pattern: /\bdanced (?:across|in the|on the)\b/gi, label: 'Cliché verb "danced across"', weight: 6 },
  { pattern: /\bpalpable\b/gi, label: 'AI buzzword "palpable"', weight: 6 },
  { pattern: /\bresonated\b/gi, label: 'AI buzzword "resonated"', weight: 6 },
];

const STRUCTURAL_CRUTCHES: Array<{ pattern: RegExp; label: string; weight: number; suggestion: string }> = [
  {
    pattern: /\bit wasn'?t (?:just )?[^.;!?\n]{2,55}[;—–,-]\s*it was\b/gi,
    label: 'Antithesis crutch ("It wasn\'t X; it was Y")',
    weight: 14,
    suggestion: 'State what it IS directly. Cut the negation setup.',
  },
  {
    pattern: /\bnot (?:just|merely|only) [^.;!?\n]{2,45},\s*but (?:also )?(?:a |an |the )?/gi,
    label: 'Antithesis crutch ("Not just X, but Y")',
    weight: 12,
    suggestion: 'Delete the "not just" hedge and commit to the concrete image.',
  },
  {
    pattern: /\bless like [^.;!?\n]{2,40},\s*more like\b/gi,
    label: 'Comparison crutch ("Less like X, more like Y")',
    weight: 11,
    suggestion: 'Pick one precise metaphor or physical description.',
  },
  {
    pattern: /\bthe [a-z]+,\s*the [a-z]+,\s*and the [a-z]+\b/gi,
    label: 'Rule-of-three padding ("the X, the Y, and the Z")',
    weight: 11,
    suggestion: 'Trim the triplet to one sharp physical detail.',
  },
  {
    pattern: /(?:a (?:stark|quiet|grim|silent|chilling) reminder that|only time would tell|everything had changed|nothing would ever be the same|a promise of what was to come)[^.!?]*[.!?]?$/gim,
    label: 'Thematic wrap-up ending (hand-holding moral)',
    weight: 14,
    suggestion: 'Cut the interpretive wrap-up and end the paragraph on a concrete action or sensory cue.',
  },
];

const FILTER_VERBS = /\b(?:felt|saw|heard|noticed|realized|seemed|appeared|wondered|knew that|watched as)\b/gi;
const HEDGE_WORDS = /\b(?:suddenly|just|somewhat|almost|slightly|quietly|softly|gently|merely|nearly)\b/gi;
const LY_ADVERBS = /\b[a-z]{4,}ly\b/gi;
const SAFE_LY_WORDS = new Set(['only', 'early', 'family', 'belly', 'daily', 'rally', 'reply', 'supply', 'apply', 'holy', 'ugly', 'jelly', 'folly', 'ally', 'rely', 'italy', 'silly', 'bully']);

/**
 * 100% Deterministic Zero-AI Structural Slop Gate.
 * Scores prose 0 (clean) to 100 (heavy slop) across 5 weighted tiers.
 */
export function runSlopGate(text: string, options: SlopGateOptions = {}): SlopGateReport {
  const threshold = options.threshold ?? 30;
  const cleanText = text.replace(/\[\[\/?LOCK\]\]/g, '').trim();
  const wordCount = countWords(cleanText);

  if (wordCount === 0) {
    return {
      score: 0,
      threshold,
      passed: true,
      wordCount: 0,
      breakdown: { cliche: 0, structuralCrutch: 0, filterHedge: 0, cadence: 0, punctuation: 0 },
      violations: [],
      redlineInstructions: 'No prose supplied yet.',
    };
  }

  const violations: SlopViolation[] = [];
  let clichePts = 0;
  let crutchPts = 0;
  let filterPts = 0;
  let cadencePts = 0;
  let punctPts = 0;

  // Tier 1: Lexical Cliché Bank + Custom Blacklist (max 25 pts)
  for (const item of LEXICAL_CLICHES) {
    const matches = cleanText.match(item.pattern);
    if (matches) {
      for (const m of matches) {
        clichePts += item.weight;
        violations.push({
          tier: 'cliche',
          rule: item.label,
          excerpt: m,
          weight: item.weight,
          suggestion: `Eliminate "${m}" and replace with a concrete, scene-specific detail.`,
        });
      }
    }
  }

  if (options.customBlacklist && options.customBlacklist.length > 0) {
    for (const rawTerm of options.customBlacklist) {
      const term = rawTerm.trim();
      if (!term) continue;
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\b${escaped}\\b`, 'gi');
      const matches = cleanText.match(regex);
      if (matches) {
        for (const m of matches) {
          clichePts += 9;
          violations.push({
            tier: 'cliche',
            rule: `Banned blacklist term "${term}"`,
            excerpt: m,
            weight: 9,
            suggestion: `Remove forbidden term "${term}" completely.`,
          });
        }
      }
    }
  }
  clichePts = Math.min(25, clichePts);

  // Tier 2: Structural AI Crutches (max 30 pts)
  for (const item of STRUCTURAL_CRUTCHES) {
    const matches = cleanText.match(item.pattern);
    if (matches) {
      for (const m of matches) {
        crutchPts += item.weight;
        violations.push({
          tier: 'structural-crutch',
          rule: item.label,
          excerpt: m.trim().slice(0, 90),
          weight: item.weight,
          suggestion: item.suggestion,
        });
      }
    }
  }
  crutchPts = Math.min(30, crutchPts);

  // Tier 3: Filter Verbs, Hedges & Adverb Density (max 20 pts)
  const filterMatches = cleanText.match(FILTER_VERBS) ?? [];
  const hedgeMatches = cleanText.match(HEDGE_WORDS) ?? [];
  const lyRaw = cleanText.match(LY_ADVERBS) ?? [];
  const lyMatches = lyRaw.filter((w) => !SAFE_LY_WORDS.has(w.toLowerCase()));

  const filterRate = (filterMatches.length / wordCount) * 100;
  const hedgeRate = (hedgeMatches.length / wordCount) * 100;
  const adverbRate = (lyMatches.length / wordCount) * 100;

  if (filterRate > 1.8) {
    const pts = Math.min(10, Math.round((filterRate - 1.5) * 4));
    filterPts += pts;
    violations.push({
      tier: 'filter-hedge',
      rule: `High filter-verb density (${filterMatches.length} hits: ${Array.from(new Set(filterMatches.map((x) => x.toLowerCase()))).slice(0, 5).join(', ')})`,
      excerpt: filterMatches.slice(0, 4).join(', '),
      weight: pts,
      suggestion: 'Put sensation directly in the scene instead of filtering through "felt/saw/heard/realized".',
    });
  }
  if (hedgeRate > 1.5) {
    const pts = Math.min(6, Math.round((hedgeRate - 1.2) * 3));
    filterPts += pts;
    violations.push({
      tier: 'filter-hedge',
      rule: `Hedging qualifiers (${hedgeMatches.length} hits)`,
      excerpt: hedgeMatches.slice(0, 4).join(', '),
      weight: pts,
      suggestion: 'Cut softeners ("suddenly", "just", "somewhat", "slightly"). Commit to declarative verbs.',
    });
  }
  if (adverbRate > 2.2) {
    const pts = Math.min(6, Math.round((adverbRate - 2.0) * 3));
    filterPts += pts;
    violations.push({
      tier: 'filter-hedge',
      rule: `Adverb bloat (${lyMatches.length} -ly adverbs)`,
      excerpt: lyMatches.slice(0, 5).join(', '),
      weight: pts,
      suggestion: 'Replace weak verb + -ly adverb pairs with one stronger physical verb.',
    });
  }
  filterPts = Math.min(20, filterPts);

  // Tier 4: Cadence & Rhythm Flatness + Voice DNA Drift (max 15 pts)
  const sentences = splitSentences(cleanText);
  if (sentences.length >= 4) {
    const lengths = sentences.map((s) => countWords(s)).filter((n) => n > 0);
    const avg = lengths.reduce((a, b) => a + b, 0) / lengths.length;
    const variance = lengths.reduce((sum, n) => sum + Math.pow(n - avg, 2), 0) / lengths.length;
    const stdDev = Math.sqrt(variance);

    if (stdDev < 2.6 && avg >= 12) {
      cadencePts += 8;
      violations.push({
        tier: 'cadence',
        rule: `Monotonous sentence cadence (avg ${avg.toFixed(1)}w, stdDev ${stdDev.toFixed(1)})`,
        excerpt: `All sentences cluster tightly around ${Math.round(avg)} words.`,
        weight: 8,
        suggestion: 'Break up uniform medium-length clauses. Inject crisp 3-7 word declarative beats.',
      });
    }

    // Repetitive sentence openers (3+ consecutive identical first words)
    const openers = sentences.map((s) => (s.match(/^["“]?([A-Za-z]+)/)?.[1] ?? '').toLowerCase());
    for (let i = 0; i <= openers.length - 3; i++) {
      if (openers[i] && openers[i] === openers[i + 1] && openers[i] === openers[i + 2]) {
        cadencePts += 5;
        violations.push({
          tier: 'cadence',
          rule: `Repetitive sentence opener ("${openers[i]}" x3 in a row)`,
          excerpt: sentences.slice(i, i + 3).join(' ').slice(0, 90),
          weight: 5,
          suggestion: `Vary sentence openings instead of repeating "${openers[i]}".`,
        });
        break;
      }
    }

    // Voice DNA drift check
    if (options.voiceTarget && options.voiceTarget.avgSentenceLength > 0) {
      const drift = Math.abs(avg - options.voiceTarget.avgSentenceLength);
      if (drift > 6) {
        cadencePts += 6;
        violations.push({
          tier: 'cadence',
          rule: `Voice DNA rhythm drift (draft avg ${avg.toFixed(1)}w vs target ${options.voiceTarget.avgSentenceLength}w)`,
          excerpt: `Target profile: ${options.voiceTarget.rhythmProfile}`,
          weight: 6,
          suggestion: `Tighten or adjust sentence length toward ~${options.voiceTarget.avgSentenceLength} words per sentence.`,
        });
      }
    }
  }
  cadencePts = Math.min(15, cadencePts);

  // Tier 5: Punctuation Tics (max 10 pts)
  const emDashes = (cleanText.match(/—|--/g) ?? []).length;
  const emDashPer100 = (emDashes / wordCount) * 100;
  if (emDashPer100 > 1.8 && emDashes >= 2) {
    const pts = Math.min(7, Math.round((emDashPer100 - 1.5) * 3));
    punctPts += pts;
    violations.push({
      tier: 'punctuation',
      rule: `Em-dash overuse (${emDashes} em-dashes in ${wordCount} words)`,
      excerpt: 'Repeated — interruptions',
      weight: pts,
      suggestion: 'Replace excessive em-dashes with periods and clean declarative breaks.',
    });
  }

  const questions = (cleanText.match(/\?/g) ?? []).length;
  if (sentences.length >= 4 && questions / sentences.length > 0.35) {
    punctPts += 5;
    violations.push({
      tier: 'punctuation',
      rule: `Rhetorical question stacking (${questions} questions)`,
      excerpt: 'Excessive ? endings',
      weight: 5,
      suggestion: 'Convert rhetorical questions into concrete statements.',
    });
  }
  punctPts = Math.min(10, punctPts);

  const score = Math.min(100, Math.round(clichePts + crutchPts + filterPts + cadencePts + punctPts));
  const passed = score <= threshold;

  const redlineInstructions =
    violations.length === 0
      ? `ZERO-AI SLOP GATE PASSED (Score: ${score}/100, threshold <= ${threshold}). No structural or lexical slop detected.`
      : [
          `ZERO-AI SLOP GATE ${passed ? 'PASSED WITH NOTES' : 'BLOCKED'} — Slop Score: ${score}/100 (Threshold <= ${threshold})`,
          `MANDATORY SURGICAL FIXES:`,
          ...violations.map((v, idx) => `${idx + 1}. [${v.tier.toUpperCase()}] ${v.rule} -> "${v.excerpt}" | FIX: ${v.suggestion}`),
        ].join('\n');

  return {
    score,
    threshold,
    passed,
    wordCount,
    breakdown: {
      cliche: clichePts,
      structuralCrutch: crutchPts,
      filterHedge: filterPts,
      cadence: cadencePts,
      punctuation: punctPts,
    },
    violations,
    redlineInstructions,
  };
}
