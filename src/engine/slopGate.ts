import type { SlopGateReport, SlopViolation, VoiceDnaMetrics } from './types';
import { countWords, splitSentences } from './voiceDnaAnalyzer';

export interface SlopGateOptions {
  threshold?: number; // Default 30 (score <= threshold passes)
  customBlacklist?: string[];
  voiceTarget?: VoiceDnaMetrics | null;
  /** Optional declared artifact form (scopes inline-bold, pivot, and orthography checks). */
  form?: string;
  /** Optional upstream canon/source-lock text used to exempt literal canon inventories from tricolon flags. */
  canonContext?: string;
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

const TRICOLON_PATTERN = /\bthe ([a-z]+),\s*the ([a-z]+),\s*and the ([a-z]+)\b/gi;
const LECTURER_PIVOT_PATTERN =
  /(?:^|(?<=[.!?]\s))(?:Watch\s+(?:how|the)|Look\s+at\b|Observe\s+(?:how|the|what|that)|Notice\s+(?:how|the|what|that|why|too)|Read\s+those\b|Compare\s+(?:each|the|how)|Strip\s+[a-z]+\s+from\b|Pause\s+on\b|Run\s+that\s+[a-z]+\s+against\b)/g;
const CONTRASTIVE_NEVER_PATTERN = /,\s*never\s+(?:a|an|the)\s+[a-z][a-z\s-]{2,35}[.;!?]/gi;

const NONFICTION_PIVOT_FORMS = new Set(['nonfiction-chapter', 'essay', 'longform-article', 'op-ed']);
const BOOK_PROSE_FORMS = new Set(['novel-chapter', 'nonfiction-chapter', 'essay', 'longform-article']);

const SPELLING_PAIRS: Array<[RegExp, RegExp, string]> = [
  [/\brecognis(?:e|es|ed|ing)\b/i, /\brecogniz(?:e|es|ed|ing)\b/i, 'recognise/recognize'],
  [/\bmoralis(?:e|es|ed|ing)\b/i, /\bmoraliz(?:e|es|ed|ing)\b/i, 'moralise/moralize'],
  [/\bauthoris(?:e|es|ed|ing)\b/i, /\bauthoriz(?:e|es|ed|ing)\b/i, 'authorise/authorize'],
  [/\banalys(?:e|es|ed|ing)\b/i, /\banalyz(?:e|es|ed|ing)\b/i, 'analyse/analyze'],
  [/\borganis(?:e|es|ed|ing)\b/i, /\borganiz(?:e|es|ed|ing)\b/i, 'organise/organize'],
  [/\bcolours?\b/i, /\bcolors?\b/i, 'colour/color'],
  [/\bfavours?\b/i, /\bfavors?\b/i, 'favour/favor'],
  [/\bhumours?\b/i, /\bhumors?\b/i, 'humour/humor'],
  [/\btowards\b/i, /\btoward\b/i, 'towards/toward'],
];

/**
 * Strips Markdown non-prose syntax (fenced code blocks, headings, pipe tables, blockquote
 * prefixes) so sentence-opener, cadence, and paragraph scans judge prose instead of markup.
 */
function extractProseForScan(text: string): string {
  const withoutCode = text.replace(/```[\s\S]*?```/g, '');
  const lines = withoutCode.split('\n');
  const kept: string[] = [];
  for (const line of lines) {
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

function isCanonInventoryTricolon(match: string, canonLower: string): boolean {
  if (!canonLower) return false;
  const parts = match.match(/\bthe ([a-z]+),\s*the ([a-z]+),\s*and the ([a-z]+)\b/i);
  if (!parts) return false;
  const [, a, b, c] = parts;
  return (
    new RegExp(`\\b${a.toLowerCase()}s?\\b`).test(canonLower) &&
    new RegExp(`\\b${b.toLowerCase()}s?\\b`).test(canonLower) &&
    new RegExp(`\\b${c.toLowerCase()}s?\\b`).test(canonLower)
  );
}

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
      blockedBy: [],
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
  // Density, not accumulation: the raw pools are normalised to a per-1000-word basis before
  // the cap. 40 cliches in a 60k manuscript (1 per 1,500 words) is invisible to a reader and
  // must not score like 40 cliches in a 300-word draft. wordCount == 1000 reproduces the old
  // calibration exactly; the reference length is deliberate. (Owner ruling, audit 2026-12.)
  const densityK = Math.max(1000 / wordCount, 0);
  clichePts = Math.min(25, Math.round(clichePts * densityK));

  // Tier 2: Structural AI Crutches (max 30 pts)
  const proseScan = extractProseForScan(cleanText);
  const canonLower = (options.canonContext ?? '').toLowerCase();
  const declaredForm = String(options.form ?? '').trim();

  for (const item of STRUCTURAL_CRUTCHES) {
    const matches = proseScan.match(item.pattern);
    if (matches) {
      for (const m of matches) {
        if (item.label.includes('Rule-of-three') && isCanonInventoryTricolon(m, canonLower)) {
          continue;
        }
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

  // Imperative lecturer pivots ("Notice how...", "Compare each...", "Pause on...")
  const pivotMatches = proseScan.match(LECTURER_PIVOT_PATTERN) ?? [];
  const pivotCap = NONFICTION_PIVOT_FORMS.has(declaredForm) ? 1 : 2;
  if (pivotMatches.length > pivotCap) {
    const excess = pivotMatches.length - pivotCap;
    const pts = Math.min(14, excess * 6);
    crutchPts += pts;
    violations.push({
      tier: 'structural-crutch',
      rule: `Imperative lecturer pivots (${pivotMatches.length} hits; cap ${pivotCap})`,
      excerpt: pivotMatches.slice(0, 4).join(', '),
      weight: pts,
      suggestion: 'State the finding directly instead of directing the reader ("Notice...", "Compare...", "Pause on...").',
    });
  }

  // Contrastive ", never a/an/the X." negation crutches
  const neverNegMatches = proseScan.match(CONTRASTIVE_NEVER_PATTERN) ?? [];
  if (neverNegMatches.length >= 3) {
    const pts = Math.min(12, (neverNegMatches.length - 2) * 5);
    crutchPts += pts;
    violations.push({
      tier: 'structural-crutch',
      rule: `Contrastive negation crutches (", never a/the ..." x${neverNegMatches.length})`,
      excerpt: (neverNegMatches[0] ?? '').trim().slice(0, 90),
      weight: pts,
      suggestion: 'Trim repeated "X, never Y" contrasts and state the positive fact directly.',
    });
  }
  crutchPts = Math.min(30, Math.round(crutchPts * densityK));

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
  const sentences = splitSentences(proseScan || cleanText);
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

  const questions = (proseScan.match(/\?/g) ?? []).length;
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

  // Book/essay form-scoped checks (never applied to newsletters, blog posts, or unspecified)
  if (BOOK_PROSE_FORMS.has(declaredForm)) {
    const bodyParagraphs = proseScan
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter((p) => p && !/^([-*]|\d+\.)\s/.test(p));
    let inlineBoldCount = 0;
    for (const para of bodyParagraphs) {
      // Allow a single structured lead-in bold label at the very start of a paragraph
      const afterLeadIn = para.replace(/^\*\*[^*\n]{1,60}\*\*[.:]?\s+/, '');
      const matches = afterLeadIn.match(/\*\*[^*\n]{1,60}\*\*/g);
      if (matches) inlineBoldCount += matches.length;
    }
    if (inlineBoldCount >= 5) {
      punctPts += 6;
      violations.push({
        tier: 'punctuation',
        rule: `Inline bold clutter in body prose (${inlineBoldCount} mid-paragraph spans)`,
        excerpt: 'Repeated **bold** emphasis inside prose paragraphs',
        weight: 6,
        suggestion: 'Remove study-guide inline bolding from body paragraphs; reserve bold for headings, lists, and tables.',
      });
    }

    const mixedPairs: string[] = [];
    for (const [ukRe, usRe, label] of SPELLING_PAIRS) {
      if (ukRe.test(proseScan) && usRe.test(proseScan)) {
        mixedPairs.push(label);
      }
    }
    if (mixedPairs.length > 0) {
      punctPts += 4;
      violations.push({
        tier: 'punctuation',
        rule: `Mixed US/UK spelling drift (${mixedPairs.slice(0, 3).join(', ')})`,
        excerpt: mixedPairs.join(', '),
        weight: 4,
        suggestion: 'Pick one regional orthography (UK/SA or US) and apply it consistently across the chapter.',
      });
    }
  }
  punctPts = Math.min(10, punctPts);

  const score = Math.min(100, Math.round(clichePts + crutchPts + filterPts + cadencePts + punctPts));
  // Hard-block floor (mirrors both Python ports): a single heavy structural crutch blocks
  // even under threshold. Without it the gate is purely additive and one severe defect
  // hiding among passable ones gates nothing - the exact failure the owner rejected.
  const blockedBy = violations
    .filter((v) => v.tier === 'structural-crutch' && v.weight >= 12)
    .map((v) => v.rule);
  const passed = score <= threshold && blockedBy.length === 0;

  const redlineInstructions =
    violations.length === 0
      ? `ZERO-AI SLOP GATE PASSED (Score: ${score}/100, threshold <= ${threshold}). No structural or lexical slop detected.`
      : [
          `ZERO-AI SLOP GATE ${passed ? 'PASSED WITH NOTES' : 'BLOCKED'} — Slop Score: ${score}/100 (Threshold <= ${threshold})${
            blockedBy.length > 0 ? ` | HARD BLOCK: ${blockedBy[0]}` : ''
          }`,
          `MANDATORY SURGICAL FIXES:`,
          ...violations.map((v, idx) => `${idx + 1}. [${v.tier.toUpperCase()}] ${v.rule} -> "${v.excerpt}" | FIX: ${v.suggestion}`),
        ].join('\n');

  return {
    score,
    threshold,
    passed,
    blockedBy,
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
