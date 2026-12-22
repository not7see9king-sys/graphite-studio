import type { AIRequestPayload, PlatformAdapter } from '@/adapters/types';
import { stripLockMarkers } from './lockGuard';
import { splitSentences } from './voiceDnaAnalyzer';

export interface StateDeltaResult {
  sceneClock: string;
  conditions: string;
  inventory: string;
  secretsState: string;
  mode: 'ai' | 'offline';
}

function deterministicExtractDelta(
  prose: string,
  prev: { sceneClock?: string; conditions?: string; inventory?: string; secretsState?: string }
): StateDeltaResult {
  const clean = stripLockMarkers(prose).trim();
  const sentences = splitSentences(clean);

  const timeHits = sentences.filter((s) =>
    /\b(dawn|dusk|midnight|noon|morning|evening|night|day \d+|hour|gate|bridge|canal|room|vault|alley|tavern|tower)\b/i.test(s)
  );
  const conditionHits = sentences.filter((s) =>
    /\b(bleed|blood|wound|bruis|sprain|limp|burn|scar|exhaust|cold|shiver|dead|killed|unconscious|broken|fracture|ache|pale)\b/i.test(s)
  );
  const itemHits = sentences.filter((s) =>
    /\b(key|wrench|blade|sword|knife|lantern|map|ledger|letter|ring|pistol|gun|satchel|canteen|coin|seal|book|bottle|dropped|grabbed|took|pocketed|carried)\b/i.test(s)
  );
  const secretHits = sentences.filter((s) =>
    /\b(knew|knows|secret|lied|lie|discovered|found out|heard|saw|betray|hidden|watcher|spy|patrol|suspicious|revealed)\b/i.test(s)
  );

  const summarise = (hits: string[], fallback: string) =>
    hits.length > 0 ? hits.slice(0, 3).join(' ') : fallback;

  return {
    sceneClock: summarise(timeHits, prev.sceneClock || 'End of current scene'),
    conditions: summarise(conditionHits, prev.conditions || 'No new injuries or physical conditions detected.'),
    inventory: summarise(itemHits, prev.inventory || 'No inventory changes detected.'),
    secretsState: summarise(secretHits, prev.secretsState || 'No new knowledge/secret shifts detected.'),
    mode: 'offline',
  };
}

/**
 * Extracts concrete continuity deltas (time/place, injuries/conditions, inventory changes,
 * and who-knows-what) from finished prose so the next chapter's Timeline node never drifts.
 */
export async function extractContinuityDelta(params: {
  prose: string;
  previousState?: { sceneClock?: string; conditions?: string; inventory?: string; secretsState?: string };
  modelCfg: Omit<AIRequestPayload, 'systemPrompt' | 'userPrompt'> | null;
  adapter: PlatformAdapter;
}): Promise<StateDeltaResult> {
  const { prose, previousState = {}, modelCfg, adapter } = params;
  const clean = stripLockMarkers(prose).trim();
  if (!clean) {
    return {
      sceneClock: previousState.sceneClock || '',
      conditions: previousState.conditions || '',
      inventory: previousState.inventory || '',
      secretsState: previousState.secretsState || '',
      mode: 'offline',
    };
  }

  if (!modelCfg) {
    return deterministicExtractDelta(clean, previousState);
  }

  const systemPrompt = [
    `You are a Continuity Supervisor inside Graphite Studio. Reply strictly in English.`,
    `Given the previous continuity state and the newly written chapter/scene, extract concrete updated continuity deltas.`,
    `Output ONLY valid JSON with keys: "sceneClock", "conditions", "inventory", "secretsState". Keep each concise and factual.`,
  ].join('\n');

  const userPrompt = [
    `PREVIOUS TIMELINE STATE:`,
    JSON.stringify(previousState, null, 2),
    ``,
    `NEW SCENE PROSE:`,
    clean.slice(0, 8000),
  ].join('\n');

  try {
    const raw = await adapter.streamCompletion(
      { ...modelCfg, temperature: 0.2, systemPrompt, userPrompt },
      () => {}
    );
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return deterministicExtractDelta(clean, previousState);
    const parsed = JSON.parse(jsonMatch[0]) as Partial<StateDeltaResult>;
    return {
      sceneClock: String(parsed.sceneClock || previousState.sceneClock || ''),
      conditions: String(parsed.conditions || previousState.conditions || ''),
      inventory: String(parsed.inventory || previousState.inventory || ''),
      secretsState: String(parsed.secretsState || previousState.secretsState || ''),
      mode: 'ai',
    };
  } catch {
    return deterministicExtractDelta(clean, previousState);
  }
}
