import type { PlatformAdapter } from '@/adapters/types';
import { runSlopGate } from './slopGate';
import type { VoiceDnaMetrics } from './types';
import type { MemoryCategory } from './userMemory';
import { analyzeVoiceDna, countWords } from './voiceDnaAnalyzer';

export interface FolderEntity {
  name: string;
  count: number;
  kind: 'Character' | 'World / Lore' | 'Faction / Order' | 'Concept';
  sources: string[];
}

export interface FolderLearningReport {
  projectRoot: string;
  filesTotal: number;
  filesScanned: number;
  totalWords: number;
  loreFiles: string[];
  chapterFiles: string[];
  topHeadings: string[];
  topEntities: FolderEntity[];
  voiceMetrics: VoiceDnaMetrics;
  voiceSample: string;
  avgSlopScore: number;
  topSlopFlags: string[];
  learnedPreferences: Array<{ category: MemoryCategory; fact: string }>;
  memoryBankDraft: {
    bankName: string;
    rollingSummary: string;
    lockedFacts: string;
    styleDirectives: string;
    openThreads: string;
  };
}

const STOP_WORDS = new Set([
  'The', 'This', 'That', 'These', 'Those', 'There', 'Their', 'They', 'When', 'Where', 'What',
  'Which', 'While', 'With', 'Without', 'From', 'Into', 'Onto', 'Over', 'Under', 'After',
  'Before', 'During', 'Between', 'Through', 'Because', 'Although', 'However', 'Chapter',
  'Section', 'Part', 'Scene', 'Act', 'Book', 'Notes', 'Draft', 'Outline', 'Summary', 'Table',
  'Contents', 'Overview', 'Introduction', 'Conclusion', 'Appendix', 'Monday', 'Tuesday',
  'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'January', 'February', 'March',
  'April', 'June', 'July', 'August', 'September', 'October', 'November', 'December',
  'True', 'False', 'None', 'Null', 'TODO', 'NOTE', 'README', 'Status', 'Version', 'Date',
  'Author', 'Title', 'File', 'Path', 'Rule', 'Rules', 'System', 'Prompt', 'Output',
]);

function inferEntityKind(name: string, sources: string[]): FolderEntity['kind'] {
  const lowerName = name.toLowerCase();
  const joinedSources = sources.join(' ').toLowerCase();
  if (/(order|syndicate|guild|house|synod|network|council|empire|church|vatican|keepers|court|wardens)\b/.test(lowerName)) {
    return 'Faction / Order';
  }
  if (/(lore|world|map|era|chronicle|plane|city|realm|kingdom)/.test(joinedSources) && !/^[A-Z][a-z]+ [A-Z][a-z]+$/.test(name)) {
    return 'World / Lore';
  }
  if (/^[A-Z][a-z]{2,}\s+[A-Z][a-z]{2,}$/.test(name)) {
    return 'Character';
  }
  return 'Concept';
}

function extractProperNouns(text: string): string[] {
  // Match multi-word Title Case phrases or mid-sentence capitalised proper names
  const hits: string[] = [];
  const multiWord = text.match(/\b[A-Z][a-z]{2,}(?:\s+(?:of|the|de|von|al)?\s*[A-Z][a-z]{2,}){1,3}\b/g) ?? [];
  for (const m of multiWord) {
    const clean = m.replace(/\s+/g, ' ').trim();
    const first = clean.split(' ')[0];
    if (!STOP_WORDS.has(first) && clean.length <= 42) {
      hits.push(clean);
    }
  }
  return hits;
}

function scoreFilePriority(relPath: string): number {
  const lower = relPath.toLowerCase();
  let score = 0;
  if (/name_registry\.json$/.test(lower)) score += 100;
  if (/(lore|world|canon|bible|compendium|lexicon|outline|protocol)/.test(lower)) score += 60;
  if (/(manuscript|chapter|book|prose|story|draft)/.test(lower)) score += 50;
  if (/\.md$/.test(lower)) score += 20;
  if (/\.fountain$/.test(lower)) score += 20;
  if (/\.txt$/.test(lower)) score += 10;
  if (/(audit|log|backup|package|lock|node_modules)/.test(lower)) score -= 40;
  return score;
}

