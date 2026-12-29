import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Version single-source test. package.json is canonical; tauri.conf.json carries its
 * base version (the bundler rejects pre-release tags); Cargo.toml and releaseNotes.ts
 * carry it exactly. APP_VERSION is the one that gates user notification of updates,
 * so a silent drift there is an updater that never fires.
 *
 * `node scripts/stamp-version.mjs` applies the same rule; this test is the CI drift gate.
 */
const ROOT = path.resolve(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf-8');

describe('Version single-source', () => {
  const canonical: string = JSON.parse(read('package.json')).version;

  it('canonical version is semver', () => {
    expect(canonical).toMatch(/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/);
  });

  it('tauri.conf.json carries the base (no pre-release tag)', () => {
    const found = read('src-tauri/tauri.conf.json').match(/"version":\s*"([^"]*)"/)?.[1];
    expect(found).toBe(canonical.split('-')[0]);
  });

  it('Cargo.toml carries the canonical version', () => {
    const found = read('src-tauri/Cargo.toml').match(/^version\s*=\s*"([^"]*)"/m)?.[1];
    expect(found).toBe(canonical);
  });

  it('APP_VERSION in releaseNotes.ts carries the canonical version', () => {
    const found = read('src/engine/releaseNotes.ts').match(
      /export const APP_VERSION\s*=\s*'([^']*)'/
    )?.[1];
    expect(found).toBe(canonical);
  });
});
