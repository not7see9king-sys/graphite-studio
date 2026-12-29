import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCircle2, Clock, Cpu, ExternalLink, KeyRound, LogIn, RefreshCw, ShieldCheck, Terminal, Upload, Volume2, X } from 'lucide-react';
import { getPlatformAdapter, pickStudioFile } from '@/adapters';
import {
  DEFAULT_COMPANION_URL,
  loadCompanionConfig,
  probeCompanionBridge,
  saveCompanionConfig,
} from '@/adapters/companionClient';
import type { AIProviderId, ReasoningEffort } from '@/adapters/types';
import { EFFORT_LEVELS, PROVIDER_DEFAULTS } from '@/engine/modelRouter';
import {
  loadNotificationSettings,
  playStudioSound,
  requestDesktopNotificationPermission,
  saveNotificationSettings,
  sendDesktopNotification,
} from '@/engine/soundEngine';
import {
  formatVoiceLabel,
  loadVoiceStudioSettings,
  probeVoiceStudio,
  readAloudSmart,
  saveVoiceStudioSettings,
  stopReadAloudSmart,
  type VoiceStudioSettings,
} from '@/engine/voiceStudioClient';
import type { VoiceStudioStatus } from '@/adapters/types';
import { useStudioStore } from '@/store/useStudioStore';

const ALL_PROVIDER_KEYS = Object.keys(PROVIDER_DEFAULTS) as Array<Exclude<AIProviderId, 'offline'>>;

