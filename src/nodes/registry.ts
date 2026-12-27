import type { NodeCategory, NodeTypeId, PortDef, WorkspacePackId } from '@/engine/types';

export interface NodeFieldSchema {
  key: string;
  label: string;
  kind: 'text' | 'textarea' | 'number' | 'select' | 'checkbox';
  placeholder?: string;
  options?: string[];
  architectOnly?: boolean;
}

export interface NodeDefinition {
  type: NodeTypeId;
  label: string;
  category: NodeCategory;
  pack?: WorkspacePackId;
  accent: string;
  craftTip: string; // Shown in Apprentice Mode
  inputs: PortDef[];
  outputs: PortDef[];
  fields: NodeFieldSchema[];
  defaultFields: Record<string, string | number | boolean>;
  supportsModelOverride?: boolean;
}

export const NODE_REGISTRY: Record<NodeTypeId, NodeDefinition> = {
  worldSetting: {
    type: 'worldSetting',
    label: 'World Setting',
    category: 'context',
    accent: 'emerald',
    craftTip: 'Ground your world in 2-3 physical rules and smells/textures instead of long history lectures.',
    inputs: [],
    outputs: [{ id: 'out-canon', label: 'Canon', type: 'CANON' }],
    fields: [
      { key: 'worldName', label: 'World / Location Name', kind: 'text', placeholder: 'e.g. The Salt Aqueducts' },
      { key: 'genre', label: 'Genre & Tone', kind: 'text', placeholder: 'e.g. Grounded dark fantasy, tactile' },
      { key: 'coreLaws', label: 'Core Physical / Social Laws', kind: 'textarea', placeholder: 'What rules cannot be broken here?' },
      { key: 'sensoryDetails', label: 'Sensory Anchors', kind: 'textarea', placeholder: 'Smells, materials, soundscape, lighting...' },
      { key: 'notes', label: 'Extra World Notes', kind: 'textarea', placeholder: 'Optional constraints...' },
    ],
    defaultFields: { worldName: '', genre: '', coreLaws: '', sensoryDetails: '', notes: '' },
  },

  deepCharacter: {
    type: 'deepCharacter',
    label: 'Deep Character',
    category: 'context',
    accent: 'emerald',
    craftTip: 'Great characters have a gap between what they show the world (Public Mask) and what actually drives them.',
    inputs: [],
    outputs: [{ id: 'out-canon', label: 'Character Canon', type: 'CANON' }],
    fields: [
      { key: 'name', label: 'Name', kind: 'text', placeholder: 'e.g. Mara Vance' },
      { key: 'role', label: 'Role', kind: 'text', placeholder: 'Protagonist / Antagonist / Mentor' },
      { key: 'publicMask', label: 'Public Mask', kind: 'text', placeholder: 'How they want others to read them' },
      { key: 'coreWound', label: 'Core Wound / False Belief', kind: 'textarea', placeholder: 'What past break shapes their choices?' },
      { key: 'want', label: 'Concrete Want', kind: 'text', placeholder: 'External goal in this story' },
      { key: 'need', label: 'Hidden Need', kind: 'text', placeholder: 'Internal truth they resist' },
      { key: 'speechPattern', label: 'Speech & Cadence Tics', kind: 'text', placeholder: 'Short clipped sentences, never apologizes' },
      { key: 'physicalTell', label: 'Physical Tell', kind: 'text', placeholder: 'Taps brass buckle when lying' },
    ],
    defaultFields: { name: '', role: 'Protagonist', publicMask: '', coreWound: '', want: '', need: '', speechPattern: '', physicalTell: '' },
  },

  loreHistory: {
    type: 'loreHistory',
    label: 'Lore & History',
    category: 'context',
    accent: 'emerald',
    craftTip: 'Contrast the official story people tell with the hidden truth that actually happened.',
    inputs: [],
    outputs: [{ id: 'out-canon', label: 'Lore Canon', type: 'CANON' }],
    fields: [
      { key: 'eraTitle', label: 'Event / Era Title', kind: 'text', placeholder: 'e.g. The Sealing of Gate Four' },
      { key: 'officialRecord', label: 'Official / Surface Record', kind: 'textarea', placeholder: 'What citizens or textbooks claim' },
      { key: 'hiddenTruth', label: 'Hidden Truth', kind: 'textarea', placeholder: 'What really happened' },
      { key: 'consequence', label: 'Present-Day Consequence', kind: 'textarea', placeholder: 'How this still ruins or shapes today' },
    ],
    defaultFields: { eraTitle: '', officialRecord: '', hiddenTruth: '', consequence: '' },
  },

  itemArtifact: {
    type: 'itemArtifact',
    label: 'Item / Artifact',
    category: 'context',
    accent: 'emerald',
    craftTip: 'Every interesting object or weapon should have a real limitation or cost when used.',
    inputs: [],
    outputs: [{ id: 'out-canon', label: 'Item Canon', type: 'CANON' }],
    fields: [
      { key: 'itemName', label: 'Item Name', kind: 'text', placeholder: 'e.g. Brass Lock-Key' },
      { key: 'appearance', label: 'Material & Weight', kind: 'textarea', placeholder: 'Cold, scarred, heavy in the palm' },
      { key: 'function', label: 'Function / Power', kind: 'textarea', placeholder: 'What it unlocks or does' },
      { key: 'cost', label: 'Cost / Limitation', kind: 'textarea', placeholder: 'What breaks or drains when triggered' },
    ],
    defaultFields: { itemName: '', appearance: '', function: '', cost: '' },
  },

  faction: {
    type: 'faction',
    label: 'Faction / Organization',
    category: 'context',
    accent: 'emerald',
    craftTip: 'Give every faction real leverage AND an internal crack someone can exploit.',
    inputs: [],
    outputs: [{ id: 'out-canon', label: 'Faction Canon', type: 'CANON' }],
    fields: [
      { key: 'factionName', label: 'Faction Name', kind: 'text', placeholder: 'e.g. The Canal Wardens' },
      { key: 'goal', label: 'Primary Agenda', kind: 'textarea', placeholder: 'What they want to control' },
      { key: 'resources', label: 'Leverage & Assets', kind: 'textarea', placeholder: 'Water locks, toll records, armed barges' },
      { key: 'weakness', label: 'Internal Fracture', kind: 'textarea', placeholder: 'Rival lieutenants, rotting infrastructure' },
    ],
    defaultFields: { factionName: '', goal: '', resources: '', weakness: '' },
  },

  timelineState: {
    type: 'timelineState',
    label: 'Timeline & State Delta',
    category: 'context',
    accent: 'emerald',
    craftTip: 'Track injuries, carried items, and who knows what so later chapters never contradict earlier ones.',
    inputs: [],
    outputs: [{ id: 'out-canon', label: 'Continuity State', type: 'CANON' }],
    fields: [
      { key: 'sceneClock', label: 'Time & Location', kind: 'text', placeholder: 'Day 3, Dusk — Lower Sluice Gate' },
      { key: 'conditions', label: 'Injuries & Conditions', kind: 'textarea', placeholder: 'Mara: sprained left wrist, exhausted' },
      { key: 'inventory', label: 'Active Inventory', kind: 'textarea', placeholder: 'Iron key, half canteen, torn map' },
      { key: 'secretsState', label: 'Who Knows What', kind: 'textarea', placeholder: 'Warden knows Mara arrived; Mara does not know the bridge is wired.' },
    ],
    defaultFields: { sceneClock: '', conditions: '', inventory: '', secretsState: '' },
  },

  researchFileLock: {
    type: 'researchFileLock',
    label: 'Canon / Research File Lock',
    category: 'context',
    accent: 'emerald',
    craftTip: 'Attach local Markdown notes, canon bibles, or research snippets that downstream nodes must treat as fact.',
    inputs: [],
    outputs: [{ id: 'out-canon', label: 'Locked Source', type: 'CANON' }],
    fields: [
      { key: 'label', label: 'Source Label', kind: 'text', placeholder: 'e.g. Book 1 Source Lock' },
      { key: 'filePath', label: 'Local .md / .txt Relative Path (Desktop)', kind: 'text', placeholder: 'canon/world_bible.md' },
      { key: 'content', label: 'Inline Canon / Research Text', kind: 'textarea', placeholder: 'Paste authoritative notes or link a local file path above...' },
    ],
    defaultFields: { label: 'Source Lock', filePath: '', content: '' },
  },

  voiceDna: {
    type: 'voiceDna',
    label: 'Voice DNA (Few-Shot Anchor)',
    category: 'craft',
    accent: 'purple',
    craftTip: 'Paste 2-4 paragraphs of YOUR OWN prose (or a style you admire). Graphite Studio measures exact rhythm locally to prevent AI slop.',
    inputs: [],
    outputs: [{ id: 'out-voice', label: 'Voice DNA', type: 'VOICE' }],
    fields: [
      { key: 'sample', label: 'Your Authorial Prose Sample', kind: 'textarea', placeholder: 'Paste 150-800 words of real prose here...' },
    ],
    defaultFields: { sample: '' },
  },

  voiceRules: {
    type: 'voiceRules',
    label: 'Voice & POV Rules',
    category: 'craft',
    accent: 'purple',
    craftTip: 'Lock POV, tense, and sentence discipline so the draft stays consistent from line one to the end.',
    inputs: [],
    outputs: [{ id: 'out-voice', label: 'Voice Rules', type: 'VOICE' }],
    fields: [
      { key: 'pov', label: 'POV & Tense', kind: 'text', placeholder: 'Third-person limited, past tense' },
      { key: 'syntaxRules', label: 'Syntax & Restraint Rules', kind: 'textarea', placeholder: 'Declarative. Short sentences. No hedging.' },
      { key: 'sensoryRule', label: 'Sensory Grounding Rule', kind: 'textarea', placeholder: 'Sensation before meaning. Never name an emotion when an action shows it.' },
    ],
    defaultFields: {
      pov: 'Third-person limited, past tense',
      syntaxRules: 'Declarative sentences. Vary rhythm cleanly. Zero purple prose.',
      sensoryRule: 'Sensation before interpretation.',
    },
  },

  authorStyleProfile: {
    type: 'authorStyleProfile',
    label: 'Author Style Blueprint',
    category: 'craft',
    accent: 'purple',
    craftTip:
      'Pick a target author craft profile (Stephen King, Cormac McCarthy, Raymond Chandler, Jane Austen, Terry Pratchett, Ernest Hemingway, Agatha Christie, William Shakespeare) or paste any custom author sample. Emits a craft-first Voice Blueprint plus an automatic Anti-Caricature Blacklist.',
    inputs: [],
    outputs: [
      { id: 'out-voice', label: 'Author Voice Blueprint', type: 'VOICE' },
      { id: 'out-negative', label: 'Anti-Caricature Blacklist', type: 'NEGATIVE' },
    ],
    fields: [
      {
        key: 'profileId',
        label: 'Target Author Format',
        kind: 'select',
        options: [
          'stephen-king',
          'cormac-mccarthy',
          'raymond-chandler',
          'jane-austen',
          'terry-pratchett',
          'ernest-hemingway',
          'agatha-christie',
          'william-shakespeare',
          'custom-sample',
        ],
      },
      { key: 'customAuthorName', label: 'Custom Author Name (for custom-sample)', kind: 'text', placeholder: 'e.g. Ursula K. Le Guin' },
      {
        key: 'intensity',
        label: 'Transposition Intensity',
        kind: 'select',
        options: ['Subtle Cadence', 'Full Author Format', 'Radical Structural Transpose'],
      },
      { key: 'keepWorldIntact', label: 'Keep Source World & Names Intact', kind: 'select', options: ['yes', 'no'] },
      {
        key: 'customSample',
        label: 'Optional Target Author Sample (200-800 words)',
        kind: 'textarea',
        placeholder: 'Optional excerpt to measure exact sentence cadence via Voice DNA...',
      },
      { key: 'extraNotes', label: 'Craft Notes / Overrides', kind: 'textarea', placeholder: 'Optional focus notes (e.g. lean into creeping dread and numbered scene breaks)...' },
    ],
    defaultFields: {
      profileId: 'stephen-king',
      customAuthorName: '',
      intensity: 'Full Author Format',
      keepWorldIntact: 'yes',
      customSample: '',
      extraNotes: '',
    },
  },

  antiSlopBlacklist: {
    type: 'antiSlopBlacklist',
    label: 'Anti-Slop Blacklist',
    category: 'craft',
    accent: 'rose',
    craftTip: 'List banned words, clichés, and tropes. Both the Zero-AI Slop Gate and AI Synthesizer obey this list strictly.',
    inputs: [],
    outputs: [{ id: 'out-negative', label: 'Blacklist', type: 'NEGATIVE' }],
    fields: [
      {
        key: 'bannedTerms',
        label: 'Forbidden Words & Clichés (comma or newline separated)',
        kind: 'textarea',
        placeholder: 'delve, tapestry, shimmer, shiver down her spine, testament...',
      },
    ],
    defaultFields: {
      bannedTerms: 'delve, tapestry, testament, kaleidoscope, symphony of, weight of silence, shiver down, haunting shadows, palpable, resonated, unspoken truth',
    },
  },

  beatSheet: {
    type: 'beatSheet',
    label: 'Beat Sheet / Outline',
    category: 'craft',
    accent: 'amber',
    craftTip: 'Concrete beats beat vague prompts. List 4-6 physical things that happen in order—never leave the AI guessing.',
    inputs: [],
    outputs: [{ id: 'out-beat', label: 'Scene Beats', type: 'BEAT' }],
    fields: [
      { key: 'templateName', label: 'Structure Template', kind: 'text', placeholder: 'Three-Act Scene Arc' },
      { key: 'sceneGoal', label: 'Primary Goal / Thesis', kind: 'text', placeholder: 'What must change by the final line?' },
      { key: 'beats', label: 'Ordered Beats', kind: 'textarea', placeholder: '1. ...\n2. ...\n3. ...' },
    ],
    defaultFields: { templateName: 'Three-Act Scene Arc', sceneGoal: '', beats: '' },
  },

  dndEncounter: {
    type: 'dndEncounter',
    label: 'D&D / TTRPG Encounter',
    category: 'craft',
    accent: 'amber',
    craftTip: 'Use the Three-Clue Rule: for any conclusion players must reach, plant at least three distinct ways to discover it.',
    inputs: [],
    outputs: [{ id: 'out-beat', label: 'Encounter Spec', type: 'BEAT' }],
    fields: [
      { key: 'locationName', label: 'Location / Dungeon Room', kind: 'text', placeholder: 'e.g. Flooded Cistern Vault' },
      { key: 'system', label: 'System & Tier', kind: 'text', placeholder: 'D&D 5e — Level 4 Party' },
      { key: 'threeClues', label: 'Three Clues (Obvious / Social / Hidden)', kind: 'textarea', placeholder: '1. ...\n2. ...\n3. ...' },
      { key: 'threat', label: 'Active Threat / Escalation Clock', kind: 'textarea', placeholder: 'Water rises 3ft every 2 rounds; cult scouts arrive at round 4.' },
      { key: 'sensoryHook', label: 'Read-Aloud Sensory Hook', kind: 'textarea', placeholder: 'Smell of wet lime, rhythmic clank of chains beneath dark water.' },
    ],
    defaultFields: { locationName: '', system: 'D&D 5e — Level 3', threeClues: '', threat: '', sensoryHook: '' },
  },

  comicPageGuide: {
    type: 'comicPageGuide',
    label: 'Comic Page & Panel Guide',
    category: 'craft',
    accent: 'amber',
    craftTip: 'One clear visual action per panel, and keep dialogue balloons under ~25 words so the art breathes.',
    inputs: [],
    outputs: [{ id: 'out-beat', label: 'Panel Spec', type: 'BEAT' }],
    fields: [
      { key: 'pageNumber', label: 'Page Number', kind: 'number' },
      { key: 'panelCount', label: 'Panel Count (4-6 ideal)', kind: 'number' },
      { key: 'artStyle', label: 'Art Direction & Lighting', kind: 'text', placeholder: 'High-contrast ink noir, stark amber highlights' },
      { key: 'panels', label: 'Panel-by-Panel Action & Dialogue', kind: 'textarea', placeholder: 'PANEL 1 (Wide): ...\nPANEL 2 (Close-up): ...' },
    ],
    defaultFields: { pageNumber: 1, panelCount: 5, artStyle: 'Clean ink linework, cinematic chiaroscuro', panels: '' },
  },

  aiSynthesizer: {
    type: 'aiSynthesizer',
    label: 'AI Synthesizer (Drafter)',
    category: 'execution',
    accent: 'sky',
    craftTip: 'Combines your Canon, Voice DNA, Blacklist, and Beats into a first draft. In Offline mode, use it as your manual drafting brief.',
    inputs: [
      { id: 'in-canon', label: 'Canon', type: 'CANON', multiple: true },
      { id: 'in-voice', label: 'Voice', type: 'VOICE', multiple: true },
      { id: 'in-negative', label: 'Blacklist', type: 'NEGATIVE', multiple: true },
      { id: 'in-beat', label: 'Beats', type: 'BEAT', multiple: true },
    ],
    outputs: [{ id: 'out-prose', label: 'Draft Prose', type: 'PROSE' }],
    fields: [
      { key: 'targetWords', label: 'Target Words', kind: 'number' },
      { key: 'instruction', label: 'Drafting Instruction', kind: 'textarea', placeholder: 'Extra scene-specific directive...' },
      { key: 'offlineManualDraft', label: 'Manual Draft (Zero-AI Mode)', kind: 'textarea', placeholder: 'Write directly here or in Zen Focus Editor when running Zero-AI...' },
    ],
    defaultFields: { targetWords: 450, instruction: 'Start in media res on a concrete physical action.', offlineManualDraft: '' },
    supportsModelOverride: true,
  },

  slopGate: {
    type: 'slopGate',
    label: 'Writing Standards Gate',
    category: 'execution',
    accent: 'orange',
    craftTip: '100% deterministic local code (zero AI). Two axes: STRUCTURE asks whether this is the form it claims to be (a chapter is not 120 words) and PROSE asks whether the writing is clean (clichés, "it wasn\'t X; it was Y" crutches, filter verbs, flat cadence).',
    inputs: [
      { id: 'in-prose', label: 'Prose to Inspect', type: 'PROSE' },
      { id: 'in-negative', label: 'Extra Blacklist', type: 'NEGATIVE', multiple: true },
      { id: 'in-voice', label: 'Voice DNA Target', type: 'VOICE' },
    ],
    outputs: [
      { id: 'out-audit', label: 'Redline Report', type: 'AUDIT' },
      { id: 'out-prose', label: 'Pass-Through Prose', type: 'PROSE' },
    ],
    fields: [
      {
        key: 'form',
        label: 'Declared Form (structure is judged against this)',
        kind: 'select',
        options: [
          'unspecified',
          'novel-chapter',
          'nonfiction-chapter',
          'short-story',
          'flash-fiction',
          'novelette',
          'novella',
          'essay',
          'op-ed',
          'longform-article',
          'blog-post',
          'newsletter',
          'screenplay-scene',
        ],
      },
      { key: 'threshold', label: 'Max Allowed Prose Slop Score (0-100)', kind: 'number' },
      { key: 'manualText', label: 'Manual Paste Fallback (if unwired)', kind: 'textarea', placeholder: 'Optionally paste any text here to score it locally...' },
    ],
    defaultFields: { form: 'unspecified', threshold: 25, manualText: '' },
  },

  codeRun: {
    type: 'codeRun',
    label: 'Code Run (Container)',
    category: 'execution',
    accent: 'emerald',
    craftTip: 'Runs code in a throwaway container: no network, read-only root, 512 MB, 1 CPU, 128 pids, unprivileged uid, hard timeout. The image and the flags are fixed in Rust, so a node cannot widen the sandbox.',
    inputs: [{ id: 'in-code', label: 'Code', type: 'CODE', multiple: true }],
    outputs: [
      { id: 'out-audit', label: 'Run Result', type: 'AUDIT' },
      { id: 'out-code', label: 'Code Pass-Through', type: 'CODE' },
    ],
    fields: [
      {
        key: 'language',
        label: 'Runtime',
        kind: 'select',
        options: ['javascript', 'typescript', 'python', 'shell'],
      },
      { key: 'timeoutMs', label: 'Timeout (ms, max 30000)', kind: 'number' },
      { key: 'manualCode', label: 'Manual Paste Fallback (if unwired)', kind: 'textarea', placeholder: 'Paste code here to run it in the sandbox...' },
    ],
    defaultFields: { language: 'javascript', timeoutMs: 10000, manualCode: '' },
  },

  codeForge: {
    type: 'codeForge',
    label: 'Code Forge (Writer)',
    category: 'execution',
    accent: 'emerald',
    craftTip: 'Writes code from a spec. In Offline mode it hands you a scaffold with the contract filled in and the bodies left to you - which is often faster than prompting.',
    inputs: [
      { id: 'in-spec', label: 'Spec / Task', type: 'NOTE', multiple: true },
      { id: 'in-canon', label: 'Repo Context', type: 'CANON', multiple: true },
      { id: 'in-code', label: 'Existing Code', type: 'CODE', multiple: true },
    ],
    outputs: [{ id: 'out-code', label: 'Generated Code', type: 'CODE' }],
    fields: [
      {
        key: 'language',
        label: 'Language',
        kind: 'select',
        options: ['typescript', 'javascript', 'python', 'rust', 'go', 'bash', 'sql'],
      },
      { key: 'task', label: 'What to Build', kind: 'textarea', placeholder: 'Function, module or fix. Be specific about inputs and outputs...' },
      { key: 'constraints', label: 'Constraints', kind: 'textarea' },
      { key: 'offlineScaffold', label: 'Manual Code (Zero-AI Mode)', kind: 'textarea', placeholder: 'Write the code here when running offline...' },
    ],
    defaultFields: {
      language: 'typescript',
      task: '',
      constraints: 'No new dependencies unless required. Handle errors explicitly. No TODOs left behind.',
      offlineScaffold: '',
    },
    supportsModelOverride: true,
  },

  codeAudit: {
    type: 'codeAudit',
    label: 'Code Auditor (Zero-AI)',
    category: 'execution',
    accent: 'emerald',
    craftTip: '100% deterministic. Caught: hard-coded secrets, eval, shell injection, swallowed exceptions, unwraps, TODOs, debug prints, 160-char lines. No model, no cost, identical answer every run.',
    inputs: [{ id: 'in-code', label: 'Code', type: 'CODE', multiple: true }],
    outputs: [
      { id: 'out-audit', label: 'Review Report', type: 'AUDIT' },
      { id: 'out-code', label: 'Pass-Through Code', type: 'CODE' },
    ],
    fields: [
      {
        key: 'language',
        label: 'Language',
        kind: 'select',
        options: ['typescript', 'javascript', 'python', 'rust', 'go', 'bash', 'sql', 'unknown'],
      },
      { key: 'blockOnWarnings', label: 'Also Block On Warnings', kind: 'select', options: ['no', 'yes'] },
      { key: 'manualCode', label: 'Manual Paste Fallback (if unwired)', kind: 'textarea', placeholder: 'Paste code here to review it locally...' },
    ],
    defaultFields: { language: 'typescript', blockOnWarnings: 'no', manualCode: '' },
  },

  hostileAuditor: {
    type: 'hostileAuditor',
    label: 'Craft Coach / Hostile Auditor',
    category: 'execution',
    accent: 'orange',
    craftTip: 'In Apprentice mode this gives friendly coaching; in Architect mode it turns into a ruthless anti-slop line editor. Route it to a DIFFERENT model than the Drafter!',
    inputs: [
      { id: 'in-prose', label: 'Draft Prose', type: 'PROSE' },
      { id: 'in-canon', label: 'Canon to Check', type: 'CANON', multiple: true },
      { id: 'in-voice', label: 'Voice Rules', type: 'VOICE', multiple: true },
    ],
    outputs: [{ id: 'out-audit', label: 'Audit Redlines', type: 'AUDIT' }],
    fields: [
      { key: 'focus', label: 'Audit Priority', kind: 'text', placeholder: 'Canon contradictions, pacing drag, clichés' },
    ],
    defaultFields: { focus: 'Voice discipline, sensory grounding, zero AI crutches' },
    supportsModelOverride: true,
  },

  surgicalRewriter: {
    type: 'surgicalRewriter',
    label: 'Surgical Rewriter',
    category: 'execution',
    accent: 'sky',
    craftTip: 'Applies redlines from the Slop Gate or Auditor while strictly protecting any sentences you locked with [[LOCK]]...[[/LOCK]].',
    inputs: [
      { id: 'in-prose', label: 'Draft Prose', type: 'PROSE' },
      { id: 'in-audit', label: 'Audit Redlines', type: 'AUDIT', multiple: true },
      { id: 'in-voice', label: 'Voice DNA', type: 'VOICE', multiple: true },
    ],
    outputs: [{ id: 'out-prose', label: 'Polished Prose', type: 'PROSE' }],
    fields: [
      { key: 'strictness', label: 'Rewrite Restraint', kind: 'select', options: ['Surgical (Minimal)', 'Tighten Cadence', 'Full Voice Overhaul'] },
    ],
    defaultFields: { strictness: 'Surgical (Minimal)' },
    supportsModelOverride: true,
  },

  whatIfSplitter: {
    type: 'whatIfSplitter',
    label: 'Branching "What-If" Splitter',
    category: 'execution',
    accent: 'amber',
    craftTip: 'Test two completely different story directions or choices side-by-side without losing your original branch.',
    inputs: [
      { id: 'in-beat', label: 'Base Beat', type: 'BEAT' },
      { id: 'in-canon', label: 'Canon', type: 'CANON', multiple: true },
    ],
    outputs: [
      { id: 'out-branch-a', label: 'Branch A', type: 'BEAT' },
      { id: 'out-branch-b', label: 'Branch B', type: 'BEAT' },
    ],
    fields: [
      { key: 'branchALabel', label: 'Branch A Name', kind: 'text', placeholder: 'Escalation' },
      { key: 'branchATwist', label: 'Branch A Twist', kind: 'textarea', placeholder: 'What if they confront the watcher?' },
      { key: 'branchBLabel', label: 'Branch B Name', kind: 'text', placeholder: 'Subversion' },
      { key: 'branchBTwist', label: 'Branch B Twist', kind: 'textarea', placeholder: 'What if they flood the lock instead?' },
      { key: 'autoGenerateBranches', label: 'Expand Branches with AI', kind: 'checkbox' },
    ],
    defaultFields: { branchALabel: 'Branch A', branchATwist: '', branchBLabel: 'Branch B', branchBTwist: '', autoGenerateBranches: false },
    supportsModelOverride: true,
  },

  manuscriptStudio: {
    type: 'manuscriptStudio',
    label: 'Manuscript & Telemetry Studio',
    category: 'output',
    accent: 'slate',
    craftTip: 'Your final desk. Open Zen Focus Editor to polish by hand, lock favorite lines, hear it Read Aloud, or export to Markdown/Fountain.',
    inputs: [{ id: 'in-prose', label: 'Finished Prose', type: 'PROSE', multiple: true }],
    outputs: [{ id: 'out-payload', label: 'Export Payload', type: 'PAYLOAD' }],
    fields: [
      { key: 'title', label: 'Chapter / Document Title', kind: 'text', placeholder: 'Chapter 1: The Dry Lock' },
      { key: 'author', label: 'Author Name', kind: 'text', placeholder: 'Author' },
      { key: 'manualDraft', label: 'Manual Workspace (if unwired)', kind: 'textarea', placeholder: 'Or open Zen Focus Editor...' },
    ],
    defaultFields: { title: 'Untitled Chapter', author: '', manualDraft: '' },
  },

  universalWebhook: {
    type: 'universalWebhook',
    label: 'External App & ComfyUI Bridge',
    category: 'output',
    accent: 'slate',
    craftTip: '100% Zero-AI capable. Pipe prompts, panels, or finished chapters straight to local ComfyUI (127.0.0.1:8188), Automatic1111/Forge, Notion, Discord, OBS, Home Assistant, n8n, or any REST API - CORS-free on Desktop.',
    inputs: [{ id: 'in-payload', label: 'Prompt / Payload', type: 'PAYLOAD', multiple: true }],
    outputs: [{ id: 'out-payload', label: 'Response', type: 'PAYLOAD' }],
    fields: [
      {
        key: 'servicePreset',
        label: 'External App Preset',
        kind: 'select',
        options: [
          'ComfyUI Local (127.0.0.1:8188)',
          'Automatic1111 / Forge (127.0.0.1:7860)',
          'Discord / Slack Webhook',
          'Notion Page',
          'WordPress Draft',
          'n8n / Zapier / Make',
          'ElevenLabs TTS',
          'Home Assistant / Local REST',
          'Custom REST',
        ],
      },
      { key: 'method', label: 'HTTP Method', kind: 'select', options: ['POST', 'PUT', 'GET'] },
      { key: 'url', label: 'Endpoint URL', kind: 'text', placeholder: 'http://127.0.0.1:8188/prompt' },
      { key: 'headersJson', label: 'Headers (JSON)', kind: 'textarea', placeholder: '{"Content-Type": "application/json"}' },
      { key: 'bodyTemplate', label: 'Body Template ({{INPUT}} injects wired text)', kind: 'textarea', placeholder: '{"prompt": {...}}' },
      { key: 'dryRun', label: 'Safe Dry Run (Preview payload without sending)', kind: 'checkbox' },
    ],
    defaultFields: {
      servicePreset: 'ComfyUI Local (127.0.0.1:8188)',
      method: 'POST',
      url: 'http://127.0.0.1:8188/prompt',
      headersJson: '{"Content-Type": "application/json"}',
      bodyTemplate:
        '{"prompt":{"3":{"class_type":"KSampler","inputs":{"seed":42,"steps":25,"cfg":7,"sampler_name":"euler","scheduler":"normal","denoise":1,"model":["4",0],"positive":["6",0],"negative":["7",0],"latent_image":["5",0]}},"4":{"class_type":"CheckpointLoaderSimple","inputs":{"ckpt_name":"sd_xl_base_1.0.safetensors"}},"5":{"class_type":"EmptyLatentImage","inputs":{"width":1024,"height":1024,"batch_size":1}},"6":{"class_type":"CLIPTextEncode","inputs":{"text":"{{INPUT}}","clip":["4",1]}},"7":{"class_type":"CLIPTextEncode","inputs":{"text":"blurry, watermark, lowres","clip":["4",1]}},"8":{"class_type":"VAEDecode","inputs":{"samples":["3",0],"vae":["4",2]}},"9":{"class_type":"SaveImage","inputs":{"filename_prefix":"Graphite","images":["8",0]}}}}',
      dryRun: true,
    },
  },

  chatArchitect: {
    type: 'chatArchitect',
    label: 'AI Chat Architect',
    category: 'execution',
    accent: 'sky',
    craftTip: 'Chat directly inside the canvas. Ask to build a world, character, story, or D&D session and it spawns & wires the exact nodes while guiding your next steps and learning your style.',
    inputs: [
      { id: 'in-canon', label: 'Canon', type: 'CANON', multiple: true },
      { id: 'in-voice', label: 'Voice', type: 'VOICE', multiple: true },
      { id: 'in-negative', label: 'Blacklist', type: 'NEGATIVE', multiple: true },
      { id: 'in-beat', label: 'Beats', type: 'BEAT', multiple: true },
      { id: 'in-prose', label: 'Prose', type: 'PROSE', multiple: true },
      { id: 'in-audit', label: 'Audit', type: 'AUDIT', multiple: true },
    ],
    outputs: [
      { id: 'out-canon', label: 'Canon Brief', type: 'CANON' },
      { id: 'out-beat', label: 'Guided Beats', type: 'BEAT' },
      { id: 'out-prose', label: 'Draft / Reply', type: 'PROSE' },
      { id: 'out-payload', label: 'Chat Payload', type: 'PAYLOAD' },
    ],
    fields: [
      {
        key: 'activeSkill',
        label: 'Active Craft Skill',
        kind: 'select',
        options: [
          'auto',
          'worldbuilding-architect',
          'character-forge',
          'story-architect',
          'anti-slop-editor',
          'dnd-session-master',
          'comic-script-director',
          'nonfiction-strategist',
        ],
      },
      { key: 'autoSpawnNodes', label: 'Auto-populate & wire nodes from chat', kind: 'checkbox' },
      { key: 'learnMemory', label: 'Learn user style & preferences (Hermes memory)', kind: 'checkbox' },
    ],
    defaultFields: {
      activeSkill: 'auto',
      autoSpawnNodes: true,
      learnMemory: true,
    },
    supportsModelOverride: true,
  },

  memoryBank: {
    type: 'memoryBank',
    label: 'Memory Bank (Reusable)',
    category: 'context',
    accent: 'purple',
    craftTip: 'External long-term memory for local and cloud models. Click Absorb Context to compress long chats/drafts into compact bullets, save to your library, and reuse across chapters or new boards.',
    inputs: [
      { id: 'in-prose', label: 'Draft / Chat', type: 'PROSE', multiple: true },
      { id: 'in-canon', label: 'Canon', type: 'CANON', multiple: true },
      { id: 'in-beat', label: 'Beats', type: 'BEAT', multiple: true },
    ],
    outputs: [
      { id: 'out-canon', label: 'Memory Canon', type: 'CANON' },
      { id: 'out-voice', label: 'Memory Style', type: 'VOICE' },
    ],
    fields: [
      { key: 'bankName', label: 'Memory Bank Name', kind: 'text', placeholder: 'e.g. Series Bible - Book 1' },
      { key: 'rollingSummary', label: 'Rolling Summary', kind: 'textarea', placeholder: 'Compact summary of decisions, plot, or argument so far...' },
      { key: 'lockedFacts', label: 'Locked Facts & Entities', kind: 'textarea', placeholder: '- Key names, dates, rules, numbers that must never drift...' },
      { key: 'styleDirectives', label: 'Style & Voice Anchors', kind: 'textarea', placeholder: '- Terse declarative prose, sensory grounding...' },
      { key: 'openThreads', label: 'Open Threads & Next Beats', kind: 'textarea', placeholder: '- Unresolved hooks or next sections to write...' },
      { key: 'autoAbsorb', label: 'Auto-absorb after pipeline & chat runs (zero-AI)', kind: 'checkbox' },
    ],
    defaultFields: {
      bankName: 'Project Memory Bank',
      rollingSummary: '',
      lockedFacts: '',
      styleDirectives: '',
      openThreads: '',
      autoAbsorb: true,
    },
  },

  importedDraft: {
    type: 'importedDraft',
    label: 'Existing Draft / Document Import',
    category: 'context',
    accent: 'sky',
    craftTip: 'Port existing work (.md, .docx, .txt, .pdf, .fountain) onto the canvas and wire it straight into Slop Gate, Hostile Auditor, Surgical Rewriter, or Chat Architect.',
    inputs: [],
    outputs: [
      { id: 'out-prose', label: 'Draft Prose', type: 'PROSE' },
      { id: 'out-canon', label: 'Draft Context', type: 'CANON' },
    ],
    fields: [
      { key: 'title', label: 'Document / Chapter Title', kind: 'text', placeholder: 'e.g. Chapter 4 Draft' },
      { key: 'sourceFile', label: 'Source File', kind: 'text', placeholder: 'chapter_04.docx' },
      {
        key: 'workType',
        label: 'Work Type',
        kind: 'select',
        options: ['Novel / Chapter', 'Essay / Article', 'Screenplay / Script', 'World Bible / Lore', 'Short Story', 'Other'],
      },
      { key: 'draftText', label: 'Imported Draft Text', kind: 'textarea', placeholder: 'Drop a .md, .docx, .txt, .pdf, or .fountain file or paste your existing draft here...' },
    ],
    defaultFields: {
      title: 'Imported Draft',
      sourceFile: '',
      workType: 'Novel / Chapter',
      draftText: '',
    },
  },

  googleWorkspace: {
    type: 'googleWorkspace',
    label: 'Google Workspace (Drive / Docs / Gmail)',
    category: 'office',
    accent: 'sky',
    craftTip: 'Connect Google Drive, Docs, or Gmail via Desktop OAuth 2.0 PKCE (or load your Google client_secret.json). Use Dry Run to preview before sending.',
    inputs: [{ id: 'in-payload', label: 'Draft / Content', type: 'PAYLOAD', multiple: true }],
    outputs: [
      { id: 'out-canon', label: 'Google Content', type: 'CANON' },
      { id: 'out-payload', label: 'Response', type: 'PAYLOAD' },
    ],
    fields: [
      {
        key: 'service',
        label: 'Google Service',
        kind: 'select',
        options: ['Google Drive / Docs (Read)', 'Gmail (Search Inbox)', 'Gmail (Create Draft Reply)', 'Google Docs (Append Draft)'],
      },
      { key: 'targetId', label: 'Doc ID / Gmail Query / Recipient', kind: 'text', placeholder: 'e.g. from:client@firm.com OR Google Doc ID' },
      { key: 'subject', label: 'Subject (for Gmail Drafts)', kind: 'text', placeholder: 'Re: Contract Review' },
      { key: 'dryRun', label: 'Safe Dry Run (Preview API request without mutating)', kind: 'checkbox' },
    ],
    defaultFields: {
      service: 'Google Drive / Docs (Read)',
      targetId: '',
      subject: '',
      dryRun: true,
    },
  },

  emailClient: {
    type: 'emailClient',
    label: 'In-App Email Reader & Drafter',
    category: 'office',
    accent: 'indigo',
    craftTip: 'Read incoming email threads (via Google Connector or pasted .eml/thread) and draft sharp, policy-checked replies without sending accidentally.',
    inputs: [
      { id: 'in-canon', label: 'Thread / Context', type: 'CANON', multiple: true },
      { id: 'in-prose', label: 'Attached Draft / Brief', type: 'PROSE', multiple: true },
      { id: 'in-voice', label: 'Reply Voice', type: 'VOICE', multiple: true },
    ],
    outputs: [
      { id: 'out-prose', label: 'Draft Reply', type: 'PROSE' },
      { id: 'out-payload', label: 'Email Payload', type: 'PAYLOAD' },
    ],
    fields: [
      { key: 'sender', label: 'From / Counterparty', kind: 'text', placeholder: 'e.g. counsel@partner.com' },
      { key: 'subject', label: 'Subject Line', kind: 'text', placeholder: 'Re: Settlement Schedule & Q3 Invoice' },
      {
        key: 'tone',
        label: 'Reply Tone',
        kind: 'select',
        options: ['Concise Executive', 'Formal Legal', 'Warm Client', 'Firm Escalation'],
      },
      { key: 'incomingThread', label: 'Incoming Email Thread', kind: 'textarea', placeholder: 'Paste email thread or connect Google Workspace / Gmail node...' },
      { key: 'replyObjective', label: 'Key Points to Cover', kind: 'textarea', placeholder: 'Confirm receipt, flag Clause 4.2 discrepancy, propose Tuesday 10:00...' },
    ],
    defaultFields: {
      sender: '',
      subject: '',
      tone: 'Concise Executive',
      incomingThread: '',
      replyObjective: '',
    },
    supportsModelOverride: true,
  },

  pageRender: {
    type: 'pageRender',
    label: 'Page Render (Obscura)',
    category: 'office',
    accent: 'sky',
    craftTip: 'A real JS engine, not a tag stripper. Use it for pages that only exist after JavaScript runs, or when you need a rendered PNG as dated evidence. Falls back to the plain fetcher for static HTML when Obscura is not installed.',
    inputs: [],
    outputs: [
      { id: 'out-canon', label: 'Rendered Page', type: 'CANON' },
      { id: 'out-audit', label: 'Render Report', type: 'AUDIT' },
    ],
    fields: [
      { key: 'url', label: 'Web URL', kind: 'text', placeholder: 'https://example.org/statute-or-article' },
      {
        key: 'mode',
        label: 'Mode',
        kind: 'select',
        options: ['text', 'markdown', 'html', 'links', 'eval', 'screenshot'],
      },
      { key: 'expr', label: 'Eval Expression (eval mode)', kind: 'text', placeholder: "document.querySelector('h1').innerText" },
      { key: 'waitMs', label: 'Settle Wait (ms, max 20000)', kind: 'number' },
    ],
    defaultFields: { url: 'https://example.com', mode: 'text', expr: '', waitMs: 0 },
  },

  sculptOp: {
    type: 'sculptOp',
    label: 'Sculpt Ops (OxyBrush)',
    category: 'office',
    accent: 'emerald',
    craftTip: 'Headless mesh surgery via oxybrush-cli: remesh, decimate, LOD, split. It reports the triangle count before AND after, so a decimate that barely cut (leaf cards resist collapsing) is flagged instead of passing quietly.',
    inputs: [],
    outputs: [
      { id: 'out-canon', label: 'Op Report', type: 'AUDIT' },
      { id: 'out-payload', label: 'Output Paths', type: 'PAYLOAD' },
    ],
    fields: [
      {
        key: 'op',
        label: 'Operation',
        kind: 'select',
        options: ['info', 'remesh', 'decimate', 'lod', 'split', 'convert'],
      },
      { key: 'input', label: 'Input Mesh (absolute path)', kind: 'text', placeholder: '/mnt/y/Blender Assets/03_Plants/oak.obj' },
      { key: 'output', label: 'Output Path or Prefix', kind: 'text', placeholder: '/mnt/y/Blender Assets/03_Plants/oak_lod' },
      { key: 'resolution', label: 'Remesh Resolution (8-1024)', kind: 'number' },
      { key: 'keep', label: 'Decimate Keep % (1-100)', kind: 'number' },
      { key: 'triangles', label: 'Decimate Target Triangles', kind: 'number' },
      { key: 'levels', label: 'LOD Levels (1-8)', kind: 'number' },
      { key: 'format', label: 'Output Format', kind: 'select', options: ['glb', 'obj', 'ply'] },
    ],
    defaultFields: {
      op: 'info',
      input: '',
      output: '',
      resolution: 128,
      keep: 50,
      triangles: 0,
      levels: 3,
      format: 'glb',
    },
  },

  assetVault: {
    type: 'assetVault',
    label: 'File to Vault',
    category: 'output',
    accent: 'amber',
    craftTip: 'Files produced assets into the Blender vault at /mnt/y by licence tier. It never overwrites a folder (a collision becomes -2), never copies identical bytes twice, writes SOURCE.txt beside the files, and appends to 00_INDEX/ASSETS.jsonl so the ledger cannot drift from reality.',
    inputs: [{ id: 'in-payload', label: 'Output Paths', type: 'PAYLOAD', multiple: true }],
    outputs: [
      { id: 'out-audit', label: 'Filing Report', type: 'AUDIT' },
      { id: 'out-payload', label: 'Filed Paths', type: 'PAYLOAD' },
    ],
    fields: [
      {
        key: 'category',
        label: 'Licence Tier',
        kind: 'select',
        options: ['auto', '01', '02', '03', '04', '05', '06', '07', '08'],
      },
      { key: 'name', label: 'Asset Name', kind: 'text', placeholder: 'Oak LOD Set' },
      { key: 'source', label: 'Source / Tool', kind: 'text', placeholder: 'TreeGen Studio, OxyBrush' },
      { key: 'licence', label: 'Licence', kind: 'text', placeholder: 'own / CC0 / per-EULA / unspecified' },
      { key: 'tags', label: 'Tags (comma separated)', kind: 'text', placeholder: 'tree, vegetation, lod' },
      { key: 'note', label: 'Note', kind: 'textarea' },
      { key: 'manualPaths', label: 'Paths to File (one per line, if unwired)', kind: 'textarea', placeholder: '/mnt/y/Blender Assets/08_Unsorted_Inbox/oak/oak.glb' },
    ],
    defaultFields: {
      category: 'auto',
      name: '',
      source: 'Graphite Studio',
      licence: 'unspecified',
      tags: '',
      note: '',
      manualPaths: '',
    },
  },

  webBrowser: {
    type: 'webBrowser',
    label: 'Web Browser & Page Reader',
    category: 'office',
    accent: 'sky',
    craftTip: 'Browse live pages inside the node and fetch clean readable text (CORS-free on Desktop) straight into Canon, Legal Cross-Reference, or Chat Architect.',
    inputs: [],
    outputs: [
      { id: 'out-canon', label: 'Page Text', type: 'CANON' },
      { id: 'out-prose', label: 'Article Prose', type: 'PROSE' },
    ],
    fields: [
      { key: 'url', label: 'Web URL', kind: 'text', placeholder: 'https://example.org/statute-or-article' },
      { key: 'showLivePreview', label: 'Show Embedded Live Browser Frame', kind: 'checkbox' },
      { key: 'capturedNotes', label: 'Captured Page Extract / Notes', kind: 'textarea', placeholder: 'Click Fetch Page or paste excerpt...' },
    ],
    defaultFields: {
      url: 'https://en.wikipedia.org/wiki/Contract',
      showLivePreview: false,
      capturedNotes: '',
    },
  },

  officeDoc: {
    type: 'officeDoc',
    label: 'Word / Office Document (.docx)',
    category: 'office',
    accent: 'emerald',
    craftTip: 'Open, edit, and export standard Word (.docx) briefs, contracts, memos, and reports directly from the canvas.',
    inputs: [{ id: 'in-prose', label: 'Document Content', type: 'PROSE', multiple: true }],
    outputs: [
      { id: 'out-prose', label: 'Document Prose', type: 'PROSE' },
      { id: 'out-canon', label: 'Document Reference', type: 'CANON' },
      { id: 'out-payload', label: 'Export Payload', type: 'PAYLOAD' },
    ],
    fields: [
      { key: 'docTitle', label: 'Document Title', kind: 'text', placeholder: 'e.g. Master Services Agreement' },
      { key: 'docType', label: 'Document Kind', kind: 'select', options: ['Legal Brief / Memo', 'Contract / SOW', 'Executive Report', 'Academic Paper', 'Personal Letter'] },
      { key: 'bodyText', label: 'Document Body', kind: 'textarea', placeholder: 'Load a .docx file or wire prose in...' },
    ],
    defaultFields: {
      docTitle: 'Untitled Office Document',
      docType: 'Executive Report',
      bodyText: '',
    },
  },

  spreadsheetGrid: {
    type: 'spreadsheetGrid',
    label: 'Spreadsheet / Ledger (CSV & Excel)',
    category: 'office',
    accent: 'emerald',
    craftTip: 'Edit CSV/Excel tables for payroll, budgets, invoices, or ledgers. Computes automatic deterministic column sums and averages before feeding downstream reports.',
    inputs: [{ id: 'in-canon', label: 'Upstream Data', type: 'CANON', multiple: true }],
    outputs: [
      { id: 'out-canon', label: 'Ledger Summary', type: 'CANON' },
      { id: 'out-payload', label: 'CSV / Table Data', type: 'PAYLOAD' },
    ],
    fields: [
      { key: 'sheetName', label: 'Sheet / Ledger Name', kind: 'text', placeholder: 'e.g. Monthly Payroll Ledger' },
      { key: 'csvData', label: 'CSV / Table Rows (Header on Row 1)', kind: 'textarea', placeholder: 'Employee,Department,Hours,Rate,Total\nM. Nkosi,Ops,160,45,7200' },
    ],
    defaultFields: {
      sheetName: 'Ledger Sheet',
      csvData: 'Item,Category,Amount\nHosting,Infrastructure,420\nPayroll,Operations,18500\nAudit Reserve,Compliance,2400',
    },
  },

  databaseQuery: {
    type: 'databaseQuery',
    label: 'SQLite / Local Database Query',
    category: 'office',
    accent: 'purple',
    craftTip: 'Query a local SQLite (.db/.sqlite) database read-only on Desktop or filter inline JSON records to ground financial, legal, or operational pipelines in exact facts.',
    inputs: [{ id: 'in-canon', label: 'Parameters / Context', type: 'CANON', multiple: true }],
    outputs: [
      { id: 'out-canon', label: 'Query Results', type: 'CANON' },
      { id: 'out-payload', label: 'JSON Rows', type: 'PAYLOAD' },
    ],
    fields: [
      { key: 'dbPath', label: 'Local SQLite Path (Desktop, optional)', kind: 'text', placeholder: '/path/to/ledger.sqlite' },
      { key: 'sqlQuery', label: 'Read-Only SQL Query', kind: 'textarea', placeholder: 'SELECT * FROM transactions LIMIT 25;' },
      { key: 'inlineJsonRows', label: 'Inline JSON Records (Offline / Web Fallback)', kind: 'textarea', placeholder: '[{"id": 1, "entity": "Acme Ltd", "balance": 12500}]' },
    ],
    defaultFields: {
      dbPath: '',
      sqlQuery: 'SELECT * FROM records LIMIT 25;',
      inlineJsonRows: '[{"id": 101, "account": "Operating Trust", "amount": 48200, "status": "reconciled"}]',
    },
  },

  legalCrossRef: {
    type: 'legalCrossRef',
    label: 'Legal / Financial Cross-Reference Auditor',
    category: 'execution',
    pack: 'legal',
    accent: 'orange',
    craftTip: 'Cross-references multiple wired documents, contracts, depositions, or ledgers to detect conflicting dates, mismatched amounts, and policy contradictions (works Zero-AI + AI).',
    inputs: [
      { id: 'in-prose', label: 'Primary Document', type: 'PROSE', multiple: true },
      { id: 'in-canon', label: 'Exhibits / Reference Docs', type: 'CANON', multiple: true },
    ],
    outputs: [
      { id: 'out-audit', label: 'Contradiction Report', type: 'AUDIT' },
      { id: 'out-canon', label: 'Verified Matrix', type: 'CANON' },
    ],
    fields: [
      {
        key: 'domain',
        label: 'Audit Domain',
        kind: 'select',
        options: ['Legal Discovery & Depositions', 'Contract & Clause Compliance', 'Payroll & Financial Reconciliation', 'Academic Citation Check'],
      },
      { key: 'checklist', label: 'Mandatory Checks / Clauses', kind: 'textarea', placeholder: 'Dates, amounts, signatory names, liability caps, notice periods...' },
    ],
    defaultFields: {
      domain: 'Legal Discovery & Depositions',
      checklist: 'Check conflicting dates, mismatched monetary amounts, party names, and timeline gaps across all exhibits.',
    },
    supportsModelOverride: true,
  },

  stickyNote: {
    type: 'stickyNote',
    label: 'Sticky Note',
    category: 'office',
    accent: 'amber',
    craftTip: 'Freeform sticky note for reminders, scratch ideas, or editorial thoughts. You can attach its yellow Note wire to ANY node for visual organisation - it never affects or alters the connected node.',
    inputs: [{ id: 'in-note', label: 'Visual Pin', type: 'NOTE', multiple: true }],
    outputs: [{ id: 'out-note', label: 'Attach Note', type: 'NOTE' }],
    fields: [
      { key: 'noteColor', label: 'Note Colour', kind: 'select', options: ['Amber', 'Emerald', 'Sky', 'Rose', 'Slate'] },
      { key: 'body', label: 'Note Text', kind: 'textarea', placeholder: 'Jot reminders, scene thoughts, or to-dos... Click Full Screen for long notes.' },
    ],
    defaultFields: {
      noteColor: 'Amber',
      body: '',
    },
  },

  calendarNode: {
    type: 'calendarNode',
    label: 'Calendar & Schedule',
    category: 'office',
    accent: 'sky',
    craftTip: 'Fully functional offline & syncable calendar right on your canvas. Track chapter deadlines, writing sprints, and meetings, sync via .ics or Google Calendar, and optionally wire upcoming dates into downstream nodes.',
    inputs: [],
    outputs: [
      { id: 'out-canon', label: 'Schedule Brief', type: 'CANON' },
      { id: 'out-payload', label: 'Calendar Data', type: 'PAYLOAD' },
    ],
    fields: [
      { key: 'calendarTitle', label: 'Calendar Name', kind: 'text', placeholder: 'Writing & Production Schedule' },
      { key: 'horizonDays', label: 'Upcoming Days in Brief', kind: 'number' },
      { key: 'icsFeedUrl', label: 'Optional Sync URL (.ics / Google Calendar)', kind: 'text', placeholder: 'https://calendar.google.com/calendar/ical/.../basic.ics' },
    ],
    defaultFields: {
      calendarTitle: 'Studio Schedule',
      horizonDays: 30,
      icsFeedUrl: '',
    },
  },

  workTracker: {
    type: 'workTracker',
    label: 'Work & Billable Time Tracker',
    category: 'office',
    pack: 'pm',
    accent: 'emerald',
    craftTip: 'Built for attorneys, consultants, editors, and freelancers. Tracks billable minutes (6-min increments), hourly rate, per-page rate, and pages reviewed/drafted. Push logs straight to Calendar or wire into Invoice Generator.',
    inputs: [
      { id: 'in-prose', label: 'Work / Pages', type: 'PROSE', multiple: true },
      { id: 'in-canon', label: 'Matter / Docs', type: 'CANON', multiple: true },
    ],
    outputs: [
      { id: 'out-canon', label: 'Work Ledger', type: 'CANON' },
      { id: 'out-payload', label: 'Billing Data', type: 'PAYLOAD' },
    ],
    fields: [
      { key: 'clientName', label: 'Client / Matter Name', kind: 'text', placeholder: 'e.g. Acme Holdings - Matter #2026-041' },
      { key: 'billingRole', label: 'Timekeeper / Role', kind: 'text', placeholder: 'Senior Counsel / Lead Editor' },
      { key: 'currency', label: 'Currency Symbol', kind: 'text', placeholder: '$' },
      { key: 'hourlyRate', label: 'Hourly Rate', kind: 'number' },
      { key: 'perPageRate', label: 'Per-Page Rate (optional)', kind: 'number' },
      { key: 'minutesWorked', label: 'Minutes Worked (Starts at 0)', kind: 'number' },
      { key: 'pagesReviewed', label: 'Pages Reviewed / Created', kind: 'number' },
      { key: 'shiftLimitMinutes', label: 'Max Shift Cap (min, e.g. 480 = 8h)', kind: 'number' },
      { key: 'workSummary', label: 'Work Performed Summary', kind: 'textarea', placeholder: 'Drafted motion to compel, cross-referenced Exhibit B dates, reviewed 14 pages of discovery...' },
      { key: 'timeLogJson', label: 'Itemized Work Log (auto-updated)', kind: 'textarea', placeholder: '[]', architectOnly: true },
    ],
    defaultFields: {
      clientName: 'Client Matter #001',
      billingRole: 'Principal',
      currency: '$',
      hourlyRate: 350,
      perPageRate: 0,
      minutesWorked: 0,
      pagesReviewed: 0,
      shiftLimitMinutes: 480,
      timerState: 'idle',
      elapsedSeconds: 0,
      encryptedSeal: '',
      lockedAt: '',
      lockedBy: '',
      workSummary: '',
      timeLogJson: '[]',
    },
  },

  invoiceNode: {
    type: 'invoiceNode',
    label: 'Invoice & Billing Statement',
    category: 'office',
    pack: 'pm',
    accent: 'emerald',
    craftTip: 'Wire a Work Tracker or Spreadsheet Ledger into this node to generate a clean, itemized billable invoice with subtotal, tax, and due date. Export as Word (.docx), printable HTML/PDF, or pipe to Email/Messaging.',
    inputs: [
      { id: 'in-payload', label: 'Billing Data', type: 'PAYLOAD', multiple: true },
      { id: 'in-canon', label: 'Work / Matter', type: 'CANON', multiple: true },
    ],
    outputs: [
      { id: 'out-prose', label: 'Invoice Document', type: 'PROSE' },
      { id: 'out-canon', label: 'Invoice Summary', type: 'CANON' },
      { id: 'out-payload', label: 'Invoice Payload', type: 'PAYLOAD' },
    ],
    fields: [
      { key: 'invoiceNumber', label: 'Invoice Number', kind: 'text', placeholder: 'INV-2026-001' },
      { key: 'issuerName', label: 'Firm / Studio Name', kind: 'text', placeholder: 'Your Practice / Studio Name' },
      { key: 'clientName', label: 'Bill To (Client)', kind: 'text', placeholder: 'Client Name / Organisation' },
      { key: 'dueDate', label: 'Payment Due Date', kind: 'text', placeholder: 'Net 15 / 2026-01-15' },
      { key: 'currency', label: 'Currency', kind: 'text', placeholder: '$' },
      { key: 'taxRatePct', label: 'Tax / VAT %', kind: 'number' },
      { key: 'extraItemsCsv', label: 'Extra Line Items (Desc, Qty, UnitPrice)', kind: 'textarea', placeholder: 'Filing fee, 1, 120' },
      { key: 'paymentNotes', label: 'Payment Terms / Banking Ref', kind: 'textarea', placeholder: 'Wire / EFT / Card payable within 15 days.' },
    ],
    defaultFields: {
      invoiceNumber: 'INV-2026-001',
      issuerName: 'Graphite Practice Desk',
      clientName: '',
      dueDate: 'Net 15',
      currency: '$',
      taxRatePct: 0,
      extraItemsCsv: '',
      paymentNotes: 'Thank you for your business. Please reference the invoice number on payment.',
    },
  },

  messagingHub: {
    type: 'messagingHub',
    label: 'Messaging Hub (Multi-Platform)',
    category: 'office',
    accent: 'sky',
    craftTip: 'Send status updates, chapters, invoices, or alerts to Discord, Slack, Telegram, WhatsApp Cloud API, Microsoft Teams, Signal, Matrix, or Twilio SMS. Supports Safe Dry Run preview and Desktop CORS-free dispatch.',
    inputs: [
      { id: 'in-prose', label: 'Message Draft', type: 'PROSE', multiple: true },
      { id: 'in-canon', label: 'Context / Data', type: 'CANON', multiple: true },
      { id: 'in-payload', label: 'Payload', type: 'PAYLOAD', multiple: true },
    ],
    outputs: [
      { id: 'out-payload', label: 'Dispatch Receipt', type: 'PAYLOAD' },
      { id: 'out-prose', label: 'Formatted Message', type: 'PROSE' },
    ],
    fields: [
      {
        key: 'platform',
        label: 'Messaging Platform',
        kind: 'select',
        options: [
          'Discord Webhook',
          'Slack Webhook',
          'Telegram Bot API',
          'WhatsApp Business Cloud API',
          'Microsoft Teams Webhook',
          'Signal (signal-cli REST)',
          'Matrix Room API',
          'Twilio SMS',
          'Custom Messaging Webhook',
        ],
      },
      { key: 'endpointUrl', label: 'Webhook / Bot API URL', kind: 'text', placeholder: 'https://discord.com/api/webhooks/...' },
      { key: 'recipientOrChannel', label: 'Channel / Chat ID / To Phone', kind: 'text', placeholder: 'e.g. #editorial-desk or +15551234567' },
      { key: 'senderNumber', label: 'From Phone (Twilio SMS optional)', kind: 'text', placeholder: '+15559876543' },
      { key: 'authTokenRef', label: 'Secret Key Name (via OS Keyring, NEVER raw token)', kind: 'text', placeholder: 'e.g. slack_bot_token or twilio_sid_token' },
      { key: 'messageTemplate', label: 'Message Body ({{INPUT}} injects wired text)', kind: 'textarea', placeholder: '{{INPUT}}' },
      { key: 'dryRun', label: 'Safe Dry Run (Preview payload without sending)', kind: 'checkbox' },
    ],
    defaultFields: {
      platform: 'Discord Webhook',
      endpointUrl: '',
      recipientOrChannel: '#general',
      senderNumber: '',
      authTokenRef: '',
      messageTemplate: '{{INPUT}}',
      dryRun: true,
    },
  },

  // =========================================================================
  // PRO CREATOR PACK (4 Nodes)
  // =========================================================================
  batchChapterRunner: {
    type: 'batchChapterRunner',
    label: 'Batch Manuscript Runner',
    category: 'execution',
    pack: 'pro',
    accent: 'indigo',
    craftTip: 'Audit 10-60 chapters in one click. Runs Zero-AI Slop Gate and Craft Diagnostics across every # Chapter section and outputs a ranked telemetry table + CSV.',
    inputs: [
      { id: 'in-prose', label: 'Full Manuscript / Chapters', type: 'PROSE', multiple: true },
      { id: 'in-negative', label: 'Extra Blacklist', type: 'NEGATIVE', multiple: true },
    ],
    outputs: [
      { id: 'out-audit', label: 'Batch Telemetry Report', type: 'AUDIT' },
      { id: 'out-payload', label: 'CSV Metrics', type: 'PAYLOAD' },
    ],
    fields: [
      { key: 'maxAllowedScore', label: 'Max Slop Threshold (0-100)', kind: 'number', placeholder: '22' },
      { key: 'manualManuscript', label: 'Manual Multi-Chapter Input (if unwired)', kind: 'textarea', placeholder: '# Chapter 1\n...\n\n# Chapter 2\n...' },
    ],
    defaultFields: { maxAllowedScore: 22, manualManuscript: '' },
  },

  bookStyleTransposer: {
    type: 'bookStyleTransposer',
    label: 'Book Style Transposer',
    category: 'execution',
    pack: 'pro',
    accent: 'indigo',
    craftTip:
      'Rewrites a single chapter or an entire multi-chapter book into another author’s format while locking plot events, characters, and world canon. Runs rolling continuity across chapters and verifies plot-entity retention + anti-caricature rules deterministically.',
    inputs: [
      { id: 'in-prose', label: 'Source Book / Chapters', type: 'PROSE', multiple: true },
      { id: 'in-voice', label: 'Author Style Blueprint', type: 'VOICE', multiple: true },
      { id: 'in-canon', label: 'Locked World / Plot Bible', type: 'CANON', multiple: true },
      { id: 'in-negative', label: 'Anti-Caricature / Blacklist', type: 'NEGATIVE', multiple: true },
    ],
    outputs: [
      { id: 'out-prose', label: 'Transposed Book', type: 'PROSE' },
      { id: 'out-audit', label: 'Plot-Fidelity & Voice Report', type: 'AUDIT' },
    ],
    fields: [
      { key: 'chapterRange', label: 'Chapter Range (e.g. all, 1-3, 2)', kind: 'text', placeholder: 'all' },
      { key: 'reformatChapters', label: 'Reformat Scene Breaks to Target Author', kind: 'select', options: ['yes', 'no'] },
      { key: 'minRetentionPct', label: 'Min Plot-Entity Retention (%)', kind: 'number', placeholder: '75' },
      { key: 'manualSourceBook', label: 'Manual Source Manuscript (if unwired)', kind: 'textarea', placeholder: '# Chapter 1\n...' },
    ],
    defaultFields: {
      chapterRange: 'all',
      reformatChapters: 'yes',
      minRetentionPct: 75,
      manualSourceBook: '',
    },
  },

  vectorVaultSearch: {
    type: 'vectorVaultSearch',
    label: 'Local Vector Vault Search',
    category: 'context',
    pack: 'pro',
    accent: 'emerald',
    craftTip: 'Semantic retrieval over long books, series bibles, and research archives. Works 100% offline via deterministic TF-IDF and upgrades with local Ollama nomic-embed-text when running.',
    inputs: [
      { id: 'in-canon', label: 'Lore / Research Corpus', type: 'CANON', multiple: true },
      { id: 'in-prose', label: 'Chapters / Drafts', type: 'PROSE', multiple: true },
    ],
    outputs: [
      { id: 'out-canon', label: 'Retrieved Passages', type: 'CANON' },
      { id: 'out-payload', label: 'JSON Hits', type: 'PAYLOAD' },
    ],
    fields: [
      { key: 'query', label: 'Semantic Search Query', kind: 'text', placeholder: 'e.g. Who holds the harbour lock key?' },
      { key: 'topK', label: 'Top Matches to Return', kind: 'number', placeholder: '5' },
      { key: 'inlineCorpus', label: 'Extra Indexed Notes (optional)', kind: 'textarea', placeholder: 'Paste background notes or wire Canon/Draft nodes...' },
    ],
    defaultFields: { query: '', topK: 5, inlineCorpus: '' },
  },

  modelArenaComparator: {
    type: 'modelArenaComparator',
    label: 'Model A/B Benchmark Arena',
    category: 'execution',
    pack: 'pro',
    accent: 'purple',
    craftTip: 'Compare 2-4 drafts or models head-to-head on the exact same brief. Deterministically ranks every candidate by Zero-AI Slop Gate score, Flesch-Kincaid grade, and em-dash discipline.',
    inputs: [
      { id: 'in-prose', label: 'Candidate Drafts', type: 'PROSE', multiple: true },
      { id: 'in-canon', label: 'Prompt / Rubric', type: 'CANON', multiple: true },
      { id: 'in-voice', label: 'Voice DNA Anchor', type: 'VOICE', multiple: true },
    ],
    outputs: [
      { id: 'out-audit', label: 'Ranked Scorecard', type: 'AUDIT' },
      { id: 'out-prose', label: 'Winning Draft', type: 'PROSE' },
    ],
    fields: [
      { key: 'threshold', label: 'Slop Gate Threshold', kind: 'number', placeholder: '20' },
      { key: 'candidateALabel', label: 'Candidate A Label', kind: 'text', placeholder: 'Model A (e.g. Frontier)' },
      { key: 'candidateADraft', label: 'Candidate A Text (if unwired)', kind: 'textarea', placeholder: 'Paste draft A...' },
      { key: 'candidateBLabel', label: 'Candidate B Label', kind: 'text', placeholder: 'Model B (e.g. Local GPU)' },
      { key: 'candidateBDraft', label: 'Candidate B Text (if unwired)', kind: 'textarea', placeholder: 'Paste draft B...' },
    ],
    defaultFields: { threshold: 20, candidateALabel: 'Candidate A', candidateADraft: '', candidateBLabel: 'Candidate B', candidateBDraft: '' },
  },

  epubTypesetter: {
    type: 'epubTypesetter',
    label: 'EPUB & Print Typesetter',
    category: 'output',
    pack: 'pro',
    accent: 'emerald',
    craftTip: '100% Zero-AI book compiler. Splits chapters on # headings, calculates print page count (~275w/page), builds EPUB 3 Table of Contents, and exports KDP-ready .epub files.',
    inputs: [
      { id: 'in-prose', label: 'Final Manuscript', type: 'PROSE', multiple: true },
      { id: 'in-canon', label: 'Front / Back Matter', type: 'CANON', multiple: true },
    ],
    outputs: [
      { id: 'out-prose', label: 'Typeset Summary & TOC', type: 'PROSE' },
      { id: 'out-payload', label: 'EPUB Metadata Payload', type: 'PAYLOAD' },
    ],
    fields: [
      { key: 'bookTitle', label: 'Book Title', kind: 'text', placeholder: 'e.g. The Salt Ledger' },
      { key: 'subtitle', label: 'Subtitle', kind: 'text', placeholder: 'Optional subtitle' },
      { key: 'author', label: 'Author Name', kind: 'text', placeholder: 'Author' },
      { key: 'language', label: 'Language Code', kind: 'text', placeholder: 'en' },
      { key: 'isbn', label: 'ISBN / Identifier (optional)', kind: 'text', placeholder: '978-...' },
      { key: 'manualManuscript', label: 'Manual Manuscript (if unwired)', kind: 'textarea', placeholder: '# Chapter 1\n...' },
    ],
    defaultFields: { bookTitle: 'Untitled Book', subtitle: '', author: 'Author', language: 'en', isbn: '', manualManuscript: '' },
  },

  // =========================================================================
  // LEGAL PRACTICE PACK (5 New Nodes -> 6 Total with legalCrossRef)
  // =========================================================================
  piiRedactionVault: {
    type: 'piiRedactionVault',
    label: 'Zero-AI PII & Privilege Redactor',
    category: 'execution',
    pack: 'legal',
    accent: 'rose',
    craftTip: '100% offline privacy shield. Strips SSNs, national IDs, emails, phones, bank/card numbers, and custom client names into reversible [CLIENT_01] tokens BEFORE any text touches a cloud LLM.',
    inputs: [
      { id: 'in-prose', label: 'Sensitive Text', type: 'PROSE', multiple: true },
      { id: 'in-canon', label: 'Client Files / Exhibits', type: 'CANON', multiple: true },
    ],
    outputs: [
      { id: 'out-prose', label: 'Redacted Safe Text', type: 'PROSE' },
      { id: 'out-payload', label: 'Offline Vault Map (JSON)', type: 'PAYLOAD' },
    ],
    fields: [
      { key: 'customNames', label: 'Privileged Names / Entities (comma or newline)', kind: 'textarea', placeholder: 'Jane Doe, Acme Holdings Pty Ltd, Judge Smith' },
      { key: 'manualText', label: 'Sensitive Text (if unwired)', kind: 'textarea', placeholder: 'Paste raw client memo or discovery excerpt...' },
    ],
    defaultFields: { customNames: '', manualText: '' },
  },

  contractPlaybookRedliner: {
    type: 'contractPlaybookRedliner',
    label: 'Contract Playbook & Redline Auditor',
    category: 'execution',
    pack: 'legal',
    accent: 'amber',
    craftTip: 'Audits NDAs, MSAs, vendor agreements, and commercial leases against 7 core commercial controls plus your firm playbook. Flags hostile traps (auto-renewal, unlimited liability, sole discretion) with fallback redlines.',
    inputs: [
      { id: 'in-prose', label: 'Incoming Contract', type: 'PROSE', multiple: true },
      { id: 'in-canon', label: 'Firm Playbook Rules', type: 'CANON', multiple: true },
    ],
    outputs: [
      { id: 'out-audit', label: 'Redline Risk Report', type: 'AUDIT' },
      { id: 'out-prose', label: 'Suggested Redlines', type: 'PROSE' },
    ],
    fields: [
      { key: 'contractType', label: 'Agreement Type', kind: 'select', options: ['Mutual NDA', 'Master Services Agreement (MSA)', 'Commercial Lease', 'SaaS Vendor Contract', 'Employment Agreement'] },
      { key: 'playbookRules', label: 'Custom Firm Playbook Rules (one per line)', kind: 'textarea', placeholder: 'POPIA / GDPR: Must include 72h breach notice\nJurisdiction: Home courts only' },
      { key: 'manualContract', label: 'Contract Text (if unwired)', kind: 'textarea', placeholder: 'Paste counterparty agreement...' },
    ],
    defaultFields: { contractType: 'Master Services Agreement (MSA)', playbookRules: '', manualContract: '' },
    supportsModelOverride: true,
  },

  factChronologyBuilder: {
    type: 'factChronologyBuilder',
    label: 'Litigation & Medical Chronology',
    category: 'execution',
    pack: 'legal',
    accent: 'sky',
    craftTip: 'Extracts dates, Bates page citations, actors, and medical/damages amounts from unstructured records into a chronologically sorted timeline ledger + CSV.',
    inputs: [
      { id: 'in-canon', label: 'Case Files / Medical Records', type: 'CANON', multiple: true },
      { id: 'in-prose', label: 'Notes / Transcripts', type: 'PROSE', multiple: true },
    ],
    outputs: [
      { id: 'out-prose', label: 'Chronology Table', type: 'PROSE' },
      { id: 'out-payload', label: 'Damages CSV', type: 'PAYLOAD' },
    ],
    fields: [
      { key: 'matterName', label: 'Matter / Case Name', kind: 'text', placeholder: 'e.g. Vance v. Harbour Logistics' },
      { key: 'currency', label: 'Currency Symbol', kind: 'select', options: ['$', 'R', '£', '€'] },
      { key: 'rawRecords', label: 'Unstructured Dated Records (if unwired)', kind: 'textarea', placeholder: '2026-01-14 EXH-001 Initial ER admission $4,250.00\n2026-01-03 EXH-004 Safety defect email sent...' },
    ],
    defaultFields: { matterName: 'Case Chronology', currency: '$', rawRecords: '' },
  },

  citationStatuteVerifier: {
    type: 'citationStatuteVerifier',
    label: 'Citation & Exhibit Pinpoint Gate',
    category: 'execution',
    pack: 'legal',
    accent: 'rose',
    craftTip: 'Fail-closed Zero-AI gate that verifies every Exhibit reference, Bates number, and dollar figure in your brief against wired Canon / Research File Lock exhibits so hallucinated citations never ship.',
    inputs: [
      { id: 'in-prose', label: 'Draft Brief / Memo', type: 'PROSE', multiple: true },
      { id: 'in-canon', label: 'Locked Exhibits & Sources', type: 'CANON', multiple: true },
    ],
    outputs: [
      { id: 'out-audit', label: 'Verification Report', type: 'AUDIT' },
      { id: 'out-prose', label: 'Verified Pass-Through', type: 'PROSE' },
    ],
    fields: [
      { key: 'manualDraft', label: 'Draft Text (if unwired)', kind: 'textarea', placeholder: 'Paste legal brief or investigative article...' },
      { key: 'manualSources', label: 'Locked Source Excerpts (if unwired)', kind: 'textarea', placeholder: 'Paste verified exhibit list / source figures...' },
    ],
    defaultFields: { manualDraft: '', manualSources: '' },
  },

  intakeDocumentAssembler: {
    type: 'intakeDocumentAssembler',
    label: 'Client Intake & Pleading Assembler',
    category: 'office',
    pack: 'legal',
    accent: 'amber',
    craftTip: 'Turns structured client intake notes (Client, Opposing Party, Date, Amount, Facts) into clean Engagement Letters, Formal Demand Letters, or Pleading Captions ready for .docx export.',
    inputs: [
      { id: 'in-canon', label: 'Intake Notes / Chronology', type: 'CANON', multiple: true },
      { id: 'in-prose', label: 'Supporting Facts', type: 'PROSE', multiple: true },
    ],
    outputs: [
      { id: 'out-prose', label: 'Assembled Legal Document', type: 'PROSE' },
      { id: 'out-payload', label: 'Matter Payload', type: 'PAYLOAD' },
    ],
    fields: [
      { key: 'templateKind', label: 'Document Template', kind: 'select', options: ['Formal Letter of Demand', 'Letter of Engagement', 'Civil Pleading / Complaint', 'Settlement Proposal'] },
      { key: 'jurisdiction', label: 'Court / Jurisdiction', kind: 'text', placeholder: 'e.g. High Court / Commercial Division' },
      { key: 'intakeFields', label: 'Intake Key-Value Notes', kind: 'textarea', placeholder: 'Client: ...\nOpposing Party: ...\nAmount: ...\nDate: ...\nFacts: ...' },
    ],
    defaultFields: { templateKind: 'Formal Letter of Demand', jurisdiction: 'Commercial Division', intakeFields: '' },
    supportsModelOverride: true,
  },

  // =========================================================================
  // PROJECT MANAGEMENT & OPERATIONS PACK (4 New Nodes -> 6 Total with Work/Invoice)
  // =========================================================================
  kanbanTaskBoard: {
    type: 'kanbanTaskBoard',
    label: 'Project Kanban & Sprint Board',
    category: 'office',
    pack: 'pm',
    accent: 'sky',
    craftTip: 'Track tasks (Task | Owner | Status | Hours | DueDate), measure sprint capacity, surface Blocked items, and push open deadlines straight into Studio Calendar.',
    inputs: [
      { id: 'in-canon', label: 'Scope / Action Items', type: 'CANON', multiple: true },
      { id: 'in-prose', label: 'Extracted Tasks', type: 'PROSE', multiple: true },
    ],
    outputs: [
      { id: 'out-prose', label: 'Sprint Board Summary', type: 'PROSE' },
      { id: 'out-payload', label: 'Calendar Events JSON', type: 'PAYLOAD' },
    ],
    fields: [
      { key: 'sprintName', label: 'Sprint / Project Name', kind: 'text', placeholder: 'e.g. Q2 Release Sprint 4' },
      { key: 'capacityHours', label: 'Team Capacity (Hours)', kind: 'number', placeholder: '40' },
      { key: 'tasksList', label: 'Tasks (Task | Owner | Status | Hours | YYYY-MM-DD)', kind: 'textarea', placeholder: 'API security audit | Alex | In Progress | 8 | 2026-05-05\nClient UAT sign-off | Sam | Blocked | 4 | 2026-05-08' },
    ],
    defaultFields: { sprintName: 'Current Sprint', capacityHours: 40, tasksList: '' },
  },

  raidRiskMatrix: {
    type: 'raidRiskMatrix',
    label: 'RAID Log & Risk Matrix',
    category: 'execution',
    pack: 'pm',
    accent: 'amber',
    craftTip: 'Tracks Risks, Assumptions, Issues, and Dependencies with deterministic Impact x Likelihood scoring (1-25) and automatic Critical (>= 15) escalation alerts.',
    inputs: [
      { id: 'in-canon', label: 'Project Context', type: 'CANON', multiple: true },
      { id: 'in-prose', label: 'Status / Audit Feed', type: 'PROSE', multiple: true },
    ],
    outputs: [
      { id: 'out-audit', label: 'Ranked RAID Matrix', type: 'AUDIT' },
      { id: 'out-prose', label: 'Executive Risk Summary', type: 'PROSE' },
    ],
    fields: [
      { key: 'projectName', label: 'Programme / Project Name', kind: 'text', placeholder: 'e.g. Core Platform Migration' },
      { key: 'raidEntries', label: 'Entries (Type | Title | Impact 1-5 | Likelihood 1-5 | Owner | Mitigation)', kind: 'textarea', placeholder: 'Risk | Vendor API rate limit | 5 | 4 | DevOps | Add local cache & backoff\nDependency | Legal MSA sign-off | 4 | 3 | Counsel | Escalate by Tuesday' },
    ],
    defaultFields: { projectName: 'Project Delivery', raidEntries: '' },
  },

  meetingMinutesExtractor: {
    type: 'meetingMinutesExtractor',
    label: 'Meeting Minutes -> Action Items',
    category: 'execution',
    pack: 'pm',
    accent: 'emerald',
    craftTip: 'Converts raw call notes or transcripts into structured Decisions, Action Items, Owners, and Due Dates wired straight into Kanban, Calendar, Email, or Slack/Teams.',
    inputs: [
      { id: 'in-prose', label: 'Transcript / Raw Notes', type: 'PROSE', multiple: true },
      { id: 'in-canon', label: 'Project Context', type: 'CANON', multiple: true },
    ],
    outputs: [
      { id: 'out-prose', label: 'Structured Minutes & Brief', type: 'PROSE' },
      { id: 'out-canon', label: 'Kanban Task Lines', type: 'CANON' },
    ],
    fields: [
      { key: 'meetingTitle', label: 'Meeting Title', kind: 'text', placeholder: 'e.g. Weekly Client Delivery Sync' },
      { key: 'rawTranscript', label: 'Transcript / Call Notes (if unwired)', kind: 'textarea', placeholder: 'DECISION: Freeze schema on Friday.\nACTION: @Maya will send revised SOW by 2026-05-12.\nAre security logs archived?' },
    ],
    defaultFields: { meetingTitle: 'Project Sync', rawTranscript: '' },
    supportsModelOverride: true,
  },

  sopApprovalGate: {
    type: 'sopApprovalGate',
    label: 'SOP & Compliance Sign-Off Gate',
    category: 'execution',
    pack: 'pm',
    accent: 'rose',
    craftTip: '100% deterministic compliance gate. Blocks downstream email, invoice, or webhook dispatch until every mandatory [x] SOP control is checked, stamping a tamper-evident audit digest.',
    inputs: [
      { id: 'in-prose', label: 'Deliverable to Gate', type: 'PROSE', multiple: true },
      { id: 'in-audit', label: 'Audit Reports', type: 'AUDIT', multiple: true },
    ],
    outputs: [
      { id: 'out-audit', label: 'Sign-Off Certificate', type: 'AUDIT' },
      { id: 'out-prose', label: 'Cleared Deliverable', type: 'PROSE' },
    ],
    fields: [
      { key: 'reviewerName', label: 'Approver / QA Signer', kind: 'text', placeholder: 'e.g. Lead Counsel / QA Manager' },
      { key: 'checklist', label: 'Mandatory Controls ([x] = Verified, [ ] = Blocking)', kind: 'textarea', placeholder: '[x] Source figures verified against ledger\n[x] PII redaction confirmed\n[ ] Final sign-off completed' },
    ],
    defaultFields: { reviewerName: 'Approver', checklist: '[x] Accuracy check passed\n[x] Formatting verified' },
  },
};

export const NODE_LIST: NodeDefinition[] = Object.values(NODE_REGISTRY);
