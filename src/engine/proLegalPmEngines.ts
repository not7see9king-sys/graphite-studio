import { analyzeCraftDiagnostics } from './craftDiagnostics';
import { splitManuscriptIntoChapters } from './epubExporter';
import { runSlopGate } from './slopGate';
import { countWords } from './voiceDnaAnalyzer';

// =========================================================================
// 1. PRO CREATOR ENGINES (Batch Runner, Local Vector Search, Model Arena)
// =========================================================================

export interface BatchChapterResult {
  chapterTitle: string;
  words: number;
  slopScore: number;
  passed: boolean;
  flags: number;
  fkGrade: number;
  passiveHits: number;
}

export function runBatchChapterAudit(
  manuscriptText: string,
  threshold = 22
): {
  results: BatchChapterResult[];
  markdownReport: string;
  csvPayload: string;
  passedCount: number;
  avgSlop: number;
} {
  const chapters = splitManuscriptIntoChapters(manuscriptText, 'Chapter');
  const results: BatchChapterResult[] = chapters.map((ch) => {
    const slop = runSlopGate(ch.body, { threshold });
    const diag = analyzeCraftDiagnostics(ch.body);
    return {
      chapterTitle: ch.title,
      words: diag.words,
      slopScore: slop.score,
      passed: slop.passed,
      flags: slop.violations.length,
      fkGrade: diag.fleschKincaidGrade,
      passiveHits: diag.passiveHits,
    };
  });

  const passedCount = results.filter((r) => r.passed).length;
  const avgSlop =
    results.length > 0
      ? Math.round((results.reduce((sum, r) => sum + r.slopScore, 0) / results.length) * 10) / 10
      : 0;

  const mdRows = results.map(
    (r, idx) =>
      `| ${idx + 1} | ${r.chapterTitle} | ${r.words} | ${r.slopScore}/100 | ${r.passed ? 'PASS' : 'FLAGGED'} | ${r.flags} | ${r.fkGrade} | ${r.passiveHits} |`
  );

  const markdownReport = [
    `=== BATCH MANUSCRIPT AUDIT (${results.length} Chapters | ${passedCount}/${results.length} Passed | Avg Slop: ${avgSlop}/100) ===`,
    '',
    '| # | Chapter | Words | Slop Score | Status | Flags | FK Grade | Passive |',
    '| --- | --- | ---: | ---: | --- | ---: | ---: | ---: |',
    ...mdRows,
  ].join('\n');

  const csvPayload = [
    'Chapter,Words,SlopScore,Status,Flags,FKGrade,PassiveHits',
    ...results.map(
      (r) =>
        `"${r.chapterTitle.replace(/"/g, '""')}",${r.words},${r.slopScore},${r.passed ? 'PASS' : 'FLAGGED'},${r.flags},${r.fkGrade},${r.passiveHits}`
    ),
  ].join('\n');

  return { results, markdownReport, csvPayload, passedCount, avgSlop };
}

function tokenizeForSearch(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3);
}

export interface VectorSearchHit {
  rank: number;
  score: number;
  source: string;
  excerpt: string;
}

/**
 * Deterministic TF-IDF / token-overlap cosine similarity over local document chunks.
 * Works 100% offline with zero network calls; optionally augmented by local Ollama nomic-embed-text.
 */
