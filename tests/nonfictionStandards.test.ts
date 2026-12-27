import { describe, expect, it } from 'vitest';
import { getPlatformAdapter } from '@/adapters';
import type { AIRequestPayload, PlatformAdapter } from '@/adapters/types';
import { runDagPipeline } from '@/engine/dagRunner';
import { runSlopGate } from '@/engine/slopGate';
import type { StudioEdge, StudioNode } from '@/engine/types';
import { analyzeShape, evaluateWritingStandards } from '@/engine/writingStandards';

describe('Markdown-aware shape & prose gates', () => {
  it('does not flag a long Markdown table or blockquote as a giant prose paragraph', () => {
    const bigTable = [
      '| Claim | Weight | Basis |',
      '| --- | --- | --- |',
      ...Array.from(
        { length: 14 },
        (_, i) =>
          `| Verified primary witness record number ${i + 1} with archival provenance and edition date | Documented | Printed London witness and catalogue collation entry number ${i + 1} |`
      ),
    ].join('\n');

    const chapter = [
      '# CHAPTER 5',
      '## Jack and the Beanstalk',
      '> **The file, in three lines.** A short summary blockquote that stays separate from body prose.',
      'In 1734, the earliest printed edition reached London bookstalls inside a winter miscellany.',
      'Seventy-three years later, Benjamin Tabart added a fairy backstory on New Bond Street.',
      '## Evidence ledger',
      bigTable,
    ].join('\n\n');

    const shape = analyzeShape(chapter);
    expect(shape.longestParagraphWords).toBeLessThan(40);
    expect(shape.headings).toBe(3);

    const report = evaluateWritingStandards(chapter, { form: 'nonfiction-chapter', threshold: 20 });
    expect(report.structure?.issues.map((i) => i.code)).not.toContain('giant-paragraph');
  });

  it('does not glue Markdown headings onto sentence 1 during 3x repeated-opener detection', () => {
    const prose = [
      '## I. The Custody Chain',
      'The archive records three separate London printings. The earliest dates from 1734. Benjamin Tabart revised the frame in 1807.',
    ].join('\n\n');

    const report = runSlopGate(prose, { threshold: 20, form: 'nonfiction-chapter' });
    const openerHits = report.violations.filter((v) => v.rule.includes('Repetitive sentence opener'));
    expect(openerHits).toEqual([]);
  });

  it('exempts literal canon inventories from rule-of-three padding flags', () => {
    const prose =
      'Across three visits, Jack carries down the gold, the hen, and the harp while hiding from the giant.';
    const withoutCanon = runSlopGate(prose, { threshold: 20 });
    expect(withoutCanon.violations.some((v) => v.rule.includes('Rule-of-three'))).toBe(true);

    const withCanon = runSlopGate(prose, {
      threshold: 20,
      canonContext: 'Taken items: bags of gold coins, a hen laying golden eggs, and a golden harp.',
    });
    expect(withCanon.violations.some((v) => v.rule.includes('Rule-of-three'))).toBe(false);
  });

  it('flags excess imperative lecturer pivots, inline bold clutter, and mixed US/UK spelling in book forms only', () => {
    const prose = [
      'Notice how the 1807 **butcher** trades **beans** on the **road** while **widows** hold **title** and **tolls**.',
      'Compare each edition carefully to trace the change. Pause on the missing closing paragraph.',
      'Readers recognised the older moralised frame, yet critics recognized the color and colour shift.',
    ].join('\n\n');

    const bookReport = runSlopGate(prose, { threshold: 20, form: 'nonfiction-chapter' });
    const rules = bookReport.violations.map((v) => v.rule);
    expect(rules.some((r) => r.includes('Imperative lecturer pivots'))).toBe(true);
    expect(rules.some((r) => r.includes('Inline bold clutter'))).toBe(true);
    expect(rules.some((r) => r.includes('Mixed US/UK spelling drift'))).toBe(true);

    // Newsletter form must NOT trigger book-only inline bold or spelling checks
    const newsletterReport = runSlopGate(prose, { threshold: 20, form: 'newsletter' });
    const nlRules = newsletterReport.violations.map((v) => v.rule);
    expect(nlRules.some((r) => r.includes('Inline bold clutter'))).toBe(false);
    expect(nlRules.some((r) => r.includes('Mixed US/UK spelling drift'))).toBe(false);
  });
});

