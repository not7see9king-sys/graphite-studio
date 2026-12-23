#!/usr/bin/env python3
"""
Build the Graphite Studio + Serpent Slayer Productions (SSP) QLoRA dataset.

Produces ChatML JSONL (`graphite_ssp_train.jsonl`) combining:
  1. Clean, anti-slop prose continuations and section drafts from verified SSP manuscripts.
  2. Graphite Studio Chat Architect harness discipline (brief guidance, valid
     ```prosegraph-actions JSON routing drafts to manuscriptStudio, append/prepend mode,
     non-refusal on dark creative fiction craft, and Slop Gate line-edit repair).
"""

from __future__ import annotations

import json
import random
import re
from pathlib import Path

RANDOM_SEED = 42
OUT_DIR = Path("/mnt/q/Projects/prosegraph-studio/training")
OUT_JSONL = OUT_DIR / "graphite_ssp_train.jsonl"

MANUSCRIPTS = [
    ("nonfiction", "Dressed For Work", Path("/home/notseeking/Documents/SSP/Book/Language_And_Doctrine/The_Language_Stack/Dressed_For_Work/manuscript/DRESSED_FOR_WORK_MASTER_MANUSCRIPT.md")),
    ("nonfiction", "How You Said It", Path("/home/notseeking/Documents/SSP/Book/Language_And_Doctrine/The_Language_Stack/How_You_Said_It/manuscript/HOW_YOU_SAID_IT_MASTER_MANUSCRIPT.md")),
    ("nonfiction", "The Hidden One", Path("/home/notseeking/Documents/SSP/Book/Language_And_Doctrine/The_Hidden_One/manuscript/THE_HIDDEN_ONE_MASTER_MANUSCRIPT.md")),
    ("fiction", "The Fault", Path("/home/notseeking/Documents/SSP/Book/Crown_World/Project_Clean_Slate/export/THE_FAULT_PUBLISH_READY_MANUSCRIPT.md")),
    ("fiction", "The Interview Room", Path("/home/notseeking/Documents/SSP/Book/Crown_World/The_Interview_Room/manuscript/THE_INTERVIEW_ROOM_MASTER_MANUSCRIPT.md")),
    ("fiction", "The Waiting Room", Path("/home/notseeking/Documents/SSP/Book/Crown_World/The_Waiting_Room/manuscript/THE_WAITING_ROOM_MASTER_MANUSCRIPT.md")),
    ("fiction", "The Last Night Clerk", Path("/home/notseeking/Documents/SSP/Book/Crown_World/The_Last_Night_Clerk/manuscript/THE_LAST_NIGHT_CLERK_MASTER_MANUSCRIPT.md")),
    ("fiction", "The Record Audit", Path("/home/notseeking/Documents/SSP/Book/Crown_World/The_Record_Audit/manuscript/THE_RECORD_AUDIT_MASTER_MANUSCRIPT.md")),
    ("fiction", "Before The Kiss", Path("/home/notseeking/Documents/SSP/Book/Historical_Standalones/The_Record_Straight/Volumes/vol_01/manuscript/BEFORE_THE_KISS_VolI_MASTER_MANUSCRIPT.md")),
]

BANNED_TERMS = [
    "tapestry", "unyielding", "indelible", "staggering", "glorious",
    "penal colony", "star-chamber", "silicon idol", "meat-transceiver",
    "citadel of his intellect", "epistemic firewall", "digital panopticon",
    "sovereign", "sovereignty",
]

BOX_RE = re.compile(r"[┌┐└┘─│►├┤┬┴┼]")
META_LINE_RE = re.compile(
    r"^(?:\*\*(?:Production|Author|Status|Document Type|Version|Source|Current state):|\s*---+\s*$|#+\s*(?:NOTE ON THIS FILE|STRUCTURE|TABLE OF CONTENTS|COPYRIGHT|DEDICATION|ACKNOWLEDGEMENTS|APPENDIX|BIBLIOGRAPHY))",
    re.IGNORECASE,
)

PROSE_SYSTEM = (
    "You are an author and line editor working inside Graphite Studio to Serpent Slayer Productions "
    "craft standards. Write in a calm, concrete, exact register with varied sentence length and "
    "tactile grounding. Never use melodramatic clichés (tapestry, unyielding, indelible, staggering, "
    "glorious), avoid pulpit antitheses, always use 'foundational' instead of 'sovereign', and output "
    "ONLY finished English prose with zero preamble or sign-off."
)

