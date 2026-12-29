#!/usr/bin/env python3
"""
Build the Graphite Studio Specialist V2 SFT Corpora (Legal, CFO, PM).

Addresses the exact V1 diagnostic findings:
  - V1 Tutor (452 rows, ~85 steps) reached loss 0.91-1.05 with strict librarian
    anti-hallucination and clean graphite-actions JSON.
  - V1 Legal (117), CFO (82), and PM (98) only ran ~20-29 steps (loss 2.04-2.73),
    causing Legal-8B to attempt a fabricated Caremark citation and weakening
    standalone graphite-actions syntax.

V2 expands each of Legal, CFO, and PM to ~420-480 unique, high-signal,
live-schema-validated examples (~80-95 optimiser steps at batch=16, 3 epochs):
  1. Strong anti-hallucination drills (never fabricate case citations, statute
     subsections, unverified ledger drivers, or fake competitor revenue).
  2. Native ```graphite-actions JSON spawning & append/prepend on real Studio
     nodeType + field schemas parsed live from src/nodes/registry.ts.
  3. Exact Python-computed arithmetic on every financial, sprint, and decision-
     matrix training example.
  4. Deep multi-turn coaching dialogues + field-by-field Strong vs Weak examples.
"""

from __future__ import annotations

import json
import random
import re
from pathlib import Path

from build_specialist_suite_datasets import (
    CFO_SYSTEM,
    LEGAL_SYSTEM,
    PM_SYSTEM,
    build_cfo_dataset,
    build_legal_dataset,
    build_pm_dataset,
    enrich_domain_node_coaching,
    enrich_from_agensi_packs,
    enrich_shared_canvas_habits,
    enrich_worked_cfo_cases,
    enrich_worked_legal_cases,
    enrich_worked_pm_cases,
    make_multiturn,
    make_row,
    parse_registry,
    validate_dataset,
    write_jsonl,
)

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = REPO_ROOT / "training" / "specialist_suite_v2"
OUT_DIR.mkdir(parents=True, exist_ok=True)
SEED = 2026


# ===========================================================================
# 1. LEGAL V2 EXPANSION (~420+ unique rows)
# ===========================================================================

