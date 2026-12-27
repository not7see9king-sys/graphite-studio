import type { NodeTypeId } from './types';

export interface BuiltInSkill {
  id: string;
  name: string;
  shortLabel: string;
  triggerKeywords: string[];
  recommendedNodes: NodeTypeId[];
  systemDirective: string;
  workflowStages: Array<{
    stage: string;
    nodeType: NodeTypeId;
    question: string;
    nextPrompt: string;
  }>;
}

export const BUILT_IN_SKILLS: BuiltInSkill[] = [
  {
    id: 'worldbuilding-architect',
    name: 'Worldbuilding Architect',
    shortLabel: 'Worldbuilding',
    triggerKeywords: ['world', 'setting', 'magic', 'kingdom', 'planet', 'city', 'lore', 'faction', 'realm', 'universe', 'empire'],
    recommendedNodes: ['worldSetting', 'loreHistory', 'faction', 'itemArtifact'],
    systemDirective:
      'Guide the author through grounded worldbuilding one concrete layer at a time: (1) physical laws & daily scarcity, (2) sensory textures, (3) official history vs hidden truth, (4) competing factions with real leverage and cracks, (5) costly artifacts/technology. Never dump generic fantasy clichés; ask 1-2 sharp questions that move the user to the next node.',
    workflowStages: [
      {
        stage: 'Core Laws & Sensory Anchors',
        nodeType: 'worldSetting',
        question: 'What is the one physical or social rule that governs daily life here, and what does the place smell or sound like?',
        nextPrompt: 'Add a Lore & History node with the official record vs hidden truth',
      },
      {
        stage: 'Deep History & Hidden Truth',
        nodeType: 'loreHistory',
        question: 'What historic catastrophe or founding lie do citizens tell versus what actually happened?',
        nextPrompt: 'Add a Faction node with real leverage and an internal crack',
      },
      {
        stage: 'Faction Politics & Leverage',
        nodeType: 'faction',
        question: 'Who controls the scarce resource or gate, and what internal rivalry threatens their grip?',
        nextPrompt: 'Add a Legendary Item / Artifact with a steep cost when used',
      },
      {
        stage: 'Artifact & System Cost',
        nodeType: 'itemArtifact',
        question: 'What physical object, tool, or relic embodies this world, and what does using it break or drain?',
        nextPrompt: 'Add a Deep Character who lives inside this world and wants something concrete',
      },
    ],
  },
  {
    id: 'character-forge',
    name: 'Deep Character Forge',
    shortLabel: 'Character',
    triggerKeywords: ['character', 'protagonist', 'villain', 'antagonist', 'hero', 'npc', 'cast', 'mentor'],
    recommendedNodes: ['deepCharacter', 'voiceRules', 'timelineState'],
    systemDirective:
      'Forge active, flawed characters with friction between Public Mask, Core Wound, Concrete Want, Hidden Need, speech cadence, and a physical tell. Guide the user step by step and populate/update Deep Character nodes.',
    workflowStages: [
      {
        stage: 'Mask vs Core Wound',
        nodeType: 'deepCharacter',
        question: 'How does this character want strangers to read them (Public Mask), and what past break are they hiding?',
        nextPrompt: 'Lock their speech cadence and POV rules in a Voice & POV node',
      },
      {
        stage: 'Voice & Speech Discipline',
        nodeType: 'voiceRules',
        question: 'How does their speech rhythm shift under stress - shorter sentences, evasive formality, or dry understatement?',
        nextPrompt: 'Add a Timeline & State node to track injuries, carried items, and secrets',
      },
    ],
  },
  {
    id: 'story-architect',
    name: 'Story & Scene Architect',
    shortLabel: 'Story / Chapter',
    triggerKeywords: ['story', 'novel', 'chapter', 'scene', 'plot', 'book', 'fiction', 'mystery', 'romance', 'horror', 'short story'],
    recommendedNodes: ['worldSetting', 'deepCharacter', 'beatSheet', 'voiceDna', 'aiSynthesizer', 'slopGate', 'manuscriptStudio'],
    systemDirective:
      'Help the writer build a complete anti-slop story pipeline: anchor the world and lead character, nail 4-6 physical beats, lock Voice DNA, draft with restraint, and run the Writing Standards Gate before polishing in Manuscript Studio.',
    workflowStages: [
      {
        stage: 'Premise & Scene Goal',
        nodeType: 'beatSheet',
        question: 'What concrete physical outcome does the protagonist want in this scene, and what blocks them on line one?',
        nextPrompt: 'Add Voice DNA + Anti-Slop Blacklist so the draft matches your rhythm',
      },
      {
        stage: 'Voice DNA & Anti-Slop Guardrails',
        nodeType: 'voiceDna',
        question: 'Paste 2-3 paragraphs of your own prose (or describe your preferred sentence rhythm) so we can anchor Voice DNA.',
        nextPrompt: 'Wire AI Synthesizer -> Writing Standards Gate -> Manuscript Studio to draft and audit',
      },
      {
        stage: 'Draft, Audit & Polish',
        nodeType: 'aiSynthesizer',
        question: 'Ready to run Queue Graph, inspect the Slop Gate score, and polish in Zen Focus Editor?',
        nextPrompt: 'Run Writing Standards Gate and open Zen Focus Editor',
      },
    ],
  },
  {
    id: 'anti-slop-editor',
    name: 'Anti-Slop Line Coach',
    shortLabel: 'Anti-Slop Audit',
    triggerKeywords: ['slop', 'edit', 'rewrite', 'polish', 'audit', 'critique', 'voice', 'cadence', 'prose', 'cliche'],
    recommendedNodes: ['voiceDna', 'antiSlopBlacklist', 'slopGate', 'hostileAuditor', 'surgicalRewriter', 'manuscriptStudio'],
    systemDirective:
      'Ruthlessly strip AI clichés, antithesis crutches ("not X, but Y"), rule-of-three padding, filter verbs ("felt/saw/heard"), and moralising wrap-up endings. Protect [[LOCK]]...[[/LOCK]] human sentences.',
    workflowStages: [
      {
        stage: 'Deterministic Slop Scan',
        nodeType: 'slopGate',
        question: 'Paste or wire your draft into the Writing Standards Gate to get an exact 0-100 structural score.',
        nextPrompt: 'Add a Hostile Auditor + Surgical Rewriter to apply surgical redlines',
      },
    ],
  },
  {
    id: 'dnd-session-master',
    name: 'D&D / TTRPG Session Master',
    shortLabel: 'D&D / TTRPG',
    triggerKeywords: ['dnd', 'd&d', 'ttrpg', 'campaign', 'dungeon', 'encounter', 'session', 'gm', 'dm', 'tabletop', 'rpg'],
    recommendedNodes: ['worldSetting', 'faction', 'dndEncounter', 'manuscriptStudio'],
    systemDirective:
      'Design table-ready RPG sessions using the Three-Clue Rule (Obvious, Social, Hidden) plus an active Escalation Clock and crisp read-aloud sensory hooks.',
    workflowStages: [
      {
        stage: 'Region & Threat Faction',
        nodeType: 'worldSetting',
        question: 'What party level/system are you running, and where does the session open?',
        nextPrompt: 'Populate a Three-Clue D&D Encounter node with an escalation clock',
      },
      {
        stage: 'Three-Clue Encounter',
        nodeType: 'dndEncounter',
        question: 'What core secret must the players uncover, and what escalates if they stall?',
        nextPrompt: 'Wire a GM Session Synthesizer and Table-Ready Manuscript Sheet',
      },
    ],
  },
  {
    id: 'comic-script-director',
    name: 'Comic Book Script Director',
    shortLabel: 'Comic Script',
    triggerKeywords: ['comic', 'manga', 'graphic novel', 'panel', 'issue', 'storyboard', 'comfyui'],
    recommendedNodes: ['deepCharacter', 'comicPageGuide', 'aiSynthesizer', 'manuscriptStudio', 'universalWebhook'],
    systemDirective:
      'Direct visual comic scripts: one clear physical action per panel, <= 22 words per dialogue balloon, strong page-turn hooks on odd pages, and clean art direction ready for ComfyUI.',
    workflowStages: [
      {
        stage: 'Page & Panel Breakdown',
        nodeType: 'comicPageGuide',
        question: 'What is the page-turn reveal on Panel 5, and what visual style/lighting defines the issue?',
        nextPrompt: 'Add a Comic Script Formatter and ComfyUI Art Prompt Bridge',
      },
    ],
  },
  {
    id: 'nonfiction-strategist',
    name: 'Non-Fiction & Essay Strategist',
    shortLabel: 'Non-Fiction',
    triggerKeywords: ['essay', 'article', 'blog', 'paper', 'academic', 'proposal', 'newsletter', 'youtube', 'script', 'docs', 'technical', 'nonfiction'],
    recommendedNodes: ['researchFileLock', 'voiceDna', 'beatSheet', 'aiSynthesizer', 'slopGate', 'manuscriptStudio'],
    systemDirective:
      'Structure sharp non-fiction: start on a concrete artifact or number (zero throat-clearing), state conventional wisdom, present primary-source evidence that breaks it, and end on concrete takeaways.',
    workflowStages: [
      {
        stage: 'Primary Evidence & Thesis',
        nodeType: 'researchFileLock',
        question: 'What surprising fact, failure, or primary source anchors your argument?',
        nextPrompt: 'Add a Non-Fiction Thesis & Proof Beat Sheet and Anti-Slop Gate',
      },
    ],
  },
  {
    id: 'legal-discovery',
    name: 'Legal & Discovery Analyst',
    shortLabel: 'Legal / Discovery',
    triggerKeywords: ['legal', 'contract', 'deposition', 'affidavit', 'exhibit', 'brief', 'discovery', 'litigation', 'statute', 'billable', 'clause', 'contradiction'],
    recommendedNodes: ['researchFileLock', 'legalCrossRef', 'workTracker', 'invoiceNode', 'manuscriptStudio'],
    systemDirective:
      'Operate as a disciplined legal analyst. Anchor every claim to exhibit numbers, dates, and exact figures. Flag timeline or clause contradictions immediately, keep billing notes tight, and never invent case citations.',
    workflowStages: [
      {
        stage: 'Primary Filing & Exhibit Lock',
        nodeType: 'researchFileLock',
        question: 'Which primary filing, contract, or deposition transcript is the baseline exhibit?',
        nextPrompt: 'Wire a Legal / Financial Cross-Ref Auditor to surface conflicting dates and figures',
      },
      {
        stage: 'Cross-Reference & Contradiction Matrix',
        nodeType: 'legalCrossRef',
        question: 'What opposing exhibits or billing records should be cross-checked against the baseline?',
        nextPrompt: 'Attach a Work & Billable Timer and Invoice Generator for client docket export',
      },
    ],
  },
  {
    id: 'academic-research',
    name: 'Academic & Thesis Researcher',
    shortLabel: 'Academic Research',
    triggerKeywords: ['thesis', 'dissertation', 'literature review', 'citation', 'peer review', 'methodology', 'journal', 'abstract', 'bibliography', 'research paper'],
    recommendedNodes: ['researchFileLock', 'webBrowser', 'beatSheet', 'voiceRules', 'slopGate', 'manuscriptStudio'],
    systemDirective:
      'Maintain rigorous academic precision: separate primary evidence from interpretation, state methodology limitations plainly, keep every claim grounded in locked sources, and strip vague journalistic hype.',
    workflowStages: [
      {
        stage: 'Source & Citation Lock',
        nodeType: 'researchFileLock',
        question: 'What core research question and verified primary sources define your literature scope?',
        nextPrompt: 'Build a structured Methods & Argument Beat Sheet wired to the Writing Standards Gate',
      },
    ],
  },
  {
    id: 'screenplay-director',
    name: 'Screenplay & Film Director',
    shortLabel: 'Screenplay / Film',
    triggerKeywords: ['screenplay', 'script', 'fountain', 'scene heading', 'int.', 'ext.', 'act two', 'dialogue', 'pilot', 'feature film', 'short film'],
    recommendedNodes: ['deepCharacter', 'beatSheet', 'voiceRules', 'aiSynthesizer', 'slopGate', 'manuscriptStudio'],
    systemDirective:
      'Write strictly playable visual action in present tense (no unfilmable internal monologues). Keep action blocks to 3 lines max, give every character a distinct spoken rhythm, and format cleanly for Fountain export.',
    workflowStages: [
      {
        stage: 'Visual Beat & Subtext',
        nodeType: 'beatSheet',
        question: 'Where does the scene enter late, what physical action starts on frame one, and what is the unspoken conflict?',
        nextPrompt: 'Lock character dialogue cadence and draft in Fountain-ready format',
      },
    ],
  },
  {
    id: 'copywriting-strategist',
    name: 'Copywriting & Launch Strategist',
    shortLabel: 'Copywriting / Launch',
    triggerKeywords: ['copywriting', 'landing page', 'sales page', 'product launch', 'pitch deck', 'headline', 'marketing', 'campaign copy', 'press release'],
    recommendedNodes: ['voiceDna', 'antiSlopBlacklist', 'beatSheet', 'aiSynthesizer', 'slopGate', 'manuscriptStudio'],
    systemDirective:
      'Write high-trust, concrete product copy. Lead with real buyer friction and measurable proof, ban hype clichés ("game-changer", "revolutionary", "elevate"), and end with one clear call to action.',
    workflowStages: [
      {
        stage: 'Proof & Anti-Hype Guardrails',
        nodeType: 'antiSlopBlacklist',
        question: 'Who is the skeptical buyer, what specific pain costs them time today, and what verifiable proof do you have?',
        nextPrompt: 'Wire Voice DNA and Beat Sheet to draft a hype-free launch page',
      },
    ],
  },
  {
    id: 'memoir-biographer',
    name: 'Memoir & Narrative Biographer',
    shortLabel: 'Memoir / Biography',
    triggerKeywords: ['memoir', 'biography', 'autobiography', 'oral history', 'family history', 'personal essay', 'life story', 'archive'],
    recommendedNodes: ['researchFileLock', 'timelineState', 'deepCharacter', 'voiceDna', 'memoryBank', 'manuscriptStudio'],
    systemDirective:
      'Preserve authentic human voice and verified dates. Anchor memories in tactile objects, places, and exact dialogue fragments without melodramatic hindsight lecturing.',
    workflowStages: [
      {
        stage: 'Chronology & Memory Anchors',
        nodeType: 'timelineState',
        question: 'What exact year, room, or physical object anchors this memory before we reconstruct the scene?',
        nextPrompt: 'Lock your natural cadence in Voice DNA and archive facts in a Memory Bank',
      },
    ],
  },
];

