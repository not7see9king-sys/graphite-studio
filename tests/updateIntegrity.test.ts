import { describe, expect, it } from 'vitest';
import { isNewerVersion, normaliseDigest, parseSha256Sums } from '@/engine/releaseNotes';

/**
 * The installer refuses to run any artifact without a published SHA-256, so digest
 * normalisation is part of the security boundary, not a formatting nicety.
 */
describe('Update integrity', () => {
  it('normalises the digest forms GitHub publishes', () => {
    const hex = 'a'.repeat(64);
    expect(normaliseDigest(`sha256:${hex}`)).toBe(hex);
    expect(normaliseDigest(`sha256=${hex}`)).toBe(hex);
    expect(normaliseDigest(hex.toUpperCase())).toBe(hex);
    expect(normaliseDigest(`  sha256:${hex}  `)).toBe(hex);
  });

  it('returns null for anything that is not a full sha256 digest', () => {
    expect(normaliseDigest(null)).toBeNull();
    expect(normaliseDigest(undefined)).toBeNull();
    expect(normaliseDigest('')).toBeNull();
    expect(normaliseDigest('deadbeef')).toBeNull();
    expect(normaliseDigest('z'.repeat(64))).toBeNull();
    expect(normaliseDigest(`${'a'.repeat(64)}extra`)).toBeNull();
  });

  it('keeps semver ordering honest for the updater', () => {
    expect(isNewerVersion('0.9.1-beta', '0.9.0-beta')).toBe(true);
    expect(isNewerVersion('0.9.0', '0.9.0-beta')).toBe(true);
    expect(isNewerVersion('1.0.0', '0.9.0-beta')).toBe(true);
    expect(isNewerVersion('0.9.0-beta', '0.9.0-beta')).toBe(false);
    expect(isNewerVersion('0.9.0-beta', '0.9.0')).toBe(false);
  });
});

describe('SHA256SUMS fallback', () => {
  const hex = 'c'.repeat(64);

  it('finds the digest for the named asset in a sha256sum manifest', () => {
    const manifest = [
      `${'a'.repeat(64)}  Graphite-Studio_0.9.0_amd64.AppImage`,
      `${hex}  Graphite-Studio_0.9.1_amd64.AppImage`,
      `${'b'.repeat(64)} *Graphite-Studio_0.9.1_x64-setup.exe`,
    ].join('\n');

    expect(parseSha256Sums(manifest, 'Graphite-Studio_0.9.1_amd64.AppImage')).toBe(hex);
    expect(parseSha256Sums(manifest, 'Graphite-Studio_0.9.1_x64-setup.exe')).toBe('b'.repeat(64));
  });

  it('returns null when the asset is absent or the manifest is malformed', () => {
    const manifest = `not-a-hash  something.AppImage\n${hex}  other.AppImage`;
    expect(parseSha256Sums(manifest, 'Graphite-Studio.AppImage')).toBeNull();
    expect(parseSha256Sums('', 'anything')).toBeNull();
    expect(parseSha256Sums(`deadbeef  target.AppImage`, 'target.AppImage')).toBeNull();
  });
});