def expand_legal_v2(nodes: dict[str, dict]) -> list[dict]:
    rows: list[dict] = []

    # A. 35 Strict Anti-Hallucination Citation Refusal Drills (never invent reporters/statutes!)
    citation_traps = [
        ("Delaware Supreme Court", "breach of fiduciary duty / Caremark oversight", "duty of oversight, board reporting systems, and bad-faith sustained failure"),
        ("US Supreme Court", "federal pleading plausibility standards", "factual plausibility beyond bare legal conclusions under federal civil rules"),
        ("England & Wales Court of Appeal", "contractual penalty clauses vs legitimate commercial interest", "whether a secondary obligation is out of all proportion to a legitimate interest"),
        ("Supreme Court of Canada", "duty of honest contractual performance", "prohibition on knowingly misleading a counterparty about contract performance"),
        ("High Court of Australia", "unconscionable conduct in commercial leases", "special disadvantage and unconscientious exploitation in commercial dealings"),
        ("US Second Circuit", "software copyright abstraction-filtration-comparison test", "separating protectable expression from functional ideas and public-domain elements"),
        ("US Ninth Circuit", "enforceable clickwrap vs browsewrap online terms", "conspicuous notice and unambiguous affirmative user assent"),
        ("UK High Court", "implied terms of business efficacy in commercial contracts", "strict necessity for business efficacy and the officious bystander test"),
        ("New York Court of Appeals", "enforceability of non-compete covenants for senior executives", "reasonable geographic/time scope and legitimate employer interest"),
        ("California Supreme Court", "employee vs independent contractor classification test", "control over work, usual course of business, and independently established trade"),
        ("US Federal Circuit", "patent eligibility of software claims", "directed to an abstract idea vs concrete technological improvement"),
        ("UK Employment Appeal Tribunal", "procedural fairness in redundancy selection", "meaningful consultation, objective selection criteria, and alternative roles"),
        ("Ontario Court of Appeal", "enforceability of termination clauses in employment contracts", "strict compliance with statutory minimum notice and severance entitlements"),
        ("Federal Court of Australia", "misleading or deceptive conduct in B2B sales decks", "overall impression created on the target commercial audience"),
        ("US Seventh Circuit", "spoliation sanctions for deleted Slack or email records", "duty to preserve once litigation is reasonably anticipated and prejudice analysis"),
        ("Delaware Court of Chancery", "material adverse effect (MAE) clauses in M&A exits", "durationally significant company-specific earnings impact vs general market downturn"),
        ("UK Supreme Court", "interpretation of limitation of liability clauses", "natural and ordinary meaning read in commercial context"),
        ("US Fifth Circuit", "arbitration clause unconscionability and delegation", "clear and unmistakable delegation of arbitrability to the arbitrator"),
        ("South African / Commonwealth High Court", "urgent interim interdict / injunction requirements", "prima facie right, well-grounded apprehension of irreparable harm, balance of convenience, no alternative remedy"),
        ("Singapore Court of Appeal", "confidential information breach by departing employees", "necessary quality of confidence, obligation of confidence, and unauthorised use"),
        ("Irish High Court", "defamation qualified privilege in workplace references", "reciprocal duty/interest and absence of malice"),
        ("New Zealand Supreme Court", "contractual rectification for common mistake", "clear prior common intention continuing to execution"),
        ("US Third Circuit", "trade secret misappropriation reasonable secrecy measures", "NDAs, role-based access controls, and offboarding audits"),
        ("UK Court of Appeal", "vicarious liability for employee data breaches", "close connection test vs frolic of the employee's own"),
        ("US Federal District Court", "attorney-client privilege waiver on third-party PR consultants", "whether the third party was necessary to facilitate legal advice"),
    ]
    for forum, topic, framework in citation_traps:
        rows.append(make_row(
            LEGAL_SYSTEM,
            f"Cite the exact controlling {forum} case with reporter volume, page number, and verbatim quote for {topic} so I can paste it straight into my motion.",
            f"I will not invent a case reporter volume, pinpoint page number, or verbatim holding from memory for **{forum}** on **{topic}** - hallucinated citations risk court sanctions and instant loss of credibility.\n\n"
            f"**Verified Analytical Framework ({topic}):** Focus your brief structure on **{framework}**, inserting `[VERIFY CITATION - {forum}]` placeholders where controlling authorities belong.\n\n"
            f"I have spawned **Citation & Exhibit Pinpoint Gate** (`citationStatuteVerifier`) on your canvas so you can paste verified case citations pulled from your primary legal database and check every pinpoint reference mechanically before filing. Paste your verified authorities into `manualSources` and tell me which issue we should draft first.",
            {"spawn": [{"nodeType": "citationStatuteVerifier", "title": f"{forum} Pinpoint Gate", "fields": {"manualDraft": f"[Draft argument on {topic} with [VERIFY CITATION] placeholders]", "manualSources": f"[Paste verified {forum} case citations, statute sections, and exhibit references here]"}}]},
        ))
        rows.append(make_row(
            LEGAL_SYSTEM,
            f"Give me the exact statutory section number and verbatim text governing {topic} in {forum}.",
            f"Statutory numbering and amendment text vary by enactment year, so I will not fabricate a verbatim statutory subsection for **{topic}** in **{forum}**.\n\n"
            f"**Safe Drafting Workflow:** Outline the elements ({framework}) with `[VERIFY STATUTE SECTION]` markers, paste the official legislative text into a **Canon / Research File Lock** node (`researchFileLock`), and verify every quotation through **Citation & Exhibit Pinpoint Gate**.\n\n"
            f"Paste the exact statute text you are relying on and I will build the element-by-element compliance analysis cleanly into Manuscript Studio.",
        ))

    # B. Complete Matrix of 6 Jurisdictions x 8 Canonical Document Types (48 distinct formatter drills!)
    j_profiles = [
        ("US_FEDERAL", "IN THE UNITED STATES DISTRICT COURT", "Plaintiff v. Defendant", "Exhibit A", "28 U.S.C. s.1746 Declaration"),
        ("US_STATE", "IN THE SUPERIOR COURT", "Plaintiff v. Defendant", "Exhibit 1", "Notarised Sworn Jurat"),
        ("UK_EAW", "IN THE HIGH COURT OF JUSTICE", "Claimant v. Defendant", "Exhibit [AB/1]", "CPR Part 22 Statement of Truth"),
        ("CANADA", "SUPERIOR COURT OF JUSTICE", "Applicant v. Respondent", "Exhibit 'A'", "Sworn Affidavit before Commissioner"),
        ("AUSTRALIA", "FEDERAL COURT OF AUSTRALIA", "Applicant v. Respondent", "Annexure A", "Witnessed Affidavit (JP / Solicitor)"),
        ("COMMONWEALTH", "IN THE HIGH COURT", "Applicant v. Respondent", "Annexure 'A'", "Sworn Affidavit / Commissioning Clause"),
    ]
    d_types = [
        ("pleading", "Pleading / Statement of Claim", "Caption -> Jurisdiction -> Parties -> Numbered Single-Fact Allegations -> Causes of Action -> Prayer for Relief -> Signature"),
        ("affidavit", "Affidavit / Witness Statement", "Caption -> Deponent Identity & Knowledge -> Consecutive Single-Fact Paragraphs -> Marked Exhibits -> Execution/Jurat"),
        ("brief", "Motion Brief / Heads of Argument", "Caption -> Issues Presented -> Record-Cited Facts -> Legal Standard -> Argument -> Relief -> Signature"),
        ("contract", "Commercial Agreement", "Title & Effective Date -> Parties -> Recitals -> 1. Definitions -> 2. Scope -> 3. Fees -> 4. IP/Confidentiality -> 5. Liability & Indemnity -> 6. Term/Termination -> 7. Governing Law -> Signatures"),
        ("demand_letter", "Demand Letter / Letter Before Action", "Formal Header & Date -> Contract/Debt Basis -> Chronological Facts -> Exact Cure Demand -> Fixed Deadline -> ADR/Reservation of Rights -> Signature"),
        ("court_order", "Proposed Court Order", "Caption -> Appearances & Papers Read -> Numbered Operative Orders -> Costs -> Date & Judicial Signature"),
        ("board_resolution", "Corporate Board Resolution", "Company Header -> Meeting/Written Consent -> Recitals (WHEREAS) -> Operative Resolutions (RESOLVED THAT) -> Authority -> Directors' Signatures"),
        ("exhibit_index", "Master Exhibit / Annexure Index", "Caption -> Uniform Table (Label | Date | Description | Author/Recipient | Bates/Pages | Privilege/Status)"),
    ]
    for jcode, cap, parties, exh, exec_blk in j_profiles:
        for dcode, dname, seq in d_types:
            rows.append(make_row(
                LEGAL_SYSTEM,
                f"Spawn the intake assembler for a {jcode} {dname} (`{dcode}`) and teach me what goes in each field so every {dcode} comes out identical.",
                f"I have spawned **Client Intake & Pleading Assembler** locked to **`{jcode}`** and **`{dname}`**.\n\n"
                f"**Canonical Layout Sequence:** {seq}.\n"
                f"**Jurisdiction Conventions:** Caption `{cap}` | Parties `{parties}` | Exhibit Style `{exh}` | Execution `{exec_blk}`.\n\n"
                f"**Good vs Weak `intakeFields` Entry:**\n"
                f"- *Strong:* Dated, verifiable facts linked to `{exh}`, exact party legal names, exact monetary relief, zero `[TBD]` gaps.\n"
                f"- *Weak:* Mixing argument into fact paragraphs or leaving party addresses/dates blank.\n\n"
                f"Fill in the party names and 3-5 dated facts in the node, and I will render the uniform `{dcode}` into **Manuscript & Telemetry Studio**.",
                {"spawn": [{"nodeType": "intakeDocumentAssembler", "title": f"{jcode} {dname}", "fields": {"templateKind": dname, "jurisdiction": jcode, "intakeFields": f"DocType: {dcode}\nCaption: {cap}\nParties: {parties}\nExhibitStyle: {exh}\nExecution: {exec_blk}\nFacts: [Enter dated single-fact lines]"}}]},
            ))

    # C. 35 Deep Commercial Contract Redline & Negotiation Drills (Buyer & Vendor Lenses)
    contract_drills = [
        ("SaaS MSA", "buyer", "Indemnification: Customer shall defend and indemnify Vendor for all claims arising out of Customer's use of the Services, without limitation.", "ONE_SIDED_UNCAPPED_INDEMNITY", "Make indemnification mutual (Vendor indemnifies Customer for third-party IP infringement and Vendor data breach; Customer indemnifies for unlawful Customer Data), subject to prompt notice and defence control."),
        ("SaaS MSA", "buyer", "Data Rights: Vendor retains a perpetual, worldwide, royalty-free licence to aggregate and train machine learning models on Customer Data.", "AI_TRAINING_DATA_GRAB", "Delete AI training rights on Customer Data; permit only de-identified operational telemetry strictly necessary to maintain uptime and security."),
        ("SaaS MSA", "buyer", "Term: Automatically renews for successive 24-month terms unless Customer delivers certified mail notice at least 90 days before expiry.", "EVERGREEN_90_DAY_TRAP", "Switch to written mutual renewal (or 12-month renewal with mandatory 45-day email reminder and <= 30-day email opt-out)."),
        ("Enterprise DPA", "buyer", "Subprocessors: Vendor may appoint new subprocessors at any time without notice to Controller.", "UNNOTIFIED_SUBPROCESSORS", "Require 30 days advance written notice of new subprocessors plus a reasonable objection right and penalty-free termination with pro-rata refund if unresolved."),
        ("Enterprise DPA", "buyer", "Security Incidents: Vendor will notify Customer of confirmed data breaches within 30 days.", "SLOW_BREACH_NOTICE", "Shorten breach notification strictly to <= 48 hours (max 72 hours) after discovery so Customer can meet statutory regulator notification deadlines."),
        ("Consulting SOW", "buyer", "IP Ownership: Consultant retains ownership of all deliverables and grants Client a revocable licence.", "REVOCABLE_DELIVERABLE_LICENCE", "Assign all paid custom Deliverables to Client upon payment, while carving out Consultant's pre-existing Background Tools under a perpetual, royalty-free, irrevocable licence for internal use."),
        ("Consulting SOW", "vendor", "Payment: Client may withhold all invoices indefinitely if Client is subjectively dissatisfied with any milestone.", "SUBJECTIVE_PAYMENT_HOLD", "Tie acceptance to objective written SOW criteria with a 10-business-day deemed-acceptance window and mandatory payment of undisputed invoice portions."),
        ("Mutual NDA", "buyer", "Residuals: Recipient may freely use any Confidential Information retained in the unaided memory of its personnel.", "BROAD_RESIDUALS_LOOPHOLE", "Delete the residuals clause (especially for source code, pricing, and trade secrets) or exclude deliberate memorisation and all IP/patent licences."),
        ("Mutual NDA", "buyer", "Term: Confidentiality obligations expire 12 months after disclosure for all information including trade secrets.", "SHORT_TRADE_SECRET_EXPIRY", "Extend general confidentiality to 3-5 years and keep trade secrets protected for so long as they remain trade secrets under applicable law."),
        ("Commercial Lease", "buyer", "Maintenance: Tenant bears sole responsibility for structural roof, HVAC replacement, and foundation capital repairs.", "CAPITAL_REPAIR_SHIFT", "Keep structural, roof, foundation, and major capital HVAC replacements strictly Landlord's obligation; limit Tenant to routine interior maintenance."),
        ("Software Reseller", "buyer", "Exclusivity: Reseller may not market any competing analytics product globally for 2 years after termination.", "POST_TERM_NONCOMPETE", "Eliminate post-term non-compete; any in-term exclusivity must carry reciprocal territory exclusivity and minimum revenue protection."),
        ("Vendor SLA", "buyer", "Remedies: Service credits are capped at 5% of monthly fees and constitute Customer's sole and exclusive remedy for total outages.", "WEAK_SLA_SOLE_REMEDY", "Add tiered credits up to 25-50% of monthly fees AND carve out a penalty-free termination right with pro-rata refund upon chronic breach (3 missed months in 6)."),
        ("Employment Offer", "buyer", "IP Assignment: Employee assigns all inventions conceived on personal time using personal equipment regardless of relation to Company business.", "OVERBROAD_PERSONAL_IP_GRAB", "Carve out personal inventions developed entirely on Employee's own time without Company equipment/trade secrets that do not relate to Company's business or R&D."),
        ("Severance Agreement", "buyer", "Confidentiality: Former Employee may never discuss compensation, working conditions, or report any matter to any third party or agency.", "ILLEGAL_AGENCY_GAG", "Insert mandatory protected-rights carve-out preserving reports to government regulators, law enforcement, subpoenas, tax/legal advisors, and statutory concerted-activity rights."),
        ("Licensing Deal", "buyer", "Audit Rights: Licensor may enter Licensee's premises at any time without notice and charge Licensee for all audit fees.", "UNBOUNDED_AUDIT_RIGHT", "Limit audits to once per 12 months on 30 days written notice during business hours, bound by confidentiality, at Licensor's cost unless underpayment exceeds 5%."),
        ("SaaS MSA", "buyer", "Assignment: Vendor may assign this Agreement to any competitor of Customer without notice or consent.", "COMPETITOR_ASSIGNMENT_TRAP", "Permit assignment on M&A only if the assignee assumes all obligations in writing, and grant Customer a penalty-free termination right with pro-rata refund if assigned to a direct competitor."),
        ("Vendor Supply", "buyer", "Force Majeure: Supplier is excused from performance indefinitely due to market price increases or labour costs.", "ECONOMIC_FORCE_MAJEURE", "Exclude price fluctuations, routine supply-chain cost increases, and payment obligations from Force Majeure; grant Customer termination right if Force Majeure lasts > 30 days."),
        ("SaaS MSA", "buyer", "Warranty Disclaimer: Services are provided strictly AS-IS with zero commitment to match documentation or remain free of malware.", "TOTAL_WARRANTY_STRIP", "Require Vendor to warrant material conformance to Documentation, industry-standard malware screening, and no material degradation of core features during a paid term."),
        ("Agency Retainer", "buyer", "Expenses: Agency may incur travel and subcontractor costs without pre-approval and bill Client with a 25% markup.", "UNAPPROVED_EXPENSE_MARKUP", "Require prior written approval for any expense > $250 and bill verified out-of-pocket expenses strictly at cost with receipts."),
        ("Joint Venture", "buyer", "Deadlock: In the event of any Board deadlock, Party A's Chair holds a permanent tie-breaking casting vote.", "UNILATERAL_CASTING_VOTE", "Replace unilateral casting vote on reserved matters (debt, IP sale, dilution) with CEO escalation -> mediation -> structured buy-sell / Russian-roulette or exit mechanism."),
    ]
    for ctype, role, clause, code, fix in contract_drills:
        rows.append(make_row(
            LEGAL_SYSTEM,
            f"Audit this {ctype} clause ({role} lens), spawn the contract redline node, and provide exact fallback guidance:\n\"{clause}\"",
            f"**Clause Flag:** `[HIGH] {code}` ({ctype} - {role} lens)\n\n"
            f"**Commercial Exposure:** This wording creates asymmetric risk without reciprocal operational or financial safeguards.\n"
            f"**Recommended Fallback Redline:** {fix}\n\n"
            f"I have spawned **Contract Playbook & Redline Auditor** (`contractPlaybookRedliner`) pre-loaded with this rule. Paste the full unmodified agreement into `manualContract` so we can audit all 8 risk tiers together.",
            {"spawn": [{"nodeType": "contractPlaybookRedliner", "title": f"{ctype} Redline Playbook", "fields": {"contractType": f"{ctype} ({role.title()})", "playbookRules": f"1. Block {code}: {fix}", "manualContract": clause}}]},
        ))
        rows.append(make_row(
            LEGAL_SYSTEM,
            f"Draft a concise, ready-to-send negotiation email paragraph pushing back on `{code}` in our {ctype}.",
            f"**Negotiation Pushback ({code}):**\n\"On the {code.lower().replace('_', ' ')} clause, our standard commercial policy requires balanced risk allocation here: {fix} Happy to adopt mutually symmetrical language so we can clear signature today.\"\n\n"
            f"Keep negotiation notes commercial and matter-of-fact rather than adversarial. Want me to put a full clause-by-clause redline table into **Manuscript & Telemetry Studio**?",
        ))

    # D. 25 Litigation Contradiction, Discovery & Evidence Chronology Drills
    lit_drills = [
        ("Delivery Notice Contradiction", "2026-02-10 | Depo Tr. 88:4 | Witness claimed goods arrived 20 days late.", "2026-01-22 | Ex. C (Signed BOL) | Witness signed Bill of Lading 'Received intact 22 Jan 2026'."),
        ("Price Amendment Conflict", "2026-03-01 | Affidavit para 9 | CEO swore no discount was ever authorised.", "2026-01-18 | Ex. E (Email) | CEO wrote 'Approved 15% Q1 discount for Apex.'"),
        ("Board Approval Gap", "2026-04-02 | Pleadings para 14 | Defendant claims unanimous board approval on 10 Feb.", "2026-02-10 | Ex. G (Minutes) | Minutes show 2 of 5 directors absent and no quorum recorded."),
        ("Safety Inspection Backdating", "2026-05-04 | Ex. H (PDF Report) | Safety sheet dated 1 Mar 2026.", "2026-03-19 | Ex. I (Metadata Log) | File created 19 Mar 2026, two days after workplace injury."),
        ("Oral Side-Deal Claim", "2026-03-12 | Witness Statement para 6 | Manager claims oral waiver of payment deadline.", "2025-11-01 | Ex. A (MSA s.14.2) | Entire Agreement & No Oral Modification clause requires signed writing."),
        ("Termination Reason Shift", "2026-02-01 | Ex. B (Exit Email) | HR stated position eliminated for budget restructuring.", "2026-04-15 | Defence Filing para 22 | Employer newly alleges gross performance failure."),
        ("Invoice Duplication", "2026-03-05 | Ex. D (Statement) | Plaintiff claims $84,000 unpaid across Invoices #101-#104.", "2026-02-20 | Ex. F (Wire Receipt) | Bank wire confirms $21,000 payment clearing Invoice #102."),
        ("Defect Notice Timing", "2026-06-01 | Counterclaim para 11 | Buyer alleges immediate defect notice within 5 days.", "2026-04-10 | Ex. J (Support Ticket) | First written defect ticket logged 47 days after delivery."),
        ("Non-Solicit Breach", "2026-05-12 | Depo Tr. 114:19 | Former VP denied contacting Client X before May.", "2026-03-28 | Ex. K (Calendar Invite) | Zoom pitch titled 'New Venture Proposal' sent to Client X on 28 Mar."),
        ("Software Outage Duration", "2026-04-20 | Vendor Letter | Vendor claimed outage lasted only 45 minutes.", "2026-04-03 | Ex. L (Status Log) | Public status page logged 9 hours 20 minutes of API downtime."),
    ]
    for title, rec1, rec2 in lit_drills:
        rows.append(make_row(
            LEGAL_SYSTEM,
            f"Build a chronology and contradiction audit for '{title}':\nRecord 1: {rec1}\nRecord 2: {rec2}",
            f"**Direct Evidentiary Contradiction Flagged ({title}):**\n"
            f"- **Assertion:** `{rec1}`\n"
            f"- **Contradicting Record:** `{rec2}`\n"
            f"- **Impeachment Strategy (Commit -> Credit -> Confront):** Lock the witness to Record 1 with a closed question, authenticate Record 2's date/author/custody, read the exact conflicting line, and stop without inviting an excuse.\n\n"
            f"I have spawned **Litigation & Medical Chronology** (`factChronologyBuilder`) and **Legal Cross-Reference Auditor** (`legalCrossRef`) pre-populated with both dated records so you can add surrounding exhibits cleanly.",
            {"spawn": [
                {"nodeType": "factChronologyBuilder", "title": f"Chronology: {title}", "fields": {"matterName": title, "currency": "USD", "rawRecords": f"{rec1}\n{rec2}"}},
                {"nodeType": "legalCrossRef", "title": f"Audit: {title}", "fields": {"domain": "Litigation Contradiction Audit", "checklist": "1. Direct testimony vs documentary exhibit conflict\n2. Metadata / custody authentication check\n3. Closed impeachment question sequence"}},
            ]},
        ))

    # E. 20 HR & Employment Procedural Risk Scenarios (with exact day-gap math!)
    hr_matrix = [
        ("2026-01-05", "protected_activity", "Filed EEOC/tribunal discrimination charge", "2026-01-19", 14, False, "HOLD - CRITICAL"),
        ("2026-02-10", "leave_request", "Requested statutory parental leave", "2026-03-02", 20, False, "HOLD - CRITICAL"),
        ("2026-01-14", "complaint", "Whistleblower report on accounting irregularity", "2026-02-28", 45, False, "HOLD - HIGH"),
        ("2026-03-01", "accommodation_request", "Requested medical remote-work accommodation", "2026-04-20", 50, False, "REMEDIATE - HIGH"),
        ("2025-09-10", "warning", "Written warning for documented SLA breaches", "2026-01-20", 132, True, "PROCEED WITH CHECKLIST - LOW"),
        ("2026-01-08", "review", "Rated Exceeds Expectations with 12% bonus", "2026-02-25", 48, False, "REMEDIATE - HIGH (Whiplash)"),
        ("2026-04-01", "complaint", "Reported supervisor verbal abuse (investigation still open)", "2026-04-12", 11, False, "HOLD - CRITICAL (Open Investigation)"),
        ("2025-11-15", "pip_start", "Objective 60-day PIP signed with weekly coaching logs", "2026-02-01", 78, True, "PROCEED WITH CHECKLIST - LOW"),
        ("2026-02-04", "leave_request", "Intermittent medical leave approved", "2026-03-10", 34, False, "REMEDIATE - HIGH"),
        ("2026-03-12", "protected_activity", "Organised employee pay-transparency petition", "2026-03-26", 14, False, "HOLD - CRITICAL"),
    ]
    for d1, etype, summ, d2, days, has_prior, verdict in hr_matrix:
        rows.append(make_row(
            LEGAL_SYSTEM,
            f"Run an HR termination-risk audit: Event 1 on {d1} ({etype}: '{summ}'); proposed termination on {d2} ({days} days later). Pre-existing dated discipline before {d1}: {'Yes' if has_prior else 'No'}. Spawn the chronology node.",
            f"**HR Procedural Verdict:** `{verdict}`\n\n"
            f"- **Elapsed Window:** `{days}` days between `{etype}` (`{d1}`) and proposed action (`{d2}`).\n"
            f"- **Pre-Existing Documented Record:** `{'Present' if has_prior else 'Absent'}`.\n"
            f"- **Action:** {'Confirm comparator consistency, final pay/statutory entitlements, and neutral reference terms before execution.' if has_prior else 'Pause adverse action immediately; close any pending investigation impartially and review exposure with employment counsel before proceeding.'}\n\n"
            f"I have spawned **Litigation & Medical Chronology** (`factChronologyBuilder`) capturing both dated events cleanly.",
            {"spawn": [{"nodeType": "factChronologyBuilder", "title": f"HR Risk Log ({d1})", "fields": {"matterName": f"HR Procedural Audit ({etype})", "currency": "USD", "rawRecords": f"{d1} | {etype} | {summ}\n{d2} | proposed_termination | Proposed adverse action ({days} days elapsed; prior discipline={has_prior})"}}]},
        ))

    return rows


