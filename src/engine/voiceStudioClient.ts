import { getPlatformAdapter } from '@/adapters';
import type { VoiceStudioStatus, VoiceStudioVoice } from '@/adapters/types';

export interface VoiceStudioSettings {
  enabled: boolean;
  baseUrl: string;
  voice: string;
  speed: number;
}

const VOICESTUDIO_SETTINGS_KEY = 'graphite_voicestudio_settings_v1';

export const DEFAULT_VOICESTUDIO_SETTINGS: VoiceStudioSettings = {
  enabled: true,
  baseUrl: 'http://127.0.0.1:3900',
  voice: 'default',
  speed: 1.0,
};

export function loadVoiceStudioSettings(): VoiceStudioSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_VOICESTUDIO_SETTINGS };
  try {
    const raw = window.localStorage.getItem(VOICESTUDIO_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_VOICESTUDIO_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<VoiceStudioSettings>;
    return {
      enabled: parsed.enabled ?? true,
      baseUrl: (parsed.baseUrl || DEFAULT_VOICESTUDIO_SETTINGS.baseUrl).trim().replace(/\/$/, ''),
      voice: (parsed.voice || 'default').trim(),
      speed:
        typeof parsed.speed === 'number' && Number.isFinite(parsed.speed)
          ? Math.max(0.5, Math.min(2.0, parsed.speed))
          : 1.0,
    };
  } catch {
    return { ...DEFAULT_VOICESTUDIO_SETTINGS };
  }
}

