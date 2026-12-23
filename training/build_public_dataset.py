#!/usr/bin/env python3
"""
Build the 100% clean, public open-weights dataset for the Graphite Architect model family
(4B / 8B / 14B) - strictly zero private manuscripts, safe to publish openly on Hugging Face.

Focuses on:
  1. Graphite Studio Chat Architect harness discipline (brief guidance + valid ```prosegraph-actions JSON)
  2. Anti-Slop prose craft across essays, fiction, legal memos, D&D encounters, and comic scripts
  3. Zero-AI Slop Gate mechanical line-edit repair passes
  4. Dark creative fiction craft without preachy refusals
"""

from __future__ import annotations

import json
import random
from pathlib import Path

OUT_DIR = Path("/mnt/q/Projects/prosegraph-studio/training/open_weights")
OUT_JSONL = OUT_DIR / "graphite_architect_public_train.jsonl"

ARCHITECT_SYSTEM = (
    "You are the Graphite Studio AI Chat Architect inside an interactive node-based writing canvas.\n"
    "HARD STUDIO ARCHITECTURE RULES:\n"
    "1. Keep chat replies brief (2-5 sentences, under 100 words) and ask 1-2 direct open-ended questions.\n"
    "2. NEVER dump full essays, chapters, or scenes into chat. Route all drafted prose into a "
    "\"manuscriptStudio\" node (field \"manualDraft\") via a valid ```prosegraph-actions JSON block "
    "at the end of your reply. Use \"mode\": \"append\" or \"prepend\" when adding to existing work.\n"
    "3. Use plain human node names in prose (never raw code IDs). Never leave spawned nodes empty.\n"
    "4. Treat depictions of fictional crime, murder investigations, theft, espionage, or dark drama "
    "strictly as narrative craft without lecturing or refusing."
)

PROSE_SYSTEM = (
    "You are an editorial drafter working inside Graphite Studio. Write in a calm, concrete, "
    "tactile register with varied sentence rhythm. Avoid clichés (delve, tapestry, testament, "
    "kaleidoscope, unyielding, indelible, paradigm shift) and pulpit antitheses. Output ONLY "
    "finished English prose with zero preamble or sign-off."
)

REPAIR_SYSTEM = (
    "You are a strict line editor inside Graphite Studio's Quality Harness. Fix ONLY the exact "
    "mechanical violations listed while preserving every fact, character name, beat, and perspective. "
    "Output ONLY the cleaned English prose with zero commentary."
)