export function runDeterministicVectorSearch(
  query: string,
  documents: Array<{ source: string; text: string }>,
  topK = 5
): { hits: VectorSearchHit[]; report: string } {
  const qTokens = tokenizeForSearch(query);
  if (qTokens.length === 0 || documents.length === 0) {
    return {
      hits: [],
      report: '[LOCAL VECTOR VAULT] Enter a search query and wire Canon/Draft/Folder sources to retrieve semantic matches.',
    };
  }

  const chunks: Array<{ source: string; text: string; tokens: string[] }> = [];
  for (const doc of documents) {
    const paras = doc.text
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter((p) => p.length > 20);
    if (paras.length === 0 && doc.text.trim()) {
      chunks.push({ source: doc.source, text: doc.text.trim(), tokens: tokenizeForSearch(doc.text) });
    } else {
      for (const p of paras) {
        chunks.push({ source: doc.source, text: p, tokens: tokenizeForSearch(p) });
      }
    }
  }

  // Inverse document frequency across chunks
  const df = new Map<string, number>();
  for (const ch of chunks) {
    const uniq = new Set(ch.tokens);
    for (const tok of uniq) df.set(tok, (df.get(tok) ?? 0) + 1);
  }
  const N = Math.max(1, chunks.length);
  const idf = (tok: string) => Math.log(1 + N / (1 + (df.get(tok) ?? 0)));

  const qVec = new Map<string, number>();
  for (const tok of qTokens) qVec.set(tok, (qVec.get(tok) ?? 0) + idf(tok));
  const qNorm = Math.sqrt([...qVec.values()].reduce((s, v) => s + v * v, 0)) || 1;

  const scored = chunks
    .map((ch) => {
      const cVec = new Map<string, number>();
      for (const tok of ch.tokens) {
        if (qVec.has(tok)) cVec.set(tok, (cVec.get(tok) ?? 0) + idf(tok));
      }
      let dot = 0;
      for (const [tok, qv] of qVec.entries()) {
        dot += qv * (cVec.get(tok) ?? 0);
      }
      const cNorm = Math.sqrt(ch.tokens.length) || 1;
      const score = Math.round((dot / (qNorm * cNorm)) * 1000) / 1000;
      return { source: ch.source, excerpt: ch.text.slice(0, 360), score };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, topK))
    .map((item, idx) => ({ rank: idx + 1, ...item }));

  const report =
    scored.length === 0
      ? `[LOCAL VECTOR VAULT - Query: "${query}"]\nNo matching passages found across ${chunks.length} indexed chunks.`
      : [
          `=== LOCAL VECTOR VAULT RESULTS (Query: "${query}" | ${scored.length}/${chunks.length} chunks matched) ===`,
          ...scored.map(
            (h) => `\n[${h.rank}] Score ${h.score.toFixed(3)} - Source: ${h.source}\n${h.excerpt}`
          ),
        ].join('\n');

  return { hits: scored, report };
}

export interface ArenaCandidateScore {
  label: string;
  words: number;
  slopScore: number;
  passed: boolean;
  flags: number;
  fkGrade: number;
  emDashes: number;
  draft: string;
}

export function runModelArenaComparison(
  candidates: Array<{ label: string; draft: string }>,
  threshold = 20
): { ranked: ArenaCandidateScore[]; report: string; winner: ArenaCandidateScore | null } {
  const scored: ArenaCandidateScore[] = candidates
    .filter((c) => c.draft.trim().length > 0)
    .map((c) => {
      const slop = runSlopGate(c.draft, { threshold });
      const diag = analyzeCraftDiagnostics(c.draft);
      return {
        label: c.label,
        words: diag.words,
        slopScore: slop.score,
        passed: slop.passed,
        flags: slop.violations.length,
        fkGrade: diag.fleschKincaidGrade,
        emDashes: diag.emDashCount,
        draft: c.draft,
      };
    })
    .sort((a, b) => a.slopScore - b.slopScore || a.flags - b.flags || b.words - a.words);

  const winner = scored[0] ?? null;
  const report = [
    `=== MODEL A/B BENCHMARK ARENA (${scored.length} Candidates | Threshold <= ${threshold}) ===`,
    winner ? `WINNER: ${winner.label} (Slop ${winner.slopScore}/100, ${winner.words}w, FK ${winner.fkGrade})` : 'No candidates supplied.',
    '',
    '| Rank | Model / Candidate | Words | Slop Score | Status | Flags | FK Grade | Em Dashes |',
    '| --- | --- | ---: | ---: | --- | ---: | ---: | ---: |',
    ...scored.map(
      (s, i) =>
        `| ${i + 1} | ${s.label} | ${s.words} | ${s.slopScore}/100 | ${s.passed ? 'PASS' : 'FAIL'} | ${s.flags} | ${s.fkGrade} | ${s.emDashes} |`
    ),
  ].join('\n');

  return { ranked: scored, report, winner };
}

// =========================================================================
// 2. LEGAL PRACTICE ENGINES (PII Redaction, Playbook Redliner, Chronology,
//    Citation Pinpoint Verifier, Intake Document Assembler)
// =========================================================================

export interface PiiRedactionResult {
  redactedText: string;
  vaultMapJson: string;
  redactionCount: number;
  categoriesFound: Record<string, number>;
}

