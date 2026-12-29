// Graphite Studio - Offline TinyASR (dkaraush/tinyasr / TelegramMessenger/TinyASR) Client
// Runs 100% locally inside a dedicated WebAssembly worker with local-first assets + CacheStorage fallback.

export interface TinyAsrWord {
  text: string;
  join?: boolean;
  start?: number;
  end?: number;
}

export interface TinyAsrEvent {
  type: 'commit' | 'replace' | 'partial';
  words?: TinyAsrWord[];
  open?: TinyAsrWord[];
  tail?: TinyAsrWord[];
}

export interface TinyAsrModelSpec {
  file: string;
  label: string;
  langs: string[];
  approxMb: number;
}

export const TINYASR_MODELS: TinyAsrModelSpec[] = [
  { file: 'en-ru-uk.tzf', label: 'English (+ RU/UK)', langs: ['en', 'ru', 'uk'], approxMb: 33.4 },
  { file: 'en-es-it-pt.tzf', label: 'Spanish / Italian / Portuguese', langs: ['es', 'it', 'pt'], approxMb: 32.2 },
  { file: 'fr-de.tzf', label: 'French / German', langs: ['fr', 'de'], approxMb: 32.3 },
  { file: 'nl-sv-no-da-is-af.tzf', label: 'Dutch / Afrikaans / Nordic', langs: ['nl', 'af', 'sv', 'no-Bokmål', 'da', 'is'], approxMb: 36.5 },
];

const LOCAL_ASSET_BASE = '/tinyasr/';
const HF_MODEL_BASE = 'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/';
const CACHE_NAME = 'graphite-tinyasr-v1';

export function resolveModelForLang(lang = 'en'): TinyAsrModelSpec {
  const norm = lang.trim().toLowerCase();
  const exact = TINYASR_MODELS.find((m) => m.langs.some((l) => l.toLowerCase() === norm));
  return exact ?? TINYASR_MODELS[0];
}

/**
 * Pure word-stream formatter matching dkaraush/tinyasr's punctuation/join rules.
 */
export function formatTinyAsrWords(words: TinyAsrWord[]): string {
  if (!words || words.length === 0) return '';
  let out = '';
  let prevWasNewline = true;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!w || !w.text) continue;
    if (w.text === '\n' || w.text === '\n\n') {
      out += w.text;
      prevWasNewline = true;
      continue;
    }
    const needsSpace = out.length > 0 && !prevWasNewline && !w.join;
    out += (needsSpace ? ' ' : '') + w.text;
    prevWasNewline = false;
  }
  return out;
}

/**
 * Cleanly appends dictated speech to existing text with natural spacing.
 */
export function joinTranscriptSegments(existing: string, addition: string): string {
  const add = addition.trim();
  if (!add) return existing;
  if (!existing) return add;
  if (/\s$/.test(existing)) return existing + add;
  if (/^[,.;:!?)]/.test(add)) return existing + add;
  return `${existing} ${add}`;
}

/**
 * Deterministic linear resampler (used as fallback when AudioWorklet/OfflineAudioContext is unavailable
 * and covered directly by unit tests).
 */
export function resamplePcmLinear(
  input: Float32Array,
  fromRate: number,
  toRate = 16000
): Float32Array {
  if (input.length === 0 || fromRate <= 0 || toRate <= 0) return new Float32Array(0);
  if (fromRate === toRate) return input.slice();
  const ratio = fromRate / toRate;
  const outLen = Math.max(1, Math.floor(input.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = input[Math.min(idx, input.length - 1)];
    const b = input[Math.min(idx + 1, input.length - 1)];
    out[i] = a + (b - a) * frac;
  }
  return out;
}

async function gunzipBuffer(buf: ArrayBuffer): Promise<ArrayBuffer> {
  const header = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
  if (header.length < 2 || header[0] !== 0x1f || header[1] !== 0x8b) {
    return buf;
  }
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This WebView does not support DecompressionStream("gzip") for TinyASR models.');
  }
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

async function fetchBinaryWithProgress(
  url: string,
  onProgress?: (loadedBytes: number, totalBytes: number) => void
): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  const total = Number(res.headers.get('content-length') || 0);
  if (!res.body || !onProgress) {
    return res.arrayBuffer();
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.length;
      onProgress(loaded, total);
    }
  }
  const merged = new Uint8Array(loaded);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }
  return merged.buffer;
}

