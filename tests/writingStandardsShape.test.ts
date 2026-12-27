import { describe, expect, it } from 'vitest';
import { analyzeShape, evaluateStructure, evaluateWritingStandards } from '@/engine/writingStandards';

/**
 * Shape is measured, never enforced.
 *
 * Length can block a draft because a 120-word chapter is objectively not the form. Shape
 * cannot: a chapter with no dialogue is a defensible choice, so every shape finding is a
 * warning and none of them can flip `blocked`. If these tests ever fail, the gate has started
 * overruling the writer.
 */

// 2,400-word chapter, one scene, no dialogue, one giant paragraph.
const MONOLITH = Array.from({ length: 300 }, () =>
  'The rain came down the valley and the road turned to mud under the cart.'
).join(' ');

// Same length, broken into paragraphs with a dinkus, dialogue and breathing room.
// Dialogue is measured at paragraph openings, which is how fiction marks a speaker turn.
const SHAPED = Array.from({ length: 12 }, (_, i) => {
  if (i === 6) return '\u002a \u002a \u002a';
  return i % 2 === 0
    ? `\u201cWe wait,\u201d Mara said, and counted the carts again. Nothing moved on the road. She sat down in the mud and watched the light go.`
    : `The rain kept on. Water found the low side of the road and made a channel there, and the carts leaned into it one after another until the light failed.`;
}).join('\n\n');

describe('shape analysis', () => {
  it('counts scene breaks, dialogue share and paragraph shape', () => {
    const shape = analyzeShape(SHAPED);
    expect(shape.sceneBreaks).toBe(1);
    expect(shape.paragraphs).toBe(11); // the dinkus is not a paragraph
    expect(shape.dialogueShare).toBeGreaterThan(0);
    expect(shape.longestParagraphWords).toBeLessThan(60);
  });

  it('flags a monolith: one paragraph, no break, nobody speaking', () => {
    const report = evaluateStructure(MONOLITH, 'novel-chapter');
    const codes = report.issues.map((i) => i.code);
    expect(codes).toContain('giant-paragraph');
    expect(codes).toContain('no-scene-break');
    expect(codes).toContain('no-dialogue');
    expect(report.shape.sceneBreaks).toBe(0);
    expect(report.shape.dialogueShare).toBe(0);
  });

  it('passes the same length when it is shaped', () => {
    const report = evaluateStructure(SHAPED, 'novel-chapter');
    const codes = report.issues.map((i) => i.code);
    expect(codes).not.toContain('giant-paragraph');
    expect(codes).not.toContain('no-dialogue');
    expect(report.shape.sceneBreaks).toBe(1);
  });

  it('wants subheads in a long nonfiction piece and not in a short one', () => {
    const long = evaluateStructure(MONOLITH, 'longform-article');
    expect(long.issues.map((i) => i.code)).toContain('no-subheadings');
    const short = evaluateStructure(MONOLITH.split(/\s+/).slice(0, 900).join(' '), 'longform-article');
    expect(short.issues.map((i) => i.code)).not.toContain('no-subheadings');
  });

  it('never lets a shape finding block the gate', () => {
    // In-band length, every shape sin at once, clean prose.
    const prose = MONOLITH.split(/\s+/).slice(0, 2600).join(' ');
    const report = evaluateWritingStandards(prose, { form: 'novel-chapter', threshold: 25 });
    expect(report.structure?.verdict).toBe('pass');
    expect(report.structure?.issues.length).toBeGreaterThan(0);
    expect(report.structure?.issues.every((i) => i.severity === 'warning')).toBe(true);
    expect(report.metrics.structurePassed).toBe(true);
  });

  it('falls back to abstention on a form it does not know', () => {
    const report = evaluateWritingStandards(SHAPED, { form: 'chapter-ish', threshold: 25 });
    expect(report.structure).toBeNull();
    expect(report.metrics.form).toBe('unknown-form');
    expect(report.blocked).toBe(false);
  });
});
