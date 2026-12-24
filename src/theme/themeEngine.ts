import { BETA_VAULT_THEMES, EXTENDED_PREMIUM_THEMES } from './premiumVault';

export interface ThemeTokens {
  canvasBg: string;
  canvasDot: string;
  bg: string;
  surface: string;
  border: string;
  borderStrong: string;
  text: string;
  muted: string;
  accent: string;
}

export interface ThemePreset {
  id: string;
  name: string;
  mode: 'dark' | 'light';
  builtIn: boolean;
  description: string;
  tokens: ThemeTokens;
}

export interface PersistedThemeState {
  activeThemeId: string;
  overrides: Record<string, ThemeTokens>;
  customPresets: ThemePreset[];
}

export const BUILT_IN_THEMES: ThemePreset[] = [
  // --- 5 DARK PRESETS ---
  {
    id: 'graphite-obsidian',
    name: 'Graphite Obsidian',
    mode: 'dark',
    builtIn: true,
    description: 'Deep charcoal slate with crisp electric sky highlights.',
    tokens: {
      canvasBg: '#090d16',
      canvasDot: '#1e293b',
      bg: '#020617',
      surface: '#0f172a',
      border: '#1e293b',
      borderStrong: '#334155',
      text: '#f1f5f9',
      muted: '#94a3b8',
      accent: '#38bdf8',
    },
  },
  {
    id: 'midnight-ink',
    name: 'Midnight Ink',
    mode: 'dark',
    builtIn: true,
    description: 'Abyssal indigo desk with periwinkle ink glow.',
    tokens: {
      canvasBg: '#0a0b18',
      canvasDot: '#23264a',
      bg: '#060712',
      surface: '#12152b',
      border: '#23274a',
      borderStrong: '#373d6b',
      text: '#eef2ff',
      muted: '#9aa3cc',
      accent: '#818cf8',
    },
  },
  {
    id: 'forest-study',
    name: 'Forest Study',
    mode: 'dark',
    builtIn: true,
    description: 'Quiet pine shadow with emerald lantern accents.',
    tokens: {
      canvasBg: '#07110d',
      canvasDot: '#1a3329',
      bg: '#040a08',
      surface: '#0d1d17',
      border: '#1a3329',
      borderStrong: '#2c5243',
      text: '#ecfdf5',
      muted: '#8fb8a6',
      accent: '#34d399',
    },
  },
  {
    id: 'ember-foundry',
    name: 'Ember Foundry',
    mode: 'dark',
    builtIn: true,
    description: 'Warm volcanic charcoal lit with forge copper and amber.',
    tokens: {
      canvasBg: '#120e0c',
      canvasDot: '#30241d',
      bg: '#0b0807',
      surface: '#1c1613',
      border: '#322620',
      borderStrong: '#4c3a30',
      text: '#fef3c7',
      muted: '#b59d8d',
      accent: '#f59e0b',
    },
  },
  {
    id: 'nordic-slate',
    name: 'Nordic Slate',
    mode: 'dark',
    builtIn: true,
    description: 'Muted Arctic blue-grey with calm frost teal.',
    tokens: {
      canvasBg: '#161b24',
      canvasDot: '#2e384a',
      bg: '#11161e',
      surface: '#1f2633',
      border: '#2e384a',
      borderStrong: '#435169',
      text: '#eceff4',
      muted: '#9ba9bf',
      accent: '#5eead4',
    },
  },

  // --- 5 LIGHT PRESETS ---
  {
    id: 'vellum-paper',
    name: 'Vellum Paper',
    mode: 'light',
    builtIn: true,
    description: 'Warm archival stationery with deep graphite ink and cobalt.',
    tokens: {
      canvasBg: '#efe9dc',
      canvasDot: '#cfc5b2',
      bg: '#f7f3ea',
      surface: '#fffdf9',
      border: '#dfd7c7',
      borderStrong: '#bfb49f',
      text: '#1c1917',
      muted: '#57534e',
      accent: '#2563eb',
    },
  },
  {
    id: 'linen-studio',
    name: 'Linen Studio',
    mode: 'light',
    builtIn: true,
    description: 'Airy gallery off-white paired with crisp forest sage.',
    tokens: {
      canvasBg: '#edf2ee',
      canvasDot: '#c3d1c6',
      bg: '#f5f8f5',
      surface: '#ffffff',
      border: '#d6e0d8',
      borderStrong: '#b0c2b4',
      text: '#14261c',
      muted: '#4d6356',
      accent: '#059669',
    },
  },
  {
    id: 'morning-press',
    name: 'Morning Press',
    mode: 'light',
    builtIn: true,
    description: 'High-contrast editorial newsprint with vermilion marks.',
    tokens: {
      canvasBg: '#ecebe6',
      canvasDot: '#c7c5bd',
      bg: '#f5f4f0',
      surface: '#ffffff',
      border: '#dad8cf',
      borderStrong: '#b5b2a6',
      text: '#111827',
      muted: '#52525b',
      accent: '#dc2626',
    },
  },
  {
    id: 'botanical-parchment',
    name: 'Botanical Parchment',
    mode: 'light',
    builtIn: true,
    description: 'Soft sunlit ivory with olive-umber ink and deep teal.',
    tokens: {
      canvasBg: '#efeee5',
      canvasDot: '#cbc9b8',
      bg: '#f7f6ef',
      surface: '#fdfcf8',
      border: '#dcdac9',
      borderStrong: '#b8b59f',
      text: '#23281e',
      muted: '#5c6352',
      accent: '#0d9488',
    },
  },
  {
    id: 'alpen-daylight',
    name: 'Alpen Daylight',
    mode: 'light',
    builtIn: true,
    description: 'Clean cool alabaster with sharp alpine sapphire.',
    tokens: {
      canvasBg: '#e8eef5',
      canvasDot: '#c2cfde',
      bg: '#f1f5f9',
      surface: '#ffffff',
      border: '#d5dfeb',
      borderStrong: '#aebfd4',
      text: '#0f172a',
      muted: '#475569',
      accent: '#0284c7',
    },
  },
];

