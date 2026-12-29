import type { AIProviderId, AIRequestPayload, ReasoningEffort } from '@/adapters/types';
import type { GlobalEngineConfig, NodeModelOverride } from './types';

/**
 * Provider-side temperature contracts the engine has to honour for you.
 *
 * Kimi's K3 family (kimi-k3, kimi-k3.1-pro) fixes temperature at 1.0 and rejects any
 * other value with an HTTP 400, so an innocent slider position would break every run.
 * The remaining Kimi/Moonshot models accept the slider normally.
 */
export function resolveProviderTemperature(
  provider: Exclude<AIProviderId, 'offline'>,
  model: string,
  temperature: number
): number {
  if (provider === 'kimi' && /^kimi-k3/i.test(model.trim())) return 1;
  return temperature;
}

export function resolveModelConfig(
  globalConfig: GlobalEngineConfig,
  override?: NodeModelOverride
): Omit<AIRequestPayload, 'systemPrompt' | 'userPrompt'> | null {
  if (override?.enabled) {
    return {
      provider: override.provider,
      baseUrl: override.baseUrl,
      model: override.model,
      temperature: resolveProviderTemperature(override.provider, override.model, override.temperature),
      effort: override.effort ?? globalConfig.effort ?? 'medium',
      requestTimeoutSec: globalConfig.requestTimeoutSec ?? 180,
      apiKeyRef: override.apiKeyRef ?? PROVIDER_DEFAULTS[override.provider].apiKeyRef,
    };
  }
  if (globalConfig.provider === 'offline') {
    return null;
  }
  return {
    provider: globalConfig.provider,
    baseUrl: globalConfig.baseUrl,
    model: globalConfig.model,
    temperature: resolveProviderTemperature(globalConfig.provider, globalConfig.model, globalConfig.temperature),
    effort: globalConfig.effort ?? 'medium',
    requestTimeoutSec: globalConfig.requestTimeoutSec ?? 180,
    apiKeyRef: globalConfig.apiKeyRef || PROVIDER_DEFAULTS[globalConfig.provider].apiKeyRef,
  };
}

export interface ProviderDefaultSpec {
  label: string;
  shortLabel: string;
  category: 'local' | 'oauth' | 'subscription-cli' | 'api';
  baseUrl: string;
  defaultModel: string;
  suggestedModels: string[];
  apiKeyRef: string;
  needsKey: boolean;
  desktopOnly?: boolean;
  signInUrl?: string;
  authHint: string;
}

