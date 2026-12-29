/**
 * Parity: the Blood gate and the TypeScript gate must reach the same verdict.
 *
 * The point of porting the structure rules to Blood was one implementation, not two. Until this
 * test existed, "the wasm version works" meant only that it ran - not that it agreed. Every case
 * here is checked on the three things a caller acts on: word count, verdict, and score, plus the
 * issue codes in order.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { evaluateStructure, type ArtifactForm } from '@/engine/writingStandards';

const WASM_PATH = fileURLToPath(new URL('../src/engine/wasm/graphite_gate.wasm', import.meta.url));

const PAGE = 65536;

async function loadBloodGate() {
  const { instance } = await WebAssembly.instantiate(readFileSync(WASM_PATH), {});
  const e = instance.exports as unknown as {
    __wasm_call_ctors: () => void;
    memory: WebAssembly.Memory;
    structure: (tp: number, tl: number, fp: number, fl: number, op: number, ol: number) => number;
    report_capacity: () => bigint;
  };
  e.__wasm_call_ctors();

  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const base = (e.memory.buffer.byteLength / PAGE) * PAGE;
  // 32 MB of headroom, and the buffers sit at the FAR end of it. The module's heap grows upward
  // from where its memory started, so a low buffer address gets overwritten mid-call - that is
  // how a 9,000-word sample arrived as 8,995 words.
  e.memory.grow(512);
  const TEXT_AT = 24 * 1024 * 1024;
  const TEXT_CAP = 4 * 1024 * 1024;
  const FORM_AT = 29 * 1024 * 1024;
  const OUT = 30 * 1024 * 1024;
  const OUT_CAP = Number(e.report_capacity());

  const put = (s: string, offset: number, cap: number) => {
    const bytes = enc.encode(s);
    if (bytes.length > cap) throw new Error(`input ${bytes.length}B exceeds ${cap}B`);
    new Uint8Array(e.memory.buffer, base + offset, bytes.length).set(bytes);
    return [base + offset, bytes.length] as const;
  };

  return (text: string, form: string) => {
    const [tp, tl] = put(text, TEXT_AT, TEXT_CAP);
    const [fp, fl] = put(form, FORM_AT, OUT - FORM_AT);
    const written = e.structure(tp, tl, fp, fl, base + OUT, OUT_CAP);
    if (written <= 0) throw new Error(`structure returned ${written}`);
    return JSON.parse(dec.decode(new Uint8Array(e.memory.buffer, base + OUT, written))) as {
      form?: string;
      words?: number;
      verdict?: string;
      score?: number;
      issues?: { code: string; severity: string }[];
      looks_like?: string | null;
    };
  };
}

const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ');

const SAMPLE_MARKDOWN = [
  '# Heading',
  '',
  '| Col A | Col B |',
  '| --- | --- |',
  '| one | two |',
  '',
  '> A quoted line.',
  '',
  'The only prose paragraph here.',
].join('\n');

const CASES: { text: string; form: ArtifactForm }[] = [
  { text: words(120), form: 'novel-chapter' },
  { text: words(120), form: 'flash-fiction' },
  { text: words(100), form: 'flash-fiction' },
  { text: words(900), form: 'novel-chapter' },
  { text: words(1500), form: 'novel-chapter' },
  { text: words(9000), form: 'novel-chapter' },
  { text: words(2000), form: 'essay' },
  { text: words(700), form: 'op-ed' },
  { text: words(400), form: 'screenplay-scene' },
  { text: words(800), form: 'blog-post' },
  { text: words(120), form: 'novella' },
  { text: '', form: 'essay' },
  { text: SAMPLE_MARKDOWN, form: 'longform-article' },
];

describe('Blood gate parity with the TypeScript gate', () => {
  it('agrees on every verdict, score, word count and issue code', async () => {
    const blood = await loadBloodGate();
    const mismatches: string[] = [];

    for (const { text, form } of CASES) {
      const ts = evaluateStructure(text, form);
      const b = blood(text, form);
      const tsIssues = ts.issues.map((i) => i.code).join(',');
      const bIssues = (b.issues ?? []).map((i) => i.code).join(',');
      if (b.words !== ts.words) mismatches.push(`${form}/${ts.words}w: words ${b.words} vs ${ts.words}`);
      if (b.verdict !== ts.verdict) mismatches.push(`${form}/${ts.words}w: verdict ${b.verdict} vs ${ts.verdict}`);
      if (b.score !== ts.score) mismatches.push(`${form}/${ts.words}w: score ${b.score} vs ${ts.score}`);
      if (bIssues !== tsIssues) mismatches.push(`${form}/${ts.words}w: issues [${bIssues}] vs [${tsIssues}]`);
    }

    expect(mismatches).toEqual([]);
  });

  it('carries the writer-facing message across the boundary', async () => {
    const blood = await loadBloodGate();
    const ts = evaluateStructure(words(120), 'novel-chapter');
    const b = blood(words(120), 'novel-chapter');
    expect(b.looks_like).toBe(ts.looksLike);
    // same rule, and the message still names what the fragment actually is
    expect(b.verdict).toBe('far-below-form');
    expect(ts.looksLike).toContain('scene');
  });

  it('abstains on an unknown form instead of inventing a verdict', async () => {
    const blood = await loadBloodGate();
    const b = blood(words(500), 'unspecified');
    expect(b.verdict).toBe('not-declared');
    expect(b.words).toBeUndefined();
  });
});
