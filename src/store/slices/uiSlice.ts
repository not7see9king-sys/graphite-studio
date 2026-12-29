// Slice: ui. Entries moved verbatim from useStudioStore.ts by scripts/split-store.py;
// the store composes these; behaviour and storage keys are unchanged.
import type { StudioState } from '../useStudioStore';
import { getPlatformAdapter } from '@/adapters';
import { learnFromProjectFolder } from '@/engine/folderLearner';
import { CodexEntry } from '@/engine/types';

type Set = (recipe: (draft: StudioState) => void) => void;
type Get = () => StudioState;


export const createUiSlice = (set: Set, get: Get): Partial<StudioState> => ({
  mode: 'apprentice',
  viewLayout: 'graph',
  activeModal: null,
  availableUpdate: null,
  updateModalTab: 'updates',
  activeDrawer: 'nodes',
  leftDrawerOpen: true,
  rightDrawer: null,
  pendingImport: null,
  folderReport: null,
  folderScanning: false,
  zenTargetNodeId: null,
  diffTargetNodeId: null,
  noteFullscreenNodeId: null,
  toastMessage: null,
  setMode: (mode) => set((s) => { s.mode = mode; }),
  setAvailableUpdate: (info) => set((s) => { s.availableUpdate = info; }),
  openUpdatesModal: (tab = 'updates') =>
    set((s) => {
      s.updateModalTab = tab;
      s.activeModal = 'updates';
    }),
  setViewLayout: (layout) => set((s) => { s.viewLayout = layout; }),
  setActiveModal: (modal, targetNodeId = null) =>
    set((s) => {
      s.activeModal = modal;
      if (modal === 'zen') s.zenTargetNodeId = targetNodeId;
      if (modal === 'diff') s.diffTargetNodeId = targetNodeId;
      if (modal === 'noteFullscreen') s.noteFullscreenNodeId = targetNodeId;
    }),
  setActiveDrawer: (drawer) =>
    set((s) => {
      if (drawer === null) {
        s.leftDrawerOpen = false;
        s.rightDrawer = null;
        s.activeDrawer = null;
        return;
      }
      if (drawer === 'nodes') {
        s.leftDrawerOpen = !s.leftDrawerOpen;
      } else {
        s.rightDrawer = s.rightDrawer === drawer ? null : drawer;
      }
      s.activeDrawer = s.rightDrawer ?? (s.leftDrawerOpen ? 'nodes' : null);
    }),
  setLeftDrawerOpen: (open) =>
    set((s) => {
      s.leftDrawerOpen = open;
      s.activeDrawer = s.rightDrawer ?? (s.leftDrawerOpen ? 'nodes' : null);
    }),
  setRightDrawer: (drawer) =>
    set((s) => {
      s.rightDrawer = drawer;
      s.activeDrawer = s.rightDrawer ?? (s.leftDrawerOpen ? 'nodes' : null);
    }),
  startDocumentImport: (doc) =>
    set((s) => {
      s.pendingImport = doc;
      s.activeModal = 'documentImport';
    }),
  applyDocumentImport: async (action, replaceCanvas, titleOverride) => {
    const doc = get().pendingImport;
    if (!doc) return;
    const title = titleOverride || doc.title;
    const workType =
      doc.format === 'fountain'
        ? 'Screenplay / Script'
        : /essay|article|report|paper/i.test(doc.filename)
        ? 'Essay / Article'
        : /lore|world|bible|compendium/i.test(doc.filename)
        ? 'World Bible / Lore'
        : 'Novel / Chapter';

    if (replaceCanvas && action !== 'attach') {
      get().clearGraph();
      set((s) => {
        s.projectTitle = `${title} (${action.toUpperCase()})`;
      });
    }

    const draftId = get().addNode('importedDraft');
    get().updateNodeData(draftId, { title: `Draft: ${title}`, output: doc.content, status: 'done' });
    get().updateNodeField(draftId, 'title', title);
    get().updateNodeField(draftId, 'sourceFile', doc.filename);
    get().updateNodeField(draftId, 'workType', workType);
    get().updateNodeField(draftId, 'draftText', doc.content);

    const sampleSnippet = doc.content.slice(0, 1400);

    if (action === 'audit') {
      const voiceId = get().addNode('voiceDna');
      get().updateNodeField(voiceId, 'sample', sampleSnippet);
      const blId = get().addNode('antiSlopBlacklist');
      const gateId = get().addNode('slopGate');
      const auditId = get().addNode('hostileAuditor');
      const rewriteId = get().addNode('surgicalRewriter');
      const msId = get().addNode('manuscriptStudio');
      get().updateNodeField(msId, 'title', `${title} (Audited)`);
      const memId = get().addNode('memoryBank');
      get().updateNodeField(memId, 'bankName', `${title} Audit Memory`);

      get().connectEdge({ source: draftId, sourceHandle: 'out-prose', target: gateId, targetHandle: 'in-prose', portType: 'PROSE' });
      get().connectEdge({ source: blId, sourceHandle: 'out-negative', target: gateId, targetHandle: 'in-negative', portType: 'NEGATIVE' });
      get().connectEdge({ source: voiceId, sourceHandle: 'out-voice', target: gateId, targetHandle: 'in-voice', portType: 'VOICE' });
      get().connectEdge({ source: draftId, sourceHandle: 'out-prose', target: auditId, targetHandle: 'in-prose', portType: 'PROSE' });
      get().connectEdge({ source: voiceId, sourceHandle: 'out-voice', target: auditId, targetHandle: 'in-voice', portType: 'VOICE' });
      get().connectEdge({ source: draftId, sourceHandle: 'out-prose', target: rewriteId, targetHandle: 'in-prose', portType: 'PROSE' });
      get().connectEdge({ source: gateId, sourceHandle: 'out-audit', target: rewriteId, targetHandle: 'in-audit', portType: 'AUDIT' });
      get().connectEdge({ source: auditId, sourceHandle: 'out-audit', target: rewriteId, targetHandle: 'in-audit', portType: 'AUDIT' });
      get().connectEdge({ source: voiceId, sourceHandle: 'out-voice', target: rewriteId, targetHandle: 'in-voice', portType: 'VOICE' });
      get().connectEdge({ source: rewriteId, sourceHandle: 'out-prose', target: msId, targetHandle: 'in-prose', portType: 'PROSE' });
      get().connectEdge({ source: draftId, sourceHandle: 'out-prose', target: memId, targetHandle: 'in-prose', portType: 'PROSE' });
      get().tidyLayout();
      await get().absorbIntoMemoryBank(memId, { offlineOnly: true, silent: true });
    } else if (action === 'edit') {
      const rulesId = get().addNode('voiceRules');
      const gateId = get().addNode('slopGate');
      const rewriteId = get().addNode('surgicalRewriter');
      get().updateNodeField(rewriteId, 'strictness', 'Tighten Cadence');
      const msId = get().addNode('manuscriptStudio');
      get().updateNodeField(msId, 'title', `${title} (Edited)`);
      const memId = get().addNode('memoryBank');
      get().updateNodeField(memId, 'bankName', `${title} Edit Memory`);

      get().connectEdge({ source: draftId, sourceHandle: 'out-prose', target: gateId, targetHandle: 'in-prose', portType: 'PROSE' });
      get().connectEdge({ source: draftId, sourceHandle: 'out-prose', target: rewriteId, targetHandle: 'in-prose', portType: 'PROSE' });
      get().connectEdge({ source: gateId, sourceHandle: 'out-audit', target: rewriteId, targetHandle: 'in-audit', portType: 'AUDIT' });
      get().connectEdge({ source: rulesId, sourceHandle: 'out-voice', target: rewriteId, targetHandle: 'in-voice', portType: 'VOICE' });
      get().connectEdge({ source: rewriteId, sourceHandle: 'out-prose', target: msId, targetHandle: 'in-prose', portType: 'PROSE' });
      get().connectEdge({ source: draftId, sourceHandle: 'out-prose', target: memId, targetHandle: 'in-prose', portType: 'PROSE' });
      get().tidyLayout();
      await get().absorbIntoMemoryBank(memId, { offlineOnly: true, silent: true });
    } else if (action === 'review') {
      const auditId = get().addNode('hostileAuditor');
      const chatId = get().addNode('chatArchitect');
      get().connectEdge({ source: draftId, sourceHandle: 'out-prose', target: auditId, targetHandle: 'in-prose', portType: 'PROSE' });
      get().connectEdge({ source: draftId, sourceHandle: 'out-prose', target: chatId, targetHandle: 'in-prose', portType: 'PROSE' });
      get().connectEdge({ source: draftId, sourceHandle: 'out-canon', target: chatId, targetHandle: 'in-canon', portType: 'CANON' });
      get().connectEdge({ source: auditId, sourceHandle: 'out-audit', target: chatId, targetHandle: 'in-audit', portType: 'AUDIT' });
      get().tidyLayout();
    } else if (action === 'expand') {
      const memId = get().addNode('memoryBank');
      get().updateNodeField(memId, 'bankName', `${title} Continuity Memory`);
      const beatsId = get().addNode('beatSheet');
      get().updateNodeField(beatsId, 'sceneGoal', `Continue and expand "${title}" seamlessly.`);
      const synthId = get().addNode('aiSynthesizer');
      const gateId = get().addNode('slopGate');
      const msId = get().addNode('manuscriptStudio');
      get().updateNodeField(msId, 'title', `${title} (Expanded)`);

      get().connectEdge({ source: draftId, sourceHandle: 'out-prose', target: memId, targetHandle: 'in-prose', portType: 'PROSE' });
      get().connectEdge({ source: draftId, sourceHandle: 'out-canon', target: synthId, targetHandle: 'in-canon', portType: 'CANON' });
      get().connectEdge({ source: memId, sourceHandle: 'out-canon', target: synthId, targetHandle: 'in-canon', portType: 'CANON' });
      get().connectEdge({ source: beatsId, sourceHandle: 'out-beat', target: synthId, targetHandle: 'in-beat', portType: 'BEAT' });
      get().connectEdge({ source: synthId, sourceHandle: 'out-prose', target: gateId, targetHandle: 'in-prose', portType: 'PROSE' });
      get().connectEdge({ source: gateId, sourceHandle: 'out-prose', target: msId, targetHandle: 'in-prose', portType: 'PROSE' });
      get().tidyLayout();
      await get().absorbIntoMemoryBank(memId, { offlineOnly: true, silent: true });
    } else if (action === 'extract') {
      const chatId = get().addNode('chatArchitect');
      const companionMem = get().nodes.find((n) => n.data.nodeType === 'memoryBank');
      get().connectEdge({ source: draftId, sourceHandle: 'out-prose', target: chatId, targetHandle: 'in-prose', portType: 'PROSE' });
      if (companionMem) {
        get().updateNodeField(companionMem.id, 'bankName', `${title} Extracted Memory`);
        get().connectEdge({ source: draftId, sourceHandle: 'out-prose', target: companionMem.id, targetHandle: 'in-prose', portType: 'PROSE' });
        await get().absorbIntoMemoryBank(companionMem.id, { offlineOnly: true, silent: true });
      }
      await get().extractStateDelta(draftId);
      get().tidyLayout();
    }

    set((s) => {
      s.pendingImport = null;
      s.activeModal = null;
    });
    get().showToast(`Imported "${title}" (${doc.wordCount.toLocaleString()} words) into ${action} workflow.`);
  },
  scanProjectFolder: async (folderOverride) => {
    const root = folderOverride ?? get().projectRoot;
    if (!root) return null;
    set((s) => {
      s.folderScanning = true;
    });
    try {
      const report = await learnFromProjectFolder(root, getPlatformAdapter());
      set((s) => {
        s.folderReport = report;
      });
      for (const pref of report.learnedPreferences) {
        get().addMemory(pref.category, pref.fact, 'auto-learned');
      }
      get().showToast(
        `Zero-AI folder scan: ${report.filesScanned} files (~${report.totalWords.toLocaleString()} words), ${report.topEntities.length} entities, Voice DNA (${report.voiceMetrics.rhythmProfile}).`
      );
      return report;
    } catch (err) {
      get().showToast(err instanceof Error ? err.message : 'Folder scan failed.');
      return null;
    } finally {
      set((s) => {
        s.folderScanning = false;
      });
    }
  },
  applyFolderLearningToCanvas: () => {
    const report = get().folderReport;
    if (!report) return;
    const memId = get().addNode('memoryBank');
    get().updateNodeData(memId, { title: `Memory: ${report.memoryBankDraft.bankName}`, status: 'done' });
    get().updateNodeField(memId, 'bankName', report.memoryBankDraft.bankName);
    get().updateNodeField(memId, 'rollingSummary', report.memoryBankDraft.rollingSummary);
    get().updateNodeField(memId, 'lockedFacts', report.memoryBankDraft.lockedFacts);
    get().updateNodeField(memId, 'styleDirectives', report.memoryBankDraft.styleDirectives);
    get().updateNodeField(memId, 'openThreads', report.memoryBankDraft.openThreads);
    get().saveMemoryBankNode(memId);

    if (report.voiceSample.trim()) {
      const voiceId = get().addNode('voiceDna');
      get().updateNodeData(voiceId, { title: 'Folder Voice DNA (Zero-AI)' });
      get().updateNodeField(voiceId, 'sample', report.voiceSample);
    }
    get().showToast(`Placed & saved Zero-AI Memory Bank and Voice DNA from folder scan.`);
  },
  showToast: (msg) => set((s) => { s.toastMessage = msg; }),
  getCodexEntries: () => {
    const nodes = get().nodes;
    const entries: CodexEntry[] = [];
    for (const n of nodes) {
      const f = n.data.fields;
      if (n.data.nodeType === 'worldSetting') {
        entries.push({ id: `cx_${n.id}`, sourceNodeId: n.id, kind: 'World', name: String(f.worldName || n.data.title), summary: String(f.coreLaws || f.sensoryDetails || '') });
      } else if (n.data.nodeType === 'deepCharacter') {
        entries.push({ id: `cx_${n.id}`, sourceNodeId: n.id, kind: 'Character', name: String(f.name || n.data.title), summary: `${f.role || ''} - Want: ${f.want || ''}` });
      } else if (n.data.nodeType === 'loreHistory') {
        entries.push({ id: `cx_${n.id}`, sourceNodeId: n.id, kind: 'Lore', name: String(f.eraTitle || n.data.title), summary: String(f.hiddenTruth || f.officialRecord || '') });
      } else if (n.data.nodeType === 'itemArtifact') {
        entries.push({ id: `cx_${n.id}`, sourceNodeId: n.id, kind: 'Item', name: String(f.itemName || n.data.title), summary: String(f.function || '') });
      } else if (n.data.nodeType === 'faction') {
        entries.push({ id: `cx_${n.id}`, sourceNodeId: n.id, kind: 'Faction', name: String(f.factionName || n.data.title), summary: String(f.goal || '') });
      } else if (n.data.nodeType === 'timelineState') {
        entries.push({ id: `cx_${n.id}`, sourceNodeId: n.id, kind: 'Timeline', name: String(f.sceneClock || 'Current State'), summary: String(f.conditions || f.secretsState || '') });
      }
    }
    return entries;
  },
});
