import type {
  AIProviderId,
  AIRequestPayload,
  DirectoryEntryInfo,
  GpuMode,
  GraphicsPrefs,
  LocalEnvironmentInfo,
  PickedLocalFile,
  PlatformAdapter,
  SaveExportOptions,
  StreamChunk,
  UpdateInstallResult,
  WebhookDispatchRequest,
  WebhookDispatchResponse,
} from './types';
import {
  getMountedDirectory,
  idbListFiles,
  idbReadFile,
  idbWriteFile,
  listMountedDirEntries,
  listMountedDirFiles,
  pickBrowserDirectory,
  pickBrowserFile,
  readFromMountedDir,
  writeToMountedDir,
} from './webStorage';
import {
  consumeAnthropicSseStream,
  consumeGeminiSseStream,
  consumeOllamaNdjsonStream,
  consumeOpenAiSseStream,
} from './webStreamParsers';
import {
  startWebGoogleWorkspaceOAuth,
  startWebOpenRouterOAuth,
} from './webOAuth';
import {
  appendCompanionHermesMemory,
  fetchCompanionEnv,
  fetchCompanionModels,
  getCompanionVoiceStudioStatus,
  hasCompanionCredentials,
  readCompanionHermesMemory,
  streamViaCompanionBridge,
  synthesizeViaCompanionVoiceStudio,
} from './companionClient';

const SECRET_PREFIX = 'graphite_sec::';

/**
 * Secret refs used to authenticate `GET /models` in the browser build.
 * Unauthenticated endpoints (llama-server, LM Studio) are absent and ignore the header.
 */
const MODEL_LIST_KEY_REFS: Partial<Record<Exclude<AIProviderId, 'offline'>, string>> = {
  openai: 'openai_api_key',
  kimi: 'kimi_api_key',
  openrouter: 'openrouter_api_key',
  huggingface: 'huggingface_token',
  'nous-portal': 'nous_api_key',
};

export class WebAdapter implements PlatformAdapter {
  readonly target = 'web' as const;

  async openProjectFolder(): Promise<string | null> {
    return pickBrowserDirectory();
  }

  async pickFile(options?: { title?: string; extensions?: string[] }): Promise<PickedLocalFile | null> {
    return pickBrowserFile(options);
  }

  async saveFileAs(defaultFileName: string, content: string): Promise<string | null> {
    return this.saveExportFile({
      defaultFileName,
      content,
      mimeType: 'application/json',
      extensions: ['json'],
      filterLabel: 'Graphite Project',
    });
  }