export function detectSkillForMessage(message: string, selectedSkill: string): BuiltInSkill {
  if (selectedSkill && selectedSkill !== 'auto') {
    const exact = BUILT_IN_SKILLS.find((s) => s.id === selectedSkill);
    if (exact) return exact;
  }
  const lower = message.toLowerCase();

  // Explicit format intent beats incidental words (e.g. "an essay on how AI will change the world" -> Non-Fiction, not Worldbuilding)
  const formatPriority: Array<{ regex: RegExp; skillId: string }> = [
    { regex: /\b(legal brief|deposition|affidavit|discovery|contract audit|contradiction matrix|litigation|billable)\b/, skillId: 'legal-discovery' },
    { regex: /\b(thesis|dissertation|literature review|peer review|research paper|bibliography)\b/, skillId: 'academic-research' },
    { regex: /\b(screenplay|fountain script|feature film|short film|tv pilot|film script)\b/, skillId: 'screenplay-director' },
    { regex: /\b(landing page|sales page|copywriting|product launch|pitch deck|press release)\b/, skillId: 'copywriting-strategist' },
    { regex: /\b(memoir|biography|autobiography|oral history|family history)\b/, skillId: 'memoir-biographer' },
    { regex: /\b(essay|article|blog post|academic paper|newsletter|whitepaper|non-?fiction|op-?ed)\b/, skillId: 'nonfiction-strategist' },
    { regex: /\b(d&d|dnd|ttrpg|dungeon|encounter|campaign session)\b/, skillId: 'dnd-session-master' },
    { regex: /\b(comic book|comic script|graphic novel|manga|panel layout)\b/, skillId: 'comic-script-director' },
    { regex: /\b(worldbuild|build a world|create a world|magic system|fictional world|fantasy world|sci-fi world)\b/, skillId: 'worldbuilding-architect' },
    { regex: /\b(forge a character|deep character|protagonist|antagonist)\b/, skillId: 'character-forge' },
  ];
  for (const rule of formatPriority) {
    if (rule.regex.test(lower)) {
      const hit = BUILT_IN_SKILLS.find((s) => s.id === rule.skillId);
      if (hit) return hit;
    }
  }

  let best: BuiltInSkill = BUILT_IN_SKILLS[2];
  let bestScore = 0;

  for (const skill of BUILT_IN_SKILLS) {
    let score = 0;
    for (const kw of skill.triggerKeywords) {
      if (lower.includes(kw)) score += kw.length > 4 ? 2 : 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = skill;
    }
  }
  return bestScore > 0 ? best : BUILT_IN_SKILLS[2]; // Default to Story Architect
}
