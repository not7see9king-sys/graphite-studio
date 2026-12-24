import {
  BETA_VAULT_STYLES,
  type ReactiveMode,
  type RibbonArch,
  type RibbonMarker,
} from './premiumVault';

export type StudioFontFamily = 'sans' | 'serif' | 'mono' | 'humanist' | 'geometric';
export type SurfaceFinish =
  | 'matte'
  | 'machined-graphite'
  | 'frosted-glass'
  | 'obsidian-crystal'
  | 'brushed-metal'
  | 'walnut-wood'
  | 'honed-stone'
  | 'saddle-leather'
  | 'metallic'
  | 'pastel-soft'
  | 'neon-glass'
  | 'paper-grain';
export type ButtonShape = 'rounded' | 'pill' | 'sharp' | 'outlined';
export type WireIdlePattern = 'solid' | 'glow' | 'dashed' | 'dotted' | 'pulse';
export type WireActivePattern = 'packets' | 'fast-dash' | 'pulse-surge' | 'laser';
export type PacketSpeed = 'slow' | 'normal' | 'fast';
export type RenderPerformanceMode = 'smooth' | 'high' | 'ultra-fast';

const PERF_STORAGE_KEY = 'graphite_render_perf_v1';

export function loadRenderPerformanceMode(): RenderPerformanceMode {
  if (typeof localStorage === 'undefined') return 'smooth';
  const raw = localStorage.getItem(PERF_STORAGE_KEY);
  if (raw === 'high' || raw === 'ultra-fast' || raw === 'smooth') return raw;
  return 'smooth';
}

export function saveRenderPerformanceMode(mode: RenderPerformanceMode): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(PERF_STORAGE_KEY, mode);
  }
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.perfMode = mode;
  }
}

export interface StudioStyleTokens {
  fontFamily: StudioFontFamily;
  customFontName?: string; // Optional user-typed system/Google font override
  surfaceFinish?: SurfaceFinish;
  reactiveMode?: ReactiveMode; // Pointer-tracked specular & optical rim finish
  ribbonArch?: RibbonArch; // Multi-layer SVG connector ribbon architecture
  ribbonMarker?: RibbonMarker; // Animated travelling packet marker shape
  alwaysAnimateWires?: boolean; // Keep ribbons subtly animated even on idle
  fontScale?: number; // 0.9 .. 1.3 native crisp vector text scale
  cardRadiusPx: number;
  buttonShape: ButtonShape;
  borderWidthPx: number;
  cardShadow: 'none' | 'subtle' | 'elevated' | 'neon';
  nodeUnderGlow?: number; // 0..100 ambient glow beneath cards
  activeBorderPulse?: boolean; // pulse border brightly when node is active/running
  wireWidthPx: number;
  wireIdlePattern: WireIdlePattern;
  wireActivePattern: WireActivePattern;
  wireIdleGlow: number; // 0..100
  wireActiveGlow: number; // 0..100
  packetSpeed: PacketSpeed;
  compactDensity: boolean;
}

export interface StudioStylePreset {
  id: string;
  name: string;
  recommendedMode: 'dark' | 'light' | 'any';
  builtIn: boolean;
  description: string;
  tokens: StudioStyleTokens;
}

export interface PersistedStyleState {
  activeStyleId: string;
  overrides: Record<string, StudioStyleTokens>;
  customStyles: StudioStylePreset[];
}

