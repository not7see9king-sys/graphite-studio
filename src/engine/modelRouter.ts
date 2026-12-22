import type { AIProviderId, AIRequestPayload, ReasoningEffort } from '@/adapters/types';
import type { GlobalEngineConfig, NodeModelOverride } from './types';

export function resolveModelConfig(
  globalConfig: GlobalEngineConfig,
  override?: NodeModelOverride
): Omit<AIRequestPayload, 'systemPrompt' | 'userPrompt'> | null {
  if (override?.enabled) {
    return {
      provider: override.provider,
      baseUrl: override.baseUrl,
      model: override.model,
      temperature: override.temperature,
      effort: override.effort ?? globalConfig.effort ?? 'medium',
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
    temperature: globalConfig.temperature,
    effort: globalConfig.effort ?? 'medium',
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
    label: 'Local Ollama (Qwen3.5 / Qwen4 / Gemma4 / Hermes)',
    shortLabel: 'Ollama Local',
    category: 'local',
    baseUrl: 'http://127.0.0.1:11434',
    defaultModel: 'qwen3.5:latest',
    suggestedModels: [
      'qwen3.5:latest',
      'qwen4',
      'gemma4:12b',
      'huihui_ai/qwen3-abliterated:14b',
      'qwen2.5:14b',
      'qwen2.5-coder:14b',
      'hermes3:8b',
      'hostile-review:latest',
      'anthracite-org/magnum-v4-12b:latest',
    ],
    apiKeyRef: '',
    needsKey: false,
    authHint: 'Runs 100% locally via Ollama (127.0.0.1:11434). Click Refresh Models to load every installed local model.',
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