export function saveVoiceStudioSettings(settings: VoiceStudioSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VOICESTUDIO_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Splits long prose cleanly into <= maxChars chunks on paragraph/sentence boundaries
 * so VoiceStudio begins speaking chunk 1 rapidly while pre-fetching chunk 2,
 * and never exceeds VoiceStudio's 4,096-character /v1/audio/speech limit.
 */
export function chunkTextForSpeech(rawText: string, maxChars = 750): string[] {
  const cleaned = rawText
    .replace(/\[\[LOCK\]\]|\[\[\/LOCK\]\]/g, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_`~]/g, '')
    .replace(/\r\n/g, '\n')
    .trim();

  if (!cleaned) return [];
  const paragraphs = cleaned
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';

  const flush = () => {
    if (current.trim()) {
      chunks.push(current.trim());
      current = '';
    }
  };

  for (const para of paragraphs) {
    if (para.length <= maxChars) {
      if (!current) {
        current = para;
      } else if (current.length + 1 + para.length <= maxChars) {
        current = `${current} ${para}`;
      } else {
        flush();
        current = para;
      }
      continue;
    }

    // Split oversized paragraph on sentence boundaries
    const sentences = para.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g) ?? [para];
    for (const rawSentence of sentences) {
      const sentence = rawSentence.trim();
      if (!sentence) continue;
      if (sentence.length > maxChars) {
        flush();
        for (let i = 0; i < sentence.length; i += maxChars) {
          chunks.push(sentence.slice(i, i + maxChars).trim());
        }
      } else if (!current) {
        current = sentence;
      } else if (current.length + 1 + sentence.length <= maxChars) {
        current = `${current} ${sentence}`;
      } else {
        flush();
        current = sentence;
      }
    }
  }
  flush();
  return chunks;
}

let activePlaybackToken = 0;
let activeAudioEl: HTMLAudioElement | null = null;
let activeBlobUrl: string | null = null;

function cleanupAudioElement(): void {
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.src = '';
    } catch {
      // ignore audio teardown errors
    }
    activeAudioEl = null;
  }
  if (activeBlobUrl) {
    try {
      URL.revokeObjectURL(activeBlobUrl);
    } catch {
      // ignore revoke errors
    }
    activeBlobUrl = null;
  }
}

export function stopVoiceStudioPlayback(): void {
  activePlaybackToken += 1;
  cleanupAudioElement();
}

export async function stopReadAloudSmart(): Promise<void> {
  stopVoiceStudioPlayback();
  await getPlatformAdapter().stopSpeech().catch(() => {});
}

export async function probeVoiceStudio(baseUrl?: string): Promise<VoiceStudioStatus> {
  const settings = loadVoiceStudioSettings();
  return getPlatformAdapter().getVoiceStudioStatus(baseUrl ?? settings.baseUrl);
}

export function formatVoiceLabel(voice: VoiceStudioVoice): string {
  return voice.kind === 'profile' ? `${voice.name} (Profile)` : voice.name;
}

function playWavBytes(bytes: Uint8Array, token: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (token !== activePlaybackToken) {
      resolve();
      return;
    }
    if (typeof window === 'undefined' || typeof Audio === 'undefined') {
      resolve();
      return;
    }
    cleanupAudioElement();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    activeAudioEl = audio;
    activeBlobUrl = url;

    audio.onended = () => {
      cleanupAudioElement();
      resolve();
    };
    audio.onerror = () => {
      cleanupAudioElement();
      reject(new Error('Audio playback failed in WebView.'));
    };

    void audio.play().catch((err) => {
      cleanupAudioElement();
      reject(err instanceof Error ? err : new Error(String(err)));
    });
  });
}

export interface ReadAloudCallbacks {
  voiceOverride?: string;
  speedOverride?: number;
  onStatus?: (message: string) => void;
  onFinish?: () => void;
  onError?: (errorMessage: string) => void;
}

/**
 * Smart Read Aloud:
 * 1. If VoiceStudio is enabled and reachable, synthesises chunk-by-chunk with lookahead pre-fetch
 *    and plays via native WAV Audio playback (zero CORS issues via Rust proxy on Desktop).
 * 2. Otherwise seamlessly falls back to native OS speech (espeak-ng / macOS say / Windows SAPI / Web Speech).
 */
export async function readAloudSmart(
  text: string,
  callbacks: ReadAloudCallbacks = {}
): Promise<{ engine: string; isAsyncQueue: boolean }> {
  const adapter = getPlatformAdapter();
  const settings = loadVoiceStudioSettings();
  const speed = callbacks.speedOverride ?? settings.speed ?? 1.0;
  const voice = (callbacks.voiceOverride ?? settings.voice ?? 'default').trim() || 'default';

  const chunks = chunkTextForSpeech(text);
  if (chunks.length === 0) {
    throw new Error('Nothing to read aloud yet.');
  }

  // Stop any previous playback cleanly first
  await stopReadAloudSmart();

  if (settings.enabled) {
    const status = await adapter.getVoiceStudioStatus(settings.baseUrl).catch(() => ({
      available: false,
      baseUrl: settings.baseUrl,
      voices: [] as VoiceStudioVoice[],
    }));

    if (status.available) {
      const token = ++activePlaybackToken;
      const matchedVoice = status.voices.find((v) => v.id === voice);
      const voiceLabel = matchedVoice ? matchedVoice.name : voice;
      const engineLabel = `VoiceStudio (${voiceLabel})`;

      callbacks.onStatus?.(
        `Synthesising audio via ${engineLabel} (${chunks.length} ${chunks.length === 1 ? 'chunk' : 'chunks'})...`
      );

      // Run chunk queue asynchronously with 1-chunk lookahead so playback stays smooth
      void (async () => {
        try {
          let nextPromise: Promise<Uint8Array> | null = adapter.synthesizeVoiceStudio({
            baseUrl: settings.baseUrl,
            text: chunks[0],
            voice,
            speed,
          });

          for (let i = 0; i < chunks.length; i++) {
            if (token !== activePlaybackToken) return;
            const wavBytes = await nextPromise!;
            if (token !== activePlaybackToken) return;

            // Pre-fetch next chunk while current chunk plays
            if (i + 1 < chunks.length) {
              nextPromise = adapter.synthesizeVoiceStudio({
                baseUrl: settings.baseUrl,
                text: chunks[i + 1],
                voice,
                speed,
              });
            } else {
              nextPromise = null;
            }

            callbacks.onStatus?.(
              `Reading aloud via ${engineLabel} (part ${i + 1}/${chunks.length}). Click "Stop Audio" anytime.`
            );
            await playWavBytes(wavBytes, token);
          }

          if (token === activePlaybackToken) {
            callbacks.onFinish?.();
          }
        } catch (err) {
          if (token === activePlaybackToken) {
            cleanupAudioElement();
            callbacks.onError?.(
              err instanceof Error ? err.message : 'VoiceStudio synthesis failed.'
            );
          }
        }
      })();

      return { engine: engineLabel, isAsyncQueue: true };
    }
  }

  // Fallback to native OS speech engine (espeak-ng / say / Windows SAPI / Web Speech)
  const fallbackEngine = await adapter.speakText(chunks.join('\n\n'), speed);
  return { engine: fallbackEngine, isAsyncQueue: false };
}
