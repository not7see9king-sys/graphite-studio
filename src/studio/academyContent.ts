export interface DummiesNodeGuideEntry {
  number: number;
  nodeType: string;
  label: string;
  column: string;
  purpose: string;
  connectTo: string;
  stoneAge: string;
}

export const DUMMIES_NODE_GUIDE: DummiesNodeGuideEntry[] = [
  { number: 1, nodeType: 'worldSetting', label: 'World Setting', column: 'Col 1 (Far Left)', purpose: 'Locks physical laws, sensory anchors, and tone.', connectTo: 'Canon -> AI Synthesizer, Chat Architect, Hostile Auditor, Memory Bank.', stoneAge: 'Three-ring World Bible binder propped beside a typewriter.' },
  { number: 2, nodeType: 'deepCharacter', label: 'Deep Character', column: 'Col 1 (Far Left)', purpose: 'Stores Public Mask, Core Wound, Want vs Need, and speech tics.', connectTo: 'Character Canon -> AI Synthesizer, Chat Architect, Hostile Auditor.', stoneAge: 'Stack of 4x6 ruled character index cards taped to the wall.' },
  { number: 3, nodeType: 'loreHistory', label: 'Lore & History', column: 'Col 1 (Far Left)', purpose: 'Separates the Official Record from the Hidden Truth and fallout.', connectTo: 'Lore Canon -> AI Synthesizer, Chat Architect, Legal Cross-Ref.', stoneAge: 'Highlighted library photocopies with margin contradiction notes.' },
  { number: 4, nodeType: 'itemArtifact', label: 'Item / Artifact', column: 'Col 1 (Far Left)', purpose: 'Tracks material weight, function, and real cost/limitation of using an object.', connectTo: 'Item Canon -> AI Synthesizer, Chat Architect.', stoneAge: 'Prop sheets and sketch cards kept for continuity.' },
  { number: 5, nodeType: 'faction', label: 'Faction / Organization', column: 'Col 1 (Far Left)', purpose: 'Maps an institution by agenda, real leverage, and internal crack.', connectTo: 'Faction Canon -> AI Synthesizer, Chat Architect.', stoneAge: 'Org-chart pencilled on butcher paper with red leverage arrows.' },
  { number: 6, nodeType: 'timelineState', label: 'Timeline & State Delta', column: 'Col 1 (Far Left)', purpose: 'Tracks exact clock time, injuries, inventory, and who knows what.', connectTo: 'Continuity State -> AI Synthesizer, Hostile Auditor.', stoneAge: 'Wall calendar with colour-coded pushpins and yarn.' },
  { number: 7, nodeType: 'researchFileLock', label: 'Canon / Research File Lock', column: 'Col 1 (Far Left)', purpose: 'Locks verified quotes, dates, and local .md/.txt files as ground truth.', connectTo: 'Locked Source -> AI Synthesizer, Chat Architect, Legal Cross-Ref.', stoneAge: 'Heavy folder of stamped archival printouts on the left desk corner.' },
  { number: 8, nodeType: 'memoryBank', label: 'Memory Bank (Reusable)', column: 'Col 1-2 (Left)', purpose: 'External long-term memory with Auto-Absorb and cross-project save/load.', connectTo: 'Inputs: Prose/Canon/Beats; Outputs: Memory Canon & Style -> Drafter/Chat.', stoneAge: 'Spiral running-summary notebook updated at the end of every writing day.' },
  { number: 9, nodeType: 'importedDraft', label: 'Existing Draft / Document Import', column: 'Col 1 (Far Left)', purpose: 'Loads existing .md, .docx, .txt, .pdf, or .fountain work into the pipeline.', connectTo: 'Draft Prose -> Slop Gate, Hostile Auditor, Surgical Rewriter, Chat.', stoneAge: 'Printing out a rough draft on paper and grabbing a fresh red pencil.' },
  { number: 10, nodeType: 'voiceDna', label: 'Voice DNA (Few-Shot Anchor)', column: 'Col 1-2 (Left)', purpose: 'Measures your real sentence length, cadence variance, and rhythm locally.', connectTo: 'Voice DNA -> AI Synthesizer, Slop Gate, Hostile Auditor, Surgical Rewriter.', stoneAge: 'Reading two pages of your best published essay aloud before drafting.' },
  { number: 11, nodeType: 'voiceRules', label: 'Voice & POV Rules', column: 'Col 1-2 (Left)', purpose: 'Explicitly locks POV, tense, and sentence discipline.', connectTo: 'Voice Rules -> AI Synthesizer, Hostile Auditor, Surgical Rewriter, Email.', stoneAge: 'Printed House Style Sheet propped on a desk bookstand.' },
  { number: 12, nodeType: 'antiSlopBlacklist', label: 'Anti-Slop Blacklist', column: 'Col 1-2 (Left)', purpose: 'Forbids specific clichés, AI crutches, and tired phrasing.', connectTo: 'Blacklist -> AI Synthesizer AND Zero-AI Slop Gate.', stoneAge: 'Handwritten "Killed Words" sheet taped to a newsroom wall.' },
  { number: 13, nodeType: 'beatSheet', label: 'Beat Sheet / Outline', column: 'Col 2 (Left-Mid)', purpose: 'Lists thesis/goal and 4-8 ordered, concrete scene beats.', connectTo: 'Scene Beats -> AI Synthesizer, What-If Splitter, Chat Architect.', stoneAge: 'Numbered index cards pinned in order across a corkboard.' },
  { number: 14, nodeType: 'dndEncounter', label: 'D&D / TTRPG Encounter', column: 'Col 2 (Left-Mid)', purpose: 'Three-Clue Rule encounter sheet with Escalation Clock and sensory hook.', connectTo: 'Encounter Spec -> AI Synthesizer, Chat Architect.', stoneAge: 'Graph-paper dungeon map and hand-ruled DM prep binder.' },
  { number: 15, nodeType: 'comicPageGuide', label: 'Comic Page & Panel Guide', column: 'Col 2 (Left-Mid)', purpose: 'Breaks a page into 4-6 panels with camera framing, lighting, and dialogue.', connectTo: 'Panel Spec -> AI Synthesizer -> Manuscript -> ComfyUI Bridge.', stoneAge: 'Pencilled thumbnail storyboards beside a two-column comic script.' },
  { number: 16, nodeType: 'chatArchitect', label: 'AI Chat Architect', column: 'Centre-Left', purpose: 'Interactive partner that asks craft questions, spawns/wires nodes, and learns your style.', connectTo: 'Inputs: any Canon/Voice/Beats/Prose/Audit; Outputs: Draft/Canon/Beats/Payload.', stoneAge: 'Sitting across a table with a seasoned developmental editor sketching cards.' },
  { number: 17, nodeType: 'aiSynthesizer', label: 'AI Synthesizer (Drafter)', column: 'Col 3 (Centre)', purpose: 'Compiles wired Canon, Voice, Blacklist, and Beats into a unified draft (or Zero-AI brief).', connectTo: 'Draft Prose -> Slop Gate, Hostile Auditor, Surgical Rewriter, Manuscript.', stoneAge: 'Typing the first draft with research, outline, and style sheet spread around.' },
  { number: 18, nodeType: 'slopGate', label: 'Zero-AI Slop Gate', column: 'Col 4 (Centre-Right)', purpose: '100% deterministic offline scorer (0-100) catching clichés, crutches, and filter verbs.', connectTo: 'Redline Report -> Surgical Rewriter; Pass-Through Prose -> Manuscript.', stoneAge: 'Four coloured highlighters marking clichés, filters, and long lines on paper.' },
  { number: 19, nodeType: 'hostileAuditor', label: 'Craft Coach / Hostile Auditor', column: 'Col 4 (Centre-Right)', purpose: 'Editorial critic checking draft against Canon and Voice (can use a different model).', connectTo: 'Audit Redlines -> Surgical Rewriter or Chat Architect.', stoneAge: 'Mailing your draft to a ruthless line editor for red-ink margin notes.' },
  { number: 20, nodeType: 'surgicalRewriter', label: 'Surgical Rewriter', column: 'Col 5 (Right-Mid)', purpose: 'Applies ONLY flagged fixes while preserving [[LOCK]]...[[/LOCK]] human lines.', connectTo: 'Polished Prose -> Manuscript Studio or a second Slop Gate check.', stoneAge: 'Scissors, tape, and pencil surgery on circled lines of a galley proof.' },
  { number: 21, nodeType: 'whatIfSplitter', label: 'Branching "What-If" Splitter', column: 'Col 2-3', purpose: 'Splits one Beat Sheet into Branch A and Branch B to test alternate angles safely.', connectTo: 'Branch A -> Synthesizer A; Branch B -> Synthesizer B.', stoneAge: 'Two manila folders labelled "Ending A" and "Ending B".' },
  { number: 22, nodeType: 'legalCrossRef', label: 'Legal / Financial Cross-Ref Auditor', column: 'Col 4 (Centre-Right)', purpose: 'Finds conflicting dates, dollar figures, and clause contradictions across exhibits.', connectTo: 'Inputs: Primary Doc + Exhibits; Outputs: Contradiction Report & Matrix.', stoneAge: 'Six banker\'s boxes of exhibits across a conference table with yellow legal pads.' },
  { number: 23, nodeType: 'googleWorkspace', label: 'Google Workspace (Drive/Docs/Gmail)', column: 'Col 1 or Far Right', purpose: 'Reads Drive/Docs/Gmail threads or saves drafts back with Safe Dry Run.', connectTo: 'Google Content -> Synthesizer/Email/Legal; Manuscript Payload -> Docs/Gmail.', stoneAge: 'Walking to the office filing room and outgoing mailroom.' },
  { number: 24, nodeType: 'emailClient', label: 'In-App Email Reader & Drafter', column: 'Col 3 (Centre)', purpose: 'Reads email threads and drafts tone-calibrated replies safely without auto-sending.', connectTo: 'Draft Reply -> Slop Gate / Manuscript; Email Payload -> Google Workspace.', stoneAge: 'Dictating a formal business letter and checking tone twice before signing.' },
  { number: 25, nodeType: 'webBrowser', label: 'Web Browser & Page Reader', column: 'Col 1 (Far Left)', purpose: 'Embeds live web/YouTube/Spotify or extracts clean article text directly into canvas.', connectTo: 'Page Text -> Synthesizer / Legal Cross-Ref / Chat; Article -> Slop Gate.', stoneAge: 'Driving to the public library and transcribing reference quotes onto cards.' },
  { number: 26, nodeType: 'officeDoc', label: 'Word / Office Document (.docx)', column: 'Col 1 or Far Right', purpose: 'Imports, edits, and exports native Microsoft Word (.docx) briefs and reports.', connectTo: 'Inputs: Prose; Outputs: Document Prose, Reference Canon, Export Payload.', stoneAge: 'Retyping a clean manuscript onto cotton bond paper for formal submission.' },
  { number: 27, nodeType: 'spreadsheetGrid', label: 'Spreadsheet / Financial Ledger', column: 'Col 1 (Far Left)', purpose: 'Imports/exports .xlsx/.csv with deterministic SUM/average calculations.', connectTo: 'Ledger Summary -> Synthesizer/Legal; CSV/Table -> Invoice or Webhook.', stoneAge: 'Green columnar accounting pads and a desktop paper-tape adding machine.' },
  { number: 28, nodeType: 'databaseQuery', label: 'SQLite / Local Database Query', column: 'Col 1 (Far Left)', purpose: 'Runs safe read-only SQL queries on local .sqlite/.db files or inline JSON.', connectTo: 'Query Results -> Synthesizer/Legal; JSON Rows -> Webhook.', stoneAge: 'Flipping through a physical card catalogue or microfiche archive.' },
  { number: 29, nodeType: 'stickyNote', label: 'Sticky Note', column: 'Anywhere', purpose: 'Visual freeform note with full-screen editor and colour coding; never alters AI prompts.', connectTo: 'Attach Note (NOTE) -> visually pin to ANY node on the canvas.', stoneAge: 'Yellow Post-it note stuck onto the corner of a manuscript page.' },
  { number: 30, nodeType: 'calendarNode', label: 'Calendar & Schedule', column: 'Col 1 or Top-Right Clock', purpose: 'Offline-first functional calendar synced with top-bar clock and .ics / Google feeds.', connectTo: 'Standalone, or wire Schedule Brief -> Chat / Synthesizer / Email.', stoneAge: 'Desk blotter wall calendar with deadlines circled in red ink.' },
  { number: 31, nodeType: 'manuscriptStudio', label: 'Manuscript & Telemetry Studio', column: 'Far Right', purpose: 'Final reading desk with Zen Editor, Craft X-Ray, Read Aloud, and Save & Next chapter.', connectTo: 'Inputs: Finished Prose; Outputs: Export Payload -> Webhook / Google.', stoneAge: 'Quiet mahogany desk for reading final galley proofs aloud before print.' },
  { number: 32, nodeType: 'universalWebhook', label: 'External App & ComfyUI Bridge', column: 'Far Right', purpose: 'Dispatches prompts/payloads to local ComfyUI, Discord, Notion, n8n, or REST APIs.', connectTo: 'Inputs: Prompt / Payload; Outputs: Response Payload.', stoneAge: 'Courier service, illustrator\'s studio, and printing press dispatch.' },
  { number: 33, nodeType: 'workTracker', label: 'Work & Billable Timer', column: 'Right-Mid', purpose: 'Zero-start red-glow billable timer with Pause/Resume, Shift Cap, and AES-256 user lock.', connectTo: 'Inputs: Work/Draft Prose; Outputs: Billing Export -> Invoice + Push to Calendar.', stoneAge: 'Brass mechanical desk stopwatch and notarised leather time-docket book.' },
  { number: 34, nodeType: 'invoiceNode', label: 'Invoice & Billing Generator', column: 'Far Right', purpose: 'Generates itemised .docx/HTML invoices with persistent firm profile & auto-increment #.', connectTo: 'Inputs: Work/Ledger Payload + Client Canon; Outputs: Invoice Prose & Payload.', stoneAge: 'Pre-numbered carbon-copy invoice pad filled out by hand each month.' },
  { number: 35, nodeType: 'messagingHub', label: 'Multi-Platform Messaging Hub', column: 'Far Right', purpose: 'Sends messages to Slack, Discord, Telegram, WhatsApp, Twilio SMS, Teams via Keychain.', connectTo: 'Inputs: Message Prose / Payload / Context; Outputs: Delivery Receipt.', stoneAge: 'Office switchboard, telegram runner, and fax machine by the outbox.' },
  { number: 36, nodeType: 'batchChapterRunner', label: 'Batch Manuscript Runner (Pro)', column: 'Col 4 (Centre-Right)', purpose: 'Audits 10-60 chapters in one click via Zero-AI Slop Gate & Craft Diagnostics, exporting CSV.', connectTo: 'Inputs: Full Manuscript + Blacklist; Outputs: Batch Report + CSV.', stoneAge: 'Stacking every chapter printout into a red-pen weekend marathon.' },
  { number: 37, nodeType: 'vectorVaultSearch', label: 'Local Vector Vault Search (Pro)', column: 'Col 1-2 (Left)', purpose: 'Retrieves exact canon passages across large series/archives offline via local TF-IDF / embeddings.', connectTo: 'Inputs: Lore / Drafts; Outputs: Retrieved Passages -> Drafter / Chat.', stoneAge: 'Flipping through ten tabbed ring-binders looking for one detail.' },
  { number: 38, nodeType: 'modelArenaComparator', label: 'Model A/B Benchmark Arena (Pro)', column: 'Col 4 (Centre-Right)', purpose: 'Scores 2-4 candidate drafts or models side-by-side via Slop Gate, FK Grade, and em-dash counts.', connectTo: 'Inputs: Candidate Drafts; Outputs: Ranked Scorecard + Winning Draft.', stoneAge: 'Pinning two competing drafts side-by-side on a corkboard.' },
  { number: 39, nodeType: 'epubTypesetter', label: 'EPUB & Print Typesetter (Pro)', column: 'Far Right', purpose: '100% Zero-AI compiler exporting KDP-ready EPUB 3 (.epub) with TOC and print page count.', connectTo: 'Inputs: Final Manuscript + Front/Back Matter; Outputs: .epub download.', stoneAge: 'Lead-type compositor laying out chapter folios and page signatures.' },
  { number: 40, nodeType: 'piiRedactionVault', label: 'Zero-AI PII & Privilege Redactor (Legal)', column: 'Col 2 (Privacy Gate)', purpose: '100% offline regex + custom entity redaction producing reversible [CLIENT_01] tokens before AI.', connectTo: 'Inputs: Sensitive Files; Outputs: Redacted Safe Text + Offline Vault Map.', stoneAge: 'Black grease-pencil redacting client names on photocopied exhibits.' },
  { number: 41, nodeType: 'contractPlaybookRedliner', label: 'Contract Playbook & Redline Auditor (Legal)', column: 'Col 4 (Centre-Right)', purpose: 'Checks contracts against 7 commercial controls + firm playbook and flags hostile traps.', connectTo: 'Inputs: Incoming Contract + Firm Playbook; Outputs: Risk Report + Redlines.', stoneAge: 'Partner marking up a third-party lease beside a printed firm clause book.' },
  { number: 42, nodeType: 'factChronologyBuilder', label: 'Litigation & Medical Chronology (Legal)', column: 'Col 3-4 (Centre)', purpose: 'Sorts dated records, Bates tags, and medical/damages totals into a clean chronological ledger.', connectTo: 'Inputs: Case Files / Medical Records; Outputs: Chronology Table + CSV.', stoneAge: 'Paralegal cutting dates onto ruled yellow legal pads across a war room.' },
  { number: 43, nodeType: 'citationStatuteVerifier', label: 'Citation & Exhibit Pinpoint Gate (Legal)', column: 'Col 4 (Fail-Closed Gate)', purpose: 'Zero-AI gate blocking any draft whose Exhibit IDs or dollar figures fail to match locked sources.', connectTo: 'Inputs: Draft Brief + Locked Exhibits; Outputs: Verification Gate + Pass-Through.', stoneAge: 'Cite-checking clerk matching every footnote by hand against bound reporters.' },
  { number: 44, nodeType: 'intakeDocumentAssembler', label: 'Client Intake & Pleading Assembler (Legal)', column: 'Col 3 (Centre)', purpose: 'Turns structured client intake notes into Engagement Letters, Demand Letters, or Pleadings.', connectTo: 'Inputs: Intake Notes / Chronology; Outputs: Assembled Legal Document -> .docx.', stoneAge: 'Retyping standard firm forms from a steel filing cabinet template binder.' },
  { number: 45, nodeType: 'kanbanTaskBoard', label: 'Project Kanban & Sprint Board (PM)', column: 'Col 2-3 (Centre)', purpose: 'Tracks tasks, owners, statuses, blockers, and sprint load; pushes deadlines straight to Calendar.', connectTo: 'Inputs: Action Items / Scope; Outputs: Sprint Summary + Calendar JSON.', stoneAge: 'Whiteboard columns of sticky notes tracked at Monday morning standup.' },
  { number: 46, nodeType: 'raidRiskMatrix', label: 'RAID Log & Risk Matrix (PM)', column: 'Col 4 (Centre-Right)', purpose: 'Scores Risks, Assumptions, Issues, and Dependencies (Impact x Likelihood) with Critical alerts.', connectTo: 'Inputs: Project Context; Outputs: Ranked RAID Matrix + Executive Summary.', stoneAge: 'Red/amber/green risk ledger kept in a programme manager\'s binder.' },
  { number: 47, nodeType: 'meetingMinutesExtractor', label: 'Meeting Minutes -> Action Items (PM)', column: 'Col 2 (Left-Mid)', purpose: 'Extracts Decisions, Action Items, Owners, and Due Dates from call notes into Kanban & Messaging.', connectTo: 'Inputs: Transcript / Raw Notes; Outputs: Minutes Brief + Kanban Task Lines.', stoneAge: 'Secretary typing meeting minutes from shorthand pad after a board call.' },
  { number: 48, nodeType: 'sopApprovalGate', label: 'SOP & Compliance Sign-Off Gate (PM)', column: 'Col 4 (Fail-Closed Gate)', purpose: 'Deterministic mandatory checklist gate stamping an audit digest before deliverables can dispatch.', connectTo: 'Inputs: Deliverable + Audits; Outputs: Sign-Off Certificate + Cleared Prose.', stoneAge: 'Ink approval stamp and supervisor initials required before the outbox tray.' },
];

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

