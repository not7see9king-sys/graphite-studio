import { getPlatformAdapter } from '@/adapters';

export type StudioSoundKind = 'complete' | 'alert' | 'tick' | 'chime';

export interface NotificationSettings {
  soundEnabled: boolean;
  desktopNotifications: boolean;
  volume: number; // 0..1
}

const NOTIF_STORAGE_KEY = 'graphite_notification_settings_v1';

export function loadNotificationSettings(): NotificationSettings {
  const fallback: NotificationSettings = {
    soundEnabled: true,
    desktopNotifications: false,
    volume: 0.35,
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(NOTIF_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<NotificationSettings>;
    return {
      soundEnabled: parsed.soundEnabled ?? true,
      desktopNotifications: parsed.desktopNotifications ?? false,
      volume: typeof parsed.volume === 'number' ? Math.max(0, Math.min(1, parsed.volume)) : 0.35,
    };
  } catch {
    return fallback;
  }
}

export function saveNotificationSettings(settings: NotificationSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Pure zero-dependency Web Audio API subtle acoustic chimes for studio notifications.
 */
export function playStudioSound(kind: StudioSoundKind, force = false): void {
  const settings = loadNotificationSettings();
  if (!force && !settings.soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const vol = Math.max(0.05, Math.min(0.8, settings.volume || 0.35));

  const playTone = (freq: number, startOffset: number, duration: number, type: OscillatorType = 'sine', gainScale = 1) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + startOffset);
    gain.gain.setValueAtTime(0.0001, now + startOffset);
    gain.gain.exponentialRampToValueAtTime(vol * gainScale * 0.28, now + startOffset + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration + 0.02);
  };

  if (kind === 'complete') {
    // Warm two-note studio fifth chime (C5 -> G5)
    playTone(523.25, 0, 0.24, 'sine', 0.9);
    playTone(783.99, 0.11, 0.36, 'triangle', 0.75);
  } else if (kind === 'alert') {
    // Soft muted double low note (D4 -> A3)
    playTone(293.66, 0, 0.18, 'triangle', 0.85);
    playTone(220.0, 0.14, 0.26, 'sine', 0.75);
  } else if (kind === 'tick') {
    // Crisp soft mechanical click (880 Hz short pulse)
    playTone(880, 0, 0.06, 'sine', 0.55);
  } else {
    // Gentle single notification bell (E5)
    playTone(659.25, 0, 0.22, 'sine', 0.75);
  }
}

export async function requestDesktopNotificationPermission(): Promise<boolean> {
  const adapter = getPlatformAdapter();
  // On Desktop (Tauri), native OS notifications (notify-send / osascript / Windows Toast)
  // bypass WebKitGTK/WebView2 permission restrictions and work immediately.
  if (adapter.target === 'desktop') {
    try {
      const ok = await adapter.sendOsNotification(
        'Graphite Studio',
        'OS desktop notifications are enabled.'
      );
      return ok;
    } catch {
      return false;
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  try {
    const res = await Notification.requestPermission();
    return res === 'granted';
  } catch {
    return false;
  }
}

export function sendDesktopNotification(title: string, body: string, force = false): void {
  const settings = loadNotificationSettings();
  if (!force && !settings.desktopNotifications) return;

  const adapter = getPlatformAdapter();
  if (adapter.target === 'desktop') {
    void adapter.sendOsNotification(title, body).catch(() => {});
    return;
  }

  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, { body, silent: !settings.soundEnabled });
  } catch {
    // ignore platform restrictions
  }
}