export function EngineSettingsModal() {
  const engineConfig = useStudioStore((s) => s.engineConfig);
  const localEnv = useStudioStore((s) => s.localEnv);
  const setEngineConfig = useStudioStore((s) => s.setEngineConfig);
  const refreshLocalEnvironment = useStudioStore((s) => s.refreshLocalEnvironment);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const showToast = useStudioStore((s) => s.showToast);

  const [provider, setProvider] = useState<AIProviderId>(engineConfig.provider);
  const [baseUrl, setBaseUrl] = useState(engineConfig.baseUrl);
  const [model, setModel] = useState(engineConfig.model);
  const [temperature, setTemperature] = useState(engineConfig.temperature);
  const [effort, setEffort] = useState<ReasoningEffort>(engineConfig.effort ?? 'medium');
  const [requestTimeoutSec, setRequestTimeoutSec] = useState<number>(engineConfig.requestTimeoutSec ?? 180);
  const [notifSettings, setNotifSettings] = useState(() => loadNotificationSettings());
  const [voiceSettings, setVoiceSettings] = useState<VoiceStudioSettings>(() => loadVoiceStudioSettings());
  const [vsStatus, setVsStatus] = useState<VoiceStudioStatus | null>(null);
  const [vsChecking, setVsChecking] = useState(false);
  const [vsTesting, setVsTesting] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [hasStoredKey, setHasStoredKey] = useState(false);
  const [discoveredModels, setDiscoveredModels] = useState<string[]>([]);
  const [discovering, setDiscovering] = useState(false);
  const [oauthBusy, setOauthBusy] = useState(false);
  const [googleClientId, setGoogleClientId] = useState('');
  const [googleClientSecret, setGoogleClientSecret] = useState('');
  const [hasGoogleToken, setHasGoogleToken] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [companionUrl, setCompanionUrl] = useState(() => loadCompanionConfig().url);
  const [companionToken, setCompanionToken] = useState(() => loadCompanionConfig().token);
  const [companionStatus, setCompanionStatus] = useState<{
    reachable: boolean;
    authenticated: boolean;
    version?: string;
    error?: string;
  } | null>(null);
  const [companionBusy, setCompanionBusy] = useState(false);
  const googleJsonRef = useRef<HTMLInputElement | null>(null);

  const adapter = getPlatformAdapter();
  const activeSpec = provider === 'offline' ? null : PROVIDER_DEFAULTS[provider];
  const activeKeyRef = activeSpec?.apiKeyRef ?? '';

  useEffect(() => {
    void refreshLocalEnvironment();
    void adapter.getSecret('google_access_token').then((tok) => setHasGoogleToken(Boolean(tok && tok.trim())));
    void probeVoiceStudio(voiceSettings.baseUrl).then(setVsStatus).catch(() => {});
    if (adapter.target === 'web') {
      void probeCompanionBridge().then(setCompanionStatus).catch(() => {});
    }
  }, [refreshLocalEnvironment, adapter, voiceSettings.baseUrl]);

  const handleConnectCompanionBridge = async () => {
    setCompanionBusy(true);
    try {
      const cfg = { url: companionUrl.trim() || DEFAULT_COMPANION_URL, token: companionToken.trim() };
      saveCompanionConfig(cfg);
      const res = await probeCompanionBridge(cfg);
      setCompanionStatus(res);
      if (res.authenticated) {
        await refreshLocalEnvironment();
        const cliCount = res.env
          ? Object.values(res.env.cliAvailable).filter(Boolean).length
          : 0;
        const ollamaCount = res.env?.ollamaModels.length ?? 0;
        showToast(
          `Connected Local Companion Bridge v${res.version ?? '1.0'} (${cliCount} local CLI${cliCount === 1 ? '' : 's'}, ${ollamaCount} Ollama models${res.env?.nousAuthenticated ? ', Nous OAuth active' : ''}).`
        );
      } else {
        showToast(res.error || 'Could not authenticate with Local Companion Bridge.');
      }
    } finally {
      setCompanionBusy(false);
    }
  };

  const handleRefreshVoiceStudio = async (urlOverride?: string) => {
    setVsChecking(true);
    try {
      const st = await probeVoiceStudio(urlOverride ?? voiceSettings.baseUrl);
      setVsStatus(st);
      if (st.available) {
        showToast(
          `VoiceStudio connected (${st.engine ?? 'TTS'}, ${st.voices.length} voice${st.voices.length === 1 ? '' : 's'}).`
        );
      } else {
        showToast(`VoiceStudio not detected at ${urlOverride ?? voiceSettings.baseUrl} (Read Aloud will fall back to OS speech).`);
      }
    } finally {
      setVsChecking(false);
    }
  };

  const handleTestVoiceStudio = async () => {
    if (vsTesting) {
      await stopReadAloudSmart();
      setVsTesting(false);
      return;
    }
    saveVoiceStudioSettings(voiceSettings);
    setVsTesting(true);
    try {
      const { engine } = await readAloudSmart('Graphite Studio connected to VoiceStudio. Ready to read your manuscript aloud.', {
        voiceOverride: voiceSettings.voice,
        speedOverride: voiceSettings.speed,
        onStatus: (msg) => showToast(msg),
        onFinish: () => setVsTesting(false),
        onError: (msg) => {
          setVsTesting(false);
          showToast(msg);
        },
      });
      if (!engine.startsWith('VoiceStudio')) {
        setVsTesting(false);
        showToast(`VoiceStudio unavailable - played test via ${engine}.`);
      }
    } catch (err) {
      setVsTesting(false);
      showToast(err instanceof Error ? err.message : 'Voice test failed.');
    }
  };

  const handleLoadGoogleClientJson = (file: File | undefined) => {
    if (!file) return;
    void file.text().then((raw) => {
      try {
        const parsed = JSON.parse(raw) as {
          installed?: { client_id?: string; client_secret?: string };
          web?: { client_id?: string; client_secret?: string };
        };
        const cfg = parsed.installed ?? parsed.web;
        if (cfg?.client_id) {
          setGoogleClientId(cfg.client_id);
          if (cfg.client_secret) setGoogleClientSecret(cfg.client_secret);
          showToast('Loaded Google OAuth Client ID from JSON.');
        } else {
          showToast('Could not find installed.client_id in that JSON file.');
        }
      } catch {
        showToast('Invalid Google client_secret.json file.');
      }
    });
  };

  const handleGoogleOAuth = async () => {
    setGoogleBusy(true);
    try {
      const ok = await adapter.startGoogleOAuth(googleClientId, googleClientSecret || undefined);
      if (ok) {
        setHasGoogleToken(true);
        showToast('Connected Google Workspace (Drive, Docs, Gmail) via OAuth PKCE.');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Google Workspace sign-in failed.');
    } finally {
      setGoogleBusy(false);
    }
  };

  useEffect(() => {
    let active = true;
    if (!activeKeyRef) {
      setHasStoredKey(false);
      return;
    }
    void adapter.getSecret(activeKeyRef).then((val) => {
      if (active) setHasStoredKey(Boolean(val && val.trim()));
    });
    return () => {
      active = false;
    };
  }, [activeKeyRef, adapter]);

  const handleRefreshModels = async (prov: AIProviderId = provider, url: string = baseUrl) => {
    if (prov === 'offline') return;
    setDiscovering(true);
    try {
      const models = await adapter.listProviderModels(prov, url);
      setDiscoveredModels(models);
      if (models.length > 0 && !models.includes(model)) {
        const preferred =
          models.find((m) => /qwen4/i.test(m)) ??
          models.find((m) => /qwen3\.5/i.test(m)) ??
          models.find((m) => /qwen3|qwen2\.5:14b/i.test(m)) ??
          models[0];
        if (preferred) setModel(preferred);
      }
    } finally {
      setDiscovering(false);
    }
  };

  useEffect(() => {
    if (provider === 'ollama' && localEnv?.ollamaModels?.length) {
      setDiscoveredModels(localEnv.ollamaModels);
    } else if (provider === 'nous-portal') {
      const merged = Array.from(
        new Set([...(localEnv?.nousModels ?? []), ...PROVIDER_DEFAULTS['nous-portal'].suggestedModels])
      );
      setDiscoveredModels(merged);
    } else if (provider !== 'offline') {
      setDiscoveredModels(PROVIDER_DEFAULTS[provider].suggestedModels);
    }
  }, [provider, localEnv]);

  const handleSelectProvider = (next: AIProviderId) => {
    setProvider(next);
    setApiKeyInput('');
    if (next !== 'offline') {
      const defaults = PROVIDER_DEFAULTS[next];
      setBaseUrl(defaults.baseUrl);
      if (next === 'ollama' && localEnv?.ollamaModels?.length) {
        const preferred =
          localEnv.ollamaModels.find((m) => /qwen4/i.test(m)) ??
          localEnv.ollamaModels.find((m) => /qwen3\.5/i.test(m)) ??
          localEnv.ollamaModels.find((m) => /qwen3|qwen2\.5:14b/i.test(m)) ??
          localEnv.ollamaModels[0];
        setModel(preferred || defaults.defaultModel);
      } else if (next === 'nous-portal' && localEnv?.nousModels?.length) {
        setModel(localEnv.nousModels[0]);
      } else {
        setModel(defaults.defaultModel);
      }
    }
  };

  const handleOpenRouterOAuth = async () => {
    setOauthBusy(true);
    try {
      const ok = await adapter.startOpenRouterOAuth();
      if (ok) {
        setHasStoredKey(true);
        showToast('Signed in with OpenRouter via OAuth PKCE.');
        void handleRefreshModels('openrouter', PROVIDER_DEFAULTS.openrouter.baseUrl);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'OpenRouter OAuth sign-in failed.');
    } finally {
      setOauthBusy(false);
    }
  };

  const handleImportGithubCli = async () => {
    try {
      const ok = await adapter.importGithubCliToken();
      if (ok) {
        setHasStoredKey(true);
        showToast('Imported GitHub token from local `gh auth login` session.');
      } else {
        showToast('Run `gh auth login` in your terminal first, then click Import again.');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to import GitHub CLI token.');
    }
  };

  const handleSave = async () => {
    if (activeKeyRef && apiKeyInput.trim()) {
      await adapter.setSecret(activeKeyRef, apiKeyInput.trim());
    }
    setEngineConfig({
      provider,
      baseUrl: baseUrl.trim(),
      model: model.trim(),
      temperature,
      effort,
      requestTimeoutSec: Math.max(15, Math.min(1200, Number(requestTimeoutSec) || 180)),
      apiKeyRef: activeKeyRef,
    });
    saveNotificationSettings(notifSettings);
    saveVoiceStudioSettings(voiceSettings);
    setActiveModal(null);
    showToast(
      provider === 'offline'
        ? 'Engine set to Offline Zero-AI Mode.'
        : `Engine set to ${PROVIDER_DEFAULTS[provider].shortLabel} (${model.trim() || 'default'}, ${effort} effort).`
    );
  };

  const handleClearKey = async () => {
    if (!activeKeyRef) return;
    await adapter.setSecret(activeKeyRef, '');
    setApiKeyInput('');
    setHasStoredKey(false);
    showToast('Stored API key cleared.');
  };

  const cliReady = (p: AIProviderId): boolean | null => {
    if (!localEnv) return null;
    if (p === 'hermes-cli') return localEnv.cliAvailable.hermes;
    if (p === 'claude-cli') return localEnv.cliAvailable.claude;
    if (p === 'codex-cli') return localEnv.cliAvailable.codex;
    if (p === 'opencode-cli') return localEnv.cliAvailable.opencode;
    return null;
  };

  const localProviders = ALL_PROVIDER_KEYS.filter((k) => PROVIDER_DEFAULTS[k].category === 'local');
  const oauthProviders = ALL_PROVIDER_KEYS.filter((k) => PROVIDER_DEFAULTS[k].category === 'oauth');
  const cliProviders = ALL_PROVIDER_KEYS.filter((k) => PROVIDER_DEFAULTS[k].category === 'subscription-cli');
  const apiProviders = ALL_PROVIDER_KEYS.filter((k) => PROVIDER_DEFAULTS[k].category === 'api');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Cpu className="h-5 w-5 text-sky-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                AI Engine, Local LLMs &amp; Subscription Sign-Ins
              </h2>
              <p className="text-xs text-slate-400">
                Runtime: {adapter.target === 'desktop' ? 'Tauri Desktop (CORS-free Rust Proxy + CLI Bridges)' : 'Browser Web Adapter'}
                {localEnv?.agentBridgeUrl ? ` - Agent Bridge: ${localEnv.agentBridgeUrl}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="Close engine settings"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Group 1: Offline & Local LLMs */}
          <div>
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
              Offline &amp; Local LLMs (Qwen4 / Ollama / llama-server)
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => handleSelectProvider('offline')}
                className={`rounded-xl border p-3 text-left transition-colors ${
                  provider === 'offline'
                    ? 'border-emerald-400 bg-emerald-500/15'
                    : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                }`}
              >
                <div className="text-xs font-semibold text-slate-100">Offline Zero-AI</div>
                <div className="mt-0.5 text-[11px] text-slate-400">100% deterministic local engine</div>
              </button>

              {localProviders.map((pk) => {
                const spec = PROVIDER_DEFAULTS[pk];
                return (
                  <button
                    key={pk}
                    type="button"
                    onClick={() => handleSelectProvider(pk)}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      provider === pk
                        ? 'border-sky-400 bg-sky-500/15'
                        : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-slate-100">{spec.shortLabel}</span>
                      {pk === 'ollama' && localEnv?.ollamaModels?.length ? (
                        <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-300">
                          {localEnv.ollamaModels.length} local
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">{spec.label}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Group 2: In-App OAuth & Subscription Account Sign-Ins */}
          <div>
            <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-sky-300">
              <LogIn className="h-3.5 w-3.5" />
              In-App OAuth &amp; Account Sign-Ins (Nous Portal, OpenRouter PKCE, GitHub)
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {oauthProviders.map((pk) => {
                const spec = PROVIDER_DEFAULTS[pk];
                const isAuthed =
                  (pk === 'nous-portal' && localEnv?.nousAuthenticated) ||
                  (pk === 'github-models' && localEnv?.githubAuthenticated);
                return (
                  <button
                    key={pk}
                    type="button"
                    onClick={() => handleSelectProvider(pk)}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      provider === pk
                        ? 'border-sky-400 bg-sky-500/15'
                        : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-slate-100">{spec.shortLabel}</span>
                      {isAuthed && (
                        <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300">
                          Signed In
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 truncate text-[10px] text-slate-400">{spec.label}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Group 3: Existing Paid Subscription Bridges */}
          <div>
            <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
              <Terminal className="h-3.5 w-3.5" />
              Subscription CLI Bridges (Desktop or Web via Local Companion Bridge)
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {cliProviders.map((pk) => {
                const spec = PROVIDER_DEFAULTS[pk];
                const detected = cliReady(pk);
                return (
                  <button
                    key={pk}
                    type="button"
                    onClick={() => handleSelectProvider(pk)}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      provider === pk
                        ? 'border-indigo-400 bg-indigo-500/15'
                        : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-slate-100">{spec.shortLabel}</span>
                      {detected !== null && (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                            detected
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-slate-800 text-slate-500'
                          }`}
                        >
                          {detected ? 'Detected' : 'Not found'}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-[10px] text-slate-400">{spec.baseUrl}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Group 4: Cloud API Keys */}
          <div>
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
              Cloud API Keys (ChatGPT, Claude, Gemini, Kimi, Hugging Face)
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {apiProviders.map((pk) => {
                const spec = PROVIDER_DEFAULTS[pk];
                return (
                  <button
                    key={pk}
                    type="button"
                    onClick={() => handleSelectProvider(pk)}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      provider === pk
                        ? 'border-amber-400 bg-amber-500/15'
                        : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-100">{spec.shortLabel}</div>
                    <div className="mt-0.5 truncate text-[10px] text-slate-400">{spec.defaultModel}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Provider Configuration Panel */}
          {provider === 'offline' ? (
            <div className="flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-100">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              <div>
                <div className="font-semibold">Zero-AI Offline Mode Active</div>
                <p className="mt-1 leading-relaxed text-emerald-200/80">
                  All context nodes, Voice DNA rhythm analysis, Zero-AI Slop Gate, Guided Chat Skills, and Zen Focus Editor run locally with zero external network calls.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              {activeSpec && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-300">{activeSpec.authHint}</p>
                  {activeSpec.signInUrl && (
                    <button
                      type="button"
                      onClick={() => void adapter.openExternalUrl(activeSpec.signInUrl!)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-sky-300 hover:border-sky-500/50 hover:bg-slate-800"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Open Portal
                    </button>
                  )}
                </div>
              )}

              {/* Provider-specific 1-Click OAuth & Web Sign-In Banners */}
              {provider === 'ollama' && adapter.target === 'web' && !(localEnv?.ollamaModels?.length) && (
                <div className="space-y-1.5 rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
                  <div className="font-semibold">Connecting Browser Web App to Local Ollama</div>
                  <p className="text-[11px] leading-relaxed text-amber-100/90">
                    Ollama blocks browser origins by default (`403 Forbidden`). Start Ollama with{' '}
                    <code className="rounded bg-slate-950 px-1 py-0.5 font-mono text-amber-200">
                      OLLAMA_ORIGINS=&quot;{typeof window !== 'undefined' ? window.location.origin : 'https://sudobot.work'},http://localhost:*&quot;
                    </code>{' '}
                    then click <strong>Refresh Models</strong>.
                  </p>
                </div>
              )}

              {provider === 'nous-portal' && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2 text-sky-100">
                    <CheckCircle2 className={`h-4 w-4 shrink-0 ${localEnv?.nousAuthenticated || hasStoredKey ? 'text-emerald-400' : 'text-slate-500'}`} />
                    {localEnv?.nousAuthenticated ? (
                      <span>
                        Nous Portal OAuth active{adapter.target === 'web' ? ' via Local Companion Bridge (Hermes login)' : ''} - ready with zero API key.
                      </span>
                    ) : hasStoredKey ? (
                      <span>Nous Portal API key saved (streams directly from browser).</span>
                    ) : adapter.target === 'desktop' ? (
                      <span>Run `hermes login` for Nous Portal OAuth, or paste a Nous Portal API key below.</span>
                    ) : (
                      <span>
                        Paste a Nous Portal API key below, OR connect the Local Companion Bridge below to reuse your existing `hermes login` OAuth session with no API key.
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void adapter.openExternalUrl('https://portal.nousresearch.com/api-keys')}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sky-400/40 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-sky-200 hover:bg-slate-800"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Get Nous Key
                    </button>
                    <button
                      type="button"
                      disabled={discovering}
                      onClick={() => {
                        void (async () => {
                          if (apiKeyInput.trim()) {
                            await adapter.setSecret('nous_api_key', apiKeyInput.trim());
                            setHasStoredKey(true);
                          }
                          await handleRefreshModels('nous-portal', baseUrl);
                          await refreshLocalEnvironment();
                        })();
                      }}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3 w-3 ${discovering ? 'animate-spin' : ''}`} />
                      Verify &amp; Load Models
                    </button>
                  </div>
                </div>
              )}

              {provider === 'github-models' && adapter.target === 'web' && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs">
                  <span className="text-emerald-100">
                    Create a free GitHub Personal Access Token (`models:read`), paste it below, and click Verify.
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void adapter.openExternalUrl(
                          'https://github.com/settings/tokens/new?description=Graphite+Studio+Models&scopes=read:user'
                        )
                      }
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-400/40 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-slate-800"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Create GitHub Token
                    </button>
                    <button
                      type="button"
                      disabled={discovering}
                      onClick={() => {
                        void (async () => {
                          if (apiKeyInput.trim()) {
                            await adapter.setSecret('github_token', apiKeyInput.trim());
                            setHasStoredKey(true);
                          }
                          await refreshLocalEnvironment();
                          showToast('GitHub Models token saved.');
                        })();
                      }}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                    >
                      Save Token
                    </button>
                  </div>
                </div>
              )}

              {provider === 'kimi' && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs">
                  <span className="text-amber-100">
                    Kimi signs in with a Moonshot API key: create one in the Kimi console, paste it as the API key
                    below, then verify it here to load the live model list.
                  </span>
                  <button
                    type="button"
                    disabled={discovering}
                    onClick={() => void handleRefreshModels('kimi', baseUrl)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${discovering ? 'animate-spin' : ''}`} />
                    {discovering ? 'Verifying...' : 'Verify Key and Load Models'}
                  </button>
                </div>
              )}

              {provider === 'openrouter' && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs">
                  <span className="text-sky-100">
                    Sign in directly via OpenRouter OAuth 2.0 PKCE (opens browser and saves your scoped key automatically).
                  </span>
                  <button
                    type="button"
                    disabled={oauthBusy}
                    onClick={() => void handleOpenRouterOAuth()}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    {oauthBusy ? 'Waiting for browser...' : 'Sign In with OpenRouter (OAuth PKCE)'}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {activeSpec?.category !== 'subscription-cli' && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-300">Base Endpoint URL</label>
                    <input
                      type="text"
                      value={baseUrl}
                      onChange={(e) => setBaseUrl(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-300">Model ID</label>
                    {/* Only providers whose adapters implement GET /models get a refresh control. */}
                    {activeSpec &&
                      activeSpec.category !== 'subscription-cli' &&
                      provider !== 'gemini' &&
                      provider !== 'anthropic' && (
                      <button
                        type="button"
                        onClick={() => void handleRefreshModels(provider, baseUrl)}
                        className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300"
                      >
                        <RefreshCw className={`h-3 w-3 ${discovering ? 'animate-spin' : ''}`} />
                        Refresh Models
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    list="engine-model-suggestions"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="Type or select model (e.g. nousresearch/hermes-4-70b)"
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                  <datalist id="engine-model-suggestions">
                    {discoveredModels.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </div>
              </div>

              {/* Quick clickable chips for local Ollama, Nous Portal, OpenRouter and Kimi models */}
              {(provider === 'ollama' ||
                provider === 'nous-portal' ||
                provider === 'openrouter' ||
                provider === 'kimi') &&
                discoveredModels.length > 0 && (
                  <div>
                    <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      {provider === 'ollama'
                        ? 'Installed Ollama Models (click to select)'
                        : provider === 'nous-portal'
                        ? 'Nous Portal Models (click to select)'
                        : 'OpenRouter Models (click to select)'}
                    </div>
                    <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                      {discoveredModels.slice(0, 24).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setModel(m)}
                          className={`rounded-md border px-2 py-1 text-[11px] font-mono ${
                            model === m
                              ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                              : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

              {/* Effort & Temperature */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">Reasoning Effort</label>
                  <div className="flex gap-1.5">
                    {EFFORT_LEVELS.map((ef) => (
                      <button
                        key={ef.id}
                        type="button"
                        onClick={() => setEffort(ef.id)}
                        className={`flex-1 rounded-lg border py-1.5 text-xs font-medium ${
                          effort === ef.id
                            ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                        }`}
                        title={ef.hint}
                      >
                        {ef.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <label className="font-medium text-slate-300">Default Temperature</label>
                    <span className="font-mono text-sky-300">{temperature.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.05}
                    value={temperature}
                    onChange={(e) => setTemperature(Number(e.target.value))}
                    className="w-full accent-sky-400"
                  />
                </div>
              </div>

              {/* Secret / Token Sign-in */}
              {activeKeyRef && (
                <div>
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300">
                      <KeyRound className="h-3.5 w-3.5 text-amber-400" />
                      API Key / Token ({activeKeyRef})
                    </label>
                    <div className="flex items-center gap-2">
                      {provider === 'github-models' && adapter.target === 'desktop' && (
                        <button
                          type="button"
                          onClick={() => void handleImportGithubCli()}
                          className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25"
                        >
                          Sign in via `gh auth token`
                        </button>
                      )}
                      {hasStoredKey && (
                        <span className="flex items-center gap-2 text-[11px] text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Saved locally
                          <button
                            type="button"
                            onClick={() => void handleClearKey()}
                            className="text-rose-400 underline hover:text-rose-300"
                          >
                            Clear
                          </button>
                        </span>
                      )}
                    </div>
                  </div>
                  <input
                    type="password"
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder={hasStoredKey ? 'Enter new key to replace stored secret...' : 'Paste provider API key or token...'}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Stored locally via PlatformAdapter secrets and strictly excluded from exported `.graphite.json` graphs.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Local Companion Bridge (Web -> Local CLIs, Hermes Nous OAuth, Ollama, VoiceStudio) */}
          {adapter.target === 'web' && (
            <div className="space-y-2.5 rounded-xl border border-indigo-500/35 bg-indigo-950/20 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 font-semibold text-indigo-100">
                    <Terminal className="h-4 w-4 text-indigo-400" />
                    Local Companion Bridge (`graphite-bridge`) - CLI Subscriptions, Hermes Nous OAuth &amp; Ollama
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-300">
                    Run <code className="rounded bg-slate-950 px-1.5 py-0.5 font-mono text-indigo-200">npm run bridge</code> on your PC, then paste the printed token below to unlock `hermes-cli`, `claude-cli`, `codex-cli`, `opencode-cli`, Nous Portal OAuth, Hermes memory, VoiceStudio, and CORS-free Ollama right inside the browser.
                  </p>
                </div>
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                    companionStatus?.authenticated
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : companionStatus?.reachable
                      ? 'bg-amber-500/20 text-amber-200'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {companionStatus?.authenticated
                    ? `Connected v${companionStatus.version ?? '1.0'}`
                    : companionStatus?.reachable
                    ? 'Token Needed'
                    : 'Not Connected'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  value={companionUrl}
                  onChange={(e) => setCompanionUrl(e.target.value)}
                  placeholder="http://127.0.0.1:47391"
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
                />
                <input
                  type="password"
                  value={companionToken}
                  onChange={(e) => setCompanionToken(e.target.value)}
                  placeholder="Paste companion_token from terminal..."
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
                />
                <button
                  type="button"
                  disabled={companionBusy}
                  onClick={() => void handleConnectCompanionBridge()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-400 disabled:opacity-40"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${companionBusy ? 'animate-spin' : ''}`} />
                  {companionBusy ? 'Connecting...' : 'Connect & Detect CLIs'}
                </button>
              </div>
              {companionStatus && !companionStatus.authenticated && companionStatus.error && (
                <p className="text-[11px] text-amber-200/85">{companionStatus.error}</p>
              )}
            </div>
          )}

          {/* Google Workspace OAuth 2.0 PKCE Connector */}
          <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-slate-100">
                  Google Workspace Connector (Drive / Docs / Gmail - OAuth 2.0 PKCE)
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {adapter.target === 'desktop'
                    ? 'Load your Google Cloud Desktop `client_secret_*.json` (or paste Client ID) to authorise the Google Workspace node.'
                    : `Load your Google Cloud Web OAuth Client ID (with authorised redirect URI ${typeof window !== 'undefined' ? window.location.origin + window.location.pathname : 'https://sudobot.work/graphite/'}) to connect Drive, Docs, Gmail & Calendar directly in the browser.`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {hasGoogleToken && (
                  <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    Google Connected
                  </span>
                )}
                <button
                  type="button"
                  onClick={() =>
                    void pickStudioFile(
                      { title: 'Load Google client_secret.json', extensions: ['json'] },
                      googleJsonRef.current,
                      (file) => handleLoadGoogleClientJson(file)
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
                >
                  <Upload className="h-3 w-3" />
                  Load client_secret.json
                </button>
                <input
                  ref={googleJsonRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    handleLoadGoogleClientJson(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                type="text"
                value={googleClientId}
                onChange={(e) => setGoogleClientId(e.target.value)}
                placeholder="Google Desktop OAuth Client ID..."
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
              />
              <input
                type="password"
                value={googleClientSecret}
                onChange={(e) => setGoogleClientSecret(e.target.value)}
                placeholder="Client Secret (optional)..."
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
              />
              <button
                type="button"
                disabled={googleBusy || !googleClientId.trim()}
                onClick={() => void handleGoogleOAuth()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
              >
                <LogIn className="h-3.5 w-3.5" />
                {googleBusy ? 'Waiting for Google...' : 'Sign In with Google'}
              </button>
            </div>
          </div>

          {/* Request Timeout & Studio Notification Sounds */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-100">
                  <Clock className="h-3.5 w-3.5 text-sky-400" />
                  Request Timeout ({requestTimeoutSec}s)
                </span>
                <span className="text-[10px] text-slate-400">15s - 900s</span>
              </div>
              <input
                type="range"
                min={30}
                max={900}
                step={15}
                value={requestTimeoutSec}
                onChange={(e) => setRequestTimeoutSec(Number(e.target.value))}
                className="w-full accent-sky-400"
              />
              <p className="text-[11px] text-slate-400">
                Raise to `300s-600s` for large local models (12B-35B) running long Surgical Rewrites or high-effort thinking.
              </p>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-100">
                  <Bell className="h-3.5 w-3.5 text-amber-400" />
                  Notifications &amp; Chimes
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      saveNotificationSettings(notifSettings);
                      playStudioSound('complete', true);
                    }}
                    className="inline-flex items-center gap-1 rounded border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-[10px] font-medium text-sky-200 hover:bg-sky-500/25"
                  >
                    <Volume2 className="h-3 w-3" />
                    Test Sound
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void requestDesktopNotificationPermission().then((granted) => {
                        if (granted) {
                          const next = { ...notifSettings, desktopNotifications: true };
                          setNotifSettings(next);
                          saveNotificationSettings(next);
                          if (adapter.target !== 'desktop') {
                            sendDesktopNotification('Graphite Studio', 'Desktop notifications are working.', true);
                          }
                          showToast('Sent native OS test notification.');
                        } else {
                          showToast('OS notifications are blocked by your browser or desktop environment.');
                        }
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-200 hover:bg-amber-500/25"
                  >
                    <Bell className="h-3 w-3" />
                    Test Notification
                  </button>
                </div>
              </div>
              <label className="flex items-center gap-2 text-[11px] text-slate-300">
                <input
                  type="checkbox"
                  checked={notifSettings.soundEnabled}
                  onChange={(e) => setNotifSettings((prev) => ({ ...prev, soundEnabled: e.target.checked }))}
                  className="accent-sky-400"
                />
                Play acoustic chimes on pipeline complete &amp; alerts
              </label>
              <label className="flex items-center gap-2 text-[11px] text-slate-300">
                <input
                  type="checkbox"
                  checked={notifSettings.desktopNotifications}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    if (checked) {
                      void requestDesktopNotificationPermission().then((granted) => {
                        const next = { ...notifSettings, desktopNotifications: granted };
                        setNotifSettings(next);
                        saveNotificationSettings(next);
                        if (granted) {
                          showToast('Native OS desktop notifications enabled.');
                        } else {
                          showToast('OS notification permission was not granted.');
                        }
                      });
                    } else {
                      const next = { ...notifSettings, desktopNotifications: false };
                      setNotifSettings(next);
                      saveNotificationSettings(next);
                    }
                  }}
                  className="accent-sky-400"
                />
                Enable native OS desktop notifications {adapter.target === 'desktop' ? '(notify-send / OS native)' : '(Browser Notification API)'}
              </label>
            </div>
          </div>

          {/* VoiceStudio Local TTS Bridge (Read Aloud) */}
          <div className="rounded-xl border border-emerald-500/25 bg-slate-950/75 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Volume2 className="h-4 w-4 text-emerald-400" />
                <span className="font-semibold text-slate-100">Read Aloud Engine - VoiceStudio Local TTS</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    vsStatus?.available
                      ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'border border-slate-700 bg-slate-800 text-slate-400'
                  }`}
                >
                  {vsStatus?.available
                    ? `Connected · v${vsStatus.version ?? '?'} (${vsStatus.engine ?? 'TTS'})`
                    : 'Not running (OS speech fallback)'}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleRefreshVoiceStudio()}
                  disabled={vsChecking}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
                >
                  <RefreshCw className={`h-3 w-3 ${vsChecking ? 'animate-spin' : ''}`} />
                  Refresh Voices
                </button>
                <button
                  type="button"
                  onClick={() => void handleTestVoiceStudio()}
                  className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25"
                >
                  <Volume2 className="h-3 w-3" />
                  {vsTesting ? 'Stop Test' : 'Test Voice'}
                </button>
              </div>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-400">VoiceStudio URL</label>
                <input
                  type="text"
                  value={voiceSettings.baseUrl}
                  onChange={(e) => setVoiceSettings((prev) => ({ ...prev, baseUrl: e.target.value }))}
                  placeholder="http://127.0.0.1:3900"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-[11px] text-slate-100 outline-none focus:border-emerald-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-400">
                  Voice / Cloned Profile ({vsStatus?.voices.length ?? 0})
                </label>
                <select
                  value={voiceSettings.voice}
                  onChange={(e) => setVoiceSettings((prev) => ({ ...prev, voice: e.target.value }))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] text-slate-100 outline-none focus:border-emerald-400"
                >
                  {vsStatus?.voices.length ? (
                    vsStatus.voices.map((v) => (
                      <option key={v.id} value={v.id}>
                        {formatVoiceLabel(v)}
                      </option>
                    ))
                  ) : (
                    <option value="default">Active Engine Default</option>
                  )}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-400">
                  Speed ({voiceSettings.speed.toFixed(2)}x)
                </label>
                <input
                  type="range"
                  min={0.65}
                  max={1.6}
                  step={0.05}
                  value={voiceSettings.speed}
                  onChange={(e) => setVoiceSettings((prev) => ({ ...prev, speed: Number(e.target.value) }))}
                  className="mt-1.5 w-full accent-emerald-400"
                />
              </div>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <label className="inline-flex items-center gap-2 text-slate-300">
                <input
                  type="checkbox"
                  checked={voiceSettings.enabled}
                  onChange={(e) => setVoiceSettings((prev) => ({ ...prev, enabled: e.target.checked }))}
                  className="accent-emerald-400"
                />
                Use VoiceStudio for Zen Editor Read Aloud (falls back to OS speech when closed)
              </label>
              <span className="text-[10px] text-slate-500">
                Connects via local HTTP <code className="text-slate-300">/v1/audio/speech</code> (MCP stays free for AI agents)
              </span>
            </div>
          </div>

          {/* External Agent Interoperability Info */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-[11px] text-slate-400">
            <div className="font-semibold text-slate-200">
              Agent Interoperability (Antigravity, Claude Code, OpenCode, Hermes Agent)
            </div>
            <p className="mt-1 leading-relaxed">
              On Desktop, Graphite Studio exposes a localhost-only JSON bridge at{' '}
              <code className="text-sky-300">http://127.0.0.1:1429</code> (<code className="text-slate-300">GET /state</code>,{' '}
              <code className="text-slate-300">POST /action</code>) plus the terminal CLI{' '}
              <code className="text-sky-300">npm run cli -- --help</code> so external agents can drive the live canvas, Zero-AI Slop Gate, Chat Architect, and Hermes memory with zero lost functionality.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-800 bg-slate-950/60 px-6 py-3.5">
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            className="rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
          >
            Save Engine Settings
          </button>
        </div>
      </div>
    </div>
  );
}