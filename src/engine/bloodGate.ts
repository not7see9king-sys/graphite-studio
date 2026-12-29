/**
 * Blood rules gate, live in the runtime.
 *
 * The structure verdict - what a piece of writing IS, judged against its declared form - is
 * owned by a Blood package (`~/projects/graphite-gate`, compiled to graphite_gate.wasm) so
 * every host (this app, the CLI, batch jobs, the marketplace packs, the GRPO reward) reads
 * one binary instead of re-implementing bands and thresholds and drifting. This module loads
 * that artifact once and answers the same questions `writingStandards.evaluateStructure` does.
 *
 * The TypeScript implementation stays as the fallback: the gate is fetched lazily, a failed
 * load must never take the studio's judgement with it, and `tests/bloodGateParity.test.ts`
 * is the contract that keeps the two honest. A report judged by Blood says so - `judge`
 * on the gate status is provenance, not decoration.
 *
 * Buffer discipline (learned the hard way - see blood skill wasm-exports): the module heap
 * grows upward from wherever its memory started, so caller buffers placed at LOW addresses get
 * overwritten mid-call and a 9,000-word sample arrives as 8,995. Every buffer sits at the far
 * end of a grown gap, and the input cap is checked, never trusted.
 */
import type { ArtifactForm, StructureReport } from './writingStandards';

const PAGE = 65536;
const GROW_PAGES = 512; // 32 MB of headroom
const TEXT_AT = 24 * 1024 * 1024;
const TEXT_CAP = 4 * 1024 * 1024;
const FORM_AT = 29 * 1024 * 1024;
const OUT = 30 * 1024 * 1024;

interface GateExports {
  __wasm_call_ctors: () => void;
  memory: WebAssembly.Memory;
  structure: (tp: number, tl: number, fp: number, fl: number, op: number, ol: number) => number;
  report_capacity: () => bigint;
}

type BloodJson = {
  form?: string;
  label?: string;
  words?: number;
  band_min?: number;
  band_max?: number;
  verdict?: string;
  score?: number;
  looks_like?: string | null;
  source?: string;
  shape?: {
    paragraphs?: number;
    avg_paragraph_words?: number;
    longest_paragraph_words?: number;
    scene_breaks?: number;
    dialogue_pct?: number;
    headings?: number;
    sentences?: number;
    avg_sentence_words?: number;
  };
  issues?: { code: string; severity: string; message?: string }[];
};

export type GateLoadState = 'idle' | 'loading' | 'ready' | 'failed';

let state: GateLoadState = 'idle';
let failReason: string | null = null;
let instance: { e: GateExports; base: number; outCap: number } | null = null;
let artifactSha: string | null = null;
let artifactVersion: string | null = null;
let startPromise: Promise<void> | null = null;

const enc = new TextEncoder();
const dec = new TextDecoder();

export interface GateStatus {
  state: GateLoadState;
  judge: 'blood' | 'typescript';
  sha256: string | null;
  version: string | null;
  reason: string | null;
}

export function getGateStatus(): GateStatus {
  return {
    state,
    judge: state === 'ready' ? 'blood' : 'typescript',
    sha256: artifactSha,
    version: artifactVersion,
    reason: failReason,
  };
}

/** Kick the load once, from app boot. Safe to call repeatedly; a failure stays a fallback. */
export function initBloodGate(): Promise<void> {
  if (!startPromise) startPromise = load().then(() => undefined, () => undefined);
  return startPromise;
}

async function sha256Hex(bytes: Uint8Array): Promise<string | null> {
  try {
    const digest = await crypto.subtle.digest('SHA-256', bytes as unknown as ArrayBuffer);
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return null; // no SubtleCrypto (non-secure context): ship-check unavailable, not a veto
  }
}

