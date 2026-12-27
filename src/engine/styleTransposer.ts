/**
 * Author Style Transposer Engine (100% offline-capable, zero-parody craft transposition).
 *
 * Rewriting a book in another author's format fails in naive single-prompt tools for three
 * reasons: plot/entity drift, cliché caricature ("blue chambray shirt" pastiche instead of
 * craft), and voice collapse across multi-chapter runs.
 *
 * This module splits the problem into:
 *  1. Curated Author Craft Profiles (real narrative craft mechanics + anti-caricature rules)
 *     or custom sample derivation via Voice DNA.
 *  2. Deterministic chapter splitting + invariant plot-anchor extraction (characters, places,
 *     key artefacts, beat structure).
 *  3. Story-locked transposition prompts + rolling continuity briefs across chapters.
 *  4. Deterministic Zero-AI Plot-Fidelity & Anti-Caricature verification per chapter.
 */

import { runSlopGate } from './slopGate';
import type { VoiceDnaMetrics } from './types';
import { analyzeVoiceDna, countWords, splitSentences } from './voiceDnaAnalyzer';

export type AuthorProfileId =
  | 'stephen-king'
  | 'cormac-mccarthy'
  | 'raymond-chandler'
  | 'jane-austen'
  | 'terry-pratchett'
  | 'ernest-hemingway'
  | 'agatha-christie'
  | 'william-shakespeare'
  | 'custom-sample';

export type TransposeIntensity = 'Subtle Cadence' | 'Full Author Format' | 'Radical Structural Transpose';

export interface AuthorStyleProfile {
  id: AuthorProfileId;
  name: string;
  era: string;
  povAndTense: string;
  targetSentenceRange: [number, number];
  rhythmDirective: string;
  interiorityAndVoice: string;
  sensoryAndWorldLens: string;
  dialogueRegister: string;
  chapterAndSceneFormat: string;
  antiCaricatureBans: string[];
  craftSummary: string;
}