async function fetchAssetLocalFirst(
  filename: string,
  allowHfFallback: boolean,
  onProgress?: (loadedBytes: number, totalBytes: number) => void
): Promise<ArrayBuffer> {
  const localUrl = LOCAL_ASSET_BASE + filename;
  try {
    return await fetchBinaryWithProgress(localUrl, onProgress);
  } catch {
    // Local file absent (e.g. fresh git clone before models downloaded); check CacheStorage then HF.
  }

  if (!allowHfFallback) {
    throw new Error(`Missing local TinyASR asset: ${localUrl}`);
  }

  const hfUrl = HF_MODEL_BASE + filename;
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(hfUrl);
      if (cached && cached.ok) {
        return await cached.arrayBuffer();
      }
      const buf = await fetchBinaryWithProgress(hfUrl, onProgress);
      try {
        await cache.put(hfUrl, new Response(buf.slice(0)));
      } catch {
        // Ignore quota errors in restricted WebViews
      }
      return buf;
    } catch {
      // Fall through to direct fetch
    }
  }

  return fetchBinaryWithProgress(hfUrl, onProgress);
}

// ---------- Singleton Worker Manager ----------

interface PendingFileJob {
  resolve: (res: TinyAsrFileResult) => void;
  reject: (err: Error) => void;
  onProgress?: (pct: number) => void;
}

export interface TinyAsrFileResult {
  text: string;
  durationSec: number;
  rtf: number;
  lang: string;
}

export interface LiveDictationCallbacks {
  lang?: string;
  onPartial?: (partialText: string) => void;
  onCommit?: (committedText: string) => void;
  onStatus?: (message: string) => void;
  onError?: (message: string) => void;
}

export interface TinyAsrLiveSession {
  stop: () => Promise<void>;
  isActive: () => boolean;
}

class TinyAsrEngine {
  private worker: Worker | null = null;
  private bootPromise: Promise<void> | null = null;
  private loadedModels = new Set<string>();
  private loadingModels = new Map<string, Promise<void>>();
  private pendingFiles = new Map<string, PendingFileJob>();
  private activeLiveHandler: ((ev: TinyAsrEvent[]) => void) | null = null;
  private activeStopResolve: (() => void) | null = null;
  private activeErrorHandler: ((msg: string) => void) | null = null;
  private activeMicTeardown: (() => void) | null = null;

  private ensureWorker(onStatus?: (msg: string) => void): Promise<void> {
    if (this.bootPromise) return this.bootPromise;

    this.bootPromise = (async () => {
      if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') {
        throw new Error('Offline dictation requires WebAssembly and Web Workers.');
      }
      onStatus?.('Loading offline TinyASR WASM engine...');

      const [wasmBuf, vadGz, paraGz] = await Promise.all([
        fetchAssetLocalFirst('tinyasr.wasm', false),
        fetchAssetLocalFirst('silero_vad.onnx.gz', true),
        fetchAssetLocalFirst('tinypar.tpar.gz', true).catch(() => null),
      ]);

      const [vadBuf, paraBuf] = await Promise.all([
        gunzipBuffer(vadGz),
        paraGz ? gunzipBuffer(paraGz).catch(() => null) : Promise.resolve(null),
      ]);

      const worker = new Worker('/tinyasr/tinyasr-worker.js');
      this.worker = worker;

      await new Promise<void>((resolve, reject) => {
        const onInitMsg = (ev: MessageEvent) => {
          const m = ev.data;
          if (m?.type === 'ready') {
            worker.removeEventListener('message', onInitMsg);
            resolve();
          } else if (m?.type === 'error') {
            worker.removeEventListener('message', onInitMsg);
            reject(new Error(m.text || 'TinyASR worker failed to initialise.'));
          }
        };
        worker.addEventListener('message', onInitMsg);
        worker.addEventListener('error', (err) => {
          reject(new Error(err.message || 'TinyASR worker script error.'));
        }, { once: true });

        const transfers: Transferable[] = [wasmBuf, vadBuf];
        if (paraBuf) transfers.push(paraBuf);
        worker.postMessage(
          { type: 'init', wasm: wasmBuf, vad: vadBuf, para: paraBuf },
          transfers
        );
      });

      worker.onmessage = (ev: MessageEvent) => this.handleWorkerMessage(ev.data);
      worker.onerror = (err) => {
        const msg = err.message || 'TinyASR worker crashed.';
        this.activeErrorHandler?.(msg);
      };
    })().catch((err) => {
      this.bootPromise = null;
      if (this.worker) {
        this.worker.terminate();
        this.worker = null;
      }
      throw err;
    });