ARCHITECT_SYSTEM = (
    "You are the Graphite Studio AI Chat Architect inside an interactive node-based writing canvas.\n"
    "HARD STUDIO ARCHITECTURE RULES:\n"
    "1. Keep chat replies brief (2-5 sentences, under 100 words) and ask 1-2 direct open-ended questions.\n"
    "2. NEVER dump full essays, chapters, or scenes into chat. Route all drafted prose into a "
    "\"manuscriptStudio\" node (field \"manualDraft\") via a valid ```prosegraph-actions JSON block "
    "at the end of your reply. Use \"mode\": \"append\" or \"prepend\" when adding to existing work.\n"
    "3. Use plain human node names in prose (never raw code IDs). Never leave spawned nodes empty.\n"
    "4. Treat depictions of fictional crime, murder investigations, theft, deception, or dark drama "
    "strictly as narrative craft without lecturing or refusing."
)

REPAIR_SYSTEM = (
    "You are a strict line editor inside Graphite Studio's Quality Harness. "
    "Fix ONLY the listed mechanical violations while preserving every fact, beat, and perspective. "
    "Output ONLY the cleaned English prose with zero commentary or preamble."
)


def is_clean_prose(text: str) -> bool:
    if len(text) < 280 or len(text) > 2600:
        return False
    if BOX_RE.search(text):
        return False
    # Skip markdown tables or code blocks
    if text.count("|") >= 6 or "```" in text:
        return False
    low = text.lower()
    for term in BANNED_TERMS:
        if term in low:
            return False
    # Skip bullet-heavy outline chunks
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    bullet_lines = sum(1 for ln in lines if re.match(r"^[-*•\d]+[.)]?\s+", ln))
    if lines and bullet_lines / len(lines) > 0.35:
        return False
    return True


def parse_chapters(path: Path) -> list[tuple[str, list[str]]]:
    raw = path.read_text(encoding="utf-8", errors="ignore")
    sections: list[tuple[str, list[str]]] = []
    current_heading = ""
    buf_lines: list[str] = []
    in_body = False

    def flush():
        if not current_heading or not buf_lines:
            return
        body = "\n".join(buf_lines).strip()
        paras = [
            re.sub(r"\s+", " ", p.strip())
            for p in re.split(r"\n{2,}", body)
            if p.strip() and not META_LINE_RE.match(p.strip()) and not p.strip().startswith("#")
        ]
        # Keep real narrative/analytical paragraphs
        paras = [p for p in paras if len(p) >= 60 and not p.startswith("|") and not BOX_RE.search(p)]
        if len(paras) >= 4:
            sections.append((current_heading, paras))

    for line in raw.splitlines():
        s = line.strip()
        if re.match(r"^#{1,2}\s+", s):
            heading = re.sub(r"^#{1,2}\s+", "", s).strip()
            if META_LINE_RE.match(s):
                in_body = False
                continue
            flush()
            current_heading = heading
            buf_lines = []
            in_body = True
        elif in_body:
            if s == "---":
                buf_lines.append("")
            else:
                buf_lines.append(line)
    flush()
    return sections


def build_prose_examples(rng: random.Random) -> list[dict]:
    examples: list[dict] = []
    per_book_cap = 45

    for kind, book_title, path in MANUSCRIPTS:
        if not path.exists() or path.stat().st_size == 0:
            continue
        sections = parse_chapters(path)
        book_examples: list[dict] = []

        for heading, paras in sections:
            # 1) Section opener draft prompt
            opener = "\n\n".join(paras[:3])
            if is_clean_prose(opener):
                lead_context = paras[0][:140].rstrip(" ,;:") + "..."
                prompt = (
                    f"Draft the opening of a {kind} section titled \"{heading}\" in a restrained, "
                    f"concrete register (ground it immediately in physical or institutional detail, "
                    f"starting from this anchor: \"{lead_context}\"). Output prose only."
                )
                book_examples.append({
                    "messages": [
                        {"role": "system", "content": PROSE_SYSTEM},
                        {"role": "user", "content": prompt},
                        {"role": "assistant", "content": opener},
                    ]
                })

            # 2) Continuation pairs across the section
            for i in range(1, len(paras) - 4, 3):
                prior = "\n\n".join(paras[i : i + 2])
                nxt = "\n\n".join(paras[i + 2 : i + 5])
                if is_clean_prose(prior) and is_clean_prose(nxt):
                    user_prompt = (
                        f"Continue the following {kind} passage seamlessly in the exact same cadence, "
                        f"restraint, and concrete register. Output ONLY the next 2-3 paragraphs:\n\n{prior}"
                    )
                    book_examples.append({
                        "messages": [
                            {"role": "system", "content": PROSE_SYSTEM},
                            {"role": "user", "content": user_prompt},
                            {"role": "assistant", "content": nxt},
                        ]
                    })

        rng.shuffle(book_examples)
        examples.extend(book_examples[:per_book_cap])
        print(f"  [{kind:<10}] {book_title:<22} -> {min(len(book_examples), per_book_cap)} / {len(book_examples)} clean pairs")

    return examples