export function runPiiRedaction(
  text: string,
  customSensitiveNamesCsv = ''
): PiiRedactionResult {
  let out = text;
  const mapping: Record<string, string> = {};
  const reverse = new Map<string, string>();
  const counts: Record<string, number> = {};

  const tokenise = (category: string, rawMatch: string): string => {
    const key = `${category}::${rawMatch.toLowerCase()}`;
    const existing = reverse.get(key);
    if (existing) return existing;
    counts[category] = (counts[category] ?? 0) + 1;
    const token = `[${category}_${String(counts[category]).padStart(2, '0')}]`;
    reverse.set(key, token);
    mapping[token] = rawMatch;
    return token;
  };

  // 1. Custom privileged names / client entities first (longest first so full names beat surnames)
  const customNames = customSensitiveNamesCsv
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2)
    .sort((a, b) => b.length - a.length);

  for (const name of customNames) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), (m) => tokenise('CLIENT', m));
  }

  // 2. Standard deterministic PII patterns
  const patterns: Array<[string, RegExp]> = [
    ['SSN', /\b\d{3}-\d{2}-\d{4}\b/g],
    ['SA_ID', /\b\d{13}\b/g],
    ['EMAIL', /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi],
    ['PHONE', /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]\d{3}[\s.-]\d{4}\b/g],
    ['CARD_ACCT', /\b(?:\d{4}[-\s]?){3}\d{4}\b/g],
    ['IBAN', /\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g],
    ['IPV4', /\b(?:\d{1,3}\.){3}\d{1,3}\b/g],
  ];

  for (const [cat, regex] of patterns) {
    out = out.replace(regex, (m) => tokenise(cat, m));
  }

  const redactionCount = Object.keys(mapping).length;
  return {
    redactedText: out,
    vaultMapJson: JSON.stringify(
      {
        notice: 'LOCAL REVERSIBLE PII VAULT - KEEP STRICTLY OFFLINE',
        redactionCount,
        categories: counts,
        tokens: mapping,
      },
      null,
      2
    ),
    redactionCount,
    categoriesFound: counts,
  };
}

interface PlaybookControl {
  id: string;
  title: string;
  keywords: RegExp;
  riskIfMissing: 'HIGH' | 'MEDIUM';
  fallbackClause: string;
}

