import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Clock,
  Command,
  Cpu,
  FolderKanban,
  LayoutGrid,
  Play,
  Plus,
  Redo2,
  Search,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import { NODE_LIST } from '@/nodes/registry';
import { ALL_PRESETS } from '@/presets';
import { useStudioStore } from '@/store/useStudioStore';

interface PaletteItem {
  id: string;
  group: 'Actions' | 'Add Node' | 'Load Preset';
  label: string;
  subtitle: string;
  run: () => void;
}

export function CommandPaletteModal() {
  const mode = useStudioStore((s) => s.mode);
  const viewLayout = useStudioStore((s) => s.viewLayout);
  const loadPreset = useStudioStore((s) => s.loadPreset);
  const addNode = useStudioStore((s) => s.addNode);
  const tidyLayout = useStudioStore((s) => s.tidyLayout);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const setMode = useStudioStore((s) => s.setMode);
  const setViewLayout = useStudioStore((s) => s.setViewLayout);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const runPipeline = useStudioStore((s) => s.runPipeline);
  const extractStateDelta = useStudioStore((s) => s.extractStateDelta);
  const showToast = useStudioStore((s) => s.showToast);

  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const allItems = useMemo<PaletteItem[]>(() => {
    const actions: PaletteItem[] = [
      {
        id: 'act-run',
        group: 'Actions',
        label: 'Queue Graph (Run Pipeline)',
        subtitle: 'Execute all nodes in topological order',
        run: () => {
          setActiveModal(null);
          void runPipeline(undefined, false);
        },
      },
      {
        id: 'act-chat',
        group: 'Actions',
        label: 'Add AI Chat Architect Node',
        subtitle: 'Open a new interactive chat window wired to your canvas',
        run: () => {
          addNode('chatArchitect');
          setActiveModal(null);
          showToast('Added AI Chat Architect node.');
        },
      },
      {
        id: 'act-memory-bank',
        group: 'Actions',
        label: 'Add Reusable Memory Bank Node',
        subtitle: 'Compress chat/manuscript context into a saveable long-term memory card',
        run: () => {
          addNode('memoryBank');
          setActiveModal(null);
          showToast('Added Memory Bank node.');
        },
      },
      {
        id: 'act-zen',
        group: 'Actions',
        label: 'Open Zen Focus Editor',
        subtitle: 'Distraction-free editor with Craft X-Ray, Inline Polish & .docx/PDF export',
        run: () => setActiveModal('zen'),
      },
      {
        id: 'act-delta',
        group: 'Actions',
        label: 'Extract Continuity State Delta',
        subtitle: 'Update Timeline node with injuries, inventory, and secrets from latest prose',
        run: () => {
          setActiveModal(null);
          void extractStateDelta();
        },
      },
      {
        id: 'act-tidy',
        group: 'Actions',
        label: 'Tidy Graph Layout',
        subtitle: 'Re-arrange all nodes cleanly with zero overlaps',
        run: () => {
          tidyLayout();
          setActiveModal(null);
          showToast('Tidied canvas layout.');
        },
      },
      {
        id: 'act-undo',
        group: 'Actions',
        label: 'Undo Graph Change (Ctrl+Z)',
        subtitle: 'Step back to previous graph state',
        run: () => {
          undo();
          setActiveModal(null);
        },
      },
      {
        id: 'act-redo',
        group: 'Actions',
        label: 'Redo Graph Change (Ctrl+Shift+Z)',
        subtitle: 'Step forward in graph history',
        run: () => {
          redo();
          setActiveModal(null);
        },
      },
      {
        id: 'act-engine',
        group: 'Actions',
        label: 'Open Engine, Nous Portal & OAuth Settings',
        subtitle: 'Switch between Offline, Local Ollama, Nous Portal, OpenRouter OAuth, Subscriptions & Cloud APIs',
        run: () => setActiveModal('engine'),
      },
      {
        id: 'act-theme',
        group: 'Actions',
        label: 'Open Theme & Style Studio (9 Beta Vault Suites, 50 Themes, 15 Ribbons)',
        subtitle: 'Beta Edition Vault, cursor-reactive surfaces, 15 SVG ribbon architectures & PC fonts',
        run: () => setActiveModal('theme'),
      },
      {
        id: 'act-market',
        group: 'Actions',
        label: 'Open Marketplace & Plugin Ecosystem',
        subtitle: 'Install or export Node Packs, Plugins, Themes, and Studio Styles',
        run: () => setActiveModal('marketplace'),
      },
      {
        id: 'act-mode',
        group: 'Actions',
        label: `Switch to ${mode === 'apprentice' ? 'Architect' : 'Apprentice'} Mode`,
        subtitle: 'Toggle per-node model overrides vs plain-English Craft Tips',
        run: () => {
          setMode(mode === 'apprentice' ? 'architect' : 'apprentice');
          setActiveModal(null);
        },
      },
      {
        id: 'act-view',
        group: 'Actions',
        label: `Switch to ${viewLayout === 'graph' ? 'Stack' : 'Graph'} View`,
        subtitle: 'Toggle React Flow canvas vs linear stack view',
        run: () => {
          setViewLayout(viewLayout === 'graph' ? 'stack' : 'graph');
          setActiveModal(null);
        },
      },
      {
        id: 'act-updates',
        group: 'Actions',
        label: "Check for Updates & What's New",
        subtitle: 'Check GitHub Releases, self-update & restart, or view release changelog',
        run: () => useStudioStore.getState().openUpdatesModal('updates'),
      },
      {
        id: 'act-presets',
        group: 'Actions',
        label: `Open Preset Gallery (${ALL_PRESETS.length})`,
        subtitle: 'Browse all pre-wired workflows',
        run: () => setActiveModal('presets'),
      },
    ];

    const nodeItems: PaletteItem[] = NODE_LIST.map((def) => ({
      id: `node-${def.type}`,
      group: 'Add Node',
      label: `Add Node: ${def.label}`,
      subtitle: def.craftTip,
      run: () => {
        addNode(def.type);
        setActiveModal(null);
        showToast(`Added ${def.label}`);
      },
    }));

    const presetItems: PaletteItem[] = ALL_PRESETS.map((p) => ({
      id: `preset-${p.id}`,
      group: 'Load Preset',
      label: `Load Preset: ${p.name}`,
      subtitle: `${p.category} - ${p.tagline}`,
      run: () => {
        loadPreset(p);
        showToast(`Loaded "${p.name}"`);
      },
    }));

    return [...actions, ...nodeItems, ...presetItems];
  }, [
    mode,
    viewLayout,
    loadPreset,
    addNode,
    tidyLayout,
    undo,
    redo,
    setMode,
    setViewLayout,
    setActiveModal,
    runPipeline,
    extractStateDelta,
    showToast,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 18);
    return allItems
      .filter(
        (it) =>
          it.label.toLowerCase().includes(q) ||
          it.subtitle.toLowerCase().includes(q) ||
          it.group.toLowerCase().includes(q)
      )
      .slice(0, 24);
  }, [allItems, query]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setActiveModal(null);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && filtered[selectedIdx]) {
      e.preventDefault();
      filtered[selectedIdx].run();
    }
  };

  const iconFor = (item: PaletteItem) => {
    if (item.id === 'act-run') return <Play className="h-3.5 w-3.5 text-sky-400" />;
    if (item.id === 'act-chat') return <Bot className="h-3.5 w-3.5 text-sky-400" />;
    if (item.id === 'act-zen') return <BookOpen className="h-3.5 w-3.5 text-emerald-400" />;
    if (item.id === 'act-delta') return <Clock className="h-3.5 w-3.5 text-amber-400" />;
    if (item.id === 'act-undo') return <Undo2 className="h-3.5 w-3.5 text-slate-300" />;
    if (item.id === 'act-redo') return <Redo2 className="h-3.5 w-3.5 text-slate-300" />;
    if (item.id === 'act-engine') return <Cpu className="h-3.5 w-3.5 text-indigo-400" />;
    if (item.id === 'act-view' || item.id === 'act-tidy') return <LayoutGrid className="h-3.5 w-3.5 text-sky-400" />;
    if (item.group === 'Add Node') return <Plus className="h-3.5 w-3.5 text-emerald-400" />;
    if (item.group === 'Load Preset') return <FolderKanban className="h-3.5 w-3.5 text-purple-400" />;
    return <Sparkles className="h-3.5 w-3.5 text-amber-400" />;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/75 p-4 pt-20 backdrop-blur-sm"
      onClick={() => setActiveModal(null)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-slate-800 px-4 py-3">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command, node name, or preset..."
            className="flex-1 bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
          <span className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-[10px] text-slate-400">
            <Command className="h-2.5 w-2.5" />K
          </span>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="Close command palette"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">No matching commands.</div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={item.run}
                onMouseEnter={() => setSelectedIdx(idx)}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                  idx === selectedIdx ? 'bg-sky-500/20 text-slate-100' : 'text-slate-300 hover:bg-slate-800/70'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {iconFor(item)}
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold">{item.label}</div>
                    <div className="truncate text-[10px] text-slate-400">{item.subtitle}</div>
                  </div>
                </div>
                <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[9px] uppercase text-slate-400">
                  {item.group}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
