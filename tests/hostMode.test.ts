import { describe, expect, it } from 'vitest';
import {
  HOST_MODE_ENV,
  applyHostModeToDocument,
  parseHostMode,
  resolveHostMode,
} from '@/engine/hostMode';

/**
 * One binary, two hosts. A normal install must never boot into shell mode by accident, and
 * the OS session must be able to force it - so precedence is the thing worth testing.
 */
describe('host mode', () => {
  it('treats an absent or unknown value as desktop', () => {
    expect(parseHostMode(undefined)).toBe('desktop');
    expect(parseHostMode('')).toBe('desktop');
    expect(parseHostMode('desktop')).toBe('desktop');
    expect(parseHostMode('kioskish')).toBe('desktop');
  });

  it('accepts the shell aliases case-insensitively', () => {
    for (const value of ['shell', 'SHELL', ' Shell ', 'os', 'kiosk']) {
      expect(parseHostMode(value)).toBe('shell');
    }
  });

  it('lets the URL override the environment', () => {
    expect(resolveHostMode('?host=shell', 'desktop')).toBe('shell');
    expect(resolveHostMode('?host=desktop', 'shell')).toBe('desktop');
  });

  it('falls back to the environment when the URL says nothing', () => {
    expect(resolveHostMode('', 'shell')).toBe('shell');
    expect(resolveHostMode('?other=1', 'shell')).toBe('shell');
    expect(resolveHostMode('', undefined)).toBe('desktop');
  });

  it('survives a malformed search string', () => {
    expect(resolveHostMode('?%%%=', 'shell')).toBe('shell');
  });

  it('stamps the mode on the document root so CSS can follow it', () => {
    const root = { attributes: {} as Record<string, string>, setAttribute(k: string, v: string) { this.attributes[k] = v; } };
    applyHostModeToDocument('shell', root as unknown as Element);
    expect(root.attributes['data-host-mode']).toBe('shell');
  });

  it('exports the env name the OS session must set', () => {
    expect(HOST_MODE_ENV).toBe('GRAPHITE_HOST_MODE');
  });
});
