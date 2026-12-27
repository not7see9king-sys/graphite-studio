import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { getPlatformAdapter } from '@/adapters';
import type { LocalEnvironmentInfo } from '@/adapters/types';
import {
  loadAccountSession,
  persistAccountSession,
  type AccountSession,
} from '@/engine/accountBilling';
import {
  allocateNextInvoiceNumber,
  loadInvoiceProfile,
  loadShiftLimitMinutes,
} from '@/engine/billingEngine';
import {
  loadCalendarEvents,
  loadCalendarSyncMeta,
  parseIcsCalendar,
  persistCalendarEvents,
  persistCalendarSyncMeta,
  type CalendarSyncMeta,
} from '@/engine/calendarEngine';
import { runChatArchitectTurn } from '@/engine/chatArchitectEngine';
import { extractContinuityDelta } from '@/engine/continuityExtractor';
import { runDagPipeline } from '@/engine/dagRunner';
import type { ImportedDocument } from '@/engine/documentImporter';
import { learnFromProjectFolder, type FolderLearningReport } from '@/engine/folderLearner';
import {
  compressIntoMemoryBank,
  loadSavedMemoryBanks,
  persistSavedMemoryBanks,
  type SavedMemoryBank,
} from '@/engine/memoryBank';
import { countWords } from '@/engine/voiceDnaAnalyzer';
import { findNonOverlappingPosition, layoutNodesNoOverlap } from '@/engine/layoutGraph';
import { resolveModelConfig } from '@/engine/modelRouter';
import type {
  CalendarEvent,
  ChatTurnMessage,
  CodexEntry,
  GlobalEngineConfig,
  GraphNodeData,
  NodeTypeId,
  PortType,
  StudioEdge,
  StudioMode,
  StudioNode,
  WorkspacePackId,
} from '@/engine/types';
import {
  loadUserMemories,
  saveUserMemories,
  type MemoryCategory,
  type UserMemoryEntry,
} from '@/engine/userMemory';
import { NODE_REGISTRY } from '@/nodes/registry';
import type { PresetDefinition } from '@/presets/schema';
import {
  loadInstalledPackageIds,
  MARKETPLACE_CATALOG,
  saveInstalledPackageIds,
} from '@/engine/pluginRegistry';
import { playStudioSound, sendDesktopNotification } from '@/engine/soundEngine';
import type { AvailableUpdateInfo } from '@/engine/releaseNotes';
import {
  applyStyleToDocument,
  BUILT_IN_STYLES,
  loadStyleState,
  resolveEffectiveStyle,
  saveStyleState,
  type PersistedStyleState,
  type StudioStylePreset,
  type StudioStyleTokens,
} from '@/theme/styleEngine';
import {
  applyThemeToDocument,
  BUILT_IN_THEMES,
  loadThemeState,
  resolveEffectiveTheme,
  saveThemeState,
  type PersistedThemeState,
  type ThemePreset,
  type ThemeTokens,
} from '@/theme/themeEngine';

export interface GraphSnapshot {
  id: string;
  name: string;
  createdAt: string;
  nodes: StudioNode[];
  edges: StudioEdge[];
}

export interface GraphHistoryEntry {
  nodes: StudioNode[];
  edges: StudioEdge[];
  projectTitle: string;
}

export type DocumentImportAction = 'audit' | 'edit' | 'review' | 'expand' | 'extract' | 'attach';

interface StudioState {
  // Graph state
  projectTitle: string;
  projectRoot: string | null;
  activePresetId: string | null;
  activeDocumentPath: string | null;
  nodes: StudioNode[];
  edges: StudioEdge[];
  selectedNodeId: string | null;

  // Undo/Redo temporal stack
  historyPast: GraphHistoryEntry[];
  historyFuture: GraphHistoryEntry[];

  // UI & Mode state
  mode: StudioMode;
  viewLayout: 'graph' | 'stack';
  isRunning: boolean;
  chatBusyNodeIds: string[];
  activeModal: null | 'presets' | 'customWizard' | 'engine' | 'zen' | 'diff' | 'snapshots' | 'clearConfirm' | 'commandPalette' | 'theme' | 'documentImport' | 'marketplace' | 'account' | 'calendar' | 'noteFullscreen' | 'updates' | 'tour';
  availableUpdate: AvailableUpdateInfo | null;
  updateModalTab: 'updates' | 'whatsnew';
  activeDrawer: null | 'nodes' | 'codex' | 'academy';
  leftDrawerOpen: boolean;
  rightDrawer: null | 'codex' | 'academy';
  pendingImport: ImportedDocument | null;
  folderReport: FolderLearningReport | null;
  folderScanning: boolean;
  zenTargetNodeId: string | null;
  diffTargetNodeId: string | null;
  noteFullscreenNodeId: string | null;
  toastMessage: string | null;
  calendarEvents: CalendarEvent[];
  calendarSyncMeta: CalendarSyncMeta;

  // Engine config (defaults to Zero-AI Offline until user chooses a provider)
  engineConfig: GlobalEngineConfig;
  localEnv: LocalEnvironmentInfo | null;
  snapshots: GraphSnapshot[];

  // Hermes-style User Memory & Reusable Memory Banks
  userMemories: UserMemoryEntry[];
  hermesUserMd: string | null;
  savedMemoryBanks: SavedMemoryBank[];

  // Theme Engine (5 Dark + 5 Light + Custom + Tuning) & Studio Style Engine (10 Styles + Connectors)
  themeState: PersistedThemeState;
  styleState: PersistedStyleState;
  installedPackages: string[];
  accountSession: AccountSession | null;
  enabledPacks: WorkspacePackId[];

  // Actions
  setMode: (mode: StudioMode) => void;
  toggleWorkspacePack: (pack: WorkspacePackId) => void;
  setViewLayout: (layout: 'graph' | 'stack') => void;
  setActiveModal: (modal: StudioState['activeModal'], targetNodeId?: string | null) => void;
  setActiveDrawer: (drawer: StudioState['activeDrawer']) => void;
  setLeftDrawerOpen: (open: boolean) => void;
  setRightDrawer: (drawer: StudioState['rightDrawer']) => void;
  startDocumentImport: (doc: ImportedDocument) => void;
  applyDocumentImport: (action: DocumentImportAction, replaceCanvas: boolean, titleOverride?: string) => Promise<void>;
  scanProjectFolder: (folderOverride?: string) => Promise<FolderLearningReport | null>;
  applyFolderLearningToCanvas: () => void;
  setProjectRoot: (root: string | null) => void;
  setProjectTitle: (title: string) => void;
  setActiveDocumentPath: (path: string | null) => void;
  setEngineConfig: (patch: Partial<GlobalEngineConfig>) => void;
  showToast: (msg: string | null) => void;

  undo: () => void;
  redo: () => void;
  extractStateDelta: (sourceNodeId?: string) => Promise<void>;

  loadPreset: (preset: PresetDefinition, options?: { includeChat?: boolean }) => void;
  tidyLayout: () => void;
  clearGraph: () => void;
  addNode: (nodeType: NodeTypeId, position?: { x: number; y: number }) => string;
  duplicateNode: (nodeId: string) => string | null;
  saveAndDetachChapter: (nodeId: string) => string | null;
  disconnectNodeWires: (nodeId: string) => void;
  removeNode: (nodeId: string) => void;
  updateNodeField: (nodeId: string, key: string, value: string | number | boolean) => void;
  updateNodeData: (nodeId: string, patch: Partial<GraphNodeData>) => void;
  togglePinNode: (nodeId: string) => void;
  /** Position lock: excluded from Tidy so a hand-placed node stays put. */
  toggleLayoutPin: (nodeId: string) => void;
  setNodes: (nodes: StudioNode[]) => void;
  setEdges: (edges: StudioEdge[]) => void;
  connectEdge: (edge: { source: string; sourceHandle: string; target: string; targetHandle: string; portType: PortType }) => void;
  removeEdge: (edgeId: string) => void;

  // Execution & Interactive Chat Architect
  runPipeline: (startFromNodeId?: string, forceRerun?: boolean) => Promise<void>;
  sendChatMessage: (chatNodeId: string, userText: string) => Promise<void>;
  relayChatToPeer: (sourceChatId: string, targetChatId: string, rounds?: number) => Promise<void>;

  // Local Environment & User Memory (Hermes-style)
  refreshLocalEnvironment: () => Promise<LocalEnvironmentInfo>;
  addMemory: (category: MemoryCategory, fact: string, source?: UserMemoryEntry['source']) => void;
  removeMemory: (memoryId: string) => void;

