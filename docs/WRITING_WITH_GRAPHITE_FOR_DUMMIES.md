# Writing with Graphite Studio - A Complete Beginner's Guide ("For Dummies")

If you have ever stared at a blinking cursor in a blank Word document and wondered where to start, this guide is for you.

Graphite Studio replaces the single giant blank page with a **visual workbench**. Instead of stuffing your research notes, outline, style rules, banned clichés, rough draft, and edits into one messy file (or losing them across twelve open tabs), you place each job inside its own **card (node)** and connect them with **coloured wires**.

Everything flows from **left to right**, just like reading a book:

```text
  [1. INGREDIENTS (Left)]        [2. RULES & BLUEPRINT (Left-Mid)]     [3. ENGINE & EDITING (Mid-Right)]      [4. FINISHED DESK (Far Right)]
  Facts, research, notes,   --->  Your voice, POV, banned words,  --->  Drafter, Chat Architect, Slop Gate, --->  Manuscript Studio, Word .docx,
  characters, world, memory       and ordered step-by-step beats        Auditor, Surgical Rewriter               ComfyUI, Discord, Notion
```

---

## How Wires Work (The 60-Second Rule)

You cannot plug the wrong wire into the wrong socket. Every port on a node has a **colour and type**, and Graphite Studio only lets matching types snap together:

| Port Type | Colour | What flows through this wire | Stone-Age Equivalent |
| --- | --- | --- | --- |
| **CANON** | Emerald | Facts, research, world rules, character sheets, timelines, spreadsheets | Your ring binder of reference notes & index cards |
| **VOICE** | Purple | Writing samples, POV/tense rules, rhythm, tone | The house style guide & favourite author's book open beside your desk |
| **NEGATIVE** | Rose | Words, clichés, and habits that are strictly forbidden | Your "Do Not Use" sticky note taped to the monitor |
| **BEAT** | Amber | Ordered scene beats, article sections, encounter clues, comic panels | Index cards pinned in order on a corkboard |
| **PROSE** | Sky | Actual drafted text (rough draft, imported draft, or polished chapter) | The typed manuscript pages in the middle of the desk |
| **AUDIT** | Orange | Line-edit redlines, Slop Gate scores, contradiction reports | Red-ink margin notes from a ruthless copy editor |
| **PAYLOAD** | Slate | Final exportable package (Markdown, JSON, webhooks, emails) | The sealed manila envelope going to the printer or post office |

**Rule of thumb:** Put **source cards** (no inputs on the left) on the **far left**, **processing/editing cards** (inputs on left, outputs on right) in the **middle**, and **output cards** (Manuscript Studio / Webhooks) on the **far right**.

---

## Your First 5-Minute Article Pipeline (Start Here)

If you want to draft an article or essay today, wire just **6 nodes** left-to-right:

1. **Canon / Research File Lock** (far left) -> wire `Locked Source` (`CANON`) into **AI Synthesizer** (`Canon`).
2. **Beat Sheet / Outline** (left) -> wire `Scene Beats` (`BEAT`) into **AI Synthesizer** (`Beats`).
3. **Voice & POV Rules** (left) -> wire `Voice Rules` (`VOICE`) into **AI Synthesizer** (`Voice`) AND **Zero-AI Slop Gate** (`Voice DNA Target`).
4. **Anti-Slop Blacklist** (left) -> wire `Blacklist` (`NEGATIVE`) into **AI Synthesizer** (`Blacklist`) AND **Zero-AI Slop Gate** (`Extra Blacklist`).
5. **AI Synthesizer (Drafter)** (middle) -> wire `Draft Prose` (`PROSE`) into **Zero-AI Slop Gate** (`Prose to Inspect`).
6. **Zero-AI Slop Gate** (middle-right) -> wire `Pass-Through Prose` (`PROSE`) into **Manuscript & Telemetry Studio** (`Finished Prose`) on the far right.

Click **Queue Graph** in the top bar. Watch the glow travel left-to-right across the wires until your clean, scored draft lands in **Manuscript & Telemetry Studio**.

*(Want a second editing pass? Insert **Craft Coach / Hostile Auditor** and **Surgical Rewriter** between **Zero-AI Slop Gate** and **Manuscript & Telemetry Studio**.)*

---

## Complete Node-by-Node Handbook (All 35 Nodes)

Every node below tells you:
- **Purpose** (what problem it solves)
- **Where to place it** (column on the canvas)
- **Connect it to** (exact sockets and why)
- **Stone-Age Drafting Equivalent** (how writers did this by hand before Graphite Studio)

---

### Part 1: Context & Canon Nodes (Far Left - Your Research & Facts)

