// Slice: engine. Entries moved verbatim from useStudioStore.ts by scripts/split-store.py;
// the store composes these; behaviour and storage keys are unchanged.
import type { StudioState } from '../useStudioStore';
import { getPlatformAdapter } from '@/adapters';

type Set = (recipe: (draft: StudioState) => void) => void;
type Get = () => StudioState;


export const createEngineSlice = (set: Set, get: Get): Partial<StudioState> => ({
  engineConfig: {
    provider: 'offline',
    baseUrl: 'http://127.0.0.1:11434',
    model: 'qwen4',
    temperature: 0.7,
    effort: 'medium',
    requestTimeoutSec: 180,
    apiKeyRef: '',
  },
  localEnv: null,
  setEngineConfig: (patch) =>
    set((s) => {
      s.engineConfig = { ...s.engineConfig, ...patch };
    }),
  refreshLocalEnvironment: async () => {
    const adapter = getPlatformAdapter();
    const env = await adapter.detectLocalEnvironment();
    let hermesUserMd: string | null = null;
    if (env.hermesMemoryAvailable) {
      try {
        const mem = await adapter.readHermesMemory();
        if (mem?.userMd) hermesUserMd = mem.userMd;
      } catch {
        // Ignore optional Hermes read errors
      }
    }
    set((s) => {
      s.localEnv = env;
      if (hermesUserMd) s.hermesUserMd = hermesUserMd;
      // If user has Ollama models and default model is still generic, pick best local Qwen/Gemma/first model
      if (env.ollamaModels.length > 0 && s.engineConfig.provider === 'offline') {
        const preferred =
          env.ollamaModels.find((m) => /qwen4/i.test(m)) ??
          env.ollamaModels.find((m) => /qwen3\.5/i.test(m)) ??
          env.ollamaModels.find((m) => /qwen3|qwen2\.5:14b/i.test(m)) ??
          env.ollamaModels.find((m) => /gemma4/i.test(m)) ??
          env.ollamaModels[0];
        if (preferred) s.engineConfig.model = preferred;
      }
    });
    return env;
  },
});
