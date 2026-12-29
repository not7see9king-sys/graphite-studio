// Browser client for the Graphite Studio Local Companion Bridge (`scripts/graphite-bridge.mjs`).
// Enables https://sudobot.work/graphite/ (and localhost web builds) to drive local CLI subscriptions
// (hermes-cli, claude-cli, codex-cli, opencode-cli), Nous Portal via Hermes OAuth, local Ollama
// (without editing OLLAMA_ORIGINS), Hermes memory, and VoiceStudio over authenticated loopback HTTP/SSE.
import type {
  AIProviderId,
  AIRequestPayload,
  LocalEnvironmentInfo,
  StreamChunk,
  VoiceStudioStatus,
} from './types';

const URL_STORAGE_KEY = 'graphite_companion_url_v1';
const TOKEN_STORAGE_KEY = 'graphite_companion_token_v1';
export const DEFAULT_COMPANION_URL = 'http://127.0.0.1:47391';

export interface CompanionConfig {
  url: string;
  token: string;
}

export function loadCompanionConfig(): CompanionConfig {
  if (typeof localStorage === 'undefined') {
    return { url: DEFAULT_COMPANION_URL, token: '' };
  }
  const url = (localStorage.getItem(URL_STORAGE_KEY) || DEFAULT_COMPANION_URL).trim().replace(/\/$/, '');
  const token = (localStorage.getItem(TOKEN_STORAGE_KEY) || '').trim();
  return { url: url || DEFAULT_COMPANION_URL, token };
}

export function saveCompanionConfig(config: CompanionConfig): void {
  if (typeof localStorage === 'undefined') return;
  const cleanUrl = (config.url || DEFAULT_COMPANION_URL).trim().replace(/\/$/, '');
  const cleanToken = (config.token || '').trim();
  localStorage.setItem(URL_STORAGE_KEY, cleanUrl);
  if (cleanToken) {
    localStorage.setItem(TOKEN_STORAGE_KEY, cleanToken);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function hasCompanionCredentials(): boolean {
  const cfg = loadCompanionConfig();
  return Boolean(cfg.url && cfg.token);
}

function authHeaders(token: string, extra?: Record<string, string>): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    ...(extra ?? {}),
  };
}

export async function probeCompanionBridge(configOverride?: CompanionConfig): Promise<{
  reachable: boolean;
  authenticated: boolean;
  version?: string;
  env?: LocalEnvironmentInfo;
  error?: string;
}> {
  const cfg = configOverride ?? loadCompanionConfig();
  const base = (cfg.url || DEFAULT_COMPANION_URL).replace(/\/$/, '');
  try {
    const hRes = await fetch(`${base}/health`, { signal: AbortSignal.timeout(2500) });
    if (!hRes.ok) {
      return { reachable: false, authenticated: false, error: `Bridge HTTP ${hRes.status}` };
    }
    const health = (await hRes.json().catch(() => ({}))) as { version?: string };
    if (!cfg.token.trim()) {
      return {
        reachable: true,
        authenticated: false,
        version: health.version,
        error: 'Bridge is running - paste your companion token to authenticate.',
      };
    }
    const envRes = await fetch(`${base}/env`, {
      headers: authHeaders(cfg.token),
      signal: AbortSignal.timeout(5000),
    });
    if (envRes.status === 401) {
      return {
        reachable: true,
        authenticated: false,
        version: health.version,
        error: 'Invalid Companion Bridge token (check terminal output or ~/.config/graphite-studio/companion_token).',
      };
    }
    if (!envRes.ok) {
      return { reachable: true, authenticated: false, version: health.version, error: `Bridge /env HTTP ${envRes.status}` };
    }
    const env = (await envRes.json()) as LocalEnvironmentInfo;
    return { reachable: true, authenticated: true, version: health.version, env };
  } catch {
    return {
      reachable: false,
      authenticated: false,
      error: `Companion Bridge not running at ${base}. Start it with: npm run bridge`,
    };
  }
}