These nodes hold truth. They make sure neither you nor your AI forgets a name, date, physical rule, or source citation halfway through a draft.

#### 1. World Setting (`worldSetting`)
- **Purpose:** Locks the physical laws, tone, textures, and sensory anchors of your setting (or the real-world backdrop of a narrative article).
- **Where to place it:** Far left (Column 1).
- **Connect it to:** Wire `Canon` (`CANON`) -> **AI Synthesizer** (`Canon`), **AI Chat Architect** (`Canon`), **Craft Coach / Hostile Auditor** (`Canon to Check`), or **Memory Bank** (`Canon`). *Why:* Grounds every drafted paragraph in concrete smells, textures, and rules instead of vague generalities.
- **Stone-Age Equivalent:** A physical three-ring "World Bible" or clipboard of location photos and field notes propped beside your typewriter so you never describe a desert town as humid three chapters later.

#### 2. Deep Character (`deepCharacter`)
- **Purpose:** Captures a person's Public Mask, Core Wound, Concrete Want, Hidden Need, speech tics, and physical tells (works for fictional characters and real biographical profiles).
- **Where to place it:** Far left (Column 1).
- **Connect it to:** Wire `Character Canon` (`CANON`) -> **AI Synthesizer** (`Canon`), **AI Chat Architect** (`Canon`), or **Craft Coach / Hostile Auditor** (`Canon to Check`). *Why:* Keeps dialogue voices distinct and stops characters from acting out of character.
- **Stone-Age Equivalent:** A stack of ruled 4x6 index cards - one per person - taped to the wall above your desk showing their age, mannerisms, and motives.

#### 3. Lore & History (`loreHistory`)
- **Purpose:** Separates the **Official Record** (what textbooks or authorities claim) from the **Hidden Truth** (what actually happened) and its present-day fallout.
- **Where to place it:** Far left (Column 1).
- **Connect it to:** Wire `Lore Canon` (`CANON`) -> **AI Synthesizer** (`Canon`), **AI Chat Architect** (`Canon`), or **Legal Cross-Reference Auditor** (`Exhibits`). *Why:* Gives essays and stories real subtext instead of flat Wikipedia summaries.
- **Stone-Age Equivalent:** Highlighted library photocopies paired with margin notes reading *"official version says X, primary archive proves Y."*

#### 4. Item / Artifact (`itemArtifact`)
- **Purpose:** Defines an important physical object, tool, weapon, or piece of evidence - specifically its material weight and the **cost or limitation** of using it.
- **Where to place it:** Far left (Column 1).
- **Connect it to:** Wire `Item Canon` (`CANON`) -> **AI Synthesizer** (`Canon`) or **AI Chat Architect** (`Canon`). *Why:* Prevents magic-wand plot holes by forcing every tool to carry a real trade-off.
- **Stone-Age Equivalent:** Prop notes and sketch sheets kept by a journalist or screenwriter so an object weighs and behaves the same way on page 90 as it did on page 5.

#### 5. Faction / Organization (`faction`)
- **Purpose:** Maps an institution, guild, company, government agency, or syndicate by its agenda, real leverage, and **internal crack** someone can exploit.
- **Where to place it:** Far left (Column 1).
- **Connect it to:** Wire `Faction Canon` (`CANON`) -> **AI Synthesizer** (`Canon`) or **AI Chat Architect** (`Canon`). *Why:* Turns cardboard institutions into realistic groups with competing incentives.
- **Stone-Age Equivalent:** An org-chart drawn in pencil on butcher paper with red arrows showing who owes money or favours to whom.

#### 6. Timeline & State Delta (`timelineState`)
- **Purpose:** Tracks exact clock time, location, injuries, carried items, and **who knows what** right now.
- **Where to place it:** Far left (Column 1), updated between chapters or article sections.
- **Connect it to:** Wire `Continuity State` (`CANON`) -> **AI Synthesizer** (`Canon`) and **Craft Coach / Hostile Auditor** (`Canon to Check`). *Why:* Stops continuity bugs like a character using a broken arm or knowing a secret they have not been told yet.
- **Stone-Age Equivalent:** A wall calendar covered in colour-coded pushpins and yarn tracking every character's exact movements day by day.

#### 7. Canon / Research File Lock (`researchFileLock`)
- **Purpose:** Locks authoritative facts, quotes, historical milestones, or a local `.md`/`.txt` research file onto the canvas so downstream nodes must treat it as ground truth.
- **Where to place it:** Far left (Column 1).
- **Connect it to:** Wire `Locked Source` (`CANON`) -> **AI Synthesizer** (`Canon`), **AI Chat Architect** (`Canon`), **Craft Coach / Hostile Auditor** (`Canon to Check`), or **Legal Cross-Reference Auditor** (`Exhibits`). *Why:* Stops hallucinated facts by feeding verified source material straight into the drafter and fact-checker.
- **Stone-Age Equivalent:** The heavy folder of verified primary sources, newspaper clippings, and stamped archival printouts stacked on the left corner of a reporter's desk.

