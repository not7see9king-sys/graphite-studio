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

export function formatMemoriesForPrompt(entries: UserMemoryEntry[], hermesUserMd?: string | null): string {
  const lines: string[] = [];
  if (entries.length > 0) {
    lines.push('LEARNED USER STYLE & PREFERENCES (PROSEGRAPH MEMORY):');
    for (const e of entries.slice(0, 25)) {
      lines.push(`- [${e.category}] ${e.fact}`);
    }
  }
  if (hermesUserMd && hermesUserMd.trim()) {
    lines.push('');
    lines.push('SYNCED HERMES USER PROFILE EXCERPT:');
    lines.push(hermesUserMd.trim().slice(0, 1200));
  }
  return lines.join('\n');
}