export const FONT_STACKS: Record<StudioFontFamily, { label: string; css: string }> = {
  sans: {
    label: 'Modern Sans (Inter / System)',
    css: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
  serif: {
    label: 'Editorial Serif (Georgia / Literata)',
    css: 'Georgia, "Iowan Old Style", "Palatino Linotype", Cambria, serif',
  },
  mono: {
    label: 'Technical Mono (JetBrains / Fira)',
    css: '"JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
  humanist: {
    label: 'Humanist Book (Optima / Candara)',
    css: 'Optima, Candara, "Noto Sans", source-sans-pro, sans-serif',
  },
  geometric: {
    label: 'Geometric Swiss (Avenir / Helvetica)',
    css: '"Avenir Next", "Helvetica Neue", Arial, sans-serif',
  },
};

export const BUILT_IN_STYLES: StudioStylePreset[] = [
  {
    id: 'editorial-clean',
    name: 'Editorial Clean',
    recommendedMode: 'any',
    builtIn: true,
    description: 'Balanced studio geometry with crisp cards and clean signal packets on run.',
    tokens: {
      fontFamily: 'sans',
      cardRadiusPx: 12,
      buttonShape: 'rounded',
      borderWidthPx: 1,
      cardShadow: 'elevated',
      wireWidthPx: 2.2,
      wireIdlePattern: 'solid',
      wireActivePattern: 'packets',
      wireIdleGlow: 0,
      wireActiveGlow: 45,
      packetSpeed: 'normal',
      compactDensity: false,
    },
  },
  {
    id: 'cyber-pulse-dark',
    name: 'Cyber Pulse (Dark Glow)',
    recommendedMode: 'dark',
    builtIn: true,
    description: 'Steady luminous wire halo & node under-glow on idle; intensifies into pulsing borders & glowing data-packet bursts when active.',
    tokens: {
      fontFamily: 'geometric',
      cardRadiusPx: 14,
      buttonShape: 'rounded',
      borderWidthPx: 1.5,
      cardShadow: 'neon',
      nodeUnderGlow: 65,
      activeBorderPulse: true,
      wireWidthPx: 2.6,
      wireIdlePattern: 'glow',
      wireActivePattern: 'packets',
      wireIdleGlow: 55,
      wireActiveGlow: 100,
      packetSpeed: 'fast',
      compactDensity: false,
    },
  },
  {
    id: 'solar-prism-light',
    name: 'Solar Prism (Light Glow)',
    recommendedMode: 'light',
    builtIn: true,
    description: 'Light-mode luminous connectors & node aura with steady prism glow, pulsing active borders, and bright data packets.',
    tokens: {
      fontFamily: 'humanist',
      cardRadiusPx: 14,
      buttonShape: 'pill',
      borderWidthPx: 1.5,
      cardShadow: 'neon',
      nodeUnderGlow: 55,
      activeBorderPulse: true,
      wireWidthPx: 2.6,
      wireIdlePattern: 'glow',
      wireActivePattern: 'packets',
      wireIdleGlow: 48,
      wireActiveGlow: 95,
      packetSpeed: 'normal',
      compactDensity: false,
    },
  },
  {
    id: 'typewriter-press',
    name: 'Typewriter Press',
    recommendedMode: 'any',
    builtIn: true,
    description: 'Classic literary serif typography, sharp 4px corners, and mechanical dashed signal lines.',
    tokens: {
      fontFamily: 'serif',
      cardRadiusPx: 4,
      buttonShape: 'sharp',
      borderWidthPx: 1.5,
      cardShadow: 'subtle',
      wireWidthPx: 2,
      wireIdlePattern: 'dashed',
      wireActivePattern: 'fast-dash',
      wireIdleGlow: 0,
      wireActiveGlow: 30,
      packetSpeed: 'normal',
      compactDensity: false,
    },
  },
  {
    id: 'swiss-grid',
    name: 'Swiss Architectural',
    recommendedMode: 'light',
    builtIn: true,
    description: 'Zero-frill precision grid with crisp 2px frames, sharp buttons, and direct vector connectors.',
    tokens: {
      fontFamily: 'geometric',
      cardRadiusPx: 2,
      buttonShape: 'sharp',
      borderWidthPx: 2,
      cardShadow: 'none',
      wireWidthPx: 2,
      wireIdlePattern: 'solid',
      wireActivePattern: 'laser',
      wireIdleGlow: 0,
      wireActiveGlow: 50,
      packetSpeed: 'fast',
      compactDensity: false,
    },
  },
  {
    id: 'soft-atelier',
    name: 'Soft Atelier',
    recommendedMode: 'any',
    builtIn: true,
    description: 'Rounded 20px cards, pill buttons, and calm pulsing connector aura.',
    tokens: {
      fontFamily: 'humanist',
      cardRadiusPx: 20,
      buttonShape: 'pill',
      borderWidthPx: 1,
      cardShadow: 'elevated',
      wireWidthPx: 2.5,
      wireIdlePattern: 'pulse',
      wireActivePattern: 'pulse-surge',
      wireIdleGlow: 35,
      wireActiveGlow: 80,
      packetSpeed: 'slow',
      compactDensity: false,
    },
  },
  {
    id: 'terminal-matrix',
    name: 'Terminal Matrix',
    recommendedMode: 'dark',
    builtIn: true,
    description: 'Full monospace workstation with crisp rectangular panels and streaming packet conduits.',
    tokens: {
      fontFamily: 'mono',
      cardRadiusPx: 4,
      buttonShape: 'outlined',
      borderWidthPx: 1.5,
      cardShadow: 'neon',
      wireWidthPx: 2.4,
      wireIdlePattern: 'dotted',
      wireActivePattern: 'packets',
      wireIdleGlow: 42,
      wireActiveGlow: 95,
      packetSpeed: 'fast',
      compactDensity: true,
    },
  },
  {
    id: 'chancery-legal',
    name: 'Chancery Legal Desk',
    recommendedMode: 'light',
    builtIn: true,
    description: 'Structured serif typography and double-weight borders tailored for briefs, contracts, and audits.',
    tokens: {
      fontFamily: 'serif',
      cardRadiusPx: 6,
      buttonShape: 'outlined',
      borderWidthPx: 1.5,
      cardShadow: 'subtle',
      wireWidthPx: 2,
      wireIdlePattern: 'solid',
      wireActivePattern: 'fast-dash',
      wireIdleGlow: 0,
      wireActiveGlow: 40,
      packetSpeed: 'normal',
      compactDensity: false,
    },
  },
  {
    id: 'executive-slate',
    name: 'Executive Slate',
    recommendedMode: 'any',
    builtIn: true,
    description: 'Clean boardroom aesthetic with balanced radius, subtle idle halo, and fast active telemetry.',
    tokens: {
      fontFamily: 'sans',
      cardRadiusPx: 10,
      buttonShape: 'rounded',
      borderWidthPx: 1,
      cardShadow: 'elevated',
      wireWidthPx: 2.4,
      wireIdlePattern: 'glow',
      wireActivePattern: 'pulse-surge',
      wireIdleGlow: 25,
      wireActiveGlow: 75,
      packetSpeed: 'normal',
      compactDensity: false,
    },
  },
  {
    id: 'compact-architect',
    name: 'Compact Architect',
    recommendedMode: 'dark',
    builtIn: true,
    description: 'High-density layout for 20+ node pipelines with razor-sharp thin wires and fast packet markers.',
    tokens: {
      fontFamily: 'sans',
      cardRadiusPx: 8,
      buttonShape: 'sharp',
      borderWidthPx: 1,
      cardShadow: 'subtle',
      wireWidthPx: 1.8,
      wireIdlePattern: 'dashed',
      wireActivePattern: 'packets',
      wireIdleGlow: 15,
      wireActiveGlow: 70,
      packetSpeed: 'fast',
      compactDensity: true,
    },
  },
];

const STYLE_STORAGE_KEY = 'graphite_styles_v1';

export function loadStyleState(): PersistedStyleState {
  const fallback: PersistedStyleState = {
    activeStyleId: BUILT_IN_STYLES[0].id,
    overrides: {},
    customStyles: [],
  };
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(STYLE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedStyleState>;
    return {
      activeStyleId: parsed.activeStyleId || fallback.activeStyleId,
      overrides: parsed.overrides ?? {},
      customStyles: Array.isArray(parsed.customStyles) ? parsed.customStyles : [],
    };
  } catch {
    return fallback;
  }
}

export function saveStyleState(state: PersistedStyleState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STYLE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export function resolveEffectiveStyle(state: PersistedStyleState): StudioStylePreset {
  const all = [...BUILT_IN_STYLES, ...BETA_VAULT_STYLES, ...state.customStyles];
  const base = all.find((s) => s.id === state.activeStyleId) ?? BUILT_IN_STYLES[0];
  const override = state.overrides[base.id];
  if (!override) return base;
  return {
    ...base,
    tokens: { ...base.tokens, ...override },
  };
}

export function applyStyleToDocument(style: StudioStylePreset): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const t = style.tokens;

  root.dataset.styleId = style.id;
  root.dataset.buttonShape = t.buttonShape;
  root.dataset.cardShadow = t.cardShadow;
  root.dataset.surfaceFinish = t.surfaceFinish ?? 'matte';
  root.dataset.reactiveMode = t.reactiveMode ?? 'none';
  root.dataset.ribbonArch = t.ribbonArch ?? 'ribbon-flat';
  root.dataset.activeBorderPulse = t.activeBorderPulse === false ? 'off' : 'on';
  root.dataset.density = t.compactDensity ? 'compact' : 'comfortable';
  root.dataset.perfMode = loadRenderPerformanceMode();

  const glowPct = Math.max(0, Math.min(100, t.nodeUnderGlow ?? (t.cardShadow === 'neon' ? 50 : 0)));
  const resolvedFont = t.customFontName?.trim()
    ? `"${t.customFontName.trim()}", ${FONT_STACKS[t.fontFamily].css}`
    : FONT_STACKS[t.fontFamily].css;
  root.style.setProperty('--gr-font-family', resolvedFont);
  root.style.setProperty('--gr-font-scale', String(t.fontScale ?? 1));
  root.style.setProperty('--gr-card-radius', `${t.cardRadiusPx}px`);
  root.style.setProperty('--gr-node-glow-alpha', `${Math.round(glowPct * 0.45)}%`);
  root.style.setProperty('--gr-node-glow-spread', `${Math.round(glowPct * 0.34)}px`);
  root.style.setProperty(
    '--gr-btn-radius',
    t.buttonShape === 'pill' ? '9999px' : t.buttonShape === 'sharp' ? '3px' : '8px'
  );
  root.style.setProperty('--gr-card-border-width', `${t.borderWidthPx}px`);
}