#### 8. Memory Bank - Reusable (`memoryBank`)
- **Purpose:** External long-term memory for long books, multi-part series, or small local LLMs. Stores a rolling summary, locked facts, style directives, and open threads - can **Auto-Absorb** after runs and be saved/reloaded across projects.
- **Where to place it:** Left-middle (Column 1-2), looped beside your drafter or chat node.
- **Connect it to:**
  - *Inputs (optional):* Wire `Draft / Chat` (`PROSE`), `Canon` (`CANON`), or `Beats` (`BEAT`) into it so it can absorb new decisions.
  - *Outputs:* Wire `Memory Canon` (`CANON`) -> **AI Synthesizer** (`Canon`) / **Chat Architect** (`Canon`), and `Memory Style` (`VOICE`) -> **AI Synthesizer** (`Voice`). *Why:* Prevents AI "goldfish memory" on long projects without blowing up the context window.
- **Stone-Age Equivalent:** The spiral "running summary notebook" a novelist keeps beside the manuscript, jotting down every settled fact at the end of each day's writing session.

#### 9. Existing Draft / Document Import (`importedDraft`)
- **Purpose:** Brings an existing `.md`, `.docx`, `.txt`, `.pdf`, or `.fountain` file onto the canvas so you can audit, edit, rewrite, or expand work you already started elsewhere.
- **Where to place it:** Far left (Column 1), replacing **AI Synthesizer** when you are editing rather than drafting from scratch.
- **Connect it to:** Wire `Draft Prose` (`PROSE`) -> **Zero-AI Slop Gate** (`Prose to Inspect`), **Craft Coach / Hostile Auditor** (`Draft Prose`), **Surgical Rewriter** (`Draft Prose`), or **AI Chat Architect** (`Prose`); wire `Draft Context` (`CANON`) -> **AI Synthesizer** (`Canon`) when expanding a partial draft. *Why:* Lets you drop a finished or messy file straight into Graphite's editing machinery.
- **Stone-Age Equivalent:** Printing out an old rough draft on A4 paper, slapping it down on the desk, and reaching for a fresh red pencil.

---

### Part 2: Craft & Structure Nodes (Left-Middle - Your Voice, Rules & Blueprint)

These nodes control *how* the work is built and *how* it sounds. They are the difference between generic AI mush and writing that sounds unmistakably human.

#### 10. Voice DNA - Few-Shot Anchor (`voiceDna`)
- **Purpose:** Holds 2-4 paragraphs of *your own* best writing (or a public style you admire). Graphite measures its sentence length, cadence, and rhythm locally in pure code.
- **Where to place it:** Left (Column 1-2).
- **Connect it to:** Wire `Voice DNA` (`VOICE`) -> **AI Synthesizer** (`Voice`), **Zero-AI Slop Gate** (`Voice DNA Target`), **Craft Coach / Hostile Auditor** (`Voice Rules`), and **Surgical Rewriter** (`Voice DNA`). *Why:* Teaches the drafter your real cadence and lets the Slop Gate score whether the draft drifted away from your voice.
- **Stone-Age Equivalent:** Keeping two pages of your best published essay taped beside your keyboard and reading them aloud before drafting so you lock into your own rhythm.

#### 11. Voice & POV Rules (`voiceRules`)
- **Purpose:** Explicitly locks point of view (first/third person), tense (past/present), sentence discipline, and sensory rules.
- **Where to place it:** Left (Column 1-2).
- **Connect it to:** Wire `Voice Rules` (`VOICE`) -> **AI Synthesizer** (`Voice`), **Craft Coach / Hostile Auditor** (`Voice Rules`), **Surgical Rewriter** (`Voice DNA`), or **Email Client** (`Reply Voice`). *Why:* Stops tense drift and forbids purple prose before the first sentence is written.
- **Stone-Age Equivalent:** A magazine's printed House Style Sheet (like *The Economist* Style Guide or Strunk & White) kept open on a bookstand.

