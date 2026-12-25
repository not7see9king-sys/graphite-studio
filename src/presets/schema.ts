import { z } from 'zod';

export const PortTypeSchema = z.enum(['CANON', 'VOICE', 'NEGATIVE', 'BEAT', 'PROSE', 'AUDIT', 'PAYLOAD', 'NOTE']);

export const NodeTypeIdSchema = z.enum([
  'worldSetting',
  'deepCharacter',
  'loreHistory',
  'itemArtifact',
  'faction',
  'timelineState',
  'researchFileLock',
  'voiceDna',
  'voiceRules',
  'antiSlopBlacklist',
  'beatSheet',
  'dndEncounter',
  'comicPageGuide',
  'aiSynthesizer',
  'slopGate',
  'hostileAuditor',
  'surgicalRewriter',
  'whatIfSplitter',
  'manuscriptStudio',
  'universalWebhook',
  'chatArchitect',
  'memoryBank',
  'importedDraft',
  'googleWorkspace',
  'emailClient',
  'webBrowser',
  'officeDoc',
  'spreadsheetGrid',
  'databaseQuery',
  'legalCrossRef',
  'stickyNote',
  'calendarNode',
  'workTracker',
  'invoiceNode',
  'messagingHub',
  'batchChapterRunner',
  'vectorVaultSearch',
  'modelArenaComparator',
  'epubTypesetter',
  'piiRedactionVault',
  'contractPlaybookRedliner',
  'factChronologyBuilder',
  'citationStatuteVerifier',
  'intakeDocumentAssembler',
  'kanbanTaskBoard',
  'raidRiskMatrix',
  'meetingMinutesExtractor',
  'sopApprovalGate',
]);

export const PresetNodeSchema = z.object({
  id: z.string().min(1),
  nodeType: NodeTypeIdSchema,
  title: z.string().min(1),
  position: z.object({ x: z.number(), y: z.number() }),
  fields: z.record(z.union([z.string(), z.number(), z.boolean()])),
});

export const PresetEdgeSchema = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  sourceHandle: z.string().min(1),
  target: z.string().min(1),
  targetHandle: z.string().min(1),
  portType: PortTypeSchema,
});

export const PresetDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: z.enum([
    'Core & Anti-Slop',
    'World & Entity Building',
    'Fiction & Creative',
    'Scripts, Comics & TTRPG',
    'Non-Fiction, Biz & Academic',
    'Draft Audit & Editorial Review',
    'Pro Creator & Publishing',
    'Legal, Finance & Operations',
    'Project Management & Ops',
  ]),
  difficulty: z.enum(['Beginner', 'Intermediate', 'Pro']),
  tagline: z.string().min(1),
  recommendedMode: z.enum(['apprentice', 'architect']),
  nodes: z.array(PresetNodeSchema).min(2),
  edges: z.array(PresetEdgeSchema).min(1),
});

export type PresetDefinition = z.infer<typeof PresetDefinitionSchema>;