  async saveExportFile(options: SaveExportOptions): Promise<string | null> {
    if (typeof window === 'undefined') return null;
    const mime = options.mimeType ?? 'text/plain;charset=utf-8';
    const picker = (window as unknown as {
      showSaveFilePicker?: (opts: unknown) => Promise<{
        name: string;
        createWritable: () => Promise<{ write: (data: Blob | string) => Promise<void>; close: () => Promise<void> }>;
      }>;
    }).showSaveFilePicker;
    if (typeof picker === 'function') {
      try {
        const exts = (options.extensions ?? []).map((e) => (e.startsWith('.') ? e : `.${e}`));
        const acceptMime = mime.split(';')[0] || 'application/octet-stream';
        const handle = await picker({
          suggestedName: options.defaultFileName,
          ...(exts.length > 0
            ? { types: [{ description: options.filterLabel ?? 'Export File', accept: { [acceptMime]: exts } }] }
            : {}),
        });
        const writable = await handle.createWritable();
        const blobPart: BlobPart =
          options.content instanceof Uint8Array
            ? (options.content.slice().buffer as ArrayBuffer)
            : options.content;
        await writable.write(new Blob([blobPart], { type: mime }));
        await writable.close();
        return handle.name;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return null;
      }
    }
    const blobPart: BlobPart =
      options.content instanceof Uint8Array
        ? (options.content.slice().buffer as ArrayBuffer)
        : options.content;
    const blob = new Blob([blobPart], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = options.defaultFileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return options.defaultFileName;
  }

  async speakText(text: string, rate = 1.0): Promise<string> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      throw new Error('Read Aloud is not supported in this browser.');
    }
    const clean = text.trim();
    if (!clean) throw new Error('Nothing to read aloud yet.');
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.rate = rate;
    window.speechSynthesis.speak(utterance);
    return 'web-speech';
  }

  async stopSpeech(): Promise<void> {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  async sendOsNotification(title: string, body: string): Promise<boolean> {
    if (typeof window === 'undefined' || !('Notification' in window)) return false;
    if (Notification.permission !== 'granted') return false;
    try {
      new Notification(title, { body });
      return true;
    } catch {
      return false;
    }
  }

  async getVoiceStudioStatus(baseUrl = 'http://127.0.0.1:3900'): Promise<import('./types').VoiceStudioStatus> {
    const cleanBase = baseUrl.trim().replace(/\/$/, '') || 'http://127.0.0.1:3900';
    if (hasCompanionCredentials()) {
      const bridged = await getCompanionVoiceStudioStatus(cleanBase);
      if (bridged) return bridged;
    }
    try {
      const healthRes = await fetch(`${cleanBase}/health`, { signal: AbortSignal.timeout(3000) });
      if (!healthRes.ok) {
        return { available: false, baseUrl: cleanBase, voices: [] };
      }
      const health = (await healthRes.json().catch(() => ({}))) as {
        version?: string;
        engine?: string;
        device?: string;
      };
      const voices: import('./types').VoiceStudioVoice[] = [];
      const seen = new Set<string>();

      try {
        const profRes = await fetch(`${cleanBase}/profiles`, { signal: AbortSignal.timeout(3000) });
        if (profRes.ok) {
          const arr = (await profRes.json()) as Array<{ id?: string; name?: string; description?: string }>;
          for (const p of arr) {
            const id = String(p.id || '').trim();
            if (id && !seen.has(id)) {
              seen.add(id);
              voices.push({
                id,
                name: String(p.name || id).trim(),
                kind: 'profile',
                description: p.description || null,
              });
            }
          }
        }
      } catch {
        // profiles endpoint optional
      }

      if (!seen.has('default')) {
        seen.add('default');
        voices.push({
          id: 'default',
          name: 'Active Engine Default',
          kind: 'builtin',
          description: 'Uses whichever voice is active in VoiceStudio.',
        });
      }

      try {
        const vRes = await fetch(`${cleanBase}/v1/audio/voices`, { signal: AbortSignal.timeout(3000) });
        if (vRes.ok) {
          const payload = (await vRes.json()) as {
            voices?: Array<{ voice_id?: string; id?: string; name?: string; description?: string }>;
          };
          for (const v of payload.voices ?? []) {
            const id = String(v.voice_id || v.id || '').trim();
            if (id && !seen.has(id)) {
              seen.add(id);
              voices.push({
                id,
                name: String(v.name || id).trim(),
                kind: 'builtin',
                description: v.description || null,
              });
            }
          }
        }
      } catch {
        // voices endpoint optional
      }

      return {
        available: true,
        version: health.version ?? null,
        engine: health.engine ?? null,
        device: health.device ?? null,
        baseUrl: cleanBase,
        voices,
      };
    } catch {
      return { available: false, baseUrl: cleanBase, voices: [] };
    }
  }

  async synthesizeVoiceStudio(params: {
    baseUrl?: string;
    text: string;
    voice: string;
    speed?: number;
  }): Promise<Uint8Array> {
    if (hasCompanionCredentials()) {
      const bridged = await synthesizeViaCompanionVoiceStudio(params);
      if (bridged) return bridged;
    }
    const cleanBase = (params.baseUrl || 'http://127.0.0.1:3900').trim().replace(/\/$/, '');
    const res = await fetch(`${cleanBase}/v1/audio/speech`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: params.text,
        voice: params.voice || 'default',
        response_format: 'wav',
        speed: params.speed ?? 1.0,
      }),
    });
    if (!res.ok) {
      throw new Error(`VoiceStudio HTTP ${res.status}: ${await res.text()}`);
    }
    return new Uint8Array(await res.arrayBuffer());
  }

  async getGraphicsPrefs(): Promise<GraphicsPrefs> {
    const saved =
      typeof localStorage !== 'undefined'
        ? (localStorage.getItem('graphite_gpu_mode_v1') as GpuMode | null)
        : null;
    const gpuMode: GpuMode = saved === 'gpu' || saved === 'software' ? saved : 'auto';
    return {
      gpuMode,
      effectiveBackend: 'Browser Hardware Compositor',
      platform: 'web',
      restartRequired: false,
    };
  }

  async setGraphicsPrefs(gpuMode: GpuMode): Promise<GraphicsPrefs> {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('graphite_gpu_mode_v1', gpuMode);
    }
    return {
      gpuMode,
      effectiveBackend: 'Browser Hardware Compositor',
      platform: 'web',
      restartRequired: false,
    };
  }

  async installUpdateAndRestart(
    downloadUrl: string,
    assetName: string,
    // The browser build hands the file to the OS; it cannot verify the digest in-process.
    _sha256: string | null = null
  ): Promise<UpdateInstallResult> {
    if (typeof window !== 'undefined') {
      window.open(downloadUrl, '_blank', 'noopener,noreferrer');
    }
    return {
      status: 'opened-browser',
      path: assetName,
      willRestart: false,
      message: `Opened download for ${assetName} in your browser.`,
    };
  }

  async relaunchApp(): Promise<void> {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  }

  async readTextFile(projectRoot: string, relativePath: string): Promise<string> {
    const mounted = getMountedDirectory(projectRoot);
    if (mounted) {
      return readFromMountedDir(mounted, relativePath);
    }
    const value = await idbReadFile(projectRoot, relativePath);
    if (value === null) throw new Error(`File not found in browser storage: ${relativePath}`);
    return value;
  }

  async writeTextFile(projectRoot: string, relativePath: string, content: string): Promise<void> {
    const mounted = getMountedDirectory(projectRoot);
    if (mounted) {
      await writeToMountedDir(mounted, relativePath, content);
      return;
    }
    await idbWriteFile(projectRoot, relativePath, content);
  }

  async listProjectFiles(projectRoot: string, subDir?: string): Promise<string[]> {
    const mounted = getMountedDirectory(projectRoot);
    if (mounted) {
      return listMountedDirFiles(mounted, subDir);
    }
    return idbListFiles(projectRoot, subDir);
  }

  async listDirectoryEntries(projectRoot: string, subDir?: string): Promise<DirectoryEntryInfo[]> {
    const mounted = getMountedDirectory(projectRoot);
    if (mounted) {
      return listMountedDirEntries(mounted, subDir);
    }
    const all = await this.listProjectFiles(projectRoot, subDir);
    const basePrefix = subDir ? `${subDir.replace(/^\/|\/$/g, '')}/` : '';
    const seenDirs = new Set<string>();
    const entries: DirectoryEntryInfo[] = [];
    for (const fullRel of all) {
      const rest = basePrefix && fullRel.startsWith(basePrefix) ? fullRel.slice(basePrefix.length) : fullRel;
      const slash = rest.indexOf('/');
      if (slash >= 0) {
        const dirName = rest.slice(0, slash);
        if (!seenDirs.has(dirName)) {
          seenDirs.add(dirName);
          entries.push({ name: dirName, relPath: `${basePrefix}${dirName}`, isDir: true, size: 0 });
        }
      } else {
        entries.push({ name: rest, relPath: `${basePrefix}${rest}`, isDir: false, size: 0 });
      }
    }
    return entries.sort((a, b) => Number(b.isDir) - Number(a.isDir) || a.name.localeCompare(b.name));
  }

  async revealInFileManager(): Promise<void> {
    // Desktop-only
  }

  async listProviderModels(provider: Exclude<AIProviderId, 'offline'>, baseUrl: string): Promise<string[]> {
    if (
      hasCompanionCredentials() &&
      (provider === 'ollama' ||
        provider === 'nous-portal' ||
        provider === 'magnitude' ||
        provider === 'openai-compatible')
    ) {
      const bridged = await fetchCompanionModels(provider, baseUrl);
      if (bridged && bridged.length > 0) return bridged;
    }
    try {
      if (provider === 'ollama') {
        const res = await fetch(`${baseUrl.replace(/\/$/, '')}/api/tags`);
        if (!res.ok) return [];
        const data = (await res.json()) as { models?: Array<{ name?: string }> };
        return (data.models ?? []).map((m) => m.name).filter((n): n is string => Boolean(n));
      }
      if (
        provider === 'magnitude' ||
        provider === 'openai-compatible' ||
        provider === 'nous-portal' ||
        provider === 'openrouter' ||
        provider === 'openai' ||
        provider === 'kimi' ||
        provider === 'huggingface'
      ) {
        // Keyed providers need the bearer token to expose /models; unauthenticated
        // ones (llama-server, LM Studio) simply ignore the header.
        const keyRef = MODEL_LIST_KEY_REFS[provider];
        const key = keyRef ? await this.getSecret(keyRef) : null;
        const res = await fetch(`${baseUrl.replace(/\/$/, '')}/models`, {
          headers: key ? { Authorization: `Bearer ${key}` } : undefined,
        });
        if (!res.ok) return [];
        const data = (await res.json()) as { data?: Array<{ id?: string }> };
        return (data.data ?? []).map((m) => m.id).filter((n): n is string => Boolean(n));
      }
    } catch {
      return [];
    }
    return [];
  }

  async detectLocalEnvironment(): Promise<LocalEnvironmentInfo> {
    const [companionEnv, nousKey, githubKey] = await Promise.all([
      hasCompanionCredentials() ? fetchCompanionEnv() : Promise.resolve(null),
      this.getSecret('nous_api_key'),
      this.getSecret('github_token'),
    ]);
    if (companionEnv) {
      return {
        ...companionEnv,
        nousAuthenticated: companionEnv.nousAuthenticated || Boolean(nousKey && nousKey.trim()),
        githubAuthenticated: companionEnv.githubAuthenticated || Boolean(githubKey && githubKey.trim()),
      };
    }
    const ollamaModels = await this.listProviderModels('ollama', 'http://127.0.0.1:11434');
    const nousAuthenticated = Boolean(nousKey && nousKey.trim());
    const githubAuthenticated = Boolean(githubKey && githubKey.trim());
    const nousModels = nousAuthenticated
      ? await this.listProviderModels('nous-portal', 'https://inference-api.nousresearch.com/v1')
      : [];
    return {
      ollamaModels,
      nousModels,
      cliAvailable: {
        hermes: false,
        claude: false,
        codex: false,
        opencode: false,
        gh: false,
        llamaServer: false,
      },
      nousAuthenticated,
      githubAuthenticated,
      hermesMemoryAvailable: false,
      agentBridgeUrl: null,
    };
  }

  async importGithubCliToken(): Promise<boolean> {
    return false;
  }

  async startOpenRouterOAuth(): Promise<boolean> {
    return startWebOpenRouterOAuth();
  }

  async startGoogleOAuth(clientId: string): Promise<boolean> {
    return startWebGoogleWorkspaceOAuth(clientId);
  }

  async refreshGoogleAccessToken(): Promise<boolean> {
    return false;
  }

  async fetchWebPage(url: string): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    let res: Response;
    try {
      res = await fetch(url, { signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
    const html = await res.text();
    return html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 18000);
  }

  async querySqliteReadonly(): Promise<string> {
    return '[]';
  }

  async openBrowserWindow(url: string): Promise<void> {
    if (typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer,width=1024,height=720');
    }
  }

  async openExternalUrl(url: string): Promise<void> {
    if (typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  async listSystemFonts(): Promise<string[]> {
    try {
      const q = (window as unknown as { queryLocalFonts?: () => Promise<Array<{ family: string }>> }).queryLocalFonts;
      if (typeof q === 'function') {
        const list = await q();
        return Array.from(new Set(list.map((f) => f.family))).sort();
      }
    } catch {
      // Fallback when browser blocks or lacks Local Font Access API
    }
    return [
      'Inter',
      'Georgia',
      'Garamond',
      'Palatino Linotype',
      'Cambria',
      'Book Antiqua',
      'Times New Roman',
      'Helvetica Neue',
      'Avenir Next',
      'Segoe UI',
      'Noto Sans',
      'Noto Serif',
      'Liberation Sans',
      'Liberation Serif',
      'DejaVu Sans',
      'DejaVu Serif',
      'JetBrains Mono',
      'Fira Code',
      'IBM Plex Sans',
      'IBM Plex Serif',
      'Merriweather',
      'Lora',
      'Courier New',
    ];
  }

  async readHermesMemory(): Promise<{ userMd: string; memoryMd: string } | null> {
    if (hasCompanionCredentials()) {
      return readCompanionHermesMemory();
    }
    return null;
  }

  async appendHermesMemory(target: 'user' | 'memory', entry: string): Promise<boolean> {
    if (hasCompanionCredentials()) {
      return appendCompanionHermesMemory(target, entry);
    }
    return false;
  }

  async streamCompletion(
    payload: AIRequestPayload,
    onChunk: (chunk: StreamChunk) => void,
    signal?: AbortSignal
  ): Promise<string> {
    const apiKey = payload.apiKeyRef ? await this.getSecret(payload.apiKeyRef) : null;

    if (
      payload.provider === 'hermes-cli' ||
      payload.provider === 'claude-cli' ||
      payload.provider === 'codex-cli' ||
      payload.provider === 'opencode-cli'
    ) {
      if (hasCompanionCredentials()) {
        return streamViaCompanionBridge(payload, onChunk, signal);
      }
      throw new Error(
        `${payload.provider} needs the Local Companion Bridge on the web version. Run "npm run bridge" on your PC and connect it in Engine Settings -> Local Companion Bridge.`
      );
    }

    // Nous Portal without a static API key -> automatically route through local Hermes OAuth via Companion Bridge!
    if (payload.provider === 'nous-portal' && !apiKey && hasCompanionCredentials()) {
      return streamViaCompanionBridge(payload, onChunk, signal);
    }

    // Local Ollama -> use Companion Bridge when connected (zero OLLAMA_ORIGINS CORS config required!)
    if (payload.provider === 'ollama' && hasCompanionCredentials()) {
      return streamViaCompanionBridge(payload, onChunk, signal);
    }

    // Local OpenAI-compatible / llama-server / hermes proxy on 127.0.0.1 -> route via Companion Bridge when connected
    if (
      (payload.provider === 'openai-compatible' || payload.provider === 'magnitude') &&
      hasCompanionCredentials() &&
      /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/i.test(payload.baseUrl || '')
    ) {
      return streamViaCompanionBridge({ ...payload, apiKey }, onChunk, signal);
    }

    if (payload.provider === 'ollama') {
      const url = `${payload.baseUrl.replace(/\/$/, '')}/api/chat`;
      const enableThinking = payload.effort === 'high' || payload.effort === 'xhigh';
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          model: payload.model,
          stream: true,
          think: enableThinking,
          options: {
            temperature: payload.temperature,
            num_ctx: payload.effort === 'xhigh' ? 16384 : payload.effort === 'high' ? 8192 : 4096,
            num_predict: payload.maxTokens ?? 4096,
          },
          messages: [
            { role: 'system', content: payload.systemPrompt },
            { role: 'user', content: payload.userPrompt },
          ],
        }),
      });
      if (!res.ok) throw new Error(`Ollama HTTP ${res.status}: ${await res.text()}`);
      const contentType = res.headers?.get?.('content-type') ?? '';
      if (res.body && !contentType.includes('application/json')) {
        const streamed = await consumeOllamaNdjsonStream(res.body, onChunk);
        if (!streamed.text.trim() && streamed.thinking) {
          throw new Error(
            'Ollama model spent its token budget inside internal thinking with empty final content. Switch Effort to Low/Medium.'
          );
        }
        return streamed.text;
      }
      const data = await res.json();
      const text = data?.message?.content ?? '';
      const thinking = data?.message?.thinking ?? '';
      if (!text.trim() && thinking) {
        throw new Error(
          'Ollama model spent its token budget inside internal thinking with empty final content. Switch Effort to Low/Medium.'
        );
      }
      onChunk({ delta: text, done: true, thinkingDelta: thinking || undefined });
      return text;
    }

    if (payload.provider === 'gemini') {
      if (!apiKey) throw new Error('Missing Gemini API key in Engine Settings.');
      const base = (payload.baseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '');
      const url = `${base}/models/${payload.model}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          system_instruction: { parts: [{ text: payload.systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: payload.userPrompt }] }],
          generationConfig: {
            temperature: payload.temperature,
            maxOutputTokens: payload.maxTokens ?? 4096,
          },
        }),
      });
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}: ${await res.text()}`);
      const contentType = res.headers?.get?.('content-type') ?? '';
      if (res.body && contentType.includes('text/event-stream')) {
        const streamed = await consumeGeminiSseStream(res.body, onChunk);
        return streamed.text;
      }
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      onChunk({ delta: text, done: true });
      return text;
    }

    if (payload.provider === 'anthropic') {
      if (!apiKey) throw new Error('Missing Anthropic API key in Engine Settings.');
      const url = `${payload.baseUrl.replace(/\/$/, '')}/messages`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        signal,
        body: JSON.stringify({
          model: payload.model,
          max_tokens: payload.maxTokens ?? 4096,
          temperature: payload.temperature,
          stream: true,
          system: payload.systemPrompt,
          messages: [{ role: 'user', content: payload.userPrompt }],
        }),
      });
      if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}: ${await res.text()}`);
      const contentType = res.headers?.get?.('content-type') ?? '';
      if (res.body && contentType.includes('text/event-stream')) {
        const streamed = await consumeAnthropicSseStream(res.body, onChunk);
        return streamed.text;
      }
      const data = await res.json();
      const text = data?.content?.[0]?.text ?? '';
      onChunk({ delta: text, done: true });
      return text;
    }

    // OpenAI, GitHub Models, OpenRouter, Nous Portal, Kimi, HuggingFace, or OpenAI-compatible
    const url = `${payload.baseUrl.replace(/\/$/, '')}/chat/completions`;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    if (payload.provider === 'openrouter') {
      headers['HTTP-Referer'] = 'https://github.com/not7see9king-sys/graphite-studio';
      headers['X-Title'] = 'Graphite Studio';
    }
    const bodyObj: Record<string, unknown> = {
      model: payload.model,
      temperature: payload.temperature,
      max_tokens: payload.maxTokens ?? 4096,
      stream: true,
      messages: [
        { role: 'system', content: payload.systemPrompt },
        { role: 'user', content: payload.userPrompt },
      ],
    };
    if (payload.effort && (payload.provider === 'openai' || payload.provider === 'openrouter')) {
      bodyObj.reasoning_effort = payload.effort === 'xhigh' ? 'high' : payload.effort;
    }
    const res = await fetch(url, {
      method: 'POST',
      headers,
      signal,
      body: JSON.stringify(bodyObj),
    });
    if (!res.ok) throw new Error(`Provider HTTP ${res.status}: ${await res.text()}`);
    const contentType = res.headers?.get?.('content-type') ?? '';
    if (res.body && contentType.includes('text/event-stream')) {
      const streamed = await consumeOpenAiSseStream(res.body, onChunk);
      return streamed.text;
    }
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content ?? '';
    const reasoning =
      data?.choices?.[0]?.message?.reasoning_content ??
      data?.choices?.[0]?.message?.reasoning ??
      '';
    onChunk({ delta: text, done: true, thinkingDelta: reasoning || undefined });
    return text;
  }

  async dispatchWebhook(request: WebhookDispatchRequest): Promise<WebhookDispatchResponse> {
    const res = await fetch(request.url, {
      method: request.method,
      headers: request.headers,
      body: request.body,
    });
    return { status: res.status, body: await res.text() };
  }

  async getSecret(keyName: string): Promise<string | null> {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(`${SECRET_PREFIX}${keyName}`);
  }

  async setSecret(keyName: string, value: string): Promise<void> {
    if (typeof localStorage === 'undefined') return;
    if (!value.trim()) {
      localStorage.removeItem(`${SECRET_PREFIX}${keyName}`);
    } else {
      localStorage.setItem(`${SECRET_PREFIX}${keyName}`, value);
    }
  }
}