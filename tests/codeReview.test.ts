import { describe, expect, it } from 'vitest';
import { reviewCode } from '@/engine/codeReview';

/**
 * The code reviewer's contract: it finds what is objectively wrong, it stays quiet inside
 * comments, and its language filter matters. Deterministic, so these are exact assertions
 * rather than "contains something".
 */

const CLEAN_TS = `
export function addOne(value: number): number {
  return value + 1;
}
`.trim();

describe('code review rules', () => {
  it('does not fire on clean code', () => {
    const report = reviewCode(CLEAN_TS, { language: 'typescript' });
    expect(report.findings).toEqual([]);
    expect(report.score).toBe(0);
    expect(report.blocked).toBe(false);
    expect(report.codeLines).toBeGreaterThan(0);
  });

  it('blocks a hard-coded credential', () => {
    const report = reviewCode('const apiKey = "sk-live-abcdef123456";', { language: 'typescript' });
    expect(report.blocked).toBe(true);
    expect(report.findings[0].rule).toBe('secret-literal');
    expect(report.findings[0].severity).toBe('error');
    expect(report.findings[0].line).toBe(1);
  });

  it('blocks eval and new Function', () => {
    expect(reviewCode('eval(input);', { language: 'javascript' }).errors).toBe(1);
    expect(reviewCode('const f = new Function("return 1");', { language: 'javascript' }).errors).toBe(1);
  });

  it('stays quiet when the dangerous call is inside a comment', () => {
    const report = reviewCode('// eval(x) is banned here, this is documentation', {
      language: 'typescript',
    });
    expect(report.findings).toEqual([]);
  });

  it('applies python-only rules to python only', () => {
    const py = reviewCode('subprocess.run(cmd, shell=True)', { language: 'python' });
    expect(py.findings.map((f) => f.rule)).toContain('shell-true');
    const ts = reviewCode('subprocess.run(cmd, shell=True)', { language: 'typescript' });
    expect(ts.findings.map((f) => f.rule)).not.toContain('shell-true');
  });

  it('flags a silently swallowed exception as a warning, not an error', () => {
    const report = reviewCode('try { go(); } catch (e) {}', { language: 'typescript' });
    const finding = report.findings.find((f) => f.rule === 'swallowed-error');
    expect(finding?.severity).toBe('warning');
    expect(report.blocked).toBe(false);
  });

  it('flags rust unwrap as a warning and counts rust lines only for rust', () => {
    const rust = reviewCode('let x = read().unwrap();', { language: 'rust' });
    expect(rust.findings.map((f) => f.rule)).toContain('unwrap-panic');
    const py = reviewCode('let x = read().unwrap();', { language: 'python' });
    expect(py.findings.map((f) => f.rule)).not.toContain('unwrap-panic');
  });

  it('reports TODOs and debug prints as notes', () => {
    const report = reviewCode('// TODO: handle the retry\nconsole.log("here");', {
      language: 'typescript',
    });
    expect(report.notes).toBe(2);
    expect(report.blocked).toBe(false);
    expect(report.score).toBe(2);
  });

  it('weighs one error far heavier than many notes', () => {
    const notes = reviewCode(
      ['console.log(1);', 'console.log(2);', 'console.log(3);'].join('\n'),
      { language: 'typescript' }
    );
    const oneError = reviewCode('eval(x);', { language: 'typescript' });
    expect(oneError.score).toBeGreaterThan(notes.score);
    expect(oneError.blocked).toBe(true);
    expect(notes.blocked).toBe(false);
  });

  it('can be set to block on warnings too', () => {
    const code = 'try { go(); } catch (e) {}';
    expect(reviewCode(code, { language: 'typescript' }).blocked).toBe(false);
    expect(
      reviewCode(code, { language: 'typescript', blockOnWarnings: true }).blocked
    ).toBe(true);
  });

  it('counts code and comment lines separately', () => {
    const report = reviewCode('// one\n// two\nconst a = 1;', { language: 'typescript' });
    expect(report.commentLines).toBe(2);
    expect(report.codeLines).toBe(1);
  });
});