#### 12. Anti-Slop Blacklist (`antiSlopBlacklist`)
- **Purpose:** Lists exact banned words, clichés, and tired AI crutches (`delve`, `tapestry`, `testament`, `shiver down`, etc.) that must never appear in the draft.
- **Where to place it:** Left (Column 1-2).
- **Connect it to:** Wire `Blacklist` (`NEGATIVE`) -> **AI Synthesizer** (`Blacklist`) AND **Zero-AI Slop Gate** (`Extra Blacklist`). *Why:* Blocks clichés during drafting and flags any that still sneak through during inspection.
- **Stone-Age Equivalent:** A handwritten "Killed Words" list taped to the newsroom wall by a cranky chief sub-editor (using `Ctrl+F` or scanning page proofs line by line with a highlighter to hunt down pet crutches).

#### 13. Beat Sheet / Outline (`beatSheet`)
- **Purpose:** Lists the exact thesis and 4-8 ordered, concrete sections or physical events that must happen from start to finish.
- **Where to place it:** Left-middle (Column 2), directly upstream of **AI Synthesizer**.
- **Connect it to:** Wire `Scene Beats` (`BEAT`) -> **AI Synthesizer** (`Beats`), **Branching "What-If" Splitter** (`Base Beat`), or **AI Chat Architect** (`Beats`). *Why:* Specific ordered beats eliminate wandering intros and padded endings.
- **Stone-Age Equivalent:** Laying 5-8 numbered index cards across the floor or pinning them onto a corkboard in exact sequence before typing line one.

#### 14. D&D / TTRPG Encounter (`dndEncounter`)
- **Purpose:** Structures a tabletop RPG room or investigation using the **Three-Clue Rule** (three independent ways players can uncover a secret), plus an escalation clock and read-aloud sensory hook.
- **Where to place it:** Left-middle (Column 2).
- **Connect it to:** Wire `Encounter Spec` (`BEAT`) -> **AI Synthesizer** (`Beats`) or **AI Chat Architect** (`Beats`). *Why:* Guarantees players never stall on a single failed dice roll.
- **Stone-Age Equivalent:** Graph-paper dungeon maps and hand-ruled DM prep binders filled with room keys and wandering-monster tables.

#### 15. Comic Page & Panel Guide (`comicPageGuide`)
- **Purpose:** Breaks a comic page into 4-6 panels with explicit camera framing, visual action, art lighting, and tight dialogue balloons.
- **Where to place it:** Left-middle (Column 2).
- **Connect it to:** Wire `Panel Spec` (`BEAT`) -> **AI Synthesizer** (`Beats`) or **Manuscript & Telemetry Studio** (via Drafter) -> **External App & ComfyUI Bridge** (`Prompt / Payload`). *Why:* Keeps one clear visual beat per panel and prepares clean image-generation prompts.
- **Stone-Age Equivalent:** Thumbnail storyboards pencilled in margins on Bristol board beside a typed two-column comic script.

---

### Part 3: Execution, Drafting & Editing Nodes (Middle - Where the Writing Happens)

These nodes do the active work: brainstorming, drafting, scoring, critiquing, branching, and polishing.

#### 16. AI Chat Architect (`chatArchitect`)
- **Purpose:** An interactive studio partner right on your canvas. Tell it what you want to build and it asks focused craft questions, spawns & wires missing nodes automatically, routes finished prose into **Manuscript & Telemetry Studio**, and learns your preferences over time.
- **Where to place it:** Centre-left or beside your active board.
- **Connect it to:** Accepts any `CANON`, `VOICE`, `NEGATIVE`, `BEAT`, `PROSE`, or `AUDIT` on the left; outputs `Canon Brief` (`CANON`), `Guided Beats` (`BEAT`), `Draft / Reply` (`PROSE`), and `Chat Payload` (`PAYLOAD`) on the right. *Why:* Lets beginners start from an empty canvas by having a conversation instead of wiring nodes manually.
- **Stone-Age Equivalent:** Sitting across a coffee-shop table with a seasoned developmental editor who asks hard questions and sketches index cards for you while you talk.

#### 17. AI Synthesizer - Drafter (`aiSynthesizer`)
- **Purpose:** The main drafting engine. Pulls together every wired `CANON`, `VOICE`, `NEGATIVE`, and `BEAT` card and writes a unified first draft to your target word count. (In **Offline Zero-AI** mode, it compiles all wired cards into a clean drafting brief for you to write by hand.)
- **Where to place it:** Centre (Column 3).
- **Connect it to:**
  - *Inputs:* `Canon`, `Voice`, `Blacklist`, `Beats`.
  - *Outputs:* Wire `Draft Prose` (`PROSE`) -> **Zero-AI Slop Gate** (`Prose to Inspect`), **Craft Coach / Hostile Auditor** (`Draft Prose`), **Surgical Rewriter** (`Draft Prose`), or directly to **Manuscript & Telemetry Studio** (`Finished Prose`). *Why:* Turns scattered notes into a single coherent draft governed by your rules.
