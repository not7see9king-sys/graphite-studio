import type { StudioFontFamily, StudioStylePreset, SurfaceFinish } from './styleEngine';
import type { ThemePreset } from './themeEngine';

export type ReactiveMode =
  | 'none'
  | 'cursor-specular-prism'
  | 'cursor-chrome-sweep'
  | 'prismatic-refraction'
  | 'warm-gilt-glint'
  | 'bio-phosphor-wake'
  | 'telemetry-heartbeat'
  | 'daylight-gilt-sheen'
  | 'daylight-pearl-prism'
  | 'starlight-firmament';

export type RibbonArch =
  | 'ribbon-flat'
  | 'double-rail'
  | 'triple-rail'
  | 'hollow-channel'
  | 'chromatic-split'
  | 'braided-wave'
  | 'zigzag-bolt'
  | 'railroad-ties'
  | 'dot-beads'
  | 'prismatic-band'
  | 'metallic-sheen'
  | 'plasma-core'
  | 'stitch-ribbon'
  | 'glass-bar'
  | 'calligraphic-ribbon';

export type RibbonMarker = 'none' | 'circle' | 'diamond' | 'pill' | 'chevron' | 'ring';

export interface BetaVaultEdition {
  id: string;
  name: string;
  subtitle: string;
  mode: 'dark' | 'light';
  finish: SurfaceFinish;
  reactiveMode: ReactiveMode;
  ribbonArch: RibbonArch;
  ribbonMarker: RibbonMarker;
  fontFamily: StudioFontFamily;
  theme: ThemePreset;
  style: StudioStylePreset;
}

export const REACTIVE_MODE_LIST: Array<{ id: ReactiveMode; label: string; description: string }> = [
  { id: 'none', label: 'Classic Matte (Off)', description: 'Zero cursor glare or rim animation.' },
  { id: 'cursor-specular-prism', label: 'Obsidian Specular Prism', description: 'Subtle platinum-violet cursor glare across node surfaces.' },
  { id: 'cursor-chrome-sweep', label: 'Liquid Mercury Chrome Sweep', description: 'Diagonal brushed metallic highlight tracking the pointer.' },
  { id: 'prismatic-refraction', label: 'Dichroic Rainbow Rim (Dark)', description: 'Animated 360-degree optical prism border refraction.' },
  { id: 'warm-gilt-glint', label: 'Horology 24K Gilt Glint', description: 'Warm antique brass specular catchlight on dark cards.' },
  { id: 'bio-phosphor-wake', label: 'Bioluminescent Phosphor', description: 'Frosted deep-sea glass with calm breathing phosphor aura.' },
  { id: 'telemetry-heartbeat', label: 'Crimson Carbon Telemetry', description: 'Machined carbon crosshatch with subtle telemetry pulse.' },
  { id: 'daylight-gilt-sheen', label: 'Chancery Daylight Gilt', description: 'Archival paper grain with warm amber pointer sheen.' },
  { id: 'daylight-pearl-prism', label: 'Opaline Pearl Prism (Light)', description: 'Daylight nacre sheen with delicate iridescent glass rim.' },
  { id: 'starlight-firmament', label: 'Celestial Firmament Rim', description: 'Deep astral indigo speckle with cool indigo glow.' },
];