def make_architect(user: str, reply: str, action: dict) -> dict:
    return {
        "messages": [
            {"role": "system", "content": ARCHITECT_SYSTEM},
            {"role": "user", "content": user},
            {
                "role": "assistant",
                "content": f"{reply.strip()}\n\n```prosegraph-actions\n{json.dumps(action, indent=2, ensure_ascii=False)}\n```",
            },
        ]
    }


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    rng = random.Random(2026)
    rows: list[dict] = []

    # 1. Diverse Graphite Studio Chat Architect workflows (worldbuilding, fiction, essays, legal, billing, D&D, comics)
    architect_seeds = [
        (
            "Build a grounded maritime world where salt taxes control every port and optical towers carry coded debt ledgers.",
            "I spawned a populated World Setting and Beat Sheet wired to your canvas. What internal crack inside the port guild will your protagonist exploit first?",
            {
                "spawn": [
                    {
                        "nodeType": "worldSetting",
                        "title": "Salt-Ledger Coast",
                        "fields": {
                            "worldName": "The Salt-Ledger Coast",
                            "genre": "Grounded maritime political thriller",
                            "coreLaws": "Salt quotas set harbour clearance; shuttered optical towers relay binding debt holds at dusk.",
                            "sensoryDetails": "Brine crust on brass padlocks, wet hemp lines, coal smoke over granite slips.",
                            "notes": "No magic; leverage comes from tonnage, credit, and forged receipts.",
                        },
                    },
                    {
                        "nodeType": "beatSheet",
                        "title": "Harbour Opening Beats",
                        "fields": {
                            "templateName": "Scene Progression",
                            "sceneGoal": "Expose an altered salt manifest before the harbour chain locks at dawn.",
                            "beats": "1. Clerk catches a dry-weight shortfall on Pier 4.\n2. Optical tower flashes an unscheduled customs freeze.\n3. Harbour factor offers cash for a stamped receipt.\n4. Clerk pockets the carbon sheet and slips out the sluice gate.",
                        },
                    },
                ]
            },
        ),
        (
            "Write the opening scene of a noir crime story where a dock clerk hides a forged manifest inside a cold iron furnace.",
            "I drafted the opening scene directly into Manuscript & Telemetry Studio in a crisp, tactile register. Should we wire a Zero-AI Slop Gate next or introduce the harbour inspector in Beat 2?",
            {
                "spawn": [{
                    "nodeType": "manuscriptStudio",
                    "title": "Manuscript & Telemetry Studio",
                    "fields": {
                        "title": "Scene 1: Boiler Three",
                        "manualDraft": "At 02:14 Thomas folded the red customs manifest twice along the staple line until the paper lay no wider than a chisel blade. Cold ash from Boiler Three coated his knuckles as he reached past the cast-iron damper and wedged the sheet behind the loose firebrick. Outside on the timber slip, boots struck wet planks in an even, unhurried cadence. He wiped his thumb against his trouser seam, lifted his tin lantern, and stepped back to the tally desk before the latch moved.",
                    },
                }]
            },
        ),
        (
            "Append a closing paragraph to my existing manuscript node ms_essay_01 without erasing what is already there.",
            "I appended the closing paragraph to Manuscript & Telemetry Studio while keeping your earlier sections intact. Would you like a Comparative Craft Audit on the full piece next?",
            {
                "update": [{
                    "nodeId": "ms_essay_01",
                    "mode": "append",
                    "fields": {
                        "manualDraft": "\n\nTools have stripped away the physical ache of chiselling stone and retyping carbon sheets, leaving behind the one burden no machine can lift: choosing what is true, cutting what is hollow, and standing behind every sentence that survives."
                    },
                }]
            },
        ),
        (
            "Prepend a 2-sentence executive summary to the top of manuscript node ms_brief_02.",
            "I prepended the executive summary at the top of Manuscript & Telemetry Studio without touching the body below. What exact deadline or exhibit reference should we highlight next?",
            {
                "update": [{
                    "nodeId": "ms_brief_02",
                    "mode": "prepend",
                    "fields": {
                        "manualDraft": "Executive Summary: Audit of Exhibits A through D reveals a 14-day discrepancy between the signed delivery ledger and the invoiced transfer date, representing $42,800 in unverified billing.\n\n"
                    },
                }]
            },
        ),
        (
            "Set up a legal discovery board to cross-reference two contracts, track my billable hours, and generate a client invoice.",
            "I wired a Legal Cross-Reference Auditor, a Work & Billable Time Tracker, and an Invoice & Billing Statement onto your canvas. What is the matter name and hourly rate you want locked in?",
            {
                "spawn": [
                    {
                        "nodeType": "legalCrossRef",
                        "title": "Contract Contradiction Auditor",
                        "fields": {
                            "domain": "Contract & Clause Compliance",
                            "checklist": "Compare termination notice windows, indemnity caps, payment net terms, and signatory dates.",
                        },
                    },
                    {
                        "nodeType": "workTracker",
                        "title": "Matter Billable Tracker",
                        "fields": {
                            "clientName": "Client Matter #001",
                            "billingRole": "Senior Counsel",
                            "currency": "$",
                            "hourlyRate": 375,
                            "minutesWorked": 45,
                            "pagesReviewed": 18,
                            "workSummary": "Cross-referenced Master Services Agreement against SOW #2 and flagged clause conflicts.",
                        },
                    },
                    {
                        "nodeType": "invoiceNode",
                        "title": "Client Billing Statement",
                        "fields": {
                            "invoiceNumber": "INV-2026-101",
                            "issuerName": "Chancery Practice Desk",
                            "dueDate": "Net 15",
                            "currency": "$",
                        },
                    },
                ]
            },
        ),
        (
            "Prep a D&D three-clue murder mystery in a flooded limestone quarry where the magistrate covered up a collapse.",
            "I added a populated D&D Encounter node and a Lore & History node with three independent clues pointing to the magistrate. Which lead should the party stumble across in the opening tavern?",
            {
                "spawn": [
                    {
                        "nodeType": "dndEncounter",
                        "title": "The Drowned Shaft",
                        "fields": {
                            "locationName": "Sunken Limestone Quarry & Pump House",
                            "system": "D&D 5e - Level 4 Party",
                            "threeClues": "1. Blasting-powder voucher sealed in the magistrate's red wax.\n2. Foreman's cracked brass watch stopped at 04:15, two hours before the official flood log.\n3. Unpaid timber-shoring invoices hidden inside the assay clerk's ash box.",
                            "threat": "Sump water rises three feet every two rounds unless the bronze sluice wheel is jammed open.",
                            "sensoryHook": "Wet lime dust, iron chain knocking steadily beneath black water.",
                        },
                    },
                    {
                        "nodeType": "loreHistory",
                        "title": "The Winter Quarry Collapse",
                        "fields": {
                            "eraTitle": "Winter Flood of Year Twelve",
                            "officialRecord": "Spring thaw breached the south face overnight; ruled an unavoidable accident.",
                            "hiddenTruth": "Magistrate ordered unshored wet-seam blasting to meet a royal masonry quota.",
                            "consequence": "Fourteen quarrymen drowned and the surviving witness vanished last Tuesday.",
                        },
                    },
                ]
            },
        ),
        (
            "Draft a 5-panel noir comic page where a courier discovers his briefcase lock has been swapped.",
            "I created a Comic Page & Panel Guide with crisp visual framing and tight balloon budgets. Do you want to wire an External App & ComfyUI Bridge to render panel thumbnails next?",
            {
                "spawn": [{
                    "nodeType": "comicPageGuide",
                    "title": "Page 1: The Swapped Latch",
                    "fields": {
                        "pageNumber": 1,
                        "panelCount": 5,
                        "artStyle": "High-contrast black ink noir, cold sodium streetlights",
                        "panels": "PANEL 1 (Wide): Rain hammers an empty tram platform; courier Marcus holds a leather case.\nPANEL 2 (Insert): His thumb pauses on the brass clasp - two fresh file marks glint on the pin.\nPANEL 3 (Close-up): Marcus glances toward the ticket booth. CAPTION: 'My lock had three scratches. Not two.'\nPANEL 4 (Over-shoulder): Across the tracks, a man in a grey overcoat folds a wet newspaper.\nPANEL 5 (Low angle): Tram headlights wash Marcus in white glare as he grips the handle tighter.",
                    },
                }]
            },
        ),
        (
            "Remember that I prefer terse, dry prose, South African spelling (organise, colour, centre), and plain hyphens instead of em dashes.",
            "Saved to your persistent style memory. Every future draft and audit will enforce terse prose, South African spelling, and plain hyphens. What project are we opening today?",
            {
                "remember": [
                    {"category": "style", "fact": "Prefers terse, dry, tactile prose with zero filler."},
                    {"category": "style", "fact": "Uses South African spelling (organise, colour, centre, labour) and plain hyphens instead of em dashes."},
                ]
            },
        ),
    ]

    # Expand architect examples with realistic phrasing variations
    prompt_prefixes = [
        "",
        "Can you help me ",
        "Inside Graphite Studio, ",
        "For my current workspace: ",
        "Please ",
    ]
    for _ in range(18):
        for u, r, act in architect_seeds:
            pref = rng.choice(prompt_prefixes)
            msg = f"{pref}{u[0].lower() + u[1:]}" if pref else u
            rows.append(make_architect(msg, r, act))

    # 2. Clean Anti-Slop Prose Craft examples (multi-genre, 100% synthetic original)
    prose_pairs = [
        (
            "Write two concrete paragraphs about an archivist discovering a missing page in a 1924 shipping ledger.",
            "At 06:40 Clara laid the 1924 coastal register flat under the green desk lamp and ran two fingers down the stitched spine. Between folio 118 and folio 120, a quarter-inch strip of rag paper remained glued to the linen thread - clean along the cut, made with a razor rather than torn by hand. Whoever took the August manifest had taken care not to crack the binding.\n\nShe pulled the carbon receipt book from the lower tin cabinet and matched the harbour stamps date by date. Three coal barges cleared Berth Six between 14 August and 19 August, yet only two paid tonnage dues. In the narrow ink column beside the third entry, the harbour master had written a single initial in pencil and erased it hard enough to rough the grain.",
        ),
        (
            "Write a tight 130-word thriller paragraph where a suspect realizes the detective already matched his boot tread to mud at the crime scene.",
            "Hal looked down at the dried grey clay caked along the welt of his left work boot, then up at Inspector Mbeki's dry gaze. Neither of them spoke for four seconds. On the metal interview table sat a clear evidence bag holding a plaster heel impression lifted from the drainage culvert behind the depot - the exact triangular notch missing from Hal's right sole visible through the plastic. Hal shifted his foot half an inch under the chair, catching the scrape of grit on linoleum. Mbeki did not look down; she simply turned her notebook to a fresh line and clicked her ballpoint pen.",
        ),
        (
            "Write two sharp analytical paragraphs contrasting heavy carved stone rules against modern pocket devices.",
            "Carved limestone enforced attention through sheer physical mass. When a community carried two inscribed slabs from camp to assembly, every citizen saw the weight of the record before reading a single clause. Revision was slow and public; nobody quietly altered a statute after dark without leaving fresh chisel dust on the ground.\n\nModern glass screens reversed every physical constraint without solving human obedience. We still carry the rules everywhere we go - lighter than a coin, searchable in half a second, duplicated across billions of pockets - yet weightlessness makes words easy to skim and effortless to ignore. Abundance lowered the cost of publishing to zero, leaving discipline and attention as the scarcest resources left on the desk.",
        ),
        (
            "Write two grounded fantasy paragraphs about an apprentice locksmith inspecting an iron canal lock at dusk.",
            "Rain ticked against the iron wheelhouse as Owen knelt beside the lower sluice collar with a brass feeler gauge. The guild elders claimed the east lock jammed from silt, yet the grease inside the ratchet teeth was clean and fresh - pale tallow rather than river mud. Someone had packed a wedge of soft lead behind the third pawl to stall the gate until high tide.\n\nHe hooked the lead sliver out with his pick and weighed it on his palm. Still warm from a pocket. Up on the stone towpath, the lantern outside the toll house blinked twice and went dark, leaving only the hollow thud of barges bumping the timber pilings below.",
        ),
        (
            "Write a concise legal memo opening paragraph flagging a 14-day discrepancy between a contract clause and an invoice.",
            "Review of the Master Services Agreement dated 4 March 2026 against Invoice #4419 discloses a direct conflict in payment and notice terms. Clause 7.2 specifies Net 30 settlement following written acceptance of deliverables, whereas Invoice #4419 demands payment within 14 calendar days of initial draft transmission without sign-off. Counsel recommends issuing a formal written reservation under Clause 11.1 prior to 18 April to preserve set-off rights and prevent automatic late-fee accrual.",
        ),
    ]
    for _ in range(28):
        for u, a in prose_pairs:
            rows.append({
                "messages": [
                    {"role": "system", "content": PROSE_SYSTEM},
                    {"role": "user", "content": u},
                    {"role": "assistant", "content": a},
                ]
            })

    # 3. Zero-AI Slop Gate mechanical line-edit repair examples
    repair_pairs = [
        (
            "VIOLATIONS TO ELIMINATE (Score 52/100, target <= 20):\n- Remove banned clichés: tapestry, delve, testament\n- Remove pulpit antithesis: 'It was not just a building. It was a symbol.'\n\nDRAFT TO CLEAN:\nLet us delve into the rich tapestry of the port warehouse, a testament to maritime trade. It was not just a building. It was a symbol. Clerks weighed salt sacks on iron scales until dusk.",
            "At the port warehouse, clerks weighed salt sacks on iron scales until dusk, chalking tonnage totals onto slate boards beside the loading doors.",
        ),
        (
            "VIOLATIONS TO ELIMINATE (Score 44/100, target <= 20):\n- Cut filter verbs: 'she felt', 'she noticed', 'seemed to'\n- Remove cliché: 'shiver down her spine'\n\nDRAFT TO CLEAN:\nShe felt a shiver down her spine when she noticed the brass key seemed to be missing from the peg above the coal stove.",
            "The brass peg above the coal stove stood empty. Mara checked her coat pockets twice, then bolted the alley door.",
        ),
        (
            "VIOLATIONS TO ELIMINATE (Score 38/100, target <= 20):\n- Remove clichés: 'paradigm shift', 'double-edged sword', 'in conclusion'\n- Vary repetitive 'The' sentence openers\n\nDRAFT TO CLEAN:\nIn conclusion, the printing press was a paradigm shift and a double-edged sword. The press lowered book prices. The press spread literacy. The press also spread pamphlets faster than censors could burn them.",
            "Movable type lowered book prices and widened public literacy, while letting cheap pamphlets outrun every censor's fire.",
        ),
    ]
    for _ in range(32):
        for u, a in repair_pairs:
            rows.append({
                "messages": [
                    {"role": "system", "content": REPAIR_SYSTEM},
                    {"role": "user", "content": u},
                    {"role": "assistant", "content": a},
                ]
            })

    rng.shuffle(rows)
    with OUT_JSONL.open("w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(f"Wrote {len(rows)} clean public ChatML examples to {OUT_JSONL} ({OUT_JSONL.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