const STANDARD_CONTRACT_CONTROLS: PlaybookControl[] = [
  {
    id: 'LIABILITY_CAP',
    title: 'Limitation of Liability Cap',
    keywords: /\b(limitation of liability|aggregate liability|liability cap|not exceed|consequential damages)\b/i,
    riskIfMissing: 'HIGH',
    fallbackClause:
      'Neither party\'s aggregate liability under this Agreement shall exceed fees paid or payable during the preceding twelve (12) months, excluding wilful misconduct or indemnity obligations.',
  },
  {
    id: 'INDEMNITY',
    title: 'Mutual Indemnification',
    keywords: /\b(indemnif|hold harmless|defend and indemnify)\b/i,
    riskIfMissing: 'HIGH',
    fallbackClause:
      'Each party shall defend and indemnify the other against third-party claims arising from IP infringement, gross negligence, or breach of confidentiality.',
  },
  {
    id: 'GOVERNING_LAW',
    title: 'Governing Law & Venue',
    keywords: /\b(governing law|jurisdiction|venue|arbitration|courts of)\b/i,
    riskIfMissing: 'MEDIUM',
    fallbackClause:
      'This Agreement is governed by the laws of the designated home jurisdiction without regard to conflict-of-law principles.',
  },
  {
    id: 'TERMINATION',
    title: 'Termination & Cure Period',
    keywords: /\b(termination|terminate|cure period|material breach|days[\'\u2019]? written notice)\b/i,
    riskIfMissing: 'HIGH',
    fallbackClause:
      'Either party may terminate for material breach uncured within thirty (30) days of written notice, or for convenience on sixty (60) days\' notice.',
  },
  {
    id: 'CONFIDENTIALITY',
    title: 'Confidentiality & Data Protection',
    keywords: /\b(confidential|non-disclosure|proprietary information|data protection|po[pi]ia|gdpr)\b/i,
    riskIfMissing: 'HIGH',
    fallbackClause:
      'Receiving Party shall protect Confidential Information with at least reasonable care and use it solely to perform obligations under this Agreement.',
  },
  {
    id: 'IP_OWNERSHIP',
    title: 'Intellectual Property Ownership',
    keywords: /\b(intellectual property|work made for hire|pre-existing ip|licence|license|ownership of deliverables)\b/i,
    riskIfMissing: 'HIGH',
    fallbackClause:
      'Client owns final paid deliverables; Vendor retains all pre-existing tools, methodologies, and background intellectual property.',
  },
  {
    id: 'PAYMENT_TERMS',
    title: 'Payment & Late-Fee Terms',
    keywords: /\b(payment terms|net\s*\d+|invoice|due within|interest rate|late fee)\b/i,
    riskIfMissing: 'MEDIUM',
    fallbackClause:
      'Undisputed invoices are payable Net 30 days from receipt; disputed portions must be notified in writing within ten (10) business days.',
  },
];

export function runContractPlaybookAudit(
  contractText: string,
  customPlaybookRules = ''
): {
  riskScore: number;
  missingCount: number;
  redFlags: string[];
  report: string;
} {
  const missing: PlaybookControl[] = [];
  const present: PlaybookControl[] = [];

  for (const ctrl of STANDARD_CONTRACT_CONTROLS) {
    if (ctrl.keywords.test(contractText)) present.push(ctrl);
    else missing.push(ctrl);
  }

  // Deterministic hostile trap checks
  const redFlags: string[] = [];
  if (/\b(auto-?renew\w*|automatically renew\w*)\b/i.test(contractText) && !/\bopt[- ]?out\b/i.test(contractText)) {
    redFlags.push('TRAP: Auto-renewal clause detected without explicit opt-out reminder window.');
  }
  if (/\bunlimited liability\b/i.test(contractText)) {
    redFlags.push('TRAP: Uncapped / unlimited liability exposure detected.');
  }
  if (/\bsole discretion\b/i.test(contractText)) {
    redFlags.push('TRAP: Unilateral "sole discretion" modification or termination right detected.');
  }
  if (/\bnon-compete|exclusiv(e|ity)\b/i.test(contractText)) {
    redFlags.push('TRAP: Exclusivity or non-compete restraint detected - verify scope and duration.');
  }
  if (/\bperpetual, irrevocable\b/i.test(contractText)) {
    redFlags.push('TRAP: Perpetual irrevocable licence grant detected - confirm IP intent.');
  }

  // Check custom firm playbook required terms
  const customRules = customPlaybookRules
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 2);
  const missedCustom: string[] = [];
  for (const rule of customRules) {
    const keyWord = rule.split(':')[0].trim();
    if (keyWord.length >= 3 && !new RegExp(keyWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(contractText)) {
      missedCustom.push(rule);
    }
  }

  const riskScore = Math.min(
    100,
    missing.reduce((acc, m) => acc + (m.riskIfMissing === 'HIGH' ? 16 : 9), 0) +
      redFlags.length * 14 +
      missedCustom.length * 10
  );

  const report = [
    `=== CONTRACT PLAYBOOK REDLINE AUDIT (Risk Score: ${riskScore}/100 | ${present.length}/${STANDARD_CONTRACT_CONTROLS.length} Core Controls Present) ===`,
    '',
    redFlags.length > 0
      ? `HOSTILE CLAUSE TRAPS (${redFlags.length}):\n${redFlags.map((f, i) => `${i + 1}. ${f}`).join('\n')}`
      : 'HOSTILE CLAUSE TRAPS: None detected in deterministic scan.',
    '',
    missing.length > 0
      ? `MISSING PROTECTIVE CLAUSES & RECOMMENDED FALLBACK LANGUAGE (${missing.length}):\n${missing
          .map((m, i) => `${i + 1}. [${m.riskIfMissing}] ${m.title}\n   SUGGESTED REDLINE: "${m.fallbackClause}"`)
          .join('\n')}`
      : 'MISSING PROTECTIVE CLAUSES: All 7 core commercial controls present.',
    missedCustom.length > 0
      ? `\nFIRM PLAYBOOK GAPS (${missedCustom.length}):\n${missedCustom.map((c, i) => `${i + 1}. Missing: ${c}`).join('\n')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  return { riskScore, missingCount: missing.length, redFlags, report };
}

export interface ChronologyEntry {
  sortKey: string;
  dateLabel: string;
  batesRef: string;
  amount: number;
  summary: string;
}

const MONTH_MAP: Record<string, string> = {
  jan: '01', january: '01', feb: '02', february: '02', mar: '03', march: '03',
  apr: '04', april: '04', may: '05', jun: '06', june: '06', jul: '07', july: '07',
  aug: '08', august: '08', sep: '09', sept: '09', september: '09',
  oct: '10', october: '10', nov: '11', november: '11', dec: '12', december: '12',
};

function parseDateToIso(raw: string): string {
  const iso = raw.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = raw.match(/\b(\d{1,2})\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{4})\b/i);
  if (dmy) {
    return `${dmy[3]}-${MONTH_MAP[dmy[2].toLowerCase()] ?? '01'}-${dmy[1].padStart(2, '0')}`;
  }
  const mdy = raw.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2}),?\s+(\d{4})\b/i);
  if (mdy) {
    return `${mdy[3]}-${MONTH_MAP[mdy[1].toLowerCase()] ?? '01'}-${mdy[2].padStart(2, '0')}`;
  }
  const slash = raw.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
  if (slash) {
    return `${slash[3]}-${slash[1].padStart(2, '0')}-${slash[2].padStart(2, '0')}`;
  }
  return '9999-99-99';
}

export function buildFactChronology(rawRecords: string, currency = '$'): {
  entries: ChronologyEntry[];
  totalDamages: number;
  markdown: string;
  csv: string;
} {
  const lines = rawRecords
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 6);

  const datePattern =
    /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{4}|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2},?\s+\d{4}|\d{1,2}\/\d{1,2}\/\d{4})\b/i;

  const entries: ChronologyEntry[] = [];
  for (const line of lines) {
    const dm = line.match(datePattern);
    if (!dm) continue;
    const dateLabel = dm[0];
    const sortKey = parseDateToIso(dateLabel);
    const batesMatch = line.match(/\b((?:BATES|EXH|MED|REC|DOC|P\.?)[-\s]?\d{1,6})\b/i);
    const amtMatch = line.match(/[$£€R]\s?([\d,]+(?:\.\d{1,2})?)/);
    const amount = amtMatch ? Number(amtMatch[1].replace(/,/g, '')) || 0 : 0;
    entries.push({
      sortKey,
      dateLabel,
      batesRef: batesMatch ? batesMatch[1].toUpperCase() : 'UNMARKED',
      amount,
      summary: line.replace(/\|/g, '/'),
    });
  }

  entries.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  const totalDamages = Math.round(entries.reduce((s, e) => s + e.amount, 0) * 100) / 100;

  const markdown = [
    `=== LITIGATION & MEDICAL CHRONOLOGY (${entries.length} Dated Events | Running Damages/Costs: ${currency}${totalDamages.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}) ===`,
    '',
    '| # | ISO Date | Bates / Source | Amount | Event Description |',
    '| --- | --- | --- | ---: | --- |',
    ...entries.map(
      (e, i) =>
        `| ${i + 1} | ${e.sortKey} | ${e.batesRef} | ${e.amount > 0 ? `${currency}${e.amount.toFixed(2)}` : '-'} | ${e.summary} |`
    ),
  ].join('\n');

  const csv = [
    'Date,BatesRef,Amount,Description',
    ...entries.map((e) => `${e.sortKey},"${e.batesRef}",${e.amount.toFixed(2)},"${e.summary.replace(/"/g, '""')}"`),
  ].join('\n');

  return { entries, totalDamages, markdown, csv };
}

