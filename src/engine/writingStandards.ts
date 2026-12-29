/**
 * Structure standards: is this artifact the FORM it claims to be?
 *
 * The slop gate answers "is the prose clean?". It cannot answer "is this a chapter?", and
 * that is why a 120-word fragment scores 0 and passes. A model told to write a chapter will
 * happily return a beat, because nothing in the pipeline knows a chapter has a size.
 *
 * So structure is a separate axis with its own verdict, and it is judged against a DECLARED
 * form rather than against a generic length. 120 words is:
 *
 *   - a failure as a novel chapter  (a chapter is a unit of reading, not a paragraph)
 *   - a pass as flash fiction       (100-1,000 words is the form's whole range)
 *
 * The numbers below are published ranges, not opinions. Where there is no authority - most
 * chapter-length "rules" are folklore - the profile says so and uses a genre band instead.
 * A gate that invents a standard is worse than no gate: it teaches the writer to satisfy it.
 */

import { evaluateStructureViaBlood, getGateStatus } from './bloodGate';
import { runSlopGate, type SlopGateOptions } from './slopGate';
import type { SlopGateReport } from './types';

export type ArtifactForm =
  | 'novel-chapter'
  | 'short-story'
  | 'flash-fiction'
  | 'novelette'
  | 'novella'
  | 'essay'
  | 'op-ed'
  | 'longform-article'
  | 'blog-post'
  | 'newsletter'
  | 'screenplay-scene'
  | 'nonfiction-chapter';

export interface FormProfile {
  id: ArtifactForm;
  label: string;
  /** Below this, it is not this form at all - it is a different, smaller unit. */
  wordMin: number;
  /** The band a competent draft of this form lands in. */
  wordBand: [number, number];
  /** Above this, the form has been exceeded and the unit should be split. */
  wordMax: number;
  /** If the text is far under wordMin, this is what the fragment actually is. */
  smallerUnit: string;
  source: string;
}

/**
 * Ranges from sources that can be pointed at:
 *  - SFWA competition definitions (short story <7,500; novelette 7,500-17,500;
 *    novella 17,500-40,000; novel 40,000+) - the only widely used numeric authority.
 *  - Flash fiction convention: 100-1,000 words, usually under 500.
 *  - Op-ed convention: 700-800 words (major outlets publish to that length).
 *  - Chapter length has no authority; genre practice is the honest basis, and the profile
 *    says as much rather than pretending to cite a rule.
 */