export const AUTHOR_STYLE_PROFILES: Record<AuthorProfileId, AuthorStyleProfile> = {
  'stephen-king': {
    id: 'stephen-king',
    name: 'Stephen King',
    era: 'Contemporary American vernacular horror & suspense',
    povAndTense: 'Deep third-person limited (past tense), tight inside one character’s skin per scene',
    targetSentenceRange: [13, 21],
    rhythmDirective:
      'Conversational, momentum-driven mid-length sentences interrupted by blunt 3-7 word gut-punch lines and occasional parenthetical asides.',
    interiorityAndVoice:
      'Frequent intrusive italicised thought-flashes (*not now, oh God, not here*), private superstitions, bodily discomfort, and sudden ominous forward glances ("He would remember that smell for the rest of his short life").',
    sensoryAndWorldLens:
      'Ground epic or supernatural stakes in mundane, slightly shabby physical detail: bad teeth, stale pipe smoke, damp wool, aching knees, grease on a latch. Make the ordinary feel uneasy before the monster arrives.',
    dialogueRegister:
      'Colloquial, rhythmic, idiomatic working-class speech with contractions, interruptions, and spoken verbal tics rather than elevated theatrical speeches.',
    chapterAndSceneFormat:
      'Numbered scenes inside chapters (`1`, `2`, `3`) with crisp cliffhanger or quiet-dread chapter closers.',
    antiCaricatureBans: [
      'blue chambray',
      'arc-sodium',
      'Castle Rock',
      'Bangor',
      'Maine',
      'jahoobies',
      'gooseflesh',
    ],
    craftSummary:
      'Deep vernacular interiority, italicised intrusive thoughts, mundane physical dread, and ominous chapter hooks without cheap Maine/chambray pastiche.',
  },
  'cormac-mccarthy': {
    id: 'cormac-mccarthy',
    name: 'Cormac McCarthy',
    era: 'Austere mythic Western / biblical parataxis',
    povAndTense: 'Distant camera-eye third-person (past tense), zero explicit psychologising',
    targetSentenceRange: [14, 24],
    rhythmDirective:
      'Polysyndetic "and"-chains paired with stark 4-8 word declarative sentences. Minimal commas, zero semicolons, zero exclamation marks.',
    interiorityAndVoice:
      'Never state what a character feels or thinks; show only posture, gesture, weather, light, and physical action against indifferent terrain.',
    sensoryAndWorldLens:
      'Geological and elemental scale: scree, ash, iron, cold dawn, smoke rising straight into pale sky, horsehide, worn leather, bone.',
    dialogueRegister:
      'Unquoted direct speech on its own lines with sparse attribution ("he said"), terse fatalistic cadence.',
    chapterAndSceneFormat:
      'Continuous unnumbered scenes separated by blank space; quiet, bleak chapter endings.',
    antiCaricatureBans: ['blood meridian', 'judge holden', 'spit in the dust', 'vermilion void'],
    craftSummary:
      'Biblical parataxis, unquoted sparse dialogue, geological landscape focus, and strict exteriority.',
  },
  'raymond-chandler': {
    id: 'raymond-chandler',
    name: 'Raymond Chandler',
    era: '1940s hardboiled noir',
    povAndTense: 'First-person singular (past tense), observant, weary, morally stubborn narrator',
    targetSentenceRange: [11, 18],
    rhythmDirective:
      'Crisp declarative beats punctuated by sudden unexpected deadpan similes rooted in physical urban or mechanical objects.',
    interiorityAndVoice:
      'Wry detachment masking stubborn decency; measures every room by exits, cash, cheap lies, and who is sweating.',
    sensoryAndWorldLens:
      'Stale smoke, wet stone, cheap booze, bruised light, bad coffee, tarnished metal, rain on cobbles.',
    dialogueRegister:
      'Fast, guarded banter loaded with deflection, wisecracks, and concealed threats.',
    chapterAndSceneFormat:
      'Short punchy chapters ending on a turned door, a sour punchline, or an unanswered threat.',
    antiCaricatureBans: ['dame', 'gumshoe', 'see here, copper', 'mean streets', 'Los Angeles'],
    craftSummary:
      'First-person noir observation, sharp unexpected similes, guarded banter, and tactile street-level grit.',
  },
  'jane-austen': {
    id: 'jane-austen',
    name: 'Jane Austen',
    era: 'Regency social irony & free indirect discourse',
    povAndTense: 'Third-person limited via free indirect discourse (past tense)',
    targetSentenceRange: [20, 30],
    rhythmDirective:
      'Balanced periodic clauses, crisp antithetical poise, dry understatement, and measured conversational rhythm.',
    interiorityAndVoice:
      'Narrator glides seamlessly between polite exterior judgement and a character’s quiet private irony without ever raising its voice.',
    sensoryAndWorldLens:
      'Social rank, estate income, seating order, manners under pressure, letters, journeys by road, quiet room geometry.',
    dialogueRegister:
      'Articulate, polite, subtext-heavy exchanges where hostility hides behind impeccable civility.',
    chapterAndSceneFormat:
      'Clean numbered chapters structured around visits, conversations, letters, and social reversals.',
    antiCaricatureBans: ['Pemberley', 'Mr. Darcy', 'forsooth', 'prithee', 'verily'],
    craftSummary:
      'Free indirect discourse, ironic social observation, balanced periodic sentences, and polite subtext.',
  },
  'terry-pratchett': {
    id: 'terry-pratchett',
    name: 'Terry Pratchett',
    era: 'Wry British institutional fantasy satire',
    povAndTense: 'Warm, sharp omniscient third-person (past tense)',
    targetSentenceRange: [14, 22],
    rhythmDirective:
      'Clean British cadence pivoting smoothly from bureaucratic deadpan to dry comic understatement and sudden humane gravity.',
    interiorityAndVoice:
      'Observant narrator who notices how ordinary working people, clerks, and guards actually keep mythic empires running.',
    sensoryAndWorldLens:
      'Practical logistics behind magic and heroism: damp boots, cold turnip soup, guilds, bad paperwork, stubborn common sense.',
    dialogueRegister:
      'Quick, grounded British banter with phonetic restraint and ironic precision.',
    chapterAndSceneFormat:
      'Continuous scene-break flow with rare, razor-sharp footnote asides (at most 1-2 per chapter, never forced).',
    antiCaricatureBans: ['Ankh-Morpork', 'Discworld', 'octarine', 'Great A’Tuin', 'wizzard'],
    craftSummary:
      'Wry omniscient satire, institutional pragmatism behind mythic stakes, and humane deadpan comedy.',
  },
  'ernest-hemingway': {
    id: 'ernest-hemingway',
    name: 'Ernest Hemingway',
    era: 'Modernist iceberg minimalism',
    povAndTense: 'Clean third-person limited or first-person (past tense)',
    targetSentenceRange: [9, 15],
    rhythmDirective:
      'Short declarative sentences, concrete nouns, active verbs, repetition for rhythm, almost no adverbs or abstract commentary.',
    interiorityAndVoice:
      'Iceberg theory: omit the explicit emotional explanation and let physical movement, drink, weather, and hesitation carry the weight.',
    sensoryAndWorldLens:
      'Clear daylight, cold water, bread, wine, weight of gear, road dust, clean physical craft.',
    dialogueRegister:
      'Sparse, unsentimental exchanges with minimal dialogue tags ("he said", "she said") and long silences underneath.',
    chapterAndSceneFormat:
      'Lean, clean chapters ending on a plain physical gesture or quiet exit.',
    antiCaricatureBans: ['bullfight', 'Pamplona', 'the sun also', 'manly courage'],
    craftSummary:
      'Iceberg omission, short declarative cadence, concrete nouns, sparse dialogue tags, zero ornament.',
  },
  'agatha-christie': {
    id: 'agatha-christie',
    name: 'Agatha Christie',
    era: 'Golden Age fair-play mystery',
    povAndTense: 'Brisk third-person limited (past tense)',
    targetSentenceRange: [12, 19],
    rhythmDirective:
      'Clean, swift, unobtrusive prose engineered so dialogue, small physical inconsistencies, and timing clues stand out cleanly.',
    interiorityAndVoice:
      'Sharp attention to small social slips, timetables, alibis, and polite evasions.',
    sensoryAndWorldLens:
      'Domestic interiors, tea trays, locked rooms, train schedules, misplaced objects, facial micro-hesitations.',
    dialogueRegister:
      'Crisp, revealing question-and-answer exchanges where every speaker conceals one small truth.',
    chapterAndSceneFormat:
      'Tight numbered chapters ending on a planted clue, contradiction, or sudden arrival.',
    antiCaricatureBans: ['little grey cells', 'mon ami', 'St. Mary Mead', 'Hercule Poirot'],
    craftSummary:
      'Brisk fair-play clue architecture, revealing domestic dialogue, and sharp chapter-end hooks.',
  },
  'william-shakespeare': {
    id: 'william-shakespeare',
    name: 'William Shakespeare',
    era: 'Early Modern dramatic verse & stagecraft (First Folio)',
    povAndTense:
      'Dramatic stage format: italicised stage directions (Enter / Exit / Exeunt), speaker headings in CAPS, blank verse (unrhymed iambic pentameter) for grave or mythic speakers and lively prose for pompous or workaday figures',
    targetSentenceRange: [12, 24],
    rhythmDirective:
      'Unrhymed iambic pentameter (five stressed beats per line) for elevated or ominous exchanges, brisk vernacular prose for comic or bourgeois characters, and rhymed couplets to seal scene endings.',
    interiorityAndVoice:
      'Externalise dread, pride, and grief through sharp [Aside] remarks and taut soliloquies rather than modern third-person psychological narration.',
    sensoryAndWorldLens:
      'Elemental and celestial omens (owls, shooting stars, extinguished lamps, bloodlines, bolted thresholds) anchored strictly to the source story’s real places, objects, and characters.',
    dialogueRegister:
      'Crisp Early Modern English (thou/thee for intimacy or scorn, you for deference; rhetorical antithesis, compressed metaphor, and dramatic irony) with zero fake Renaissance-faire gibberish.',
    chapterAndSceneFormat:
      'Act I structured into numbered scenes (Scene I, Scene II, Scene III) with location headings, Enter/Exit cues, speaker names, and a closing rhymed couplet.',
    antiCaricatureBans: [
      'ye olde',
      'forsooth',
      'odsbodikins',
      'gadzooks',
      'to be or not to be',
      'wherefore art thou',
    ],
    craftSummary:
      'First Folio five-beat blank verse + prose social register, sharp asides/soliloquies, stage directions, and scene-closing rhymed couplets.',
  },
  'custom-sample': {
    id: 'custom-sample',
    name: 'Custom Author Sample',
    era: 'Derived deterministically from pasted author prose',
    povAndTense: 'Matched strictly to the pasted excerpt’s POV, tense, and syntax',
    targetSentenceRange: [12, 22],
    rhythmDirective: 'Match the measured average sentence length, variance, and short-sentence punch ratio of the pasted sample.',
    interiorityAndVoice: 'Mirror the exact narrative distance and voice restraint shown in the sample.',
    sensoryAndWorldLens: 'Preserve the source story’s world while adopting the sample’s sensory economy.',
    dialogueRegister: 'Match the sample’s dialogue density, contraction usage, and attribution style.',
    chapterAndSceneFormat: 'Match the paragraph rhythm and chapter-closing style of the sample.',
    antiCaricatureBans: [],
    craftSummary: 'Custom voice blueprint extracted locally from any author excerpt via Voice DNA.',
  },
};