export const RIBBON_PRESETS: Array<{
  id: string;
  name: string;
  category: string;
  arch: RibbonArch;
  marker: RibbonMarker;
  width: number;
  glow: number;
}> = [
  { id: 'rib-plasma', name: 'White-Hot Plasma Core', category: 'Plasma', arch: 'plasma-core', marker: 'pill', width: 3.0, glow: 80 },
  { id: 'rib-chrome', name: 'Liquid Chrome Band', category: 'Metallic', arch: 'metallic-sheen', marker: 'pill', width: 2.8, glow: 55 },
  { id: 'rib-prism', name: 'Dichroic Rainbow Prism', category: 'Prismatic', arch: 'prismatic-band', marker: 'pill', width: 3.0, glow: 75 },
  { id: 'rib-gold', name: 'Gold Foil Trace', category: 'Metallic', arch: 'metallic-sheen', marker: 'circle', width: 3.0, glow: 60 },
  { id: 'rib-bio', name: 'Bioluminescent Tide', category: 'Plasma', arch: 'hollow-channel', marker: 'circle', width: 3.2, glow: 70 },
  { id: 'rib-ecg', name: 'Heartbeat ECG Bolt', category: 'Plasma', arch: 'zigzag-bolt', marker: 'diamond', width: 2.4, glow: 65 },
  { id: 'rib-silk', name: 'Gold-Trim Silk Tape', category: 'Silk', arch: 'stitch-ribbon', marker: 'pill', width: 3.0, glow: 25 },
  { id: 'rib-nacre', name: 'Opaline Nacre Stream', category: 'Prismatic', arch: 'glass-bar', marker: 'pill', width: 3.4, glow: 55 },
  { id: 'rib-double', name: 'Brushed Titanium Dual Rail', category: 'Circuit', arch: 'double-rail', marker: 'diamond', width: 3.0, glow: 40 },
  { id: 'rib-triple', name: 'Tri-Lane Fibre Trunk', category: 'Circuit', arch: 'triple-rail', marker: 'circle', width: 3.4, glow: 50 },
  { id: 'rib-cmy', name: 'RGB Chromatic Split', category: 'Prismatic', arch: 'chromatic-split', marker: 'diamond', width: 2.5, glow: 65 },
  { id: 'rib-braid', name: 'Double-Helix Braid', category: 'Braided', arch: 'braided-wave', marker: 'circle', width: 2.6, glow: 50 },
  { id: 'rib-ties', name: 'Gunmetal Riveted Track', category: 'Braided', arch: 'railroad-ties', marker: 'circle', width: 2.8, glow: 35 },
  { id: 'rib-beads', name: 'Telemetry Pulse Beads', category: 'Kinetic', arch: 'dot-beads', marker: 'ring', width: 2.6, glow: 55 },
  { id: 'rib-ink', name: 'Calligraphic Ink Stream', category: 'Silk', arch: 'calligraphic-ribbon', marker: 'chevron', width: 2.8, glow: 30 },
  { id: 'rib-clean', name: 'Minimalist Precision Line', category: 'Glass', arch: 'ribbon-flat', marker: 'circle', width: 2.2, glow: 20 },
];

export const CURATED_FOUNDRY_FONTS: Array<{
  name: string;
  pack: string;
  cssFamily: string;
  sampleNote: string;
}> = [
  { name: 'Inter (Clean Studio)', pack: 'Editorial', cssFamily: 'Inter, system-ui, sans-serif', sampleNote: 'Crisp high-DPI modern interface' },
  { name: 'Georgia (Archival Press)', pack: 'Editorial', cssFamily: 'Georgia, "Palatino Linotype", serif', sampleNote: 'Classic literary book typography' },
  { name: 'Palatino (Chancery Serif)', pack: 'Legal & Print', cssFamily: '"Palatino Linotype", "Book Antiqua", Georgia, serif', sampleNote: 'Authoritative legal & historical essays' },
  { name: 'JetBrains Mono (Telemetry)', pack: 'Technical', cssFamily: '"JetBrains Mono", "Fira Code", ui-monospace, monospace', sampleNote: 'Precision code & structural telemetry' },
  { name: 'Avenir Next (Swiss Grid)', pack: 'Architectural', cssFamily: '"Avenir Next", "Helvetica Neue", Arial, sans-serif', sampleNote: 'Geometric modernist clarity' },
  { name: 'Optima (Humanist Book)', pack: 'Editorial', cssFamily: 'Optima, Candara, "Noto Sans", sans-serif', sampleNote: 'Warm flare-serif humanist cadence' },
  { name: 'Rockwell (Slab Press)', pack: 'Display', cssFamily: 'Rockwell, "Courier New", serif', sampleNote: 'Heavy newspaper & dossier slab headers' },
  { name: 'Trebuchet MS (Machined)', pack: 'Architectural', cssFamily: '"Trebuchet MS", "Segoe UI", sans-serif', sampleNote: 'Tight chamfered studio legibility' },
];

