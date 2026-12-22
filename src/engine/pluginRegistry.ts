import type { ThemePreset } from '@/theme/themeEngine';
import type { StudioStylePreset } from '@/theme/styleEngine';

export type MarketplaceItemKind = 'node-pack' | 'plugin' | 'theme' | 'style';

export interface MarketplacePackage {
  id: string;
  name: string;
  kind: MarketplaceItemKind;
  author: string;
  priceLabel: 'Free' | string;
  tier: 'free' | 'pro' | 'paid';
  category: string;
  description: string;
  includes: string[];
  themePayload?: ThemePreset;
  stylePayload?: StudioStylePreset;
}

export const MARKETPLACE_CATALOG: MarketplacePackage[] = [
  {
    id: 'pkg-legal-discovery',
    name: 'Legal Discovery & Contradiction Suite',
    kind: 'node-pack',
    author: 'Graphite Official',
    priceLabel: 'Free (Open Core)',
    tier: 'free',
    category: 'Legal & Compliance',
    description:
      'Cross-reference depositions, contracts, exhibits, and timelines to flag factual contradictions, missing clauses, and date conflicts.',
    includes: ['Legal Cross-Reference Auditor', 'Word / Office Doc Node', 'Legal Audit Preset'],
  },
  {
    id: 'pkg-finance-ledger',
    name: 'Finance, Payroll & Reconciliation Pack',
    kind: 'node-pack',
    author: 'Graphite Official',
    priceLabel: 'Pro Pack',
    tier: 'pro',
    category: 'Business & Finance',
    description:
      'Structured Spreadsheet/Ledger grids, SQLite database lookup nodes, and automated reconciliation report templates for payroll and financial ops.',
    includes: ['Spreadsheet / Ledger Node', 'SQLite Database Node', 'Financial Briefing Preset'],
  },
  {
    id: 'pkg-google-workspace',
    name: 'Google Workspace & Mail Bridge',
    kind: 'plugin',
    author: 'Graphite Official',
    priceLabel: 'Free (Open Core)',
    tier: 'free',
    category: 'Connectors',
    description:
      'Connect Google Drive, Docs, and Gmail via Desktop OAuth 2.0 PKCE plus an in-app Email Reader & Reply Drafter node.',
    includes: ['Google Workspace Node', 'In-App Email Reader & Drafter', 'Desktop OAuth PKCE'],
  },
  {
    id: 'pkg-web-researcher',
    name: 'Live Web Browser & Citation Capture',
    kind: 'plugin',
    author: 'Graphite Official',
    priceLabel: 'Free (Open Core)',
    tier: 'free',
    category: 'Research & Web',
    description:
      'Inspect live web pages inside a canvas node and extract clean Markdown text straight into Canon, Legal Audit, or Memory Bank pipelines.',
    includes: ['Web Browser & Reader Node', 'CORS-free Desktop Fetch'],
  },
  {
    id: 'pkg-theme-copper-noir',
    name: 'Theme: Copper Noir Press',
    kind: 'theme',
    author: 'Community Creator',
    priceLabel: 'Free',
    tier: 'free',
    category: 'Themes',
    description: 'Deep espresso charcoal paired with warm burnished copper highlights for long night edits.',
    includes: ['Dark Colour Palette', 'Tunable Accent'],
    themePayload: {
      id: 'mkt-copper-noir',
      name: 'Copper Noir Press',
      mode: 'dark',
      builtIn: false,
      description: 'Espresso charcoal with burnished copper highlights.',
      tokens: {
        canvasBg: '#110d0b',
        canvasDot: '#2d211b',
        bg: '#090706',
        surface: '#1a1411',
        border: '#2e231d',
        borderStrong: '#4a382e',
        text: '#f5ebe0',
        muted: '#b09a89',
        accent: '#d97742',
      },
    },
  },
  {
    id: 'pkg-theme-ivory-chancery',
    name: 'Theme: Ivory Chancery',
    kind: 'theme',
    author: 'Graphite Official',
    priceLabel: '$9 One-Time',
    tier: 'paid',
    category: 'Themes',
    description: 'High-contrast legal parchment aesthetic designed for print-length contract and brief reviews.',
    includes: ['Light Colour Palette', 'Print-Friendly Contrast'],
    themePayload: {
      id: 'mkt-ivory-chancery',
      name: 'Ivory Chancery',
      mode: 'light',
      builtIn: false,
      description: 'Crisp legal ivory with navy ink accents.',
      tokens: {
        canvasBg: '#f1efe8',
        canvasDot: '#ccc7b9',
        bg: '#f9f7f2',
        surface: '#ffffff',
        border: '#ded9cc',
        borderStrong: '#b8b1a0',
        text: '#141923',
        muted: '#525b6b',
        accent: '#1d4ed8',
      },
    },
  },
  {
    id: 'pkg-theme-obsidian-gold',
    name: 'Theme: Obsidian Gold Atelier',
    kind: 'theme',
    author: 'Graphite Official',
    priceLabel: '$7 One-Time',
    tier: 'paid',
    category: 'Themes',
    description: 'Jet-black obsidian desk trimmed with antique 18k burnished gold highlights.',
    includes: ['Dark Colour Palette', 'Luxury Studio Contrast'],
    themePayload: {
      id: 'mkt-obsidian-gold',
      name: 'Obsidian Gold Atelier',
      mode: 'dark',
      builtIn: false,
      description: 'Jet obsidian with warm burnished gold accents.',
      tokens: {
        canvasBg: '#09090b',
        canvasDot: '#27241d',
        bg: '#050507',
        surface: '#121114',
        border: '#27231b',
        borderStrong: '#443c2b',
        text: '#faf6ec',
        muted: '#a89f8d',
        accent: '#eab308',
      },
    },
  },
  {
    id: 'pkg-theme-kyoto-crimson',
    name: 'Theme: Kyoto Crimson Ink',
    kind: 'theme',
    author: 'Graphite Official',
    priceLabel: '$7 One-Time',
    tier: 'paid',
    category: 'Themes',
    description: 'Sumi-ink charcoal backdrop paired with sharp cinnabar crimson telemetry accents.',
    includes: ['Dark Colour Palette', 'High-Contrast Redlines'],
    themePayload: {
      id: 'mkt-kyoto-crimson',
      name: 'Kyoto Crimson Ink',
      mode: 'dark',
      builtIn: false,
      description: 'Sumi-ink charcoal with cinnabar crimson accents.',
      tokens: {
        canvasBg: '#0e0b0d',
        canvasDot: '#2e1d22',
        bg: '#080607',
        surface: '#181215',
        border: '#302026',
        borderStrong: '#4d323c',
        text: '#f8eff1',
        muted: '#b0949c',
        accent: '#e11d48',
      },
    },
  },
  {
    id: 'pkg-theme-nordic-ivory',
    name: 'Theme: Nordic Ivory Glass',
    kind: 'theme',
    author: 'Graphite Official',
    priceLabel: '$5 One-Time',
    tier: 'paid',
    category: 'Themes',
    description: 'Cool Scandinavian daylight alabaster with glacial cyan-indigo controls.',
    includes: ['Light Colour Palette', 'Low-Glare Daylight'],
    themePayload: {
      id: 'mkt-nordic-ivory',
      name: 'Nordic Ivory Glass',
      mode: 'light',
      builtIn: false,
      description: 'Scandinavian daylight alabaster with glacier indigo.',
      tokens: {
        canvasBg: '#ecf1f6',
        canvasDot: '#c5d2e0',
        bg: '#f6f8fb',
        surface: '#ffffff',
        border: '#d6e0ec',
        borderStrong: '#b0c2d6',
        text: '#0f172a',
        muted: '#4b5c73',
        accent: '#4f46e5',
      },
    },
  },
  {
    id: 'pkg-style-astral-pulse-pro',
    name: 'Style: Astral Pulse Pro (Dark Glow)',
    kind: 'style',
    author: 'Graphite Official',
    priceLabel: '$7 One-Time',
    tier: 'paid',
    category: 'Studio Styles',
    description: 'Deep node under-glow, active pulsing node borders, and laser-core glowing data packets.',
    includes: ['85% Node Under-Glow', 'Active Border Pulse', 'Laser Data Packets'],
    stylePayload: {
      id: 'mkt-astral-pulse-pro',
      name: 'Astral Pulse Pro',
      recommendedMode: 'dark',
      builtIn: false,
      description: 'Deep node under-glow with pulsing borders and laser packets.',
      tokens: {
        fontFamily: 'geometric',
        fontScale: 1,
        cardRadiusPx: 16,
        buttonShape: 'pill',
        borderWidthPx: 1.5,
        cardShadow: 'neon',
        nodeUnderGlow: 85,
        activeBorderPulse: true,
        wireWidthPx: 3,
        wireIdlePattern: 'glow',
        wireActivePattern: 'laser',
        wireIdleGlow: 75,
        wireActiveGlow: 100,
        packetSpeed: 'fast',
        compactDensity: false,
      },
    },
  },
  {
    id: 'pkg-style-alabaster-aura-pro',
    name: 'Style: Alabaster Aura Pro (Light Glow)',
    kind: 'style',
    author: 'Graphite Official',
    priceLabel: '$7 One-Time',
    tier: 'paid',
    category: 'Studio Styles',
    description: 'Refined daylight studio style with crisp node under-glow, active pulsing frames, and luminous prism packets.',
    includes: ['65% Daylight Under-Glow', 'Active Border Pulse', 'Prism Packets'],
    stylePayload: {
      id: 'mkt-alabaster-aura-pro',
      name: 'Alabaster Aura Pro',
      recommendedMode: 'light',
      builtIn: false,
      description: 'Daylight studio aura with pulsing active frames and prism packets.',
      tokens: {
        fontFamily: 'humanist',
        fontScale: 1,
        cardRadiusPx: 16,
        buttonShape: 'pill',
        borderWidthPx: 1.5,
        cardShadow: 'neon',
        nodeUnderGlow: 65,
        activeBorderPulse: true,
        wireWidthPx: 2.8,
        wireIdlePattern: 'glow',
        wireActivePattern: 'packets',
        wireIdleGlow: 55,
        wireActiveGlow: 100,
        packetSpeed: 'normal',
        compactDensity: false,
      },
    },
  },
  {
    id: 'pkg-style-holo-conduit',
    name: 'Style: Holographic Conduit',
    kind: 'style',
    author: 'Community Creator',
    priceLabel: 'Free',
    tier: 'free',
    category: 'Studio Styles',
    description: 'Luminous 3px neon conduits with rapid active data packets and sleek rounded cards.',
    includes: ['Glowing Idle Wires', 'Fast Active Data Packets', 'Geometric UI'],
    stylePayload: {
      id: 'mkt-holo-conduit',
      name: 'Holographic Conduit',
      recommendedMode: 'dark',
      builtIn: false,
      description: 'High-energy luminous conduits with rapid packet pulses.',
      tokens: {
        fontFamily: 'geometric',
        cardRadiusPx: 16,
        buttonShape: 'pill',
        borderWidthPx: 1.5,
        cardShadow: 'neon',
        nodeUnderGlow: 60,
        activeBorderPulse: true,
        wireWidthPx: 3,
        wireIdlePattern: 'glow',
        wireActivePattern: 'packets',
        wireIdleGlow: 70,
        wireActiveGlow: 100,
        packetSpeed: 'fast',
        compactDensity: false,
      },
    },
  },
  {
    id: 'pkg-vertical-pro-business',
    name: 'Real Estate, HR, Consulting & Compliance Bundle',
    kind: 'node-pack',
    author: 'Graphite Official',
    priceLabel: 'Business / Enterprise',
    tier: 'pro',
    category: 'Business & Operations',
    description:
      'Templates and compliance checklists for property/lease audits, HR policy & offer letters, consulting SOWs, tax prep, and medical/clinic admin documentation.',
    includes: ['Lease & Real Estate Audit', 'HR & Recruiting Pack', 'Tax & Accounting Prep', 'Consulting SOW Suite'],
  },
];

const INSTALLED_KEY = 'graphite_installed_packages_v1';

export function loadInstalledPackageIds(): string[] {
  const defaults = ['pkg-legal-discovery', 'pkg-google-workspace', 'pkg-web-researcher'];
  if (typeof localStorage === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(INSTALLED_KEY);
    return raw ? (JSON.parse(raw) as string[]) : defaults;
  } catch {
    return defaults;
  }
}

export function saveInstalledPackageIds(ids: string[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(INSTALLED_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // Ignore quota errors
  }
}
