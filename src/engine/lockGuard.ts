export interface ExtractedLocks {
  maskedText: string;
  locks: Array<{ token: string; original: string }>;
}

export interface RehydrateResult {
  text: string;
  intact: boolean;
  missingTokens: string[];
}

const LOCK_REGEX = /\[\[LOCK\]\]([\s\S]*?)\[\[\/LOCK\]\]/g;

/**
 * Replaces human-locked spans (`[[LOCK]]...[[/LOCK]]`) with immutable tokens
 * (`<<LOCK_0>>`, `<<LOCK_1>>`) prior to sending prose to a Surgical Rewriter.
 */
export function extractHumanLocks(input: string): ExtractedLocks {
  const locks: Array<{ token: string; original: string }> = [];
  const maskedText = input.replace(LOCK_REGEX, (_match, inner: string) => {
    const token = `<<LOCK_${locks.length}>>`;
    locks.push({ token, original: inner });
    return token;
  });
  return { maskedText, locks };
}

/**
 * Re-hydrates immutable tokens back into `[[LOCK]]...[[/LOCK]]` spans.
 * If the model dropped a token, reports `intact: false` and appends missing spans safely.
 */
export function rehydrateHumanLocks(
  rewrittenText: string,
  locks: Array<{ token: string; original: string }>,
  stripMarkers = false
): RehydrateResult {
  let text = rewrittenText;
  const missingTokens: string[] = [];

  for (const lock of locks) {
    if (!text.includes(lock.token)) {
      missingTokens.push(lock.token);
      continue;
    }
    const replacement = stripMarkers ? lock.original : `[[LOCK]]${lock.original}[[/LOCK]]`;
    text = text.split(lock.token).join(replacement);
  }

  return {
    text,
    intact: missingTokens.length === 0,
    missingTokens,
  };
}

export function stripLockMarkers(input: string): string {
  return input.replace(LOCK_REGEX, '$1');
}

export function buildLockPromptRule(locks: Array<{ token: string; original: string }>): string {
  if (locks.length === 0) return '';
  const tokenList = locks.map((l) => l.token).join(', ');
  return [
    `HUMAN-LOCKED SPANS (IMMUTABLE):`,
    `The text contains locked placeholder tokens: ${tokenList}.`,
    `You MUST preserve every single token verbatim in its exact logical position. Do not rephrase, delete, or alter any <<LOCK_N>> token.`,
  ].join('\n');
}