- **Stone-Age Equivalent:** Sitting down at the typewriter with your research binder on the left, corkboard outline above, and style sheet propped on the right, and typing the "vomit draft" from top to bottom.

#### 18. Zero-AI Slop Gate (`slopGate`)
- **Purpose:** 100% offline, instant, deterministic mechanical detector (uses **zero AI**). Scores any draft from `0` (spotless) to `100` (heavy slop) by flagging banned words, AI clichés, *"not X; it is Y"* crutches, filter verbs (*felt, seemed, noticed*), and flat sentence rhythm.
- **Where to place it:** Centre-right (Column 4), directly after **AI Synthesizer** or **Existing Draft Import**.
- **Connect it to:**
  - *Inputs:* `Prose to Inspect` (`PROSE`), plus optional `Extra Blacklist` (`NEGATIVE`) and `Voice DNA Target` (`VOICE`).
  - *Outputs:* Wire `Redline Report` (`AUDIT`) -> **Surgical Rewriter** (`Audit Redlines`), and wire `Pass-Through Prose` (`PROSE`) -> **Surgical Rewriter** (`Draft Prose`) or **Manuscript & Telemetry Studio** (`Finished Prose`). *Why:* Gives you an objective, repeatable quality gate that never hallucinates and costs zero tokens.
- **Stone-Age Equivalent:** Taking four coloured highlighters to a printed draft - yellow for clichés, pink for passive/filter verbs, blue for overly long sentences, green for repeated openers - and tallying the hits in the margin.

#### 19. Craft Coach / Hostile Auditor (`hostileAuditor`)
- **Purpose:** An editorial critic that reads the draft against your Canon and Voice Rules and produces surgical line-edit instructions. Friendly in **Apprentice Mode**; ruthless in **Architect Mode** (where you can assign a *different* AI model than the one that drafted it).
- **Where to place it:** Centre-right (Column 4), parallel to or right after **Zero-AI Slop Gate**.
- **Connect it to:**
  - *Inputs:* `Draft Prose` (`PROSE`), `Canon to Check` (`CANON`), `Voice Rules` (`VOICE`).
  - *Outputs:* Wire `Audit Redlines` (`AUDIT`) -> **Surgical Rewriter** (`Audit Redlines`) or **AI Chat Architect** (`Audit`). *Why:* Writers (and AI models) are blind to their own habits; separating "drafting" from "auditing" catches logic leaps and flat spots immediately.
- **Stone-Age Equivalent:** Mailing your draft to a sharp-tongued freelance line editor who mails it back covered in brutal red-ink margin notes.

#### 20. Surgical Rewriter (`surgicalRewriter`)
- **Purpose:** Applies ONLY the specific fixes flagged by **Zero-AI Slop Gate** and/or **Craft Coach / Hostile Auditor** while leaving strong sentences intact - and strictly obeying any lines you protect with `[[LOCK]]...[[/LOCK]]`.
- **Where to place it:** Right-middle (Column 5), directly before **Manuscript & Telemetry Studio**.
- **Connect it to:**
  - *Inputs:* `Draft Prose` (`PROSE`), `Audit Redlines` (`AUDIT`), `Voice DNA` (`VOICE`).
  - *Outputs:* Wire `Polished Prose` (`PROSE`) -> **Manuscript & Telemetry Studio** (`Finished Prose`) or back into a second **Zero-AI Slop Gate** to verify the score dropped. *Why:* Stops editors or AI from rewriting sentences that were already great.
- **Stone-Age Equivalent:** Using scissors, tape, and correction fluid (or clean pencil edits on a marked-up galley proof) to fix only the circled lines without retyping the whole chapter.

#### 21. Branching "What-If" Splitter (`whatIfSplitter`)
- **Purpose:** Splits one beat sheet into **Branch A** and **Branch B** with two different twists or thesis angles so you can test both side-by-side without destroying your original plan.
- **Where to place it:** Between **Beat Sheet** (Column 2) and two separate **AI Synthesizer** nodes (Column 3).
- **Connect it to:**
  - *Inputs:* `Base Beat` (`BEAT`), `Canon` (`CANON`).
  - *Outputs:* `Branch A` (`BEAT`) -> Synthesizer A; `Branch B` (`BEAT`) -> Synthesizer B. *Why:* Lets you audition two endings or arguments cleanly instead of overwriting version one.
- **Stone-Age Equivalent:** Saving `article_v2_serious.doc` and `article_v2_satirical.doc` (or keeping two manila folders labelled "Ending A" and "Ending B").

