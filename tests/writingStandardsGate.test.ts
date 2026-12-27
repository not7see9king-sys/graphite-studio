import { describe, expect, it } from 'vitest';
import { evaluateWritingStandards } from '@/engine/writingStandards';

/**
 * The two axes as one decision, which is what the node actually calls.
 *
 * The tests that matter are the disagreements: clean prose that is the wrong size, and
 * well-sized prose that is full of crutches. If the gate ever collapses these into a single
 * score, the writer cannot tell which one to fix and these fail.
 */

// Deliberately clean prose: no clichés, no antithesis, no filter verbs. It should score 0 on
// the prose axis and still be blocked as a chapter. ~80 words, so a screenplay scene accepts
// it while a chapter does not - the same text judged two ways.
const CLEAN_SHORT = `
  Dusk emptied the canal bed. Mara put both hands on the lock wheel and leaned her hip into the iron.
  Rust flaked off under her palms. The gear did not turn.
  Up on the stone arch, a boot scraped gravel and stopped.
  She counted twelve seconds. The boot moved on. Water began to tick through the gate below her,
  one thread at a time, and the wheel came free with a sound like a tooth pulling loose.
  Somewhere past the third lock a dog answered the noise twice and gave up.
`.trim();

// Well-sized for a chapter, but written with every crutch the prose axis knows about.
// 70 repetitions clears the 1,500-word chapter band so the length axis has nothing to say.
const SLOPPY_LONG = Array.from({ length: 70 }, () =>
  'It wasn\u2019t just the cold; it was the weight of silence. She felt a chill run down her spine as the tapestry of dusk came alive.'
).join(' ');

describe('writing standards: two axes', () => {
  it('blocks clean prose that is not the declared form', () => {
    const report = evaluateWritingStandards(CLEAN_SHORT, { form: 'novel-chapter', threshold: 25 });
    expect(report.prose.passed).toBe(true); // prose axis is happy
    expect(report.blocked).toBe(true); // structure axis is not
    expect(report.structure?.verdict).toBe('far-below-form');
    expect(report.metrics.structureVerdict).toBe('far-below-form');
    expect(report.metrics.passed).toBe(true);
    expect(report.redline).toContain('[STRUCTURE: ERROR]');
  });

  it('lets the same prose through when the declared form fits it', () => {
    const report = evaluateWritingStandards(CLEAN_SHORT, { form: 'screenplay-scene', threshold: 25 });
    expect(report.blocked).toBe(false);
    // Inside the form's range (60-1,500) but under the usual 120-900 band: a warning, not a
    // block. Strictness is a caller decision, not a silent failure.
    expect(report.structure?.verdict).toBe('below-form');
    expect(report.structure?.issues[0].severity).toBe('warning');
  });

  it('blocks well-sized prose that is full of crutches', () => {
    const words = SLOPPY_LONG.split(/\s+/).length;
    expect(words).toBeGreaterThan(1500);
    const report = evaluateWritingStandards(SLOPPY_LONG, { form: 'novel-chapter', threshold: 25 });
    expect(report.structure?.verdict).toBe('pass'); // length is fine
    expect(report.prose.passed).toBe(false); // prose is not
    expect(report.blocked).toBe(true);
    expect(report.metrics.passed).toBe(false);
  });

  it('abstains on structure when no form is declared', () => {
    const report = evaluateWritingStandards(CLEAN_SHORT, { form: 'unspecified', threshold: 25 });
    expect(report.structure).toBeNull();
    expect(report.metrics.structureVerdict).toBe('not-declared');
    expect(report.metrics.form).toBe('unspecified');
    expect(report.blocked).toBe(false); // prose axis alone decides
  });

  it('abstains the same way when the form field is missing entirely', () => {
    const report = evaluateWritingStandards(CLEAN_SHORT, { threshold: 25 });
    expect(report.metrics.structureVerdict).toBe('not-declared');
    expect(report.blocked).toBe(false);
  });

  it('keeps both axes legible in metrics so the UI can show two scores', () => {
    const report = evaluateWritingStandards(CLEAN_SHORT, { form: 'novel-chapter', threshold: 25 });
    expect(report.metrics).toMatchObject({
      form: 'novel-chapter',
      band: '1500-5000',
      structurePassed: false,
      passed: true,
    });
    expect(typeof report.metrics.score).toBe('number');
    expect(typeof report.metrics.structureScore).toBe('number');
  });
});
