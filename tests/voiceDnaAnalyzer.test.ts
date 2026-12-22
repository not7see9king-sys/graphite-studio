import { describe, expect, it } from 'vitest';
import { analyzeVoiceDna } from '@/engine/voiceDnaAnalyzer';

describe('Voice DNA Rhythm Analyzer', () => {
  it('extracts accurate rhythm and short-sentence punch metrics', () => {
    const sample =
      'Dusk emptied the canal bed. Mara gripped the iron wheel. Rust flaked off under her palms. The gear held fast. Up on the arch, a boot scraped gravel.';
    const metrics = analyzeVoiceDna(sample);
    expect(metrics.sentenceCount).toBe(5);
    expect(metrics.avgSentenceLength).toBeLessThan(8);
    expect(metrics.shortSentencePunchPct).toBe(100);
    expect(metrics.declarativeRatio).toBe(100);
    expect(metrics.rhythmProfile).toBe('staccato');
    expect(metrics.promptDirective).toContain('VOICE DNA TARGETS');
  });
});