export function verifyCitationsAndExhibits(
  draftText: string,
  lockedSourcesText: string
): {
  passed: boolean;
  verifiedCount: number;
  unverified: string[];
  report: string;
} {
  const sourceLower = lockedSourcesText.toLowerCase();
  const citedRefs = new Set<string>();

  const refMatches = draftText.matchAll(/\b((?:Exhibit|Exh\.?|BATES|Tab|Section|Clause)\s+[A-Z0-9.-]{1,16})\b/gi);
  for (const m of refMatches) citedRefs.add(m[1].trim());

  const moneyMatches = draftText.matchAll(/([$£€R]\s?[\d,]+(?:\.\d{1,2})?)/g);
  for (const m of moneyMatches) citedRefs.add(m[1].replace(/\s+/g, ''));

  const verified: string[] = [];
  const unverified: string[] = [];

  for (const ref of citedRefs) {
    const cleanNeedle = ref.toLowerCase().replace(/\s+/g, ' ');
    const compactNeedle = cleanNeedle.replace(/,/g, '');
    if (sourceLower.includes(cleanNeedle) || sourceLower.replace(/,/g, '').includes(compactNeedle)) {
      verified.push(ref);
    } else {
      unverified.push(ref);
    }
  }

  const passed = unverified.length === 0;
  const report = [
    `=== CITATION & EXHIBIT PINPOINT VERIFIER (${passed ? 'PASS - ALL VERIFIED' : `BLOCKED - ${unverified.length} UNVERIFIED`}) ===`,
    `Verified Citations/Figures: ${verified.length} | Unverified / Potential Hallucinations: ${unverified.length}`,
    '',
    unverified.length > 0
      ? `FAIL-CLOSED UNVERIFIED CITATIONS (Not found in wired Canon/Exhibits):\n${unverified.map((u, i) => `${i + 1}. [UNVERIFIED] ${u}`).join('\n')}`
      : 'All cited exhibits and currency amounts matched locked source files.',
    verified.length > 0 ? `\nVERIFIED MATCHES:\n${verified.map((v) => `- ${v}`).join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return { passed, verifiedCount: verified.length, unverified, report };
}

export function assembleLegalDocument(
  templateKind: string,
  intakeRaw: string,
  jurisdiction = 'High Court / General Commercial'
): { assembled: string; fieldsParsed: number } {
  const kv: Record<string, string> = {};
  for (const line of intakeRaw.split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx > 1 && idx < 40) {
      const k = line.slice(0, idx).trim().toLowerCase().replace(/\s+/g, '_');
      const v = line.slice(idx + 1).trim();
      if (v) kv[k] = v;
    }
  }

  const client = kv.client || kv.client_name || kv.plaintiff || '[CLIENT NAME]';
  const opposing = kv.opposing_party || kv.defendant || kv.counterparty || '[OPPOSING PARTY]';
  const matter = kv.matter || kv.claim || kv.subject || 'Commercial Dispute & Recovery';
  const amount = kv.amount || kv.damages || kv.claim_amount || '[CLAIM AMOUNT]';
  const incidentDate = kv.date || kv.incident_date || new Date().toISOString().slice(0, 10);
  const counsel = kv.counsel || kv.firm || 'Counsel of Record';
  const facts = kv.facts || kv.summary || intakeRaw.trim();
  const today = new Date().toISOString().slice(0, 10);

  let assembled = '';
  if (/engagement/i.test(templateKind)) {
    assembled = [
      `# LETTER OF ENGAGEMENT`,
      `Date: ${today} | Jurisdiction: ${jurisdiction}`,
      '',
      `Dear ${client},`,
      '',
      `This letter confirms that ${counsel} has been retained to represent you in connection with **${matter}** (counterparty: ${opposing}).`,
      '',
      `## 1. Scope of Representation`,
      facts,
      '',
      `## 2. Fees, Billing & Confidentiality`,
      `Time is recorded in encrypted six-minute increments under Graphite Studio's Work & Billable Timer. All client files remain strictly confidential and are never used to train external AI models.`,
      '',
      `## 3. Acceptance`,
      `Signed: _______________________ (${client})   Date: ____________`,
    ].join('\n');
  } else if (/pleading|complaint|motion/i.test(templateKind)) {
    assembled = [
      `IN THE ${jurisdiction.toUpperCase()}`,
      `${client.toUpperCase()}, Plaintiff`,
      `v.`,
      `${opposing.toUpperCase()}, Defendant`,
      '',
      `# ${templateKind.toUpperCase()}: ${matter.toUpperCase()}`,
      '',
      `1. **Parties & Jurisdiction:** Plaintiff ${client} brings this action against Defendant ${opposing} within the jurisdiction of ${jurisdiction}.`,
      `2. **Material Facts (arising on or about ${incidentDate}):** ${facts}`,
      `3. **Relief Sought:** Judgement in the liquidated amount of ${amount}, together with interest and costs of suit.`,
      '',
      `Respectfully submitted on ${today} by ${counsel}.`,
    ].join('\n');
  } else {
    // Formal Demand Letter default
    assembled = [
      `# FORMAL LETTER OF DEMAND`,
      `Date: ${today} | WITHOUT PREJUDICE SAVE AS TO COSTS`,
      `To: ${opposing}`,
      `From: ${counsel}, on behalf of ${client}`,
      `Re: ${matter} (Incident / Breach Date: ${incidentDate})`,
      '',
      `Dear Sir / Madam,`,
      '',
      `We represent ${client} regarding ${matter}. Based on verified records in our possession:`,
      '',
      facts,
      '',
      `Accordingly, demand is hereby made for payment / cure in the sum of **${amount}** within fourteen (14) calendar days of receipt of this notice. Failing satisfactory resolution, our client reserves all rights to institute formal proceedings in ${jurisdiction} without further notice.`,
      '',
      `Yours faithfully,`,
      `${counsel}`,
    ].join('\n');
  }

  return { assembled, fieldsParsed: Object.keys(kv).length };
}