#### 22. Legal / Financial Cross-Reference Auditor (`legalCrossRef`)
- **Purpose:** Compares a primary document against multiple exhibits, contracts, depositions, or spreadsheets to flag conflicting dates, mismatched dollar amounts, and policy contradictions (runs both Zero-AI deterministic checks and AI analysis).
- **Where to place it:** Centre-right (Column 4).
- **Connect it to:**
  - *Inputs:* `Primary Document` (`PROSE`) and multiple `Exhibits / Reference Docs` (`CANON`).
  - *Outputs:* `Contradiction Report` (`AUDIT`) -> **Surgical Rewriter** or **Manuscript Studio**; `Verified Matrix` (`CANON`) -> **AI Synthesizer** or **Office Doc**. *Why:* Catches factual contradictions across dozens of pages automatically.
- **Stone-Age Equivalent:** Spreading six banker's boxes of exhibits across a conference table with yellow legal pads and a calculator, manually cross-checking every date and invoice number.

---

### Part 4: Office, Research & Connectors (Bring Real-World Data In & Out)

Use these when your writing touches live websites, email threads, Word docs, spreadsheets, SQLite databases, or Google Workspace.

#### 23. Google Workspace - Drive / Docs / Gmail (`googleWorkspace`)
- **Purpose:** Reads Google Docs/Drive files, searches Gmail threads, creates Gmail draft replies, or appends drafts to Google Docs (with a Safe Dry Run switch so nothing sends accidentally).
- **Where to place it:** Far left (when pulling source docs/emails in) OR far right (when pushing finished drafts out).
- **Connect it to:** Wire `Google Content` (`CANON`) -> **AI Synthesizer** / **Email Client** / **Legal Cross-Reference**; or wire **Manuscript Studio** (`Export Payload`) -> `Draft / Content` (`PAYLOAD`). *Why:* Eliminates copy-pasting between browser tabs and your writing desk.
- **Stone-Age Equivalent:** Walking down the hall to the office mailroom and filing room to pull client folders and drop outgoing letters in the outbox.

#### 24. In-App Email Reader & Drafter (`emailClient`)
- **Purpose:** Reads an incoming email thread and drafts a sharp, tone-calibrated reply (`Concise Executive`, `Formal Legal`, `Warm Client`, `Firm Escalation`) without ever firing off an accidental send.
- **Where to place it:** Centre (Column 3).
- **Connect it to:** Accepts `Thread / Context` (`CANON`) and `Reply Voice` (`VOICE`); outputs `Draft Reply` (`PROSE`) -> **Zero-AI Slop Gate** / **Manuscript Studio**, and `Email Payload` (`PAYLOAD`) -> **Google Workspace** (Gmail Draft). *Why:* Keeps important correspondence crisp and policy-checked.
- **Stone-Age Equivalent:** Dictating a careful business letter on paper, checking it twice for tone, and having it typed cleanly before signing.

#### 25. Web Browser & Page Reader (`webBrowser`)
- **Purpose:** Opens a live webpage right inside the canvas and extracts clean readable text directly into your pipeline.
- **Where to place it:** Far left (Column 1).
- **Connect it to:** Wire `Page Text` (`CANON`) -> **AI Synthesizer** / **Legal Cross-Reference** / **Chat Architect**, or `Article Prose` (`PROSE`) -> **Zero-AI Slop Gate**. *Why:* Pulls live statutes, documentation, or reference articles into your research stack without leaving Graphite Studio.
- **Stone-Age Equivalent:** Driving to the public library, pulling a volume from the reference stacks, and transcribing quotes onto note cards by hand.

#### 26. Word / Office Document `.docx` (`officeDoc`)
- **Purpose:** Imports, edits, and exports standard Microsoft Word (`.docx`) briefs, contracts, memos, academic papers, and reports.
- **Where to place it:** Far left (as source input) OR far right (as final `.docx` export desk).
- **Connect it to:** Accepts `Document Content` (`PROSE`); outputs `Document Prose` (`PROSE`), `Document Reference` (`CANON`), and `Export Payload` (`PAYLOAD`). *Why:* Lets you hand a clean `.docx` file to editors, lawyers, or clients who live in Microsoft Word.
- **Stone-Age Equivalent:** Retyping the final clean manuscript onto heavy cotton bond paper with proper margins for formal submission.

#### 27. Spreadsheet / Ledger - CSV & Excel (`spreadsheetGrid`)
- **Purpose:** Loads or edits CSV/Excel tables for budgets, payroll, research data, or timelines and automatically computes deterministic column sums and averages.
- **Where to place it:** Far left (Column 1).
- **Connect it to:** Wire `Ledger Summary` (`CANON`) -> **AI Synthesizer** or **Legal Cross-Reference Auditor**; wire `CSV / Table Data` (`PAYLOAD`) -> **External App Bridge**. *Why:* Guarantees every number cited in a report or article matches the exact math in the sheet.
- **Stone-Age Equivalent:** Green columnar accounting pads and a desktop adding machine with a paper tape roll.

