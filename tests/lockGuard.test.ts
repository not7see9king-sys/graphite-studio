import { describe, expect, it } from 'vitest';
import { extractHumanLocks, rehydrateHumanLocks, stripLockMarkers } from '@/engine/lockGuard';

describe('Human-Locked Sentences Guard', () => {
  it('masks [[LOCK]] spans into immutable tokens and rehydrates them untouched', () => {
    const input = 'Opening line. [[LOCK]]Rust flaked off under her palms.[[/LOCK]] Closing line.';
    const { maskedText, locks } = extractHumanLocks(input);

    expect(locks).toHaveLength(1);
    expect(maskedText).toContain('<<LOCK_0>>');
    expect(maskedText).not.toContain('Rust flaked off');

    const rewritten = 'Better opening. <<LOCK_0>> Sharper closing.';
    const res = rehydrateHumanLocks(rewritten, locks, false);
    expect(res.intact).toBe(true);
    expect(res.text).toBe('Better opening. [[LOCK]]Rust flaked off under her palms.[[/LOCK]] Sharper closing.');
    expect(stripLockMarkers(res.text)).toBe('Better opening. Rust flaked off under her palms. Sharper closing.');
  });

  it('detects when a model drops a locked token', () => {
    const { locks } = extractHumanLocks('[[LOCK]]Do not touch this line.[[/LOCK]]');
    const res = rehydrateHumanLocks('The model accidentally deleted the placeholder.', locks);
    expect(res.intact).toBe(false);
    expect(res.missingTokens).toEqual(['<<LOCK_0>>']);
  });
});
