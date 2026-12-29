// Slice: memory. Entries moved verbatim from useStudioStore.ts by scripts/split-store.py;
// the store composes these; behaviour and storage keys are unchanged.
import type { StudioState } from '../useStudioStore';
import { getPlatformAdapter } from '@/adapters';
import { SavedMemoryBank, compressIntoMemoryBank, loadSavedMemoryBanks, persistSavedMemoryBanks } from '@/engine/memoryBank';
import { resolveModelConfig } from '@/engine/modelRouter';
import { UserMemoryEntry, loadUserMemories, saveUserMemories } from '@/engine/userMemory';
import { NODE_REGISTRY } from '@/nodes/registry';

type Set = (recipe: (draft: StudioState) => void) => void;
type Get = () => StudioState;


export const createMemorySlice = (set: Set, get: Get): Partial<StudioState> => ({
  userMemories: loadUserMemories(),
  hermesUserMd: null,
  savedMemoryBanks: loadSavedMemoryBanks(),
  addMemory: (category, fact, source = 'manual') => {
    const cleaned = fact.trim();
    if (!cleaned) return;
    const exists = get().userMemories.some(
      (m) => m.fact.toLowerCase() === cleaned.toLowerCase()
    );
    if (exists) return;

    const entry: UserMemoryEntry = {
      id: `mem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      category,
      fact: cleaned,
      source,
      createdAt: new Date().toISOString(),
    };
    set((s) => {
      s.userMemories.unshift(entry);
      saveUserMemories(s.userMemories);
    });

    if (source !== 'hermes-sync' && get().localEnv?.hermesMemoryAvailable) {
      void getPlatformAdapter().appendHermesMemory('user', `[${category}] ${cleaned}`);
    }
  },
  removeMemory: (memoryId) =>
    set((s) => {
      s.userMemories = s.userMemories.filter((m) => m.id !== memoryId);
      saveUserMemories(s.userMemories);
    }),
  saveMemoryBankNode: (nodeId) => {
    const node = get().nodes.find((n) => n.id === nodeId);
    if (!node || node.data.nodeType !== 'memoryBank') return null;
    const f = node.data.fields;
    const name = String(f.bankName || node.data.title || 'Untitled Memory Bank').trim();
    const existing = get().savedMemoryBanks.find(
      (b) => b.name.toLowerCase() === name.toLowerCase()
    );
    const id = existing?.id ?? `mb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const record: SavedMemoryBank = {
      id,
      name,
      rollingSummary: String(f.rollingSummary || ''),
      lockedFacts: String(f.lockedFacts || ''),
      styleDirectives: String(f.styleDirectives || ''),
      openThreads: String(f.openThreads || ''),
      updatedAt: new Date().toISOString(),
    };
    set((s) => {
      const idx = s.savedMemoryBanks.findIndex((b) => b.id === id);
      if (idx >= 0) s.savedMemoryBanks[idx] = record;
      else s.savedMemoryBanks.unshift(record);
      persistSavedMemoryBanks(s.savedMemoryBanks);
    });
    get().showToast(`Saved reusable Memory Bank "${name}".`);
    return id;
  },
  loadMemoryBankIntoNode: (nodeId, bankId) => {
    const bank = get().savedMemoryBanks.find((b) => b.id === bankId);
    if (!bank) return;
    const summaryOutput = [
      `=== MEMORY BANK: ${bank.name} ===`,
      bank.rollingSummary ? `SUMMARY:\n${bank.rollingSummary}` : '',
      bank.lockedFacts ? `LOCKED FACTS:\n${bank.lockedFacts}` : '',
      bank.styleDirectives ? `STYLE DIRECTIVES:\n${bank.styleDirectives}` : '',
      bank.openThreads ? `OPEN THREADS:\n${bank.openThreads}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
    set((s) => {
      const node = s.nodes.find((n) => n.id === nodeId);
      if (!node) return;
      node.data.title = `Memory: ${bank.name}`;
      node.data.fields.bankName = bank.name;
      node.data.fields.rollingSummary = bank.rollingSummary;
      node.data.fields.lockedFacts = bank.lockedFacts;
      node.data.fields.styleDirectives = bank.styleDirectives;
      node.data.fields.openThreads = bank.openThreads;
      node.data.output = summaryOutput;
      node.data.status = 'done';
      node.data.cacheHash = undefined;
    });
    get().showToast(`Loaded Memory Bank "${bank.name}".`);
  },
  spawnSavedMemoryBank: (bankId) => {
    const bank = get().savedMemoryBanks.find((b) => b.id === bankId);
    if (!bank) return null;
    const newId = get().addNode('memoryBank');
    get().loadMemoryBankIntoNode(newId, bankId);
    // Auto-wire to active Chat Architect and AI Synthesizer nodes on the canvas
    const currentNodes = get().nodes;
    for (const n of currentNodes) {
      if (n.id === newId) continue;
      if (n.data.nodeType === 'chatArchitect' || n.data.nodeType === 'aiSynthesizer') {
        get().connectEdge({
          source: newId,
          sourceHandle: 'out-canon',
          target: n.id,
          targetHandle: 'in-canon',
          portType: 'CANON',
        });
        if (bank.styleDirectives.trim()) {
          get().connectEdge({
            source: newId,
            sourceHandle: 'out-voice',
            target: n.id,
            targetHandle: 'in-voice',
            portType: 'VOICE',
          });
        }
      }
    }
    return newId;
  },
  deleteSavedMemoryBank: (bankId) =>
    set((s) => {
      s.savedMemoryBanks = s.savedMemoryBanks.filter((b) => b.id !== bankId);
      persistSavedMemoryBanks(s.savedMemoryBanks);
    }),
  absorbIntoMemoryBank: async (nodeId, options) => {
    const state = get();
    const bankNode = state.nodes.find((n) => n.id === nodeId && n.data.nodeType === 'memoryBank');
    if (!bankNode) return;

    // Gather connected nodes first; fall back to all Chat/Manuscript/Draft/Canon nodes if none are wired yet
    const linkedIds = new Set<string>();
    for (const e of state.edges) {
      if (e.target === nodeId) linkedIds.add(e.source);
      if (e.source === nodeId) linkedIds.add(e.target);
    }
    const candidates =
      linkedIds.size > 0
        ? state.nodes.filter((n) => linkedIds.has(n.id))
        : state.nodes.filter((n) => n.id !== nodeId);

    const sources: string[] = [];
    for (const n of candidates) {
      if (n.data.nodeType === 'chatArchitect' && n.data.chatMessages?.length) {
        const transcript = n.data.chatMessages
          .slice(-12)
          .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
          .join('\n');
        sources.push(`CHAT TRANSCRIPT (${n.data.title}):\n${transcript}`);
      } else if (n.data.nodeType === 'manuscriptStudio') {
        const prose = String(n.data.output || n.data.fields.manualDraft || '').trim();
        if (prose) sources.push(`MANUSCRIPT (${n.data.title}):\n${prose}`);
      } else if (n.data.nodeType === 'importedDraft') {
        const draft = String(n.data.fields.draftText || n.data.output || '').trim();
        if (draft) sources.push(`IMPORTED DRAFT (${n.data.title}):\n${draft}`);
      } else if (n.data.output && n.data.output.trim()) {
        sources.push(`${n.data.title}:\n${n.data.output.trim()}`);
      } else if (NODE_REGISTRY[n.data.nodeType].category === 'context') {
        const vals = Object.entries(n.data.fields)
          .filter(([, v]) => String(v).trim().length > 0)
          .map(([k, v]) => `${k}: ${String(v)}`)
          .join('\n');
        if (vals) sources.push(`${n.data.title}:\n${vals}`);
      }
    }

    if (sources.length === 0) {
      if (!options?.silent) {
        get().showToast('No connected chat, manuscript, or canon content found to absorb.');
      }
      return;
    }

    if (!options?.silent) {
      get().updateNodeData(nodeId, { status: 'running', errorMessage: undefined });
    }
    const modelCfg = options?.offlineOnly
      ? null
      : resolveModelConfig(state.engineConfig, bankNode.data.modelOverride);
    const res = await compressIntoMemoryBank({
      bankName: String(bankNode.data.fields.bankName || bankNode.data.title),
      incomingSources: sources,
      existing: {
        rollingSummary: String(bankNode.data.fields.rollingSummary || ''),
        lockedFacts: String(bankNode.data.fields.lockedFacts || ''),
        styleDirectives: String(bankNode.data.fields.styleDirectives || ''),
        openThreads: String(bankNode.data.fields.openThreads || ''),
      },
      modelCfg,
      adapter: getPlatformAdapter(),
    });

    const formatted = [
      `=== MEMORY BANK: ${String(bankNode.data.fields.bankName || bankNode.data.title)} ===`,
      res.rollingSummary ? `SUMMARY:\n${res.rollingSummary}` : '',
      res.lockedFacts ? `LOCKED FACTS:\n${res.lockedFacts}` : '',
      res.styleDirectives ? `STYLE DIRECTIVES:\n${res.styleDirectives}` : '',
      res.openThreads ? `OPEN THREADS:\n${res.openThreads}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    set((s) => {
      const target = s.nodes.find((n) => n.id === nodeId);
      if (!target) return;
      target.data.fields.rollingSummary = res.rollingSummary;
      target.data.fields.lockedFacts = res.lockedFacts;
      target.data.fields.styleDirectives = res.styleDirectives;
      target.data.fields.openThreads = res.openThreads;
      target.data.output = formatted;
      target.data.status = 'done';
      target.data.metrics = { words: res.wordCount, mode: res.mode };
    });
    if (!options?.silent) {
      get().showToast(`Absorbed context into Memory Bank (${res.wordCount} words, ${res.mode}).`);
    }
  },
  autoAbsorbMemoryBanks: async (limitToIds) => {
    const memNodes = get().nodes.filter(
      (n) =>
        n.data.nodeType === 'memoryBank' &&
        Boolean(n.data.fields.autoAbsorb ?? true) &&
        (!limitToIds || limitToIds.includes(n.id))
    );
    for (const m of memNodes) {
      await get().absorbIntoMemoryBank(m.id, { offlineOnly: true, silent: true });
    }
  },
});
