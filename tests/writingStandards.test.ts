import { describe, expect, it } from 'vitest';
import {
  evaluateStructure,
  getFormProfile,
  listForms,
  runStructureGate,
} from '@/engine/writingStandards';

const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(' ');

/**
 * The complaint this exists for: a model returns 120 words and calls it a chapter, and every
 * prose-only check passes because the prose is fine. Length is only a defect relative to a
 * declared form - 120 words is a broken chapter and a valid piece of flash.
 */
describe('structure standards', () => {
  it('rejects a 120-word chapter and says what it actually is', () => {
    const report = evaluateStructure(words(120), 'novel-chapter');
    expect(report.verdict).toBe('far-below-form');
    expect(report.issues[0].code).toBe('too-short');
    expect(report.issues[0].severity).toBe('error');
    expect(report.issues[0].message).toContain('not a novel chapter');
    expect(report.looksLike).toContain('scene');
    expect(report.score).toBe(100);
  });

  it('accepts the same 120 words as flash fiction', () => {
    const report = evaluateStructure(words(120), 'flash-fiction');
    expect(report.verdict).toBe('pass');
    expect(report.issues).toEqual([]);
    expect(report.score).toBe(0);
  });

  it('passes a chapter inside the band and warns under it', () => {
    expect(evaluateStructure(words(2400), 'novel-chapter').verdict).toBe('pass');
    const thin = evaluateStructure(words(900), 'novel-chapter');
    expect(thin.verdict).toBe('below-form');
    expect(thin.issues[0].severity).toBe('warning');
  });

  it('fails a chapter that has run away past the ceiling', () => {
    const report = evaluateStructure(words(9000), 'novel-chapter');
    expect(report.verdict).toBe('above-form');
    expect(report.issues[0].code).toBe('too-long');
    expect(report.issues[0].severity).toBe('error');
  });

  it('treats an empty artifact as a failure, not a pass', () => {
    const report = evaluateStructure('   ', 'essay');
    expect(report.verdict).toBe('far-below-form');
    expect(report.issues[0].code).toBe('empty');
  });

  it('keeps the SFWA boundaries on the stories axis', () => {
    expect(getFormProfile('short-story').wordMax).toBe(7500);
    expect(getFormProfile('novelette').wordBand).toEqual([7500, 17500]);
    expect(getFormProfile('novella').wordBand).toEqual([17500, 40000]);
  });

  it('every profile is coherent: min <= band <= max, and carries its source', () => {
    for (const profile of listForms()) {
      expect(profile.wordMin).toBeLessThanOrEqual(profile.wordBand[0]);
      expect(profile.wordBand[0]).toBeLessThanOrEqual(profile.wordBand[1]);
      expect(profile.wordBand[1]).toBeLessThanOrEqual(profile.wordMax);
      expect(profile.source.length).toBeGreaterThan(20);
      expect(profile.smallerUnit.length).toBeGreaterThan(5);
    }
  });

  it('runStructureGate lets a thin draft through but not a mislabeled one', () => {
    expect(runStructureGate(words(900), 'novel-chapter').passed).toBe(true);
    expect(runStructureGate(words(900), 'novel-chapter', { allowBelowForm: false }).passed).toBe(false);
    expect(runStructureGate(words(120), 'novel-chapter').passed).toBe(false);
    expect(runStructureGate(words(120), 'flash-fiction').passed).toBe(true);
  });
});