const PROFILES: Record<ArtifactForm, FormProfile> = {
  'novel-chapter': {
    id: 'novel-chapter',
    label: 'Novel chapter',
    wordMin: 800,
    wordBand: [1500, 5000],
    wordMax: 8000,
    smallerUnit: 'a scene beat or a scene, not a chapter',
    source:
      'No authority defines chapter length; genre practice. Commercial and literary adult ' +
      'fiction most often runs 1,500-5,000 words per chapter, thrillers shorter (800-1,500), ' +
      'YA 1,500-3,000. Under ~800 words it is a scene or a beat.',
  },
  'nonfiction-chapter': {
    id: 'nonfiction-chapter',
    label: 'Nonfiction chapter',
    wordMin: 1200,
    wordBand: [2000, 6000],
    wordMax: 10000,
    smallerUnit: 'a section or subsection, not a chapter',
    source: 'Trade nonfiction practice: 2,000-6,000 words per chapter; a section is 300-1,200.',
  },
  'short-story': {
    id: 'short-story',
    label: 'Short story',
    wordMin: 1000,
    wordBand: [1500, 7500],
    wordMax: 7500,
    smallerUnit: 'flash fiction, not a short story',
    source: 'SFWA: short story is under 7,500 words. 1,000-1,500 is the commercial floor.',
  },
  'flash-fiction': {
    id: 'flash-fiction',
    label: 'Flash fiction',
    wordMin: 100,
    // 100 is included deliberately: a drabble is exactly 100 words and is a recognised
    // flash form, so a 120-word piece is a legitimate member, not a short one.
    wordBand: [100, 1000],
    wordMax: 1000,
    smallerUnit: 'a micro-fiction line or a prose poem fragment',
    source: 'Flash convention: 100-1,000 words, most markets capping at 500-1,000.',
  },
  novelette: {
    id: 'novelette',
    label: 'Novelette',
    wordMin: 7500,
    wordBand: [7500, 17500],
    wordMax: 17500,
    smallerUnit: 'a short story, not a novelette',
    source: 'SFWA: novelette is 7,500-17,500 words.',
  },
  novella: {
    id: 'novella',
    label: 'Novella',
    wordMin: 17500,
    wordBand: [17500, 40000],
    wordMax: 40000,
    smallerUnit: 'a novelette or a long short story, not a novella',
    source: 'SFWA: novella is 17,500-40,000 words.',
  },
  essay: {
    id: 'essay',
    label: 'Essay',
    wordMin: 800,
    wordBand: [1000, 5000],
    wordMax: 8000,
    smallerUnit: 'a blog post or a note, not an essay',
    source: 'Literary and magazine essay practice: 1,000-5,000 words; 800 is the practical floor.',
  },
  'op-ed': {
    id: 'op-ed',
    label: 'Op-ed',
    wordMin: 600,
    wordBand: [700, 800],
    wordMax: 1200,
    smallerUnit: 'a letter to the editor, not an op-ed',
    source: 'Major outlets commission 700-800 words and cut at 1,200.',
  },
  'longform-article': {
    id: 'longform-article',
    label: 'Longform article',
    wordMin: 2000,
    wordBand: [3000, 10000],
    wordMax: 20000,
    smallerUnit: 'a feature or a blog post, not longform',
    source: 'Longform convention: 3,000-10,000 words; "longread" starts at 2,000.',
  },
  'blog-post': {
    id: 'blog-post',
    label: 'Blog post',
    wordMin: 300,
    wordBand: [600, 2000],
    wordMax: 3000,
    smallerUnit: 'a note or a status update, not a post',
    source: 'Practice: 600-2,000 words; under 300 it is a note.',
  },
  newsletter: {
    id: 'newsletter',
    label: 'Newsletter issue',
    wordMin: 400,
    wordBand: [800, 2500],
    wordMax: 4000,
    smallerUnit: 'a single item, not an issue',
    source: 'Practice: 800-2,500 words per issue.',
  },
  'screenplay-scene': {
    id: 'screenplay-scene',
    label: 'Screenplay scene',
    wordMin: 60,
    wordBand: [120, 900],
    wordMax: 1500,
    smallerUnit: 'a slugline and a beat, not a scene',
    source: 'Screen convention: 1 page ~ 1 minute of screen time; a scene runs 1-5 pages.',
  },
};

export function getFormProfile(form: ArtifactForm): FormProfile {
  return PROFILES[form];
}

const FORM_IDS = Object.keys(PROFILES) as ArtifactForm[];

/** Guards hand-edited JSON and stale presets: an unknown form must abstain, never throw. */
export function isArtifactForm(value: unknown): value is ArtifactForm {
  return typeof value === 'string' && (FORM_IDS as string[]).includes(value);
}

export function listForms(): FormProfile[] {
  return Object.values(PROFILES);
}

export type StructureVerdict = 'pass' | 'below-form' | 'far-below-form' | 'above-form';

export interface ShapeStats {
  paragraphs: number;
  avgParagraphWords: number;
  longestParagraphWords: number;
  /** Lines that are only a dinkus/asterisks/rule - the visible scene break. */
  sceneBreaks: number;
  /** Share of paragraphs that open on dialogue punctuation. */
  dialogueShare: number;
  headings: number;
  sentences: number;
  avgSentenceWords: number;
}

export interface StructureIssue {
  code:
    | 'too-short'
    | 'too-long'
    | 'empty'
    | 'giant-paragraph'
    | 'no-scene-break'
    | 'no-dialogue'
    | 'dialogue-heavy'
    | 'no-subheadings'
    | 'long-sentences';
  severity: 'warning' | 'error';
  message: string;
}