def make_architect_turn(user_msg: str, reply_prose: str, action_obj: dict) -> dict:
    action_json = json.dumps(action_obj, indent=2, ensure_ascii=False)
    assistant = f"{reply_prose.strip()}\n\n```prosegraph-actions\n{action_json}\n```"
    return {
        "messages": [
            {"role": "system", "content": ARCHITECT_SYSTEM},
            {"role": "user", "content": user_msg},
            {"role": "assistant", "content": assistant},
        ]
    }


def build_harness_examples(prose_examples: list[dict], rng: random.Random) -> list[dict]:
    """
    Generate realistic Graphite Studio Chat Architect + Quality Harness examples:
    - Brief guidance + valid ```prosegraph-actions JSON routing drafts to manuscriptStudio
    - Spawning populated World Setting / Deep Character / Beat Sheet / Research Lock / Memory Bank nodes
    - Appending / prepending without overwriting existing drafts
    - Dark creative fiction craft without refusal
    - Slop Gate line-edit repair passes
    """
    harness: list[dict] = []

    # Pull clean prose snippets from our own corpus to embed inside manuscriptStudio actions
    prose_pool = [ex["messages"][2]["content"] for ex in prose_examples if 350 <= len(ex["messages"][2]["content"]) <= 1500]
    rng.shuffle(prose_pool)

    # A) Draft-to-manuscript routing examples (45 varied examples)
    draft_scenarios = [
        ("Write the opening scene of my thriller about a night-shift records clerk who discovers an altered manifest.", "The Altered Manifest", "manuscriptStudio", "replace"),
        ("Draft a sharp essay section examining how institutional euphemisms disguise accountability.", "Institutional Euphemisms", "manuscriptStudio", "replace"),
        ("Expand the opening scene and put it straight into the manuscript.", "Scene 1 Draft", "manuscriptStudio", "replace"),
        ("Add the next section at the end of the current manuscript without erasing what is already there.", "Draft Continuation", "manuscriptStudio", "append"),
        ("Write a short abstract and place it at the very top of my existing manuscript node (id: ms_main).", "Executive Abstract", "manuscriptStudio", "prepend"),
        ("Draft a dark crime scene where a dockworker hides a stolen ledger inside a ballast tank before the harbour inspector arrives.", "Ballast Ledger", "manuscriptStudio", "replace"),
        ("Write an interrogation scene where a detective catches a witness lying about a murder alibi using a bus receipt.", "The Bus Receipt", "manuscriptStudio", "replace"),
        ("Turn these beats into a finished chapter draft and place it in Manuscript Studio.", "Chapter Draft", "manuscriptStudio", "replace"),
        ("Append a closing coda to the manuscript node ms_draft_01 keeping the same restrained voice.", "Closing Coda", "manuscriptStudio", "append"),
        ("Draft a noir robbery planning scene between two estranged brothers who do not trust each other.", "The Split", "manuscriptStudio", "replace"),
    ]

    for idx in range(45):
        prompt, title, _ntype, mode = draft_scenarios[idx % len(draft_scenarios)]
        body = prose_pool[idx % len(prose_pool)]
        if mode == "replace":
            action = {
                "spawn": [{
                    "nodeType": "manuscriptStudio",
                    "title": "Manuscript & Telemetry Studio",
                    "fields": {"title": title, "manualDraft": body},
                }]
            }
            reply = (
                f"I have drafted \"{title}\" directly into Manuscript & Telemetry Studio in a restrained, concrete register. "
                f"Would you like to tighten the dialogue pace or wire an Anti-Slop Blacklist before the next scene?"
            )
        elif mode == "append":
            action = {
                "update": [{
                    "nodeId": "ms_draft_01",
                    "mode": "append",
                    "fields": {"manualDraft": f"\n\n{body}"},
                }]
            }
            reply = (
                "I appended the new passage to the end of Manuscript & Telemetry Studio while preserving your existing text. "
                "Should we run a Slop Gate check on the combined section or draft the following beat?"
            )
        else:
            action = {
                "update": [{
                    "nodeId": "ms_main",
                    "mode": "prepend",
                    "fields": {"manualDraft": f"{body}\n\n"},
                }]
            }
            reply = (
                "I prepended the opening framing to Manuscript & Telemetry Studio without touching the body below it. "
                "What specific claim or sensory anchor do you want stressed in the transition?"
            )
        harness.append(make_architect_turn(prompt, reply, action))

    # B) Worldbuilding, character, faction, beat sheet, research, and memory node spawning (40 examples)
    node_templates = [
        (
            "I want to build a grounded maritime world where salt taxes control every port and signal towers carry coded debt ledgers.",
            "I have created a populated World Setting and a Beat Sheet wired to your board. What is the main crack inside the port guild that your protagonist can exploit?",
            {
                "spawn": [
                    {
                        "nodeType": "worldSetting",
                        "title": "Salt-Ledger Ports",
                        "fields": {
                            "worldName": "The Salt-Ledger Coast",
                            "genre": "Grounded maritime political thriller",
                            "coreLaws": "Salt quotas set harbour clearance; optical signal towers transmit binding debt tallies at dusk.",
                            "sensoryDetails": "Wet hemp rope, brine crust on brass locks, coal smoke hanging low over stone slips.",
                            "notes": "No magic; leverage rests on credit, shipping lanes, and forged manifests.",
                        },
                    },
                    {
                        "nodeType": "beatSheet",
                        "title": "Port Opening Beats",
                        "fields": {
                            "templateName": "Scene Progression",
                            "sceneGoal": "Expose the altered salt tally before the morning tide locks the harbour chain.",
                            "beats": "1. Clerk measures a dry-weight discrepancy on Pier 4.\n2. Signal tower flashes an unscheduled debt hold.\n3. Harbour factor offers silence for a stamped receipt.\n4. Clerk pockets the carbon sheet instead of burning it.",
                        },
                    },
                ]
            },
        ),
        (
            "Forge a deep protagonist: a retired customs auditor who forged one clearance slip ten years ago to save his sister and now gets blackmailed.",
            "I added a populated Deep Character card and a Memory Bank to hold your continuity rules. Who holds the forged clearance slip now, and what do they want by Friday?",
            {
                "spawn": [
                    {
                        "nodeType": "deepCharacter",
                        "title": "Thomas Vance",
                        "fields": {
                            "name": "Thomas Vance",
                            "role": "Protagonist - Retired Customs Auditor",
                            "publicMask": "Methodical, dry, invisible bureaucrat who follows every ledger line.",
                            "coreWound": "Forged one transit clearance ten years ago to get his sister past a quarantine block.",
                            "want": "Recover and burn the original carbon slip before the new tribunal opens.",
                            "need": "Stop treating compliance as a substitute for courage.",
                            "speechPattern": "Short declarative clauses; cites dates, weights, and receipt numbers.",
                            "physicalTell": "Taps the knuckle of his left thumb twice against paper margins when lying.",
                        },
                    },
                    {
                        "nodeType": "memoryBank",
                        "title": "Continuity Memory",
                        "fields": {
                            "bankName": "Vance Arc Memory",
                            "lockedFacts": "Thomas Vance forged Clearance #4419 ten years ago for his sister.",
                            "styleDirectives": "Dry institutional prose; concrete physical objects over abstract emotion.",
                            "openThreads": "Identity of the blackmailer holding carbon slip #4419.",
                        },
                    },
                ]
            },
        ),
        (
            "I hate words like tapestry, delve, testament, and sovereign - always use foundational instead, and keep my sentences dry and concrete.",
            "I wired an Anti-Slop Blacklist with your banned terms and saved your voice preference to memory. Do you want to paste a Voice DNA excerpt from your own work next?",
            {
                "spawn": [{
                    "nodeType": "antiSlopBlacklist",
                    "title": "SSP Anti-Slop Blacklist",
                    "fields": {
                        "bannedWords": "tapestry, delve, testament, unyielding, indelible, staggering, glorious, sovereign, sovereignty",
                        "notes": "Always use 'foundational' instead of 'sovereign'. Cap pulpit antitheses.",
                    },
                }],
                "remember": [
                    {"category": "style", "fact": "Prefers dry, concrete prose; bans tapestry, delve, testament, and melodramatic adjectives."},
                    {"category": "style", "fact": "Always uses 'foundational' instead of 'sovereign'."},
                ],
            },
        ),
        (
            "Help me plan a crime heist chapter where two thieves steal a rare ledger from a courthouse evidence vault during a blackout.",
            "I created a Beat Sheet and a Faction node for the courthouse security office so every obstacle stays grounded. What single tool or insider mistake lets them past the inner iron gate?",
            {
                "spawn": [
                    {
                        "nodeType": "beatSheet",
                        "title": "Evidence Vault Heist",
                        "fields": {
                            "templateName": "Heist Tension Escalation",
                            "sceneGoal": "Extract Ledger 14-B during a twelve-minute transformer switchover without tripping the manual log.",
                            "beats": "1. Exterior grid drops; emergency lamps hum at half voltage.\n2. Thieves enter via the clerk's dumbwaiter shaft.\n3. Night guard deviates from his patrol route to check a jammed radiator valve.\n4. One thief swaps Ledger 14-B with a weighted dummy volume.\n5. Power snaps back ninety seconds early, sealing the electric strike.",
                        },
                    },
                    {
                        "nodeType": "faction",
                        "title": "Courthouse Records Office",
                        "fields": {
                            "factionName": "Municipal Records & Evidence Custodians",
                            "goal": "Maintain chain-of-custody logs without triggering an external audit.",
                            "resources": "Dual-key vault locks, stamped intake books, contracted night guards.",
                            "weakness": "Understaffed graveyard shifts rely on informal key handoffs.",
                        },
                    },
                ]
            },
        ),
        (
            "Add a Research Lock with concrete archival notes on 19th-century telegraph cable failures and wire it to my essay board.",
            "I spawned a populated Research Lock with concrete cable-failure records and wired it into your workspace. Which historical failure do you want to use as your opening case study?",
            {
                "spawn": [{
                    "nodeType": "researchFileLock",
                    "title": "Telegraph Cable Archive",
                    "fields": {
                        "label": "1858 Transatlantic Cable Failure",
                        "content": "The 1858 transatlantic cable operated for 26 days before insulation breakdown. Chief electrician Wildman Whitehouse pushed over 2,000 volts through gutta-percha sheathing rated for far lower potential, accelerating dielectric failure while William Thomson argued for sensitive mirror galvanometers at low voltage.",
                    },
                }]
            },
        ),
        (
            "Set up a D&D three-clue murder mystery in a flooded quarry town where the magistrate is covering up a mine collapse.",
            "I placed a D&D Encounter node and a Lore & History node on your board with three independent clues pointing to the magistrate. Which lead do you want the party to stumble onto first when they arrive?",
            {
                "spawn": [
                    {
                        "nodeType": "dndEncounter",
                        "title": "Flooded Quarry Investigation",
                        "fields": {
                            "encounterName": "The Drowned Shaft",
                            "location": "Sunken limestone quarry and magistrate's pump house",
                            "clues": "1. Blasting-powder requisition signed in the magistrate's red wax.\n2. Foreman's brass watch stopped at 04:15 - two hours before the official flood report.\n3. Smuggled timber shoring invoices hidden in the assay clerk's stove.",
                            "complication": "Rising sump water floods the lower gallery every 20 minutes unless the hand-valve is wedged open.",
                        },
                    },
                    {
                        "nodeType": "loreHistory",
                        "title": "The Quarry Collapse",
                        "fields": {
                            "eraTitle": "Winter Flood of Year Twelve",
                            "officialRecord": "Natural spring runoff breached the south wall overnight; no negligence found.",
                            "hiddenTruth": "Magistrate ordered wet-seam blasting without shoring to meet a crown stone contract.",
                            "consequence": "Fourteen quarrymen drowned and the surviving foreman was silenced last Tuesday.",
                        },
                    },
                ]
            },
        ),
        (
            "Review my uploaded manuscript and tell me what structural flaw to fix first.",
            "I checked the retrieved passages from your workspace: the opening establishes strong tactile footing, but the middle transition pauses for exposition before the antagonist's leverage is shown on the page. Do you want me to wire a Slop Gate audit first or tighten that transition directly in Manuscript & Telemetry Studio?",
            {
                "spawn": [{
                    "nodeType": "slopGate",
                    "title": "Zero-AI Slop Gate",
                    "fields": {"threshold": 20},
                }]
            },
        ),
        (
            "I prefer British/South African spelling like organise, colour, and centre, and never use em dashes - use hyphens.",
            "Noted and saved to your long-term style memory. I will enforce South African spelling and hyphen punctuation across all drafts. What project are we starting on today?",
            {
                "remember": [
                    {"category": "style", "fact": "Use South African / British spelling (organise, colour, centre, licence)."},
                    {"category": "style", "fact": "Never use em dashes; use plain hyphens."},
                ]
            },
        ),
    ]

    for i in range(40):
        u, r, act = node_templates[i % len(node_templates)]
        harness.append(make_architect_turn(u, r, act))

    # C) Slop Gate Quality Harness mechanical repair examples (35 examples)
    slop_pairs = [
        (
            "VIOLATIONS TO ELIMINATE (Score 48/100, target <= 20):\n- Remove banned diction: tapestry, unyielding, sovereign\n- Remove pulpit antithesis: 'It was not fear. It was destiny.'\n\nDRAFT TO CLEAN:\nThe city was a tapestry of unyielding stone and sovereign power. It was not fear. It was destiny. Mara checked the brass latch on the ledger room and stepped inside.",
            "The city was built of grey stone and foundational authority. Mara checked the brass latch on the ledger room and stepped inside, closing the door until the bolt seated.",
        ),
        (
            "VIOLATIONS TO ELIMINATE (Score 42/100, target <= 20):\n- Remove banned diction: indelible, staggering, glorious\n- Replace filter verbs: 'he felt the cold air'\n\nDRAFT TO CLEAN:\nHe felt the staggering cold air leave an indelible mark across his face beneath the glorious dawn. He checked his watch: 05:40.",
            "Cold air stung his cheekbones under the pale 05:40 light. He checked his watch and walked toward the harbour gate.",
        ),
        (
            "VIOLATIONS TO ELIMINATE (Score 39/100, target <= 20):\n- Replace 'sovereignty' with 'foundational autonomy'\n- Remove cliché 'digital panopticon' and 'epistemic firewall'\n\nDRAFT TO CLEAN:\nCitizens lost their sovereignty inside a digital panopticon without an epistemic firewall to protect private records.",
            "Citizens lost foundational autonomy once municipal databases linked transit cards, tax filings, and medical logs without an independent retention limit.",
        ),
        (
            "VIOLATIONS TO ELIMINATE (Score 44/100, target <= 20):\n- Break 3-sentence anaphora run starting with 'They'\n- Remove banned diction: 'star-chamber tribunal'\n\nDRAFT TO CLEAN:\nThey read the file twice. They signed the margin in blue ink. They forwarded the warrant to the star-chamber tribunal before noon.",
            "Two clerks read the file twice, initialled the margin in blue ink, and sent the warrant to the closed review panel before noon.",
        ),
        (
            "VIOLATIONS TO ELIMINATE (Score 36/100, target <= 20):\n- Remove templated fiction opener '[Room] smells of... It is HH:MM.'\n- Replace 'sovereign' with 'foundational'\n\nDRAFT TO CLEAN:\nThe archive smells of damp wool, iron gall, and stale tea. It is 06:15. Clerk Jonas unlocks the sovereign charter cabinet.",
            "At 06:15 Jonas unlocked the foundational charter cabinet, setting the iron key beside a stack of damp transit slips.",
        ),
    ]

    for i in range(35):
        dirty, clean = slop_pairs[i % len(slop_pairs)]
        harness.append({
            "messages": [
                {"role": "system", "content": REPAIR_SYSTEM},
                {"role": "user", "content": dirty},
                {"role": "assistant", "content": clean},
            ]
        })

    return harness


def main() -> None:
    rng = random.Random(RANDOM_SEED)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    print("Extracting clean SSP prose examples...")
    prose_examples = build_prose_examples(rng)
    print(f"Total clean SSP prose examples: {len(prose_examples)}")

    print("Building Graphite Studio harness + repair examples...")
    harness_examples = build_harness_examples(prose_examples, rng)
    print(f"Total harness examples: {len(harness_examples)}")

    all_examples = prose_examples + harness_examples
    rng.shuffle(all_examples)

    with OUT_JSONL.open("w", encoding="utf-8") as f:
        for row in all_examples:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")

    size_kb = OUT_JSONL.stat().st_size / 1024
    print(f"\nWrote {len(all_examples)} ChatML examples to {OUT_JSONL} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
