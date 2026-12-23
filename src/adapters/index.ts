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

/**
 * Opens the full native OS file dialog on Desktop (unrestricted drive/folder access),
 * falling back to an HTML <input type="file"> on Web.
 */
export async function pickStudioFile(
  options: { title?: string; extensions?: string[] },
  fallbackInput: HTMLInputElement | null,
  onFile: (file: File) => void
): Promise<void> {
  if (isTauriRuntime()) {
    const picked = await getPlatformAdapter().pickFile(options);
    if (picked) {
      const copy = new Uint8Array(picked.bytes.byteLength);
      copy.set(picked.bytes);
      onFile(new File([copy.buffer], picked.name));
    }
    return;
  }
  fallbackInput?.click();
}

export * from './types';