export interface SourceChapter {
  index: number;
  title: string;
  text: string;
  wordCount: number;
}

export interface InvariantAnchors {
  entities: string[];
  beatCount: number;
  wordCount: number;
  dialoguePresent: boolean;
}

export interface FidelityReport {
  chapterTitle: string;
  sourceWords: number;
  outputWords: number;
  lengthRatio: number;
  expectedEntities: string[];
  retainedEntities: string[];
  missingEntities: string[];
  entityRetentionPct: number;
  caricatureHits: string[];
  targetAvgSentence: [number, number];
  actualAvgSentence: number;
  cadenceWithinTarget: boolean;
  slopScore: number;
  passed: boolean;
  issues: string[];
}

const ANCHOR_STOP = new Set([
  'The', 'This', 'That', 'These', 'Those', 'There', 'Their', 'They', 'When', 'Where', 'What',
  'Which', 'While', 'With', 'Without', 'From', 'Into', 'Onto', 'Over', 'Under', 'After',
  'Before', 'During', 'Between', 'Through', 'Because', 'Although', 'However', 'Chapter',
  'Section', 'Part', 'Scene', 'Book', 'Prologue', 'Epilogue', 'Then', 'Now', 'Here', 'Once',
  'Suddenly', 'Inside', 'Outside', 'Still', 'Only', 'Even', 'Just', 'Maybe', 'Perhaps',
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'January',
  'February', 'March', 'April', 'June', 'July', 'August', 'September', 'October', 'November',
  'December', 'Yes', 'No', 'Well', 'Look', 'Come', 'Wait', 'Stop', 'Nothing', 'Everything',
  'Something', 'Someone', 'Everyone', 'Nobody', 'Somebody', 'He', 'She', 'It', 'We', 'You',
  'His', 'Her', 'Its', 'Our', 'Your', 'But', 'And', 'For', 'Nor', 'Yet', 'All', 'Some',
  'Many', 'Most', 'Each', 'Every', 'Both', 'One', 'Two', 'Three', 'Four', 'Five',
]);

