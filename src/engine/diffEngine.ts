export interface DiffSegment {
  type: 'equal' | 'added' | 'removed';
  text: string;
}

/**
 * Pure TypeScript word-level LCS diff for Surgical Rewriter comparison.
 */
export function computeWordDiff(before: string, after: string): DiffSegment[] {
  const a = before.trim() ? before.split(/(\s+)/) : [];
  const b = after.trim() ? after.split(/(\s+)/) : [];

  const n = a.length;
  const m = b.length;

  // Guard huge texts with paragraph fallback if token product is massive
  if (n * m > 250000) {
    return [
      { type: 'removed', text: before },
      { type: 'added', text: after },
    ];
  }

  const dp: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const raw: DiffSegment[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      raw.push({ type: 'equal', text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ type: 'removed', text: a[i] });
      i++;
    } else {
      raw.push({ type: 'added', text: b[j] });
      j++;
    }
  }
  while (i < n) raw.push({ type: 'removed', text: a[i++] });
  while (j < m) raw.push({ type: 'added', text: b[j++] });

  // Merge adjacent segments of identical type
  const merged: DiffSegment[] = [];
  for (const seg of raw) {
    const prev = merged[merged.length - 1];
    if (prev && prev.type === seg.type) {
      prev.text += seg.text;
    } else {
      merged.push({ ...seg });
    }
  }
  return merged;
}
