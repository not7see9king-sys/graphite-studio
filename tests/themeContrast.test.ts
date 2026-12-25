import { describe, expect, it } from 'vitest';
import { BETA_VAULT_THEMES, EXTENDED_PREMIUM_THEMES } from '@/theme/premiumVault';
import { BUILT_IN_THEMES, type ThemePreset } from '@/theme/themeEngine';

/**
 * Legibility audit across every shipped theme.
 *
 * Themes are the one part of the product a user cannot fix themselves: a palette that
 * renders muted text at 3:1 is unreadable and there is no setting that rescues it.
 * These floors are WCAG-based (AA body 4.5:1, AAA body 7:1 for the primary text) and
 * are enforced over the whole catalogue, not just the newest suite.
 */

const ALL_THEMES: ThemePreset[] = [...BUILT_IN_THEMES, ...BETA_VAULT_THEMES, ...EXTENDED_PREMIUM_THEMES];

function luminance(hex: string): number {
  const value = hex.replace('#', '');
  const channels = [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16) / 255);
  const linear = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

describe('Theme legibility audit', () => {
  it('covers every shipped theme', () => {
    expect(ALL_THEMES.length).toBeGreaterThanOrEqual(51);
  });

  it('uses valid 6-digit hex tokens and unique ids/names', () => {
    const ids = new Set<string>();
    const names = new Set<string>();
    for (const theme of ALL_THEMES) {
      for (const [key, value] of Object.entries(theme.tokens)) {
        expect(value, `${theme.id}.${key}`).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
      expect(ids.has(theme.id), `duplicate theme id ${theme.id}`).toBe(false);
      expect(names.has(theme.name), `duplicate theme name ${theme.name}`).toBe(false);
      ids.add(theme.id);
      names.add(theme.name);
    }
  });

  it('keeps primary text at AAA and secondary text at AA on every theme', () => {
    const textOffenders: string[] = [];
    const mutedOffenders: string[] = [];
    const accentOffenders: string[] = [];

    for (const theme of ALL_THEMES) {
      const { text, muted, accent, surface } = theme.tokens;
      if (contrastRatio(text, surface) < 7) {
        textOffenders.push(`${theme.id} text ${contrastRatio(text, surface).toFixed(2)}`);
      }
      if (contrastRatio(muted, surface) < 4.5) {
        mutedOffenders.push(`${theme.id} muted ${contrastRatio(muted, surface).toFixed(2)}`);
      }
      if (contrastRatio(accent, surface) < 3) {
        accentOffenders.push(`${theme.id} accent ${contrastRatio(accent, surface).toFixed(2)}`);
      }
    }

    expect(textOffenders, 'text/surface below 7:1').toEqual([]);
    expect(mutedOffenders, 'muted/surface below 4.5:1').toEqual([]);
    expect(accentOffenders, 'accent/surface below 3:1').toEqual([]);
  });

  it('keeps the canvas dot visible but subordinate', () => {
    for (const theme of ALL_THEMES) {
      const ratio = contrastRatio(theme.tokens.canvasDot, theme.tokens.canvasBg);
      expect(ratio, `${theme.id} dot/canvas ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(1.05);
      expect(ratio, `${theme.id} dot/canvas ${ratio.toFixed(2)}`).toBeLessThanOrEqual(4.5);
    }
  });

  it('ships the Serpent Court signature suite with a distinctive palette', () => {
    const court = ALL_THEMES.find((t) => t.id === 'vault-theme-serpent-court');
    expect(court).toBeDefined();
    expect(court?.name).toBe('Serpent Court');
    expect(court?.mode).toBe('dark');
    // Old gold accent over a cold serpent-scale surface: not a duplicate of any existing hue.
    expect(court?.tokens.accent).toBe('#c9a227');
    const goldSharesHue = ALL_THEMES.filter(
      (t) => t.id !== court!.id && t.tokens.accent.toLowerCase() === court!.tokens.accent.toLowerCase()
    );
    expect(goldSharesHue).toEqual([]);
  });
});
