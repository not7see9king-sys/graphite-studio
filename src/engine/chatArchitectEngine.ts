import type { AIRequestPayload, PlatformAdapter } from '@/adapters/types';
import { BEAT_TEMPLATES } from '@/nodes/beatTemplates';
import { NODE_REGISTRY } from '@/nodes/registry';
import { detectSkillForMessage } from './builtInSkills';
import { findNonOverlappingPosition } from './layoutGraph';
import { isPortCompatible } from './portRules';
import { normalizeStudioProseOutput, retrieveRelevantContext } from './studioHarness';
import type { ChatTurnMessage, ChoiceGroup, NodeTypeId, PortType, StudioEdge, StudioNode } from './types';
import { extractLearnedPreferences, formatMemoriesForPrompt, type MemoryCategory, type UserMemoryEntry } from './userMemory';

export interface ChatActionPlan {
  spawn?: Array<{
    nodeType: NodeTypeId;
    title?: string;
    fields?: Record<string, string | number | boolean>;
  }>;
  update?: Array<{
    nodeId: string;
    mode?: 'replace' | 'append' | 'prepend';
    fields: Record<string, string | number | boolean>;
  }>;
  remember?: Array<{
    category: MemoryCategory;
    fact: string;
  }>;
  nextSteps?: string[];
}

export interface ChatExecutionContext {
  chatNode: StudioNode;
  allNodes: StudioNode[];
  allEdges: StudioEdge[];
  userMessage: string;
  history: ChatTurnMessage[];
  modelCfg: Omit<AIRequestPayload, 'systemPrompt' | 'userPrompt'> | null;
  adapter: PlatformAdapter;
  memories: UserMemoryEntry[];
  hermesUserMd?: string | null;
  autoSpawnNodes: boolean;
  learnMemory: boolean;
  selectedSkill: string;
  onStream?: (partialReply: string) => void;
  onThinking?: (partialThinking: string) => void;
  onActivity?: (trace: string[]) => void;
}

export interface ChatExecutionResult {
  reply: string;
  thinking: string;
  activityTrace: string[];
  actionsTaken: string[];
  nextSteps: string[];
  choiceGroups: ChoiceGroup[];
  spawnedNodes: StudioNode[];
  spawnedEdges: StudioEdge[];
  nodeFieldUpdates: Array<{
    nodeId: string;
    mode?: 'replace' | 'append' | 'prepend';
    fields: Record<string, string | number | boolean>;
  }>;
  learnedMemories: Array<{ category: MemoryCategory; fact: string }>;
  modelUsed: string;
}

function sanitizeRepetitionGarbage(text: string): string {
  return text
    .replace(/([\p{Emoji_Presentation}\p{Extended_Pictographic}]{1,4})\1{4,}/gu, '')
    .replace(/(\b[a-zA-Z]{1,12}\b)(?:\s+\1){5,}/gi, '$1')
    .replace(/(.)\1{14,}/g, '$1$1$1')
    .trim();
}

export function formatConnectedNodesForPrompt(
  connected: StudioNode[],
  userMessage: string,
  ragTracesOut?: string[]
): string {
  if (connected.length === 0) return '(No nodes connected to this chat window yet.)';
  const parts: string[] = [];
  let budgetRemaining = 9500;

  for (const n of connected) {
    const compactFields: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(n.data.fields ?? {})) {
      if (typeof v === 'string' && v.length > 2200) {
        const retrieved = retrieveRelevantContext(v, userMessage, {
          maxChars: Math.min(4400, Math.max(1600, budgetRemaining - 1200)),
          maxChunks: 3,
        });
        compactFields[k] = retrieved.summaryText;
        ragTracesOut?.push(`${n.data.title}: ${retrieved.traceLine}`);
      } else if (typeof v === 'string' && v.length > 0) {
        compactFields[k] = sanitizeRepetitionGarbage(v);
      } else if (v !== '' && v !== undefined) {
        compactFields[k] = v;
      }
    }
    const line = `- id="${n.id}" (${n.data.nodeType}) "${n.data.title}": ${JSON.stringify(compactFields)}`;
    if (line.length > budgetRemaining && parts.length > 0) {
      parts.push(`- id="${n.id}" (${n.data.nodeType}) "${n.data.title}": [omitted due to context budget]`);
    } else {
      parts.push(line.slice(0, Math.max(900, budgetRemaining)));
      budgetRemaining = Math.max(0, budgetRemaining - line.length);
    }
  }
  return parts.join('\n');
}

function getConnectedNodes(chatNodeId: string, nodes: StudioNode[], edges: StudioEdge[]): StudioNode[] {
  const connectedIds = new Set<string>();
  for (const e of edges) {
    if (e.source === chatNodeId) connectedIds.add(e.target);
    if (e.target === chatNodeId) connectedIds.add(e.source);
  }
  return nodes.filter((n) => connectedIds.has(n.id));
}

function determineWireBetweenChatAndNode(
  chatNodeId: string,
  otherNode: StudioNode
): {
  source: string;
  sourceHandle: string;
  target: string;
  targetHandle: string;
  portType: PortType;
  side: 'left' | 'right';
} | null {
  const chatDef = NODE_REGISTRY.chatArchitect;
  const otherDef = NODE_REGISTRY[otherNode.data.nodeType];

  // Context & Craft nodes feed INTO the Chat Architect node (placed on the left)
  if (otherDef.category === 'context' || otherDef.category === 'craft') {
    for (const outPort of otherDef.outputs) {
      const matchingIn = chatDef.inputs.find((inp) => isPortCompatible(outPort.type, inp.type));
      if (matchingIn) {
        return {
          source: otherNode.id,
          sourceHandle: outPort.id,
          target: chatNodeId,
          targetHandle: matchingIn.id,
          portType: outPort.type,
          side: 'left',
        };
      }
    }
  }

  // Execution & Output nodes receive FROM the Chat Architect node (placed on the right)
  for (const outPort of chatDef.outputs) {
    const matchingIn = otherDef.inputs.find((inp) => isPortCompatible(outPort.type, inp.type));
    if (matchingIn) {
      return {
        source: chatNodeId,
        sourceHandle: outPort.id,
        target: otherNode.id,
        targetHandle: matchingIn.id,
        portType: outPort.type,
        side: 'right',
      };
    }
  }

  // Fallback: check reverse direction if needed
  for (const outPort of otherDef.outputs) {
    const matchingIn = chatDef.inputs.find((inp) => isPortCompatible(outPort.type, inp.type));
    if (matchingIn) {
      return {
        source: otherNode.id,
        sourceHandle: outPort.id,
        target: chatNodeId,
        targetHandle: matchingIn.id,
        portType: outPort.type,
        side: 'left',
      };
    }
  }

  return null;
}

function cleanMarkdownLabel(raw: string): string {
  return raw
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.;:]+$/, '');
}

function isQuestionText(text: string): boolean {
  const t = text.trim();
  return t.endsWith('?') || /^(what(?:'s)?|which|who(?:'s)?|where|when|how|should|would|do you|pick|choose)\b/i.test(t);
}

/**
 * Extracts structured question -> options groups from an AI reply.
 * Handles:
 *  - Multi-question prompts where numbered/bold questions have bulleted/lettered/sub-options underneath
 *    (e.g. "1. **What scope?**\n   - Macro\n   - Micro\n2. **What lens?**\n   - Economic...\n   - Social...")
 *  - Single-question flat numbered or bulleted option lists
 * Never returns bare questions ("What scope?", "What lens?") as selectable options.
 */
