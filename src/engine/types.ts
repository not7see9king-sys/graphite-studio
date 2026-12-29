import type { AIProviderId, ReasoningEffort } from '@/adapters/types';

export type PortType = 'CANON' | 'VOICE' | 'NEGATIVE' | 'BEAT' | 'PROSE' | 'CODE' | 'AUDIT' | 'PAYLOAD' | 'NOTE';

export type NodeCategory = 'context' | 'craft' | 'execution' | 'office' | 'output';

export type WorkspacePackId = 'core' | 'pro' | 'legal' | 'pm';

export type StudioMode = 'apprentice' | 'architect';

export type NodeTypeId =
  | 'codeForge'
  | 'codeRun'
  | 'pageRender'
  | 'sculptOp'
  | 'assetVault'
  | 'codeAudit'
  | 'worldSetting'
  | 'deepCharacter'
  | 'loreHistory'
  | 'itemArtifact'
  | 'faction'
  | 'timelineState'
  | 'researchFileLock'
  | 'voiceDna'
  | 'voiceRules'
  | 'authorStyleProfile'
  | 'antiSlopBlacklist'
  | 'beatSheet'
  | 'dndEncounter'
  | 'comicPageGuide'
  | 'aiSynthesizer'
  | 'bookStyleTransposer'
  | 'slopGate'
  | 'hostileAuditor'
  | 'surgicalRewriter'
  | 'whatIfSplitter'
  | 'manuscriptStudio'
  | 'universalWebhook'
  | 'chatArchitect'
  | 'memoryBank'
  | 'importedDraft'
  | 'googleWorkspace'
  | 'emailClient'
  | 'webBrowser'
  | 'officeDoc'
  | 'spreadsheetGrid'
  | 'databaseQuery'
  | 'legalCrossRef'
  | 'stickyNote'
  | 'calendarNode'
  | 'workTracker'
  | 'invoiceNode'
  | 'messagingHub'
  // Pro Creator Pack (4)
  | 'batchChapterRunner'
  | 'vectorVaultSearch'
  | 'modelArenaComparator'
  | 'epubTypesetter'
  // Legal Practice Pack (5)
  | 'piiRedactionVault'
  | 'contractPlaybookRedliner'
  | 'factChronologyBuilder'
  | 'citationStatuteVerifier'
  | 'intakeDocumentAssembler'
  // Project Management & Operations Pack (4)
  | 'kanbanTaskBoard'
  | 'raidRiskMatrix'
  | 'meetingMinutesExtractor'
  | 'sopApprovalGate';

export interface PortDef {
  id: string;
  label: string;
  type: PortType;
  multiple?: boolean;
}

export interface NodeModelOverride {
  enabled: boolean;
  provider: Exclude<AIProviderId, 'offline'>;
  baseUrl: string;
  model: string;
  temperature: number;
  effort?: ReasoningEffort;
  apiKeyRef?: string;
}

export interface ChoiceGroup {
  question?: string;
  options: string[];
}

export interface ChatTurnMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  modelUsed?: string;
  effortUsed?: ReasoningEffort;
  thinking?: string;
  activityTrace?: string[];
  actionsTaken?: string[];
  nextSteps?: string[];
  choiceGroups?: ChoiceGroup[];
}

export interface GraphNodeData {
  nodeType: NodeTypeId;
  title: string;
  fields: Record<string, string | number | boolean>;
  output?: string;
  secondaryOutput?: string;
  pinned?: boolean;
  /** Position lock: Tidy skips this node, so a hand-placed node stays where it was put. */
  layoutPinned?: boolean;
  cacheHash?: string;
  status?: 'idle' | 'running' | 'cached' | 'done' | 'error' | 'blocked';
  errorMessage?: string;
  metrics?: Record<string, string | number | boolean>;
  modelOverride?: NodeModelOverride;
  chatMessages?: ChatTurnMessage[];
}

export interface StudioNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: GraphNodeData;
}

export interface StudioEdge {
  id: string;
  source: string;
  sourceHandle: string;
  target: string;
  targetHandle: string;
  data?: {
    portType: PortType;
  };
}

export interface GlobalEngineConfig {
  provider: AIProviderId;
  baseUrl: string;
  model: string;
  temperature: number;
  effort?: ReasoningEffort;
  requestTimeoutSec?: number;
  apiKeyRef: string;
}

export interface VoiceDnaMetrics {
  wordCount: number;
  sentenceCount: number;
  avgSentenceLength: number;
  sentenceStdDev: number;
  shortSentencePunchPct: number;
  dialoguePct: number;
  declarativeRatio: number;
  rhythmProfile: 'staccato' | 'punchy-declarative' | 'balanced' | 'flowing-literary';
  promptDirective: string;
}

export interface SlopViolation {
  tier: 'cliche' | 'structural-crutch' | 'filter-hedge' | 'cadence' | 'punctuation';
  rule: string;
  excerpt: string;
  weight: number;
  suggestion: string;
}

export interface SlopGateReport {
  score: number; // 0 (clean) to 100 (heavy slop)
  threshold: number;
  passed: boolean;
  /** Rules that block outright regardless of score (weight >= 12 structural crutches). */
  blockedBy: string[];
  wordCount: number;
  breakdown: {
    cliche: number;
    structuralCrutch: number;
    filterHedge: number;
    cadence: number;
    punctuation: number;
  };
  violations: SlopViolation[];
  redlineInstructions: string;
}

export interface CodexEntry {
  id: string;
  sourceNodeId: string;
  kind: 'World' | 'Character' | 'Lore' | 'Item' | 'Faction' | 'Timeline';
  name: string;
  summary: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime?: string; // HH:MM
  endTime?: string; // HH:MM
  category: 'writing' | 'deadline' | 'meeting' | 'personal' | 'synced';
  notes?: string;
  completed?: boolean;
  source: 'local' | 'ics' | 'google';
}