  // Reusable Memory Bank Nodes
  saveMemoryBankNode: (nodeId: string) => string | null;
  loadMemoryBankIntoNode: (nodeId: string, bankId: string) => void;
  spawnSavedMemoryBank: (bankId: string) => string | null;
  deleteSavedMemoryBank: (bankId: string) => void;
  absorbIntoMemoryBank: (nodeId: string, options?: { offlineOnly?: boolean; silent?: boolean }) => Promise<void>;
  autoAbsorbMemoryBanks: (limitToIds?: string[]) => Promise<void>;

  // Theme & Style actions
  selectTheme: (themeId: string) => void;
  tuneActiveTheme: (patch: Partial<ThemeTokens>) => void;
  resetThemePreset: (themeId: string) => void;
  createCustomTheme: (name: string, mode: 'dark' | 'light', tokens: ThemeTokens) => string;
  deleteCustomTheme: (themeId: string) => void;
  importThemePreset: (preset: ThemePreset) => void;

  selectStyle: (styleId: string) => void;
  tuneActiveStyle: (patch: Partial<StudioStyleTokens>) => void;
  resetStylePreset: (styleId: string) => void;
  createCustomStyle: (name: string, recommendedMode: 'dark' | 'light' | 'any', tokens: StudioStyleTokens) => string;
  deleteCustomStyle: (styleId: string) => void;
  importStylePreset: (preset: StudioStylePreset) => void;

  // Marketplace, Account & Updates actions
  installMarketplacePackage: (pkgId: string) => void;
  uninstallMarketplacePackage: (pkgId: string) => void;
  setAccountSession: (session: AccountSession | null) => void;
  signOutAccount: () => void;
  setAvailableUpdate: (info: AvailableUpdateInfo | null) => void;
  openUpdatesModal: (tab?: 'updates' | 'whatsnew') => void;

  // Calendar actions (standalone offline + .ics / Google sync)
  addCalendarEvent: (ev: Omit<CalendarEvent, 'id'>) => string;
  updateCalendarEvent: (eventId: string, patch: Partial<CalendarEvent>) => void;
  deleteCalendarEvent: (eventId: string) => void;
  importCalendarEvents: (incoming: CalendarEvent[]) => void;
  syncCalendarFromIcsUrl: (icsUrl: string) => Promise<number>;

  // Snapshots & Codex
  saveSnapshot: (name: string) => void;
  restoreSnapshot: (snapshotId: string) => void;
  deleteSnapshot: (snapshotId: string) => void;
  getCodexEntries: () => CodexEntry[];
}

const SNAPSHOT_STORAGE_KEY = 'graphite_snapshots_v1';
const WORKSPACE_PACKS_KEY = 'graphite_workspace_packs_v1';
const ALL_WORKSPACE_PACKS: WorkspacePackId[] = ['core', 'pro', 'legal', 'pm'];

function loadEnabledWorkspacePacks(): WorkspacePackId[] {
  if (typeof localStorage === 'undefined') return [...ALL_WORKSPACE_PACKS];
  try {
    const raw = localStorage.getItem(WORKSPACE_PACKS_KEY);
    if (!raw) return [...ALL_WORKSPACE_PACKS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...ALL_WORKSPACE_PACKS];
    const valid = parsed.filter((p): p is WorkspacePackId => ALL_WORKSPACE_PACKS.includes(p));
    return valid.includes('core') ? valid : ['core', ...valid];
  } catch {
    return [...ALL_WORKSPACE_PACKS];
  }
}

const CHAT_STARTER_POOL: string[] = [
  'Build a grounded fantasy world with strict physical laws',
  'Forge a deep protagonist with a public mask and hidden wound',
  'Plan a tense heist chapter with Anti-Slop guardrails',
  'Prep a D&D Three-Clue investigation session',
  'Outline a contrarian long-form essay backed by real evidence',
  'Design a rival faction with real leverage and an internal crack',
  'Create a noir detective mystery set in a rainy port city',
  'Audit my existing chapter for filter verbs, clichés, and flat pacing',
  'Script a 6-panel comic page with crisp visual beats',
  'Build a sci-fi colony setting where air and water dictate politics',
  'Map out a morally grey villain who believes they are right',
  'Draft a sharp executive memo or client proposal with zero fluff',
  'Design a cursed artifact with a steep personal cost',
  'Plan a bottle-episode dialogue scene built entirely on subtext',
  'Cross-reference two contracts or testimonies for contradictions',
  'Start a personal memoir chapter anchored in one concrete object',
  'Run a live D&D tavern encounter with escalating threat clocks',
  'Build an investigative journalism outline with verifiable citations',
  'Craft an opening chapter hook that begins mid-action',
  'Organise a multi-chapter novel bible with a reusable Memory Bank',
];