const STORAGE_KEY = 'graphite_themes_v1';

export function loadThemeState(): PersistedThemeState {
  const fallback: PersistedThemeState = {
    activeThemeId: BUILT_IN_THEMES[0].id,
    overrides: {},
    customPresets: [],
  };
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedThemeState>;
    return {
      activeThemeId: parsed.activeThemeId || fallback.activeThemeId,
      overrides: parsed.overrides ?? {},
      customPresets: Array.isArray(parsed.customPresets) ? parsed.customPresets : [],
    };
  } catch {
    return fallback;
  }
}

export function saveThemeState(state: PersistedThemeState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export function resolveEffectiveTheme(state: PersistedThemeState): ThemePreset {
  const all = [...BUILT_IN_THEMES, ...BETA_VAULT_THEMES, ...EXTENDED_PREMIUM_THEMES, ...state.customPresets];
  const base = all.find((t) => t.id === state.activeThemeId) ?? BUILT_IN_THEMES[0];
  const override = state.overrides[base.id];
  if (!override) return base;
  return {
    ...base,
    tokens: { ...base.tokens, ...override },
  };
}

export type ThemeSpectrum =
  | 'metallic'
  | 'pastel'
  | 'neon'
  | 'ink-parchment'
  | 'monochrome'
  | 'jewel'
  | 'botanical'
  | 'cyber-glass';

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const light = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;
  let r = 0, g = 0, b = 0;
  if (hue < 60) { r = c; g = x; }
  else if (hue < 120) { r = x; g = c; }
  else if (hue < 180) { g = c; b = x; }
  else if (hue < 240) { g = x; b = c; }
  else if (hue < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toHex = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Generates a full cohesive 9-token colour palette from any base hue (0-360) and spectrum family
 * (Metallic, Pastel, Neon, Ink & Parchment, Monochrome, Jewel, Botanical, Cyber Glass).
 */
export function generateThemeFromSpectrum(
  spectrum: ThemeSpectrum,
  baseHue: number,
  mode: 'dark' | 'light'
): ThemeTokens {
  const h = ((baseHue % 360) + 360) % 360;
  if (spectrum === 'monochrome') {
    return mode === 'dark'
      ? {
          canvasBg: '#0b0b0c',
          canvasDot: '#26262a',
          bg: '#060607',
          surface: '#141417',
          border: '#27272c',
          borderStrong: '#404048',
          text: '#f4f4f5',
          muted: '#a1a1aa',
          accent: '#e4e4e7',
        }
      : {
          canvasBg: '#ebebed',
          canvasDot: '#c4c4c9',
          bg: '#f4f4f6',
          surface: '#ffffff',
          border: '#d8d8de',
          borderStrong: '#adadb6',
          text: '#111113',
          muted: '#52525b',
          accent: '#27272a',
        };
  }

  if (spectrum === 'metallic') {
    return mode === 'dark'
      ? {
          canvasBg: hslToHex(h, 14, 7),
          canvasDot: hslToHex(h, 18, 22),
          bg: hslToHex(h, 12, 4),
          surface: hslToHex(h, 15, 12),
          border: hslToHex(h, 20, 23),
          borderStrong: hslToHex(h, 24, 36),
          text: hslToHex(h, 18, 94),
          muted: hslToHex(h, 14, 66),
          accent: hslToHex(h, 68, 62),
        }
      : {
          canvasBg: hslToHex(h, 16, 90),
          canvasDot: hslToHex(h, 18, 76),
          bg: hslToHex(h, 14, 94),
          surface: hslToHex(h, 18, 98),
          border: hslToHex(h, 16, 82),
          borderStrong: hslToHex(h, 20, 66),
          text: hslToHex(h, 24, 14),
          muted: hslToHex(h, 14, 42),
          accent: hslToHex(h, 62, 42),
        };
  }

  if (spectrum === 'pastel') {
    return mode === 'dark'
      ? {
          canvasBg: hslToHex(h, 22, 11),
          canvasDot: hslToHex(h, 28, 26),
          bg: hslToHex(h, 20, 8),
          surface: hslToHex(h, 24, 16),
          border: hslToHex(h, 26, 28),
          borderStrong: hslToHex(h, 30, 42),
          text: hslToHex(h, 45, 94),
          muted: hslToHex(h, 28, 74),
          accent: hslToHex(h, 75, 76),
        }
      : {
          canvasBg: hslToHex(h, 42, 94),
          canvasDot: hslToHex(h, 36, 82),
          bg: hslToHex(h, 46, 97),
          surface: '#ffffff',
          border: hslToHex(h, 34, 86),
          borderStrong: hslToHex(h, 32, 74),
          text: hslToHex(h, 32, 18),
          muted: hslToHex(h, 22, 46),
          accent: hslToHex(h, 64, 54),
        };
  }

  if (spectrum === 'neon' || spectrum === 'cyber-glass') {
    return mode === 'dark'
      ? {
          canvasBg: hslToHex(h, 35, 5),
          canvasDot: hslToHex(h, 48, 22),
          bg: hslToHex(h, 30, 3),
          surface: hslToHex(h, 32, 10),
          border: hslToHex(h, 45, 22),
          borderStrong: hslToHex(h, 65, 38),
          text: hslToHex(h, 40, 96),
          muted: hslToHex(h, 32, 68),
          accent: hslToHex(h, 96, 60),
        }
      : {
          canvasBg: hslToHex(h, 32, 93),
          canvasDot: hslToHex(h, 40, 78),
          bg: hslToHex(h, 28, 96),
          surface: '#ffffff',
          border: hslToHex(h, 36, 82),
          borderStrong: hslToHex(h, 45, 66),
          text: hslToHex(h, 36, 12),
          muted: hslToHex(h, 24, 42),
          accent: hslToHex(h, 90, 46),
        };
  }

  if (spectrum === 'ink-parchment') {
    return mode === 'dark'
      ? {
          canvasBg: '#12100d',
          canvasDot: '#302920',
          bg: '#0b0907',
          surface: '#1b1713',
          border: '#332b22',
          borderStrong: '#4f4335',
          text: '#f5efe6',
          muted: '#b5a694',
          accent: hslToHex(h, 62, 58),
        }
      : {
          canvasBg: '#f0eadf',
          canvasDot: '#cfc5b2',
          bg: '#f7f3eb',
          surface: '#fffdf9',
          border: '#dfd7c6',
          borderStrong: '#bdb29c',
          text: '#1c1814',
          muted: '#5e5549',
          accent: hslToHex(h, 68, 42),
        };
  }

  // Jewel / Botanical
  const satBoost = spectrum === 'jewel' ? 58 : 34;
  return mode === 'dark'
    ? {
        canvasBg: hslToHex(h, satBoost * 0.45, 7),
        canvasDot: hslToHex(h, satBoost * 0.55, 21),
        bg: hslToHex(h, satBoost * 0.4, 4),
        surface: hslToHex(h, satBoost * 0.45, 12),
        border: hslToHex(h, satBoost * 0.5, 22),
        borderStrong: hslToHex(h, satBoost * 0.55, 34),
        text: hslToHex(h, 22, 95),
        muted: hslToHex(h, 20, 68),
        accent: hslToHex(h, Math.min(90, satBoost + 24), 56),
      }
    : {
        canvasBg: hslToHex(h, satBoost * 0.4, 92),
        canvasDot: hslToHex(h, satBoost * 0.45, 78),
        bg: hslToHex(h, satBoost * 0.35, 96),
        surface: '#ffffff',
        border: hslToHex(h, satBoost * 0.4, 83),
        borderStrong: hslToHex(h, satBoost * 0.45, 68),
        text: hslToHex(h, 30, 14),
        muted: hslToHex(h, 20, 42),
        accent: hslToHex(h, Math.min(86, satBoost + 22), 40),
      };
}

function hexToRgb(hex: string): [number, number, number] {
  const cleaned = hex.replace('#', '').trim();
  const full = cleaned.length === 3 ? cleaned.split('').map((c) => c + c).join('') : cleaned;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [56, 189, 248];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function mixHex(a: string, b: string, weightB: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const w = Math.max(0, Math.min(1, weightB));
  const r = Math.round(r1 * (1 - w) + r2 * w);
  const g = Math.round(g1 * (1 - w) + g2 * w);
  const bl = Math.round(b1 * (1 - w) + b2 * w);
  return `#${[r, g, bl].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Applies a Graphite theme live by setting CSS custom properties (including Tailwind v4 slate/sky tokens)
 * and updating `html[data-theme]` & `color-scheme`.
 */
export function applyThemeToDocument(theme: ThemePreset): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const t = theme.tokens;
  const isLight = theme.mode === 'light';

  root.dataset.theme = theme.mode;
  root.classList.toggle('dark', !isLight);
  root.style.colorScheme = theme.mode;

  // Semantic Graphite tokens
  root.style.setProperty('--gr-canvas-bg', t.canvasBg);
  root.style.setProperty('--gr-canvas-dot', t.canvasDot);
  root.style.setProperty('--gr-accent', t.accent);

  // Map Tailwind v4 slate ramp seamlessly to active dark or light palette
  root.style.setProperty('--color-slate-950', t.bg);
  root.style.setProperty('--color-slate-900', t.surface);
  root.style.setProperty('--color-slate-800', t.border);
  root.style.setProperty('--color-slate-700', t.borderStrong);
  root.style.setProperty('--color-slate-600', mixHex(t.borderStrong, t.muted, 0.45));
  root.style.setProperty('--color-slate-500', mixHex(t.muted, t.borderStrong, 0.3));
  root.style.setProperty('--color-slate-400', t.muted);
  root.style.setProperty('--color-slate-300', mixHex(t.muted, t.text, 0.5));
  root.style.setProperty('--color-slate-200', mixHex(t.muted, t.text, 0.8));
  root.style.setProperty('--color-slate-100', t.text);
  root.style.setProperty('--color-slate-50', t.text);

  // Map primary sky accent ramp to the chosen accent colour
  root.style.setProperty('--color-sky-500', t.accent);
  root.style.setProperty('--color-sky-400', mixHex(t.accent, isLight ? '#000000' : '#ffffff', 0.14));
  root.style.setProperty('--color-sky-300', mixHex(t.accent, isLight ? '#000000' : '#ffffff', 0.25));
  root.style.setProperty('--color-sky-200', mixHex(t.accent, isLight ? '#000000' : '#ffffff', 0.38));
  root.style.setProperty('--color-sky-950', mixHex(t.accent, t.surface, 0.82));
}