export async function fetchCompanionEnv(): Promise<LocalEnvironmentInfo | null> {
  const cfg = loadCompanionConfig();
  if (!cfg.token) return null;
  try {
    const res = await fetch(`${cfg.url}/env`, {
      headers: authHeaders(cfg.token),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    return (await res.json()) as LocalEnvironmentInfo;
  } catch {
    return null;
  }
}

export async function fetchCompanionModels(
  provider: Exclude<AIProviderId, 'offline'>,
  baseUrl: string
): Promise<string[] | null> {
  const cfg = loadCompanionConfig();
  if (!cfg.token) return null;
  try {
    const q = new URLSearchParams({ provider, baseUrl });
    const res = await fetch(`${cfg.url}/models?${q.toString()}`, {
      headers: authHeaders(cfg.token),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { models?: string[] };
    return Array.isArray(data.models) ? data.models : [];
  } catch {
    return null;
  }
}

export async function streamViaCompanionBridge(
  payload: AIRequestPayload & { apiKey?: string | null },
  onChunk: (chunk: StreamChunk) => void,
  signal?: AbortSignal
): Promise<string> {
  const cfg = loadCompanionConfig();
  if (!cfg.token) {
    throw new Error(
      `Local Companion Bridge is not connected. Run "npm run bridge" on your PC and paste the token in Engine Settings -> Local Companion Bridge.`
    );
  }

  const res = await fetch(`${cfg.url}/stream`, {
    method: 'POST',
    headers: authHeaders(cfg.token, { 'Content-Type': 'application/json' }),
    signal,
    body: JSON.stringify(payload),
  });

  if (res.status === 401) {
    throw new Error('Companion Bridge rejected the Bearer token. Re-paste the token in Engine Settings.');
  }
  if (!res.ok || !res.body) {
    throw new Error(`Companion Bridge HTTP ${res.status}: ${await res.text().catch(() => '')}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buf = '';
  let fullText = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let nl = buf.indexOf('\n');
      while (nl !== -1) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (line.startsWith('data:')) {
          const raw = line.slice(5).trim();
          if (raw) {
            const ev = JSON.parse(raw) as {
              delta?: string;
              thinkingDelta?: string;
              activity?: string;
              done?: boolean;
              error?: string;
            };
            if (ev.error) {
              throw new Error(ev.error);
            }
            const delta = ev.delta ?? '';
            if (delta) fullText += delta;
            onChunk({
              delta,
              done: Boolean(ev.done),
              thinkingDelta: ev.thinkingDelta,
              activity: ev.activity,
            });
          }
        }
        nl = buf.indexOf('\n');
      }
    }
  } finally {
    reader.releaseLock();
  }

  return fullText;
}

export async function readCompanionHermesMemory(): Promise<{ userMd: string; memoryMd: string } | null> {
  const cfg = loadCompanionConfig();
  if (!cfg.token) return null;
  try {
    const res = await fetch(`${cfg.url}/hermes-memory`, {
      headers: authHeaders(cfg.token),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return (await res.json()) as { userMd: string; memoryMd: string } | null;
  } catch {
    return null;
  }
}

export async function appendCompanionHermesMemory(target: 'user' | 'memory', entry: string): Promise<boolean> {
  const cfg = loadCompanionConfig();
  if (!cfg.token) return false;
  try {
    const res = await fetch(`${cfg.url}/hermes-memory`, {
      method: 'POST',
      headers: authHeaders(cfg.token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ target, entry }),
      signal: AbortSignal.timeout(4000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function getCompanionVoiceStudioStatus(baseUrl: string): Promise<VoiceStudioStatus | null> {
  const cfg = loadCompanionConfig();
  if (!cfg.token) return null;
  try {
    const q = new URLSearchParams({ baseUrl });
    const res = await fetch(`${cfg.url}/voicestudio/status?${q.toString()}`, {
      headers: authHeaders(cfg.token),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return (await res.json()) as VoiceStudioStatus;
  } catch {
    return null;
  }
}

export async function synthesizeViaCompanionVoiceStudio(params: {
  baseUrl?: string;
  text: string;
  voice: string;
  speed?: number;
}): Promise<Uint8Array | null> {
  const cfg = loadCompanionConfig();
  if (!cfg.token) return null;
  const res = await fetch(`${cfg.url}/voicestudio/synthesize`, {
    method: 'POST',
    headers: authHeaders(cfg.token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(`VoiceStudio bridge HTTP ${res.status}: ${await res.text().catch(() => '')}`);
  }
  return new Uint8Array(await res.arrayBuffer());
}