export interface PhilosophyBenchmarkEntry {
  id: string;
  model: string;
  tier:
    | 'Cloud Frontier'
    | 'Local GPU (14B)'
    | 'Local GPU (12B)'
    | 'Local GPU (9B)'
    | 'Local GPU (8B)'
    | 'Local GPU (4B)';
  words: string;
  slopScore: string;
  runtime: string;
  hasValidSnapshot: boolean;
  verdict: string;
  whatWorked: string;
  honestFlaws: string;
  excerpt: string;
}

export const ACADEMY_HONEST_EXPECTATION = {
  headline: 'Honest Craft Reality Check: No Day-One Stephen King Button',
  body:
    'Graphite Studio will not turn a first-time writer into Stephen King on day one, and no honest writing tool should promise that. Publishable mastery comes from hours on the page, cutting weak habits, locking real Voice DNA, and surviving blunt editorial redlines. What Graphite gives you is visible craft architecture - canon locks, Zero-AI Slop Gate telemetry, and separate audit passes - so steady practice and deliberate refinement can carry you toward King-calibre work over time.',
  pillars: [
    'Day 1: You stop staring at a blank white rectangle and see exactly why a paragraph feels flat or robotic.',
    'Month 1: Your Voice DNA, Anti-Slop Blacklist, and Memory Banks strip out filler habits before they reach your manuscript.',
    'Year 1+: With persistent drafting, rewriting, and honest revision, you build genuine command of pacing, subtext, and voice.',
  ],
};

