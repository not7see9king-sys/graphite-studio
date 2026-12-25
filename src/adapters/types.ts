export type RuntimeTarget = 'desktop' | 'web';

export type AIProviderId =
  | 'offline'
  | 'ollama'
  | 'magnitude'
  | 'nous-portal'
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'kimi'
  | 'github-models'
  | 'openrouter'
  | 'huggingface'
  | 'openai-compatible'
  | 'hermes-cli'
  | 'claude-cli'
  | 'codex-cli'
  | 'opencode-cli';

export type ReasoningEffort = 'low' | 'medium' | 'high' | 'xhigh';

export interface StreamChunk {
  delta: string;
  done: boolean;
  thinkingDelta?: string;
  activity?: string;
}

export interface AIRequestPayload {
  provider: Exclude<AIProviderId, 'offline'>;
  baseUrl: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  temperature: number;
  effort?: ReasoningEffort;
  maxTokens?: number;
  requestTimeoutSec?: number;
  apiKeyRef?: string;
}

export interface WebhookDispatchRequest {
  url: string;
  method: 'GET' | 'POST' | 'PUT';
  headers: Record<string, string>;
  body?: string;
}

export interface WebhookDispatchResponse {
  status: number;
  body: string;
}

export interface LocalEnvironmentInfo {
  ollamaModels: string[];
  nousModels: string[];
  cliAvailable: {
    hermes: boolean;
    claude: boolean;
    codex: boolean;
    opencode: boolean;
    gh: boolean;
    llamaServer: boolean;
  };
  nousAuthenticated: boolean;
  githubAuthenticated: boolean;
  hermesMemoryAvailable: boolean;
  agentBridgeUrl: string | null;
}

export interface PickedLocalFile {
  name: string;
  path: string;
  bytes: Uint8Array;
}

export type GpuMode = 'auto' | 'gpu' | 'software';

export interface GraphicsPrefs {
  gpuMode: GpuMode;
  effectiveBackend: string;
  platform: string;
  restartRequired: boolean;
}

export interface SaveExportOptions {
  defaultFileName: string;
  content: string | Uint8Array;
  mimeType?: string;
  extensions?: string[];
  filterLabel?: string;
  startDir?: string | null;
}

export interface UpdateInstallResult {
  status: string;
  path?: string | null;
  willRestart: boolean;
  message: string;
}

export interface DirectoryEntryInfo {
  name: string;
  relPath: string;
  isDir: boolean;
  size: number;
}

export interface PlatformAdapter {
  readonly target: RuntimeTarget;

  openProjectFolder(): Promise<string | null>;
  pickFile(options?: { title?: string; extensions?: string[] }): Promise<PickedLocalFile | null>;
  saveFileAs(defaultFileName: string, content: string, startDir?: string | null): Promise<string | null>;
  saveExportFile(options: SaveExportOptions): Promise<string | null>;
  speakText(text: string, rate?: number): Promise<string>;
  stopSpeech(): Promise<void>;
  getGraphicsPrefs(): Promise<GraphicsPrefs>;
  setGraphicsPrefs(gpuMode: GpuMode): Promise<GraphicsPrefs>;
  installUpdateAndRestart(
    downloadUrl: string,
    assetName: string,
    sha256: string | null,
    onProgress?: (percent: number) => void
  ): Promise<UpdateInstallResult>;
  relaunchApp(): Promise<void>;
  readTextFile(projectRoot: string, relativePath: string): Promise<string>;
  writeTextFile(projectRoot: string, relativePath: string, content: string): Promise<void>;
  listProjectFiles(projectRoot: string, subDir?: string): Promise<string[]>;
  listDirectoryEntries(projectRoot: string, subDir?: string): Promise<DirectoryEntryInfo[]>;
  revealInFileManager(path: string): Promise<void>;

  streamCompletion(
    payload: AIRequestPayload,
    onChunk: (chunk: StreamChunk) => void,
    signal?: AbortSignal
  ): Promise<string>;

  listProviderModels(provider: Exclude<AIProviderId, 'offline'>, baseUrl: string): Promise<string[]>;
  detectLocalEnvironment(): Promise<LocalEnvironmentInfo>;
  importGithubCliToken(): Promise<boolean>;
  startOpenRouterOAuth(): Promise<boolean>;
  startGoogleOAuth(clientId: string, clientSecret?: string): Promise<boolean>;
  refreshGoogleAccessToken(): Promise<boolean>;
  fetchWebPage(url: string): Promise<string>;
  querySqliteReadonly(dbPath: string, sql: string): Promise<string>;
  openBrowserWindow(url: string, title?: string): Promise<void>;
  openExternalUrl(url: string): Promise<void>;
  listSystemFonts(): Promise<string[]>;

  readHermesMemory(): Promise<{ userMd: string; memoryMd: string } | null>;
  appendHermesMemory(target: 'user' | 'memory', entry: string): Promise<boolean>;

  dispatchWebhook(request: WebhookDispatchRequest): Promise<WebhookDispatchResponse>;

  getSecret(keyName: string): Promise<string | null>;
  setSecret(keyName: string, value: string): Promise<void>;
}