function makeBetaEdition(spec: {
  id: string;
  name: string;
  subtitle: string;
  mode: 'dark' | 'light';
  finish: SurfaceFinish;
  reactiveMode: ReactiveMode;
  ribbonArch: RibbonArch;
  ribbonMarker: RibbonMarker;
  fontFamily: StudioFontFamily;
  radius: number;
  canvasBg: string;
  canvasDot: string;
  bg: string;
  surface: string;
  border: string;
  borderStrong: string;
  text: string;
  muted: string;
  accent: string;
}): BetaVaultEdition {
  const theme: ThemePreset = {
    id: `vault-theme-${spec.id}`,
    name: `${spec.name}`,
    mode: spec.mode,
    builtIn: true,
    description: spec.subtitle,
    tokens: {
      canvasBg: spec.canvasBg,
      canvasDot: spec.canvasDot,
      bg: spec.bg,
      surface: spec.surface,
      border: spec.border,
      borderStrong: spec.borderStrong,
      text: spec.text,
      muted: spec.muted,
      accent: spec.accent,
    },
  };
  const style: StudioStylePreset = {
    id: `vault-style-${spec.id}`,
    name: `${spec.name} Style`,
    recommendedMode: spec.mode,
    builtIn: true,
    description: `${spec.subtitle} with ${spec.ribbonArch} reactive ribbons.`,
    tokens: {
      fontFamily: spec.fontFamily,
      surfaceFinish: spec.finish,
      reactiveMode: spec.reactiveMode,
      ribbonArch: spec.ribbonArch,
      ribbonMarker: spec.ribbonMarker,
      alwaysAnimateWires: true,
      cardRadiusPx: spec.radius,
      buttonShape: spec.radius >= 12 ? 'pill' : spec.radius <= 6 ? 'sharp' : 'rounded',
      borderWidthPx: 1.25,
      cardShadow: spec.mode === 'dark' ? 'neon' : 'elevated',
      nodeUnderGlow: spec.mode === 'dark' ? 52 : 28,
      activeBorderPulse: true,
      wireWidthPx: 2.8,
      wireIdlePattern: 'glow',
      wireActivePattern: 'packets',
      wireIdleGlow: spec.mode === 'dark' ? 58 : 34,
      wireActiveGlow: 96,
      packetSpeed: 'normal',
      compactDensity: false,
    },
  };
  return {
    id: spec.id,
    name: spec.name,
    subtitle: spec.subtitle,
    mode: spec.mode,
    finish: spec.finish,
    reactiveMode: spec.reactiveMode,
    ribbonArch: spec.ribbonArch,
    ribbonMarker: spec.ribbonMarker,
    fontFamily: spec.fontFamily,
    theme,
    style,
  };
}