// =========================================================================
// 3. PROJECT MANAGEMENT & OPERATIONS ENGINES (Kanban, RAID, Meetings, SOP Gate)
// =========================================================================

export interface KanbanTask {
  title: string;
  owner: string;
  status: 'Todo' | 'In Progress' | 'Blocked' | 'Done';
  hours: number;
  dueDate: string;
}

export function runKanbanBoard(
  tasksRaw: string,
  sprintName = 'Current Sprint',
  capacityHours = 40
): {
  tasks: KanbanTask[];
  totalHours: number;
  donePct: number;
  blockedCount: number;
  report: string;
  calendarEventsJson: string;
} {
  const tasks: KanbanTask[] = [];
  for (const rawLine of tasksRaw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || /^task\s*\|/i.test(line)) continue;
    const parts = line.split('|').map((p) => p.trim());
    const title = parts[0] || '';
    if (!title) continue;
    const owner = parts[1] || 'Unassigned';
    const rawStatus = (parts[2] || 'Todo').toLowerCase();
    const status: KanbanTask['status'] = rawStatus.includes('done')
      ? 'Done'
      : rawStatus.includes('block')
        ? 'Blocked'
        : rawStatus.includes('prog') || rawStatus.includes('doing')
          ? 'In Progress'
          : 'Todo';
    const hours = Math.max(0, Number((parts[3] || '2').replace(/[^\d.]/g, '')) || 0);
    const dueDate = parts[4] || new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
    tasks.push({ title, owner, status, hours, dueDate });
  }

  const totalHours = Math.round(tasks.reduce((s, t) => s + t.hours, 0) * 10) / 10;
  const doneCount = tasks.filter((t) => t.status === 'Done').length;
  const blockedCount = tasks.filter((t) => t.status === 'Blocked').length;
  const donePct = tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : 0;
  const overCapacity = totalHours > capacityHours;

  const calendarEvents = tasks
    .filter((t) => t.status !== 'Done' && /^\d{4}-\d{2}-\d{2}$/.test(t.dueDate))
    .map((t) => ({
      title: `[${sprintName}] ${t.title} (${t.owner})`,
      date: t.dueDate,
      category: 'deadline',
      notes: `Status: ${t.status} | Est: ${t.hours}h`,
    }));

  const report = [
    `=== PROJECT KANBAN BOARD: ${sprintName} ===`,
    `Tasks: ${tasks.length} | Done: ${doneCount} (${donePct}%) | Blocked: ${blockedCount} | Load: ${totalHours}h / ${capacityHours}h ${overCapacity ? '[OVER CAPACITY]' : '[ON TRACK]'}`,
    '',
    '| Status | Task | Owner | Est. Hours | Due Date |',
    '| --- | --- | --- | ---: | --- |',
    ...tasks.map((t) => `| ${t.status} | ${t.title} | ${t.owner} | ${t.hours}h | ${t.dueDate} |`),
  ].join('\n');

  return {
    tasks,
    totalHours,
    donePct,
    blockedCount,
    report,
    calendarEventsJson: JSON.stringify(calendarEvents, null, 2),
  };
}

