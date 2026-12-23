import type {
  AIProviderId,
  AIRequestPayload,
  DirectoryEntryInfo,
  LocalEnvironmentInfo,
  PickedLocalFile,
  PlatformAdapter,
  StreamChunk,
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
    const { invoke } = await import('@tauri-apps/api/core');
    let chosenPath: string | null = null;
    try {
      const kdeSaved = await invoke<string | null>('save_native_file', {
        title: 'Save Graphite Studio Canvas',
        defaultName: defaultFileName,
        startDir: startDir ?? null,
      });
      if (kdeSaved !== null) {
        if (!kdeSaved.trim()) return null;
        chosenPath = kdeSaved;
      }
    } catch {
      // Fall through to Tauri save dialog
    }
    if (!chosenPath) {
      const { save } = await import('@tauri-apps/plugin-dialog');
      const res = await save({
        title: 'Save Graphite Studio Canvas',
        defaultPath: defaultFileName,
        filters: [
          { name: 'Graphite Project', extensions: ['graphite.json', 'json'] },
          { name: 'All Files', extensions: ['*'] },
        ],
      });
      chosenPath = typeof res === 'string' && res ? res : null;
    }
    if (!chosenPath) return null;
    await invoke<void>('write_absolute_file', { path: chosenPath, content });
    return chosenPath;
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
}
