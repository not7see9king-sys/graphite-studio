import { useEffect, useMemo, useState } from 'react';
import { Bot, Check, Layers, Search, Sparkles, X } from 'lucide-react';
import { ALL_PRESETS, PRESET_CATEGORIES } from '@/presets';
import { loadInstalledPacks, mergePresets } from '@/presets/packs';
import { getPlatformAdapter } from '@/adapters';
import type { PresetDefinition } from '@/presets/schema';
import { useStudioStore } from '@/store/useStudioStore';

const DIFFICULTY_STYLE: Record<PresetDefinition['difficulty'], string> = {
  Beginner: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
  Intermediate: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
  Pro: 'border-purple-500/35 bg-purple-500/15 text-purple-300',
};

export function PresetGalleryModal() {
  const activePresetId = useStudioStore((s) => s.activePresetId);
  const loadPreset = useStudioStore((s) => s.loadPreset);
  const setMode = useStudioStore((s) => s.setMode);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const showToast = useStudioStore((s) => s.showToast);

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [query, setQuery] = useState('');
  const [chatPreference, setChatPreference] = useState<'default' | 'with' | 'without'>('default');

  // Installed content packs (tier metapackages) extend this gallery without a new
  // binary. A pack may add presets; it can never shadow one the app ships.
  const [installedPresets, setInstalledPresets] = useState<PresetDefinition[]>([]);
  const allPresets = useMemo(() => [...ALL_PRESETS, ...installedPresets], [installedPresets]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const packs = await loadInstalledPacks(getPlatformAdapter());
        const merged = mergePresets(ALL_PRESETS, packs);
        if (!alive) return;
        setInstalledPresets(
          merged.presets.filter((p) => !ALL_PRESETS.some((bundled) => bundled.id === p.id))
        );
      } catch {
        // no packs, or a browser build with no filesystem: bundled presets only
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allPresets.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.difficulty.toLowerCase().includes(q) ||
        p.nodes.some((n) => n.title.toLowerCase().includes(q) || n.nodeType.toLowerCase().includes(q))
      );
    });
  }, [selectedCategory, query, allPresets]);

  const handleSelect = (preset: PresetDefinition, overrideChat?: boolean) => {
    const includeChat =
      overrideChat !== undefined
        ? overrideChat
        : chatPreference === 'with'
          ? true
          : chatPreference === 'without'
            ? false
            : undefined;
    loadPreset(preset, includeChat === undefined ? undefined : { includeChat });
    setMode(preset.recommendedMode);
    const chatLabel = includeChat === true ? ' (with AI Chat)' : includeChat === false ? ' (no Chat)' : '';
    showToast(`Loaded "${preset.name}"${chatLabel}`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Layers className="h-5 w-5 text-sky-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Preset Pipeline Gallery ({allPresets.length})
              </h2>
              <p className="text-xs text-slate-400">
                Pre-wired, schema-validated DAGs spanning anti-slop fiction, worldbuilding, D&amp;D, comics, and research.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="Close preset gallery"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Category Tabs + Search + Chat Toggle */}
        <div className="space-y-3 border-b border-slate-800 bg-slate-950/60 px-6 py-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search all ${allPresets.length} presets by title, workflow, or node type...`}
                className="w-full rounded-xl border border-slate-800 bg-slate-900 py-2 pl-9 pr-4 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900 p-1 text-xs">
              <span className="inline-flex items-center gap-1 px-2 text-[11px] font-medium text-slate-400">
                <Bot className="h-3.5 w-3.5 text-sky-400" />
                Chat:
              </span>
              {(
                [
                  { id: 'default', label: 'Preset Default' },
                  { id: 'with', label: 'Include Chat' },
                  { id: 'without', label: 'No Chat' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setChatPreference(opt.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    chatPreference === opt.id
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('All')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                selectedCategory === 'All'
                  ? 'bg-sky-500 text-slate-950'
                  : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              All ({allPresets.length})
            </button>
            {PRESET_CATEGORIES.map((cat) => {
              const count = allPresets.filter((p) => p.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    selectedCategory === cat
                      ? 'bg-sky-500 text-slate-950'
                      : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {cat} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {/* Grid */}
        <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto p-6 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((preset) => {
            const isActive = preset.id === activePresetId;
            return (
              <div
                key={preset.id}
                onClick={() => handleSelect(preset)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelect(preset);
                  }
                }}
                className={`group flex cursor-pointer flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                  isActive
                    ? 'border-sky-400/70 bg-sky-500/10 ring-1 ring-sky-400/40'
                    : 'border-slate-800 bg-slate-950/70 hover:border-sky-500/50 hover:bg-slate-900'
                }`}
              >
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      {preset.category}
                    </span>
                    <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${DIFFICULTY_STYLE[preset.difficulty]}`}>
                      {preset.difficulty}
                    </span>
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-100 group-hover:text-sky-300">
                      {preset.name}
                    </h3>
                    {isActive && <Check className="h-4 w-4 shrink-0 text-sky-400" />}
                  </div>

                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                    {preset.tagline}
                  </p>
                </div>

                <div className="mt-4 space-y-2 border-t border-slate-800/80 pt-2.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>
                      {preset.nodes.length} nodes - {preset.edges.length} wires
                    </span>
                    <span className="inline-flex items-center gap-1 capitalize text-slate-300">
                      <Sparkles className="h-3 w-3 text-amber-400" />
                      {preset.recommendedMode}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelect(preset, true);
                      }}
                      className="flex-1 rounded-md border border-sky-500/35 bg-sky-500/10 px-2 py-1 text-[10px] font-semibold text-sky-300 hover:bg-sky-500/20"
                    >
                      + With Chat
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelect(preset, false);
                      }}
                      className="flex-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-semibold text-slate-300 hover:bg-slate-800"
                    >
                      No Chat
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {filtered.length === 0 && (
            <div className="col-span-full py-12 text-center text-sm text-slate-400">
              No presets match "{query}".
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