export interface StructureReport {
  form: ArtifactForm;
  label: string;
  words: number;
  band: [number, number];
  verdict: StructureVerdict;
  /** 0 = comfortably inside the form, 100 = nowhere near it. */
  score: number;
  issues: StructureIssue[];
  /** What the text actually is, when it is too small for the declared form. */
  looksLike: string | null;
  shape: ShapeStats;
  source: string;
}

function words(text: string): number {
  const trimmed = text.replace(/\[\[\/?LOCK\]\]/g, ' ').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

const FICTION_FORMS: ArtifactForm[] = ['novel-chapter', 'short-story', 'flash-fiction', 'novelette', 'novella'];
/** Forms where a reader expects subheads to navigate once the piece gets long. */
const HEADED_FORMS: ArtifactForm[] = ['nonfiction-chapter', 'longform-article', 'newsletter', 'blog-post', 'essay'];

/** A dinkus or rule on its own line: * * *, ***, ---, ~~~, #. The visible scene break. */
const DINKUS = /^[\s*#~_=\-—–·•.]{3,}$/;
const HEADING = /^#{1,6}\s+\S/;
const DIALOGUE_OPEN = /^["'“”‘’—–]/;

function isTableBlock(block: string): boolean {
  const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
  return lines.length > 0 && lines.every((l) => l.startsWith('|'));
}

function isBlockquoteBlock(block: string): boolean {
  const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
  return lines.length > 0 && lines.every((l) => l.startsWith('>'));
}

function isCodeFenceBlock(block: string): boolean {
  return block.trimStart().startsWith('```');
}

function wordCount(s: string): number {
  return s.split(/\s+/).filter(Boolean).length;
}

/**
 * Measures the shape of the prose rather than its length. These are the things a reader
 * feels before they can name them: a wall of text with no breath in it, a 3,000-word chapter
 * with nobody speaking, a long article with no signposts.
 *
 * Every shape check is a WARNING. Length can block, because a 120-word chapter is
 * objectively not the form; shape cannot, because a chapter with no dialogue is a defensible
 * choice and the gate has no business overruling it.
 */
export function analyzeShape(text: string): ShapeStats {
  const clean = text
    .replace(/\[\[\/?LOCK\]\]/g, ' ')
    .replace(/```[\s\S]*?```/g, '');
  const blocks = clean.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  const paragraphs = blocks.filter(
    (b) =>
      !DINKUS.test(b) &&
      !HEADING.test(b) &&
      !isTableBlock(b) &&
      !isBlockquoteBlock(b) &&
      !isCodeFenceBlock(b)
  );
  const paraWordCounts = paragraphs.map(wordCount);
  const longest = paraWordCounts.length ? Math.max(...paraWordCounts) : 0;
  const paraTotal = paraWordCounts.reduce((a, b) => a + b, 0);
  const dialogue = paragraphs.filter((p) => DIALOGUE_OPEN.test(p)).length;
  const proseOnly = paragraphs.join('\n\n');
  const sentences = proseOnly
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    paragraphs: paragraphs.length,
    avgParagraphWords: paragraphs.length ? Math.round(paraTotal / paragraphs.length) : 0,
    longestParagraphWords: longest,
    sceneBreaks: blocks.filter((b) => DINKUS.test(b)).length,
    dialogueShare: paragraphs.length ? Math.round((dialogue / paragraphs.length) * 100) / 100 : 0,
    headings: blocks.filter((b) => HEADING.test(b)).length,
    sentences: sentences.length,
    avgSentenceWords: sentences.length ? Math.round(paraTotal / sentences.length) : 0,
  };
}

function shapeIssues(form: ArtifactForm, count: number, shape: ShapeStats): StructureIssue[] {
  const out: StructureIssue[] = [];

  if (shape.longestParagraphWords > 250) {
    out.push({
      code: 'giant-paragraph',
      severity: 'warning',
      message: `One paragraph runs ${shape.longestParagraphWords} words. Past ~200 the reader loses the thread; break it.`,
    });
  }

  if (FICTION_FORMS.includes(form)) {
    if (count >= 2000 && shape.sceneBreaks === 0) {
      out.push({
        code: 'no-scene-break',
        severity: 'warning',
        message: `${count} words of fiction with no scene break. A chapter usually moves through more than one place or moment.`,
      });
    }
    if (count >= 1500 && shape.dialogueShare === 0) {
      out.push({
        code: 'no-dialogue',
        severity: 'warning',
        message: `${count} words of fiction with no dialogue in it. Deliberate is fine; by default it reads distant.`,
      });
    }
    if (count >= 1000 && shape.dialogueShare > 0.7) {
      out.push({
        code: 'dialogue-heavy',
        severity: 'warning',
        message: `${Math.round(shape.dialogueShare * 100)}% of paragraphs open on dialogue. The scene has no room to breathe.`,
      });
    }
  }

  if (HEADED_FORMS.includes(form) && count >= 2000 && shape.headings === 0) {
    out.push({
      code: 'no-subheadings',
      severity: 'warning',
      message: `${count} words with no subheads. A reader cannot see the shape of the argument.`,
    });
  }

  // Only meaningful once there are enough sentences to be a pattern - a single
  // unpunctuated block would otherwise trip this on any short sample.
  if (shape.sentences >= 5 && shape.avgSentenceWords > 30) {
    out.push({
      code: 'long-sentences',
      severity: 'warning',
      message: `Average sentence is ${shape.avgSentenceWords} words. Sustained past ~30 the rhythm flattens.`,
    });
  }

  return out;
}

/**
 * Judges length against the declared form. Deliberately says "this is a scene, not a
 * chapter" rather than "make it longer": mislabeling is a different fix from underwriting,
 * and the model or the writer has to choose which one it is.
 */
export function evaluateStructure(text: string, form: ArtifactForm): StructureReport {
  // Blood first: one artifact judges every host. Null means the artifact is not loaded,
  // the text exceeds its input cap, or it abstained - then this TypeScript table answers,
  // and the parity test is what guarantees the two agree while both exist.
  const viaBlood = evaluateStructureViaBlood(text, form);
  if (viaBlood) return viaBlood;
  const profile = PROFILES[form];
  const count = words(text);
  const [bandMin, bandMax] = profile.wordBand;
  const issues: StructureIssue[] = [];
  const shape = analyzeShape(text);
  let verdict: StructureVerdict = 'pass';
  let score = 0;
  let looksLike: string | null = null;

  if (count === 0) {
    verdict = 'far-below-form';
    score = 100;
    issues.push({ code: 'empty', severity: 'error', message: `${profile.label} is empty.` });
  } else if (count < profile.wordMin) {
    // Far below the floor: this is a different unit of writing, not a short version of this one.
    verdict = 'far-below-form';
    looksLike = profile.smallerUnit;
    score = 100;
    issues.push({
      code: 'too-short',
      severity: 'error',
      message:
        `${count} words is not a ${profile.label.toLowerCase()}. That length is ` +
        `${profile.smallerUnit} - relabel it, or write to ${profile.wordMin}+ words.`,
    });
  } else if (count < bandMin) {
    verdict = 'below-form';
    score = Math.round(60 * (1 - (count - profile.wordMin) / Math.max(1, bandMin - profile.wordMin)));
    issues.push({
      code: 'too-short',
      severity: 'warning',
      message:
        `${count} words is inside the ${profile.label.toLowerCase()} range but under the ` +
        `usual ${bandMin}-${bandMax} band.`,
    });
  } else if (count > profile.wordMax) {
    verdict = 'above-form';
    score = Math.min(100, 40 + Math.round((count - profile.wordMax) / 10));
    issues.push({
      code: 'too-long',
      severity: 'error',
      message:
        `${count} words exceeds the ${profile.label.toLowerCase()} ceiling of ` +
        `${profile.wordMax}. Split the unit.`,
    });
  } else if (count > bandMax) {
    verdict = 'above-form';
    score = 20;
    issues.push({
      code: 'too-long',
      severity: 'warning',
      message: `${count} words is above the usual ${bandMin}-${bandMax} band for this form.`,
    });
  }

  // Shape observations are appended after the length verdict and never change it: they are
  // things the writer should look at, not things the gate can rule on.
  if (count > 0) issues.push(...shapeIssues(form, count, shape));

  return {
    form,
    label: profile.label,
    words: count,
    band: profile.wordBand,
    verdict,
    score,
    issues,
    looksLike,
    shape,
    source: profile.source,
  };
}

export interface StandardsReport {
  structure: StructureReport;
  /** Prose axis lives in slopGate; this module only owns form. */
  passed: boolean;
}

/** Structure alone, for callers that run the prose gate separately. */
export function runStructureGate(
  text: string,
  form: ArtifactForm,
  options: { allowBelowForm?: boolean } = {}
): StandardsReport {
  const structure = evaluateStructure(text, form);
  // Inside the band passes; merely-under-band is a warning unless the caller is strict;
  // "this is not the form at all" and "this exceeds the form" always fail.
  const strict = options.allowBelowForm === false;
  const passed =
    structure.verdict === 'pass' || (structure.verdict === 'below-form' && !strict);
  return { structure, passed };
}

// --- both axes, as one decision -------------------------------------------------------

export interface WritingStandardsOptions extends SlopGateOptions {
  /** 'unspecified' (or absent) makes the structure axis abstain rather than guess. */
  form?: string;
}

export interface WritingStandardsReport {
  /** null when no form was declared: the axis abstains, it does not pass or fail. */
  structure: StructureReport | null;
  prose: SlopGateReport;
  blocked: boolean;
  redline: string;
  metrics: Record<string, string | number | boolean>;
}

/**
 * The gate as a node sees it: prose and structure judged independently, then combined.
 *
 * They are kept separate because they fail for different reasons. Clean prose at the wrong
 * length is a structural defect (relabel or write more); clean prose at the right length
 * with crutches in it is a prose defect. Collapsing both into one score hides which one the
 * writer has to fix.
 */
export function evaluateWritingStandards(
  text: string,
  options: WritingStandardsOptions = {}
): WritingStandardsReport {
  const declared = String(options.form ?? 'unspecified').trim();
  // An unknown form (stale preset, hand-edited JSON) abstains instead of throwing: the gate
  // must not break a pipeline because a string it does not recognise arrived.
  const structure = isArtifactForm(declared) ? evaluateStructure(text, declared) : null;
  const prose = runSlopGate(text, { ...options, form: structure?.form ?? declared });
  const structureFailed =
    !!structure && (structure.verdict === 'far-below-form' || structure.verdict === 'above-form');

  const structureLines = (structure?.issues ?? []).map(
    (issue) => `[STRUCTURE: ${issue.severity.toUpperCase()}] ${issue.message}`
  );
  const redline = [
    ...structureLines,
    structureLines.length > 0 && prose.redlineInstructions
      ? '\n[PROSE]\n' + prose.redlineInstructions
      : prose.redlineInstructions,
  ]
    .filter(Boolean)
    .join('\n');

  return {
    structure,
    prose,
    blocked: !prose.passed || structureFailed,
    redline,
    metrics: {
      score: prose.score,
      threshold: prose.threshold,
      passed: prose.passed,
      violations: prose.violations.length,
      wordCount: prose.wordCount,
      form: structure?.form ?? (declared === 'unspecified' ? 'unspecified' : 'unknown-form'),
      band: structure ? structure.band.join('-') : 'n/a',
      structureVerdict: structure?.verdict ?? 'not-declared',
      structureScore: structure?.score ?? 0,
      structurePassed: !structureFailed,
      // Provenance: which implementation spoke this time.
      gate: getGateStatus().judge,
    },
  };
}