#### 28. SQLite / Local Database Query (`databaseQuery`)
- **Purpose:** Runs safe read-only SQL queries against a local `.sqlite`/`.db` database (or inline JSON records) and injects exact verified rows into your pipeline.
- **Where to place it:** Far left (Column 1).
- **Connect it to:** Wire `Query Results` (`CANON`) -> **AI Synthesizer** or **Legal Cross-Reference Auditor**; wire `JSON Rows` (`PAYLOAD`) -> **External App Bridge**. *Why:* Grounds data journalism, financial memos, or technical reports in real database records.
- **Stone-Age Equivalent:** Flipping through a physical card catalogue or microfiche archive to copy verified entries onto a tally sheet.

#### 29. Sticky Note (`stickyNote`)
- **Purpose:** A freeform visual sticky note right on your canvas for reminders, scratch ideas, or editorial thoughts. Click **Full Screen Note** for distraction-free long notes and colour-code it (`Amber`, `Emerald`, `Sky`, `Rose`, `Slate`).
- **Where to place it:** Anywhere on the canvas beside the node it refers to.
- **Connect it to:** Wire its yellow `Attach Note` (`NOTE`) port to **ANY node** on the canvas for visual organisation. *Why:* Unlike every other wire, a `NOTE` wire is strictly visual - it NEVER alters the connected node's AI prompt, inputs, cache, or output.
- **Stone-Age Equivalent:** Sticking a yellow Post-it note onto the corner of a manuscript page or corkboard card.

#### 30. Calendar & Schedule (`calendarNode`)
- **Purpose:** A live, fully functional calendar right on the canvas (synced with the **Top-Bar Clock** in the far top-right corner). Works 100% standalone offline or syncs with Google Calendar, Apple Calendar, Thunderbird, and Outlook via `.ics` import/export and live `.ics` feed URLs.
- **Where to place it:** Left or top corner of the canvas (or pop it open anytime by clicking the **Top-Bar Clock**).
- **Connect it to:** Standalone by default, OR wire `Schedule Brief` (`CANON`) into **AI Chat Architect**, **AI Synthesizer**, or **In-App Email Drafter** so your upcoming deadlines and meetings automatically inform your writing plan.
- **Stone-Age Equivalent:** A desk blotter wall calendar beside your typewriter with chapter deadlines circled in red ink.

---

### Part 5: Output & Publishing Nodes (Far Right - Your Final Desk)

#### 31. Manuscript & Telemetry Studio (`manuscriptStudio`)
- **Purpose:** Your final reading, polishing, and export desk. Displays live word count, reading time, and output preview, unlocks the **Zen Focus Editor** (Craft X-Ray, `[[LOCK]]` line protection, Read Aloud, 15-minute Word Sprint Timer, `.md`/`.txt`/`.fountain` export), and includes a one-click **Save & Next** button that freezes & pins Chapter 1, detaches the incoming wire, and spawns Chapter 2 pre-wired so you keep rolling through a book without losing earlier chapters.
- **Where to place it:** Far right (Final Column).
- **Connect it to:**
  - *Inputs:* Wire `Finished Prose` (`PROSE`) from **AI Synthesizer**, **Zero-AI Slop Gate**, **Surgical Rewriter**, or **AI Chat Architect**.
  - *Outputs:* Wire `Export Payload` (`PAYLOAD`) -> **External App & ComfyUI Bridge** or **Google Workspace**. *Why:* Gives you one calm, clean destination to read, polish by hand, and publish.
- **Stone-Age Equivalent:** The clean mahogany reading desk in a quiet room where you read the finished galley proofs aloud with a cup of coffee and sign off before sending them to press.

#### 32. External App & ComfyUI Bridge (`universalWebhook`)
- **Purpose:** Sends finished chapters, comic panel prompts, or structured payloads straight to external tools - local **ComfyUI** (`127.0.0.1:8188`) for illustrations, **Discord/Slack**, **Notion**, **WordPress**, **n8n/Zapier**, **ElevenLabs TTS**, or any REST API (works 100% Zero-AI, with Safe Dry Run preview).
- **Where to place it:** Far right (after **Manuscript & Telemetry Studio** or **AI Chat Architect**).
- **Connect it to:** Accepts `Prompt / Payload` (`PAYLOAD`); outputs `Response` (`PAYLOAD`). *Why:* Turns Graphite Studio into a publishing hub that can generate cover art, post drafts, or trigger automations in one click.
- **Stone-Age Equivalent:** The courier service, printing press, illustrator's studio, and postal truck that carried your finished manuscript out into the world.