describe('DAG runner nonfiction framing, maxTokens scaling, and frontier context budgets', () => {
  it('scales maxTokens from targetWords, switches to nonfiction prompts, and preserves >4K canon for cloud models', async () => {
    const captured: AIRequestPayload[] = [];
    const baseAdapter = getPlatformAdapter();
    const mockAdapter: PlatformAdapter = {
      ...baseAdapter,
      streamCompletion: async (payload) => {
        captured.push(payload);
        return 'In 1734, London printers issued the earliest known text. It stayed in print for generations.';
      },
    };

    const longCanon = `SOURCE LOCK HEADER\n${'Verified archival record line. '.repeat(350)}\nTAIL_MARKER_1807_TABART_HEN`;
    expect(longCanon.length).toBeGreaterThan(10000);

    const nodes: StudioNode[] = [
      {
        id: 'src',
        type: 'proseNode',
        position: { x: 0, y: 0 },
        data: { nodeType: 'researchFileLock', title: 'Lock', fields: { label: 'Lock', content: longCanon } },
      },
      {
        id: 'synth',
        type: 'proseNode',
        position: { x: 400, y: 0 },
        data: {
          nodeType: 'aiSynthesizer',
          title: 'Drafter',
          fields: { targetWords: 5000, instruction: 'Draft chapter 5.' },
        },
      },
      {
        id: 'gate',
        type: 'proseNode',
        position: { x: 800, y: 0 },
        data: { nodeType: 'slopGate', title: 'Gate', fields: { threshold: 20, form: 'nonfiction-chapter' } },
      },
      {
        id: 'audit',
        type: 'proseNode',
        position: { x: 800, y: 300 },
        data: { nodeType: 'hostileAuditor', title: 'Auditor', fields: { focus: 'Verify facts' } },
      },
    ];
    const edges: StudioEdge[] = [
      { id: 'e1', source: 'src', sourceHandle: 'out-canon', target: 'synth', targetHandle: 'in-canon', data: { portType: 'CANON' } },
      { id: 'e2', source: 'synth', sourceHandle: 'out-prose', target: 'gate', targetHandle: 'in-prose', data: { portType: 'PROSE' } },
      { id: 'e3', source: 'synth', sourceHandle: 'out-prose', target: 'audit', targetHandle: 'in-prose', data: { portType: 'PROSE' } },
      { id: 'e4', source: 'src', sourceHandle: 'out-canon', target: 'audit', targetHandle: 'in-canon', data: { portType: 'CANON' } },
    ];

    await runDagPipeline({
      nodes,
      edges,
      mode: 'architect',
      engineConfig: {
        provider: 'gemini',
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
        model: 'gemini-2.5-pro',
        temperature: 0.5,
        apiKeyRef: 'gemini_api_key',
      },
      adapter: mockAdapter,
      forceRerun: true,
    });

    // 1st call: aiSynthesizer; 2nd call: hostileAuditor
    const synthReq = captured[0];
    const auditReq = captured.find((c) => c.systemPrompt.includes('forensic nonfiction'));
    expect(synthReq).toBeDefined();
    expect(synthReq.maxTokens).toBeGreaterThanOrEqual(10000);
    expect(synthReq.systemPrompt).toContain('NONFICTION & EVIDENTIARY CRAFT CONTEXT');
    expect(synthReq.systemPrompt).not.toContain('thrillers, crime drama, mysteries, dark fantasy');
    expect(synthReq.userPrompt).toContain('TAIL_MARKER_1807_TABART_HEN');

    expect(auditReq).toBeDefined();
    expect(auditReq!.userPrompt).toContain('TAIL_MARKER_1807_TABART_HEN');
  });
});
