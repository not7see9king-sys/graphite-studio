// Graphite Studio - 16 kHz Mono PCM Resampler AudioWorklet for TinyASR
// Resamples live device audio (typically 44.1 kHz or 48 kHz) to 16 kHz mono in 40 ms (640-sample) frames.
class TinyAsrPcmProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000;
    this.t = 0;
    this.prevIn = 0;
    this.prevFiltered = 0;
    this.outBuf = [];
  }

  process(inputs) {
    const channel = inputs && inputs[0] && inputs[0][0];
    if (!channel || channel.length === 0) return true;
    const r = this.ratio;
    const n = channel.length;
    const filtered = new Float32Array(n);
    for (let j = 0; j < n; j++) {
      const a = j > 0 ? channel[j - 1] : this.prevIn;
      const b = channel[j];
      const d = j + 1 < n ? channel[j + 1] : channel[j];
      filtered[j] = r >= 2 ? (a + b + d) / 3 : b;
    }
    let t = this.t;
    while (t < n - 1) {
      const k = Math.floor(t);
      const frac = t - k;
      const left = k < 0 ? this.prevFiltered : filtered[k];
      this.outBuf.push(left + (filtered[k + 1] - left) * frac);
      t += r;
    }
    this.t = t - n;
    this.prevIn = channel[n - 1];
    this.prevFiltered = filtered[n - 1];

    if (this.outBuf.length >= 640) {
      const chunk = Float32Array.from(this.outBuf);
      this.outBuf = [];
      this.port.postMessage(chunk, [chunk.buffer]);
    }
    return true;
  }
}

registerProcessor('tinyasr-pcm-processor', TinyAsrPcmProcessor);