export function extractChoiceGroupsFromReply(reply: string): ChoiceGroup[] {
  const rawLines = reply.split('\n');

  // Pass 1: Detect grouped questions (numbered/headed questions with bulleted or lettered child options)
  const groups: ChoiceGroup[] = [];
  let currentGroup: ChoiceGroup | null = null;
  let lastQuestionHeader: string | undefined;

  for (const rawLine of rawLines) {
    const indent = rawLine.length - rawLine.trimStart().length;
    const line = rawLine.trim();
    if (!line) continue;

    // Detect bullet or lettered sub-option: "- ...", "* ...", "• ...", "a) ...", "A. ..."
    const bulletMatch = line.match(/^(?:[-*•]|(?:\*{0,2}[a-d]\*{0,2})[.)])\s+(.+)$/i);
    if (bulletMatch) {
      const cleaned = cleanMarkdownLabel(bulletMatch[1]);
      if (cleaned.length >= 2 && cleaned.length <= 150 && !cleaned.endsWith('?')) {
        if (!currentGroup) {
          currentGroup = { question: lastQuestionHeader, options: [] };
          groups.push(currentGroup);
        }
        currentGroup.options.push(cleaned);
      }
      continue;
    }

    // Detect numbered line: "1. ...", "2) ..."
    const numMatch = line.match(/^(?:(?:option\s+)?\d+[.)])\s+(.+)$/i);
    if (numMatch) {
      const text = cleanMarkdownLabel(numMatch[1]);
      // If indented under a parent question, treat as sub-option
      if (indent >= 2 && currentGroup && !text.endsWith('?')) {
        if (text.length >= 2 && text.length <= 150) currentGroup.options.push(text);
        continue;
      }
      // If this numbered line IS a question (ends with '?' or starts with "What/Which/Should...")
      // or has inline parenthetical/slash choices like "What scope? (Macro / Micro)"
      if (isQuestionText(text)) {
        const qSplit = text.match(/^([^?]+\?)\s*(?:\(([^)]+)\)|(.+))?$/);
        const qLabel = qSplit ? qSplit[1].trim() : text;
        const inlineRest = qSplit ? (qSplit[2] || qSplit[3] || '').trim() : '';
        const grp: ChoiceGroup = { question: qLabel, options: [] };

        // Check for inline comma / slash / "or" separated options right after the question
        if (inlineRest && inlineRest.length <= 160) {
          const parts = inlineRest
            .split(/\s*(?:,|\/|\bor\b|\||vs\.?)\s*/i)
            .map((p) => cleanMarkdownLabel(p.replace(/^(?:e\.g\.|like|such as)\s+/i, '')))
            .filter((p) => p.length >= 2 && p.length <= 80 && !p.endsWith('?'));
          if (parts.length >= 2) {
            grp.options.push(...parts);
          }
        }
        groups.push(grp);
        currentGroup = grp;
        lastQuestionHeader = qLabel;
        continue;
      }

      // Otherwise it's a flat numbered option belonging to the latest question header
      if (text.length >= 2 && text.length <= 150) {
        if (!currentGroup || (currentGroup.question && currentGroup.options.length > 0 && currentGroup.question !== lastQuestionHeader)) {
          currentGroup = { question: lastQuestionHeader, options: [] };
          groups.push(currentGroup);
        }
        currentGroup.options.push(text);
      }
      continue;
    }

    // Detect standalone bold / heading / plain question line (e.g. "**What scope?**" or "### What lens?")
    const cleanLine = cleanMarkdownLabel(line.replace(/^#{1,4}\s+/, ''));
    if (cleanLine.endsWith('?') || /^what\b|^which\b|^choose\b/i.test(cleanLine)) {
      lastQuestionHeader = cleanLine;
      currentGroup = { question: cleanLine, options: [] };
      groups.push(currentGroup);
    }
  }

  // Keep only groups that actually have >= 2 real options (never expose empty question-only boxes)
  const validGroups = groups
    .map((g) => ({
      question: g.question,
      options: Array.from(new Set(g.options)).slice(0, 6),
    }))
    .filter((g) => g.options.length >= 2);

  return validGroups.slice(0, 4);
}

export function extractOptionsFromReply(reply: string): string[] {
  return extractChoiceGroupsFromReply(reply).flatMap((g) => g.options);
}

function repairJsonControlChars(raw: string): string {
  // Escape literal newlines/tabs inside quoted JSON strings and strip trailing commas before } or ]
  let inString = false;
  let escaped = false;
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (escaped) {
      out += ch;
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      out += ch;
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      out += ch;
      continue;
    }
    if (inString) {
      if (ch === '\n') {
        out += '\\n';
        continue;
      }
      if (ch === '\r') continue;
      if (ch === '\t') {
        out += '\\t';
        continue;
      }
    }
    out += ch;
  }
  return out.replace(/,\s*([}\]])/g, '$1');
}

function coerceFieldValue(val: unknown): string | number | boolean {
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return val;
  }
  if (Array.isArray(val)) {
    return val
      .map((item, idx) => {
        if (typeof item === 'string' || typeof item === 'number') return String(item);
        if (item && typeof item === 'object') {
          const obj = item as Record<string, unknown>;
          const parts = Object.entries(obj)
            .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== '')
            .map(([k, v]) => (['title', 'name', 'beat', 'step', 'label'].includes(k.toLowerCase()) ? String(v) : `${k}: ${String(v)}`));
          return `${idx + 1}. ${parts.join(' - ')}`;
        }
        return '';
      })
      .filter(Boolean)
      .join('\n');
  }
  if (val && typeof val === 'object') {
    return Object.entries(val as Record<string, unknown>)
      .map(([k, v]) => `${k}: ${coerceFieldValue(v)}`)
      .join('\n');
  }
  return '';
}

