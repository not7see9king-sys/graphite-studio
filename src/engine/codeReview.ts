/**
 * Code review: the deterministic half of a coder lane.
 *
 * Same principle as the writing gate - a machine can judge what is objectively wrong
 * (a committed secret, an eval, a swallowed exception) without an opinion about taste. No
 * model is involved, so this costs nothing, gives the same answer twice, and can be tested.
 *
 * What it deliberately does NOT do: pretend to type-check. This is a review pass over text,
 * not a compiler. Findings say "look here", and the language select tunes which rules run.
 */

export type CodeLanguage = 'typescript' | 'javascript' | 'python' | 'rust' | 'go' | 'bash' | 'sql' | 'unknown';

export type FindingSeverity = 'error' | 'warning' | 'info';

export interface CodeFinding {
  rule: string;
  severity: FindingSeverity;
  line: number;
  message: string;
  snippet: string;
}

export interface CodeReviewReport {
  language: CodeLanguage;
  lines: number;
  codeLines: number;
  commentLines: number;
  /** 0-100. errors dominate, info barely moves it. */
  score: number;
  findings: CodeFinding[];
  errors: number;
  warnings: number;
  notes: number;
  blocked: boolean;
  summary: string;
}

interface Rule {
  id: string;
  severity: FindingSeverity;
  message: string;
  /** Languages this rule applies to; omitted means all. */
  langs?: CodeLanguage[];
  test: RegExp;
}

