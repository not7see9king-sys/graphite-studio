#!/usr/bin/env node
/**
 * Version single-source. `package.json` is canonical; every other version field is DERIVED:
 *
 *   package.json            0.9.0-beta   <- edit only this by hand
 *   src-tauri/Cargo.toml    0.9.0-beta   <- exact copy
 *   releaseNotes.ts         '0.9.0-beta' <- exact copy (this one gates user notification)
 *   tauri.conf.json         0.9.0        <- base version; the bundler rejects pre-release tags
 *
 * Run `node scripts/stamp-version.mjs` to apply, `--check` to verify without writing
 * (tests/versionSync.test.ts asserts the same relationships, so drift fails CI).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const canonical = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8')).version;
if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(canonical)) {
  console.error(`package.json version is not semver: ${canonical}`);
  process.exit(2);
}
const base = canonical.split('-')[0];

const targets = [
  {
    file: 'src-tauri/tauri.conf.json',
    want: base,
    apply: (text) => text.replace(/("version":\s*")[^"]*(")/, `$1${base}$2`),
    read: (text) => text.match(/"version":\s*"([^"]*)"/)?.[1] ?? null,
  },
  {
    file: 'src-tauri/Cargo.toml',
    want: canonical,
    apply: (text) => text.replace(/^(version\s*=\s*)"[^"]*"/m, `$1"${canonical}"`),
    read: (text) => text.match(/^version\s*=\s*"([^"]*)"/m)?.[1] ?? null,
  },
  {
    file: 'src/engine/releaseNotes.ts',
    want: canonical,
    apply: (text) =>
      text.replace(/(export const APP_VERSION\s*=\s*)'[^']*'/, `$1'${canonical}'`),
    read: (text) => text.match(/export const APP_VERSION\s*=\s*'([^']*)'/)?.[1] ?? null,
  },
];

const check = process.argv.includes('--check');
let drift = 0;
for (const t of targets) {
  const full = path.join(ROOT, t.file);
  const text = fs.readFileSync(full, 'utf-8');
  const found = t.read(text);
  if (found === t.want) continue;
  drift += 1;
  if (check) {
    console.error(`drift: ${t.file} has ${JSON.stringify(found)}, canonical says ${JSON.stringify(t.want)}`);
  } else {
    fs.writeFileSync(full, t.apply(text));
    console.log(`stamped ${t.file}: ${found} -> ${t.want}`);
  }
}
if (check && drift > 0) process.exit(1);
if (!check && drift === 0) console.log(`all version fields already agree with ${canonical}`);