/**
 * Deterministic Zero-AI Project Folder Learner.
 * Scans a local writing repository (Markdown, text, Fountain, NAME_REGISTRY.json)
 * to extract Voice DNA metrics, recurring canon entities, chapter structure, and anti-slop habits.
 */
export async function learnFromProjectFolder(
  projectRoot: string,
  adapter: PlatformAdapter,
  maxFiles = 35
): Promise<FolderLearningReport> {
  const allFiles = await adapter.listProjectFiles(projectRoot);
  const textCandidates = allFiles
    .filter((f) => /\.(md|txt|fountain)$/i.test(f) || /name_registry\.json$/i.test(f))
    .sort((a, b) => scoreFilePriority(b) - scoreFilePriority(a));

  const selected = textCandidates.slice(0, maxFiles);

  const entityCounts = new Map<string, { count: number; sources: Set<string> }>();
  const loreFiles: string[] = [];
  const chapterFiles: string[] = [];
  const topHeadings: string[] = [];
  const proseSamples: string[] = [];
  const slopScores: number[] = [];
  const slopFlagCounts = new Map<string, number>();

  let filesScanned = 0;
  let totalWords = 0;

  for (const relPath of selected) {
    let raw = '';
    try {
      raw = await adapter.readTextFile(projectRoot, relPath);
    } catch {
      continue;
    }
    if (!raw.trim()) continue;
    filesScanned++;

    const slice = raw.slice(0, 60000);
    const words = countWords(slice);
    totalWords += words;

    const lowerPath = relPath.toLowerCase();
    if (/(lore|world|canon|lexicon|compendium|bible)/.test(lowerPath)) {
      loreFiles.push(relPath);
    } else if (/(chapter|manuscript|book|prose|scene|draft|outline)/.test(lowerPath)) {
      chapterFiles.push(relPath);
    }

    // Special handling for NAME_REGISTRY.json
    if (/name_registry\.json$/i.test(relPath)) {
      try {
        const parsed = JSON.parse(raw) as unknown;
        const collectStrings = (obj: unknown) => {
          if (typeof obj === 'string' && obj.trim().length >= 3 && obj.trim().length <= 42) {
            const name = obj.trim();
            const prev = entityCounts.get(name) ?? { count: 0, sources: new Set<string>() };
            prev.count += 6;
            prev.sources.add(relPath);
            entityCounts.set(name, prev);
          } else if (Array.isArray(obj)) {
            obj.forEach(collectStrings);
          } else if (obj && typeof obj === 'object') {
            Object.entries(obj as Record<string, unknown>).forEach(([k, v]) => {
              if (/^[A-Z][a-z]/.test(k) && k.length <= 42) {
                const prev = entityCounts.get(k) ?? { count: 0, sources: new Set<string>() };
                prev.count += 5;
                prev.sources.add(relPath);
                entityCounts.set(k, prev);
              }
              collectStrings(v);
            });
          }
        };
        collectStrings(parsed);
      } catch {
        // Ignore malformed JSON
      }
      continue;
    }

    // Extract markdown headings
    const headings = slice.match(/^#{1,3}\s+(.+)$/gm) ?? [];
    for (const h of headings.slice(0, 5)) {
      const cleaned = h.replace(/^#{1,3}\s+/, '').replace(/\*\*/g, '').trim();
      if (cleaned.length >= 3 && cleaned.length <= 80 && !topHeadings.includes(cleaned)) {
        topHeadings.push(cleaned);
      }
    }

    // Extract recurring proper nouns
    for (const ent of extractProperNouns(slice)) {
      const prev = entityCounts.get(ent) ?? { count: 0, sources: new Set<string>() };
      prev.count += 1;
      prev.sources.add(relPath);
      entityCounts.set(ent, prev);
    }

    // Gather clean prose paragraphs (not markdown tables/code/bullet lists) for Voice DNA & Slop Gate
    const paragraphs = slice
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(
        (p) =>
          p.length >= 120 &&
          p.length <= 1600 &&
          !p.startsWith('#') &&
          !p.startsWith('|') &&
          !p.startsWith('```') &&
          !p.startsWith('- ') &&
          !p.startsWith('* ')
      );

    if (paragraphs.length > 0 && proseSamples.join('\n\n').length < 9000) {
      const pick = paragraphs.slice(0, 3).join('\n\n');
      proseSamples.push(pick);
      const report = runSlopGate(pick, { threshold: 25 });
      slopScores.push(report.score);
      for (const v of report.violations) {
        slopFlagCounts.set(v.rule, (slopFlagCounts.get(v.rule) ?? 0) + 1);
      }
    }
  }

  const voiceSample = proseSamples.slice(0, 2).join('\n\n').slice(0, 2200);
  const voiceMetrics = analyzeVoiceDna(proseSamples.join('\n\n'));

  const topEntities: FolderEntity[] = Array.from(entityCounts.entries())
    .filter(([, meta]) => meta.count >= 2)
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 18)
    .map(([name, meta]) => {
      const sources = Array.from(meta.sources).slice(0, 3);
      return {
        name,
        count: meta.count,
        kind: inferEntityKind(name, sources),
        sources,
      };
    });

  const avgSlopScore =
    slopScores.length > 0
      ? Math.round(slopScores.reduce((a, b) => a + b, 0) / slopScores.length)
      : 0;

  const topSlopFlags = Array.from(slopFlagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([rule, cnt]) => `${rule} (${cnt}x)`);

  const folderName = projectRoot.split(/[\\/]/).filter(Boolean).pop() || 'Project';

  const learnedPreferences: Array<{ category: MemoryCategory; fact: string }> = [];
  if (voiceMetrics.wordCount >= 40) {
    learnedPreferences.push({
      category: 'style',
      fact: `Folder "${folderName}" Voice DNA: ${voiceMetrics.rhythmProfile} rhythm, avg ${voiceMetrics.avgSentenceLength} words/sentence, ${voiceMetrics.shortSentencePunchPct}% short punches, ${voiceMetrics.dialoguePct}% dialogue.`,
    });
  }
  if (topEntities.length > 0) {
    learnedPreferences.push({
      category: 'preference',
      fact: `Active "${folderName}" canon entities: ${topEntities
        .slice(0, 8)
        .map((e) => e.name)
        .join(', ')}.`,
    });
  }
  if (topSlopFlags.length > 0) {
    learnedPreferences.push({
      category: 'anti-slop',
      fact: `Recurring draft habits to audit in "${folderName}": ${topSlopFlags.slice(0, 3).join('; ')}.`,
    });
  }

  const memoryBankDraft = {
    bankName: `${folderName} Folder Index`,
    rollingSummary: `Indexed ${filesScanned} files (~${totalWords.toLocaleString()} words) from "${folderName}" (${loreFiles.length} lore/canon files, ${chapterFiles.length} draft/outline files). Average deterministic Slop Score: ${avgSlopScore}/100.`,
    lockedFacts:
      topEntities.length > 0
        ? topEntities.map((e) => `- ${e.name} (${e.kind}, ${e.count}x in ${e.sources[0]})`).join('\n')
        : topHeadings.slice(0, 8).map((h) => `- ${h}`).join('\n'),
    styleDirectives:
      voiceMetrics.wordCount >= 40
        ? `- Match ${voiceMetrics.rhythmProfile} rhythm (~${voiceMetrics.avgSentenceLength} words/sentence, ${voiceMetrics.shortSentencePunchPct}% short punches, ${voiceMetrics.dialoguePct}% dialogue).\n${
            topSlopFlags.length > 0 ? `- Watch recurring habits: ${topSlopFlags.join(', ')}` : '- Maintain clean anti-slop discipline.'
          }`
        : '- Keep prose concrete, tactile, and grounded.',
    openThreads:
      loreFiles.length > 0
        ? `- Key lore files available in Binder: ${loreFiles.slice(0, 6).join(', ')}`
        : `- Key headings: ${topHeadings.slice(0, 5).join(', ')}`,
  };

  return {
    projectRoot,
    filesTotal: allFiles.length,
    filesScanned,
    totalWords,
    loreFiles,
    chapterFiles,
    topHeadings: topHeadings.slice(0, 15),
    topEntities,
    voiceMetrics,
    voiceSample,
    avgSlopScore,
    topSlopFlags,
    learnedPreferences,
    memoryBankDraft,
  };
}