export const BETA_VAULT_EDITIONS: BetaVaultEdition[] = [
  makeBetaEdition({
    id: 'obsidian-sovereign',
    name: 'Obsidian Sovereign',
    subtitle: 'Dark Mirror · Platinum-Violet Specular Glare',
    mode: 'dark',
    finish: 'obsidian-crystal',
    reactiveMode: 'cursor-specular-prism',
    ribbonArch: 'plasma-core',
    ribbonMarker: 'pill',
    fontFamily: 'serif',
    radius: 10,
    canvasBg: '#06070a',
    canvasDot: '#1c2230',
    bg: '#040508',
    surface: '#0e1118',
    border: '#242b3d',
    borderStrong: '#394461',
    text: '#f4f6fb',
    muted: '#98a2b8',
    accent: '#c084fc',
  }),
  makeBetaEdition({
    id: 'liquid-mercury',
    name: 'Liquid Mercury Chrome',
    subtitle: 'Forged Titanium · Brushed Chrome Sweep',
    mode: 'dark',
    finish: 'brushed-metal',
    reactiveMode: 'cursor-chrome-sweep',
    ribbonArch: 'metallic-sheen',
    ribbonMarker: 'pill',
    fontFamily: 'geometric',
    radius: 8,
    canvasBg: '#0a0d11',
    canvasDot: '#232c38',
    bg: '#07090d',
    surface: '#141921',
    border: '#2e3746',
    borderStrong: '#475569',
    text: '#f1f5f9',
    muted: '#94a3b8',
    accent: '#7dd3fc',
  }),
  makeBetaEdition({
    id: 'dichroic-prism',
    name: 'Dichroic Prism Atelier',
    subtitle: 'Optical Glass · 360-Degree Rainbow Rim',
    mode: 'dark',
    finish: 'obsidian-crystal',
    reactiveMode: 'prismatic-refraction',
    ribbonArch: 'prismatic-band',
    ribbonMarker: 'pill',
    fontFamily: 'geometric',
    radius: 12,
    canvasBg: '#070812',
    canvasDot: '#242147',
    bg: '#05060d',
    surface: '#101124',
    border: '#2b2859',
    borderStrong: '#433e85',
    text: '#f8f7ff',
    muted: '#a5a2d6',
    accent: '#e879f9',
  }),
  makeBetaEdition({
    id: 'horology-brass',
    name: 'Horology Brass Atelier',
    subtitle: '24K Burnished Brass · Warm Gilt Glint',
    mode: 'dark',
    finish: 'metallic',
    reactiveMode: 'warm-gilt-glint',
    ribbonArch: 'metallic-sheen',
    ribbonMarker: 'circle',
    fontFamily: 'serif',
    radius: 8,
    canvasBg: '#0f0c08',
    canvasDot: '#332818',
    bg: '#0a0805',
    surface: '#1a150e',
    border: '#3a2e1c',
    borderStrong: '#59462a',
    text: '#fcf5e6',
    muted: '#b8a586',
    accent: '#eab308',
  }),
  makeBetaEdition({
    id: 'bioluminescent-abyss',
    name: 'Bioluminescent Abyss',
    subtitle: 'Frosted Bio-Glass · Phosphor Wake',
    mode: 'dark',
    finish: 'frosted-glass',
    reactiveMode: 'bio-phosphor-wake',
    ribbonArch: 'hollow-channel',
    ribbonMarker: 'circle',
    fontFamily: 'humanist',
    radius: 13,
    canvasBg: '#030b10',
    canvasDot: '#103042',
    bg: '#02070a',
    surface: '#081822',
    border: '#12384c',
    borderStrong: '#1e5470',
    text: '#ecfeff',
    muted: '#7fb4c9',
    accent: '#2dd4bf',
  }),
  makeBetaEdition({
    id: 'crimson-carbon',
    name: 'Crimson Carbon Overdrive',
    subtitle: 'Machined Carbon Weave · ECG Telemetry Pulse',
    mode: 'dark',
    finish: 'machined-graphite',
    reactiveMode: 'telemetry-heartbeat',
    ribbonArch: 'zigzag-bolt',
    ribbonMarker: 'diamond',
    fontFamily: 'mono',
    radius: 6,
    canvasBg: '#0c080a',
    canvasDot: '#331820',
    bg: '#080506',
    surface: '#160e12',
    border: '#3b1c26',
    borderStrong: '#5c2b3b',
    text: '#fff1f2',
    muted: '#c9959e',
    accent: '#f43f5e',
  }),
  makeBetaEdition({
    id: 'ivory-chancery-gilt',
    name: 'Ivory Chancery Gilt',
    subtitle: 'Light Archival Prestige · Warm Gilt Sheen',
    mode: 'light',
    finish: 'paper-grain',
    reactiveMode: 'daylight-gilt-sheen',
    ribbonArch: 'stitch-ribbon',
    ribbonMarker: 'pill',
    fontFamily: 'serif',
    radius: 6,
    canvasBg: '#efe9db',
    canvasDot: '#cfc4aa',
    bg: '#f7f2e7',
    surface: '#fffdf7',
    border: '#dcd2ba',
    borderStrong: '#bfb295',
    text: '#171410',
    muted: '#665b4c',
    accent: '#b45309',
  }),
  makeBetaEdition({
    id: 'opaline-pearl',
    name: 'Opaline Pearl Refraction',
    subtitle: 'Light Nacre Prism · Iridescent Glass Rim',
    mode: 'light',
    finish: 'frosted-glass',
    reactiveMode: 'daylight-pearl-prism',
    ribbonArch: 'glass-bar',
    ribbonMarker: 'pill',
    fontFamily: 'humanist',
    radius: 13,
    canvasBg: '#eef0f6',
    canvasDot: '#c9cfe0',
    bg: '#f6f7fb',
    surface: '#ffffff',
    border: '#dbe0ef',
    borderStrong: '#b8c1db',
    text: '#151624',
    muted: '#5a5f78',
    accent: '#7c3aed',
  }),
  makeBetaEdition({
    id: 'celestial-firmament',
    name: 'Celestial Firmament Vault',
    subtitle: 'Honed Astral Stone · Starlight Rim',
    mode: 'dark',
    finish: 'honed-stone',
    reactiveMode: 'starlight-firmament',
    ribbonArch: 'plasma-core',
    ribbonMarker: 'pill',
    fontFamily: 'serif',
    radius: 10,
    canvasBg: '#060914',
    canvasDot: '#1b264d',
    bg: '#04060d',
    surface: '#0e142b',
    border: '#212e5e',
    borderStrong: '#34478a',
    text: '#eef2ff',
    muted: '#95a3d6',
    accent: '#818cf8',
  }),
  // Signature edition: the only Vault suite that pairs old gold with a cold
  // serpent-scale canvas, and the only one using the braided-wave connector arch.
  makeBetaEdition({
    id: 'serpent-court',
    name: 'Serpent Court',
    subtitle: 'Basalt Glass · Serpentscale Grain · Old Gold',
    mode: 'dark',
    finish: 'honed-stone',
    reactiveMode: 'warm-gilt-glint',
    ribbonArch: 'braided-wave',
    ribbonMarker: 'diamond',
    fontFamily: 'serif',
    radius: 12,
    canvasBg: '#070b0a',
    canvasDot: '#16211d',
    bg: '#040706',
    surface: '#0e1512',
    border: '#1d2a25',
    borderStrong: '#33473f',
    text: '#f0ece0',
    muted: '#93a19a',
    accent: '#c9a227',
  }),
];

