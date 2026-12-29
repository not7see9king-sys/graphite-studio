import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { analyzeVoiceDna } from '@/engine/voiceDnaAnalyzer';

/**
 * Parity: the Blood prose-metrics wasm and the TypeScript analyzer must agree, field by
 * field. Same discipline as the structure gate: a contract test, not a smoke test. This is
 * the artifact the Colab dataset builders will shell out to; if the numbers drift between
 * notebook and product, this file fails first.
 */
const WASM = fileURLToPath(new URL('../src/engine/wasm/prose_metrics.wasm', import.meta.url));
const PAGE = 65536;

async function load() {
  const { instance } = await WebAssembly.instantiate(readFileSync(WASM), {});
  const e = instance.exports as unknown as {
    __wasm_call_ctors: () => void;
    memory: WebAssembly.Memory;
    voice_dna: (tp: number, tl: number, op: number, ol: number) => number;
    report_capacity: () => bigint;
  };
  e.__wasm_call_ctors();
  const base = Math.ceil((e.memory.buffer.byteLength / PAGE) * PAGE);
  e.memory.grow(512);
  const TEXT_AT = 24 * 1024 * 1024;
  const TEXT_CAP = 4 * 1024 * 1024;
  const OUT = 30 * 1024 * 1024;
  const CAP = Number(e.report_capacity());
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  return (text: string) => {
    const bytes = enc.encode(text);
    expect(bytes.length).toBeLessThanOrEqual(TEXT_CAP);
    new Uint8Array(e.memory.buffer, base + TEXT_AT, bytes.length).set(bytes);
    const written = e.voice_dna(base + TEXT_AT, bytes.length, base + OUT, CAP);
    if (written <= 0) throw new Error('voice_dna wrote nothing');
    return JSON.parse(dec.decode(new Uint8Array(e.memory.buffer, base + OUT, written))) as {
      words: number; sentences: number; avg_sentence_words_x10: number;
      sentence_std_dev_x10: number; short_punch_pct: number; dialogue_pct: number;
      declarative_ratio: number; rhythm_profile: string; rules_version: string;
    };
  };
}

const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ');
const DOC = readFileSync(fileURLToPath(new URL('../docs/THE_PHILOSOPHY_OF_WRITING.md', import.meta.url)), 'utf-8');

describe('Blood prose-metrics parity with the TypeScript analyzer', () => {
  it('agrees on every corpus case, field by field', async () => {
    const call = await load();
    const cases = [
      'Dusk emptied the canal bed. Mara put both hands on the lock wheel and leaned her hip into the iron. Rust flaked off under her palms. The gear did not turn.',
      'Salt. Rust. Silence. She waited. It did not move. Still nothing. Then light.',
      'She said "hold the line" and the lock groaned open. "Again," he whispered. Nothing answered.',
      '# Heading\n\n| A | B |\n| - | - |\n| 1 | 2 |\n\n> quote line\n\nReal prose measured here, at last.',
      words(400),
      '干净的文本不做英文节奏。',
      '',
      DOC,
    ];
    for (const text of cases) {
      const ts = analyzeVoiceDna(text);
      const b = call(text);
      const label = `${text.slice(0, 24)}…/${ts.wordCount}w`;
      expect([b.words, b.sentences], label).toEqual([ts.wordCount, ts.sentenceCount]);
      // TS exposes avg/std rounded to 1dp; the artifact carries x10 integers of the same round
      expect(Math.round(ts.avgSentenceLength * 10), `${label} avg`).toBeCloseTo(b.avg_sentence_words_x10, 0);
      expect(Math.round(ts.sentenceStdDev * 10), `${label} std`).toBeCloseTo(b.sentence_std_dev_x10, 0);
      expect(b.short_punch_pct, `${label} short`).toBe(ts.shortSentencePunchPct);
      expect(b.dialogue_pct, `${label} dial`).toBe(ts.dialoguePct);
      expect(b.declarative_ratio, `${label} decl`).toBe(ts.declarativeRatio);
      expect(b.rhythm_profile, `${label} profile`).toBe(ts.rhythmProfile);
      expect(b.rules_version).toMatch(/^\d+\.\d+\.\d+$/);
    }
  });
});
