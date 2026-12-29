// Graphite Studio - Offline TinyASR WebAssembly Worker
// Drives dkaraush/tinyasr (TelegramMessenger/TinyASR) fully on-device.
// No audio ever leaves the workstation.

let MEM = null;
let ex = null;
let vad = null;
let para = null;
const models = {}; // file -> tinyasr_models pointer
const BEAM = 1; // greedy full-context pass (fast in WASM)
let sessionPtr = 0;
let activeModelPtr = 0;

function mem() {
  return new Uint8Array(MEM.buffer);
}

function readCString(ptr) {
  if (!ptr) return null;
  const bytes = mem();
  let end = ptr;
  while (bytes[end] !== 0) end++;
  return new TextDecoder().decode(bytes.subarray(ptr, end));
}

function allocBytes(bytes) {
  const ptr = ex.tinyasr_alloc(bytes.length);
  mem().set(bytes, ptr);
  return [ptr, bytes.length];
}

function allocCString(text) {
  return allocBytes(new TextEncoder().encode(String(text || '') + '\0'));
}

function freeSlice(slice) {
  ex.tinyasr_dealloc(slice[0], slice[1]);
}

function withPcm(samples, fn) {
  const byteLen = samples.length * 4;
  const ptr = ex.tinyasr_alloc(byteLen);
  new Float32Array(MEM.buffer, ptr, samples.length).set(samples);
  try {
    return fn(ptr);
  } finally {
    ex.tinyasr_dealloc(ptr, byteLen);
  }
}

function loadModel(file, buf) {
  if (models[file]) return;
  const a = allocBytes(new Uint8Array(buf));
  const v = allocBytes(vad);
  const errPtr = ex.tinyasr_alloc(256);
  mem()[errPtr] = 0;
  const m = ex.tinyasr_load(a[0], a[1], v[0], v[1], errPtr, 256);
  freeSlice(a);
  freeSlice(v);
  const errMsg = readCString(errPtr);
  ex.tinyasr_dealloc(errPtr, 256);
  if (!m) {
    throw new Error(errMsg || 'TinyASR failed to load model ' + file);
  }
  if (para && typeof ex.tinyasr_set_para === 'function') {
    const pb = allocBytes(para);
    const pe = ex.tinyasr_alloc(256);
    mem()[pe] = 0;
    ex.tinyasr_set_para(m, pb[0], pb[1], pe, 256);
    freeSlice(pb);
    ex.tinyasr_dealloc(pe, 256);
  }
  models[file] = m;
}

function createHandle(factory, lang) {
  const l = allocCString(lang || 'en');
  const errPtr = ex.tinyasr_alloc(512);
  mem()[errPtr] = 0;
  const ptr = factory(l[0], errPtr, 512);
  const errMsg = readCString(errPtr);
  freeSlice(l);
  ex.tinyasr_dealloc(errPtr, 512);
  if (!ptr) {
    throw new Error(errMsg || 'TinyASR could not start recognition session');
  }
  return ptr;
}

function stopSession() {
  if (!sessionPtr) return;
  const finalJson = readCString(ex.tinyasr_session_finish(sessionPtr));
  if (finalJson) {
    try {
      postMessage({ type: 'events', ev: JSON.parse(finalJson) });
    } catch {
      // ignore malformed trailing payload
    }
  }
  ex.tinyasr_session_free(sessionPtr);
  sessionPtr = 0;
}

self.onmessage = async (ev) => {
  const msg = ev.data;
  try {
    if (msg.type === 'init') {
      vad = new Uint8Array(msg.vad);
      para = msg.para ? new Uint8Array(msg.para) : null;
      const mod = await WebAssembly.compile(msg.wasm);
      const instance = await WebAssembly.instantiate(mod, {
        env: { now: () => performance.now() / 1000 },
      });
      ex = instance.exports;
      MEM = ex.memory;
      postMessage({ type: 'ready' });
      return;
    }

    if (!ex) {
      throw new Error('TinyASR worker not initialised yet.');
    }

    if (msg.type === 'model') {
      const t0 = performance.now();
      loadModel(msg.file, msg.buf);
      postMessage({ type: 'loaded', file: msg.file, ms: Math.round(performance.now() - t0) });
      return;
    }

    if (msg.type === 'start') {
      stopSession();
      activeModelPtr = models[msg.file];
      if (!activeModelPtr) {
        throw new Error('TinyASR model not loaded: ' + msg.file);
      }
      sessionPtr = createHandle(
        (langPtr, errPtr, errLen) =>
          ex.tinyasr_session_new(activeModelPtr, langPtr, ex.tinyasr_clock(), BEAM, 0, errPtr, errLen),
        msg.lang || 'en'
      );
      postMessage({ type: 'started' });
      return;
    }

    if (msg.type === 'audio') {
      if (!sessionPtr || !msg.x || !msg.x.length) return;
      const raw = readCString(
        withPcm(msg.x, (p) => ex.tinyasr_session_push(sessionPtr, p, msg.x.length))
      );
      if (raw) {
        postMessage({ type: 'events', ev: JSON.parse(raw) });
      }
      return;
    }

    if (msg.type === 'stop') {
      stopSession();
      postMessage({ type: 'stopped' });
      return;
    }

    if (msg.type === 'file') {
      stopSession();
      const modelPtr = models[msg.file];
      if (!modelPtr) {
        throw new Error('TinyASR model not loaded: ' + msg.file);
      }
      const t0 = performance.now();
      const totalSec = msg.x.length / 16000;
      const filePtr = createHandle(
        (langPtr, errPtr, errLen) => ex.tinyasr_file_new(modelPtr, langPtr, BEAM, errPtr, errLen),
        msg.lang || 'en'
      );
      const chunks = [];
      const drain = () => {
        for (let r; (r = ex.tinyasr_file_next(filePtr)); ) {
          const jsonStr = readCString(r);
          if (jsonStr) {
            const words = JSON.parse(jsonStr);
            if (Array.isArray(words) && words.length > 0) {
              chunks.push(words);
            }
          }
          const pos = typeof ex.tinyasr_file_position === 'function' ? ex.tinyasr_file_position(filePtr) : 0;
          postMessage({
            type: 'fileprogress',
            requestId: msg.requestId,
            done: totalSec > 0 ? Math.min(1, pos / totalSec) : 1,
          });
        }
      };

      const STEP = 80000; // 5s @ 16 kHz
      for (let off = 0; off < msg.x.length; off += STEP) {
        const slice = msg.x.subarray(off, Math.min(off + STEP, msg.x.length));
        withPcm(slice, (p) => ex.tinyasr_file_push(filePtr, p, slice.length));
        drain();
      }
      ex.tinyasr_file_finish(filePtr);
      drain();
      const detectedLang =
        typeof ex.tinyasr_file_lang === 'function' ? readCString(ex.tinyasr_file_lang(filePtr)) || msg.lang || 'en' : msg.lang || 'en';
      ex.tinyasr_file_free(filePtr);
      const elapsedSec = Math.max(0.001, (performance.now() - t0) / 1000);
      postMessage({
        type: 'filedone',
        requestId: msg.requestId,
        chunks,
        durationSec: totalSec,
        rtf: totalSec > 0 ? elapsedSec / totalSec : 0,
        lang: detectedLang,
      });
    }
  } catch (err) {
    postMessage({
      type: 'error',
      requestId: msg && msg.requestId,
      text: err && err.message ? err.message : String(err),
    });
  }
};