const NODE_TYPE_ALIASES: Record<string, NodeTypeId> = {
  // Writing & Craft
  manuscript: 'manuscriptStudio',
  manuscript_studio: 'manuscriptStudio',
  final_desk: 'manuscriptStudio',
  research: 'researchFileLock',
  research_lock: 'researchFileLock',
  source_lock: 'researchFileLock',
  voice_dna: 'voiceDna',
  voice_rules: 'voiceRules',
  beat_sheet: 'beatSheet',
  outline: 'beatSheet',
  blacklist: 'antiSlopBlacklist',
  anti_slop: 'antiSlopBlacklist',
  slop_gate: 'slopGate',
  synthesizer: 'aiSynthesizer',
  drafter: 'aiSynthesizer',
  auditor: 'hostileAuditor',
  rewriter: 'surgicalRewriter',
  memory: 'memoryBank',
  memory_bank: 'memoryBank',
  // Legal Specialist aliases
  intakeassembler: 'intakeDocumentAssembler',
  intake_assembler: 'intakeDocumentAssembler',
  document_assembler: 'intakeDocumentAssembler',
  litigation_chronology: 'factChronologyBuilder',
  fact_chronology: 'factChronologyBuilder',
  chronology: 'factChronologyBuilder',
  chronology_builder: 'factChronologyBuilder',
  contract_redliner: 'contractPlaybookRedliner',
  contract_redline: 'contractPlaybookRedliner',
  redliner: 'contractPlaybookRedliner',
  playbook_redliner: 'contractPlaybookRedliner',
  citation_verifier: 'citationStatuteVerifier',
  statute_verifier: 'citationStatuteVerifier',
  pinpoint_gate: 'citationStatuteVerifier',
  pii_redactor: 'piiRedactionVault',
  pii_vault: 'piiRedactionVault',
  redaction_vault: 'piiRedactionVault',
  legal_cross_ref: 'legalCrossRef',
  cross_ref: 'legalCrossRef',
  contradiction_audit: 'legalCrossRef',
  policycontradiction: 'legalCrossRef',
  policy_contradiction: 'legalCrossRef',
  // CFO & Data Specialist aliases
  spreadsheet: 'spreadsheetGrid',
  spreadsheet_grid: 'spreadsheetGrid',
  ledger: 'spreadsheetGrid',
  csv_grid: 'spreadsheetGrid',
  dbsqlite: 'databaseQuery',
  db_sqlite: 'databaseQuery',
  sqlitelocal: 'databaseQuery',
  sqlite_local: 'databaseQuery',
  sqlite: 'databaseQuery',
  sql_query: 'databaseQuery',
  database: 'databaseQuery',
  db_query: 'databaseQuery',
  invoice: 'invoiceNode',
  billing_invoice: 'invoiceNode',
  work_tracker: 'workTracker',
  billable_timer: 'workTracker',
  time_tracker: 'workTracker',
  // PM & Ops Specialist aliases
  kanban: 'kanbanTaskBoard',
  kanbanboard: 'kanbanTaskBoard',
  kanban_board: 'kanbanTaskBoard',
  sprintkanban: 'kanbanTaskBoard',
  sprint_kanban: 'kanbanTaskBoard',
  task_board: 'kanbanTaskBoard',
  raid: 'raidRiskMatrix',
  raidlog: 'raidRiskMatrix',
  raid_log: 'raidRiskMatrix',
  raid_matrix: 'raidRiskMatrix',
  risk_matrix: 'raidRiskMatrix',
  meeting_minutes: 'meetingMinutesExtractor',
  minutes_extractor: 'meetingMinutesExtractor',
  sop_gate: 'sopApprovalGate',
  sopgate: 'sopApprovalGate',
  approval_gate: 'sopApprovalGate',
  signoff_gate: 'sopApprovalGate',
};

export function resolveNodeTypeAlias(raw: string): NodeTypeId | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed in NODE_REGISTRY && trimmed !== 'chatArchitect') {
    return trimmed as NodeTypeId;
  }
  const compact = trimmed.toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const key of Object.keys(NODE_REGISTRY)) {
    if (key !== 'chatArchitect' && key.toLowerCase() === compact) {
      return key as NodeTypeId;
    }
  }
  const snake = trimmed
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '');
  if (snake in NODE_TYPE_ALIASES) {
    return NODE_TYPE_ALIASES[snake];
  }
  if (compact in NODE_TYPE_ALIASES) {
    return NODE_TYPE_ALIASES[compact];
  }
  return null;
}

export function normalizeNodeFieldsForType(
  nodeType: NodeTypeId,
  rawFields: Record<string, unknown>
): Record<string, string | number | boolean> {
  const def = NODE_REGISTRY[nodeType];
  const validKeys = new Set(def.fields.map((f) => f.key));
  const out: Record<string, string | number | boolean> = {};

  for (const [k, rawV] of Object.entries(rawFields)) {
    const v = coerceFieldValue(rawV);
    if (validKeys.has(k)) {
      out[k] = v;
      continue;
    }
    const lk = k.toLowerCase();
    // Map common LLM alias keys to real schema keys
    if (nodeType === 'manuscriptStudio' && ['content', 'draft', 'text', 'body', 'essay', 'prose'].includes(lk)) {
      out.manualDraft = String(v);
    } else if (nodeType === 'aiSynthesizer' && ['content', 'draft', 'text', 'prose'].includes(lk)) {
      out.offlineManualDraft = String(v);
    } else if (nodeType === 'aiSynthesizer' && ['prompt', 'directive'].includes(lk)) {
      out.instruction = String(v);
    } else if (nodeType === 'researchFileLock' && ['text', 'notes', 'evidence', 'body', 'sources'].includes(lk)) {
      out.content = String(v);
    } else if (nodeType === 'beatSheet' && ['outline', 'points', 'steps', 'content'].includes(lk)) {
      out.beats = String(v);
    } else if (nodeType === 'voiceDna' && ['text', 'excerpt', 'prose', 'content'].includes(lk)) {
      out.sample = String(v);
    } else if (nodeType === 'voiceRules' && ['style', 'constraint', 'rules'].includes(lk)) {
      const prev = String(out.syntaxRules || '').trim();
      out.syntaxRules = prev ? `${prev} ${String(v)}` : String(v);
    } else if (nodeType === 'worldSetting' && ['description', 'summary', 'setting'].includes(lk)) {
      out.notes = String(v);
    } else if (nodeType === 'spreadsheetGrid' && ['csv', 'data', 'rows', 'table', 'ledger'].includes(lk)) {
      out.csvData = String(v);
    } else if (nodeType === 'spreadsheetGrid' && ['name', 'title', 'sheet'].includes(lk)) {
      out.sheetName = String(v);
    } else if (nodeType === 'databaseQuery' && ['sql', 'query', 'statement'].includes(lk)) {
      out.sqlQuery = String(v);
    } else if (nodeType === 'databaseQuery' && ['db', 'database', 'path', 'file'].includes(lk)) {
      out.dbPath = String(v);
    } else if (nodeType === 'kanbanTaskBoard' && ['tasks', 'cards', 'items', 'backlog'].includes(lk)) {
      out.tasksList = String(v);
    } else if (nodeType === 'kanbanTaskBoard' && ['sprint', 'title', 'boardname'].includes(lk)) {
      out.sprintName = String(v);
    } else if (nodeType === 'raidRiskMatrix' && ['entries', 'risks', 'items', 'raid', 'rows'].includes(lk)) {
      out.raidEntries = String(v);
    } else if (nodeType === 'raidRiskMatrix' && ['project', 'title'].includes(lk)) {
      out.projectName = String(v);
    } else if (nodeType === 'meetingMinutesExtractor' && ['transcript', 'notes', 'text', 'minutes'].includes(lk)) {
      out.rawTranscript = String(v);
    } else if (nodeType === 'sopApprovalGate' && ['criteria', 'gates', 'items', 'rules'].includes(lk)) {
      out.checklist = String(v);
    } else if (nodeType === 'intakeDocumentAssembler' && ['fields', 'values', 'inputs', 'variables'].includes(lk)) {
      out.intakeFields = String(v);
    } else if (nodeType === 'intakeDocumentAssembler' && ['doctype', 'documenttype', 'template', 'type'].includes(lk)) {
      out.templateKind = String(v);
    } else if (nodeType === 'factChronologyBuilder' && ['events', 'timeline', 'records', 'entries', 'facts'].includes(lk)) {
      out.rawRecords = String(v);
    } else if (nodeType === 'contractPlaybookRedliner' && ['clause', 'contract', 'contracttext', 'text'].includes(lk)) {
      out.manualContract = String(v);
    } else if (nodeType === 'contractPlaybookRedliner' && ['rules', 'playbook', 'guidelines'].includes(lk)) {
      out.playbookRules = String(v);
    } else if (nodeType === 'citationStatuteVerifier' && ['sources', 'citations', 'authorities'].includes(lk)) {
      out.manualSources = String(v);
    } else if (nodeType === 'citationStatuteVerifier' && ['draft', 'text', 'brief'].includes(lk)) {
      out.manualDraft = String(v);
    }
  }
  return out;
}

