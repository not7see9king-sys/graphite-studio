import { useMemo, useState } from 'react';
import { BookMarked, Brain, Database, Plus, Search, Sparkles, Trash2, X } from 'lucide-react';
import { BUILT_IN_SKILLS } from '@/engine/builtInSkills';
import type { CodexEntry, NodeTypeId } from '@/engine/types';
import type { MemoryCategory } from '@/engine/userMemory';
import { useStudioStore } from '@/store/useStudioStore';

const KINDS: Array<'All' | CodexEntry['kind']> = ['All', 'World', 'Character', 'Lore', 'Item', 'Faction', 'Timeline'];

const QUICK_ADD: Array<{ label: string; type: NodeTypeId }> = [
  { label: 'World', type: 'worldSetting' },
  { label: 'Character', type: 'deepCharacter' },
  { label: 'Lore', type: 'loreHistory' },
  { label: 'Item', type: 'itemArtifact' },
  { label: 'Faction', type: 'faction' },
  { label: 'Timeline', type: 'timelineState' },
];

export function CodexDrawer() {
  const nodes = useStudioStore((s) => s.nodes);
  const userMemories = useStudioStore((s) => s.userMemories);
  const savedMemoryBanks = useStudioStore((s) => s.savedMemoryBanks);
  const localEnv = useStudioStore((s) => s.localEnv);
  const getCodexEntries = useStudioStore((s) => s.getCodexEntries);
  const addNode = useStudioStore((s) => s.addNode);
  const addMemory = useStudioStore((s) => s.addMemory);
  const removeMemory = useStudioStore((s) => s.removeMemory);
  const spawnSavedMemoryBank = useStudioStore((s) => s.spawnSavedMemoryBank);
  const deleteSavedMemoryBank = useStudioStore((s) => s.deleteSavedMemoryBank);
  const setRightDrawer = useStudioStore((s) => s.setRightDrawer);
  const showToast = useStudioStore((s) => s.showToast);

  const [tab, setTab] = useState<'codex' | 'memory'>('codex');
  const [kindFilter, setKindFilter] = useState<'All' | CodexEntry['kind']>('All');
  const [query, setQuery] = useState('');
  const [newFact, setNewFact] = useState('');
  const [newCategory, setNewCategory] = useState<MemoryCategory>('style');

  const entries = useMemo(() => {
    void nodes;
    const all = getCodexEntries();
    const q = query.trim().toLowerCase();
    return all.filter((e) => {
      if (kindFilter !== 'All' && e.kind !== kindFilter) return false;
      if (!q) return true;
      return e.name.toLowerCase().includes(q) || e.summary.toLowerCase().includes(q) || e.kind.toLowerCase().includes(q);
    });
  }, [nodes, getCodexEntries, kindFilter, query]);

  const handleAddMemory = () => {
    if (!newFact.trim()) return;
    addMemory(newCategory, newFact.trim(), 'manual');
    setNewFact('');
    showToast('Saved to User Memory.');
  };

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-l border-slate-800 bg-slate-950/95">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          {tab === 'codex' ? (
            <BookMarked className="h-4 w-4 text-emerald-400" />
          ) : (
            <Brain className="h-4 w-4 text-sky-400" />
          )}
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              {tab === 'codex' ? `Live Story Codex (${entries.length})` : `User Memory & Skills (${userMemories.length})`}
            </h2>
            <p className="text-[11px] text-slate-500">
              {tab === 'codex' ? 'Auto-indexed from active Canon nodes' : 'Hermes-style style & preference learning'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setRightDrawer(null)}
          className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          aria-label="Close codex"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Tab Switcher */}
      <div className="grid grid-cols-2 border-b border-slate-800 bg-slate-900/60 p-1.5 text-xs font-medium">
        <button
          type="button"
          onClick={() => setTab('codex')}
          className={`rounded-lg py-1.5 ${
            tab === 'codex' ? 'bg-emerald-500/20 text-emerald-200' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Story Codex ({entries.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('memory')}
          className={`rounded-lg py-1.5 ${
            tab === 'memory' ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Memory &amp; Skills ({userMemories.length})
        </button>
      </div>

      {tab === 'codex' ? (
        <>
          <div className="space-y-2.5 border-b border-slate-800/80 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search canon entries..."
                className="w-full rounded-lg border border-slate-800 bg-slate-900 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              {KINDS.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKindFilter(k)}
                  className={`rounded-md px-2 py-1 text-[10px] font-medium ${
                    kindFilter === k
                      ? 'bg-emerald-500 text-slate-950'
                      : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
            {entries.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-center text-xs text-slate-400">
                No canon entries match yet. Add a World, Character, Lore, Item, Faction, or Timeline node below.
              </div>
            ) : (
              entries.map((entry) => (
                <div key={entry.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-slate-100">{entry.name}</span>
                    <span className="rounded border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                      {entry.kind}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                    {entry.summary || 'Fill fields on this node to populate the Codex summary.'}
                  </p>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-slate-800 bg-slate-900/60 p-3">
            <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Quick Add Canon Node
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_ADD.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => {
                    addNode(item.type);
                    showToast(`Added ${item.label} node to canvas`);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200 hover:border-emerald-500/50 hover:text-emerald-200"
                >
                  <Plus className="h-3 w-3" />
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </>
      ) : (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="space-y-2 border-b border-slate-800 p-3">
            {localEnv?.hermesMemoryAvailable && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[10px] text-emerald-200">
                Hermes Memory Sync Active (`~/.hermes/memories/USER.md`)
              </div>
            )}
            <div className="flex items-center gap-1.5">
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
                className="w-24 shrink-0 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-[11px] text-slate-200"
              >
                <option value="style">Style</option>
                <option value="preference">Preference</option>
                <option value="genre">Genre</option>
                <option value="anti-slop">Anti-Slop</option>
                <option value="workflow">Workflow</option>
              </select>
              <input
                type="text"
                value={newFact}
                onChange={(e) => setNewFact(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddMemory();
                }}
                placeholder="Teach a preference..."
                className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
              />
              <button
                type="button"
                onClick={handleAddMemory}
                className="shrink-0 rounded-lg bg-sky-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
              >
                Add
              </button>
            </div>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-3">
            <div className="space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Learned Preferences ({userMemories.length})
              </div>
              {userMemories.length === 0 ? (
                <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-xs text-slate-400">
                  Chat inside an AI Chat Architect node (e.g. "Remember I prefer terse noir prose") and your preferences appear here automatically.
                </div>
              ) : (
                userMemories.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-start justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/80 p-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-sky-300">
                        {m.category}
                      </span>
                      <p className="mt-1 text-[11px] leading-snug text-slate-200">{m.fact}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeMemory(m.id)}
                      className="rounded p-1 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300"
                      title="Remove memory"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Reusable Memory Banks */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-purple-300">
                  <Database className="h-3 w-3 text-purple-400" />
                  Reusable Memory Banks ({savedMemoryBanks.length})
                </div>
                <button
                  type="button"
                  onClick={() => {
                    addNode('memoryBank');
                    showToast('Added Memory Bank node to canvas.');
                  }}
                  className="inline-flex items-center gap-1 rounded border border-purple-500/40 bg-purple-500/15 px-1.5 py-0.5 text-[10px] font-medium text-purple-200 hover:bg-purple-500/25"
                >
                  <Plus className="h-2.5 w-2.5" />
                  New Bank
                </button>
              </div>
              {savedMemoryBanks.length === 0 ? (
                <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-[11px] leading-relaxed text-slate-400">
                  Add a Memory Bank node, click Absorb Context to distil your chat/manuscript, and click Save to reuse it across canvases.
                </div>
              ) : (
                savedMemoryBanks.map((bank) => (
                  <div
                    key={bank.id}
                    className="rounded-lg border border-purple-500/30 bg-slate-900/80 p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="truncate font-semibold text-slate-100">{bank.name}</span>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => spawnSavedMemoryBank(bank.id)}
                          className="rounded bg-purple-500/25 px-1.5 py-0.5 text-[10px] font-medium text-purple-200 hover:bg-purple-500/35"
                        >
                          + Canvas
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSavedMemoryBank(bank.id)}
                          className="rounded p-1 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300"
                          title="Delete saved Memory Bank"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    {(bank.rollingSummary || bank.lockedFacts) && (
                      <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-slate-400">
                        {bank.rollingSummary || bank.lockedFacts}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <Sparkles className="h-3 w-3 text-amber-400" />
                Built-In Chat Skills ({BUILT_IN_SKILLS.length})
              </div>
              {BUILT_IN_SKILLS.map((sk) => (
                <div key={sk.id} className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5">
                  <div className="text-xs font-semibold text-slate-200">{sk.name}</div>
                  <div className="mt-0.5 text-[10px] leading-snug text-slate-400">
                    Spawns: {sk.recommendedNodes.join(', ')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
