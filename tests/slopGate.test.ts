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

  it('scores slop DENSITY, not slop count: the same hits dilute over a long manuscript', () => {
    const filler = Array.from({ length: 1200 }, () => 'Limestone dust settled over the harbour wall.').join(' ');
    const crutch = "It wasn't just the cold—it was the weight of silence pressing in on her.";
    const short = runSlopGate(`${crutch} Mara wiped the wheel clean. ${Array.from({ length: 30 }, () => 'Salt air crossed the locks.').join(' ')}`, { threshold: 25 });
    const long = runSlopGate(`${crutch} Mara wiped the wheel clean. ${filler}`, { threshold: 25 });
    expect(long.wordCount).toBeGreaterThan(5000);
    expect(short.breakdown.structuralCrutch).toBeGreaterThan(0);
    // One crutch is one crutch; as a share of 5k+ words it is noise, in ~70 words it is the draft.
    expect(long.breakdown.structuralCrutch).toBeLessThan(short.breakdown.structuralCrutch);
  });

  it('hard-blocks a single heavy crutch even when the additive score stays under threshold', () => {
    // The antithesis crutch weighs 12; density scaling over ~9k words keeps the additive score
    // under any sane threshold - the floor must still refuse the draft.
    const filler = Array.from({ length: 1500 }, () => 'Limestone dust settled over the harbour wall.').join(' ');
    const report = runSlopGate(`Limestone dust settled over the harbour wall. It wasn't just the cold—it was the weight of silence pressing in on her. ${filler}`, {
      threshold: 25,
    });
    expect(report.score).toBeLessThanOrEqual(25);
    expect(report.blockedBy.length).toBeGreaterThan(0);
    expect(report.passed).toBe(false);
  });
});
