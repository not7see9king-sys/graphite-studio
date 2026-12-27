/**
 * Host mode: the desktop application and Graphite OS are the same binary.
 *
 * The OS is not a fork. It runs this exact package with the session pointed at it, and the
 * only difference is how much of the window chrome belongs to the app versus the system:
 *
 *   desktop  - windowed on Plasma, Windows or macOS; the OS owns the frame, panels and
 *              launcher, and the app is one window among others.
 *   shell    - the app IS the desktop: it fills the screen inside a kiosk compositor, so
 *              its own header, Binder and canvas replace everything a desktop would draw.
 *
 * Resolving it in three places, highest priority first, keeps one build usable as both:
 *   1. `?host=shell` in the URL      - explicit, used by the session file and by tests
 *   2. the GRAPHITE_HOST_MODE env    - what the OS session exports at login
 *   3. otherwise desktop             - a normal install is never accidentally a shell
 */
export type HostMode = 'desktop' | 'shell';

export const HOST_MODE_ENV = 'GRAPHITE_HOST_MODE';

const SHELL_ALIASES = new Set(['shell', 'os', 'kiosk']);

export function parseHostMode(raw: unknown): HostMode {
  const value = String(raw ?? '').trim().toLowerCase();
  return SHELL_ALIASES.has(value) ? 'shell' : 'desktop';
}

/**
 * @param search  location.search (injected so this is testable without a DOM)
 * @param envValue the host-mode value from the environment, if the caller could read it
 */
export function resolveHostMode(search: string, envValue?: unknown): HostMode {
  try {
    const fromQuery = new URLSearchParams(search).get('host');
    if (fromQuery) return parseHostMode(fromQuery);
  } catch {
    // A malformed search string must not stop the app from starting: fall through to env.
  }
  return parseHostMode(envValue);
}

/**
 * Applies the mode to the document root so styling can follow it without prop drilling:
 * `html[data-host-mode="shell"]`.
 */
export function applyHostModeToDocument(mode: HostMode, root?: Element | null): void {
  const target = root ?? (typeof document !== 'undefined' ? document.documentElement : null);
  if (!target) return;
  target.setAttribute('data-host-mode', mode);
}