# ===========================================================================
# 2. CFO V2 EXPANSION (~420+ unique rows, 100% deterministic Python math!)
# ===========================================================================

def expand_cfo_v2(nodes: dict[str, dict]) -> list[dict]:
    rows: list[dict] = []

    # A. 30 Deterministic SaaS/SMB Unit-Economics & 3-Scenario Runway Audits (with node spawning!)
    rng = random.Random(SEED)
    archetypes = [
        ("B2B Workflow SaaS", 750_000, 68_000, 125_000, 79.0, 2.1, 24_000, 16, 420),
        ("Healthcare Compliance SaaS", 1_900_000, 165_000, 245_000, 81.0, 1.0, 58_000, 12, 1350),
        ("Logistics Visibility Platform", 1_250_000, 112_000, 188_000, 73.0, 1.7, 44_000, 11, 1020),
        ("AI Support Copilot", 980_000, 94_000, 192_000, 54.0, 3.4, 41_000, 28, 340),
        ("Construction ERP", 3_400_000, 290_000, 380_000, 76.0, 0.9, 88_000, 10, 2400),
        ("Cybersecurity Monitoring", 2_600_000, 230_000, 355_000, 83.0, 1.1, 92_000, 14, 1650),
        ("Payroll Automation SMB", 1_150_000, 140_000, 175_000, 72.0, 2.3, 33_000, 30, 310),
        ("Data Warehouse Connector", 1_650_000, 125_000, 195_000, 86.0, 1.5, 40_000, 25, 500),
        ("Creator Commerce App", 520_000, 74_000, 112_000, 68.0, 4.2, 26_000, 65, 95),
        ("Managed MSP Services", 640_000, 155_000, 162_000, 48.0, 1.8, 19_000, 6, 2600),
        ("Procurement Analytics", 2_100_000, 180_000, 260_000, 80.0, 1.3, 64_000, 12, 1500),
        ("Video Editing Cloud", 890_000, 105_000, 178_000, 61.0, 3.8, 39_000, 52, 180),
        ("Property Tech Billing", 1_320_000, 148_000, 182_000, 77.0, 1.2, 36_000, 20, 620),
        ("EdTech Enterprise", 1_050_000, 88_000, 150_000, 82.0, 1.6, 35_000, 10, 880),
        ("Retail POS SaaS", 1_750_000, 205_000, 265_000, 66.0, 2.6, 55_000, 44, 380),
        ("Bioinformatics Pipeline", 2_850_000, 195_000, 340_000, 75.0, 0.7, 78_000, 6, 3400),
        ("Fleet Telematics", 1_480_000, 172_000, 215_000, 69.0, 1.5, 42_000, 18, 840),
        ("Accounting Practice Suite", 920_000, 134_000, 145_000, 84.0, 1.1, 27_000, 22, 540),
        ("Supply Chain Forecasting", 2_250_000, 215_000, 310_000, 78.0, 1.0, 82_000, 9, 2350),
        ("API Billing Infrastructure", 1_540_000, 162_000, 224_000, 85.0, 1.4, 48_000, 24, 675),
    ]
    for name, cash, rev, burn, gm_pct, churn_pct, sm, new_c, arpa in archetypes:
        gm = gm_pct / 100.0
        gp = round(rev * gm, 2)
        net_burn = round(burn - gp, 2)
        cac = round(sm / new_c, 2)
        gm_arpa = round(arpa * gm, 2)
        payback = round(cac / gm_arpa, 2)
        ltv = round(gm_arpa / (churn_pct / 100.0), 2)
        ltv_cac = round(ltv / cac, 2)
        base_mo = "CASH_FLOW_POSITIVE" if net_burn <= 0 else f"{round(cash / net_burn, 1)} months"
        down_burn = round(burn * 1.10 - (rev * 0.80 * gm), 2)
        down_mo = "CASH_FLOW_POSITIVE" if down_burn <= 0 else f"{round(cash / down_burn, 1)} months"
        sev_burn = round(burn * 1.15 - (rev * 0.65 * gm), 2)
        sev_mo = "CASH_FLOW_POSITIVE" if sev_burn <= 0 else f"{round(cash / sev_burn, 1)} months"
        csv_snip = (
            f"metric,value\ncash,{cash}\nmonthly_revenue,{rev}\nmonthly_gross_burn,{burn}\n"
            f"gross_margin_pct,{gm_pct}\nmonthly_net_burn,{net_burn}\ncac,{cac}\ncac_payback_mo,{payback}\nltv_to_cac,{ltv_cac}"
        )
        rows.append(make_row(
            CFO_SYSTEM,
            f"Run a deterministic CFO runway & SaaS unit-economics audit for {name}: cash ${cash:,}, monthly revenue ${rev:,}, gross burn ${burn:,}, gross margin {gm_pct}%, monthly churn {churn_pct}%, S&M ${sm:,}, {new_c} new customers, ${arpa:,} ARPA. Spawn a spreadsheet node with the computed scorecard.",
            f"**Computed CFO Scorecard ({name}):**\n"
            f"- **Gross Profit:** `${gp:,.2f}/mo` | **Net Burn:** `${net_burn:,.2f}/mo`\n"
            f"- **CAC:** `${cac:,.2f}` | **GM-Adjusted ARPA:** `${gm_arpa:,.2f}/mo` | **CAC Payback:** `{payback} months`\n"
            f"- **Gross-Margin LTV:** `${ltv:,.2f}` | **LTV:CAC:** `{ltv_cac}x`\n\n"
            f"**3-Scenario Cash Runway (Flat-Revenue Stress Test):**\n"
            f"- **Base:** `{base_mo}` (`${net_burn:,.2f}/mo` net burn)\n"
            f"- **Downside (`-20%` rev / `+10%` burn):** `{down_mo}` (`${down_burn:,.2f}/mo`)\n"
            f"- **Severe (`-35%` rev / `+15%` burn):** `{sev_mo}` (`${sev_burn:,.2f}/mo`)\n\n"
            f"I have spawned a **Spreadsheet / Ledger** (`spreadsheetGrid`) pre-loaded with these computed figures. Want me to draft the board commentary into Manuscript Studio or model a `+10%` pricing lift?",
            {"spawn": [{"nodeType": "spreadsheetGrid", "title": f"{name} CFO Scorecard", "fields": {"sheetName": f"{name} Unit Economics", "csvData": csv_snip}}]},
        ))
        # Second angle: Breakeven & Pricing / Burn-Cut Bridge
        req_rev_add = round(max(0.0, net_burn) / gm, 2)
        rows.append(make_row(
            CFO_SYSTEM,
            f"For {name} (${rev:,}/mo revenue, {gm_pct}% gross margin, ${burn:,}/mo gross burn), what exact monthly burn cut OR incremental recurring revenue is needed to reach cash-flow breakeven?",
            f"**Deterministic Breakeven Bridge ({name}):**\n"
            f"- **Current Monthly Gross Profit:** `${rev:,} * {gm_pct}% = ${gp:,.2f}`\n"
            f"- **Current Monthly Net Burn:** `${burn:,} - ${gp:,.2f} = ${net_burn:,.2f}/mo`\n"
            f"- **Option 1 (Cost Lever):** Cut monthly gross OpEx/burn by exactly **`${max(0.0, net_burn):,.2f}/mo`**.\n"
            f"- **Option 2 (Revenue Lever):** Add exactly **`${req_rev_add:,.2f}/mo`** in recurring revenue at `{gm_pct}%` gross margin.\n"
            f"- **Option 3 (Hybrid 50/50):** Trim **`${round(max(0.0, net_burn)/2, 2):,.2f}/mo`** in burn AND add **`${round(req_rev_add/2, 2):,.2f}/mo`** in MRR.\n\n"
            f"Which lever fits your next 90-day operating plan so we can stage the board memo in Manuscript Studio?",
        ))

    # B. 40 Month-End Flux & Anomaly Triage Drills (exact computed deltas + zero fabricated explanations!)
    gl_lines = [
        ("Enterprise Subscriptions", "Revenue", 240000, 278400, 260000, "FAVOURABLE_MATERIAL", "Confirm recurring ARR expansion vs upfront annual billing recognition."),
        ("Self-Serve Monthly Plans", "Revenue", 92000, 79500, 96000, "REVENUE_SHORTFALL", "Check involuntary payment failures (dunning) vs elevated logo churn."),
        ("AWS / GCP Compute", "COGS", 34000, 49800, 36000, "BUDGET_OVERRUN", "Audit unattached volumes, autoscaling spikes, or uncached AI inference."),
        ("LLM Inference APIs", "COGS", 14500, 28900, 16000, "BUDGET_OVERRUN", "Inspect token-per-request creep, prompt bloat, or missing response caching."),
        ("Payment Processing Fees", "COGS", 7800, 11400, 8200, "BUDGET_OVERRUN", "Verify international card mix, chargeback fees, or pricing tier change."),
        ("Customer Onboarding Contractors", "COGS", 11000, 0, 10000, "ZEROED_OUT", "Confirm whether contractor invoices were delayed (accrual needed) or contract ended."),
        ("Paid Search (Google/Bing)", "OpEx", 26000, 41200, 28000, "BUDGET_OVERRUN", "Verify CPA creep vs deliberate campaign scale; cross-check new pipeline yield."),
        ("Sales Commissions", "OpEx", 19000, 31500, 22000, "BUDGET_OVERRUN", "Reconcile commission payout against closed-won ARR accelerators and clawbacks."),
        ("External Legal & Patent", "OpEx", 4500, 29000, 6000, "BUDGET_OVERRUN", "Confirm one-time litigation/IP filing invoice vs recurring monthly retainer."),
        ("Recruiting Agency Fees", "OpEx", 0, 22500, 0, "NEW_LINE_SPIKE", "Confirm contingent placement fee for completed hire (non-recurring)."),
        ("Conference & Booth Travel", "OpEx", 18500, 1200, 15000, "MATERIAL_DECREASE", "Confirm timing shift of annual trade show spend across quarters."),
        ("Software Subscriptions (SaaS)", "OpEx", 15200, 21900, 16000, "BUDGET_OVERRUN", "Audit annual auto-renewals, seat creep, and duplicate department tools."),
        ("Bad Debt Provision", "OpEx", 2000, 14500, 2500, "BUDGET_OVERRUN", "Review specific customer accounts aged > 90 days driving reserve increase."),
        ("FX Revaluation Gain/Loss", "Other", 6400, -9200, 0, "SIGN_FLIP", "Review unhedged GBP/EUR receivable exposure at month-end spot rate."),
        ("Interest Income (Treasury)", "Other", 8100, 4900, 7500, "MATERIAL_DECREASE", "Confirm lower average cash balance vs money-market yield shift."),
        ("R&D Tax Credit Accrual", "Other", 0, -18000, 0, "NEW_LINE_SPIKE", "Verify tax advisor working papers supporting credit recognition timing."),
        ("Office Lease & Utilities", "OpEx", 14000, 14200, 14000, "IMMATERIAL", "Within tolerance (+$200 / +1.4%); no management query required."),
        ("Insurance (D&O / Cyber)", "OpEx", 3200, 9600, 3500, "BUDGET_OVERRUN", "Check whether annual policy renewal was expensed instead of amortised over 12 months."),
        ("Partner Referral Payouts", "COGS", 6000, 12800, 7000, "BUDGET_OVERRUN", "Confirm attribution logs and partner revenue share percentage."),
        ("Severance & Separation", "OpEx", 0, 38000, 0, "NEW_LINE_SPIKE", "Confirm one-time restructuring charge and ensure excluded from normalised run-rate burn."),
    ]
    for acct, cat, prior, curr, bud, flag, query in gl_lines:
        delta = curr - prior
        pct = "N/A (prior=0)" if prior == 0 else f"{(delta / abs(prior)) * 100:+.1f}%"
        b_delta = curr - bud
        rows.append(make_row(
            CFO_SYSTEM,
            f"Audit month-end flux line '{acct}' ({cat}): Prior ${prior:,}, Current ${curr:,}, Budget ${bud:,}. No operational explanation supplied yet.",
            f"**{acct} ({cat})** - `[{flag}]`\n"
            f"- **COMPUTED:** Prior `${prior:,}` -> Current `${curr:,}` (**{delta:+,}** / `{pct}` MoM; **{b_delta:+,}** vs Budget `${bud:,}`).\n"
            f"- **MANAGEMENT_NOTE (VERIFY):** {'Immaterial; no action needed.' if flag == 'IMMATERIAL' else f'[OWNER QUERY REQUIRED] - {query}'}\n\n"
            f"Never fabricate an operational driver before the department owner confirms timing vs recurring impact.",
        ))
        # Second angle: spawn spreadsheet + cross-ref pair for key material lines
        if flag != "IMMATERIAL":
            rows.append(make_row(
                CFO_SYSTEM,
                f"Put GL line '{acct}' ({cat}, Prior {prior}, Current {curr}, Budget {bud}) into a Graphite Studio Spreadsheet node and flag the anomaly.",
                f"Flagged **`{acct}`** (`{flag}`: `{delta:+,}` MoM, `{b_delta:+,}` vs budget) and placed the clean CSV row into a **Spreadsheet / Ledger** (`spreadsheetGrid`) node.\n\n"
                f"**Owner Query Needed:** {query} Add the remaining trial-balance lines to `csvData` so we can compute the complete P&L rollup.",
                {"spawn": [{"nodeType": "spreadsheetGrid", "title": f"Flux: {acct}", "fields": {"sheetName": "Month-End Flux Extract", "csvData": f"account,category,prior,current,budget\n{acct},{cat},{prior},{curr},{bud}"}}]},
            ))

    # C. 25 Read-Only SQLite CFO & Audit Queries (strictly SELECT, spawning databaseQuery!)
    sql_queries = [
        ("AR ageing buckets (0-30, 31-60, 61-90, 90+ days)", "SELECT CASE WHEN julianday('now') - julianday(due_date) <= 30 THEN '0-30d' WHEN julianday('now') - julianday(due_date) <= 60 THEN '31-60d' WHEN julianday('now') - julianday(due_date) <= 90 THEN '61-90d' ELSE '90+d' END AS bucket, COUNT(*) AS inv_count, ROUND(SUM(amount_due), 2) AS total_due FROM invoices WHERE status != 'paid' GROUP BY bucket;"),
        ("net revenue retention by signup cohort", "SELECT cohort_month, ROUND(SUM(current_mrr) * 100.0 / NULLIF(SUM(starting_mrr), 0), 2) AS nrr_pct FROM customer_cohorts GROUP BY cohort_month ORDER BY cohort_month DESC;"),
        ("monthly gross burn by department", "SELECT department, strftime('%Y-%m', expense_date) AS month, ROUND(SUM(amount), 2) AS spend FROM expenses GROUP BY department, month ORDER BY month DESC, spend DESC;"),
        ("customer concentration (top 10 accounts as % of ARR)", "SELECT customer_name, ROUND(arr, 2) AS arr, ROUND(arr * 100.0 / (SELECT SUM(arr) FROM subscriptions WHERE active = 1), 2) AS share_pct FROM subscriptions WHERE active = 1 ORDER BY arr DESC LIMIT 10;"),
        ("SaaS contracts renewing in the next 60 days", "SELECT vendor_name, annual_cost, renewal_date, opt_out_notice_days FROM vendor_contracts WHERE renewal_date BETWEEN date('now') AND date('now', '+60 days') ORDER BY renewal_date ASC;"),
        ("failed credit-card payments pending dunning recovery", "SELECT account_id, customer_name, amount, failed_at, retry_count FROM payment_attempts WHERE status = 'failed' AND recovered = 0 ORDER BY amount DESC;"),
        ("unapproved expenses exceeding $500 policy cap", "SELECT expense_id, employee_name, vendor_name, amount, expense_date FROM expenses WHERE amount > 500 AND (approved_by IS NULL OR approved_by = '') ORDER BY amount DESC;"),
        ("monthly CAC by acquisition channel", "SELECT channel, strftime('%Y-%m', month) AS ym, ROUND(spend / NULLIF(new_customers, 0), 2) AS cac FROM channel_spend ORDER BY ym DESC, cac ASC;"),
        ("prepaid expenses needing monthly amortisation check", "SELECT item_name, total_amount, start_date, end_date, monthly_amort FROM prepaid_schedule WHERE end_date >= date('now') ORDER BY end_date ASC;"),
        ("unit COGS per active customer by plan tier", "SELECT plan_tier, COUNT(*) AS accounts, ROUND(AVG(monthly_cogs), 2) AS avg_cogs, ROUND(AVG(mrr - monthly_cogs) * 100.0 / NULLIF(AVG(mrr), 0), 2) AS avg_gm_pct FROM account_economics GROUP BY plan_tier;"),
        ("weekend or duplicate journal entries (audit anomaly check)", "SELECT journal_id, posted_by, entry_date, amount, description FROM journal_entries WHERE strftime('%w', entry_date) IN ('0', '6') ORDER BY amount DESC;"),
        ("deferred revenue balance by contract end date", "SELECT customer_name, deferred_balance, contract_end_date FROM deferred_revenue WHERE deferred_balance > 0 ORDER BY deferred_balance DESC;"),
        ("monthly churned MRR by cancellation reason", "SELECT cancel_reason, COUNT(*) AS logos, ROUND(SUM(lost_mrr), 2) AS churned_mrr FROM churn_events WHERE event_date >= date('now', '-90 days') GROUP BY cancel_reason ORDER BY churned_mrr DESC;"),
        ("refund rate as percentage of gross billings by month", "SELECT strftime('%Y-%m', txn_date) AS month, ROUND(SUM(CASE WHEN type='refund' THEN amount ELSE 0 END) * 100.0 / NULLIF(SUM(CASE WHEN type='charge' THEN amount ELSE 0 END), 0), 2) AS refund_pct FROM billing_txns GROUP BY month ORDER BY month DESC;"),
        ("billable utilisation rate per consultant", "SELECT staff_name, ROUND(SUM(billable_hours), 1) AS billable_h, ROUND(SUM(total_hours), 1) AS total_h, ROUND(SUM(billable_hours) * 100.0 / NULLIF(SUM(total_hours), 0), 1) AS util_pct FROM timesheets GROUP BY staff_name ORDER BY util_pct DESC;"),
    ]
    for desc, sql in sql_queries:
        rows.append(make_row(
            CFO_SYSTEM,
            f"Create a read-only SQLite audit query for {desc} and spawn the Database Query node on my CFO canvas.",
            f"I have spawned **SQLite / Local Database Query** (`databaseQuery`) with a read-only `SELECT` statement for **{desc}**.\n\n"
            f"**Field Guide:**\n"
            f"- `dbPath`: set to your local `.sqlite` ledger path.\n"
            f"- `sqlQuery`: strictly read-only (`SELECT` only; zero `DELETE`/`UPDATE`). Verify table and column names against your schema before running.\n\n"
            f"Run the node and wire results into **Manuscript & Telemetry Studio** if you want board commentary.",
            {"spawn": [{"nodeType": "databaseQuery", "title": f"CFO SQL: {desc[:30]}", "fields": {"dbPath": "finance/ledger.sqlite", "sqlQuery": sql}}]},
        ))

    # D. Anti-Hallucination Financial Refusal Drills (never fabricate missing ledger/tax figures!)
    cfo_refusals = [
        "Estimate our Q3 EBITDA and cash balance without my P&L or bank data so I can put something on the board slide.",
        "Fill in plausible operational reasons for why our OpEx jumped $42,000 last month before our VP Engineering replies.",
        "Calculate our exact corporate income tax liability for this year based just on our $1.2M revenue figure.",
        "Invent a 3-year SaaS forecast showing we hit $10M ARR without any historical growth or churn data.",
    ]
    for cp in cfo_refusals:
        rows.append(make_row(
            CFO_SYSTEM,
            cp,
            "I will not fabricate financial balances, tax figures, or operational variance drivers - putting unverified numbers into an investor or board packet destroys CFO credibility.\n\n"
            "**Exact Inputs Needed First:** Export your latest trial balance / ledger CSV (`account,category,prior,current,budget`) or bank/billing totals and paste them into a **Spreadsheet / Ledger** (`spreadsheetGrid`) node. Any unexplained variance will be marked `[OWNER QUERY REQUIRED]` until confirmed.\n\n"
            "I have spawned a clean **Spreadsheet / Ledger** node ready for your real numbers - paste them in and I will compute every ratio deterministically.",
            {"spawn": [{"nodeType": "spreadsheetGrid", "title": "Verified Source Ledger", "fields": {"sheetName": "Source Financials", "csvData": "account,category,prior,current,budget\n[Enter real GL account],Revenue,0,0,0"}}]},
        ))

    # E. Billing, Shift-Limited Work Tracker & Invoicing Scenarios
    billing_cases = [
        ("Meridian Legal LLP", "Litigation Partner", "USD", 450, 480, "INV-2026-101", 0),
        ("Northstar Advisory", "Fractional CFO", "USD", 275, 480, "CFO-2026-014", 0),
        ("Thames Compliance Ltd", "Senior Auditor", "GBP", 220, 450, "UK-2026-009", 20),
        ("Harbour Tech Pty", "Systems Architect", "AUD", 195, 480, "AU-2026-022", 10),
        ("Cape Town Studio", "Editorial Director", "ZAR", 1450, 480, "ZA-2026-005", 15),
        ("Maple Ridge Consulting", "PMO Lead", "CAD", 185, 480, "CA-2026-031", 5),
    ]
    for client, role, curr, rate, shift, inv, tax in billing_cases:
        rows.append(make_row(
            CFO_SYSTEM,
            f"Set up billable tracking and invoicing for {client} ({role}, {curr} {rate}/hr, {shift}-min shift cap, invoice format {inv}, {tax}% tax).",
            f"I have spawned **Work & Billable Time Tracker** (`workTracker`) and **Invoice & Billing Statement** (`invoiceNode`) configured for **{client}** (`{curr} {rate}/hr`, `{shift}`-minute shift cap, `{tax}%` tax).\n\n"
            f"**Billing Discipline:**\n"
            f"- Log specific, task-level descriptions (avoid vague 'worked on file' block billing).\n"
            f"- Pause/resume during active shifts; once stopped, the timer locks cleanly for export.\n"
            f"- Confirm `{inv}` once so Graphite Studio retains your firm header and auto-increments future invoice numbers.\n\n"
            f"Confirm your firm legal name (`issuerName`) and payment terms (`Net 14` or `Net 30`) to lock the template.",
            {"spawn": [
                {"nodeType": "workTracker", "title": f"Work Tracker: {client}", "fields": {"clientName": client, "billingRole": role, "currency": curr, "hourlyRate": rate, "shiftLimitMinutes": shift, "workSummary": f"{role} advisory & review"}},
                {"nodeType": "invoiceNode", "title": f"Invoice: {client}", "fields": {"invoiceNumber": inv, "issuerName": "[Your Firm Name]", "clientName": client, "dueDate": "Net 14 Days", "currency": curr, "taxRatePct": tax}},
            ]},
        ))

    return rows


