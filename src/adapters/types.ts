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

export interface VoiceStudioVoice {
  id: string;
  name: string;
  kind: 'profile' | 'builtin';
  description?: string | null;
}

export interface VoiceStudioStatus {
  available: boolean;
  version?: string | null;
  engine?: string | null;
  device?: string | null;
  baseUrl: string;
  voices: VoiceStudioVoice[];
}

export interface CodeRunRequest {
  language: 'javascript' | 'typescript' | 'python' | 'shell';
  code: string;
  timeoutMs?: number;
}

export interface CodeRunResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
  timedOut: boolean;
  image: string;
  language: string;
}

export type PageRenderMode = 'text' | 'html' | 'markdown' | 'links' | 'eval' | 'screenshot';

export interface PageRenderRequest {
  url: string;
  mode: PageRenderMode;
  expr?: string;
  waitMs?: number;
}

export interface PageRenderResult {
  url: string;
  mode: string;
  text: string | null;
  imageBase64: string | null;
  imagePath: string | null;
  imageBytes: number;
  durationMs: number;
  renderer: string;
  truncated: boolean;
}

export type SculptOp = 'info' | 'convert' | 'remesh' | 'decimate' | 'lod' | 'split';

export interface SculptOpRequest {
  op: SculptOp;
  input: string;
  output?: string;
  resolution?: number;
  adaptivity?: number;
  keep?: number;
  triangles?: number;
  levels?: number;
  format?: string;
  by?: string;
  preserveVolume?: boolean;
}

export interface SculptOpResult {
  op: string;
  input: string;
  outputs: string[];
  inputTriangles: number | null;
  outputTriangles: number | null;
  changed: boolean;
  effectiveReductionPct: number | null;
  shortfall: boolean;
  stdout: string;
  stderr: string;
  durationMs: number;
  tool: string;
}

export interface FileAssetRequest {
  files: string[];
  category?: string;
  name?: string;
  source?: string;
  licence?: string;
  tags?: string;
  note?: string;
}

export interface AssetRecord {
  name: string;
  category: string;
  folder: string;
  filedAt: string;
  source: string;
  licence: string;
  tags: string[];
  note: string;
  files: { path: string; bytes: number; sha256: string }[];
  bytesTotal: number;
  duplicateOf: string | null;
}

export interface PlatformAdapter {
  readonly target: RuntimeTarget;

  openProjectFolder(): Promise<string | null>;
  pickFile(options?: { title?: string; extensions?: string[] }): Promise<PickedLocalFile | null>;
  saveFileAs(defaultFileName: string, content: string, startDir?: string | null): Promise<string | null>;
  saveExportFile(options: SaveExportOptions): Promise<string | null>;
  speakText(text: string, rate?: number): Promise<string>;
  stopSpeech(): Promise<void>;
  sendOsNotification(title: string, body: string): Promise<boolean>;
  getVoiceStudioStatus(baseUrl?: string): Promise<VoiceStudioStatus>;
  synthesizeVoiceStudio(params: {
    baseUrl?: string;
    text: string;
    voice: string;
    speed?: number;
  }): Promise<Uint8Array>;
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

  /**
   * Optional: execute code in the local container sandbox. Only the desktop adapter has it;
   * the browser cannot run code and must say so rather than pretend.
   */
  runCode?(request: CodeRunRequest): Promise<CodeRunResult>;

  /**
   * Optional: render a page with a real JS engine (Obscura). Absent in the browser build and
   * when the binary is not installed - callers fall back to fetchWebPage for plain HTML.
   */
  renderPage?(request: PageRenderRequest): Promise<PageRenderResult>;

  /**
   * Optional: drive the OxyBrush CLI (remesh, decimate, LOD, split). Desktop only: a browser
   * has no local mesh files to operate on.
   */
  runSculptOp?(request: SculptOpRequest): Promise<SculptOpResult>;

  /**
   * Optional: copy produced files into the asset vault and record them in the ledger.
   */
  fileAsset?(request: FileAssetRequest): Promise<AssetRecord>;
}