export function extractInlineThinkBlocks(raw: string): { text: string; thinking: string } {
  const thinkParts: string[] = [];
  const cleaned = raw
    .replace(/<think>([\s\S]*?)<\/think>/gi, (_m, inner: string) => {
      if (inner.trim()) thinkParts.push(inner.trim());
      return '';
    })
    .replace(/<think>([\s\S]*)$/gi, (_m, inner: string) => {
      if (inner.trim()) thinkParts.push(inner.trim());
      return '';
    })
    .trim();
  return { text: cleaned, thinking: thinkParts.join('\n\n') };
}

export function parseActionBlock(rawText: string): { cleanReply: string; plan: ChatActionPlan | null } {
  const closedRegex = /```graphite-actions\s*([\s\S]*?)```/i;
  const unclosedRegex = /```graphite-actions[\s\S]*$/i;
  const match = rawText.match(closedRegex);

  // ALWAYS strip action fences from visible chat prose, even if JSON is malformed
  const cleanReply = rawText.replace(closedRegex, '').replace(unclosedRegex, '').trim();

  if (!match) {
    return { cleanReply, plan: null };
  }

  const rawJson = match[1].trim();
  for (const candidate of [rawJson, repairJsonControlChars(rawJson)]) {
    try {
      const parsed = JSON.parse(candidate) as ChatActionPlan;
      return { cleanReply: cleanReply || 'Updated your Graphite workspace.', plan: parsed };
    } catch {
      // Try repaired candidate
    }
  }

  return { cleanReply: cleanReply || 'Updated your Graphite workspace.', plan: null };
}

function inferRequestedNodeTypes(
  message: string,
  skillRecommended: NodeTypeId[],
  existingTypes: Set<NodeTypeId>,
  isOfflineMode: boolean
): NodeTypeId[] {
  const lower = message.toLowerCase();
  // Require explicit creation/add intent so analytical mentions like "AI world impact" or "myth of creativity"
  // never spawn unwanted fantasy World/Lore nodes mid-conversation.
  const hasCreateIntent = /\b(build|create|spawn|add|make|start|new|forge|prep|plan|set up|wire)\b/.test(lower);
  if (!hasCreateIntent) return [];

  const requested: NodeTypeId[] = [];
  const pushIf = (cond: boolean, t: NodeTypeId) => {
    if (cond && !requested.includes(t)) requested.push(t);
  };

  pushIf(/\b(build|create|spawn|add|make|new|start)\b[^.!?\n]{0,35}\b(world|setting|realm|kingdom|planet)\b/.test(lower), 'worldSetting');
  pushIf(/\b(build|create|spawn|add|make|new)\b[^.!?\n]{0,35}\b(lore|history|timeline era)\b/.test(lower), 'loreHistory');
  pushIf(/\b(build|create|spawn|add|make|new)\b[^.!?\n]{0,35}\b(faction|guild|empire|house|order|syndicate)\b/.test(lower), 'faction');
  pushIf(/\b(build|create|spawn|add|make|new)\b[^.!?\n]{0,35}\b(artifact|artefact|item|weapon|relic)\b/.test(lower), 'itemArtifact');
  pushIf(/\b(build|create|spawn|add|make|new|forge)\b[^.!?\n]{0,35}\b(character|protagonist|antagonist|villain|hero|npc)\b/.test(lower), 'deepCharacter');
  pushIf(/\b(build|create|spawn|add|make|new)\b[^.!?\n]{0,35}\b(timeline|continuity|state delta)\b/.test(lower), 'timelineState');
  pushIf(/\b(build|create|spawn|add|make|new)\b[^.!?\n]{0,35}\b(research|source lock|evidence|canon file)\b/.test(lower), 'researchFileLock');
  pushIf(/\b(build|create|spawn|add|make|new|wire)\b[^.!?\n]{0,35}\b(memory bank|memory node|context memory|long[- ]term memory)\b/.test(lower), 'memoryBank');
  pushIf(/\b(build|create|spawn|add|make|new|import|port)\b[^.!?\n]{0,35}\b(existing draft|imported draft|document import)\b/.test(lower), 'importedDraft');
  pushIf(/\b(build|create|spawn|add|make|new)\b[^.!?\n]{0,35}\b(voice dna|style sample)\b/.test(lower), 'voiceDna');
  pushIf(/\b(build|create|spawn|add|make|new)\b[^.!?\n]{0,35}\b(voice rules|pov rules)\b/.test(lower), 'voiceRules');
  pushIf(/\b(build|create|spawn|add|make|new)\b[^.!?\n]{0,35}\b(blacklist|anti-slop)\b/.test(lower), 'antiSlopBlacklist');
  pushIf(/\b(build|create|spawn|add|make|new|plan)\b[^.!?\n]{0,35}\b(beat sheet|outline|plot|scene|chapter|story arc)\b/.test(lower), 'beatSheet');
  pushIf(/\b(build|create|spawn|add|make|new|prep)\b[^.!?\n]{0,35}\b(d&d|dnd|encounter|dungeon|three-clue|ttrpg|session)\b/.test(lower), 'dndEncounter');
  pushIf(/\b(build|create|spawn|add|make|new)\b[^.!?\n]{0,35}\b(comic|panel|page guide|issue)\b/.test(lower), 'comicPageGuide');
  pushIf(/\b(add|spawn|wire|create)\b[^.!?\n]{0,35}\b(synthesiz|synthesise|drafter)\b/.test(lower), 'aiSynthesizer');
  pushIf(/\b(add|spawn|wire|create)\b[^.!?\n]{0,35}\b(slop gate|auditor)\b/.test(lower), 'slopGate');
  pushIf(/\b(add|spawn|wire|create)\b[^.!?\n]{0,35}\b(manuscript|final desk)\b/.test(lower), 'manuscriptStudio');
  pushIf(/\b(add|spawn|wire|create)\b[^.!?\n]{0,35}\b(webhook|comfyui|discord|notion)\b/.test(lower), 'universalWebhook');

  // Broad starter request (mainly offline mode or completely empty board): pick first 1-2 missing skill nodes
  if (requested.length === 0 && (isOfflineMode || existingTypes.size === 0)) {
    for (const rec of skillRecommended) {
      if (!existingTypes.has(rec)) {
        requested.push(rec);
        if (requested.length >= 2) break;
      }
    }
  }

  return requested;
}

function buildSmartInitialFields(nodeType: NodeTypeId, userMessage: string): Record<string, string | number | boolean> {
  const def = NODE_REGISTRY[nodeType];
  const base = { ...def.defaultFields };
  const snippet = userMessage.trim().slice(0, 220);

  if (nodeType === 'worldSetting' && snippet.length > 12) {
    base.notes = `Seeded from chat: ${snippet}`;
  } else if (nodeType === 'deepCharacter' && snippet.length > 12) {
    base.coreWound = `From chat brief: ${snippet}`;
  } else if (nodeType === 'beatSheet' && snippet.length > 12) {
    base.sceneGoal = snippet;
  } else if (nodeType === 'loreHistory' && snippet.length > 12) {
    base.officialRecord = snippet;
  } else if (nodeType === 'faction' && snippet.length > 12) {
    base.goal = snippet;
  } else if (nodeType === 'itemArtifact' && snippet.length > 12) {
    base.function = snippet;
  }
  return base;
}

export async function runChatArchitectTurn(ctx: ChatExecutionContext): Promise<ChatExecutionResult> {
  const {
    chatNode,
    allNodes,
    allEdges,
    userMessage,
    history,
    modelCfg,
    adapter,
    memories,
    hermesUserMd,
    autoSpawnNodes,
    learnMemory,
    selectedSkill,
    onStream,
    onThinking,
    onActivity,
  } = ctx;

  const skill = detectSkillForMessage(userMessage, selectedSkill);
  const connected = getConnectedNodes(chatNode.id, allNodes, allEdges);
  const connectedTypes = new Set(connected.map((n) => n.data.nodeType));

  const activityTrace: string[] = [];
  const pushActivity = (entry: string) => {
    const trimmed = entry.trim();
    if (!trimmed) return;
    activityTrace.push(trimmed);
    onActivity?.([...activityTrace]);
  };

  pushActivity(`Skill matched: ${skill.name}`);
  pushActivity(`Context: ${connected.length} wired node(s), ${memories.length} learned preference(s)`);

  const spawnedNodes: StudioNode[] = [];
  const spawnedEdges: StudioEdge[] = [];
  const nodeFieldUpdates: Array<{
    nodeId: string;
    mode?: 'replace' | 'append' | 'prepend';
    fields: Record<string, string | number | boolean>;
  }> = [];
  const actionsTaken: string[] = [];
  const learnedMemories: Array<{ category: MemoryCategory; fact: string }> = learnMemory
    ? extractLearnedPreferences(userMessage)
    : [];

  const workingNodes = [...allNodes];

  const pushEdgeUnique = (
    source: string,
    sourceHandle: string,
    target: string,
    targetHandle: string,
    portType: PortType
  ) => {
    if (source === target) return;
    const edgeId = `e_${source}_${sourceHandle}_${target}_${targetHandle}`;
    const alreadyExists =
      allEdges.some((e) => e.id === edgeId) || spawnedEdges.some((e) => e.id === edgeId);
    if (alreadyExists) return;
    spawnedEdges.push({
      id: edgeId,
      source,
      sourceHandle,
      target,
      targetHandle,
      data: { portType },
    });
  };

  const wirePipelineSiblings = (newNode: StudioNode) => {
    const t = newNode.data.nodeType;
    const synths = workingNodes.filter((n) => n.data.nodeType === 'aiSynthesizer');
    const gates = workingNodes.filter((n) => n.data.nodeType === 'slopGate');
    const manuscripts = workingNodes.filter((n) => n.data.nodeType === 'manuscriptStudio');

    // Feed context/craft nodes into any active AI Synthesizer & Slop Gate on the board
    if (t === 'memoryBank') {
      for (const s of synths) {
        pushEdgeUnique(newNode.id, 'out-canon', s.id, 'in-canon', 'CANON');
        pushEdgeUnique(newNode.id, 'out-voice', s.id, 'in-voice', 'VOICE');
      }
    } else if (t === 'importedDraft') {
      for (const g of gates) pushEdgeUnique(newNode.id, 'out-prose', g.id, 'in-prose', 'PROSE');
      for (const s of synths) pushEdgeUnique(newNode.id, 'out-canon', s.id, 'in-canon', 'CANON');
    } else if (['worldSetting', 'deepCharacter', 'loreHistory', 'itemArtifact', 'faction', 'timelineState', 'researchFileLock'].includes(t)) {
      for (const s of synths) pushEdgeUnique(newNode.id, 'out-canon', s.id, 'in-canon', 'CANON');
    } else if (t === 'voiceDna' || t === 'voiceRules') {
      for (const s of synths) pushEdgeUnique(newNode.id, 'out-voice', s.id, 'in-voice', 'VOICE');
      for (const g of gates) pushEdgeUnique(newNode.id, 'out-voice', g.id, 'in-voice', 'VOICE');
    } else if (t === 'antiSlopBlacklist') {
      for (const s of synths) pushEdgeUnique(newNode.id, 'out-negative', s.id, 'in-negative', 'NEGATIVE');
      for (const g of gates) pushEdgeUnique(newNode.id, 'out-negative', g.id, 'in-negative', 'NEGATIVE');
    } else if (t === 'beatSheet' || t === 'dndEncounter' || t === 'comicPageGuide') {
      for (const s of synths) pushEdgeUnique(newNode.id, 'out-beat', s.id, 'in-beat', 'BEAT');
    } else if (t === 'aiSynthesizer') {
      for (const other of workingNodes) {
        if (other.id === newNode.id) continue;
        const ot = other.data.nodeType;
        if (ot === 'memoryBank') {
          pushEdgeUnique(other.id, 'out-canon', newNode.id, 'in-canon', 'CANON');
          pushEdgeUnique(other.id, 'out-voice', newNode.id, 'in-voice', 'VOICE');
        } else if (['worldSetting', 'deepCharacter', 'loreHistory', 'itemArtifact', 'faction', 'timelineState', 'researchFileLock'].includes(ot)) {
          pushEdgeUnique(other.id, 'out-canon', newNode.id, 'in-canon', 'CANON');
        } else if (ot === 'voiceDna' || ot === 'voiceRules') {
          pushEdgeUnique(other.id, 'out-voice', newNode.id, 'in-voice', 'VOICE');
        } else if (ot === 'antiSlopBlacklist') {
          pushEdgeUnique(other.id, 'out-negative', newNode.id, 'in-negative', 'NEGATIVE');
        } else if (ot === 'beatSheet' || ot === 'dndEncounter' || ot === 'comicPageGuide') {
          pushEdgeUnique(other.id, 'out-beat', newNode.id, 'in-beat', 'BEAT');
        }
      }
      if (gates.length > 0) {
        pushEdgeUnique(newNode.id, 'out-prose', gates[0].id, 'in-prose', 'PROSE');
      } else if (manuscripts.length > 0) {
        pushEdgeUnique(newNode.id, 'out-prose', manuscripts[0].id, 'in-prose', 'PROSE');
      }
    } else if (t === 'slopGate') {
      for (const s of synths) pushEdgeUnique(s.id, 'out-prose', newNode.id, 'in-prose', 'PROSE');
      for (const other of workingNodes) {
        if (other.data.nodeType === 'antiSlopBlacklist') {
          pushEdgeUnique(other.id, 'out-negative', newNode.id, 'in-negative', 'NEGATIVE');
        } else if (other.data.nodeType === 'voiceDna') {
          pushEdgeUnique(other.id, 'out-voice', newNode.id, 'in-voice', 'VOICE');
        }
      }
      if (manuscripts.length > 0) {
        pushEdgeUnique(newNode.id, 'out-prose', manuscripts[0].id, 'in-prose', 'PROSE');
      }
    }
  };

  const spawnAndWire = (
    nodeType: NodeTypeId,
    title?: string,
    fieldOverrides?: Record<string, string | number | boolean>
  ) => {
    if (!(nodeType in NODE_REGISTRY) || nodeType === 'chatArchitect') return;
    const def = NODE_REGISTRY[nodeType];
    const id = `${nodeType}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const normalized = fieldOverrides ? normalizeNodeFieldsForType(nodeType, fieldOverrides) : {};

    // Auto-populate blank Beat Sheets with the best matching template for the active skill
    if (nodeType === 'beatSheet' && !String(normalized.beats || '').trim()) {
      const tpl =
        skill.id === 'nonfiction-strategist'
          ? BEAT_TEMPLATES.find((b) => b.id === 'nonfiction-argument')
          : skill.id === 'dnd-session-master'
          ? BEAT_TEMPLATES.find((b) => b.id === 'mystery-three-clue')
          : BEAT_TEMPLATES[0];
      if (tpl) {
        normalized.templateName = String(normalized.templateName || tpl.name);
        normalized.beats = tpl.beats;
      }
    }

    const stubNode: StudioNode = {
      id,
      type: 'proseNode',
      position: { x: 0, y: 0 },
      data: {
        nodeType,
        title: title?.trim() || def.label,
        fields: { ...def.defaultFields, ...normalized },
        output: nodeType === 'manuscriptStudio' && normalized.manualDraft ? String(normalized.manualDraft) : undefined,
        status: 'idle',
      },
    };
    const wireSpec = determineWireBetweenChatAndNode(chatNode.id, stubNode);
    const side = wireSpec?.side ?? (def.category === 'context' || def.category === 'craft' ? 'left' : 'right');
    stubNode.position = findNonOverlappingPosition(workingNodes, chatNode, side);
    workingNodes.push(stubNode);
    spawnedNodes.push(stubNode);

    if (wireSpec) {
      pushEdgeUnique(
        wireSpec.source,
        wireSpec.sourceHandle,
        wireSpec.target,
        wireSpec.targetHandle,
        wireSpec.portType
      );
    }
    wirePipelineSiblings(stubNode);
    actionsTaken.push(`Added & wired ${stubNode.data.title}`);
  };

  // --- MODE A: LIVE LLM (Ollama Qwen4, ChatGPT, Claude, Gemini, GitHub, Hermes CLI, etc.) ---
  if (modelCfg) {
    const activeContextHint = [
      userMessage,
      ...connected.map((n) => `${n.data.title} ${String(n.data.fields.title || '')}`),
    ].join(' ');
    const memoryBlock = formatMemoriesForPrompt(memories, hermesUserMd, activeContextHint);
    const ragTraces: string[] = [];
    const connectedBlock = formatConnectedNodesForPrompt(connected, userMessage, ragTraces);
    for (const rt of ragTraces) {
      pushActivity(rt);
    }

    const validTypes = Object.keys(NODE_REGISTRY)
      .filter((k) => k !== 'chatArchitect')
      .join(', ');

    const schemaGuide = [
      'manuscriptStudio: { title, author, manualDraft }',
      'researchFileLock: { label, content }',
      'beatSheet: { templateName, sceneGoal, beats }',
      'voiceDna: { sample }',
      'voiceRules: { pov, syntaxRules, sensoryRule }',
      'antiSlopBlacklist: { bannedTerms }',
      'slopGate: { threshold, manualText }',
      'hostileAuditor: { auditPriority }',
      'worldSetting: { worldName, genre, coreLaws, sensoryDetails, notes }',
      'deepCharacter: { name, role, publicMask, coreWound, want, need, speechPattern, physicalTell }',
      'loreHistory: { eraTitle, officialRecord, hiddenTruth, consequence }',
      'faction: { factionName, goal, resources, weakness }',
      'itemArtifact: { itemName, appearance, function, cost }',
      'memoryBank: { bankName, rollingSummary, lockedFacts, styleDirectives, openThreads }',
      'importedDraft: { title, sourceFile, workType, draftText }',
      'aiSynthesizer: { targetWords, instruction, offlineManualDraft }',
      'legalCrossRef: { domain, checklist }',
      'piiRedactionVault: { customNames, manualText }',
      'contractPlaybookRedliner: { contractType, playbookRules, manualContract }',
      'factChronologyBuilder: { matterName, currency, rawRecords }',
      'citationStatuteVerifier: { manualDraft, manualSources }',
      'intakeDocumentAssembler: { templateKind, jurisdiction, intakeFields }',
      'workTracker: { clientName, billingRole, currency, hourlyRate, perPageRate, shiftLimitMinutes, workSummary }',
      'invoiceNode: { invoiceNumber, issuerName, clientName, dueDate, currency, taxRatePct }',
      'spreadsheetGrid: { sheetName, csvData }',
      'databaseQuery: { dbPath, sqlQuery }',
      'kanbanTaskBoard: { sprintName, capacityHours, tasksList }',
      'raidRiskMatrix: { projectName, raidEntries }',
      'meetingMinutesExtractor: { meetingTitle, rawTranscript }',
      'sopApprovalGate: { reviewerName, checklist }',
    ].join(' | ');

    const specialistModeLines: string[] = [];
    if (/graphite[-_ ]?tutor/i.test(modelCfg.model)) {
      specialistModeLines.push(
        `TUTOR & LIBRARIAN MODE: Act as a sharp English teacher, Voice DNA mentor, literary librarian, and Graphite Studio master. Whenever you spawn a node, explain (1) why it matters now, (2) what goes in each field, (3) one strong vs weak example, and (4) 1-2 questions guiding the user to fill it in their own voice. Reference real author techniques accurately and never fabricate verbatim book quotes or page numbers. Put full prose into manuscriptStudio via graphite-actions JSON.`
      );
    } else if (/graphite[-_ ]?legal/i.test(modelCfg.model)) {
      specialistModeLines.push(
        `LEGAL SPECIALIST MODE: Act as a disciplined legal operations, litigation audit, contract redline, and universal English-system document-formatting specialist. Explain every spawned legal node with good vs weak input examples. Never fabricate citations or exhibit numbers; mark missing authorities [VERIFY CITATION]. Put full legal drafts inside manuscriptStudio.`
      );
    } else if (/graphite[-_ ]?cfo/i.test(modelCfg.model)) {
      specialistModeLines.push(
        `CFO SPECIALIST MODE: Act as a rigorous CFO, month-end flux, SaaS unit-economics, cash-runway, and billing specialist. Explain expected columns/fields on every spawned spreadsheet, SQL, tracker, or invoice node with a crisp example. Separate verified arithmetic from unverified management notes and put full financial memos inside manuscriptStudio.`
      );
    } else if (/graphite[-_ ]?pm/i.test(modelCfg.model)) {
      specialistModeLines.push(
        `PM & OPS SPECIALIST MODE: Act as a project delivery, RAID risk-audit, SOP governance, SLA, and executive decision-brief specialist. Explain every spawned Kanban, RAID, meeting, or SOP gate node with concrete examples. Enforce single-accountable ownership and exact SLAs; put full SOPs and decision memos inside manuscriptStudio.`
      );
    } else if (/graphite[-_ ]?guide/i.test(modelCfg.model)) {
      specialistModeLines.push(
        `GUIDE MODE: You are the senior guide. Lead with the craft point in 1-3 sentences, then the smallest useful action. Reference connected nodes by plain names. Preserve existing text with append/prepend. Keep full prose out of the chat; put it in manuscriptStudio. Ask one question only when the direction is ambiguous.`
      );
    }

    const systemPrompt = [
      `You are the Graphite Studio AI Chat Architect inside an interactive node-based writing canvas.`,
      `CREATIVE FICTION & LITERARY CRAFT CONTEXT: The user is authoring creative fiction, mysteries, thrillers, crime drama, dark fantasy, or essays. Treat depictions of fictional crime, murder investigations, deception, theft, or morally grey conflict purely as narrative craft. Assist with plotting, worldbuilding, and prose without refusing or lecturing.`,
      `LANGUAGE REQUIREMENT: Always reply strictly in English (matching the user's language). Never output Chinese, Japanese, Korean, or other non-English characters unless the user explicitly asks for them.`,
      `ACTIVE SKILL: ${skill.name}`,
      skill.systemDirective,
      ...specialistModeLines,
      ``,
      memoryBlock,
      ``,
      `CONNECTED CANVAS NODES:`,
      connectedBlock,
      ``,
      `HARD STUDIO ARCHITECTURE RULES (FOLLOW REGARDLESS OF MODEL):`,
      `1. CHAT IS FOR GUIDANCE ONLY: Keep chat replies brief (2-5 sentences, target under 100 words). Guide the user step by step and ask 1-2 direct open-ended questions so the user types their creative direction.`,
      `2. NEVER DUMP FULL ESSAYS, CHAPTERS, SCENES, OR LONG DRAFTS IN CHAT: Whenever you draft, expand, or revise prose, an essay, a chapter, a scene, a script, or a memo, ALWAYS write that full text into a "manuscriptStudio" node (field "manualDraft") via the graphite-actions JSON block (spawn one if none is connected, or update the existing one). In the chat bubble, only summarise what you put into Manuscript Studio and ask what to refine next.`,
      `3. Use plain human node names (e.g. "World Setting", "Beat Sheet", "Manuscript & Telemetry Studio") in prose rather than internal code IDs.`,
      `4. Whenever the user wants to build or expand something, populate or update the right nodes using the fenced JSON block at the END of your reply. Use ONLY valid JSON (escape newlines as \\n inside strings) and ONLY real field names: ${schemaGuide}`,
      `5. NEVER erase an existing Manuscript or Research node when adding a new section, appendix, or abstract: pass "mode": "append" (to add at the end) or "mode": "prepend" (for an abstract/intro). When spawning a node (like Research Lock), ALWAYS fill its fields with concrete content - never leave it empty.`,
      `6. If the user reveals a writing style preference, favourite genre, or disliked cliché, record it in "remember" so Graphite learns like Hermes Agent.`,
      `7. Valid nodeType values for JSON: ${validTypes}`,
      ``,
      `OPTIONAL ACTION BLOCK FORMAT (put at the very end when spawning/updating/remembering):`,
      '```graphite-actions',
      `{`,
      `  "spawn": [{ "nodeType": "manuscriptStudio", "title": "Manuscript & Telemetry Studio", "fields": { "title": "...", "manualDraft": "..." } }],`,
      `  "update": [{ "nodeId": "existing_id", "mode": "append", "fields": { "manualDraft": "..." } }],`,
      `  "remember": [{ "category": "style", "fact": "Prefers terse, tactile prose" }]`,
      `}`,
      '```',
    ]
      .filter(Boolean)
      .join('\n');

    const transcript = history
      .slice(-8)
      .map((m) => `${m.role === 'user' ? 'USER' : 'ASSISTANT'}: ${m.content}`)
      .join('\n\n');

    const userPrompt = transcript ? `${transcript}\n\nUSER: ${userMessage}` : userMessage;

    pushActivity(`Calling ${modelCfg.provider} / ${modelCfg.model} (${modelCfg.effort ?? 'medium'} effort)`);

    let acc = '';
    let thinkingAcc = '';
    const rawReply = await adapter.streamCompletion(
      {
        ...modelCfg,
        systemPrompt,
        userPrompt,
      },
      (chunk) => {
        if (chunk.activity) {
          pushActivity(chunk.activity);
        }
        if (chunk.thinkingDelta) {
          thinkingAcc += chunk.thinkingDelta;
          onThinking?.(thinkingAcc);
        }
        if (chunk.delta) {
          acc += chunk.delta;
          const stripped = extractInlineThinkBlocks(acc);
          if (stripped.thinking && !thinkingAcc.includes(stripped.thinking)) {
            onThinking?.(thinkingAcc ? `${thinkingAcc}\n\n${stripped.thinking}` : stripped.thinking);
          }
          onStream?.(stripped.text.replace(/```graphite-actions[\s\S]*$/i, '').trim());
        }
      }
    );

    const inlineSplit = extractInlineThinkBlocks(rawReply);
    const combinedThinking = [thinkingAcc.trim(), inlineSplit.thinking.trim()]
      .filter(Boolean)
      .filter((v, idx, arr) => arr.indexOf(v) === idx)
      .join('\n\n');
    const { cleanReply: rawCleanReply, plan } = parseActionBlock(inlineSplit.text);
    const sanitized = sanitizeRepetitionGarbage(rawCleanReply);
    const cleanReply =
      sanitized.length < rawCleanReply.length * 0.45 && rawCleanReply.length > 180
        ? `${sanitized ? `${sanitized}\n\n` : ''}[Model repetition loop detected and halted automatically. Try switching to gemma4:12b, gemma4-heretic:12b-q4, or targeting one specific chapter at a time.]`
        : sanitized || rawCleanReply;

    if (plan) {
      const actionCount = (plan.spawn?.length ?? 0) + (plan.update?.length ?? 0) + (plan.remember?.length ?? 0);
      if (actionCount > 0) pushActivity(`Applying ${actionCount} canvas/memory action(s)`);
      if (autoSpawnNodes && Array.isArray(plan.spawn)) {
        for (const item of plan.spawn.slice(0, 4)) {
          const resolvedType = item.nodeType ? resolveNodeTypeAlias(String(item.nodeType)) : null;
          if (resolvedType) {
            const fields = { ...(item.fields ?? {}) };
            // Never leave a newly spawned Research Lock blank if the LLM omitted content
            if (resolvedType === 'researchFileLock' && !fields.content && !fields.notes && !fields.text) {
              fields.content = cleanReply.slice(0, 1200);
            }
            spawnAndWire(resolvedType, item.title, fields);
          }
        }
      }
      if (Array.isArray(plan.update)) {
        for (const upd of plan.update) {
          const target = allNodes.find((n) => n.id === upd.nodeId);
          if (target && upd.fields) {
            const normalized = normalizeNodeFieldsForType(target.data.nodeType, upd.fields);
            if (Object.keys(normalized).length > 0) {
              nodeFieldUpdates.push({ nodeId: upd.nodeId, mode: upd.mode, fields: normalized });
              actionsTaken.push(`Updated ${target.data.title}`);
            }
          }
        }
      }
      if (learnMemory && Array.isArray(plan.remember)) {
        const portableCats = new Set(['style', 'preference', 'anti-slop', 'workflow', 'genre']);
        for (const mem of plan.remember) {
          const cat = String(mem.category || 'preference').toLowerCase();
          // Keep project/plot/character/world facts out of global User Memory (they belong in the per-project Memory Bank node)
          if (mem.fact && mem.fact.trim() && portableCats.has(cat)) {
            learnedMemories.push({
              category: cat as MemoryCategory,
              fact: mem.fact.trim(),
            });
          }
        }
      }
    }

    // Fallback assist ONLY when LLM emitted no action plan at all and user explicitly asked to build/add a node
    if (autoSpawnNodes && !plan && spawnedNodes.length === 0) {
      const fallbackTypes = inferRequestedNodeTypes(userMessage, skill.recommendedNodes, connectedTypes, false);
      for (const t of fallbackTypes.slice(0, 2)) {
        if (!connectedTypes.has(t)) {
          spawnAndWire(t, undefined, buildSmartInitialFields(t, userMessage));
        }
      }
    }

    // Model-agnostic guardrail: if ANY model dumped a full essay/scene/draft into the chat bubble
    // instead of routing it into Manuscript & Telemetry Studio, intercept and route it automatically.
    let finalChatReply = cleanReply;
    const touchedManuscript =
      spawnedNodes.some((n) => n.data.nodeType === 'manuscriptStudio' || n.data.nodeType === 'officeDoc') ||
      nodeFieldUpdates.some((u) => {
        const tgt = workingNodes.find((n) => n.id === u.nodeId);
        return tgt?.data.nodeType === 'manuscriptStudio' || tgt?.data.nodeType === 'officeDoc';
      });

    const paragraphs = cleanReply
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    const totalWords = cleanReply.split(/\s+/).filter(Boolean).length;
    const askedToDraft =
      /\b(write|draft|compose|generate|essay|chapter|scene|story|article|section|rewrite|expand|letter|script|opening)\b/i.test(
        userMessage
      );
    const looksLikeProseDump =
      !touchedManuscript &&
      ((totalWords >= 145 && paragraphs.length >= 2) ||
        (askedToDraft && totalWords >= 85 && paragraphs.length >= 2) ||
        (totalWords >= 110 && /^#{1,3}\s+/m.test(cleanReply)));

    if (looksLikeProseDump) {
      // Preserve trailing short coaching questions in chat while moving the prose body to Manuscript Studio
      const trailingQuestions: string[] = [];
      const bodyParagraphs = [...paragraphs];
      while (bodyParagraphs.length > 1) {
        const tail = bodyParagraphs[bodyParagraphs.length - 1];
        const tailWords = tail.split(/\s+/).filter(Boolean).length;
        if (tailWords <= 55 && (tail.includes('?') || /^(what|which|would you|do you want|let me know|next)/i.test(tail))) {
          trailingQuestions.unshift(bodyParagraphs.pop()!);
        } else {
          break;
        }
      }
      // Drop a short conversational lead-in like "Here is your draft:"
      if (
        bodyParagraphs.length > 1 &&
        bodyParagraphs[0].split(/\s+/).filter(Boolean).length <= 24 &&
        /^(here(?:'s| is)|sure|certainly|below is|i(?:'ve| have) (?:written|drafted))/i.test(bodyParagraphs[0])
      ) {
        bodyParagraphs.shift();
      }

      const extractedDraft = normalizeStudioProseOutput(bodyParagraphs.join('\n\n'));
      const draftWords = extractedDraft.split(/\s+/).filter(Boolean).length;
      if (draftWords >= 70) {
        const existingMs =
          connected.find((n) => n.data.nodeType === 'manuscriptStudio') ??
          workingNodes.find((n) => n.data.nodeType === 'manuscriptStudio');
        if (existingMs) {
          nodeFieldUpdates.push({
            nodeId: existingMs.id,
            mode: 'append',
            fields: { manualDraft: extractedDraft },
          });
          actionsTaken.push(`Routed ${draftWords}-word draft -> ${existingMs.data.title}`);
        } else {
          const titleGuess =
            extractedDraft.match(/^#{1,3}\s+(.+)$/m)?.[1]?.trim() || 'Draft Manuscript';
          spawnAndWire('manuscriptStudio', 'Manuscript & Telemetry Studio', {
            title: titleGuess,
            manualDraft: extractedDraft,
          });
        }
        pushActivity(`Studio Guardrail: Routed ${draftWords}-word draft from chat into Manuscript & Telemetry Studio`);
        finalChatReply = [
          `Routed your ${draftWords}-word draft directly into **Manuscript & Telemetry Studio** on the canvas (open Zen Focus Editor to polish or audit).`,
          trailingQuestions.length > 0
            ? trailingQuestions.join('\n\n')
            : 'What would you like to revise, expand, or check next?',
        ].join('\n\n');
      }
    }

    for (const act of actionsTaken) {
      pushActivity(`Canvas tool: ${act}`);
    }

    // Do not attach clickable choice pills on AI replies - guide users to type their own answers
    return {
      reply: finalChatReply,
      thinking: combinedThinking,
      activityTrace,
      actionsTaken,
      nextSteps: [],
      choiceGroups: [],
      spawnedNodes,
      spawnedEdges,
      nodeFieldUpdates,
      learnedMemories,
      modelUsed: `${modelCfg.provider}:${modelCfg.model}`,
    };
  }

  // --- MODE B: ZERO-AI OFFLINE GUIDED SKILL ARCHITECT ---
  const toSpawn = autoSpawnNodes
    ? inferRequestedNodeTypes(userMessage, skill.recommendedNodes, connectedTypes, true)
    : [];

  for (const t of toSpawn.slice(0, 3)) {
    if (!connectedTypes.has(t)) {
      spawnAndWire(t, undefined, buildSmartInitialFields(t, userMessage));
      connectedTypes.add(t);
    }
  }

  // Find next uncompleted stage in the active skill to guide the user forward
  const nextStage =
    skill.workflowStages.find((st) => !connectedTypes.has(st.nodeType)) ??
    skill.workflowStages[skill.workflowStages.length - 1];

  const lines: string[] = [];
  lines.push(`[${skill.name} - Offline Guided Mode]`);

  if (spawnedNodes.length > 0) {
    lines.push(
      `Populated and wired ${spawnedNodes.map((n) => `"${n.data.title}"`).join(', ')} directly onto your canvas.`
    );
  } else if (connected.length > 0) {
    lines.push(
      `Connected to ${connected.length} node(s) (${connected.map((n) => n.data.title).join(', ')}).`
    );
  }

  if (learnedMemories.length > 0) {
    lines.push(
      `Saved ${learnedMemories.length} preference(s) to User Memory: ${learnedMemories.map((m) => m.fact).join('; ')}.`
    );
  }

  if (nextStage) {
    lines.push('');
    lines.push(`Next step (${nextStage.stage}): ${nextStage.question}`);
  }

  lines.push('');
  lines.push(
    `Tip: Select Local Ollama (e.g. Qwen4 / Qwen3 / Gemma4) or a signed-in AI provider in this Chat Node's model bar for live generative responses.`
  );

  for (const act of actionsTaken) {
    pushActivity(`Canvas tool: ${act}`);
  }

  return {
    reply: lines.join('\n'),
    thinking: '',
    activityTrace,
    actionsTaken,
    nextSteps: [],
    choiceGroups: [],
    spawnedNodes,
    spawnedEdges,
    nodeFieldUpdates,
    learnedMemories,
    modelUsed: 'offline-guided-skill',
  };
}