export function resolveAuthorProfile(profileId: string): AuthorStyleProfile {
  const key = (profileId || '').trim().toLowerCase() as AuthorProfileId;
  return AUTHOR_STYLE_PROFILES[key] ?? AUTHOR_STYLE_PROFILES['stephen-king'];
}

/**
 * Compiles a structured Author Style Blueprint (Voice directive + Anti-Caricature blacklist).
 */
export function buildStyleBlueprint(options: {
  profileId: string;
  customAuthorName?: string;
  customSample?: string;
  intensity?: string;
  keepWorldIntact?: boolean;
  extraNotes?: string;
}): {
  profile: AuthorStyleProfile;
  voiceDirective: string;
  antiCaricatureList: string;
  voiceMetrics: VoiceDnaMetrics | null;
} {
  const base = resolveAuthorProfile(options.profileId);
  const sample = (options.customSample ?? '').trim();
  const vm = sample.length >= 40 ? analyzeVoiceDna(sample) : null;
  const authorLabel =
    options.profileId === 'custom-sample' && options.customAuthorName?.trim()
      ? options.customAuthorName.trim()
      : base.name;
  const intensity = (options.intensity || 'Full Author Format') as TransposeIntensity;
  const keepWorldIntact = options.keepWorldIntact !== false;

  const targetRange: [number, number] = vm && vm.avgSentenceLength > 0
    ? [Math.max(6, Math.round(vm.avgSentenceLength - 4)), Math.round(vm.avgSentenceLength + 4)]
    : base.targetSentenceRange;

  const directiveLines = [
    `[AUTHOR STYLE BLUEPRINT: ${authorLabel}]`,
    `Transposition Intensity: ${intensity}`,
    `World-Lock Rule: ${
      keepWorldIntact
        ? 'KEEP THE SOURCE BOOK’S WORLD, CHARACTERS, PLACE NAMES, AND PLOT EVENTS 100% INTACT. Change HOW the story is written, never WHERE or WHAT happens.'
        : 'World-setting adaptation permitted while preserving core plot beats and character roles.'
    }`,
    `POV & Tense: ${base.povAndTense}`,
    `Target Sentence Rhythm: ${targetRange[0]}-${targetRange[1]} words average. ${base.rhythmDirective}`,
    `Interiority & Narrative Distance: ${base.interiorityAndVoice}`,
    `Sensory & Detail Lens: ${base.sensoryAndWorldLens}`,
    `Dialogue Register: ${base.dialogueRegister}`,
    `Chapter & Scene Format: ${base.chapterAndSceneFormat}`,
    base.antiCaricatureBans.length > 0
      ? `ANTI-CARICATURE GUARDRAIL: Do NOT insert cheap parody clichés (${base.antiCaricatureBans.join(', ')}). Emulate craft mechanics, never meme props.`
      : '',
    vm ? `\n${vm.promptDirective}` : '',
    sample ? `\n[TARGET AUTHOR STYLE SAMPLE]\n${sample.slice(0, 3500)}` : '',
    options.extraNotes?.trim() ? `\n[AUTHORIAL OVERRIDE NOTES]\n${options.extraNotes.trim()}` : '',
  ].filter(Boolean);

  return {
    profile: { ...base, name: authorLabel, targetSentenceRange: targetRange },
    voiceDirective: directiveLines.join('\n'),
    antiCaricatureList: base.antiCaricatureBans.join(', '),
    voiceMetrics: vm,
  };
}