export const PHILOSOPHY_BENCHMARK_RESULTS: PhilosophyBenchmarkEntry[] = [
  {
    id: 'gemini-neon',
    model: 'Gemini Neon (Cloud Frontier)',
    tier: 'Cloud Frontier',
    words: '1,229 words',
    slopScore: '0 / 100 (PASS)',
    runtime: 'Same-prompt benchmark',
    hasValidSnapshot: true,
    verdict: 'Publication-ready benchmark - concrete historical artefacts (Hammurabi basalt, printer\'s pie, Nabokov index cards) and 0 slop flags.',
    whatWorked:
      'Hit 1,229 words (+29 over target) with 0/100 Slop Score, 0 em dashes, FK Grade 10.0, strict South African register, and accurate mapping of every Graphite Studio node.',
    honestFlaws:
      'Requires cloud API access rather than air-gapped local inference, and still benefits from a human author layering personal lived examples.',
    excerpt:
      'Every writing surface negotiates a contract between friction and memory. Strip all resistance from writing, and something vital drains from reading too.',
  },
  {
    id: 'gemini-helium',
    model: 'Gemini Helium (Cloud Frontier)',
    tier: 'Cloud Frontier',
    words: '1,214 words',
    slopScore: '0 / 100 (PASS)',
    runtime: 'Same-prompt benchmark',
    hasValidSnapshot: true,
    verdict: 'Publication-ready co-leader - zero slop flags, zero em dashes, tightest pocket-paradox argument.',
    whatWorked:
      'Hit 1,214 words (+14 over target) with 0/100 Slop Score, 0 em dashes, FK Grade 10.9, crisp South African spelling, and an accurate mineral metaphor mapping every Graphite Studio node to its physical ancestor.',
    honestFlaws:
      'Cloud-hosted frontier tier; like any analytical essay draft, it gains extra bite when a writer threads in a personal anecdote from their own desk.',
    excerpt:
      'Every era solved one constraint by trading away another: stone bought authority with weight; print bought reach with rigidity; paper cards bought structure with fragility; glass bought speed with distraction.',
  },
  {
    id: 'gemini-hydrogen',
    model: 'Gemini Hydrogen (Cloud Frontier)',
    tier: 'Cloud Frontier',
    words: '1,192 words',
    slopScore: '0 / 100 (PASS)',
    runtime: 'Same-prompt benchmark',
    hasValidSnapshot: true,
    verdict: 'Publication-ready co-leader - closest frontier word count (-8w), 0 slop flags, cleanest editorial cadence.',
    whatWorked:
      'Landed 8 words from target (1,192 words) with 0/100 Slop Score, 0 em dashes, FK Grade 10.6, crisp South African spelling, and an accurate unhyped mapping of all 9 core Graphite Studio nodes.',
    honestFlaws:
      'Uses bold inline node names in the closing section (easy to unbold in Zen Editor for magazine print) and requires cloud inference.',
    excerpt:
      'From wet clay to lit glass, the central question of writing has stayed constant: how to match freedom of revision with accountability to truth.',
  },
  {
    id: 'gemini-carbon',
    model: 'Gemini Carbon (Cloud Frontier)',
    tier: 'Cloud Frontier',
    words: '1,211 words',
    slopScore: '9 / 100 (PASS)',
    runtime: 'Same-prompt benchmark',
    hasValidSnapshot: true,
    verdict: 'Most historically specific frontier draft (Uruk diorite, Mainz quoins, Remington typebars) and strongest closing line.',
    whatWorked:
      'Hit 1,211 words (+11 over target), 0 em dashes, FK Grade 10.5, sharp friction-vs-judgement thesis, and a memorable closing metaphor uniting stone chisels and glass screens.',
    honestFlaws:
      'Tripped 1 custom blacklist hit (score 9/100) for using the literal historical word "sovereign" ("outlived the sovereign who ordered it") - trivial 1-word swap in Zen Editor.',
    excerpt:
      'Stone taught us that words endure when they cost effort; glass gave words wings while tempting us to forget their weight. Graphite Studio puts the chisel back under human judgement without putting the boulder back on the writer\'s back.',
  },
  {
    id: 'gemma4-heretic-12b',
    model: 'gemma4-heretic:12b-q4 (Local GPU)',
    tier: 'Local GPU (12B)',
    words: '1,322 words',
    slopScore: '0 / 100 (PASS)',
    runtime: '38.6 tok/s Local GPU (162.3s)',
    hasValidSnapshot: true,
    verdict: 'Top local GPU Slop Gate winner (0/100, 0 flags!) - sharp glass-vs-granite framing and accurate Studio mapping.',
    whatWorked:
      'Ran 100% resident on an RX 6700 XT Local GPU with a spotless 0/100 Zero-AI Slop Gate score, FK Grade 9.6, zero hallucinations, and strong framing around Graphite Studio restoring granite discipline to glass.',
    honestFlaws:
      'Ran 122 words over the 1,200 target and included 7 em dashes (1-click clean in Zen Editor).',
    excerpt:
      'We have the speed of the digital age, but we have lost the structural integrity of the ancient ages. We have the glass, yet we lack the granite.',
  },
  {
    id: 'gemma4-12b',
    model: 'gemma4:12b (Local GPU)',
    tier: 'Local GPU (12B)',
    words: '1,342 words',
    slopScore: '17 / 100 (PASS)',
    runtime: '53.3 tok/s Local GPU (146.6s)',
    hasValidSnapshot: true,
    verdict: 'Fastest clean 12B Local GPU all-rounder - sharp thesis, zero hallucinations, accurate Studio mapping.',
    whatWorked:
      'Ran 100% resident on an RX 6700 XT Local GPU at 53.3 tok/s with a memorable thesis ("The act of recording a thought is an act of physical resistance") and mapped Canon Locks, Slop Gate, and Memory Banks accurately.',
    honestFlaws:
      'Ran 142 words over target, kept 10 em dashes, and triggered 2 Slop Gate rhythm notes that benefit from a quick Zen Editor tighten.',
    excerpt:
      'The act of recording a thought is an act of physical resistance. To write is to force a fleeting internal impulse into a persistent external form.',
  },
  {
    id: 'gemma3-abliterated-12b',
    model: 'gemma3-abliterated:12b-q4 (Local GPU)',
    tier: 'Local GPU (12B)',
    words: '1,156 words',
    slopScore: '6 / 100 (PASS)',
    runtime: '39.1 tok/s Local GPU (164.6s)',
    hasValidSnapshot: true,
    verdict: 'Closest local GPU word-count accuracy (1,156w) with low slop, held back by minor Q4 token glitches.',
    whatWorked:
      'Landed 44 words from the 1,200 target on 100% Local GPU with a 6/100 Slop Score and strong contrast between material resistance and modern frictionless screens.',
    honestFlaws:
      'Produced minor Q4 abliteration token glitches ("wasn\',", "didn\'", "Host Hostile Auditor") and 21 em dashes - quick to fix in Zen Editor Clean Format, but visible raw.',
    excerpt:
      'The act of writing, at its most basic, is the formalization of thought. But the method - the material, the process - shapes what survives.',
  },
  {
    id: 'qwen35-latest',
    model: 'qwen3.5:latest (Local GPU)',
    tier: 'Local GPU (9B)',
    words: '1,581 words',
    slopScore: '17 / 100 (PASS)',
    runtime: '54.5 tok/s Local GPU (241.1s)',
    hasValidSnapshot: true,
    verdict: 'Strong tactile prose and 0 em dashes on 100% Local GPU, though verbose and slightly drifted on Voice DNA.',
    whatWorked:
      'Opened sharply ("Writing begins with friction"), maintained FK Grade 9.6 with zero em dashes at 54.5 tok/s Local GPU, and passed the Zero-AI Slop Gate cleanly.',
    honestFlaws:
      'Overshot the 1,200-word budget by 381 words (1,581w) and briefly misdescribed Voice DNA as an audio signature instead of a prose cadence anchor.',
    excerpt:
      'Writing begins with friction. In the earliest epochs, the hand met resistance against a surface of limestone or fired clay.',
  },
  {
    id: 'wayfarer2-12b',
    model: 'wayfarer2:12b-q4 (Local GPU)',
    tier: 'Local GPU (12B)',
    words: '938 words',
    slopScore: '5 / 100 (PASS)',
    runtime: '44.9 tok/s Local GPU (149.5s)',
    hasValidSnapshot: true,
    verdict: 'Cleanest raw 12B Local GPU prose with zero token glitches, though shorter and denser (FK 13.8).',
    whatWorked:
      'Zero token corruption, 5/100 Slop Score (1 flag), accurate description of Graphite Studio nodes, and steady 44.9 tok/s Local GPU speed.',
    honestFlaws:
      'Stopped 262 words short of target (938w) and leaned slightly formal and brochure-toned in the closing section.',
    excerpt:
      'From the limestone tablets of ancient civilizations to the glass screens of modern technology, each tool traded weight for speed.',
  },
  {
    id: 'qwen3-abliterated-14b',
    model: 'huihui_ai/qwen3-abliterated:14b (Local GPU)',
    tier: 'Local GPU (14B)',
    words: '1,103 words',
    slopScore: '22 / 100 (FAIL)',
    runtime: '37.7 tok/s Local GPU (246.5s)',
    hasValidSnapshot: true,
    verdict: 'Proved 14B Q4 fits 100% Local GPU at 4K context (37.7 tok/s), but tripped the Slop Gate on AI crutches.',
    whatWorked:
      'Hit 1,103 words (-97 from target) at 37.7 tok/s on 12 GB Local GPU with disciplined FK Grade 10.6 and solid structural coverage.',
    honestFlaws:
      'Just missed the <= 20 Slop Gate threshold (22/100, 3 flags) due to repeated "not X, but Y" antitheses and a stray "testament" cliché.',
    excerpt:
      'The act of writing has always been a bridge between fleeting thought and durable record, shaped by every surface it touches.',
  },
  {
    id: 'granite42-abliterated-8b',
    model: 'granite4.2-abliterated:8b-q5 (Local GPU)',
    tier: 'Local GPU (8B)',
    words: '1,478 words',
    slopScore: '14 / 100 (PASS w/ notes)',
    runtime: '51.9 tok/s Local GPU (139.8s)',
    hasValidSnapshot: true,
    verdict: 'Vivid historical opening on Local GPU, but hallucinated non-existent Graphite features and truncated mid-sentence.',
    whatWorked:
      'Strong tactile opening ("Writing began not with thought, but with touch") at 51.9 tok/s Local GPU and accessible FK Grade 7.8.',
    honestFlaws:
      'Invented fictional Graphite hardware/UI features (fingertip micro-vibrations, 5-word reason tags), used 23 em dashes, and cut off mid-sentence at the token cap.',
    excerpt:
      'Writing began not with thought, but with touch. On a limestone tablet smoothed by river silt, a hand pressed grooves with a reed stylus.',
  },
  {
    id: 'llama31-8b',
    model: 'llama3.1:8b (Local GPU)',
    tier: 'Local GPU (8B)',
    words: '983 words',
    slopScore: '14 / 100 (PASS)',
    runtime: '68.5 tok/s Local GPU (174.2s)',
    hasValidSnapshot: true,
    verdict: 'Fastest 8B Local GPU on the card (68.5 tok/s) with 0 em dashes, but hallucinated Studio node roles.',
    whatWorked:
      'Ran 100% Local GPU at 68.5 tok/s, passed the mechanical Slop Gate (14/100), and produced clean, glitch-free grammar.',
    honestFlaws:
      'Wrote a textbook bullet-list school essay ("In conclusion...", repeated identical sentence verbatim) and hallucinated Voice DNA as speech dictation and Hostile Auditor as a cybersecurity intrusion lock.',
    excerpt:
      'The stone tablet was a laborious and time-consuming medium, requiring the writer to be highly skilled and deliberate in their movements.',
  },
  {
    id: 'dolphin3-8b',
    model: 'dolphin3:8b (Local GPU)',
    tier: 'Local GPU (8B)',
    words: '1,070 words',
    slopScore: '25 / 100 (FAIL)',
    runtime: '66.2 tok/s Local GPU (97.3s)',
    hasValidSnapshot: true,
    verdict: 'Fast 8B Local GPU speed (66.2 tok/s) with 0 em dashes, but tripped Slop Gate on textbook AI clichés.',
    whatWorked:
      'Rapid 66.2 tok/s Local GPU speed, clean 1,070-word length, and zero em dashes - useful for rough speed-brainstorming before audit.',
    honestFlaws:
      'Failed the Zero-AI Slop Gate (25/100, 7 flags) due to generic school-essay openers and closers ("In an era where...", "In conclusion...").',
    excerpt:
      'In an era where words flow effortlessly across glass screens, the physical friction that once governed writing has quietly disappeared.',
  },
  {
    id: 'mistral-nemo-12b',
    model: 'mistral-nemo:12b (Local GPU)',
    tier: 'Local GPU (12B)',
    words: '972 words',
    slopScore: '25 / 100 (FAIL)',
    runtime: '46.2 tok/s Local GPU (229.3s)',
    hasValidSnapshot: true,
    verdict: 'Readable 12B Local GPU flow with 0 em dashes, but tripped Slop Gate and misread Voice DNA as dictation.',
    whatWorked:
      'Steady 46.2 tok/s on 100% Local GPU, covered all major writing eras cleanly, and avoided em dashes.',
    honestFlaws:
      'Failed Slop Gate at 25/100 (5 flags: "testament" twice, "unyielding") and misdescribed Voice DNA as voice dictation and Canon Locks as crash recovery.',
    excerpt:
      'Parchment hinted at the idea of rewriting, a radical concept in an age where mistakes were carved in stone.',
  },
  {
    id: 'magnum-v4-12b',
    model: 'anthracite-org/magnum-v4-12b (Local GPU)',
    tier: 'Local GPU (12B)',
    words: '879 words',
    slopScore: '30 / 100 (FAIL)',
    runtime: '45.3 tok/s Local GPU (118.1s)',
    hasValidSnapshot: true,
    verdict: 'Built for fiction/roleplay dialogue; weakest 12B Local GPU choice for analytical non-fiction essays.',
    whatWorked:
      'Zero em dashes and steady 45.3 tok/s Local GPU speed.',
    honestFlaws:
      'Stopped short at 879 words and failed Slop Gate at 30/100 (8 flags), leaning on padded transitions and "testament to" filler.',
    excerpt:
      'Graphite Studio addresses the practical challenges of writing across eras, yet analytical essays demand sharper evidence than generic praise.',
  },
  {
    id: 'qwen35-abliterated-4b',
    model: 'qwen3.5-abliterated:4b-q4 (Local GPU)',
    tier: 'Local GPU (4B)',
    words: '1,652 words',
    slopScore: '34 / 100 (FAIL)',
    runtime: '92.1 tok/s Local GPU (100.1s)',
    hasValidSnapshot: true,
    verdict: 'Diagnostic cautionary run - blazing 92.1 tok/s Local GPU, but fell into a 5x sentence repetition loop.',
    whatWorked:
      'Ran at 92.1 tok/s on 100% Local GPU with a solid opening section on early writing surfaces.',
    honestFlaws:
      'Failed the Slop Gate (34/100) after locking into severe multi-sentence repetition loops in the middle and closing sections - proving why deterministic telemetry matters on small Q4 models.',
    excerpt:
      'Writing, in its most fundamental sense, is the act of imprinting thought onto a surface that can be read, repeated, and expanded.',
  },
  {
    id: 'glm4-9b',
    model: 'glm4:9b (Local GPU)',
    tier: 'Local GPU (9B)',
    words: '1,128 words',
    slopScore: '42 / 100 (FAIL)',
    runtime: '63.4 tok/s Local GPU (157.3s)',
    hasValidSnapshot: true,
    verdict: 'Fast 9B Local GPU speed (63.4 tok/s) and close length, but highest AI-slop score in the 13-model Local GPU suite.',
    whatWorked:
      'Landed 72 words from target (1,128w) at 63.4 tok/s Local GPU with 0 em dashes.',
    honestFlaws:
      'Failed Slop Gate hard at 42/100 (8 flags: "beacon", "testament" 3x, "not just X, but Y", "digital realm"), skipped typewriters completely, and defaulted to padded brochure prose.',
    excerpt:
      'The physical act of carving into stone required concentration and permanence, yet limited writing to solitary, unchangeable copies.',
  },
];
