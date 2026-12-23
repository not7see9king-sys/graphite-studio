export type MemoryCategory = 'style' | 'preference' | 'genre' | 'anti-slop' | 'workflow' | 'project';

export interface UserMemoryEntry {
  id: string;
  category: MemoryCategory;
  fact: string;
  source: 'auto-learned' | 'manual' | 'hermes-sync';
  createdAt: string;
}

const STORAGE_KEY = 'prosegraph_user_memory_v1';

export function loadUserMemories(): UserMemoryEntry[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as UserMemoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveUserMemories(entries: UserMemoryEntry[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, 100)));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Deterministically extracts explicit user style, preference, and anti-slop rules
 * from chat turns (works both offline and alongside LLM `remember` actions).
 */
export function extractLearnedPreferences(message: string): Array<{ category: MemoryCategory; fact: string }> {
  const learned: Array<{ category: MemoryCategory; fact: string }> = [];
  const trimmed = message.trim();
  if (!trimmed) return learned;

  const patterns: Array<{ regex: RegExp; category: MemoryCategory; prefix: string }> = [
    {
      regex: /(?:remember(?:\s+that)?|keep in mind(?:\s+that)?|note that)\s+([^.!?\n]{8,180})/gi,
      category: 'preference',
      prefix: '',
    },
    {
      regex: /(?:i\s+(?:always\s+)?prefer|my\s+style\s+is|i\s+like\s+writing\s+in|write\s+in)\s+([^.!?\n]{6,160})/gi,
      category: 'style',
      prefix: 'Prefers ',
    },
    {
      regex: /(?:never\s+use|avoid\s+using|i\s+hate|ban\s+the\s+(?:word|trope|phrase))\s+([^.!?\n]{4,140})/gi,
      category: 'anti-slop',
      prefix: 'Avoids ',
    },
    {
      regex: /(?:my\s+favou?rite\s+genre\s+is|i\s+usually\s+write)\s+([^.!?\n]{4,120})/gi,
      category: 'genre',
      prefix: 'Genre focus: ',
    },
  ];

  for (const p of patterns) {
    p.regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = p.regex.exec(trimmed)) !== null) {
      const captured = m[1].trim().replace(/^[:,-]\s*/, '');
      if (captured.length >= 4) {
        learned.push({
          category: p.category,
          fact: `${p.prefix}${captured}`.trim(),
        });
      }
    }
  }

  return learned;
}

const GLOBAL_PORTABLE_CATEGORIES = new Set<string>([
  'style',
  'preference',
  'anti-slop',
  'workflow',
  'genre',
]);

const PROJECT_SPECIFIC_PATTERN =
  /\b(d&d|dnd|ledger heist|city watch|courier|sign of passage|water drop|gas flame|beat \d|session focus|locked:|oakhaven|syndicate)\b/i;

function extractSignificantTerms(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 5)
  );
}

/**
 * Prevents cross-project memory bleed:
 * - Only portable style/anti-slop/workflow rules carry globally across unrelated projects.
 * - Any legacy project/plot/arc entry or example-bearing note is suppressed unless it
 *   actually matches the active canvas context.
 */
export function filterRelevantMemories(
  entries: UserMemoryEntry[],
  activeContextHint = ''
): UserMemoryEntry[] {
  const ctxTerms = extractSignificantTerms(activeContextHint);
  const ctxLower = activeContextHint.toLowerCase();
  const seen = new Set<string>();
  const kept: UserMemoryEntry[] = [];

  for (const e of entries) {
    const cat = String(e.category || '').toLowerCase();
    const fact = e.fact.trim();
    if (!fact) continue;

    // Normalize duplicate/near-duplicate facts
    const sig = fact.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 48);
    if (seen.has(sig)) continue;

    const isPortable = GLOBAL_PORTABLE_CATEGORIES.has(cat);
    const hasProjectSpecificExample = PROJECT_SPECIFIC_PATTERN.test(fact);

    if (!isPortable || hasProjectSpecificExample) {
      // Only include if the active canvas genuinely mentions this project/entity
      if (!activeContextHint.trim()) continue;
      const factTerms = extractSignificantTerms(fact);
      let overlap = 0;
      for (const t of factTerms) {
        if (ctxTerms.has(t)) overlap += 1;
      }
      const isDndContext = /\b(d&d|dnd|dungeon|campaign|ttrpg)\b/i.test(ctxLower);
      const isDndFact = /\b(d&d|dnd|water drop|gas flame|city watch|ledger heist|sign of passage)\b/i.test(fact);
      if (isDndFact && !isDndContext) continue;
      if (overlap < 2) continue;
    }

    seen.add(sig);
    kept.push(e);
    if (kept.length >= 8) break;
  }

  return kept;
}

export function formatMemoriesForPrompt(
  entries: UserMemoryEntry[],
  hermesUserMd?: string | null,
  activeContextHint = ''
): string {
  const filtered = filterRelevantMemories(entries, activeContextHint);
  const lines: string[] = [];
  if (filtered.length > 0) {
    lines.push(
      'GLOBAL AUTHOR STYLE RULES ONLY (NEVER invent, quote, or import objects, scenes, or plot facts from these style notes into a manuscript review; cite ONLY text present on the current canvas):'
    );
    for (const e of filtered) {
      lines.push(`- [${e.category}] ${e.fact}`);
    }
  }
  if (hermesUserMd && hermesUserMd.trim()) {
    lines.push('');
    lines.push('SYNCED HERMES USER PROFILE EXCERPT (preferences only - never inject unrelated projects):');
    lines.push(hermesUserMd.trim().slice(0, 900));
  }
  return lines.join('\n');
}