export const PROVIDER_DEFAULTS: Record<Exclude<AIProviderId, 'offline'>, ProviderDefaultSpec> = {
  ollama: {
    label: 'Local Ollama (Qwen3.5 / Gemma4 / Granite4 / Hermes)',
    shortLabel: 'Ollama Local',
    category: 'local',
    baseUrl: 'http://127.0.0.1:11434',
    defaultModel: 'gemma4-heretic:12b-q4',
    suggestedModels: [
      'gemma4-heretic:12b-q4',
      'granite4.2-abliterated:8b-q5',
      'gemma4:12b',
      'qwen3.5:latest',
      'huihui_ai/qwen3-abliterated:14b',
      'gemma3-abliterated:12b-q4',
      'wayfarer2:12b-q4',
      'lfm3-heretic:1.7b-q5',
      'hermes3:8b',
      'graphite-tutor-grpo:8b',
      'graphite-tutor:8b',
      'graphite-tutor:14b',
      'graphite-tutor:4b',
      'graphite-legal:8b',
      'graphite-legal:14b',
      'graphite-legal:4b',
      'graphite-cfo:8b',
      'graphite-cfo:14b',
      'graphite-cfo:4b',
      'graphite-pm:8b',
      'graphite-pm:14b',
      'graphite-pm:4b',
      'graphite-guide:4b',
      'graphite-guide:8b',
      'graphite-guide:14b',
      'graphite-ssp-guide:8b',
      'graphite-architect:8b',
      'graphite-ssp:8b',
    ],
    apiKeyRef: '',
    needsKey: false,
    authHint: 'Runs 100% locally via Ollama (127.0.0.1:11434). Click Refresh Models to load every installed local model.',
  },
  magnitude: {
    label: 'Local Magnitude (GPU + RAM + SSD MoE Streaming)',
    shortLabel: 'Magnitude Local',
    category: 'local',
    baseUrl: 'http://127.0.0.1:10100/inference/v1',
    defaultModel: 'hf:SC117/Qwen4-35B-A3B-abliterated-UD-GGUF/UD-IQ2_XS/Qwen4-35B-A3B-abliterated-UD-IQ2_XS-00001-of-00002.gguf',
    suggestedModels: [
      'hf:SC117/Qwen4-35B-A3B-abliterated-UD-GGUF/UD-IQ2_XS/Qwen4-35B-A3B-abliterated-UD-IQ2_XS-00001-of-00002.gguf',
      'local:wayfarer-2-12b-q4_k_m:9d5a7cffba7d',
    ],
    apiKeyRef: '',
    needsKey: false,
    authHint: 'Runs locally via Magnitude (`magnitude serve` on 127.0.0.1:10100/inference/v1). Streams large MoE models like Qwen4-35B-A3B across VRAM + RAM + SSD. Click Refresh Models to list loaded/installed models.',
  },
  'nous-portal': {
    label: 'Nous Portal Subscription (OAuth / API)',
    shortLabel: 'Nous Portal',
    category: 'oauth',
    baseUrl: 'https://inference-api.nousresearch.com/v1',
    defaultModel: 'nousresearch/hermes-4-70b',
    suggestedModels: [
      'nousresearch/hermes-4-70b',
      'anthropic/claude-sonnet-4',
      'openai/gpt-4.1',
      'google/gemini-2.5-pro',
      'google/gemini-2.5-flash',
      'qwen/qwen3-235b-a22b',
      'deepseek/deepseek-r1',
    ],
    apiKeyRef: 'nous_api_key',
    needsKey: false,
    signInUrl: 'https://portal.nousresearch.com',
    authHint: 'Uses your signed-in Nous Portal OAuth subscription automatically on Desktop (via Hermes OAuth), or a Portal API key from portal.nousresearch.com.',
  },
  openrouter: {
    label: 'OpenRouter (1-Click OAuth PKCE)',
    shortLabel: 'OpenRouter',
    category: 'oauth',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'google/gemini-2.5-flash',
    suggestedModels: [
      'google/gemini-2.5-pro',
      'google/gemini-2.5-flash',
      'anthropic/claude-sonnet-4',
      'openai/gpt-4.1',
      'qwen/qwen3-235b-a22b',
      'nousresearch/hermes-4-70b',
    ],
    apiKeyRef: 'openrouter_api_key',
    needsKey: true,
    signInUrl: 'https://openrouter.ai/keys',
    authHint: 'Click "Sign In with OpenRouter (OAuth PKCE)" for 1-click browser sign-in, or paste an OpenRouter key.',
  },
  'github-models': {
    label: 'GitHub Models / Copilot (Device Auth)',
    shortLabel: 'GitHub Models',
    category: 'oauth',
    baseUrl: 'https://models.inference.ai.azure.com',
    defaultModel: 'gpt-4o',
    suggestedModels: ['gpt-4o', 'gpt-4o-mini', 'o3-mini', 'Meta-Llama-3.1-405B-Instruct', 'DeepSeek-R1'],
    apiKeyRef: 'github_token',
    needsKey: true,
    signInUrl: 'https://github.com/marketplace/models',
    authHint: 'Click "Sign in via gh auth token" on Desktop to connect your GitHub account in 1 click, or paste a GitHub token.',
  },
  openai: {
    label: 'ChatGPT / OpenAI API',
    shortLabel: 'ChatGPT / OpenAI',
    category: 'api',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4.1',
    suggestedModels: ['gpt-5', 'gpt-4.1', 'gpt-4.1-mini', 'o3', 'o4-mini'],
    apiKeyRef: 'openai_api_key',
    needsKey: true,
    signInUrl: 'https://platform.openai.com/api-keys',
    authHint: 'Use an OpenAI API key, or select ChatGPT Codex CLI to run via your ChatGPT Plus/Pro OAuth subscription.',
  },
  anthropic: {
    label: 'Anthropic Claude API',
    shortLabel: 'Claude API',
    category: 'api',
    baseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-sonnet-4-20250514',
    suggestedModels: ['claude-sonnet-4-20250514', 'claude-opus-4-20250514', 'claude-3-7-sonnet-latest'],
    apiKeyRef: 'anthropic_api_key',
    needsKey: true,
    signInUrl: 'https://console.anthropic.com/settings/keys',
    authHint: 'Use an Anthropic API key, or select Claude Code CLI to run via your Claude Pro/Max subscription.',
  },
  gemini: {
    label: 'Google Gemini API',
    shortLabel: 'Gemini API',
    category: 'api',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-2.5-flash',
    suggestedModels: ['gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'],
    apiKeyRef: 'gemini_api_key',
    needsKey: true,
    signInUrl: 'https://aistudio.google.com/apikey',
    authHint: 'Sign in with a Google AI Studio / Gemini API key.',
  },
  kimi: {
    label: 'Kimi - Moonshot AI (K3.1 Pro / K2.6 / Moonshot v1)',
    shortLabel: 'Kimi',
    category: 'api',
    baseUrl: 'https://api.moonshot.ai/v1',
    defaultModel: 'kimi-k2.6',
    suggestedModels: [
      'kimi-k2.6',
      'kimi-k3',
      'kimi-k3.1-pro',
      'kimi-k2.7-code',
      'kimi-k2.5',
      'moonshot-v1-128k',
    ],
    apiKeyRef: 'kimi_api_key',
    needsKey: true,
    signInUrl: 'https://platform.kimi.ai',
    authHint:
      'Sign in at platform.kimi.ai -> API Keys and paste the key. International keys call api.moonshot.ai; mainland-China keys live on platform.kimi.com and must use base URL https://api.moonshot.cn/v1 - the two platforms are not interchangeable. kimi-k3 models are locked to temperature 1.0.',
  },
  huggingface: {
    label: 'Hugging Face Inference Router',
    shortLabel: 'Hugging Face',
    category: 'api',
    baseUrl: 'https://router.huggingface.co/v1',
    defaultModel: 'Qwen/Qwen3-32B',
    suggestedModels: ['Qwen/Qwen3-32B', 'meta-llama/Llama-3.3-70B-Instruct', 'deepseek-ai/DeepSeek-R1'],
    apiKeyRef: 'huggingface_token',
    needsKey: true,
    signInUrl: 'https://huggingface.co/settings/tokens',
    authHint: 'Uses your Hugging Face Pro/Free Inference Router token (`hf_...`).',
  },
  'openai-compatible': {
    label: 'OpenAI-Compatible (llama-server / LM Studio / vLLM)',
    shortLabel: 'OpenAI-Compat',
    category: 'local',
    baseUrl: 'http://127.0.0.1:1234/v1',
    defaultModel: 'qwen3.5',
    suggestedModels: ['qwen3.5', 'qwen4', 'local-model'],
    apiKeyRef: 'custom_api_key',
    needsKey: false,
    authHint: 'Point to llama-server, LM Studio, vLLM, DeepSeek, Groq, xAI, or Mistral.',
  },
  'hermes-cli': {
    label: 'Hermes Agent CLI (~/.local/bin/hermes)',
    shortLabel: 'Hermes Agent',
    category: 'subscription-cli',
    baseUrl: 'cli://hermes',
    defaultModel: 'default',
    suggestedModels: ['default', 'nousresearch/hermes-4-70b', 'anthropic/claude-sonnet-4'],
    apiKeyRef: '',
    needsKey: false,
    desktopOnly: true,
    authHint: 'Runs directly through your local Hermes Agent CLI, inheriting its signed-in providers, skills, and ~/.hermes/memories/.',
  },
  'claude-cli': {
    label: 'Claude Code Subscription (claude -p)',
    shortLabel: 'Claude Code',
    category: 'subscription-cli',
    baseUrl: 'cli://claude',
    defaultModel: 'sonnet',
    suggestedModels: ['sonnet', 'opus', 'haiku'],
    apiKeyRef: '',
    needsKey: false,
    desktopOnly: true,
    authHint: 'Uses your signed-in Claude Pro/Max subscription via the local `claude` CLI.',
  },
  'codex-cli': {
    label: 'ChatGPT / Codex Subscription (codex exec)',
    shortLabel: 'ChatGPT Codex',
    category: 'subscription-cli',
    baseUrl: 'cli://codex',
    defaultModel: 'o4-mini',
    suggestedModels: ['o4-mini', 'gpt-5', 'o3'],
    apiKeyRef: '',
    needsKey: false,
    desktopOnly: true,
    authHint: 'Uses your signed-in ChatGPT Plus/Pro OAuth subscription via the local `codex` CLI.',
  },
  'opencode-cli': {
    label: 'OpenCode Subscription (opencode run)',
    shortLabel: 'OpenCode CLI',
    category: 'subscription-cli',
    baseUrl: 'cli://opencode',
    defaultModel: 'default',
    suggestedModels: ['default'],
    apiKeyRef: '',
    needsKey: false,
    desktopOnly: true,
    authHint: 'Uses any provider/subscription already authenticated inside your local `opencode` CLI.',
  },
};

export const EFFORT_LEVELS: Array<{ id: ReasoningEffort; label: string; hint: string }> = [
  { id: 'low', label: 'Low', hint: 'Fast, light passes (Ollama thinking OFF)' },
  { id: 'medium', label: 'Medium', hint: 'Balanced craft & speed (Ollama thinking OFF)' },
  { id: 'high', label: 'High', hint: 'Deep structural reasoning (thinking ON)' },
  { id: 'xhigh', label: 'Max', hint: 'Maximum critique & plotting depth' },
];