export const BETA_VAULT_THEMES: ThemePreset[] = BETA_VAULT_EDITIONS.map((e) => e.theme);
export const BETA_VAULT_STYLES: StudioStylePreset[] = BETA_VAULT_EDITIONS.map((e) => e.style);

// Curated Extended Theme Collection (31 additional palettes -> 10 core + 10 Vault + 31 Extended = 51 themes total)
const EXTENDED_RAW: Array<[string, string, 'dark' | 'light', string, string, string, string, string, string, string]> = [
  ['Carbon Precision', 'Metallic', 'dark', '#0c0b0a', '#26221e', '#141210', '#2c2620', '#f3efe9', '#9c9286', '#e67e3e'],
  ['Aerospace Titanium', 'Metallic', 'dark', '#101317', '#2a313b', '#1a1f26', '#313946', '#eef2f6', '#98a4b5', '#67e8f9'],
  ['Oxidised Verdigris', 'Metallic', 'dark', '#120c0a', '#33211b', '#1e1411', '#3c2720', '#f9ede7', '#c29e91', '#2dd4bf'],
  ['Cold Forged Gunmetal', 'Metallic', 'dark', '#0d0f12', '#252930', '#16191f', '#2a303a', '#e8ecf2', '#8d96a6', '#f97316'],
  ['Rose-Gold Atelier', 'Metallic', 'dark', '#130e11', '#33242d', '#1d151a', '#3a2a34', '#fdf2f6', '#c2a3b3', '#f4a6b8'],
  ['Damascus Folded Steel', 'Metallic', 'dark', '#0c0e11', '#232933', '#151920', '#29313d', '#edf2f7', '#95a3b8', '#93c5fd'],
  ['Anodised Cobalt Alloy', 'Metallic', 'dark', '#080d18', '#1d2c4d', '#101a2e', '#1e3259', '#eff6ff', '#93b0db', '#3b82f6'],
  ['Pewter Foundry Daylight', 'Metallic', 'light', '#e5e8ec', '#bec5cf', '#f8f9fb', '#cfd5de', '#14181f', '#4b5563', '#334155'],
  ['Sterling Mercury Light', 'Metallic', 'light', '#eaeef3', '#c2ccd9', '#ffffff', '#d1dbe8', '#0f172a', '#475569', '#0284c7'],
  ['Oil-Slick Iridescence', 'Prismatic', 'dark', '#070a0d', '#1e2d38', '#0f151b', '#233645', '#f0fdf9', '#8eb8c2', '#34d399'],
  ['Opaline Aurora Borealis', 'Prismatic', 'dark', '#060e14', '#183447', '#0c1b26', '#1a3a52', '#ecfeff', '#8cc2d4', '#22d3ee'],
  ['Bismuth Hopper Crystal', 'Prismatic', 'dark', '#0e0a12', '#332242', '#181120', '#3a284d', '#faf5ff', '#baa3d4', '#f59e0b'],
  ['Holographic Collector Foil', 'Prismatic', 'dark', '#0c0c10', '#2a2a38', '#16161f', '#313147', '#f8fafc', '#a5a6c4', '#a78bfa'],
  ['Spectral Rose Quartz', 'Prismatic', 'dark', '#120c10', '#36222e', '#1e131a', '#402837', '#fff1f5', '#c9a1b5', '#fb7185'],
  ['Chromatic Split CMY', 'Prismatic', 'dark', '#090712', '#261b47', '#120e24', '#2d2259', '#f5f3ff', '#a79cd9', '#06b6d4'],
  ['Mother of Pearl Light', 'Prismatic', 'light', '#f3eff5', '#d6cce0', '#ffffff', '#e2d9eb', '#1e1629', '#5f5273', '#9333ea'],
  ['Prism Alabaster Light', 'Prismatic', 'light', '#eef2f7', '#cad4e3', '#ffffff', '#d8e1ee', '#0f172a', '#475569', '#ec4899'],
  ['Cymatic Resonance', 'Reactive', 'dark', '#060c14', '#16304d', '#0b1726', '#173457', '#e0f2fe', '#7eb2d6', '#38bdf8'],
  ['Neural Synapse Conduit', 'Reactive', 'dark', '#090714', '#241c4d', '#120e26', '#2b225c', '#f3f0ff', '#9e94d4', '#8b5cf6'],
  ['High-Voltage Plasma', 'Reactive', 'dark', '#0a0612', '#33174d', '#150c24', '#3c1b5c', '#fdf4ff', '#c09bd6', '#f43f5e'],
  ['Abyssal Sonar Radar', 'Reactive', 'dark', '#040f0a', '#113825', '#081c13', '#13422c', '#ecfdf5', '#7ab89b', '#10b981'],
  ['Kinetic Amber Reactor', 'Reactive', 'dark', '#110c06', '#362511', '#1c140b', '#3d2b15', '#fffbeb', '#c7ae87', '#f59e0b'],
  ['Thermal Forged Surge', 'Reactive', 'dark', '#120906', '#3d1e12', '#1f100b', '#472417', '#fff7ed', '#cc9e8b', '#f97316'],
  ['Quantum Lattice Light', 'Reactive', 'light', '#ebf0f7', '#bfd0e6', '#ffffff', '#cedced', '#0f172a', '#475569', '#4f46e5'],
  ['Technical Blueprint', 'Studio', 'dark', '#0a1b33', '#1e4273', '#0f2545', '#1f4780', '#f0f8ff', '#9bc2eb', '#38bdf8'],
  ['Editorial Press Charcoal', 'Studio', 'dark', '#121110', '#2e2c29', '#1c1b19', '#36332f', '#f5f3ef', '#a8a299', '#eab308'],
  ['Walnut & Brass Study', 'Studio', 'dark', '#120e0b', '#30251d', '#1c1611', '#382c22', '#faf3eb', '#b8a28f', '#f59e0b'],
  ['Monolith Zero-Noise', 'Studio', 'dark', '#0a0a0b', '#222226', '#141416', '#28282d', '#fafafa', '#9c9ca6', '#e4e4e7'],
  ['Porcelain Kiln Celadon', 'Daylight', 'light', '#edf1ee', '#c4d1c7', '#ffffff', '#d5e0d8', '#142119', '#4d6356', '#047857'],
  ['Botanical Conservatory', 'Daylight', 'light', '#eff2eb', '#c7d1bd', '#fdfef9', '#d9e0d0', '#1b2616', '#55634d', '#0d9488'],
  ['Sunlit Limestone Desk', 'Daylight', 'light', '#edece7', '#c9c6bc', '#ffffff', '#dcd9cf', '#14161a', '#52565e', '#1d4ed8'],
];

export const EXTENDED_PREMIUM_THEMES: Array<ThemePreset & { category: string }> = EXTENDED_RAW.map(
  ([name, category, mode, canvasBg, canvasDot, surface, border, text, muted, accent], i) => ({
    id: `ext-theme-${i + 1}`,
    name,
    category,
    mode,
    builtIn: true,
    description: `${category} ${mode} atelier palette.`,
    tokens: {
      canvasBg,
      canvasDot,
      bg: mode === 'dark' ? canvasBg : '#f6f7f9',
      surface,
      border,
      borderStrong: border,
      text,
      muted,
      accent,
    },
  })
);