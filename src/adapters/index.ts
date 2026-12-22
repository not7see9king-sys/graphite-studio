import { TauriAdapter } from './tauriAdapter';
import { WebAdapter } from './webAdapter';
import type { PlatformAdapter } from './types';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

let activeAdapter: PlatformAdapter | null = null;

export function getPlatformAdapter(): PlatformAdapter {
  if (!activeAdapter) {
    activeAdapter = isTauriRuntime() ? new TauriAdapter() : new WebAdapter();
  }
  return activeAdapter;
}

export * from './types';