async function load(): Promise<void> {
  state = 'loading';
  const base = (import.meta.env.BASE_URL as string | undefined) ?? '/';
  try {
    const [manifestRes, wasmRes] = await Promise.all([
      fetch(`${base}gate/graphite_gate.manifest.json`),
      fetch(`${base}gate/graphite_gate.wasm`),
    ]);
    if (!manifestRes.ok || !wasmRes.ok) throw new Error('gate assets not served');
    const manifest = (await manifestRes.json()) as { sha256?: string; rulesVersion?: string };
    const bytes = new Uint8Array(await wasmRes.arrayBuffer());
    const hex = await sha256Hex(bytes);
    if (hex && manifest.sha256 && hex !== manifest.sha256) {
      throw new Error(`gate artifact digest mismatch (${hex.slice(0, 12)}…)`);
    }
    const { instance: inst } = (await WebAssembly.instantiate(
      bytes as unknown as ArrayBuffer,
      {}
    )) as { instance: WebAssembly.Instance };
    const e = inst.exports as unknown as GateExports;
    e.__wasm_call_ctors();
    const byteLength = e.memory.buffer.byteLength as number;
    const aligned = Math.ceil(byteLength / PAGE) * PAGE;
    e.memory.grow(GROW_PAGES);
    instance = { e, base: aligned, outCap: Number(e.report_capacity()) };
    artifactSha = hex;
    artifactVersion = manifest.rulesVersion ?? null;
    state = 'ready';
    failReason = null;
  } catch (err) {
    state = 'failed';
    instance = null;
    failReason = err instanceof Error ? err.message : String(err);
  }
}

/**
 * Judge with Blood. Returns null when the artifact is not ready, when the text exceeds the
 * input cap, or when the report is not a full verdict (unknown-form abstention) - the caller
 * then falls through to the TypeScript implementation. Both are the same rules; parity is
 * tested, and `judge` records which one spoke.
 */
export function evaluateStructureViaBlood(
  text: string,
  form: ArtifactForm
): StructureReport | null {
  if (!instance || state !== 'ready') return null;
  try {
    const { e, base, outCap } = instance;
    const textBytes = enc.encode(text);
    const formBytes = enc.encode(form);
    if (textBytes.length > TEXT_CAP || formBytes.length > OUT - FORM_AT) return null;
    new Uint8Array(e.memory.buffer, base + TEXT_AT, textBytes.length).set(textBytes);
    new Uint8Array(e.memory.buffer, base + FORM_AT, formBytes.length).set(formBytes);
    const written = e.structure(
      base + TEXT_AT,
      textBytes.length,
      base + FORM_AT,
      formBytes.length,
      base + OUT,
      outCap
    );
    if (written <= 0) return null;
    const json = JSON.parse(dec.decode(new Uint8Array(e.memory.buffer, base + OUT, written))) as BloodJson;
    if (typeof json.words !== 'number' || typeof json.verdict !== 'string' || typeof json.score !== 'number') {
      return null; // abstention or partial report: let the TS side answer
    }
    const s = json.shape;
    return {
      form,
      label: json.label ?? form,
      words: json.words,
      band: [json.band_min ?? 0, json.band_max ?? 0],
      verdict: json.verdict as StructureReport['verdict'],
      score: json.score,
      // The artifact carries writer-facing messages already; a code without one gets the code.
      issues: (json.issues ?? []).map((i) => ({
        code: i.code as StructureReport['issues'][number]['code'],
        severity: i.severity as 'warning' | 'error',
        message: i.message ?? i.code,
      })),
      looksLike: json.looks_like ?? null,
      shape: s
        ? {
            paragraphs: s.paragraphs ?? 0,
            avgParagraphWords: s.avg_paragraph_words ?? 0,
            longestParagraphWords: s.longest_paragraph_words ?? 0,
            sceneBreaks: s.scene_breaks ?? 0,
            dialogueShare: s.dialogue_pct ?? 0,
            headings: s.headings ?? 0,
            sentences: s.sentences ?? 0,
            avgSentenceWords: s.avg_sentence_words ?? 0,
          }
        : {
            paragraphs: 0, avgParagraphWords: 0, longestParagraphWords: 0, sceneBreaks: 0,
            dialogueShare: 0, headings: 0, sentences: 0, avgSentenceWords: 0,
          },
      source: json.source ?? 'blood gate',
    };
  } catch (err) {
    // A throwing artifact must not take the gate with it; mark failed and fall back.
    state = 'failed';
    failReason = err instanceof Error ? err.message : String(err);
    instance = null;
    return null;
  }
}
