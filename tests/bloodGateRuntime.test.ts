import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { evaluateStructureViaBlood, getGateStatus, initBloodGate } from '@/engine/bloodGate';
import { evaluateStructure, evaluateWritingStandards } from '@/engine/writingStandards';

/**
 * The runtime loader path, exercised against the SHIPPED artifact (public/gate/), not the
 * test-side hand-rolled harness in bloodGateParity.test.ts. fetch is stubbed with the files
 * on disk so this runs anywhere; in the browser the same code fetches the same bytes from
 * BASE_URL/gate/. If the artifact breaks, is mis-hashed, or the mapping drifts from the
 * TypeScript report shape, this fails while the parity suite alone stays green.
 */
const WASM = fileURLToPath(new URL('../public/gate/graphite_gate.wasm', import.meta.url));
const MANIFEST = fileURLToPath(new URL('../public/gate/graphite_gate.manifest.json', import.meta.url));

const realFetch = globalThis.fetch;
beforeAll(() => {
  globalThis.fetch = (async (input: unknown) => {
    const url = String(input);
    if (url.endsWith('gate/graphite_gate.wasm')) {
      const buf = readFileSync(WASM);
      return new Response(new Uint8Array(buf), { status: 200, headers: { 'content-type': 'application/wasm' } });
    }
    if (url.endsWith('graphite_gate.manifest.json')) {
      return new Response(readFileSync(MANIFEST, 'utf-8'), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    throw new Error(`unexpected fetch: ${url}`);
  }) as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ');

describe('Blood gate at runtime (shipped artifact through the real loader)', () => {
  it('loads, verifies the manifest digest, and reports judge=blood', async () => {
    await initBloodGate();
    const status = getGateStatus();
    expect(status.state).toBe('ready');
    expect(status.judge).toBe('blood');
    expect(status.sha256).toBe(createHash('sha256').update(readFileSync(WASM)).digest('hex'));
    expect(status.version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('the public entry point returns the artifact answer once loaded', async () => {
    await initBloodGate();
    for (const [text, form] of [
      [words(120), 'novel-chapter'],
      [words(900), 'novel-chapter'],
      [words(2000), 'essay'],
      ['one two', 'blog-post'],
    ] as [string, import('@/engine/writingStandards').ArtifactForm][]) {
      const viaBlood = evaluateStructureViaBlood(text, form);
      expect(viaBlood, `blood returned null for ${form}`).not.toBeNull();
      const seam = evaluateStructure(text, form);
      // With the artifact loaded, evaluateStructure IS the artifact (writingStandards tries
      // Blood first); agreement with the standalone call proves the seam forwards intact.
      expect(seam.verdict).toBe(viaBlood!.verdict);
      expect(seam.words).toBe(viaBlood!.words);
      expect(seam.band).toEqual(viaBlood!.band);
      expect(seam.label).toBe(viaBlood!.label);
      expect(seam.issues.map((i) => i.code)).toEqual(viaBlood!.issues.map((i) => i.code));
      expect(seam.shape.paragraphs).toBe(viaBlood!.shape.paragraphs);
      expect(seam.source).toBe(viaBlood!.source);
      // and the gate node records which judge spoke
      const ws = evaluateWritingStandards(text, { form });
      expect(ws.metrics.gate).toBe('blood');
    }
  });

  it('still blocks what the gate must block, through the artifact', async () => {
    await initBloodGate();
    const report = evaluateStructureViaBlood(words(120), 'novel-chapter');
    expect(report!.verdict).toBe('far-below-form');
    expect(report!.issues.some((i) => i.code === 'too-short' && i.severity === 'error')).toBe(true);
    // and the writer-facing message names the real unit, not just a number
    expect(report!.looksLike).toContain('scene');
  });
});
