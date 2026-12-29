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

export interface StudioState {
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








import { createGraphSlice } from './slices/graphSlice';
import { createChatSlice } from './slices/chatSlice';
import { createEngineSlice } from './slices/engineSlice';
import { createUiSlice } from './slices/uiSlice';
import { createBillingSlice } from './slices/billingSlice';
import { createPacksSlice } from './slices/packsSlice';
import { createSnapshotsSlice } from './slices/snapshotsSlice';
import { createMemorySlice } from './slices/memorySlice';
import { createThemeSlice } from './slices/themeSlice';
import { createCalendarSlice } from './slices/calendarSlice';
export const useStudioStore = create<StudioState>()(
  immer((set, get) => ({
      ...createGraphSlice(set, get),
      ...createChatSlice(set, get),
      ...createEngineSlice(set, get),
      ...createUiSlice(set, get),
      ...createBillingSlice(set, get),
      ...createPacksSlice(set, get),
      ...createSnapshotsSlice(set, get),
      ...createMemorySlice(set, get),
      ...createThemeSlice(set, get),
      ...createCalendarSlice(set, get),
    } as unknown as StudioState))
);