const SECRETS: Rule[] = [
  {
    id: 'secret-literal',
    severity: 'error',
    message: 'A credential appears to be hard-coded. Move it to env/secrets storage before this is committed.',
    test: /\b(api[_-]?key|secret|token|passwd|password|access[_-]?key|client[_-]?secret)\b\s*[:=]\s*['"`][^'"`]{8,}/i,
  },
  {
    id: 'aws-key',
    severity: 'error',
    message: 'AWS access key id in source.',
    test: /\bAKIA[0-9A-Z]{16}\b/,
  },
  {
    id: 'private-key',
    severity: 'error',
    message: 'Private key material in source.',
    test: /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  },
];

const DANGEROUS: Rule[] = [
  {
    id: 'eval',
    severity: 'error',
    message: 'eval / new Function executes arbitrary strings. Use a parser or a lookup table.',
    test: /\b(eval|new\s+Function)\s*\(/,
  },
  {
    id: 'shell-true',
    severity: 'error',
    message: 'Shell interpolation with a variable is command injection. Pass an argv list instead.',
    langs: ['python'],
    test: /shell\s*=\s*True/,
  },
  {
    id: 'os-system',
    severity: 'error',
    message: 'os.system runs a shell string. Use subprocess with a list.',
    langs: ['python'],
    test: /\bos\.system\s*\(/,
  },
  {
    id: 'child-exec',
    severity: 'warning',
    message: 'child_process.exec runs a shell string. execFile/spawn with an argv list is safer.',
    langs: ['javascript', 'typescript'],
    test: /\bchild_process\b|\bexec\s*\(\s*['"`]/,
  },
  {
    id: 'html-injection',
    severity: 'warning',
    message: 'Raw HTML sink. Sanitise, or use text content instead.',
    langs: ['javascript', 'typescript'],
    test: /\.innerHTML\s*=|dangerouslySetInnerHTML/,
  },
];

const ERROR_HANDLING: Rule[] = [
  {
    id: 'swallowed-error',
    severity: 'warning',
    message: 'Exception swallowed silently. Log it or rethrow - a silent catch hides the failure.',
    test: /catch\s*(\([^)]*\))?\s*\{\s*\}\s*$/,
  },
  {
    id: 'bare-except',
    severity: 'warning',
    message: 'Bare except / except: pass hides every failure, including KeyboardInterrupt.',
    langs: ['python'],
    test: /except\s*:\s*(pass\s*)?$/,
  },
  {
    id: 'unwrap-panic',
    severity: 'warning',
    message: 'unwrap() panics on error. Propagate with ? or handle it.',
    langs: ['rust'],
    test: /\.unwrap\s*\(\s*\)/,
  },
];

const HYGIENE: Rule[] = [
  {
    id: 'todo-marker',
    severity: 'info',
    message: 'Unfinished marker left in the code.',
    test: /\b(TODO|FIXME|XXX|HACK)\b|unimplemented!\s*\(|todo!\s*\(/,
  },
  {
    id: 'debug-print',
    severity: 'info',
    message: 'Debug output. Fine while working, remove before it ships.',
    test: /\bconsole\.(log|debug)\s*\(|\bdbg!\s*\(|\bfmt\.Print(ln)?\s*\(/,
  },
  {
    id: 'long-line',
    severity: 'warning',
    message: 'Line is over 160 characters - hard to review on any normal screen.',
    test: /.{161,}/,
  },
];

const ALL_RULES: Rule[] = [...SECRETS, ...DANGEROUS, ...ERROR_HANDLING, ...HYGIENE];

function commentPrefix(language: CodeLanguage): RegExp {
  switch (language) {
    case 'python':
    case 'bash':
      return /^\s*#/;
    case 'sql':
      return /^\s*--/;
    default:
      return /^\s*(\/\/|\/\*|\*)/;
  }
}

export function reviewCode(
  code: string,
  options: { language?: CodeLanguage; blockOnWarnings?: boolean } = {}
): CodeReviewReport {
  const language = options.language ?? 'unknown';
  const lines = code.split('\n');
  const commentRe = commentPrefix(language);
  const findings: CodeFinding[] = [];

  lines.forEach((raw, index) => {
    const line = raw.trimEnd();
    if (!line.trim()) return;
    // A rule that fires inside a comment is noise: `// eval(...) is banned` must not fail.
    const inComment = commentRe.test(line);

    for (const rule of ALL_RULES) {
      if (rule.langs && !rule.langs.includes(language)) continue;
      if (inComment && rule.id !== 'todo-marker' && rule.id !== 'long-line') continue;
      if (!rule.test.test(line)) continue;
      findings.push({
        rule: rule.id,
        severity: rule.severity,
        line: index + 1,
        message: rule.message,
        snippet: line.trim().slice(0, 120),
      });
    }
  });

  const codeLines = lines.filter((l) => l.trim() && !commentRe.test(l)).length;
  const commentLines = lines.filter((l) => commentRe.test(l)).length;
  const errors = findings.filter((f) => f.severity === 'error').length;
  const warnings = findings.filter((f) => f.severity === 'warning').length;
  const notes = findings.filter((f) => f.severity === 'info').length;
  // Errors dominate: one committed secret is not equivalent to one stray console.log.
  const score = Math.min(100, errors * 40 + warnings * 8 + notes * 1);
  const blocked = errors > 0 || (options.blockOnWarnings === true && warnings > 0);

  return {
    language,
    lines: lines.length,
    codeLines,
    commentLines,
    score,
    findings,
    errors,
    warnings,
    notes,
    blocked,
    summary: formatSummary(findings, errors, warnings, notes),
  };
}

function formatSummary(findings: CodeFinding[], errors: number, warnings: number, notes: number): string {
  if (findings.length === 0) return 'No findings. Nothing in the ruleset fired.';
  const severityRank: Record<FindingSeverity, number> = { error: 0, warning: 1, info: 2 };
  const sorted = [...findings].sort(
    (a, b) => severityRank[a.severity] - severityRank[b.severity] || a.line - b.line
  );
  const header = `${errors} error(s), ${warnings} warning(s), ${notes} note(s)`;
  const body = sorted
    .slice(0, 25)
    .map((f) => `L${f.line} [${f.severity.toUpperCase()}] ${f.rule}: ${f.message}\n    ${f.snippet}`)
    .join('\n');
  const tail = findings.length > 25 ? `\n...${findings.length - 25} more` : '';
  return `${header}\n\n${body}${tail}`;
}

export function listCodeRules(): { id: string; severity: FindingSeverity; message: string }[] {
  return ALL_RULES.map(({ id, severity, message }) => ({ id, severity, message }));
}