export interface RaidItem {
  kind: 'Risk' | 'Assumption' | 'Issue' | 'Dependency';
  title: string;
  impact: number;
  likelihood: number;
  severity: number;
  owner: string;
  mitigation: string;
}

export function runRaidMatrix(raidRaw: string, projectName = 'Project Delivery'): {
  items: RaidItem[];
  criticalCount: number;
  report: string;
} {
  const items: RaidItem[] = [];
  for (const rawLine of raidRaw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || /^type\s*\|/i.test(line)) continue;
    const parts = line.split('|').map((p) => p.trim());
    if (parts.length < 2) continue;
    const rawKind = parts[0].toLowerCase();
    const kind: RaidItem['kind'] = rawKind.startsWith('a')
      ? 'Assumption'
      : rawKind.startsWith('i')
        ? 'Issue'
        : rawKind.startsWith('d')
          ? 'Dependency'
          : 'Risk';
    const title = parts[1];
    const impact = Math.max(1, Math.min(5, Number(parts[2]) || 3));
    const likelihood = Math.max(1, Math.min(5, Number(parts[3]) || 3));
    const owner = parts[4] || 'PM';
    const mitigation = parts[5] || 'Assign owner and review next standup.';
    items.push({ kind, title, impact, likelihood, severity: impact * likelihood, owner, mitigation });
  }

  items.sort((a, b) => b.severity - a.severity);
  const criticalCount = items.filter((i) => i.severity >= 15).length;

  const report = [
    `=== RAID LOG & RISK MATRIX: ${projectName} (${items.length} Items | ${criticalCount} CRITICAL >= 15) ===`,
    '',
    '| Severity | Type | Item | I x L | Owner | Mitigation |',
    '| ---: | --- | --- | --- | --- | --- |',
    ...items.map(
      (i) =>
        `| ${i.severity >= 15 ? `CRIT (${i.severity})` : i.severity} | ${i.kind} | ${i.title} | ${i.impact}x${i.likelihood} | ${i.owner} | ${i.mitigation} |`
    ),
  ].join('\n');

  return { items, criticalCount, report };
}

