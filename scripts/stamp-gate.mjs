#!/usr/bin/env node
/**
 * Stamp the Blood rules gate into the Studio.
 *
 *   node scripts/stamp-gate.mjs [path/to/graphite_gate.wasm]
 *
 * Without an argument it rebuilds from ~/projects/graphite-gate with the system `blood`
 * (`blood build --target wasm32-unknown --emit cdylib -o ...`). Either way it writes BOTH
 * copies - the canonical one the parity test reads (src/engine/wasm/) and the shipped one
 * the runtime fetches (public/gate/) - plus a manifest carrying the Blood toolchain version,
 * the rules version and the SHA-256 the runtime verifies before instantiating. tests/
 * bloodGateParity.test.ts fails if the copies ever differ, so there is no path to shipping
 * one gate while testing another.
 */
import { execSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC_COPY = path.join(ROOT, 'src/engine/wasm/graphite_gate.wasm');
const PUB_COPY = path.join(ROOT, 'public/gate/graphite_gate.wasm');
const MANIFEST = path.join(ROOT, 'public/gate/graphite_gate.manifest.json');
const GATE_PKG = process.env.GRAPHITE_GATE_DIR ?? path.join(os.homedir(), 'projects/graphite-gate');

let wasmPath = process.argv[2];
let bloodVersion = 'external artifact';
if (!wasmPath) {
  const out = path.join(os.tmpdir(), `graphite_gate_${Date.now()}.wasm`);
  execSync(`blood build --target wasm32-unknown --emit cdylib -o ${JSON.stringify(out)}`, {
    cwd: GATE_PKG,
    env: { ...process.env, PATH: `${path.join(os.homedir(), '.blood/bin')}:${process.env.PATH ?? ''}` },
    stdio: 'inherit',
  });
  wasmPath = out;
  bloodVersion = execSync('blood --version', {
    env: { ...process.env, PATH: `${path.join(os.homedir(), '.blood/bin')}:${process.env.PATH ?? ''}` },
  })
    .toString()
    .trim();
}
const bytes = fs.readFileSync(wasmPath);
if (bytes.length < 1024) throw new Error(`implausibly small wasm (${bytes.length}B) - refusing to stamp`);
const sha = crypto.createHash('sha256').update(bytes).digest('hex');

const rulesVersion =
  fs
    .readFileSync(path.join(GATE_PKG, 'package.blood'), 'utf-8')
    .match(/version:\s*"([^"]*)"/)?.[1] ?? 'unknown';

fs.mkdirSync(path.dirname(SRC_COPY), { recursive: true });
fs.mkdirSync(path.dirname(MANIFEST), { recursive: true });
fs.writeFileSync(SRC_COPY, bytes);
fs.writeFileSync(PUB_COPY, bytes);
fs.writeFileSync(
  MANIFEST,
  JSON.stringify(
    { rulesVersion, blood: bloodVersion, sha256: sha, bytes: bytes.length, stampedAt: new Date().toISOString() },
    null,
    2
  ) + '\n'
);
console.log(`stamped graphite_gate ${sha.slice(0, 16)}… rules=${rulesVersion} (${bloodVersion}) -> src/engine/wasm + public/gate`);
