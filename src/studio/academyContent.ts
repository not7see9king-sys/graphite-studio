export interface AcademyLesson {
  id: string;
  title: string;
  level: 'Beginner' | 'Intermediate' | 'Pro';
  readTime: string;
  summary: string;
  rules: string[];
  beforeBad: string;
  afterGood: string;
}

export const ACADEMY_LESSONS: AcademyLesson[] = [
  {
    id: 'value-shift-scene-turn',
    title: '1. Scene Value-Turns (Why Scenes Stall)',
    level: 'Intermediate',
    readTime: '3 min',
    summary:
      'A scene is not a container for conversation; it is a ledger where one concrete variable flips sign from start to finish (safe -> cornered, trust -> suspicion, solvent -> exposed). If the final line leaves the protagonist in the same operational position as line one, cut the scene.',
    rules: [
      'Write the opening state and closing state in the Beat Sheet Goal field before drafting (e.g. "Has the invoice -> Realises the signature is forged").',
      'End the scene on the exact line the value flips. Delete the two paragraphs of aftermath reflection that follow it.',
      'Give the opposing character an incompatible concrete objective inside the same room - conflict dies when both speakers agree on the topic.',
    ],
    beforeBad:
      'Cole and Vera argued for twenty minutes about the missing shipment. Eventually Vera grew frustrated and left the office, leaving Cole worried about what the board would decide next week.',
    afterGood:
      'Vera laid the customs manifest face-up on Cole\'s desk. "Three pallets cleared Rotterdam on Tuesday. You billed us for seven." She did not wait for an answer; she took his building badge off the lanyard hook on her way out.',
  },
  {
    id: 'cadence-variance-math',
    title: '2. Sentence-Length Variance (Breaking Metronome Prose)',
    level: 'Intermediate',
    readTime: '3 min',
    summary:
      'Most LLM prose fails on rhythm before vocabulary: standard deviation of sentence length collapses to 3-4 words (every line sits between 14 and 19 words with a participial tail). Real human voice swings between 4-word declarative strikes and 28-word periodic clauses.',
    rules: [
      'Check your Voice DNA node: aim for a sentence-length standard deviation above 6.0 words and at least 18% short sentences (<= 7 words).',
      'Delete trailing "-ing" participial clauses ("walking quickly, checking his watch, wondering what lay ahead") - split them into two hard verbs.',
      'Place the heaviest noun or verb at the final syllable of the paragraph; never bury the reveal in the middle of a clause.',
    ],
    beforeBad:
      'The auditor reviewed the quarterly spreadsheets carefully, noticing several irregular wire transfers that seemed to originate from an unregistered holding company while the chief accountant watched quietly from the doorway.',
    afterGood:
      'Four wire transfers left the escrow account on the same Friday. Same beneficiary. Same unregistered Panama shelf company. From the doorway, the chief accountant did not look at the screen; he looked at the fire exit.',
  },
  {
    id: 'dialogue-subtext-economy',
    title: '3. Dialogue Subtext & Oblique Answers',
    level: 'Pro',
    readTime: '3 min',
    summary:
      'Weak dialogue answers every question directly ("Are you angry?" "Yes, because you lied."). Strong dialogue answers the question the speaker wishes had been asked, or redirects onto a physical object in the room.',
    rules: [
      'Delete "Well,", "Actually,", "Look,", and character names repeated inside two-person dialogue.',
      'Test every exchange by removing all dialogue tags and action beats: if you cannot tell who is speaking from syntax alone, their voices are identical.',
      'Let characters refuse to answer. A topic change is louder than an explanation.',
    ],
    beforeBad:
      '"Did you tell the magistrate about the ledger, Thomas?" "No, Sarah, I would never betray you after everything we have been through together."',
    afterGood:
      '"The magistrate knew the exact tare weight of the third crate." Thomas unscrewed his thermos and poured tea into the tin lid. "Customs weighs everything twice in November."',
  },
  {
    id: 'filter-verb-surgery',
    title: '4. Surgical Filter-Verb Removal',
    level: 'Beginner',
    readTime: '2 min',
    summary:
      'Perception verbs (saw, heard, felt, noticed, realised, wondered) insert a camera operator between the reader and the event. In close POV, everything on the page is already filtered through the character - stating "she noticed" wastes two beats and dampens impact.',
    rules: [
      'Run the Zero-AI Slop Gate at threshold <= 20 to highlight filter verbs and hedges in Zen Editor Craft X-Ray.',
      'Convert "He heard the latch click" -> "The brass latch clicked."',
      'Keep a perception verb ONLY when the act of perceiving is itself the plot point (e.g. a deaf character reading lips, or a witness testifying in court).',
    ],
    beforeBad:
      'Nadia noticed that the seal on the archive box had been broken, and she immediately felt a wave of dread as she realised someone had read the deposition.',
    afterGood:
      'The red wax seal on Box 14 lay cracked in two clean halves. Inside, the deposition sat upside down, tab-side left.',
  },
  {
    id: 'nonfiction-evidence-chain',
    title: '5. Non-Fiction & Essay Evidence Chains',
    level: 'Intermediate',
    readTime: '3 min',
    summary:
      'Analytical essays die in throat-clearing introductions ("Since the dawn of technology..."). Open on a specific dated artefact, pair one quantitative metric with one named case, and state the counter-argument at full strength before refuting it.',
    rules: [
      'Delete the entire first paragraph of any first draft and test whether paragraph two is a sharper opening. Nine times out of ten it is.',
      'Lock every citation, date, and figure inside a Canon / Research File Lock node before running AI Synthesizer so numbers cannot drift.',
      'Ban unearned transitions ("Moreover", "Furthermore", "In today\'s fast-paced landscape"). Let claim B follow causally from evidence A.',
    ],
    beforeBad:
      'In today\'s rapidly evolving AI landscape, automation is transforming knowledge work in unprecedented ways, raising important questions about quality and accountability.',
    afterGood:
      'In 2023, MIT measured 453 professionals completing writing tasks 40% faster with GPT-3.5. Reviewers rated the prose 18% higher - and never checked whether a single claim inside it was true.',
  },
  {
    id: 'legal-contradiction-protocol',
    title: '6. Legal & Financial Cross-Reference Discipline',
    level: 'Pro',
    readTime: '3 min',
    summary:
      'Never ask a single prompt to "check if this contract looks okay". Split primary documents and exhibits across separate wired nodes with Bates prefixes so every contradiction cites exact source lines, dates, and dollar figures.',
    rules: [
      'Wire the primary affidavit or contract into `in-prose` and every bank ledger, notice log, or exhibit into `in-canon` of the Legal Cross-Reference Auditor.',
      'Verify deterministic date and currency mismatches first (Zero-AI pass), then run an Architect-mode Hostile Auditor on a second model.',
      'Keep Gmail and Webhook outputs in Safe Dry Run until a human signs off on every cited clause.',
    ],
    beforeBad:
      'The affidavit appears to contain a couple of potential inconsistencies with the financial records that should probably be reviewed further.',
    afterGood:
      'BATES PRIM-0001 states transfer #4409 ($42,500) cleared on 14 March 2025 with no notice before 22 March. BATES EXH-0001 records wire #4409 at $48,000 on 16 March and defect notice logged 19 March 09:14 UTC (variance: +$5,500; 3-day notice conflict).',
  },
  {
    id: 'multi-model-adversarial-loop',
    title: '7. Multi-Model Drafting & Adversarial Auditing',
    level: 'Pro',
    readTime: '3 min',
    summary:
      'A model reviewing its own prose shares the same statistical blind spots that produced the clichés. Use Architect Mode to separate generation, deterministic gating, and hostile critique across distinct models.',
    rules: [
      'Draft on a high-voice creative model (e.g. Gemma 3 Abliterated, Wayfarer-2, Cydonia, or Claude Sonnet).',
      'Pass through the Zero-AI Slop Gate first to eliminate cheap mechanical patterns at zero token cost.',
      'Run Hostile Auditor on a cold analytical model (e.g. Qwen3-30B-A3B, GPT-4.1, or DeepSeek-R1) and wrap your favourite human lines in [[LOCK]]...[[/LOCK]] before Surgical Rewriter runs.',
    ],
    beforeBad:
      'Prompting one model: "Write Chapter 3 and make sure it is really good with no clichés."',
    afterGood:
      'Wayfarer-2 (draft) -> Zero-AI Slop Gate (score <= 20) -> Qwen3-30B-A3B Hostile Auditor (bulleted redlines) -> [[LOCK]] protected Surgical Rewriter -> Auto-absorbed Memory Bank.',
  },
  {
    id: 'ttrpg-live-clock-pacing',
    title: '8. TTRPG Live Table: Clocks, Consequences & Three Clues',
    level: 'Beginner',
    readTime: '2 min',
    summary:
      'A tabletop session stalls when progress hides behind a single failed dice roll. Replace binary pass/fail gates with three redundant clues and a visible 4-segment Escalation Clock that ticks whenever the party hesitates.',
    rules: [
      'Load Preset #33 (D&D Live Dungeon Master Table) so your World, Faction, Encounter, Party State Delta, and Campaign Memory Bank stay live beside the DM Console.',
      'Give every clue three independent vectors: Physical (in plain sight), Social (an NPC contradiction), and Forensic (rewarding inspection).',
      'When a player fails a roll, advance the room clock instead of saying "you find nothing".',
    ],
    beforeBad:
      'Roll DC 18 Investigation. You got 14? You do not find the secret ledger. What do you do next?',
    afterGood:
      'You find the ledger wedged behind the cistern pipe - and your crowbar rings against iron. Down the tunnel, lantern light swings toward the grate. Clock ticks to 2/4.',
  },
];