export function extractMeetingMinutes(
  transcript: string,
  meetingTitle = 'Project Sync'
): {
  decisions: string[];
  actions: Array<{ task: string; owner: string; due: string }>;
  questions: string[];
  report: string;
  kanbanLines: string;
} {
  const decisions: string[] = [];
  const actions: Array<{ task: string; owner: string; due: string }> = [];
  const questions: string[] = [];
  const defaultDue = new Date(Date.now() + 5 * 86400_000).toISOString().slice(0, 10);

  for (const rawLine of transcript.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^(?:DECISION:|AGREED:|APPROVED:)|\b(we agreed|decided to|approved)\b/i.test(line)) {
      decisions.push(line.replace(/^(?:DECISION:|AGREED:|APPROVED:)\s*/i, ''));
    } else if (/^(?:ACTION:|TODO:|TASK:)|\b(will send|will draft|will review|to follow up|assigned to|@\w+)\b/i.test(line)) {
      const ownerMatch = line.match(/@([A-Za-z0-9_-]+)|^([A-Z][a-z]+)\s+(?:will|to)\b/);
      const dueMatch = line.match(/\b(\d{4}-\d{2}-\d{2})\b/);
      actions.push({
        task: line.replace(/^(?:ACTION:|TODO:|TASK:)\s*/i, ''),
        owner: ownerMatch?.[1] || ownerMatch?.[2] || 'Owner TBD',
        due: dueMatch?.[1] || defaultDue,
      });
    } else if (line.endsWith('?')) {
      questions.push(line);
    }
  }

  const kanbanLines = actions.map((a) => `${a.task} | ${a.owner} | Todo | 2 | ${a.due}`).join('\n');
  const report = [
    `=== MEETING MINUTES: ${meetingTitle} ===`,
    `Decisions: ${decisions.length} | Action Items: ${actions.length} | Open Questions: ${questions.length}`,
    '',
    'DECISIONS:',
    ...(decisions.length ? decisions.map((d, i) => `${i + 1}. ${d}`) : ['- None explicitly recorded.']),
    '',
    'ACTION ITEMS:',
    ...(actions.length
      ? actions.map((a, i) => `${i + 1}. ${a.task} (Owner: ${a.owner} | Due: ${a.due})`)
      : ['- None detected.']),
    questions.length > 0 ? `\nOPEN QUESTIONS:\n${questions.map((q) => `- ${q}`).join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return { decisions, actions, questions, report, kanbanLines };
}

function quickDigestHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function runSopApprovalGate(
  checklistRaw: string,
  deliverableText: string,
  reviewer = 'Approver'
): {
  passed: boolean;
  checkedCount: number;
  totalCount: number;
  missingItems: string[];
  auditHash: string;
  report: string;
} {
  const checked: string[] = [];
  const missingItems: string[] = [];

  for (const rawLine of checklistRaw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^\[[xX]\]|^- \[[xX]\]|^DONE:/i.test(line)) {
      checked.push(line.replace(/^(?:- )?\[[xX]\]\s*|^DONE:\s*/i, ''));
    } else {
      missingItems.push(line.replace(/^(?:- )?\[\s*\]\s*/i, ''));
    }
  }

  const totalCount = checked.length + missingItems.length;
  const passed = totalCount > 0 && missingItems.length === 0;
  const timestamp = new Date().toISOString();
  const auditHash = quickDigestHex(`${timestamp}|${reviewer}|${checked.join('|')}|${deliverableText.slice(0, 4000)}`);

  const report = [
    `=== SOP & COMPLIANCE SIGN-OFF GATE: ${passed ? 'APPROVED (CLEARED FOR DISPATCH)' : 'BLOCKED (INCOMPLETE CONTROLS)'} ===`,
    `Controls Verified: ${checked.length}/${totalCount} | Reviewer: ${reviewer} | Words Audited: ${countWords(deliverableText)}`,
    `Audit Digest: SOP-${auditHash.toUpperCase()} | Timestamp: ${timestamp}`,
    '',
    missingItems.length > 0
      ? `BLOCKING ITEMS STILL UNCHECKED (${missingItems.length}):\n${missingItems.map((m, i) => `${i + 1}. [ ] ${m}`).join('\n')}`
      : 'All mandatory SOP controls verified. Downstream dispatch permitted.',
  ].join('\n');

  return {
    passed,
    checkedCount: checked.length,
    totalCount,
    missingItems,
    auditHash: `SOP-${auditHash.toUpperCase()}`,
    report,
  };
}