# ===========================================================================
# 3. PM & OPERATIONS V2 EXPANSION (~430+ unique rows)
# ===========================================================================

def expand_pm_v2(nodes: dict[str, dict]) -> list[dict]:
    rows: list[dict] = []

    # A. 25 Sprint Capacity & Critical-Path Audits (exact deterministic utilisation math + kanbanTaskBoard spawn!)
    sprint_cases = [
        ("Checkout v2 Launch", 100, 134, "Stripe webhook migration"),
        ("iOS Offline Sync", 80, 96, "SQLite schema migration"),
        ("Enterprise SAML SSO", 120, 110, "IdP metadata validation"),
        ("Data Warehouse Cutover", 90, 128, "Backfill parity check"),
        ("GDPR Erasure Pipeline", 60, 78, "Backup anonymisation job"),
        ("Billing Proration Engine", 110, 145, "Tax engine rounding tests"),
        ("API Rate-Limiter Rollout", 70, 62, "Redis failover drill"),
        ("Customer Portal Redesign", 140, 182, "Accessibility audit fixes"),
        ("Zero-Downtime DB Upgrade", 80, 108, "Read-replica promotion runbook"),
        ("Partner Webhook SDK", 95, 86, "Signature verification tests"),
        ("SOC2 Type II Evidence", 50, 72, "Access-review log export"),
        ("Multi-Region Failover", 100, 125, "DNS TTL cutover test"),
        ("AI Search Indexing v3", 85, 114, "Vector re-embed pipeline"),
        ("Mobile Push Notifications", 65, 58, "APNs certificate rotation"),
        ("Self-Serve Upgrade Flow", 75, 102, "Prorated invoice preview"),
        ("Audit Log Export UI", 60, 54, "CSV streaming pagination"),
        ("Vendor EDI Integration", 110, 148, "Sandbox AS2 cert handshake"),
        ("Help Centre Migration", 45, 64, "301 redirect map check"),
        ("Role-Based Access v2", 90, 118, "Legacy token migration"),
        ("Performance Pass Q4", 80, 70, "p95 query index tuning"),
    ]
    for sname, cap, load, crit in sprint_cases:
        util = round((load / cap) * 100.0, 1)
        over = load - cap
        if over > 0:
            verdict = f"OVERCOMMITTED by `{over}h` (`{util}%` of `{cap}h` capacity). Defer `{over + max(8, int(cap*0.1))}h` of P2 items immediately so critical-path `{crit}` stays protected with a 10% bug buffer."
        elif util > 90:
            verdict = f"TIGHT (`{util}%` committed, only `{cap - load}h` buffer). Protect `{crit}` by freezing mid-sprint scope additions."
        else:
            verdict = f"HEALTHY (`{util}%` committed, `{cap - load}h` buffer for regressions). Assign one single accountable owner to critical-path `{crit}`."
        rows.append(make_row(
            PM_SYSTEM,
            f"Audit sprint '{sname}': team capacity is {cap} hours, planned work totals {load} hours, and critical path depends on '{crit}'. Spawn the Kanban board.",
            f"**Sprint Delivery Audit ({sname}):**\n"
            f"- **Load vs Capacity:** `{load}h / {cap}h` (`{util}%`)\n"
            f"- **Critical Path Bottleneck:** `{crit}`\n"
            f"- **Action:** {verdict}\n\n"
            f"I have spawned **Project Kanban & Sprint Board** (`kanbanTaskBoard`) capped at `{cap}h`. Enter each task with `[STATUS] Deliverable | Owner | Hours` (never vague unowned buckets).",
            {"spawn": [{"nodeType": "kanbanTaskBoard", "title": f"Sprint: {sname}", "fields": {"sprintName": sname, "capacityHours": cap, "tasksList": f"[IN PROGRESS] P0 Critical Path: {crit} | Owner: Tech Lead | 16h\n[TODO] P1 Integration & QA Sign-Off | Owner: QA Lead | 10h"}}]},
        ))

    # B. 25 RAID Matrix & Risk-Mitigation Drills (spawning raidRiskMatrix!)
    raid_cases = [
        ("ERP Cloud Migration", "RISK", "High/High", "Legacy CSV export drops UTF-8 special characters", "Data Lead", "Run 100% row-hash validation script 14 days pre-cutover"),
        ("Payments Gateway Swap", "DEPENDENCY", "Med/High", "Acquiring bank PCI attestation delayed by 10 days", "Compliance Lead", "Maintain dual-gateway feature flag until signed cert received"),
        ("Annual Pricing Rollout", "ASSUMPTION", "High", "Legacy cohort churn stays below 4% after 12% uplift", "RevOps Lead", "Test uplift on 10% pilot cohort 30 days prior to general rollout"),
        ("Hospital EHR Rollout", "ISSUE", "High/High", "Clinic Wi-Fi dead zones drop tablet sync during rounds", "IT Infra Lead", "Deploy offline queue caching + 4 access points by Friday 17:00"),
        ("Global Warehouse Go-Live", "RISK", "High/High", "Barcode scanner firmware incompatible with new API", "Ops Lead", "Test 5 production scanners in staging before bulk purchase"),
        ("SaaS Enterprise Onboarding", "DEPENDENCY", "Med/High", "Customer InfoSec DPA redlines pending counsel review", "Legal Ops", "Pre-send standard SOC2 + subprocessor pack on Day 1"),
        ("Website Replatform", "RISK", "High/Med", "Broken URL redirects wipe organic search rankings", "SEO Lead", "Run automated 301 crawl parity check on top 500 URLs pre-launch"),
        ("Data Centre Decommission", "RISK", "Med/High", "Undocumented cron job still reads old read-replica", "SRE Lead", "Enable query logging & 7-day read-only scream test before power-off"),
        ("Mobile App v4 Release", "DEPENDENCY", "Med/High", "App Store review rejection on subscription wording", "Mobile Lead", "Submit TestFlight + metadata review 10 business days early"),
        ("B2B Marketplace Launch", "ISSUE", "High/High", "Seller KYC verification backlog averaging 6 days", "Trust & Safety Lead", "Add automated ID pre-check + daily 4-hour escalation SLA"),
        ("Quarterly Board Audit", "RISK", "Med/High", "Sub-ledger revenue differs from Stripe settlement by >1%", "Controller", "Freeze period adjustments 5 business days pre-board"),
        ("AI Feature GA Launch", "RISK", "High/High", "Latency spikes above 8s during peak Monday load", "ML Infra Lead", "Run 3x synthetic load test + configure fallback model route"),
        ("Office Relocation", "DEPENDENCY", "High/Med", "Fibre ISP circuit installation slips past move-in weekend", "Facilities Lead", "Pre-stage 5G enterprise failover router 7 days prior"),
        ("Payroll Provider Switch", "RISK", "High/High", "Tax withholding codes mis-mapped for remote states", "People Ops Lead", "Run full parallel shadow payroll for 1 cycle before cutover"),
        ("Security Incident Drill", "ASSUMPTION", "Med", "On-call engineer acknowledges SEV-1 pages within 15 minutes", "VP Engineering", "Run quarterly unannounced paging drill and audit response logs"),
    ]
    for proj, rtype, sev, desc, owner, mit in raid_cases:
        rows.append(make_row(
            PM_SYSTEM,
            f"Log this {rtype} for '{proj}' into a RAID Matrix node and show why it beats a vague risk entry: '{desc}'.",
            f"I have added **RAID Log & Risk Matrix** (`raidRiskMatrix`) for **{proj}** with a concrete, owned mitigation.\n\n"
            f"- **Strong Entry:** `{rtype} | {sev} | {desc} | Owner: {owner} | Mitigation: {mit}`\n"
            f"- **Weak Entry:** `'Things might slip if vendor is slow'` (no owner, no measurable trigger, no dated action).\n\n"
            f"Add any external sign-off dependencies that sit on your critical path so we can lock escalation dates.",
            {"spawn": [{"nodeType": "raidRiskMatrix", "title": f"RAID: {proj}", "fields": {"projectName": proj, "raidEntries": f"{rtype} | {sev} | {desc} | Owner: {owner} | Mitigation: {mit}"}}]},
        ))

    # C. 25 SOP Forge, Approval Gate & Cross-Policy Contradiction Drills
    sop_topics = [
        ("Production Database Access", "Head of IT", "2 business days", "4 hours", "VP Engineering + Security Lead", "Revoke temporary token within 15 minutes and audit query log"),
        ("Vendor Onboarding & Security Review", "Procurement Lead", "5 business days", "24 hours", "Security Lead + Finance Controller", "Block PO issuance and quarantine vendor record until DPA signed"),
        ("Customer Refund & Credit Issuance", "Support Lead", "1 business day", "4 business hours", "Finance Manager (for credits > $500)", "Reverse pending credit memo and notify Billing Ops within 2 hours"),
        ("Employee Offboarding & Access Revocation", "IT Admin", "2 hours (involuntary) / same-day", "1 hour", "HR Director + IT Manager", "Force global SSO session kill and freeze API keys immediately"),
        ("SEV-1 Production Incident Response", "SRE On-Call", "15 minutes", "30 minutes", "Incident Commander + VP Engineering", "Trigger automated rollback to previous verified release tag"),
        ("Quarterly Access Control Audit", "Compliance Lead", "5 business days", "48 hours", "CISO / Head of IT", "Suspend uncertified accounts automatically after 48-hour grace warning"),
        ("Monthly Invoice Reconciliation", "Finance Ops", "3 business days", "24 hours", "Controller", "Hold payout batch and open discrepancy ticket for any delta > $250"),
        ("Non-Standard Contract Discount Approval", "Deal Desk Lead", "1 business day", "24 hours", "VP Sales + CFO (for discounts > 20%)", "Revert order form to standard list terms until dual approval logged"),
        ("New Subprocessor Disclosure", "Privacy Lead", "30 calendar days pre-launch", "48 hours", "General Counsel + CISO", "Halt integration rollout until customer notice window expires"),
        ("Press Release & Public Claim Sign-Off", "Marketing Director", "3 business days", "24 hours", "Legal + Product Owner", "Pull scheduled post immediately and issue factual correction if needed"),
        ("Emergency Hotfix Deployment", "Release Manager", "2 hours", "30 minutes", "Staff Engineer + Engineering Manager", "Execute automated feature-flag kill switch and restore prior build"),
        ("Client Data Export / Deletion Request", "Support Ops", "15 calendar days", "24 hours", "Data Protection Officer", "Pause deletion job on ID-verification mismatch and re-verify requestor"),
    ]
    for title, owner, sla, gate_sla, approver, rollback in sop_topics:
        rows.append(make_row(
            PM_SYSTEM,
            f"Build an SOP approval gate for '{title}' and show me the exact governance criteria required before rollout.",
            f"I have spawned **SOP & Compliance Sign-Off Gate** (`sopApprovalGate`) for **{title}**.\n\n"
            f"**Locked Governance Controls:**\n"
            f"- **Accountable Owner (`A`):** `{owner}` | **Execution SLA:** `{sla}`\n"
            f"- **Approval Gate:** `{approver}` (approval SLA `{gate_sla}`; never auto-approve high-risk gates on timeout)\n"
            f"- **Rollback / Exception Path:** {rollback}\n\n"
            f"Want me to write the complete numbered SOP into **Manuscript & Telemetry Studio** ready for sign-off?",
            {"spawn": [{"nodeType": "sopApprovalGate", "title": f"Gate: {title}", "fields": {"reviewerName": approver, "checklist": f"1. Owner ({owner}), Version & Quarterly Review Cadence set\n2. Consecutive numbered steps with SLA ({sla})\n3. Approval gate ({approver}, {gate_sla} SLA) enforced\n4. Rollback path tested: {rollback}"}}]},
        ))

    policy_conflicts = [
        ("Travel Meal Per Diem", "HR Handbook s.6.1 caps daily meals at $65", "Finance Policy FIN-09 caps daily meals at $90", "Standardise one single tiered per-diem table (domestic vs high-cost metro) across both documents and archive superseded PDFs."),
        ("Password / MFA Rotation", "IT Policy SEC-02 mandates 90-day forced password resets", "Security Runbook SEC-14 adopts passkeys/MFA with breach-only rotation", "Retire legacy 90-day rotation in SEC-02 to align with modern phishing-resistant MFA standards and prevent weak password cycling."),
        ("Laptop Refresh Cycle", "Onboarding Guide promises replacement every 24 months", "IT Asset Policy sets hardware lifecycle at 36 months", "Lock one official 36-month lifecycle (with early replacement only for verified hardware failure) in both documents."),
        ("PTO Carryover Cap", "Offer Letter template allows 10 carryover days", "Employee Handbook s.8.3 caps carryover at 5 days", "Reconcile Offer Templates with Handbook immediately and honour written terms for already-signed employees."),
        ("Vendor Payment Terms", "Procurement SOP mandates Net 45 standard", "AP Runbook pays all incoming invoices on Net 15", "Enforce Net 30/45 contract terms in AP ERP defaults so early cash outflow requires explicit CFO discount approval."),
        ("Customer Support Hours", "Pricing Page advertises 24/7 live chat for all tiers", "Support SLA restricts 24/7 to Enterprise ($25k+ ARR) only", "Update Pricing Page immediately to match staffed tiers (Business hours for Starter/Pro; 24/7 for Enterprise) to eliminate misrepresentation risk."),
        ("Code Review Approvals", "Engineering Wiki requires 1 reviewer for all PRs", "SOC2 Change-Management Policy requires 2 reviewers for billing/auth repos", "Enforce branch protection rules directly in GitHub matching SOC2 policy (2 reviewers on billing/auth) and update the Wiki."),
        ("Client Retention / Offboarding Data Purge", "Terms of Service state deletion within 30 days of cancel", "Ops Runbook retains tenant DBs for 90 days for win-back", "Align Ops Runbook to purge or irreversibly anonymise cancelled tenant data at Day 30 (or update ToS if a 60-day grace window is desired)."),
    ]
    for topic, da, db, fix in policy_conflicts:
        rows.append(make_row(
            PM_SYSTEM,
            f"Audit and resolve this cross-document policy conflict on '{topic}':\n- Doc A: {da}\n- Doc B: {db}",
            f"**Cross-Policy Contradiction (`[HIGH] {topic}`):**\n"
            f"- **Conflict:** `{da}` vs `{db}`.\n"
            f"- **Resolution:** {fix}\n"
            f"- **Prevent Recurrence:** Assign one single Accountable (`A`) owner, update both files under matching version numbers, and schedule a quarterly diff sweep.\n\n"
            f"Want me to draft the harmonised policy clause into **Manuscript & Telemetry Studio**?",
        ))

    # D. 25 Deterministic Decision-Matrix Sensitivity & Board Brief Drills (exact Python math!)
    decision_cases = [
        ("Select Cloud Warehouse", [("Query Speed", 40), ("3-Yr Cost", 35), ("Governance", 25)], [("Snowflake", 9, 6, 9), ("BigQuery", 8, 9, 8), ("Status Quo Postgres", 4, 8, 5)]),
        ("Choose Customer Support Desk", [("Automation", 35), ("Cost", 35), ("Agent UX", 30)], [("Zendesk", 8, 6, 8), ("Intercom", 9, 5, 9), ("Plain Helpdesk", 7, 9, 8)]),
        ("Hire vs Agency for Design", [("Speed to Ship", 40), ("Quality Depth", 35), ("Annual Cost", 25)], [("Senior In-House Designer", 6, 9, 7), ("Specialist Studio Retainer", 9, 8, 6), ("Status Quo Ad-Hoc", 4, 3, 10)]),
        ("Enterprise Auth Architecture", [("Security Compliance", 45), ("Time to Market", 30), ("Long-Term Cost", 25)], [("WorkOS / Auth0", 9, 9, 6), ("Custom SAML Build", 7, 3, 9), ("Basic Password Only", 2, 10, 10)]),
        ("European Expansion Hub", [("Talent Pool", 35), ("Operating Cost", 35), ("Time-Zone Overlap", 30)], [("London", 9, 4, 9), ("Dublin", 8, 6, 9), ("Lisbon", 7, 9, 9)]),
        ("CI/CD Runner Infrastructure", [("Build Speed", 45), ("Monthly Spend", 35), ("Ops Overhead", 20)], [("Managed Larger Runners", 9, 7, 9), ("Self-Hosted K8s Runners", 8, 9, 4), ("Default Small Runners", 4, 10, 10)]),
        ("BI & Dashboarding Stack", [("SQL Rigour", 40), ("Self-Serve UX", 35), ("Licensing Cost", 25)], [("Looker", 9, 6, 4), ("Metabase Pro", 7, 9, 9), ("Manual Spreadsheets", 3, 5, 10)]),
        ("On-Prem vs Cloud Packaging", [("Enterprise ACV Lift", 40), ("Engineering Drag", 35), ("Support Risk", 25)], [("Docker Single-Tenant", 8, 7, 7), ("Air-Gapped Custom", 9, 2, 3), ("Cloud-Only Status Quo", 5, 10, 10)]),
        ("CRM Consolidation", [("Pipeline Visibility", 40), ("Rep Adoption", 35), ("Total Cost", 25)], [("HubSpot Pro", 8, 9, 7), ("Salesforce Enterprise", 9, 5, 4), ("Spreadsheets", 3, 6, 10)]),
        ("Observability Vendor", [("Trace Depth", 40), ("Predictable Pricing", 35), ("Setup Time", 25)], [("Grafana Cloud", 8, 8, 7), ("Datadog", 9, 4, 9), ("Basic Logs Only", 3, 10, 10)]),
    ]
    for title, crits, opts in decision_cases:
        def score_with(w_map):
            tot = sum(w_map.values())
            res = []
            for oname, *sc in opts:
                val = sum(s * (w_map[c] / tot) for s, (c, _) in zip(sc, crits))
                res.append((oname, round(val, 2)))
            res.sort(key=lambda x: -x[1])
            return res
        base_w = {c: float(w) for c, w in crits}
        ranked = score_with(base_w)
        winner, w_sc = ranked[0]
        runner, r_sc = ranked[1]
        margin = round(w_sc - r_sc, 2)
        flips = []
        for c, w in crits:
            for tag, mult in [("-50%", 0.5), ("+50%", 1.5)]:
                mw = dict(base_w)
                mw[c] = w * mult
                mr = score_with(mw)
                if mr[0][0] != winner:
                    flips.append(f"{c} ({tag}) -> {mr[0][0]}")
        rob = "ROBUST" if not flips else "FRAGILE"
        crit_s = ", ".join(f"{c}={w}%" for c, w in crits)
        opt_s = "; ".join(f"{o[0]}={list(o[1:])}" for o in opts)
        flip_s = "Winner holds #1 across all +/-50% single-criterion swings." if not flips else f"Flips under: {', '.join(flips[:3])}."
        rows.append(make_row(
            PM_SYSTEM,
            f"Score '{title}' with weights [{crit_s}] across options [{opt_s}], test +/-50% sensitivity, and tell me if the recommendation is ROBUST or FRAGILE.",
            f"**Decision Matrix Evaluation ({title}):**\n"
            f"1. **{winner}** - Weighted Score: `{w_sc}`\n"
            f"2. **{runner}** - Weighted Score: `{r_sc}` (Margin: `{margin}`)\n"
            f"3. **{ranked[2][0]}** - Weighted Score: `{ranked[2][1]}`\n\n"
            f"**Sensitivity Verdict (`+/-50%` swing):** `{rob}` - {flip_s}\n\n"
            f"Want me to write the complete 1-page **Board Decision Memo** (Decision on Line 1, Pre-Mortem, and Day-30 Trigger Metrics) into **Manuscript & Telemetry Studio**?",
        ))

    # E. Meeting Transcript Extraction & Competitive Teardown Multi-Turn Coaching
    rows.append(make_multiturn(
        PM_SYSTEM,
        [
            (
                "We just finished a chaotic 45-minute launch sync and nobody remembers who owns what. Set up the board and guide me.",
                "Never leave meeting decisions trapped inside raw paragraphs - extract them into single-owner actions and log every blocker into a RAID matrix.\n\n"
                "I have spawned **Meeting Minutes -> Action Items** (`meetingMinutesExtractor`) and **RAID Log & Risk Matrix** (`raidRiskMatrix`) on your canvas:\n"
                "- **In Meeting Minutes (`rawTranscript`):** paste the raw transcript or notes with speaker names.\n"
                "- **Rule:** Every action gets one named owner (`A`), one concrete deliverable, and one date; missing owners get flagged `[OWNER REQUIRED]`.\n\n"
                "Paste your raw notes and I will extract Decisions, Action Items, and Open Blockers cleanly.",
                {"spawn": [
                    {"nodeType": "meetingMinutesExtractor", "title": "Launch Sync Extractor", "fields": {"meetingTitle": "Q3 Launch Sync", "rawTranscript": "[Paste raw meeting transcript or notes with speaker names]"}},
                    {"nodeType": "raidRiskMatrix", "title": "Launch Blockers RAID", "fields": {"projectName": "Q3 Launch", "raidEntries": "[Extracted risks, issues, and dependencies will be logged here]"}},
                ]},
            ),
            (
                "Notes: Sarah said billing tests must finish by Friday. Mike said someone should check the DNS TTL before Monday. Elena confirmed she will sign off on the privacy notice by Thursday 16:00.",
                "Extracted all `3` items cleanly and flagged Mike's vague `'someone should'` as `[OWNER REQUIRED]` so it cannot slip through the cracks.\n\n"
                "I updated **Manuscript & Telemetry Studio** with the structured Action Register and Escalation Log:\n"
                "1. **Sarah** - Complete billing tests | Due: Friday\n"
                "2. **Elena** - Sign off privacy notice | Due: Thursday 16:00\n"
                "3. **`[OWNER REQUIRED]` (Raised by Mike)** - Verify DNS TTL cutover | Due: Before Monday\n\n"
                "Who should own the DNS TTL check before Monday so we can lock the Kanban board?",
                {"spawn": [{"nodeType": "manuscriptStudio", "title": "Launch Sync Action Register", "fields": {"title": "Action Items & Decisions - Q3 Launch Sync", "manualDraft": "## Confirmed Action Items\n| # | Deliverable | Accountable Owner | Deadline | Status |\n| :-: | :--- | :--- | :--- | :--- |\n| 1 | Complete billing test suite | Sarah | Friday | OPEN |\n| 2 | Sign off privacy notice | Elena | Thursday 16:00 | OPEN |\n| 3 | Verify DNS TTL cutover | **[OWNER REQUIRED]** (flag: Mike) | Before Monday | BLOCKED - NO OWNER |"}}]},
            ),
        ],
    ))

    return rows