#### 33. Work & Billable Timer (`workTracker`)
- **Purpose:** Precision time and page ledger built for attorneys, editors, consultants, and freelancers. Starts at `00:00:00`, glows and pulses red while running (including along the screen edge if you scroll away), supports Pause/Resume, caps duration at your configured shift ceiling, and **permanently locks & AES-256-GCM encrypts** the time entry to your user identity the moment you Stop & Lock.
- **Where to place it:** Right-middle beside **Manuscript Studio**, **Office Doc**, or **Legal Cross-Reference Auditor**.
- **Connect it to:** Accepts `Work / Draft` (`PROSE`) to auto-count pages reviewed/created; outputs `Work Log` (`CANON`), `Billing Export` (`PAYLOAD`) -> **Invoice & Billing Generator** (`Work / Ledger Data`), and pushes entries directly to the **Calendar**.
- **Stone-Age Equivalent:** A brass mechanical desk stopwatch beside a green leather time-docket book stamped with a waxed notary seal at the close of a shift.

#### 34. Invoice & Billing Generator (`invoiceNode`)
- **Purpose:** Turns logged hours, tenth-of-an-hour increments, and page counts into an itemised client invoice exportable as `.docx` or printable HTML/PDF. Remembers your Firm / Studio name, currency, tax rate, and payment terms automatically, and auto-increments your invoice numbering (`INV-2026-001` -> `INV-2026-002`) once you confirm your format.
- **Where to place it:** Far right, wired directly downstream of **Work & Billable Timer** or **Spreadsheet / Financial Ledger**.
- **Connect it to:** Accepts `Work / Ledger Data` (`PAYLOAD`) and `Client / Matter Info` (`CANON`); outputs `Invoice Document` (`PROSE`) and `Invoice Payload` (`PAYLOAD`).
- **Stone-Age Equivalent:** Carbon-copy pre-numbered invoice pads filled out by hand with a fountain pen at the end of every month.

#### 35. Multi-Platform Messaging Hub (`messagingHub`)
- **Purpose:** Sends notifications, chapter status updates, client drafts, or alerts to **Slack**, **Discord**, **Telegram**, **WhatsApp Business**, **Twilio SMS**, **Microsoft Teams**, or **Signal Bridge** with a Safe Dry Run switch and Keychain-only secret references (raw API tokens are never stored in graph files).
- **Where to place it:** Far right (after **Manuscript Studio**, **Email Client**, or **Invoice Generator**).
- **Connect it to:** Accepts `Message Text` (`PROSE`), `Structured Payload` (`PAYLOAD`), and `Context / Recipients` (`CANON`); outputs `Delivery Receipt` (`PAYLOAD`).
- **Stone-Age Equivalent:** The office switchboard, telegram runner, and fax machine sitting next to the outbox tray.

---

## Right-Click Favorites, Quick-Add & File Explorer Binder

- **Right-click anywhere on the canvas** to open the smart context menu (it automatically stays inside window boundaries). Sticky Note sits at the top of Quick Add, and you can **star any node into Favorites** or pin it into your personal **Quick Add** list right from the category submenu.
- **File Explorer Binder:** Open the left drawer -> **Explorer** tab to browse large local project folders lazily level-by-level, open chapters directly in Zen Editor, attach files as Canon locks, or click **Dolphin** to reveal any file in your desktop file manager.

---

## Quick Troubleshooting Rules for Beginners

1. **Output feels generic or "AI-ish"?** Add an **Anti-Slop Blacklist** + **Voice DNA** card with 3 paragraphs of your own writing, and wire both into **AI Synthesizer** and **Zero-AI Slop Gate**.
2. **Draft wandered off-topic?** Tighten your **Beat Sheet / Outline** into 5-6 concrete, numbered physical actions or claims instead of vague summaries.
3. **Local model losing track of earlier chapters?** Drop a **Memory Bank** on the board with `Auto-absorb` checked and wire its `Memory Canon` output into your Drafter or Chat Architect.
4. **Love a specific paragraph and don't want the rewriter touching it?** Open **Manuscript & Telemetry Studio -> Open Zen Editor**, highlight those lines, and click **Lock Selected** (`[[LOCK]]...[[/LOCK]]`).
5. **Want zero AI at all?** Switch **Engine -> Offline Zero-AI**. Every context card, outline, Slop Gate score, Craft X-Ray highlight, Read Aloud, Word Sprint Timer, and export still works 100% locally.
