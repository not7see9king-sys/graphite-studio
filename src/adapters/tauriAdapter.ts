import type {
  AIProviderId,
  AIRequestPayload,
  CodeRunRequest,
  CodeRunResult,
  PageRenderRequest,
  PageRenderResult,
  SculptOpRequest,
  SculptOpResult,
  FileAssetRequest,
  AssetRecord,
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

export class TauriAdapter implements PlatformAdapter {
  readonly target = 'desktop' as const;

  async openProjectFolder(): Promise<string | null> {
    const { invoke } = await import('@tauri-apps/api/core');
    // Prefer KDE/Dolphin native dialog (`kdialog`) on Linux KDE when available
    try {
      const kdePicked = await invoke<string | null>('pick_native_folder', {
        title: 'Select Graphite Studio Project Folder',
        startDir: null,
      });
      if (kdePicked !== null) {
        return kdePicked.trim() ? kdePicked : null;
      }
    } catch {
      // Fall through to Tauri plugin dialog
    }
    const { open } = await import('@tauri-apps/plugin-dialog');
    const selected = await open({ directory: true, multiple: false, title: 'Select Graphite Studio Project Folder' });
    return typeof selected === 'string' ? selected : null;
  }

  async pickFile(options?: { title?: string; extensions?: string[] }): Promise<PickedLocalFile | null> {
    const { invoke } = await import('@tauri-apps/api/core');
    let selected: string | null = null;
    try {
      const kdePicked = await invoke<string | null>('pick_native_file', {
        title: options?.title ?? 'Select File',
        extensions: options?.extensions ?? null,
        startDir: null,
      });
      if (kdePicked !== null) {
        if (!kdePicked.trim()) return null;
        selected = kdePicked;
      }
    } catch {
      // Fall through to Tauri plugin dialog
    }
    if (!selected) {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const filters =
        options?.extensions && options.extensions.length > 0
          ? [
              { name: 'Supported Files', extensions: options.extensions },
              { name: 'All Files', extensions: ['*'] },
            ]
          : [{ name: 'All Files', extensions: ['*'] }];
      const dialogRes = await open({
        directory: false,
        multiple: false,
        title: options?.title ?? 'Select File',
        filters,
      });
      selected = typeof dialogRes === 'string' && dialogRes ? dialogRes : null;
    }
    if (!selected) return null;
    const rawBytes = await invoke<number[]>('read_file_bytes', { path: selected });
    const name = selected.split(/[\\/]/).pop() || 'document';
    return {
      name,
      path: selected,
      bytes: new Uint8Array(rawBytes),
    };
  }

  async saveFileAs(defaultFileName: string, content: string, startDir?: string | null): Promise<string | null> {
    return this.saveExportFile({
      defaultFileName,
      content,
      extensions: ['graphite.json', 'json'],
      filterLabel: 'Graphite Project',
      startDir,
    });
  }

  async saveExportFile(options: SaveExportOptions): Promise<string | null> {
    const { invoke } = await import('@tauri-apps/api/core');
    const title = `Save ${options.filterLabel ?? 'Export File'}`;
    let chosenPath: string | null = null;
    try {
      const nativeSaved = await invoke<string | null>('save_native_file', {
        title,
        defaultName: options.defaultFileName,
        startDir: options.startDir ?? null,
        extensions: options.extensions ?? null,
        filterLabel: options.filterLabel ?? null,
      });
      if (nativeSaved !== null) {
        if (!nativeSaved.trim()) return null;
        chosenPath = nativeSaved;
      }
    } catch {
      // Fall through to Tauri plugin save dialog
    }
    if (!chosenPath) {
      const { save } = await import('@tauri-apps/plugin-dialog');
      const filters =
        options.extensions && options.extensions.length > 0
          ? [
              { name: options.filterLabel ?? 'Export File', extensions: options.extensions },
              { name: 'All Files', extensions: ['*'] },
            ]
          : [{ name: 'All Files', extensions: ['*'] }];
      const res = await save({
        title,
        defaultPath: options.defaultFileName,
        filters,
      });
      chosenPath = typeof res === 'string' && res ? res : null;
    }
    if (!chosenPath) return null;

    if (options.content instanceof Uint8Array) {
      await invoke<void>('write_absolute_bytes', {
        path: chosenPath,
        bytes: Array.from(options.content),
      });
    } else {
      await invoke<void>('write_absolute_file', {
        path: chosenPath,
        content: options.content,
      });
    }
    return chosenPath;
  }

  async speakText(text: string, rate = 1.0): Promise<string> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<string>('speak_text', { text, rate });
  }

  async stopSpeech(): Promise<void> {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke<void>('stop_speech');
  }

  async sendOsNotification(title: string, body: string): Promise<boolean> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<boolean>('send_os_notification', { title, body });
  }

  async getVoiceStudioStatus(baseUrl = 'http://127.0.0.1:3900'): Promise<import('./types').VoiceStudioStatus> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<import('./types').VoiceStudioStatus>('voicestudio_status', { baseUrl });
  }

  async synthesizeVoiceStudio(params: {
    baseUrl?: string;
    text: string;
    voice: string;
    speed?: number;
  }): Promise<Uint8Array> {
    const { invoke } = await import('@tauri-apps/api/core');
    const arr = await invoke<number[]>('voicestudio_synthesize', {
      baseUrl: params.baseUrl ?? 'http://127.0.0.1:3900',
      text: params.text,
      voice: params.voice,
      speed: params.speed ?? 1.0,
    });
    return new Uint8Array(arr);
  }

  async getGraphicsPrefs(): Promise<GraphicsPrefs> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<GraphicsPrefs>('get_graphics_prefs');
  }

  async setGraphicsPrefs(gpuMode: GpuMode): Promise<GraphicsPrefs> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<GraphicsPrefs>('set_graphics_prefs', { gpuMode });
  }

  async installUpdateAndRestart(
    downloadUrl: string,
    assetName: string,
    sha256: string | null,
    onProgress?: (percent: number) => void
  ): Promise<UpdateInstallResult> {
    const { invoke } = await import('@tauri-apps/api/core');
    const { listen } = await import('@tauri-apps/api/event');
    const unlisten = await listen<{ percent: number }>('update-download-progress', (ev) => {
      onProgress?.(ev.payload.percent);
    });
    try {
      return await invoke<UpdateInstallResult>('download_and_install_update', {
        downloadUrl,
        assetName,
        expectedSha256: sha256,
      });
    } finally {
      unlisten();
    }
  }

  async relaunchApp(): Promise<void> {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke<void>('relaunch_app');
  }

  async readTextFile(projectRoot: string, relativePath: string): Promise<string> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<string>('read_text_file', { projectRoot, relativePath });
  }

  async writeTextFile(projectRoot: string, relativePath: string, content: string): Promise<void> {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke<void>('write_text_file', { projectRoot, relativePath, content });
  }

  async listProjectFiles(projectRoot: string, subDir?: string): Promise<string[]> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<string[]>('list_project_files', { projectRoot, subDir: subDir ?? null });
  }

  async listDirectoryEntries(projectRoot: string, subDir?: string): Promise<DirectoryEntryInfo[]> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<DirectoryEntryInfo[]>('list_directory_entries', { projectRoot, subDir: subDir ?? null });
  }

  async revealInFileManager(path: string): Promise<void> {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke<void>('reveal_in_file_manager', { path });
  }

  async listProviderModels(provider: Exclude<AIProviderId, 'offline'>, baseUrl: string): Promise<string[]> {
    const { invoke } = await import('@tauri-apps/api/core');
    try {
      return await invoke<string[]>('list_provider_models', { provider, baseUrl });
    } catch {
      return [];
    }
  }

  async detectLocalEnvironment(): Promise<LocalEnvironmentInfo> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<LocalEnvironmentInfo>('detect_local_environment');
  }

  async importGithubCliToken(): Promise<boolean> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<boolean>('import_github_cli_token');
  }

  async startOpenRouterOAuth(): Promise<boolean> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<boolean>('start_openrouter_oauth');
  }

  async startGoogleOAuth(clientId: string, clientSecret?: string): Promise<boolean> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<boolean>('start_google_oauth', { clientId, clientSecret: clientSecret ?? null });
  }

  async refreshGoogleAccessToken(): Promise<boolean> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<boolean>('refresh_google_access_token');
  }

  async fetchWebPage(url: string): Promise<string> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<string>('fetch_web_page', { url });
  }

  async querySqliteReadonly(dbPath: string, sql: string): Promise<string> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<string>('query_sqlite_readonly', { dbPath, sql });
  }

  async openBrowserWindow(url: string, title?: string): Promise<void> {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke<void>('open_browser_window', { url, title: title ?? 'Graphite Browser' });
  }

  async openExternalUrl(url: string): Promise<void> {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke<void>('open_external_url', { url });
  }

  async listSystemFonts(): Promise<string[]> {
    const { invoke } = await import('@tauri-apps/api/core');
    try {
      return await invoke<string[]>('list_system_fonts');
    } catch {
      return [];
    }
  }

  async readHermesMemory(): Promise<{ userMd: string; memoryMd: string } | null> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<{ userMd: string; memoryMd: string } | null>('read_hermes_memory');
  }

  async appendHermesMemory(target: 'user' | 'memory', entry: string): Promise<boolean> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<boolean>('append_hermes_memory', { target, entry });
  }

  async streamCompletion(
    payload: AIRequestPayload,
    onChunk: (chunk: StreamChunk) => void,
    signal?: AbortSignal
  ): Promise<string> {
    const { invoke } = await import('@tauri-apps/api/core');
    const { listen } = await import('@tauri-apps/api/event');

    const streamId = `stream_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const unlisten = await listen<{
      streamId: string;
      delta: string;
      done: boolean;
      thinkingDelta?: string | null;
      activity?: string | null;
    }>('ai-stream-chunk', (event) => {
      if (event.payload.streamId !== streamId) return;
      if (signal?.aborted) return;
      onChunk({
        delta: event.payload.delta,
        done: event.payload.done,
        thinkingDelta: event.payload.thinkingDelta ?? undefined,
        activity: event.payload.activity ?? undefined,
      });
    });

    try {
      const result = await invoke<string>('stream_ai_completion', {
        payload: {
          ...payload,
          timeoutSec: payload.requestTimeoutSec ?? 180,
          streamId,
        },
      });
      return result;
    } finally {
      unlisten();
    }
  }

  async dispatchWebhook(request: WebhookDispatchRequest): Promise<WebhookDispatchResponse> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<WebhookDispatchResponse>('dispatch_webhook', { request });
  }

  async getSecret(keyName: string): Promise<string | null> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<string | null>('get_secret', { keyName });
  }

  async setSecret(keyName: string, value: string): Promise<void> {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke<void>('set_secret', { keyName, value });
  }

  /**
   * Runs code in the container sandbox. The frontend only sends a language and the code -
   * the image and the docker flags are chosen in Rust, so the UI cannot widen the sandbox.
   */
  /**
   * Files produced assets into the vault, which enforces its own rules: no folder is ever
   * overwritten, identical bytes are reported as a duplicate, and the ledger is append-only.
   */
  async fileAsset(request: FileAssetRequest): Promise<AssetRecord> {
    const { invoke } = await import('@tauri-apps/api/core');
    const raw = await invoke<{
      name: string;
      category: string;
      folder: string;
      filed_at: string;
      source: string;
      licence: string;
      tags: string[];
      note: string;
      files: { path: string; bytes: number; sha256: string }[];
      bytes_total: number;
      duplicate_of: string | null;
    }>('file_asset', {
      files: request.files,
      category: request.category ?? null,
      name: request.name ?? null,
      source: request.source ?? null,
      licence: request.licence ?? null,
      tags: request.tags ?? null,
      note: request.note ?? null,
    });
    return {
      name: raw.name,
      category: raw.category,
      folder: raw.folder,
      filedAt: raw.filed_at,
      source: raw.source,
      licence: raw.licence,
      tags: raw.tags,
      note: raw.note,
      files: raw.files,
      bytesTotal: raw.bytes_total,
      duplicateOf: raw.duplicate_of,
    };
  }

  /**
   * Drives oxybrush-cli. The Rust side writes every flag, so a node cannot smuggle one in,
   * and it measures triangle counts before and after so a decimate that barely cut cannot
   * report plain success.
   */
  async runSculptOp(request: SculptOpRequest): Promise<SculptOpResult> {
    const { invoke } = await import('@tauri-apps/api/core');
    const raw = await invoke<{
      op: string;
      input: string;
      outputs: string[];
      input_triangles: number | null;
      output_triangles: number | null;
      changed: boolean;
      effective_reduction_pct: number | null;
      shortfall: boolean;
      stdout: string;
      stderr: string;
      duration_ms: number;
      tool: string;
    }>('run_sculpt_op', {
      op: request.op,
      input: request.input,
      output: request.output ?? null,
      resolution: request.resolution ?? null,
      adaptivity: request.adaptivity ?? null,
      keep: request.keep ?? null,
      triangles: request.triangles ?? null,
      levels: request.levels ?? null,
      format: request.format ?? null,
      by: request.by ?? null,
      preserveVolume: request.preserveVolume ?? null,
    });
    return {
      op: raw.op,
      input: raw.input,
      outputs: raw.outputs,
      inputTriangles: raw.input_triangles,
      outputTriangles: raw.output_triangles,
      changed: raw.changed,
      effectiveReductionPct: raw.effective_reduction_pct,
      shortfall: raw.shortfall,
      stdout: raw.stdout,
      stderr: raw.stderr,
      durationMs: raw.duration_ms,
      tool: raw.tool,
    };
  }

  /**
   * Renders a page through Obscura. The Rust side owns the argument list and refuses private
   * hosts, so a node cannot point the renderer at the Agent Bridge or a local service.
   */
  async renderPage(request: PageRenderRequest): Promise<PageRenderResult> {
    const { invoke } = await import('@tauri-apps/api/core');
    const raw = await invoke<{
      url: string;
      mode: string;
      text: string | null;
      image_base64: string | null;
      image_path: string | null;
      image_bytes: number;
      duration_ms: number;
      renderer: string;
      truncated: boolean;
    }>('render_page', {
      url: request.url,
      mode: request.mode,
      expr: request.expr ?? null,
      waitMs: request.waitMs ?? null,
    });
    return {
      url: raw.url,
      mode: raw.mode,
      text: raw.text,
      imageBase64: raw.image_base64,
      imagePath: raw.image_path,
      imageBytes: raw.image_bytes,
      durationMs: raw.duration_ms,
      renderer: raw.renderer,
      truncated: raw.truncated,
    };
  }

  async runCode(request: CodeRunRequest): Promise<CodeRunResult> {
    const { invoke } = await import('@tauri-apps/api/core');
    const raw = await invoke<{
      stdout: string;
      stderr: string;
      exit_code: number;
      duration_ms: number;
      timed_out: boolean;
      image: string;
      language: string;
    }>('run_code', {
      language: request.language,
      code: request.code,
      timeoutMs: request.timeoutMs ?? null,
    });
    return {
      stdout: raw.stdout,
      stderr: raw.stderr,
      exitCode: raw.exit_code,
      durationMs: raw.duration_ms,
      timedOut: raw.timed_out,
      image: raw.image,
      language: raw.language,
    };
  }
}