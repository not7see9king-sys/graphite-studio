import { useEffect, useState } from 'react';
import { Check, Crown, Moon, Palette, Plus, RotateCcw, Search, Sliders, Sparkles, Sun, Trash2, X, Zap } from 'lucide-react';
import { getPlatformAdapter } from '@/adapters';
import type { GpuMode, GraphicsPrefs } from '@/adapters/types';
import { useStudioStore } from '@/store/useStudioStore';
import {
  BETA_VAULT_EDITIONS,
  BETA_VAULT_STYLES,
  BETA_VAULT_THEMES,
  CURATED_FOUNDRY_FONTS,
  EXTENDED_PREMIUM_THEMES,
  REACTIVE_MODE_LIST,
  RIBBON_PRESETS,
  type ReactiveMode,
  type RibbonArch,
  type RibbonMarker,
} from '@/theme/premiumVault';
import {
  BUILT_IN_STYLES,
  FONT_STACKS,
  loadRenderPerformanceMode,
  saveRenderPerformanceMode,
  type ButtonShape,
  type PacketSpeed,
  type RenderPerformanceMode,
  type StudioFontFamily,
  type StudioStylePreset,
  type StudioStyleTokens,
  type SurfaceFinish,
  type WireActivePattern,
  type WireIdlePattern,
} from '@/theme/styleEngine';
import {
  BUILT_IN_THEMES,
  generateThemeFromSpectrum,
  type ThemePreset,
  type ThemeSpectrum,
  type ThemeTokens,
} from '@/theme/themeEngine';

const TOKEN_FIELDS: Array<{ key: keyof ThemeTokens; label: string }> = [
  { key: 'canvasBg', label: 'Canvas Background' },
  { key: 'canvasDot', label: 'Canvas Grid Dots' },
  { key: 'bg', label: 'App Background' },
  { key: 'surface', label: 'Cards & Panels' },
  { key: 'border', label: 'Subtle Borders' },
  { key: 'borderStrong', label: 'Input Borders' },
  { key: 'text', label: 'Primary Text' },
  { key: 'muted', label: 'Muted Labels' },
  { key: 'accent', label: 'Accent Colour' },
];