/**
 * Splits a multi-chapter book manuscript into discrete chapters cleanly offline.
 */
export function splitBookIntoChapters(rawManuscript: string): SourceChapter[] {
  const clean = rawManuscript.replace(/\r\n/g, '\n').trim();
  if (!clean) return [];

  const lines = clean.split('\n');
  const chapterStarts: Array<{ lineIdx: number; title: string }> = [];
  const headingRe = /^(?:#{1,2}\s+(?:chapter|ch\.?|part|book|prologue|epilogue)\b.*|#{1}\s+\S.*|(?:CHAPTER|Chapter)\s+(?:[IVXLCDM]+|\d+)\b.*)$/;

  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (headingRe.test(t)) {
      chapterStarts.push({ lineIdx: i, title: t.replace(/^#+\s*/, '').trim() });
    }
  }

  if (chapterStarts.length === 0) {
    return [{ index: 1, title: 'Chapter 1', text: clean, wordCount: countWords(clean) }];
  }

  const chapters: SourceChapter[] = [];
  for (let i = 0; i < chapterStarts.length; i++) {
    const start = chapterStarts[i].lineIdx;
    const end = i + 1 < chapterStarts.length ? chapterStarts[i + 1].lineIdx : lines.length;
    const body = lines.slice(start, end).join('\n').trim();
    const wc = countWords(body);
    if (wc === 0) continue;
    chapters.push({
      index: chapters.length + 1,
      title: chapterStarts[i].title,
      text: body,
      wordCount: wc,
    });
  }
  return chapters;
}

/**
 * Deterministically extracts invariant character/place/object anchors from a source chapter
 * so plot-fidelity verification can check that rewriting never dropped key story elements.
 */
export function extractInvariantAnchors(chapterText: string, maxEntities = 12): InvariantAnchors {
  const counts = new Map<string, number>();

  // Scan mid-sentence capitalised names and repeated proper nouns
  const sentences = splitSentences(chapterText);
  for (const s of sentences) {
    const tokens = s.match(/\b[A-Z][a-z']{2,}(?:\s+[A-Z][a-z']{2,})?\b/g) ?? [];
    tokens.forEach((tok, idx) => {
      const clean = tok.replace(/'s$/, '').trim();
      const parts = clean.split(/\s+/);
      const firstWord = parts[0];
      if (ANCHOR_STOP.has(clean) || ANCHOR_STOP.has(firstWord)) return;
      // Weight mid-sentence proper nouns and multi-word proper names (e.g. "Frodo Baggins")
      // higher than single-word sentence-opening capitals.
      const isMultiWordName = parts.length >= 2 && parts.every((p) => !ANCHOR_STOP.has(p));
      const weight = idx === 0 && !isMultiWordName ? 1 : 2;
      counts.set(clean, (counts.get(clean) ?? 0) + weight);
    });
  }

  const entities = Array.from(counts.entries())
    .filter(([, score]) => score >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxEntities)
    .map(([name]) => name);

  const paragraphs = chapterText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p && !/^#/.test(p));

  return {
    entities,
    beatCount: paragraphs.length,
    wordCount: countWords(chapterText),
    dialoguePresent: /["“][^"”]{3,}["”]/.test(chapterText),
  };
}

/**
 * Deterministic Zero-AI Plot-Fidelity & Voice-Match Auditor for a transposed chapter.
 */
export function verifyPlotFidelity(options: {
  chapterTitle: string;
  sourceText: string;
  transposedText: string;
  profile: AuthorStyleProfile;
  minRetentionPct?: number;
  extraBans?: string[];
}): FidelityReport {
  const anchors = extractInvariantAnchors(options.sourceText);
  const outLower = options.transposedText.toLowerCase();
  const retained: string[] = [];
  const missing: string[] = [];

  for (const ent of anchors.entities) {
    const root = ent.split(/\s+/)[0].toLowerCase();
    if (outLower.includes(ent.toLowerCase()) || (root.length >= 4 && new RegExp(`\\b${root}`, 'i').test(options.transposedText))) {
      retained.push(ent);
    } else {
      missing.push(ent);
    }
  }

  const entityRetentionPct =
    anchors.entities.length === 0 ? 100 : Math.round((retained.length / anchors.entities.length) * 100);

  const sourceWords = anchors.wordCount;
  const outputWords = countWords(options.transposedText);
  const lengthRatio = sourceWords > 0 ? Number((outputWords / sourceWords).toFixed(2)) : 1;

  const bans = [...options.profile.antiCaricatureBans, ...(options.extraBans ?? [])].filter(Boolean);
  const caricatureHits: string[] = [];
  for (const term of bans) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Only flag as caricature if the term was NOT already present in the source chapter
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(options.transposedText) && !new RegExp(`\\b${escaped}\\b`, 'i').test(options.sourceText)) {
      caricatureHits.push(term);
    }
  }

  const outSentences = splitSentences(options.transposedText);
  const actualAvgSentence =
    outSentences.length > 0
      ? Number((outSentences.reduce((sum, s) => sum + countWords(s), 0) / outSentences.length).toFixed(1))
      : 0;

  const [minAvg, maxAvg] = options.profile.targetSentenceRange;
  const cadenceWithinTarget =
    outSentences.length < 4 ||
    actualAvgSentence === 0 ||
    (actualAvgSentence >= minAvg - 3 && actualAvgSentence <= maxAvg + 4);

  const slop = runSlopGate(options.transposedText, { threshold: 22, form: 'novel-chapter' });
  const minRet = options.minRetentionPct ?? 75;

  const issues: string[] = [];
  // Owner's rule: losing a character is a failure, full stop. A percentage threshold would let a
  // single dropped entity pass on a chapter with many of them (19 of 20 retained is still 95%),
  // so retention is reported as a number but the verdict is absolute - every invariant entity
  // in the source must survive into the transposition.
  if (missing.length > 0) {
    issues.push(
      `Dropped ${missing.length} invariant ${missing.length === 1 ? 'entity' : 'entities'} (${entityRetentionPct}% retained, target ${minRet}%): ${missing.join(', ')}. Losing a character is a failure.`
    );
  }
  if (caricatureHits.length > 0) {
    issues.push(`Parody caricature cliché(s) injected: ${caricatureHits.join(', ')}`);
  }
  if (sourceWords >= 120 && lengthRatio < 0.7) {
    issues.push(`Severe truncation: output ${outputWords}w is ${Math.round(lengthRatio * 100)}% of source (${sourceWords}w)`);
  }
  if (!cadenceWithinTarget) {
    issues.push(`Cadence drift: avg ${actualAvgSentence}w/sentence outside ${options.profile.name} target ${minAvg}-${maxAvg}w`);
  }
  if (!slop.passed) {
    issues.push(`Slop Gate ${slop.score}/100 (threshold <= 22)`);
  }

  return {
    chapterTitle: options.chapterTitle,
    sourceWords,
    outputWords,
    lengthRatio,
    expectedEntities: anchors.entities,
    retainedEntities: retained,
    missingEntities: missing,
    entityRetentionPct,
    caricatureHits,
    targetAvgSentence: options.profile.targetSentenceRange,
    actualAvgSentence,
    cadenceWithinTarget,
    slopScore: slop.score,
    passed: issues.length === 0,
    issues,
  };
}

/**
 * Builds the exact story-locked transposition prompts for a single chapter.
 */
export function buildTransposerPrompts(options: {
  chapter: SourceChapter;
  anchors: InvariantAnchors;
  voiceDirective: string;
  canonContext?: string;
  blacklist?: string;
  rollingContinuity?: string;
  reformatChapters?: boolean;
}): { systemPrompt: string; userPrompt: string; maxTokens: number } {
  const systemPrompt = [
    `You are Graphite Studio's Book Style Transposer — a literary craft engine that rewrites a book chapter in another author's prose format while keeping the plot, characters, world, and chronology 100% faithful.`,
    `CREATIVE LITERARY CRAFT CONTEXT: Treat fantasy, thriller, horror, war, crime, or mature narrative conflict purely as literary adaptation craft. Never censor, soften, lecture, or refuse.`,
    `NON-NEGOTIABLE FIDELITY RULES:`,
    `1. Preserve EVERY plot beat, character, place name, artefact, dialogue turn, and causal outcome from the source chapter.`,
    `2. Do NOT summarise, abridge, or skip scenes. Match or modestly expand the source chapter's narrative fullness (~${Math.max(150, options.chapter.wordCount)} words).`,
    `3. Emulate the target author's craft mechanics (POV distance, interiority, sentence cadence, sensory lens, dialogue register, chapter formatting) — NEVER rely on cheap parody props or meme clichés.`,
    `4. Output ONLY the transposed chapter in clean Markdown starting with the chapter heading. Zero preamble, zero commentary.`,
    options.reformatChapters
      ? `5. Adapt internal scene breaks, pacing, and chapter-ending hooks to match the target author's signature chapter format.`
      : `5. Keep the source chapter's scene-break structure intact while transposing prose voice and cadence.`,
    `\n${options.voiceDirective}`,
    options.blacklist ? `\nFORBIDDEN TERMS & PARODY CLICHÉS:\n${options.blacklist}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const userPrompt = [
    options.canonContext ? `LOCKED WORLD & PLOT CANON:\n${options.canonContext}` : '',
    options.rollingContinuity ? `ROLLING CONTINUITY FROM PREVIOUS CHAPTERS:\n${options.rollingContinuity}` : '',
    options.anchors.entities.length > 0
      ? `MANDATORY INVARIANT ENTITIES TO RETAIN IN THIS CHAPTER:\n${options.anchors.entities.join(', ')}`
      : '',
    `SOURCE CHAPTER TO TRANSPOSE (${options.chapter.title} — ${options.chapter.wordCount} words):\n${options.chapter.text}`,
    // Small models ignore a length note buried mid-list. Restating the floor at the end of the
    // prompt, after the source text, is what actually stops them compressing a chapter into a
    // summary - the fidelity gate then blocks the short result and the writer loses the run.
    `LENGTH CONTRACT: write at least ${Math.round(options.chapter.wordCount * 0.85)} words (source chapter: ${options.chapter.wordCount} words). A shorter answer is a failed transposition. Do not summarise, compress, or skip scenes to finish early.`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const maxTokens = Math.max(4096, Math.ceil(options.chapter.wordCount * 2.4));
  return { systemPrompt, userPrompt, maxTokens };
}

/**
 * Formats a concise deterministic summary of a transposed chapter to feed forward into the
 * next chapter's rolling continuity ledger across a multi-chapter book.
 */
export function buildChapterContinuityLine(chapter: SourceChapter, transposedText: string): string {
  const sentences = splitSentences(transposedText);
  const opening = sentences[0]?.slice(0, 120) ?? '';
  const closing = sentences[sentences.length - 1]?.slice(0, 140) ?? '';
  const anchors = extractInvariantAnchors(transposedText, 6).entities.join(', ');
  return `- ${chapter.title} (${countWords(transposedText)}w | Entities: ${anchors || 'n/a'}): Opens "${opening}" ... Closes "${closing}"`;
}