function pickRandomChatStarters(count = 4): string[] {
  const pool = [...CHAT_STARTER_POOL];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

function buildWelcomeChatMessage(nodeId: string): ChatTurnMessage {
  return {
    id: `welcome_${nodeId}`,
    role: 'assistant',
    timestamp: new Date().toISOString(),
    content:
      'What would you like to build? Tell me your idea (a world, a character, a novel scene, a D&D session, or an essay) and I will populate and wire the right nodes onto the canvas while guiding each next step.',
    nextSteps: pickRandomChatStarters(4),
  };
}

function loadStoredSnapshots(): GraphSnapshot[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SNAPSHOT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function persistSnapshots(snaps: GraphSnapshot[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(snaps.slice(0, 25)));
  } catch {
    // Ignore storage quota errors
  }
}

export const useStudioStore = create<StudioState>()(
  immer((set, get) => ({
    projectTitle: 'Anti-Slop Showcase Pipeline',
    projectRoot: null,
    activePresetId: null,
    activeDocumentPath: null,
    nodes: [],
    edges: [],
    selectedNodeId: null,
    historyPast: [],
    historyFuture: [],

    mode: 'apprentice',
    viewLayout: 'graph',
    isRunning: false,
    chatBusyNodeIds: [],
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
    calendarEvents: loadCalendarEvents(),
    calendarSyncMeta: loadCalendarSyncMeta(),

    engineConfig: {
      provider: 'offline',
      baseUrl: 'http://127.0.0.1:11434',
      model: 'qwen4',
      temperature: 0.7,
      effort: 'medium',
      requestTimeoutSec: 180,
      apiKeyRef: '',
    },
    localEnv: null,
    snapshots: loadStoredSnapshots(),
    userMemories: loadUserMemories(),
    hermesUserMd: null,
    savedMemoryBanks: loadSavedMemoryBanks(),
    themeState: loadThemeState(),
    styleState: loadStyleState(),
    installedPackages: loadInstalledPackageIds(),
    accountSession: loadAccountSession(),
    enabledPacks: loadEnabledWorkspacePacks(),

    setMode: (mode) => set((s) => { s.mode = mode; }),
    toggleWorkspacePack: (pack) =>
      set((s) => {
        if (pack === 'core') return; // Core writing tools always stay available
        const exists = s.enabledPacks.includes(pack);
        s.enabledPacks = exists
          ? s.enabledPacks.filter((p) => p !== pack)
          : [...s.enabledPacks, pack];
        if (typeof localStorage !== 'undefined') {
          try {
            localStorage.setItem(WORKSPACE_PACKS_KEY, JSON.stringify(s.enabledPacks));
          } catch {
            // ignore storage errors
          }
        }
      }),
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
    setProjectRoot: (root) => set((s) => { s.projectRoot = root; }),
    setProjectTitle: (title) =>
      set((s) => {
        const cleaned = title.trim();
        s.projectTitle = cleaned || 'Untitled Graph';
      }),
    setActiveDocumentPath: (path) => set((s) => { s.activeDocumentPath = path; }),
    setEngineConfig: (patch) =>
      set((s) => {
        s.engineConfig = { ...s.engineConfig, ...patch };
      }),
    showToast: (msg) => set((s) => { s.toastMessage = msg; }),

    loadPreset: (preset, options) =>
      set((s) => {
        if (s.nodes.length > 0) {
          s.historyPast.push({
            nodes: JSON.parse(JSON.stringify(s.nodes)),
            edges: JSON.parse(JSON.stringify(s.edges)),
            projectTitle: s.projectTitle,
          });
          if (s.historyPast.length > 40) s.historyPast.shift();
          s.historyFuture = [];
        }
        s.activePresetId = preset.id;
        s.projectTitle = preset.name;
        let rawNodes: StudioNode[] = preset.nodes.map((n) => ({
          id: n.id,
          type: 'proseNode',
          position: { ...n.position },
          data: {
            nodeType: n.nodeType,
            title: n.title || NODE_REGISTRY[n.nodeType].label,
            fields: { ...NODE_REGISTRY[n.nodeType].defaultFields, ...n.fields },
            status: 'idle',
          },
        }));
        let rawEdges: StudioEdge[] = preset.edges.map((e) => ({
          id: e.id,
          source: e.source,
          sourceHandle: e.sourceHandle,
          target: e.target,
          targetHandle: e.targetHandle,
          data: { portType: e.portType },
        }));

        // Optional per-load override: remove Chat Architect node when user selects "No Chat"
        if (options?.includeChat === false) {
          const chatNodes = rawNodes.filter((n) => n.data.nodeType === 'chatArchitect');
          if (chatNodes.length > 0) {
            const chatIds = new Set(chatNodes.map((n) => n.id));
            const existingSynth = rawNodes.find((n) => n.data.nodeType === 'aiSynthesizer');
            const hadOutgoingProse = rawEdges.some((e) => chatIds.has(e.source));
            const hadIncoming = rawEdges.some((e) => chatIds.has(e.target));

            // If Chat Architect was the sole execution hub bridging inputs -> manuscript, swap it to aiSynthesizer
            let replacementId: string | null = existingSynth?.id ?? null;
            if (!replacementId && (hadOutgoingProse || hadIncoming)) {
              replacementId = `aiSynthesizer_preset_${preset.id}`;
              rawNodes.push({
                id: replacementId,
                type: 'proseNode',
                position: { ...chatNodes[0].position },
                data: {
                  nodeType: 'aiSynthesizer',
                  title: 'Draft Synthesizer',
                  fields: { ...NODE_REGISTRY.aiSynthesizer.defaultFields },
                  status: 'idle',
                },
              });
            }

            rawNodes = rawNodes.filter((n) => !chatIds.has(n.id));
            const nextEdges: StudioEdge[] = [];
            const seenEdgeKeys = new Set<string>();
            const synthInputs = new Set(NODE_REGISTRY.aiSynthesizer.inputs.map((p) => p.id));
            const synthOutputs = new Set(NODE_REGISTRY.aiSynthesizer.outputs.map((p) => p.id));

            for (const e of rawEdges) {
              let src = e.source;
              let srcH = e.sourceHandle;
              let tgt = e.target;
              let tgtH = e.targetHandle;

              if (chatIds.has(src) && chatIds.has(tgt)) continue;
              if (chatIds.has(src)) {
                if (!replacementId || !synthOutputs.has(srcH)) continue;
                src = replacementId;
              }
              if (chatIds.has(tgt)) {
                if (!replacementId || !synthInputs.has(tgtH)) continue;
                tgt = replacementId;
              }
              const key = `${src}:${srcH}->${tgt}:${tgtH}`;
              if (seenEdgeKeys.has(key)) continue;
              seenEdgeKeys.add(key);
              nextEdges.push({
                ...e,
                id: `e_${src}_${srcH}_${tgt}_${tgtH}`,
                source: src,
                sourceHandle: srcH,
                target: tgt,
                targetHandle: tgtH,
              });
            }
            rawEdges = nextEdges;
          }
        }

        // Attach a fresh, wired Memory Bank node to every loaded preset (zero orphan nodes)
        if (!rawNodes.some((n) => n.data.nodeType === 'memoryBank')) {
          const memId = `memoryBank_preset_${preset.id}`;
          rawNodes.push({
            id: memId,
            type: 'proseNode',
            position: { x: 48, y: 60 },
            data: {
              nodeType: 'memoryBank',
              title: 'Memory Bank',
              fields: {
                ...NODE_REGISTRY.memoryBank.defaultFields,
                bankName: `${preset.name} Memory`,
              },
              status: 'idle',
            },
          });
          // Prefer feeding into any CANON-accepting execution/audit/drafter node
          const consumer =
            rawNodes.find((n) => n.data.nodeType === 'aiSynthesizer') ??
            rawNodes.find((n) => n.data.nodeType === 'chatArchitect') ??
            rawNodes.find((n) => n.data.nodeType === 'hostileAuditor') ??
            rawNodes.find((n) => n.data.nodeType === 'legalCrossRef') ??
            rawNodes.find((n) => n.data.nodeType === 'emailClient') ??
            rawNodes.find((n) => n.data.nodeType === 'whatIfSplitter') ??
            rawNodes.find(
              (n) =>
                n.id !== memId &&
                NODE_REGISTRY[n.data.nodeType].inputs.some((p) => p.id === 'in-canon')
            );
          if (consumer) {
            rawEdges.push({
              id: `e_${memId}_out-canon_${consumer.id}_in-canon`,
              source: memId,
              sourceHandle: 'out-canon',
              target: consumer.id,
              targetHandle: 'in-canon',
              data: { portType: 'CANON' },
            });
          } else {
            // Fallback: wire upstream prose/canon sources directly INTO the Memory Bank so it absorbs cleanly
            const sourceProse =
              rawNodes.find((n) => n.data.nodeType === 'importedDraft') ??
              rawNodes.find((n) => n.data.nodeType === 'slopGate') ??
              rawNodes.find((n) => n.data.nodeType === 'officeDoc') ??
              rawNodes.find((n) => n.data.nodeType === 'manuscriptStudio');
            if (sourceProse) {
              const outPort = NODE_REGISTRY[sourceProse.data.nodeType].outputs.find(
                (p) => p.type === 'PROSE' || p.type === 'CANON'
              );
              if (outPort) {
                rawEdges.push({
                  id: `e_${sourceProse.id}_${outPort.id}_${memId}_in-${outPort.type === 'PROSE' ? 'prose' : 'canon'}`,
                  source: sourceProse.id,
                  sourceHandle: outPort.id,
                  target: memId,
                  targetHandle: outPort.type === 'PROSE' ? 'in-prose' : 'in-canon',
                  data: { portType: outPort.type },
                });
              }
            } else {
              const canonSource = rawNodes.find(
                (n) => n.id !== memId && NODE_REGISTRY[n.data.nodeType].outputs.some((p) => p.type === 'CANON')
              );
              if (canonSource) {
                const p = NODE_REGISTRY[canonSource.data.nodeType].outputs.find((o) => o.type === 'CANON')!;
                rawEdges.push({
                  id: `e_${canonSource.id}_${p.id}_${memId}_in-canon`,
                  source: canonSource.id,
                  sourceHandle: p.id,
                  target: memId,
                  targetHandle: 'in-canon',
                  data: { portType: 'CANON' },
                });
              }
            }
          }
        }

        // Optional per-load override: attach & wire an AI Chat Architect node when user selects "With Chat"
        if (options?.includeChat === true && !rawNodes.some((n) => n.data.nodeType === 'chatArchitect')) {
          const chatId = `chatArchitect_preset_${preset.id}`;
          rawNodes.push({
            id: chatId,
            type: 'proseNode',
            position: { x: 48, y: 420 },
            data: {
              nodeType: 'chatArchitect',
              title: 'AI Chat Architect',
              fields: { ...NODE_REGISTRY.chatArchitect.defaultFields, showThinking: true },
              status: 'idle',
              chatMessages: [buildWelcomeChatMessage(chatId)],
            },
          });
          // Wire Memory Bank or first CANON source into Chat Architect
          const memNode =
            rawNodes.find((n) => n.data.nodeType === 'memoryBank') ??
            rawNodes.find((n) => n.id !== chatId && NODE_REGISTRY[n.data.nodeType].outputs.some((p) => p.type === 'CANON'));
          if (memNode) {
            const outCanon = NODE_REGISTRY[memNode.data.nodeType].outputs.find((p) => p.type === 'CANON');
            if (outCanon) {
              rawEdges.push({
                id: `e_${memNode.id}_${outCanon.id}_${chatId}_in-canon`,
                source: memNode.id,
                sourceHandle: outCanon.id,
                target: chatId,
                targetHandle: 'in-canon',
                data: { portType: 'CANON' },
              });
            }
          }
          // Wire Chat Architect output into Manuscript Studio or Synthesizer if present
          const sink =
            rawNodes.find((n) => n.data.nodeType === 'manuscriptStudio') ??
            rawNodes.find((n) => n.data.nodeType === 'slopGate') ??
            rawNodes.find((n) => n.data.nodeType === 'officeDoc');
          if (sink) {
            const inProse = NODE_REGISTRY[sink.data.nodeType].inputs.find((p) => p.type === 'PROSE');
            if (inProse) {
              rawEdges.push({
                id: `e_${chatId}_out-prose_${sink.id}_${inProse.id}`,
                source: chatId,
                sourceHandle: 'out-prose',
                target: sink.id,
                targetHandle: inProse.id,
                data: { portType: 'PROSE' },
              });
            }
          }
        }

        // If removing chatArchitect left any node orphaned, reconnect canon sources to Memory Bank
        if (options?.includeChat === false) {
          const wired = new Set<string>();
          for (const e of rawEdges) {
            wired.add(e.source);
            wired.add(e.target);
          }
          const memNode = rawNodes.find((n) => n.data.nodeType === 'memoryBank');
          if (memNode) {
            for (const n of rawNodes) {
              if (n.id === memNode.id || wired.has(n.id)) continue;
              const outC = NODE_REGISTRY[n.data.nodeType].outputs.find((p) => p.type === 'CANON' || p.type === 'PROSE');
              const inP = NODE_REGISTRY[n.data.nodeType].inputs.find((p) => p.type === 'CANON');
              if (outC) {
                rawEdges.push({
                  id: `e_${n.id}_${outC.id}_${memNode.id}_${outC.type === 'PROSE' ? 'in-prose' : 'in-canon'}`,
                  source: n.id,
                  sourceHandle: outC.id,
                  target: memNode.id,
                  targetHandle: outC.type === 'PROSE' ? 'in-prose' : 'in-canon',
                  data: { portType: outC.type },
                });
                wired.add(n.id);
                wired.add(memNode.id);
              } else if (inP) {
                rawEdges.push({
                  id: `e_${memNode.id}_out-canon_${n.id}_${inP.id}`,
                  source: memNode.id,
                  sourceHandle: 'out-canon',
                  target: n.id,
                  targetHandle: inP.id,
                  data: { portType: 'CANON' },
                });
                wired.add(n.id);
                wired.add(memNode.id);
              }
            }
          }
        }

        // Enforce non-overlapping clean column spacing for every preset
        s.nodes = layoutNodesNoOverlap(rawNodes, rawEdges);
        s.edges = rawEdges;
        s.activeModal = null;
      }),

    tidyLayout: () =>
      set((s) => {
        s.historyPast.push({
          nodes: JSON.parse(JSON.stringify(s.nodes)),
          edges: JSON.parse(JSON.stringify(s.edges)),
          projectTitle: s.projectTitle,
        });
        if (s.historyPast.length > 40) s.historyPast.shift();
        s.historyFuture = [];
        // Nodes the user pinned keep their exact coordinates. Tidy still routes everything
        // else around them, so a hand-placed layout survives a retidy instead of being
        // reflowed with the rest of the graph.
        const pinnedIds = new Set(
          s.nodes.filter((n) => n.data.layoutPinned).map((n) => n.id)
        );
        s.nodes = layoutNodesNoOverlap(s.nodes, s.edges, pinnedIds);
      }),

    clearGraph: () =>
      set((s) => {
        if (s.nodes.length > 0) {
          s.historyPast.push({
            nodes: JSON.parse(JSON.stringify(s.nodes)),
            edges: JSON.parse(JSON.stringify(s.edges)),
            projectTitle: s.projectTitle,
          });
          if (s.historyPast.length > 40) s.historyPast.shift();
          s.historyFuture = [];
        }
        s.nodes = [];
        s.edges = [];
        s.activePresetId = null;
        s.projectTitle = 'Untitled Graph';
        s.activeModal = null;
      }),

    undo: () =>
      set((s) => {
        const prev = s.historyPast.pop();
        if (!prev) return;
        s.historyFuture.push({
          nodes: JSON.parse(JSON.stringify(s.nodes)),
          edges: JSON.parse(JSON.stringify(s.edges)),
          projectTitle: s.projectTitle,
        });
        s.nodes = prev.nodes;
        s.edges = prev.edges;
        s.projectTitle = prev.projectTitle;
        s.toastMessage = 'Undid last graph change.';
      }),

    redo: () =>
      set((s) => {
        const next = s.historyFuture.pop();
        if (!next) return;
        s.historyPast.push({
          nodes: JSON.parse(JSON.stringify(s.nodes)),
          edges: JSON.parse(JSON.stringify(s.edges)),
          projectTitle: s.projectTitle,
        });
        s.nodes = next.nodes;
        s.edges = next.edges;
        s.projectTitle = next.projectTitle;
        s.toastMessage = 'Redid graph change.';
      }),

    extractStateDelta: async (sourceNodeId) => {
      const state = get();
      const sourceNode =
        (sourceNodeId ? state.nodes.find((n) => n.id === sourceNodeId) : undefined) ??
        state.nodes.find((n) => n.data.nodeType === 'manuscriptStudio') ??
        state.nodes.find((n) => n.data.nodeType === 'importedDraft') ??
        state.nodes.find((n) => n.data.nodeType === 'surgicalRewriter') ??
        state.nodes.find((n) => n.data.nodeType === 'aiSynthesizer');

      const prose =
        sourceNode?.data.output ||
        String(
          sourceNode?.data.fields.draftText ||
            sourceNode?.data.fields.manualDraft ||
            sourceNode?.data.fields.offlineManualDraft ||
            ''
        );

      if (!prose.trim()) {
        get().showToast('No prose available yet to extract a continuity delta.');
        return;
      }

      let timelineNode = state.nodes.find((n) => n.data.nodeType === 'timelineState');
      const prevFields = timelineNode?.data.fields ?? {};

      const modelCfg = resolveModelConfig(state.engineConfig);
      const delta = await extractContinuityDelta({
        prose,
        previousState: {
          sceneClock: String(prevFields.sceneClock || ''),
          conditions: String(prevFields.conditions || ''),
          inventory: String(prevFields.inventory || ''),
          secretsState: String(prevFields.secretsState || ''),
        },
        modelCfg,
        adapter: getPlatformAdapter(),
      });

      let targetId = timelineNode?.id;
      if (!targetId) {
        targetId = get().addNode('timelineState');
        get().updateNodeData(targetId, { title: 'Continuity State Delta (Updated)' });
      }

      get().updateNodeField(targetId, 'sceneClock', delta.sceneClock);
      get().updateNodeField(targetId, 'conditions', delta.conditions);
      get().updateNodeField(targetId, 'inventory', delta.inventory);
      get().updateNodeField(targetId, 'secretsState', delta.secretsState);
      get().updateNodeData(targetId, {
        status: 'done',
        metrics: { extractedVia: delta.mode },
      });
      get().showToast(`Extracted continuity delta into Timeline node (${delta.mode}).`);
    },

    addNode: (nodeType, position) => {
      const def = NODE_REGISTRY[nodeType];
      const id = `${nodeType}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      const existing = get().nodes;
      let pos = position;
      if (!pos) {
        if (existing.length === 0) {
          // Give Chat Architect room on its left so its companion Memory Bank & spawned Context nodes fan cleanly to the left
          pos = nodeType === 'chatArchitect' ? { x: 540, y: 60 } : { x: 60, y: 60 };
        } else {
          const anchor = existing[existing.length - 1];
          pos = findNonOverlappingPosition(existing, anchor, 'right');
        }
      }
      set((s) => {
        s.historyPast.push({
          nodes: JSON.parse(JSON.stringify(s.nodes)),
          edges: JSON.parse(JSON.stringify(s.edges)),
          projectTitle: s.projectTitle,
        });
        if (s.historyPast.length > 40) s.historyPast.shift();
        s.historyFuture = [];
        const extraFields: Record<string, string | number | boolean> = {};
        if (nodeType === 'invoiceNode') {
          const prof = loadInvoiceProfile();
          extraFields.issuerName = prof.issuerName;
          extraFields.currency = prof.currency;
          extraFields.taxRatePct = prof.taxRatePct;
          extraFields.dueDate = prof.dueDate;
          extraFields.paymentNotes = prof.paymentNotes;
          extraFields.invoiceNumber = allocateNextInvoiceNumber();
        } else if (nodeType === 'workTracker') {
          extraFields.minutesWorked = 0;
          extraFields.pagesReviewed = 0;
          extraFields.shiftLimitMinutes = loadShiftLimitMinutes();
          extraFields.timerState = 'idle';
          extraFields.elapsedSeconds = 0;
          extraFields.encryptedSeal = '';
          extraFields.lockedAt = '';
          extraFields.lockedBy = '';
        } else if (nodeType === 'chatArchitect') {
          extraFields.showThinking = true;
        }
        const createdNode: StudioNode = {
          id,
          type: 'proseNode',
          position: pos!,
          data: {
            nodeType,
            title: def.label,
            fields: {
              ...def.defaultFields,
              ...extraFields,
            },
            status: 'idle',
            chatMessages:
              nodeType === 'chatArchitect'
                ? [buildWelcomeChatMessage(id)]
                : undefined,
          },
        };
        s.nodes.push(createdNode);

        // Every AI Chat Architect automatically spawns its own fresh, wired Memory Bank node
        if (nodeType === 'chatArchitect') {
          const memId = `memoryBank_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
          const memPos = findNonOverlappingPosition(s.nodes, createdNode, 'left');
          s.nodes.push({
            id: memId,
            type: 'proseNode',
            position: memPos,
            data: {
              nodeType: 'memoryBank',
              title: 'Chat Memory Bank',
              fields: {
                ...NODE_REGISTRY.memoryBank.defaultFields,
                bankName: 'Chat Session Memory',
              },
              status: 'idle',
            },
          });
          s.edges.push(
            {
              id: `e_${memId}_out-canon_${id}_in-canon`,
              source: memId,
              sourceHandle: 'out-canon',
              target: id,
              targetHandle: 'in-canon',
              data: { portType: 'CANON' },
            },
            {
              id: `e_${memId}_out-voice_${id}_in-voice`,
              source: memId,
              sourceHandle: 'out-voice',
              target: id,
              targetHandle: 'in-voice',
              data: { portType: 'VOICE' },
            }
          );
        }
      });
      return id;
    },

    duplicateNode: (nodeId) => {
      const orig = get().nodes.find((n) => n.id === nodeId);
      if (!orig) return null;
      const newId = `${orig.data.nodeType}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      const pos = findNonOverlappingPosition(get().nodes, orig, 'right');
      set((s) => {
        s.nodes.push({
          id: newId,
          type: orig.type,
          position: pos,
          data: {
            ...JSON.parse(JSON.stringify(orig.data)),
            title: `${orig.data.title} (Copy)`,
            status: 'idle',
            cacheHash: undefined,
          },
        });
      });
      get().showToast(`Duplicated "${orig.data.title}".`);
      return newId;
    },

    saveAndDetachChapter: (nodeId) => {
      const state = get();
      const orig = state.nodes.find((n) => n.id === nodeId);
      if (!orig) return null;

      const currentTitle = String(orig.data.fields.title || orig.data.title || 'Chapter 1').trim();
      const savedText = String(orig.data.output || orig.data.fields.manualDraft || '').trim();

      // Auto-increment chapter / part number for the fresh Manuscript node
      let nextTitle = `${currentTitle} (Part 2)`;
      const numMatch = currentTitle.match(/^(.*?(?:chapter|ch\.?|part|act|section|scene)\s*)(\d+)(.*)$/i);
      if (numMatch) {
        nextTitle = `${numMatch[1]}${parseInt(numMatch[2], 10) + 1}${numMatch[3]}`;
      } else {
        const trailingNum = currentTitle.match(/^(.*?)(\d+)$/);
        if (trailingNum) {
          nextTitle = `${trailingNum[1]}${parseInt(trailingNum[2], 10) + 1}`;
        }
      }

      const incomingProseEdges = state.edges.filter((e) => e.target === nodeId && e.targetHandle === 'in-prose');
      const newId = `manuscriptStudio_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;

      // Save an instant snapshot before detaching
      state.saveSnapshot(`Archived: ${currentTitle}`);

      // If a project folder is linked, auto-save the archived chapter to disk as Markdown
      if (state.projectRoot && savedText) {
        const slug = currentTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'chapter';
        void getPlatformAdapter()
          .writeTextFile(state.projectRoot, `chapters/${slug}.md`, `# ${currentTitle}\n\n${savedText}\n`)
          .catch(() => {});
      }

      set((s) => {
        s.historyPast.push({
          nodes: JSON.parse(JSON.stringify(s.nodes)),
          edges: JSON.parse(JSON.stringify(s.edges)),
          projectTitle: s.projectTitle,
        });
        if (s.historyPast.length > 40) s.historyPast.shift();
        s.historyFuture = [];

        // 1. Freeze & pin the completed chapter so future runs never overwrite it
        const targetNode = s.nodes.find((n) => n.id === nodeId);
        if (targetNode) {
          targetNode.data.fields.manualDraft = savedText;
          targetNode.data.output = savedText;
          targetNode.data.pinned = true;
          targetNode.data.status = 'cached';
          if (!targetNode.data.title.includes('(Saved)')) {
            targetNode.data.title = `${targetNode.data.title} (Saved)`;
          }
        }

        // 2. Detach incoming prose wires from the archived chapter
        s.edges = s.edges.filter((e) => !(e.target === nodeId && e.targetHandle === 'in-prose'));

        // 3. Spawn a fresh Manuscript & Telemetry Studio node positioned cleanly below/beside
        const nextPos = findNonOverlappingPosition(s.nodes, orig, 'right');
        s.nodes.push({
          id: newId,
          type: 'proseNode',
          position: nextPos,
          data: {
            nodeType: 'manuscriptStudio',
            title: nextTitle,
            fields: {
              ...NODE_REGISTRY.manuscriptStudio.defaultFields,
              title: nextTitle,
              author: String(orig.data.fields.author || ''),
              manualDraft: '',
            },
            status: 'idle',
          },
        });

        // 4. Re-wire all upstream PROSE sources directly into the new chapter node
        for (const edge of incomingProseEdges) {
          s.edges.push({
            id: `e_${edge.source}_${edge.sourceHandle}_${newId}_in-prose`,
            source: edge.source,
            sourceHandle: edge.sourceHandle,
            target: newId,
            targetHandle: 'in-prose',
            data: { portType: 'PROSE' },
          });
        }
      });

      get().showToast(
        `Saved & pinned "${currentTitle}", detached wire, and spawned "${nextTitle}" ready to continue.`
      );
      return newId;
    },

    disconnectNodeWires: (nodeId) =>
      set((s) => {
        s.edges = s.edges.filter((e) => e.source !== nodeId && e.target !== nodeId);
        s.toastMessage = 'Disconnected all wires from node.';
      }),

    removeNode: (nodeId) =>
      set((s) => {
        s.historyPast.push({
          nodes: JSON.parse(JSON.stringify(s.nodes)),
          edges: JSON.parse(JSON.stringify(s.edges)),
          projectTitle: s.projectTitle,
        });
        if (s.historyPast.length > 40) s.historyPast.shift();
        s.historyFuture = [];
        s.nodes = s.nodes.filter((n) => n.id !== nodeId);
        s.edges = s.edges.filter((e) => e.source !== nodeId && e.target !== nodeId);
      }),

    updateNodeField: (nodeId, key, value) =>
      set((s) => {
        const node = s.nodes.find((n) => n.id === nodeId);
        if (node) {
          node.data.fields[key] = value;
          node.data.cacheHash = undefined;
          if (node.data.status === 'cached') node.data.status = 'idle';
        }
      }),

    updateNodeData: (nodeId, patch) =>
      set((s) => {
        const node = s.nodes.find((n) => n.id === nodeId);
        if (node) {
          Object.assign(node.data, patch);
        }
      }),

    togglePinNode: (nodeId) =>
      set((s) => {
        const node = s.nodes.find((n) => n.id === nodeId);
        if (node) node.data.pinned = !node.data.pinned;
      }),

    toggleLayoutPin: (nodeId) =>
      set((s) => {
        const node = s.nodes.find((n) => n.id === nodeId);
        if (node) node.data.layoutPinned = !node.data.layoutPinned;
        // Reassign so the canvas re-renders: mutating data in place does not change the
        // nodes array identity, and the card's pin badge would otherwise not update.
        s.nodes = s.nodes.map((n) => ({ ...n }));
      }),

    setNodes: (nodes) => set((s) => { s.nodes = nodes; }),
    setEdges: (edges) => set((s) => { s.edges = edges; }),

    connectEdge: ({ source, sourceHandle, target, targetHandle, portType }) =>
      set((s) => {
        const dup = s.edges.some(
          (e) =>
            e.source === source &&
            e.sourceHandle === sourceHandle &&
            e.target === target &&
            e.targetHandle === targetHandle
        );
        if (dup) return;
        s.historyPast.push({
          nodes: JSON.parse(JSON.stringify(s.nodes)),
          edges: JSON.parse(JSON.stringify(s.edges)),
          projectTitle: s.projectTitle,
        });
        if (s.historyPast.length > 40) s.historyPast.shift();
        s.historyFuture = [];
        s.edges.push({
          id: `e_${source}_${sourceHandle}_${target}_${targetHandle}`,
          source,
          sourceHandle,
          target,
          targetHandle,
          data: { portType },
        });
      }),

    removeEdge: (edgeId) =>
      set((s) => {
        s.historyPast.push({
          nodes: JSON.parse(JSON.stringify(s.nodes)),
          edges: JSON.parse(JSON.stringify(s.edges)),
          projectTitle: s.projectTitle,
        });
        if (s.historyPast.length > 40) s.historyPast.shift();
        s.historyFuture = [];
        s.edges = s.edges.filter((e) => e.id !== edgeId);
      }),

    runPipeline: async (startFromNodeId, forceRerun = false) => {
      if (get().isRunning) return;
      set((s) => { s.isRunning = true; });

      try {
        const state = get();
        await runDagPipeline({
          nodes: state.nodes,
          edges: state.edges,
          mode: state.mode,
          engineConfig: state.engineConfig,
          adapter: getPlatformAdapter(),
          projectRoot: state.projectRoot,
          startFromNodeId,
          forceRerun,
          callbacks: {
            onNodeStart: (nodeId) => {
              get().updateNodeData(nodeId, { status: 'running', errorMessage: undefined });
            },
            onNodeStream: (nodeId, acc) => {
              get().updateNodeData(nodeId, { output: acc });
            },
            onNodeComplete: (nodeId, patch) => {
              get().updateNodeData(nodeId, patch);
            },
            onNodeError: (nodeId, err) => {
              get().updateNodeData(nodeId, { status: 'error', errorMessage: err });
            },
          },
        });
        await get().autoAbsorbMemoryBanks();
        const doneMsg =
          get().engineConfig.provider === 'offline'
            ? 'Pipeline finished in Zero-AI Offline Mode.'
            : 'Pipeline execution complete.';
        get().showToast(doneMsg);
        playStudioSound('complete');
        sendDesktopNotification('Graphite Studio', doneMsg);
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Pipeline error';
        get().showToast(errMsg);
        playStudioSound('alert');
        sendDesktopNotification('Graphite Studio Alert', errMsg);
      } finally {
        set((s) => { s.isRunning = false; });
      }
    },

    sendChatMessage: async (chatNodeId, userText) => {
      const trimmed = userText.trim();
      if (!trimmed) return;
      if (get().chatBusyNodeIds.includes(chatNodeId)) return;

      const userMsg: ChatTurnMessage = {
        id: `u_${Date.now().toString(36)}`,
        role: 'user',
        content: trimmed,
        timestamp: new Date().toISOString(),
      };
      const streamingMsgId = `a_${Date.now().toString(36)}_s`;

      set((s) => {
        s.chatBusyNodeIds.push(chatNodeId);
        const node = s.nodes.find((n) => n.id === chatNodeId);
        if (node) {
          node.data.chatMessages = [...(node.data.chatMessages ?? []), userMsg];
          node.data.status = 'running';
          node.data.errorMessage = undefined;
        }
      });

      try {
        const state = get();
        const chatNode = state.nodes.find((n) => n.id === chatNodeId);
        if (!chatNode) return;

        const modelCfg = resolveModelConfig(state.engineConfig, chatNode.data.modelOverride);
        const history = chatNode.data.chatMessages ?? [];

        const result = await runChatArchitectTurn({
          chatNode,
          allNodes: state.nodes,
          allEdges: state.edges,
          userMessage: trimmed,
          history: history.slice(0, -1),
          modelCfg,
          adapter: getPlatformAdapter(),
          memories: state.userMemories,
          hermesUserMd: state.hermesUserMd,
          autoSpawnNodes: Boolean(chatNode.data.fields.autoSpawnNodes ?? true),
          learnMemory: Boolean(chatNode.data.fields.learnMemory ?? true),
          selectedSkill: String(chatNode.data.fields.activeSkill || 'auto'),
          onStream: (partial) => {
            set((s) => {
              const node = s.nodes.find((n) => n.id === chatNodeId);
              if (!node) return;
              const msgs = node.data.chatMessages ?? [];
              const idx = msgs.findIndex((m) => m.id === streamingMsgId);
              const existingDraft = idx >= 0 ? msgs[idx] : undefined;
              const draftMsg: ChatTurnMessage = {
                id: streamingMsgId,
                role: 'assistant',
                content: partial,
                thinking: existingDraft?.thinking,
                activityTrace: existingDraft?.activityTrace,
                timestamp: new Date().toISOString(),
              };
              if (idx >= 0) msgs[idx] = draftMsg;
              else msgs.push(draftMsg);
              node.data.chatMessages = msgs;
              node.data.output = partial;
            });
          },
          onThinking: (partialThinking) => {
            set((s) => {
              const node = s.nodes.find((n) => n.id === chatNodeId);
              if (!node) return;
              const msgs = node.data.chatMessages ?? [];
              const idx = msgs.findIndex((m) => m.id === streamingMsgId);
              const existingDraft = idx >= 0 ? msgs[idx] : undefined;
              const draftMsg: ChatTurnMessage = {
                id: streamingMsgId,
                role: 'assistant',
                content: existingDraft?.content ?? '',
                thinking: partialThinking,
                activityTrace: existingDraft?.activityTrace,
                timestamp: new Date().toISOString(),
              };
              if (idx >= 0) msgs[idx] = draftMsg;
              else msgs.push(draftMsg);
              node.data.chatMessages = msgs;
            });
          },
          onActivity: (trace) => {
            set((s) => {
              const node = s.nodes.find((n) => n.id === chatNodeId);
              if (!node) return;
              const msgs = node.data.chatMessages ?? [];
              const idx = msgs.findIndex((m) => m.id === streamingMsgId);
              const existingDraft = idx >= 0 ? msgs[idx] : undefined;
              const draftMsg: ChatTurnMessage = {
                id: streamingMsgId,
                role: 'assistant',
                content: existingDraft?.content ?? '',
                thinking: existingDraft?.thinking,
                activityTrace: trace,
                timestamp: new Date().toISOString(),
              };
              if (idx >= 0) msgs[idx] = draftMsg;
              else msgs.push(draftMsg);
              node.data.chatMessages = msgs;
            });
          },
        });

        const finalAssistantMsg: ChatTurnMessage = {
          id: streamingMsgId,
          role: 'assistant',
          content: result.reply,
          timestamp: new Date().toISOString(),
          modelUsed: result.modelUsed,
          effortUsed: modelCfg?.effort ?? state.engineConfig.effort,
          thinking: result.thinking || undefined,
          activityTrace: result.activityTrace.length > 0 ? result.activityTrace : undefined,
          actionsTaken: result.actionsTaken,
          nextSteps: result.nextSteps,
          choiceGroups: result.choiceGroups,
        };

        set((s) => {
          // Append spawned nodes & wires
          for (const sn of result.spawnedNodes) {
            if (!s.nodes.some((n) => n.id === sn.id)) s.nodes.push(sn);
          }
          for (const se of result.spawnedEdges) {
            if (!s.edges.some((e) => e.id === se.id)) s.edges.push(se);
          }
          // Apply field updates on existing connected nodes with smart non-destructive append/prepend guard
          for (const upd of result.nodeFieldUpdates) {
            const target = s.nodes.find((n) => n.id === upd.nodeId);
            if (!target) continue;

            for (const [k, rawVal] of Object.entries(upd.fields)) {
              const isLongTextField =
                (target.data.nodeType === 'manuscriptStudio' && k === 'manualDraft') ||
                (target.data.nodeType === 'researchFileLock' && k === 'content') ||
                (target.data.nodeType === 'beatSheet' && k === 'beats');

              if (isLongTextField && typeof rawVal === 'string') {
                const existing = String(target.data.fields[k] ?? '').trim();
                const incoming = rawVal;
                const incomingTrim = incoming.trim();
                if (existing.length > 80 && incomingTrim.length > 0) {
                  const looksLikeAbstract = /^(?:#{1,3}\s*)?(?:\*\*)?(?:abstract|executive summary|summary|introduction)\b/i.test(incomingTrim);
                  const containsExistingOpening = incomingTrim.includes(existing.slice(0, 36));
                  const existingFirstLine = existing.split('\n')[0]?.trim().toLowerCase() || '';
                  const incomingFirstLine = incomingTrim.split('\n')[0]?.trim().toLowerCase() || '';
                  const sameHeader = existingFirstLine.length >= 6 && existingFirstLine === incomingFirstLine;
                  // Detect full-draft revision (same title/opening OR substantial overlapping length) so revisions replace instead of duplicating
                  const isFullReplacement =
                    upd.mode === 'replace' ||
                    (sameHeader && incomingTrim.length >= existing.length * 0.65) ||
                    (containsExistingOpening && incomingTrim.length >= existing.length * 0.75);

                  if (isFullReplacement) {
                    target.data.fields[k] = incomingTrim;
                  } else if (upd.mode === 'prepend' || (looksLikeAbstract && !existing.includes(incomingTrim.slice(0, 30)))) {
                    target.data.fields[k] = `${incomingTrim}\n\n${existing}`;
                  } else if (!existing.includes(incomingTrim.slice(0, 36))) {
                    // Default to non-destructive append so section-by-section chat writing never wipes earlier work
                    target.data.fields[k] = `${existing}\n\n${incomingTrim}`;
                  }
                } else {
                  target.data.fields[k] = incomingTrim;
                }
              } else {
                target.data.fields[k] = rawVal;
              }
            }

            target.data.cacheHash = undefined;
            if (target.data.nodeType === 'manuscriptStudio' && typeof target.data.fields.manualDraft === 'string') {
              const draft = String(target.data.fields.manualDraft);
              const w = countWords(draft);
              target.data.output = draft;
              target.data.status = 'done';
              target.data.metrics = { words: w, readMins: Math.max(1, Math.ceil(w / 230)) };
            }
          }
          // Finalise chat node message & output
          const node = s.nodes.find((n) => n.id === chatNodeId);
          if (node) {
            const msgs = node.data.chatMessages ?? [];
            const idx = msgs.findIndex((m) => m.id === streamingMsgId);
            if (idx >= 0) msgs[idx] = finalAssistantMsg;
            else msgs.push(finalAssistantMsg);
            node.data.chatMessages = msgs;
            node.data.output = result.reply;
            node.data.status = 'done';
            node.data.metrics = {
              turns: msgs.length,
              model: result.modelUsed,
            };
          }
        });

        for (const mem of result.learnedMemories) {
          get().addMemory(mem.category, mem.fact, 'auto-learned');
        }

        // Auto-absorb into any connected Memory Bank with autoAbsorb enabled (zero-AI, instant)
        const latestEdges = get().edges;
        const linkedMemIds = get()
          .nodes.filter(
            (n) =>
              n.data.nodeType === 'memoryBank' &&
              latestEdges.some(
                (e) =>
                  (e.source === n.id && e.target === chatNodeId) ||
                  (e.target === n.id && e.source === chatNodeId)
              )
          )
          .map((n) => n.id);
        if (linkedMemIds.length > 0) {
          await get().autoAbsorbMemoryBanks(linkedMemIds);
        }

        if (result.spawnedNodes.length > 0) {
          get().showToast(`Chat Architect populated ${result.spawnedNodes.length} node(s) onto your canvas.`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set((s) => {
          const node = s.nodes.find((n) => n.id === chatNodeId);
          if (node) {
            node.data.status = 'error';
            node.data.errorMessage = msg;
          }
        });
        get().showToast(`Chat error: ${msg}`);
      } finally {
        set((s) => {
          s.chatBusyNodeIds = s.chatBusyNodeIds.filter((id) => id !== chatNodeId);
        });
      }
    },

    relayChatToPeer: async (sourceChatId, targetChatId, rounds = 1) => {
      const clampedRounds = Math.max(1, Math.min(4, Math.floor(rounds)));
      let currentSourceId = sourceChatId;
      let currentTargetId = targetChatId;

      for (let step = 0; step < clampedRounds; step++) {
        const state = get();
        if (state.chatBusyNodeIds.includes(currentTargetId)) break;
        const src = state.nodes.find((n) => n.id === currentSourceId && n.data.nodeType === 'chatArchitect');
        const tgt = state.nodes.find((n) => n.id === currentTargetId && n.data.nodeType === 'chatArchitect');
        if (!src || !tgt) break;

        const lastAssistant = [...(src.data.chatMessages ?? [])]
          .reverse()
          .find((m) => m.role === 'assistant' && !m.id.startsWith('welcome_'));
        const payload = (lastAssistant?.content || src.data.output || '').trim();
        if (!payload) {
          if (step === 0) {
            get().showToast(`"${src.data.title}" needs at least one AI reply before relaying to "${tgt.data.title}".`);
          }
          break;
        }

        const relayPrompt =
          clampedRounds === 1
            ? `[Relayed from linked AI Chat "${src.data.title}"]\n\n${payload}\n\nRespond directly from your role, model perspective, and wired context.`
            : `[Live AI-to-AI Exchange - Turn ${step + 1} of ${clampedRounds} from "${src.data.title}"]\n\n${payload}\n\nRespond directly to "${src.data.title}" from your role. Challenge weak spots, add concrete specifics, and keep your reply crisp.`;

        await get().sendChatMessage(currentTargetId, relayPrompt);

        // Alternate speakers on multi-turn exchanges so both wired Chat windows actually converse
        const nextSource = currentTargetId;
        currentTargetId = currentSourceId;
        currentSourceId = nextSource;
      }
    },

    refreshLocalEnvironment: async () => {
      const adapter = getPlatformAdapter();
      const env = await adapter.detectLocalEnvironment();
      let hermesUserMd: string | null = null;
      if (env.hermesMemoryAvailable) {
        try {
          const mem = await adapter.readHermesMemory();
          if (mem?.userMd) hermesUserMd = mem.userMd;
        } catch {
          // Ignore optional Hermes read errors
        }
      }
      set((s) => {
        s.localEnv = env;
        if (hermesUserMd) s.hermesUserMd = hermesUserMd;
        // If user has Ollama models and default model is still generic, pick best local Qwen/Gemma/first model
        if (env.ollamaModels.length > 0 && s.engineConfig.provider === 'offline') {
          const preferred =
            env.ollamaModels.find((m) => /qwen4/i.test(m)) ??
            env.ollamaModels.find((m) => /qwen3\.5/i.test(m)) ??
            env.ollamaModels.find((m) => /qwen3|qwen2\.5:14b/i.test(m)) ??
            env.ollamaModels.find((m) => /gemma4/i.test(m)) ??
            env.ollamaModels[0];
          if (preferred) s.engineConfig.model = preferred;
        }
      });
      return env;
    },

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

    selectTheme: (themeId) =>
      set((s) => {
        s.themeState.activeThemeId = themeId;
        saveThemeState(s.themeState);
        applyThemeToDocument(resolveEffectiveTheme(s.themeState));
      }),

    tuneActiveTheme: (patch) =>
      set((s) => {
        const id = s.themeState.activeThemeId;
        const all = [...BUILT_IN_THEMES, ...s.themeState.customPresets];
        const base = all.find((t) => t.id === id) ?? BUILT_IN_THEMES[0];
        if (!base.builtIn) {
          const custom = s.themeState.customPresets.find((c) => c.id === id);
          if (custom) {
            custom.tokens = { ...custom.tokens, ...patch };
          }
        } else {
          const prev = s.themeState.overrides[id] ?? { ...base.tokens };
          s.themeState.overrides[id] = { ...prev, ...patch };
        }
        saveThemeState(s.themeState);
        applyThemeToDocument(resolveEffectiveTheme(s.themeState));
      }),

    resetThemePreset: (themeId) =>
      set((s) => {
        delete s.themeState.overrides[themeId];
        saveThemeState(s.themeState);
        applyThemeToDocument(resolveEffectiveTheme(s.themeState));
      }),

    createCustomTheme: (name, mode, tokens) => {
      const id = `custom_${Date.now().toString(36)}`;
      const preset: ThemePreset = {
        id,
        name: name.trim() || 'Custom Theme',
        mode,
        builtIn: false,
        description: `Custom ${mode} preset`,
        tokens: { ...tokens },
      };
      set((s) => {
        s.themeState.customPresets.push(preset);
        s.themeState.activeThemeId = id;
        saveThemeState(s.themeState);
        applyThemeToDocument(resolveEffectiveTheme(s.themeState));
      });
      return id;
    },

    deleteCustomTheme: (themeId) =>
      set((s) => {
        s.themeState.customPresets = s.themeState.customPresets.filter((c) => c.id !== themeId);
        delete s.themeState.overrides[themeId];
        if (s.themeState.activeThemeId === themeId) {
          s.themeState.activeThemeId = BUILT_IN_THEMES[0].id;
        }
        saveThemeState(s.themeState);
        applyThemeToDocument(resolveEffectiveTheme(s.themeState));
      }),

    importThemePreset: (preset) =>
      set((s) => {
        const clean: ThemePreset = { ...preset, builtIn: false };
        s.themeState.customPresets = [
          ...s.themeState.customPresets.filter((c) => c.id !== clean.id),
          clean,
        ];
        s.themeState.activeThemeId = clean.id;
        saveThemeState(s.themeState);
        applyThemeToDocument(resolveEffectiveTheme(s.themeState));
      }),

    selectStyle: (styleId) =>
      set((s) => {
        s.styleState.activeStyleId = styleId;
        saveStyleState(s.styleState);
        applyStyleToDocument(resolveEffectiveStyle(s.styleState));
      }),

    tuneActiveStyle: (patch) =>
      set((s) => {
        const id = s.styleState.activeStyleId;
        const all = [...BUILT_IN_STYLES, ...s.styleState.customStyles];
        const base = all.find((st) => st.id === id) ?? BUILT_IN_STYLES[0];
        if (!base.builtIn) {
          const custom = s.styleState.customStyles.find((c) => c.id === id);
          if (custom) custom.tokens = { ...custom.tokens, ...patch };
        } else {
          const prev = s.styleState.overrides[id] ?? { ...base.tokens };
          s.styleState.overrides[id] = { ...prev, ...patch };
        }
        saveStyleState(s.styleState);
        applyStyleToDocument(resolveEffectiveStyle(s.styleState));
      }),

    resetStylePreset: (styleId) =>
      set((s) => {
        delete s.styleState.overrides[styleId];
        saveStyleState(s.styleState);
        applyStyleToDocument(resolveEffectiveStyle(s.styleState));
      }),

    createCustomStyle: (name, recommendedMode, tokens) => {
      const id = `custom_style_${Date.now().toString(36)}`;
      const preset: StudioStylePreset = {
        id,
        name: name.trim() || 'Custom Style',
        recommendedMode,
        builtIn: false,
        description: `Custom ${recommendedMode} studio style`,
        tokens: { ...tokens },
      };
      set((s) => {
        s.styleState.customStyles.push(preset);
        s.styleState.activeStyleId = id;
        saveStyleState(s.styleState);
        applyStyleToDocument(resolveEffectiveStyle(s.styleState));
      });
      return id;
    },

    deleteCustomStyle: (styleId) =>
      set((s) => {
        s.styleState.customStyles = s.styleState.customStyles.filter((c) => c.id !== styleId);
        delete s.styleState.overrides[styleId];
        if (s.styleState.activeStyleId === styleId) {
          s.styleState.activeStyleId = BUILT_IN_STYLES[0].id;
        }
        saveStyleState(s.styleState);
        applyStyleToDocument(resolveEffectiveStyle(s.styleState));
      }),

    importStylePreset: (preset) =>
      set((s) => {
        const clean: StudioStylePreset = { ...preset, builtIn: false };
        s.styleState.customStyles = [
          ...s.styleState.customStyles.filter((c) => c.id !== clean.id),
          clean,
        ];
        s.styleState.activeStyleId = clean.id;
        saveStyleState(s.styleState);
        applyStyleToDocument(resolveEffectiveStyle(s.styleState));
      }),

    installMarketplacePackage: (pkgId) => {
      const pkg = MARKETPLACE_CATALOG.find((p) => p.id === pkgId);
      if (!pkg) return;
      set((s) => {
        if (!s.installedPackages.includes(pkgId)) {
          s.installedPackages.push(pkgId);
          saveInstalledPackageIds(s.installedPackages);
        }
      });
      if (pkg.themePayload) get().importThemePreset(pkg.themePayload);
      if (pkg.stylePayload) get().importStylePreset(pkg.stylePayload);
      get().showToast(`Installed "${pkg.name}".`);
    },

    uninstallMarketplacePackage: (pkgId) =>
      set((s) => {
        s.installedPackages = s.installedPackages.filter((id) => id !== pkgId);
        saveInstalledPackageIds(s.installedPackages);
        s.toastMessage = 'Removed marketplace package.';
      }),

    setAccountSession: (session) =>
      set((s) => {
        s.accountSession = session;
        persistAccountSession(session);
      }),

    signOutAccount: () =>
      set((s) => {
        s.accountSession = null;
        persistAccountSession(null);
      }),

    addCalendarEvent: (ev) => {
      const id = `cal_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      set((s) => {
        s.calendarEvents.push({ ...ev, id });
        persistCalendarEvents(s.calendarEvents);
      });
      get().showToast(`Scheduled "${ev.title}" on ${ev.date}.`);
      return id;
    },

    updateCalendarEvent: (eventId, patch) =>
      set((s) => {
        const found = s.calendarEvents.find((e) => e.id === eventId);
        if (found) {
          Object.assign(found, patch);
          persistCalendarEvents(s.calendarEvents);
        }
      }),

    deleteCalendarEvent: (eventId) =>
      set((s) => {
        s.calendarEvents = s.calendarEvents.filter((e) => e.id !== eventId);
        persistCalendarEvents(s.calendarEvents);
      }),

    importCalendarEvents: (incoming) => {
      let added = 0;
      set((s) => {
        const existingIds = new Set(s.calendarEvents.map((e) => e.id));
        for (const ev of incoming) {
          if (!existingIds.has(ev.id)) {
            s.calendarEvents.push(ev);
            existingIds.add(ev.id);
            added += 1;
          }
        }
        persistCalendarEvents(s.calendarEvents);
      });
      get().showToast(`Imported ${added} calendar event(s).`);
    },

    syncCalendarFromIcsUrl: async (icsUrl) => {
      const cleanUrl = icsUrl.trim();
      if (!cleanUrl) return 0;
      try {
        const raw = await getPlatformAdapter().fetchWebPage(cleanUrl);
        const parsed = parseIcsCalendar(raw, cleanUrl.includes('google.com') ? 'google' : 'ics');
        if (parsed.length === 0) {
          get().showToast('Fetched URL, but no VEVENT entries were found in the .ics feed.');
          return 0;
        }
        let added = 0;
        set((s) => {
          const existingIds = new Set(s.calendarEvents.map((e) => e.id));
          for (const ev of parsed) {
            if (!existingIds.has(ev.id)) {
              s.calendarEvents.push(ev);
              existingIds.add(ev.id);
              added += 1;
            }
          }
          persistCalendarEvents(s.calendarEvents);
          s.calendarSyncMeta = {
            icsUrl: cleanUrl,
            lastSyncedAt: new Date().toISOString(),
            googleConnected: cleanUrl.includes('google.com') || s.calendarSyncMeta.googleConnected,
          };
          persistCalendarSyncMeta(s.calendarSyncMeta);
        });
        get().showToast(`Synced calendar feed (${parsed.length} total, ${added} new events).`);
        return parsed.length;
      } catch (err) {
        get().showToast(err instanceof Error ? `Calendar sync failed: ${err.message}` : 'Calendar sync failed.');
        return 0;
      }
    },

    saveSnapshot: (name) =>
      set((s) => {
        const snap: GraphSnapshot = {
          id: `snap_${Date.now().toString(36)}`,
          name: name.trim() || `Snapshot ${new Date().toLocaleTimeString()}`,
          createdAt: new Date().toISOString(),
          nodes: JSON.parse(JSON.stringify(s.nodes)),
          edges: JSON.parse(JSON.stringify(s.edges)),
        };
        s.snapshots.unshift(snap);
        persistSnapshots(s.snapshots);
      }),

    restoreSnapshot: (snapshotId) =>
      set((s) => {
        const found = s.snapshots.find((sn) => sn.id === snapshotId);
        if (!found) return;
        s.nodes = JSON.parse(JSON.stringify(found.nodes));
        s.edges = JSON.parse(JSON.stringify(found.edges));
        s.activeModal = null;
      }),

    deleteSnapshot: (snapshotId) =>
      set((s) => {
        s.snapshots = s.snapshots.filter((sn) => sn.id !== snapshotId);
        persistSnapshots(s.snapshots);
      }),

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
  }))
);
