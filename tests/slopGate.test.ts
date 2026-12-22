import { describe, expect, it } from 'vitest';
import { runSlopGate } from '@/engine/slopGate';

describe('Zero-AI Structural Slop Gate', () => {
  it('flags obvious AI slop including antithesis crutches, triplets, filter verbs, and wrap-up endings', () => {
    const slopSample = `
      The dying light of dusk cast haunting shadows across the forgotten canal lock.
      Mara felt a chill ran down her spine as she gripped the rusted iron wheel; it wasn't just the cold—it was the weight of silence pressing in on her.
      The dust, the rust, and the silence lingered like a tapestry of loss.
      She saw a lone silhouette above, a stark reminder that nothing would ever be the same.
    `;
    const report = runSlopGate(slopSample, { threshold: 25 });
    expect(report.passed).toBe(false);
    expect(report.score).toBeGreaterThan(40);
    expect(report.breakdown.structuralCrutch).toBeGreaterThan(0);
    expect(report.breakdown.cliche).toBeGreaterThan(0);
    expect(report.violations.some((v) => v.tier === 'structural-crutch')).toBe(true);
  });

  it('passes tight, concrete declarative prose with zero structural crutches', () => {
    const cleanSample = `
      Dusk emptied the canal bed. Mara put both hands on the lock wheel and leaned her hip into the iron.
      Rust flaked off under her palms. The gear did not turn.
      Up on the stone arch, a boot scraped gravel and stopped.
    `;
    const report = runSlopGate(cleanSample, { threshold: 25 });
    expect(report.passed).toBe(true);
    expect(report.score).toBeLessThanOrEqual(15);
    expect(report.violations.length).toBe(0);
  });

  it('enforces custom user blacklist terms', () => {
    const report = runSlopGate('The obsidian spire hummed above the harbor.', {
      threshold: 20,
      customBlacklist: ['obsidian', 'hummed'],
    });
    expect(report.violations.some((v) => v.rule.includes('obsidian'))).toBe(true);
    expect(report.violations.some((v) => v.rule.includes('hummed'))).toBe(true);
  });
});