export function ThemeStudioModal() {
  const themeState = useStudioStore((s) => s.themeState);
  const styleState = useStudioStore((s) => s.styleState);
  const selectTheme = useStudioStore((s) => s.selectTheme);
  const tuneActiveTheme = useStudioStore((s) => s.tuneActiveTheme);
  const resetThemePreset = useStudioStore((s) => s.resetThemePreset);
  const createCustomTheme = useStudioStore((s) => s.createCustomTheme);
  const deleteCustomTheme = useStudioStore((s) => s.deleteCustomTheme);

  const selectStyle = useStudioStore((s) => s.selectStyle);
  const tuneActiveStyle = useStudioStore((s) => s.tuneActiveStyle);
  const resetStylePreset = useStudioStore((s) => s.resetStylePreset);
  const createCustomStyle = useStudioStore((s) => s.createCustomStyle);
  const deleteCustomStyle = useStudioStore((s) => s.deleteCustomStyle);

  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const showToast = useStudioStore((s) => s.showToast);

  const [tab, setTab] = useState<'themes' | 'vault' | 'styles'>('themes');
  const [themeQuery, setThemeQuery] = useState('');
  const [themeCat, setThemeCat] = useState<string>('All');
  const [newName, setNewName] = useState('');
  const [newMode, setNewMode] = useState<'dark' | 'light'>('dark');
  const [spectrum, setSpectrum] = useState<ThemeSpectrum>('metallic');
  const [spectrumHue, setSpectrumHue] = useState(205);
  const [newStyleName, setNewStyleName] = useState('');
  const [systemFonts, setSystemFonts] = useState<string[]>([]);
  const [perfMode, setPerfMode] = useState<RenderPerformanceMode>(() => loadRenderPerformanceMode());
  const [graphicsPrefs, setGraphicsPrefs] = useState<GraphicsPrefs | null>(null);

  useEffect(() => {
    void getPlatformAdapter()
      .listSystemFonts()
      .then((fonts) => {
        if (fonts.length > 0) setSystemFonts(fonts);
      });
    void getPlatformAdapter()
      .getGraphicsPrefs()
      .then((prefs) => setGraphicsPrefs(prefs))
      .catch(() => {});
  }, []);

  // Theme resolution (Core 10 + 9 Beta Vault + 31 Extended Atelier = 50 built-in + custom)
  const allThemes: ThemePreset[] = [
    ...BUILT_IN_THEMES,
    ...BETA_VAULT_THEMES,
    ...EXTENDED_PREMIUM_THEMES,
    ...themeState.customPresets,
  ];
  const baseActive = allThemes.find((t) => t.id === themeState.activeThemeId) ?? BUILT_IN_THEMES[0];
  const activeTokens: ThemeTokens = {
    ...baseActive.tokens,
    ...(themeState.overrides[baseActive.id] ?? {}),
  };
  const isTuned = Boolean(themeState.overrides[baseActive.id]);
  const darkPresets = BUILT_IN_THEMES.filter((t) => t.mode === 'dark');
  const lightPresets = BUILT_IN_THEMES.filter((t) => t.mode === 'light');
  const extendedFiltered = EXTENDED_PREMIUM_THEMES.filter((t) => {
    const matchCat = themeCat === 'All' || t.category === themeCat;
    const q = themeQuery.trim().toLowerCase();
    const matchQ = !q || t.name.toLowerCase().includes(q) || t.category.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  // Style resolution
  const allStyles: StudioStylePreset[] = [...BUILT_IN_STYLES, ...BETA_VAULT_STYLES, ...styleState.customStyles];
  const baseStyle = allStyles.find((st) => st.id === styleState.activeStyleId) ?? BUILT_IN_STYLES[0];
  const activeStyleTokens: StudioStyleTokens = {
    ...baseStyle.tokens,
    ...(styleState.overrides[baseStyle.id] ?? {}),
  };
  const isStyleTuned = Boolean(styleState.overrides[baseStyle.id]);

  const renderPresetCard = (preset: ThemePreset) => {
    const effectiveTokens = { ...preset.tokens, ...(themeState.overrides[preset.id] ?? {}) };
    const isActive = preset.id === themeState.activeThemeId;
    const tuned = Boolean(themeState.overrides[preset.id]);

    return (
      <div
        key={preset.id}
        className={`group relative rounded-xl border p-3 transition-all ${
          isActive
            ? 'border-sky-400 bg-sky-500/10 ring-1 ring-sky-400/50'
            : 'border-slate-800 bg-slate-950/70 hover:border-slate-600'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            selectTheme(preset.id);
            setNewMode(preset.mode);
          }}
          className="w-full text-left"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <span className="h-4 w-4 rounded-full border border-black/20" style={{ backgroundColor: effectiveTokens.canvasBg }} />
              <span className="h-4 w-4 rounded-full border border-black/20" style={{ backgroundColor: effectiveTokens.surface }} />
              <span className="h-4 w-4 rounded-full border border-black/20" style={{ backgroundColor: effectiveTokens.text }} />
              <span className="h-4 w-4 rounded-full border border-black/20" style={{ backgroundColor: effectiveTokens.accent }} />
            </div>
            <div className="flex items-center gap-1">
              {tuned && (
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-amber-400">
                  Tuned
                </span>
              )}
              {isActive && <Check className="h-3.5 w-3.5 text-sky-400" />}
            </div>
          </div>
          <div className="text-xs font-semibold text-slate-100">{preset.name}</div>
          <div className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-slate-400">{preset.description}</div>
        </button>

        {!preset.builtIn && (
          <button
            type="button"
            onClick={() => {
              deleteCustomTheme(preset.id);
              showToast(`Deleted custom theme "${preset.name}".`);
            }}
            className="absolute right-2 top-2 rounded p-1 text-slate-400 opacity-0 hover:bg-rose-500/20 hover:text-rose-400 group-hover:opacity-100"
            title="Delete custom theme"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        )}
      </div>
    );
  };

  const renderStyleCard = (preset: StudioStylePreset) => {
    const eff = { ...preset.tokens, ...(styleState.overrides[preset.id] ?? {}) };
    const isActive = preset.id === styleState.activeStyleId;
    const tuned = Boolean(styleState.overrides[preset.id]);
    const hasGlow = eff.wireIdleGlow >= 40;

    return (
      <div
        key={preset.id}
        className={`group relative rounded-xl border p-3 transition-all ${
          isActive
            ? 'border-sky-400 bg-sky-500/10 ring-1 ring-sky-400/50'
            : 'border-slate-800 bg-slate-950/70 hover:border-slate-600'
        }`}
      >
        <button type="button" onClick={() => selectStyle(preset.id)} className="w-full text-left">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-slate-300">
                {eff.fontFamily}
              </span>
              {hasGlow && (
                <span className="inline-flex items-center gap-0.5 rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-sky-300">
                  <Zap className="h-2.5 w-2.5" />
                  Glow + Packets
                </span>
              )}
              {preset.recommendedMode !== 'any' && (
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] capitalize text-slate-400">
                  {preset.recommendedMode}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              {tuned && (
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-amber-400">
                  Tuned
                </span>
              )}
              {isActive && <Check className="h-3.5 w-3.5 text-sky-400" />}
            </div>
          </div>
          <div className="text-xs font-semibold text-slate-100">{preset.name}</div>
          <div className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-slate-400">{preset.description}</div>
        </button>

        {!preset.builtIn && (
          <button
            type="button"
            onClick={() => {
              deleteCustomStyle(preset.id);
              showToast(`Deleted custom style "${preset.name}".`);
            }}
            className="absolute right-2 top-2 rounded p-1 text-slate-400 opacity-0 hover:bg-rose-500/20 hover:text-rose-400 group-hover:opacity-100"
            title="Delete custom style"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        )}
      </div>
    );
  };

  const handleSaveCustomTheme = () => {
    const label = newName.trim() || `${baseActive.name} Custom`;
    createCustomTheme(label, newMode, activeTokens);
    setNewName('');
    showToast(`Saved custom theme "${label}".`);
  };

  const handleSaveCustomStyle = () => {
    const label = newStyleName.trim() || `${baseStyle.name} Custom`;
    createCustomStyle(label, baseStyle.recommendedMode, activeStyleTokens);
    setNewStyleName('');
    showToast(`Saved custom studio style "${label}".`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Palette className="h-5 w-5 text-sky-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Graphite Theme Studio &amp; Style Customiser
              </h2>
              <p className="text-xs text-slate-400">
                Theme: <strong className="text-slate-200">{baseActive.name}</strong> - Style:{' '}
                <strong className="text-slate-200">{baseStyle.name}</strong> (shareable via Marketplace)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="Close theme studio"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Tabs: Colour Themes vs Beta Edition Vault vs Studio Styles & Reactive Ribbons */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 bg-slate-950/60 px-6 py-2.5 text-xs font-medium">
          <button
            type="button"
            onClick={() => setTab('themes')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 ${
              tab === 'themes' ? 'bg-sky-500 text-slate-950 font-semibold' : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Palette className="h-3.5 w-3.5" />
            Colour Themes ({BUILT_IN_THEMES.length + BETA_VAULT_THEMES.length + EXTENDED_PREMIUM_THEMES.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('vault')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 ${
              tab === 'vault'
                ? 'bg-amber-400 text-slate-950 font-semibold'
                : 'border border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
            }`}
          >
            <Crown className="h-3.5 w-3.5" />
            Beta Vault Editions ({BETA_VAULT_EDITIONS.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('styles')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 ${
              tab === 'styles' ? 'bg-sky-500 text-slate-950 font-semibold' : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            Styles, Reactive Surfaces &amp; Ribbons
          </button>
        </div>

        {tab === 'vault' ? (
          <div className="flex-1 overflow-y-auto p-6">
            <div className="mb-4 rounded-xl border border-amber-500/35 bg-amber-950/20 p-4 text-xs">
              <div className="flex items-center gap-2 font-semibold text-amber-200">
                <Crown className="h-4 w-4 text-amber-400" />
                Graphite Beta Edition Vault (9 Complete Theme + Reactive Surface + Ribbon Suites)
              </div>
              <p className="mt-1 text-slate-300">
                Click any Vault Edition below to apply its matched colour palette, pointer-tracked specular surface, architectural node material, and animated ribbon connectors in one step.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {BETA_VAULT_EDITIONS.map((ed) => {
                const isSelected =
                  themeState.activeThemeId === ed.theme.id && styleState.activeStyleId === ed.style.id;
                return (
                  <button
                    key={ed.id}
                    type="button"
                    onClick={() => {
                      selectTheme(ed.theme.id);
                      selectStyle(ed.style.id);
                      showToast(`Applied Beta Vault Edition: ${ed.name}`);
                    }}
                    className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                      isSelected
                        ? 'border-amber-400 bg-amber-500/10 ring-1 ring-amber-400/60'
                        : 'border-slate-800 bg-slate-950/75 hover:border-sky-400/60'
                    }`}
                  >
                    <div>
                      <div
                        className="mb-3 flex h-12 items-center justify-between rounded-lg border px-3"
                        style={{
                          backgroundColor: ed.theme.tokens.canvasBg,
                          borderColor: ed.theme.tokens.borderStrong,
                        }}
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-3 w-3 rounded-full"
                            style={{
                              backgroundColor: ed.theme.tokens.accent,
                              boxShadow: `0 0 10px ${ed.theme.tokens.accent}`,
                            }}
                          />
                          <span className="text-[11px] font-bold" style={{ color: ed.theme.tokens.text }}>
                            {ed.name}
                          </span>
                        </div>
                        <span
                          className="rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase"
                          style={{
                            backgroundColor: ed.theme.tokens.surface,
                            color: ed.theme.tokens.muted,
                            border: `1px solid ${ed.theme.tokens.border}`,
                          }}
                        >
                          {ed.mode}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-slate-100">{ed.name}</div>
                      <p className="mt-0.5 text-[11px] text-slate-400">{ed.subtitle}</p>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1 border-t border-slate-800 pt-2.5 text-[9px]">
                      <span className="rounded bg-slate-900 px-1.5 py-0.5 text-slate-300">{ed.finish}</span>
                      <span className="rounded bg-slate-900 px-1.5 py-0.5 text-sky-300">{ed.ribbonArch}</span>
                      <span className="rounded bg-slate-900 px-1.5 py-0.5 text-amber-300">{ed.reactiveMode}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : tab === 'themes' ? (
          <div className="grid flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
            {/* Left: 5 Dark + 5 Light + Custom Themes */}
            <div className="space-y-5 border-b border-slate-800 p-6 lg:col-span-7 lg:border-b-0 lg:border-r">
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  <Moon className="h-3.5 w-3.5 text-indigo-400" />
                  Dark Presets ({darkPresets.length})
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{darkPresets.map(renderPresetCard)}</div>
              </div>

              <div>
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  <Sun className="h-3.5 w-3.5 text-amber-400" />
                  Light Presets ({lightPresets.length})
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{lightPresets.map(renderPresetCard)}</div>
              </div>

              {/* Extended Atelier Collection (31 Premium Themes across Metallic, Prismatic, Reactive, Studio & Daylight) */}
              <div className="space-y-2.5 border-t border-slate-800 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    Atelier Collection ({extendedFiltered.length} / {EXTENDED_PREMIUM_THEMES.length})
                  </div>
                  <div className="relative w-44">
                    <Search className="pointer-events-none absolute left-2 top-1.5 h-3 w-3 text-slate-500" />
                    <input
                      type="text"
                      value={themeQuery}
                      onChange={(e) => setThemeQuery(e.target.value)}
                      placeholder="Filter themes..."
                      className="w-full rounded-md border border-slate-700 bg-slate-900 py-1 pl-6 pr-2 text-[11px] text-slate-100"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {['All', 'Metallic', 'Prismatic', 'Reactive', 'Studio', 'Daylight'].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setThemeCat(cat)}
                      className={`rounded-md px-2 py-0.5 text-[10px] font-medium ${
                        themeCat === cat
                          ? 'bg-sky-500 text-slate-950 font-semibold'
                          : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {extendedFiltered.map(renderPresetCard)}
                </div>
              </div>

              {themeState.customPresets.length > 0 && (
                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                    Your Custom Presets ({themeState.customPresets.length})
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {themeState.customPresets.map(renderPresetCard)}
                  </div>
                </div>
              )}
            </div>

            {/* Right: Colour Tuner */}
            <div className="flex flex-col justify-between space-y-5 p-6 lg:col-span-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                    Tune &quot;{baseActive.name}&quot;
                  </h3>
                  {baseActive.builtIn && (
                    <button
                      type="button"
                      disabled={!isTuned}
                      onClick={() => {
                        resetThemePreset(baseActive.id);
                        showToast(`Reset "${baseActive.name}" to factory defaults.`);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-40"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset Preset
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
                  {TOKEN_FIELDS.map((field) => (
                    <div
                      key={field.key}
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2"
                    >
                      <label className="text-xs font-medium text-slate-200">{field.label}</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={activeTokens[field.key]}
                          onChange={(e) => tuneActiveTheme({ [field.key]: e.target.value })}
                          className="h-6 w-8 cursor-pointer rounded border border-slate-700 bg-transparent"
                        />
                        <input
                          type="text"
                          value={activeTokens[field.key]}
                          onChange={(e) => {
                            if (/^#[0-9a-fA-F]{0,6}$/.test(e.target.value)) {
                              tuneActiveTheme({ [field.key]: e.target.value });
                            }
                          }}
                          className="w-20 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[11px] text-slate-100"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 rounded-xl border border-purple-500/30 bg-purple-950/20 p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-purple-200">Create New Theme From Colour Spectrum</span>
                  <span className="font-mono text-[10px] text-purple-300">{spectrumHue}°</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={spectrum}
                    onChange={(e) => {
                      const nextSpec = e.target.value as ThemeSpectrum;
                      setSpectrum(nextSpec);
                      tuneActiveTheme(generateThemeFromSpectrum(nextSpec, spectrumHue, newMode));
                    }}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-100"
                  >
                    <option value="metallic">Metallic</option>
                    <option value="pastel">Pastel</option>
                    <option value="neon">Neon</option>
                    <option value="cyber-glass">Cyber Glass</option>
                    <option value="ink-parchment">Ink &amp; Parchment</option>
                    <option value="jewel">Jewel Tone</option>
                    <option value="botanical">Botanical</option>
                    <option value="monochrome">Monochrome</option>
                  </select>
                  <select
                    value={newMode}
                    onChange={(e) => {
                      const m = e.target.value as 'dark' | 'light';
                      setNewMode(m);
                      tuneActiveTheme(generateThemeFromSpectrum(spectrum, spectrumHue, m));
                    }}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-100"
                  >
                    <option value="dark">Dark Mode</option>
                    <option value="light">Light Mode</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-[11px] text-slate-300">Base Hue</label>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    step={5}
                    value={spectrumHue}
                    onChange={(e) => {
                      const h = Number(e.target.value);
                      setSpectrumHue(h);
                      tuneActiveTheme(generateThemeFromSpectrum(spectrum, h, newMode));
                    }}
                    className="flex-1 accent-purple-400"
                  />
                </div>
              </div>

              <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="text-xs font-semibold text-slate-200">Save As Your Own Theme</div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveCustomTheme();
                    }}
                    placeholder="My Custom Theme Name..."
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
                  />
                  <select
                    value={newMode}
                    onChange={(e) => setNewMode(e.target.value as 'dark' | 'light')}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-200"
                  >
                    <option value="dark">Dark</option>
                    <option value="light">Light</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handleSaveCustomTheme}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Save New Custom Theme
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
            {/* Left: 10 Studio Styles + Custom Styles */}
            <div className="space-y-4 border-b border-slate-800 p-6 lg:col-span-7 lg:border-b-0 lg:border-r">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                <Sparkles className="h-3.5 w-3.5 text-sky-400" />
                Studio Style Presets ({BUILT_IN_STYLES.length})
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {BUILT_IN_STYLES.map(renderStyleCard)}
              </div>

              {styleState.customStyles.length > 0 && (
                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                    Your Custom Styles ({styleState.customStyles.length})
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {styleState.customStyles.map(renderStyleCard)}
                  </div>
                </div>
              )}
            </div>

            {/* Right: Live Fonts, Windows, Buttons & Glowing Connectors Tuner */}
            <div className="flex flex-col justify-between space-y-4 p-6 lg:col-span-5">
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                    Tune &quot;{baseStyle.name}&quot;
                  </h3>
                  {baseStyle.builtIn && (
                    <button
                      type="button"
                      disabled={!isStyleTuned}
                      onClick={() => {
                        resetStylePreset(baseStyle.id);
                        showToast(`Reset "${baseStyle.name}" style to defaults.`);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-40"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset Style
                    </button>
                  )}
                </div>

                {/* UI Geometry & Fonts */}
                <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Typography, Windows &amp; Buttons
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-300">Studio Font Stack</label>
                    <select
                      value={activeStyleTokens.fontFamily}
                      onChange={(e) => tuneActiveStyle({ fontFamily: e.target.value as StudioFontFamily })}
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                    >
                      {(Object.keys(FONT_STACKS) as StudioFontFamily[]).map((fk) => (
                        <option key={fk} value={fk}>
                          {FONT_STACKS[fk].label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-300">
                        Installed &amp; Foundry Fonts ({systemFonts.length + CURATED_FOUNDRY_FONTS.length})
                      </label>
                      <select
                        value={activeStyleTokens.customFontName ?? ''}
                        onChange={(e) => tuneActiveStyle({ customFontName: e.target.value })}
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                      >
                        <option value="">Use Stack Default</option>
                        <optgroup label="Curated Foundry Presets">
                          {CURATED_FOUNDRY_FONTS.map((cf) => (
                            <option key={cf.name} value={cf.name.split(' (')[0]}>
                              {cf.name} - {cf.pack}
                            </option>
                          ))}
                        </optgroup>
                        {systemFonts.length > 0 && (
                          <optgroup label={`PC System Fonts (${systemFonts.length})`}>
                            {systemFonts.map((f) => (
                              <option key={f} value={f} style={{ fontFamily: `"${f}", sans-serif` }}>
                                {f}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-300">Node Material Finish</label>
                      <select
                        value={activeStyleTokens.surfaceFinish ?? 'matte'}
                        onChange={(e) => tuneActiveStyle({ surfaceFinish: e.target.value as SurfaceFinish })}
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                      >
                        <option value="matte">Matte Clean</option>
                        <option value="machined-graphite">Machined Graphite</option>
                        <option value="frosted-glass">Frosted Glass</option>
                        <option value="obsidian-crystal">Obsidian Crystal</option>
                        <option value="brushed-metal">Brushed Metal</option>
                        <option value="walnut-wood">Walnut Wood</option>
                        <option value="honed-stone">Honed Stone</option>
                        <option value="saddle-leather">Saddle Leather</option>
                        <option value="paper-grain">Archival Paper</option>
                        <option value="metallic">Metallic Sheen</option>
                        <option value="pastel-soft">Pastel Soft</option>
                        <option value="neon-glass">Neon Glass</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] text-slate-300">Pointer-Tracked Reactive Surface</label>
                    <select
                      value={activeStyleTokens.reactiveMode ?? 'cursor-specular-prism'}
                      onChange={(e) => tuneActiveStyle({ reactiveMode: e.target.value as ReactiveMode })}
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                    >
                      {REACTIVE_MODE_LIST.map((rm) => (
                        <option key={rm.id} value={rm.id}>
                          {rm.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-300">Button Shape</label>
                      <select
                        value={activeStyleTokens.buttonShape}
                        onChange={(e) => tuneActiveStyle({ buttonShape: e.target.value as ButtonShape })}
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                      >
                        <option value="rounded">Rounded</option>
                        <option value="pill">Pill</option>
                        <option value="sharp">Sharp</option>
                        <option value="outlined">Outlined</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-300">Window Shadow</label>
                      <select
                        value={activeStyleTokens.cardShadow}
                        onChange={(e) =>
                          tuneActiveStyle({ cardShadow: e.target.value as StudioStyleTokens['cardShadow'] })
                        }
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                      >
                        <option value="none">Flat</option>
                        <option value="subtle">Subtle</option>
                        <option value="elevated">Elevated</option>
                        <option value="neon">Neon Aura</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] text-slate-300">
                      Card Radius: {activeStyleTokens.cardRadiusPx}px
                    </label>
                    <input
                      type="range"
                      min={2}
                      max={22}
                      step={2}
                      value={activeStyleTokens.cardRadiusPx}
                      onChange={(e) => tuneActiveStyle({ cardRadiusPx: Number(e.target.value) })}
                      className="w-36 accent-sky-400"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] text-slate-300" title="Scales crisp native vector fonts without zooming the canvas past 1.0x">
                      Crisp Text Scale: {Math.round((activeStyleTokens.fontScale ?? 1) * 100)}%
                    </label>
                    <input
                      type="range"
                      min={0.9}
                      max={1.3}
                      step={0.05}
                      value={activeStyleTokens.fontScale ?? 1}
                      onChange={(e) => tuneActiveStyle({ fontScale: Number(e.target.value) })}
                      className="w-36 accent-sky-400"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] text-slate-300" title="Ambient coloured aura beneath every node card">
                      Node Under-Glow: {activeStyleTokens.nodeUnderGlow ?? 0}%
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={activeStyleTokens.nodeUnderGlow ?? 0}
                      onChange={(e) => tuneActiveStyle({ nodeUnderGlow: Number(e.target.value) })}
                      className="w-36 accent-sky-400"
                    />
                  </div>

                  <label className="flex items-center gap-2 pt-1 text-[11px] text-slate-200">
                    <input
                      type="checkbox"
                      checked={activeStyleTokens.activeBorderPulse !== false}
                      onChange={(e) => tuneActiveStyle({ activeBorderPulse: e.target.checked })}
                      className="rounded border-slate-700 bg-slate-950 text-sky-500"
                    />
                    Pulse node border when active / running
                  </label>
                </div>

                {/* Connector / Reactive Ribbon Controls */}
                <div className="space-y-2 rounded-xl border border-sky-500/30 bg-sky-950/20 p-3">
                  <div className="flex items-center justify-between gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Zap className="h-3 w-3" />
                      Reactive Ribbons &amp; Active Data Packets
                    </span>
                    <label className="inline-flex items-center gap-1 font-normal normal-case text-slate-200">
                      <input
                        type="checkbox"
                        checked={Boolean(activeStyleTokens.alwaysAnimateWires)}
                        onChange={(e) => tuneActiveStyle({ alwaysAnimateWires: e.target.checked })}
                        className="rounded border-slate-700 bg-slate-950 text-sky-500"
                      />
                      Always Animate
                    </label>
                  </div>

                  {/* Quick Ribbon Preset Bar */}
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-300">Ribbon Preset ({RIBBON_PRESETS.length} Curated)</label>
                    <select
                      value=""
                      onChange={(e) => {
                        const hit = RIBBON_PRESETS.find((r) => r.id === e.target.value);
                        if (!hit) return;
                        tuneActiveStyle({
                          ribbonArch: hit.arch,
                          ribbonMarker: hit.marker,
                          wireWidthPx: hit.width,
                          wireIdleGlow: hit.glow,
                          alwaysAnimateWires: true,
                        });
                        showToast(`Applied ribbon: ${hit.name}`);
                      }}
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                    >
                      <option value="">Quick-apply a curated ribbon style...</option>
                      {RIBBON_PRESETS.map((r) => (
                        <option key={r.id} value={r.id}>
                          [{r.category}] {r.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-300">Ribbon Architecture</label>
                      <select
                        value={activeStyleTokens.ribbonArch ?? 'ribbon-flat'}
                        onChange={(e) => tuneActiveStyle({ ribbonArch: e.target.value as RibbonArch })}
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                      >
                        <option value="ribbon-flat">Clean Flat Ribbon</option>
                        <option value="plasma-core">White-Hot Plasma Core</option>
                        <option value="metallic-sheen">Liquid Chrome / Gold Sheen</option>
                        <option value="prismatic-band">Dichroic Rainbow Prism</option>
                        <option value="double-rail">Double Rail Track</option>
                        <option value="triple-rail">Tri-Lane Fibre Trunk</option>
                        <option value="hollow-channel">Hollow Conduit Channel</option>
                        <option value="chromatic-split">RGB Chromatic Split</option>
                        <option value="braided-wave">Double-Helix Braid</option>
                        <option value="zigzag-bolt">ECG Telemetry Bolt</option>
                        <option value="railroad-ties">Riveted Tie Track</option>
                        <option value="dot-beads">Pulse Bead Necklace</option>
                        <option value="stitch-ribbon">Gold-Trim Stitched Silk</option>
                        <option value="glass-bar">Opaline Frosted Glass Bar</option>
                        <option value="calligraphic-ribbon">Calligraphic Ink Wash</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-300">Packet Marker Shape</label>
                      <select
                        value={activeStyleTokens.ribbonMarker ?? 'circle'}
                        onChange={(e) => tuneActiveStyle({ ribbonMarker: e.target.value as RibbonMarker })}
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                      >
                        <option value="circle">Luminous Orb</option>
                        <option value="pill">Data Capsule Pill</option>
                        <option value="diamond">Faceted Diamond</option>
                        <option value="chevron">Directional Chevron</option>
                        <option value="ring">Hollow Pulse Ring</option>
                        <option value="none">No Marker</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-300">Idle Pattern</label>
                      <select
                        value={activeStyleTokens.wireIdlePattern}
                        onChange={(e) => tuneActiveStyle({ wireIdlePattern: e.target.value as WireIdlePattern })}
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                      >
                        <option value="solid">Solid</option>
                        <option value="glow">Steady Glow</option>
                        <option value="dashed">Moving Dash</option>
                        <option value="dotted">Dotted Stream</option>
                        <option value="pulse">Calm Pulse</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-300">Active Pattern</label>
                      <select
                        value={activeStyleTokens.wireActivePattern}
                        onChange={(e) => tuneActiveStyle({ wireActivePattern: e.target.value as WireActivePattern })}
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                      >
                        <option value="packets">Glowing Data Packets</option>
                        <option value="fast-dash">Fast Dash Stream</option>
                        <option value="pulse-surge">Pulse Surge</option>
                        <option value="laser">Laser Core + Packets</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] text-slate-300">
                      Idle Glow: {activeStyleTokens.wireIdleGlow}%
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={activeStyleTokens.wireIdleGlow}
                      onChange={(e) => tuneActiveStyle({ wireIdleGlow: Number(e.target.value) })}
                      className="w-36 accent-sky-400"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] text-slate-300">
                      Active Glow: {activeStyleTokens.wireActiveGlow}%
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={activeStyleTokens.wireActiveGlow}
                      onChange={(e) => tuneActiveStyle({ wireActiveGlow: Number(e.target.value) })}
                      className="w-36 accent-sky-400"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-300">
                        Wire Width ({activeStyleTokens.wireWidthPx}px)
                      </label>
                      <input
                        type="range"
                        min={1.5}
                        max={4}
                        step={0.2}
                        value={activeStyleTokens.wireWidthPx}
                        onChange={(e) => tuneActiveStyle({ wireWidthPx: Number(e.target.value) })}
                        className="w-full accent-sky-400"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-300">Packet Speed</label>
                      <select
                        value={activeStyleTokens.packetSpeed}
                        onChange={(e) => tuneActiveStyle({ packetSpeed: e.target.value as PacketSpeed })}
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                      >
                        <option value="slow">Slow</option>
                        <option value="normal">Normal</option>
                        <option value="fast">Fast</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 rounded-xl border border-emerald-500/30 bg-emerald-950/15 p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-emerald-200">Graphics &amp; GPU Acceleration</span>
                  {graphicsPrefs && (
                    <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-300">
                      {graphicsPrefs.effectiveBackend}
                    </span>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-slate-300">
                    Canvas Render Performance (Instant)
                  </label>
                  <select
                    value={perfMode}
                    onChange={(e) => {
                      const next = e.target.value as RenderPerformanceMode;
                      setPerfMode(next);
                      saveRenderPerformanceMode(next);
                      showToast(
                        next === 'ultra-fast'
                          ? 'Ultra-Fast Zero-FX Mode active (maximum frame rate).'
                          : next === 'high'
                          ? 'High Visuals active (full Vault animations & backdrop blur).'
                          : 'Smooth Mode active (crisp visuals without heavy blur/idle loops).'
                      );
                    }}
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                  >
                    <option value="smooth">Smooth (Recommended - Zero Blur Lag)</option>
                    <option value="ultra-fast">Ultra-Fast (Zero-FX / Maximum FPS)</option>
                    <option value="high">High Visuals (Full Vault FX &amp; Blur)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-slate-300">
                    Desktop WebView Hardware GPU (Applies on Next Launch)
                  </label>
                  <select
                    value={graphicsPrefs?.gpuMode ?? 'auto'}
                    onChange={(e) => {
                      const next = e.target.value as GpuMode;
                      void getPlatformAdapter()
                        .setGraphicsPrefs(next)
                        .then((updated) => {
                          setGraphicsPrefs(updated);
                          showToast(
                            `Desktop GPU mode saved: ${next.toUpperCase()}. Restart Graphite Studio to apply WebView backend change.`
                          );
                        })
                        .catch((err) =>
                          showToast(err instanceof Error ? err.message : 'Unable to save GPU preference.')
                        );
                    }}
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                  >
                    <option value="auto">Auto (OS Default GPU)</option>
                    <option value="gpu">Force Hardware GPU Compositing (Recommended on Linux/AMD/NVIDIA)</option>
                    <option value="software">Software Safe Mode (Fallback for Driver Glitches)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                <div className="text-xs font-semibold text-slate-200">Save As Custom Style Preset</div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newStyleName}
                    onChange={(e) => setNewStyleName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveCustomStyle();
                    }}
                    placeholder="My Custom Style..."
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
                  />
                  <button
                    type="button"
                    onClick={handleSaveCustomStyle}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Save
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