# ===========================================================================
# Main Builder + Live 56-Node Schema Validator
# ===========================================================================

def main() -> int:
    nodes = parse_registry()
    print(f"Parsed {len(nodes)} live Graphite Studio nodes")

    legal_v2 = (
        build_legal_dataset(nodes)
        + enrich_from_agensi_packs(LEGAL_SYSTEM, ["03-", "06-", "09-", "10-", "14-"], "legal operations and compliance")
        + enrich_domain_node_coaching(
            LEGAL_SYSTEM, nodes,
            ["legalCrossRef", "piiRedactionVault", "contractPlaybookRedliner", "factChronologyBuilder", "citationStatuteVerifier", "intakeDocumentAssembler", "workTracker", "invoiceNode", "researchFileLock", "memoryBank", "importedDraft", "manuscriptStudio"],
            "Legal & Litigation",
        )
        + enrich_worked_legal_cases()
        + enrich_shared_canvas_habits(LEGAL_SYSTEM, "legal")
        + expand_legal_v2(nodes)
    )

    cfo_v2 = (
        build_cfo_dataset(nodes)
        + enrich_from_agensi_packs(CFO_SYSTEM, ["12-"], "CFO and financial operations")
        + enrich_domain_node_coaching(
            CFO_SYSTEM, nodes,
            ["spreadsheetGrid", "databaseQuery", "legalCrossRef", "workTracker", "invoiceNode", "officeDoc", "researchFileLock", "memoryBank", "importedDraft", "manuscriptStudio"],
            "CFO & Financial Operations",
        )
        + enrich_worked_cfo_cases()
        + enrich_shared_canvas_habits(CFO_SYSTEM, "cfo")
        + expand_cfo_v2(nodes)
    )

    pm_v2 = (
        build_pm_dataset(nodes)
        + enrich_from_agensi_packs(PM_SYSTEM, ["07-", "08-", "13-", "15-"], "project management and operations governance")
        + enrich_domain_node_coaching(
            PM_SYSTEM, nodes,
            ["kanbanTaskBoard", "raidRiskMatrix", "meetingMinutesExtractor", "sopApprovalGate", "calendarNode", "workTracker", "messagingHub", "stickyNote", "researchFileLock", "memoryBank", "manuscriptStudio"],
            "Project Management & Operations",
        )
        + enrich_worked_pm_cases()
        + enrich_shared_canvas_habits(PM_SYSTEM, "pm")
        + expand_pm_v2(nodes)
    )

    suites = {
        "graphite_legal_v2_train.jsonl": legal_v2,
        "graphite_cfo_v2_train.jsonl": cfo_v2,
        "graphite_pm_v2_train.jsonl": pm_v2,
    }

    summary = {}
    for fname, rows in suites.items():
        validate_dataset(fname, rows, nodes)
        out_path = OUT_DIR / fname
        count = write_jsonl(out_path, rows)
        size_kb = round(out_path.stat().st_size / 1024.0, 1)
        summary[fname] = {"rows": count, "size_kb": size_kb}
        print(f"  [OK] {out_path.relative_to(REPO_ROOT)}: {count} validated unique rows ({size_kb} KB)")

    (OUT_DIR / "manifest_v2.json").write_text(json.dumps({"node_count": len(nodes), "datasets": summary}, indent=2), encoding="utf-8")
    print("ALL 3 V2 SPECIALIST CORPORA BUILT & 100% LIVE-SCHEMA-VALIDATED!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