    return this.bootPromise;
  }

  private handleWorkerMessage(m: Record<string, unknown>) {
    if (!m || typeof m !== 'object') return;
    const type = String(m.type || '');
    if (type === 'events') {
      const evs = Array.isArray(m.ev) ? (m.ev as TinyAsrEvent[]) : [];
      if (evs.length > 0 && this.activeLiveHandler) {
        this.activeLiveHandler(evs);
      }
    } else if (type === 'stopped') {
      this.activeStopResolve?.();
      this.activeStopResolve = null;
    } else if (type === 'fileprogress') {
      const reqId = String(m.requestId || '');
      const job = this.pendingFiles.get(reqId);
      if (job?.onProgress) {
        job.onProgress(Math.round(Number(m.done || 0) * 100));
      }
    } else if (type === 'filedone') {
      const reqId = String(m.requestId || '');
      const job = this.pendingFiles.get(reqId);
      if (job) {
        this.pendingFiles.delete(reqId);
        const chunks = Array.isArray(m.chunks) ? (m.chunks as TinyAsrWord[][]) : [];
        const allWords = chunks.flat();
        job.resolve({
          text: formatTinyAsrWords(allWords).trim(),
          durationSec: Number(m.durationSec || 0),
          rtf: Number(m.rtf || 0),
          lang: String(m.lang || 'en'),
        });
      }
    } else if (type === 'error') {
      const text = String(m.text || 'TinyASR error');
      const reqId = m.requestId ? String(m.requestId) : '';
      if (reqId && this.pendingFiles.has(reqId)) {
        const job = this.pendingFiles.get(reqId)!;
        this.pendingFiles.delete(reqId);
        job.reject(new Error(text));
      } else {
        this.activeErrorHandler?.(text);
      }
    }
  }

  async ensureModel(lang = 'en', onStatus?: (msg: string) => void): Promise<TinyAsrModelSpec> {
    await this.ensureWorker(onStatus);
    const spec = resolveModelForLang(lang);
    if (this.loadedModels.has(spec.file)) return spec;

    const existing = this.loadingModels.get(spec.file);
    if (existing) {
      await existing;
      return spec;
    }

    const loadTask = (async () => {
      onStatus?.(`Loading offline speech model (${spec.label}, ~${spec.approxMb} MB)...`);
      const gzBuf = await fetchAssetLocalFirst(`${spec.file}.gz`, true, (loaded, total) => {
        if (total > 0) {
          const pct = Math.min(100, Math.round((loaded / total) * 100));
          onStatus?.(`Caching TinyASR ${spec.label} (${pct}%)...`);
        }
      });
      onStatus?.(`Unpacking TinyASR ${spec.label} into WASM memory...`);
      const rawBuf = await gunzipBuffer(gzBuf);
      const worker = this.worker!;
      await new Promise<void>((resolve, reject) => {
        const onLoaded = (ev: MessageEvent) => {
          const m = ev.data;
          if (m?.type === 'loaded' && m.file === spec.file) {
            worker.removeEventListener('message', onLoaded);
            resolve();
          } else if (m?.type === 'error') {
            worker.removeEventListener('message', onLoaded);
            reject(new Error(m.text || `Failed to load ${spec.file}`));
          }
        };
        worker.addEventListener('message', onLoaded);
        worker.postMessage({ type: 'model', file: spec.file, buf: rawBuf }, [rawBuf]);
      });
      this.loadedModels.add(spec.file);
    })().finally(() => {
      this.loadingModels.delete(spec.file);
    });

    this.loadingModels.set(spec.file, loadTask);
    await loadTask;
    return spec;
  }

  async startLive(callbacks: LiveDictationCallbacks): Promise<TinyAsrLiveSession> {
    // Stop any previous active mic cleanly
    if (this.activeMicTeardown) {
      this.activeMicTeardown();
      this.activeMicTeardown = null;
    }

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      throw new Error('Microphone capture is unavailable in this browser/WebView environment.');
    }

    const lang = callbacks.lang || 'en';
    const spec = await this.ensureModel(lang, callbacks.onStatus);

    let active = true;
    const worker = this.worker!;

    this.activeErrorHandler = (msg) => {
      callbacks.onError?.(msg);
    };

    this.activeLiveHandler = (events) => {
      for (const e of events) {
        if (e.type === 'commit' && e.words && e.words.length > 0) {
          const committed = formatTinyAsrWords(e.words).trim();
          if (committed) callbacks.onCommit?.(committed);
          callbacks.onPartial?.('');
        } else if (e.type === 'replace' && e.words && e.words.length > 0) {
          const committed = formatTinyAsrWords(e.words).trim();
          if (committed) callbacks.onCommit?.(committed);
          callbacks.onPartial?.('');
        } else if (e.type === 'partial') {
          const combined = [...(e.open ?? []), ...(e.tail ?? [])];
          callbacks.onPartial?.(formatTinyAsrWords(combined).trim());
        }
      }
    };

    const sendChunk = (chunk: Float32Array) => {
      if (!active || !this.worker) return;
      this.worker.postMessage({ type: 'audio', x: chunk }, [chunk.buffer]);
    };

    // Open microphone (prefer raw audio per TinyASR training; fall back to browser defaults if unavailable)
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } catch {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    }

    const audioCtx = new AudioContext();
    let teardownNode: (() => void) | null = null;

    try {
      if (audioCtx.audioWorklet) {
        await audioCtx.audioWorklet.addModule('/tinyasr/tinyasr-pcm-worklet.js');
        const src = audioCtx.createMediaStreamSource(stream);
        const workletNode = new AudioWorkletNode(audioCtx, 'tinyasr-pcm-processor');
        workletNode.port.onmessage = (ev) => {
          if (ev.data instanceof Float32Array) sendChunk(ev.data);
        };
        src.connect(workletNode);
        teardownNode = () => {
          try {
            workletNode.port.onmessage = null;
            src.disconnect();
            workletNode.disconnect();
          } catch {
            // ignore
          }
        };
      } else {
        throw new Error('AudioWorklet unavailable');
      }
    } catch {
      // Fallback for WebViews without AudioWorklet
      const src = audioCtx.createMediaStreamSource(stream);
      const proc = audioCtx.createScriptProcessor(2048, 1, 1);
      proc.onaudioprocess = (ev) => {
        const raw = ev.inputBuffer.getChannelData(0);
        const resampled = resamplePcmLinear(raw, audioCtx.sampleRate, 16000);
        if (resampled.length > 0) sendChunk(resampled);
      };
      src.connect(proc);
      proc.connect(audioCtx.destination);
      teardownNode = () => {
        try {
          proc.onaudioprocess = null;
          src.disconnect();
          proc.disconnect();
        } catch {
          // ignore
        }
      };
    }

    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }

    worker.postMessage({ type: 'start', file: spec.file, lang });
    callbacks.onStatus?.('Listening offline via TinyASR (click Mic again to stop)...');

    const closeMic = () => {
      teardownNode?.();
      teardownNode = null;
      stream.getTracks().forEach((t) => t.stop());
      void audioCtx.close().catch(() => {});
    };
    this.activeMicTeardown = closeMic;

    return {
      isActive: () => active,
      stop: async () => {
        if (!active) return;
        active = false;
        closeMic();
        this.activeMicTeardown = null;
        await new Promise<void>((resolve) => {
          const timer = window.setTimeout(resolve, 1500);
          this.activeStopResolve = () => {
            window.clearTimeout(timer);
            resolve();
          };
          worker.postMessage({ type: 'stop' });
        });
        this.activeLiveHandler = null;
        this.activeErrorHandler = null;
        callbacks.onPartial?.('');
        callbacks.onStatus?.('Dictation stopped.');
      },
    };
  }

  async transcribeFile(
    file: File,
    opts?: { lang?: string; onProgress?: (pct: number) => void; onStatus?: (msg: string) => void }
  ): Promise<TinyAsrFileResult> {
    const lang = opts?.lang || 'en';
    const spec = await this.ensureModel(lang, opts?.onStatus);
    opts?.onStatus?.(`Decoding audio "${file.name}"...`);

    const arrayBuf = await file.arrayBuffer();
    const decodeCtx = new AudioContext();
    let decoded: AudioBuffer;
    try {
      decoded = await decodeCtx.decodeAudioData(arrayBuf.slice(0));
    } finally {
      void decodeCtx.close().catch(() => {});
    }

    let mono16k: Float32Array;
    if (typeof OfflineAudioContext !== 'undefined') {
      const targetLen = Math.max(1, Math.ceil(decoded.duration * 16000));
      const off = new OfflineAudioContext(1, targetLen, 16000);
      const src = off.createBufferSource();
      src.buffer = decoded;
      src.connect(off.destination);
      src.start();
      const rendered = await off.startRendering();
      mono16k = rendered.getChannelData(0).slice();
    } else {
      mono16k = resamplePcmLinear(decoded.getChannelData(0), decoded.sampleRate, 16000);
    }

    opts?.onStatus?.(`Transcribing "${file.name}" offline (${Math.round(decoded.duration)}s audio)...`);
    const requestId = `file_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    return new Promise<TinyAsrFileResult>((resolve, reject) => {
      this.pendingFiles.set(requestId, {
        resolve,
        reject,
        onProgress: opts?.onProgress,
      });
      this.worker!.postMessage(
        { type: 'file', requestId, file: spec.file, lang, x: mono16k },
        [mono16k.buffer]
      );
    });
  }
}

const tinyAsrSingleton = new TinyAsrEngine();

export function ensureTinyAsrReady(lang = 'en', onStatus?: (msg: string) => void): Promise<TinyAsrModelSpec> {
  return tinyAsrSingleton.ensureModel(lang, onStatus);
}

export function startLiveDictation(callbacks: LiveDictationCallbacks): Promise<TinyAsrLiveSession> {
  return tinyAsrSingleton.startLive(callbacks);
}

export function transcribeAudioFile(
  file: File,
  opts?: { lang?: string; onProgress?: (pct: number) => void; onStatus?: (msg: string) => void }
): Promise<TinyAsrFileResult> {
  return tinyAsrSingleton.transcribeFile(file, opts);
}
