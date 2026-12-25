import { describe, expect, it } from 'vitest';
import type { AIProviderId } from '@/adapters/types';
import type { GlobalEngineConfig } from '@/engine/types';
import { PROVIDER_DEFAULTS, resolveModelConfig, resolveProviderTemperature } from '@/engine/modelRouter';

const CONFIG: GlobalEngineConfig = {
  provider: 'kimi',
  baseUrl: 'https://api.moonshot.ai/v1',
  model: 'kimi-k2.6',
  temperature: 0.2,
  effort: 'medium',
  apiKeyRef: 'kimi_api_key',
};

describe('Kimi (Moonshot) provider', () => {
  it('is a first-class cloud provider with the documented endpoint', () => {
    const spec = PROVIDER_DEFAULTS.kimi;
    expect(spec).toBeDefined();
    expect(spec.category).toBe('api');
    expect(spec.needsKey).toBe(true);
    expect(spec.baseUrl).toBe('https://api.moonshot.ai/v1');
    expect(spec.baseUrl).not.toBe(PROVIDER_DEFAULTS.gemini.baseUrl);
    expect(spec.apiKeyRef).toBe('kimi_api_key');
    expect(spec.signInUrl).toBe('https://platform.kimi.ai');
    expect(spec.suggestedModels).toContain('kimi-k3.1-pro');
    expect(spec.suggestedModels).toContain(spec.defaultModel);
    // Region-locked keys must be discoverable from the UI copy, not only the docs.
    expect(spec.authHint).toContain('api.moonshot.cn');
  });

  it('declares a spec for every non-offline provider id', () => {
    const ids: Array<Exclude<AIProviderId, 'offline'>> = [
      'ollama',
      'magnitude',
      'nous-portal',
      'openai',
      'anthropic',
      'gemini',
      'kimi',
      'github-models',
      'openrouter',
      'huggingface',
      'openai-compatible',
      'hermes-cli',
      'claude-cli',
      'codex-cli',
      'opencode-cli',
    ];
    for (const id of ids) {
      expect(PROVIDER_DEFAULTS[id], `missing defaults for ${id}`).toBeDefined();
    }
    expect(Object.keys(PROVIDER_DEFAULTS).sort()).toEqual([...ids].sort());
  });

  it('clamps the temperature the K3 family refuses', () => {
    expect(resolveProviderTemperature('kimi', 'kimi-k3', 0.2)).toBe(1);
    expect(resolveProviderTemperature('kimi', 'kimi-k3.1-pro', 0.6)).toBe(1);
    expect(resolveProviderTemperature('kimi', ' kimi-k3 ', 0.4)).toBe(1);
  });

  it('leaves every other model and provider untouched', () => {
    expect(resolveProviderTemperature('kimi', 'kimi-k2.6', 0.2)).toBe(0.2);
    expect(resolveProviderTemperature('kimi', 'moonshot-v1-128k', 0.7)).toBe(0.7);
    expect(resolveProviderTemperature('openai', 'kimi-k3', 0.2)).toBe(0.2);
    expect(resolveProviderTemperature('ollama', 'gemma4:12b', 0.2)).toBe(0.2);
  });

  it('applies the clamp through resolveModelConfig for both global and per-node config', () => {
    const k3 = resolveModelConfig({ ...CONFIG, model: 'kimi-k3.1-pro', temperature: 0.3 });
    expect(k3?.temperature).toBe(1);

    const k26 = resolveModelConfig(CONFIG);
    expect(k26?.temperature).toBe(0.2);
    expect(k26?.provider).toBe('kimi');
    expect(k26?.apiKeyRef).toBe('kimi_api_key');

    const override = resolveModelConfig(CONFIG, {
      enabled: true,
      provider: 'kimi',
      baseUrl: 'https://api.moonshot.cn/v1',
      model: 'kimi-k3',
      temperature: 0.1,
    });
    expect(override?.temperature).toBe(1);
    expect(override?.baseUrl).toBe('https://api.moonshot.cn/v1');
  });
});
