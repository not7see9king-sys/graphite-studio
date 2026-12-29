import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  formatTinyAsrWords,
  joinTranscriptSegments,
  resamplePcmLinear,
  resolveModelForLang,
} from '@/engine/tinyAsrClient';

const PUBLIC_TINYASR_DIR = path.resolve(process.cwd(), 'public/tinyasr');

describe('TinyASR offline speech engine helpers', () => {
  it('formats word streams with join flags and paragraph newlines', () => {
    const formatted = formatTinyAsrWords([
      { text: 'The' },
      { text: 'verdict' },
      { text: ',', join: true },
      { text: 'however' },
      { text: ',', join: true },
      { text: 'stood.' },
      { text: '\n\n' },
      { text: 'Next' },
      { text: 'chapter.' },
    ]);
    expect(formatted).toBe('The verdict, however, stood.\n\nNext chapter.');
  });

  it('joins dictated segments cleanly onto existing text', () => {
    expect(joinTranscriptSegments('', 'Hello world.')).toBe('Hello world.');
    expect(joinTranscriptSegments('First sentence.', 'Second sentence.')).toBe(
      'First sentence. Second sentence.'
    );
    expect(joinTranscriptSegments('Line with space ', 'appended.')).toBe('Line with space appended.');
    expect(joinTranscriptSegments('Hello', ', world!')).toBe('Hello, world!');
  });

  it('resamples 48 kHz PCM down to 16 kHz cleanly', () => {
    const src = new Float32Array(4800);
    for (let i = 0; i < src.length; i++) {
      src[i] = Math.sin((2 * Math.PI * 440 * i) / 48000);
    }
    const out = resamplePcmLinear(src, 48000, 16000);
    expect(out.length).toBe(1600);
    expect(Math.abs(out[0])).toBeLessThan(0.01);
    const same = resamplePcmLinear(out, 16000, 16000);
    expect(same.length).toBe(1600);
  });

  it('resolves language models including English and Afrikaans', () => {
    expect(resolveModelForLang('en').file).toBe('en-ru-uk.tzf');
    expect(resolveModelForLang('af').file).toBe('nl-sv-no-da-is-af.tzf');
    expect(resolveModelForLang('es').file).toBe('en-es-it-pt.tzf');
    expect(resolveModelForLang('unknown-lang').file).toBe('en-ru-uk.tzf');
  });
});

describe('TinyASR WASM binary ABI & offline model boot', () => {
  it('instantiates public/tinyasr/tinyasr.wasm and loads local models cleanly', async () => {
    const wasmPath = path.join(PUBLIC_TINYASR_DIR, 'tinyasr.wasm');
    expect(fs.existsSync(wasmPath)).toBe(true);

    const wasmBytes = fs.readFileSync(wasmPath);
    const mod = await WebAssembly.compile(wasmBytes);
    const inst = await WebAssembly.instantiate(mod, {
      env: { now: () => performance.now() / 1000 },
    });

    const ex = inst.exports as Record<string, unknown>;
    const requiredExports = [
      'memory',
      'tinyasr_alloc',
      'tinyasr_dealloc',
      'tinyasr_load',
      'tinyasr_set_para',
      'tinyasr_clock',
      'tinyasr_session_new',
      'tinyasr_session_push',
      'tinyasr_session_finish',
      'tinyasr_session_free',
      'tinyasr_file_new',
      'tinyasr_file_push',
      'tinyasr_file_next',
      'tinyasr_file_finish',
      'tinyasr_file_free',
    ];
    for (const sym of requiredExports) {
      expect(ex[sym], `Missing WASM export ${sym}`).toBeDefined();
    }

    // If the local offline model pack is present on disk, prove a real load + file pass succeeds!
    const vadPath = path.join(PUBLIC_TINYASR_DIR, 'silero_vad.onnx.gz');
    const acPath = path.join(PUBLIC_TINYASR_DIR, 'en-ru-uk.tzf.gz');
    if (fs.existsSync(vadPath) && fs.existsSync(acPath)) {
      const memory = ex.memory as WebAssembly.Memory;
      const alloc = ex.tinyasr_alloc as (n: number) => number;
      const dealloc = ex.tinyasr_dealloc as (p: number, n: number) => void;
      const loadFn = ex.tinyasr_load as (
        aPtr: number,
        aLen: number,
        vPtr: number,
        vLen: number,
        errPtr: number,
        errLen: number
      ) => number;
      const fileNew = ex.tinyasr_file_new as (
        m: number,
        langPtr: number,
        beam: number,
        errPtr: number,
        errLen: number
      ) => number;
      const filePush = ex.tinyasr_file_push as (f: number, p: number, len: number) => void;
      const fileNext = ex.tinyasr_file_next as (f: number) => number;
      const fileFinish = ex.tinyasr_file_finish as (f: number) => void;
      const fileFree = ex.tinyasr_file_free as (f: number) => void;

      const putBytes = (buf: Uint8Array): [number, number] => {
        const ptr = alloc(buf.length);
        new Uint8Array(memory.buffer).set(buf, ptr);
        return [ptr, buf.length];
      };

      const vadBuf = zlib.gunzipSync(fs.readFileSync(vadPath));
      const acBuf = zlib.gunzipSync(fs.readFileSync(acPath));
      const [aPtr, aLen] = putBytes(acBuf);
      const [vPtr, vLen] = putBytes(vadBuf);
      const errPtr = alloc(256);
      new Uint8Array(memory.buffer)[errPtr] = 0;

      const modelHandle = loadFn(aPtr, aLen, vPtr, vLen, errPtr, 256);
      dealloc(aPtr, aLen);
      dealloc(vPtr, vLen);
      dealloc(errPtr, 256);
      expect(modelHandle).toBeGreaterThan(0);

      const [lPtr, lLen] = putBytes(new TextEncoder().encode('en\0'));
      const fErrPtr = alloc(512);
      const fileHandle = fileNew(modelHandle, lPtr, 1, fErrPtr, 512);
      dealloc(lPtr, lLen);
      dealloc(fErrPtr, 512);
      expect(fileHandle).toBeGreaterThan(0);

      // Push 0.5s of silent 16 kHz PCM and finish cleanly
      const silence = new Float32Array(8000);
      const pcmPtr = alloc(silence.byteLength);
      new Float32Array(memory.buffer, pcmPtr, silence.length).set(silence);
      filePush(fileHandle, pcmPtr, silence.length);
      dealloc(pcmPtr, silence.byteLength);
      fileFinish(fileHandle);
      while (fileNext(fileHandle)) {
        // drain
      }
      fileFree(fileHandle);
    }
  }, 30000);
});
