import { describe, expect, it } from 'vitest';
import { getPlatformAdapter } from '@/adapters';
import type { AIRequestPayload, PlatformAdapter } from '@/adapters/types';
import { runDagPipeline } from '@/engine/dagRunner';
import {
  buildStyleBlueprint,
  buildTransposerPrompts,
  extractInvariantAnchors,
  resolveAuthorProfile,
  splitBookIntoChapters,
  verifyPlotFidelity,
} from '@/engine/styleTransposer';
import { analyzeVoiceDna } from '@/engine/voiceDnaAnalyzer';
import { getPresetById } from '@/presets';
import { useStudioStore } from '@/store/useStudioStore';

describe('Markdown-safe Voice DNA analyzer', () => {
  it('ignores Markdown headings, blockquotes, and pipe tables when measuring average sentence length', () => {
    const sample = [
      '# CHAPTER 1',
      '## The Record',
      '> **Summary.** Short blockquote.',
      '| Col A | Col B |',
      '| --- | --- |',
      '| Short cell | Tiny cell |',
      '| Brief | One word |',
      '',
      'In December 1812, Jacob and Wilhelm Grimm published the first edition of their household tales in Berlin through Realschulbuchhandlung, setting down a short rural version that differed sharply from later printings.',
      'Seven years later, the brothers revised the opening sequence by fusing a second appendix variant into the main body while keeping the older Hessian snow footnote intact.',
    ].join('\n');

    const vm = analyzeVoiceDna(sample);
    expect(vm.sentenceCount).toBe(2);
    expect(vm.avgSentenceLength).toBeGreaterThanOrEqual(25);
  });
});

describe('Author Style Transposer engine', () => {
  it('ends the prompt with a hard length floor, so small models cannot summarise a chapter', () => {
    const built = buildTransposerPrompts({
      chapter: {
        index: 1,
        title: 'Bag End',
        text: 'Frodo waited at Bag End while Samwise watched the hedge.',
        wordCount: 400,
      } as never,
      anchors: extractInvariantAnchors('Frodo waited at Bag End while Samwise watched the hedge.'),
      voiceDirective: 'King cadence.',
      reformatChapters: true,
    });
    // the contract is the last thing the model reads, after the source text
    expect(built.userPrompt.trimEnd().endsWith('finish early.')).toBe(true);
    expect(built.userPrompt).toContain('LENGTH CONTRACT: write at least 340 words');
    expect(built.userPrompt).toContain('source chapter: 400 words');
  });
  it('fails when a single character is dropped, even though the percentage stays high', () => {
    // ten names, all mid-sentence so the extractor weights them properly
    const source =
      'At the council sat Frodo Baggins, Samwise Gamgee, Meriadoc Brandybuck, Peregrin Took, Gandalf, Aragorn, Legolas, Gimli, Boromir and Elrond, all silent in the cold hall.';
    const output =
      'At the council sat Frodo Baggins, Samwise Gamgee, Meriadoc Brandybuck, Peregrin Took, Gandalf, Aragorn, Legolas, Gimli and Boromir, all silent in the cold hall.';

    const report = verifyPlotFidelity({
      chapterTitle: 'The Council',
      sourceText: source,
      transposedText: output,
      profile: resolveAuthorProfile('stephen-king'),
      minRetentionPct: 75,
    });

    // the percentage alone would wave this through (9 of 10 = 90%)...
    expect(report.missingEntities).toEqual(['Elrond']);
    expect(report.entityRetentionPct).toBeGreaterThanOrEqual(90);
    // ...but the owner's rule is absolute: losing a character is a failure
    expect(report.passed).toBe(false);
    expect(report.issues.join(' ')).toContain('Losing a character is a failure');
  });

  it('compiles a craft-first Stephen King blueprint with anti-caricature bans and world-lock', () => {
    const built = buildStyleBlueprint({
      profileId: 'stephen-king',
      intensity: 'Full Author Format',
      keepWorldIntact: true,
    });
    expect(built.profile.name).toBe('Stephen King');
    expect(built.voiceDirective).toContain('KEEP THE SOURCE BOOK');
    expect(built.voiceDirective).toContain('ANTI-CARICATURE GUARDRAIL');
    expect(built.antiCaricatureList).toContain('blue chambray');
    expect(built.antiCaricatureList).toContain('Maine');
  });

  it('splits multi-chapter manuscripts and extracts invariant character/place anchors', () => {
    const book = [
      '# Chapter 1: Bag End',
      'Frodo Baggins waited beside the hearth of Bag End while Gandalf examined the gold ring. Samwise Gamgee stood outside Hobbiton trimming the hedge.',
      '',
      '# Chapter 2: Bree',
      'Frodo Baggins and Samwise Gamgee reached Bree in pouring rain and met Strider inside the Prancing Pony.',
    ].join('\n');

    const chapters = splitBookIntoChapters(book);
    expect(chapters).toHaveLength(2);
    expect(chapters[0].title).toContain('Bag End');
    expect(chapters[1].title).toContain('Bree');

    const anchors = extractInvariantAnchors(chapters[0].text);
    expect(anchors.entities).toContain('Frodo Baggins');
    expect(anchors.entities).toContain('Gandalf');
  });

  it('flags parody clichés and dropped characters in verifyPlotFidelity while passing faithful rewrites', () => {
    const source =
      'Frodo Baggins stood by the gate of Bag End as autumn mist settled over Hobbiton. Inside his waistcoat pocket lay the plain gold ring Bilbo had left on the mantelpiece. Down the lane, Samwise Gamgee gripped the iron latch while a Black Rider watched from beside the willow.';
    const king = resolveAuthorProfile('stephen-king');

    const parodyFail = verifyPlotFidelity({
      chapterTitle: 'Chapter 1',
      sourceText: source,
      transposedText:
        'A young man in a blue chambray shirt walked down a dark road in Maine beneath an arc-sodium light and forgot the ring.',
      profile: king,
    });
    expect(parodyFail.passed).toBe(false);
    expect(parodyFail.caricatureHits).toContain('blue chambray');
    expect(parodyFail.caricatureHits).toContain('Maine');
    expect(parodyFail.entityRetentionPct).toBeLessThan(50);

    const faithfulPass = verifyPlotFidelity({
      chapterTitle: 'Chapter 1',
      sourceText: source,
      transposedText:
        'Frodo Baggins leaned on the damp gate of Bag End while cold autumn mist crept over Hobbiton. The plain gold ring Bilbo had left on the mantelpiece sat inside his waistcoat pocket like a flat cold stone. *Not tonight,* he thought. Down the lane, Samwise Gamgee froze with his hand tight on the iron latch. Beside the willow, a Black Rider sat motionless on a tall dark horse, staring straight up the hill.',
      profile: king,
    });
    expect(faithfulPass.passed).toBe(true);
    expect(faithfulPass.caricatureHits).toEqual([]);
    expect(faithfulPass.entityRetentionPct).toBe(100);
  });

  it('runs preset 37-pro-author-style-transposer end-to-end across multiple chapters with rolling continuity', async () => {
    const preset = getPresetById('37-pro-author-style-transposer');
    expect(preset).toBeDefined();

    const store = useStudioStore.getState();
    store.loadPreset(preset!);
    store.updateNodeField(
      'book',
      'draftText',
      [
        '# Chapter 1: Bag End',
        'Frodo Baggins waited at Bag End in Hobbiton while Samwise Gamgee watched a Black Rider near the hedge.',
        '',
        '# Chapter 2: The Ferry',
        'Frodo Baggins and Samwise Gamgee fled through the woods toward Bucklebury Ferry ahead of the Black Rider.',
      ].join('\n')
    );

    const calls: AIRequestPayload[] = [];
    const baseAdapter = getPlatformAdapter();
    const mockAdapter: PlatformAdapter = {
      ...baseAdapter,
      streamCompletion: async (payload) => {
        calls.push(payload);
        if (payload.userPrompt.includes('SOURCE CHAPTER TO TRANSPOSE (Chapter 1: Bag End')) {
          return '# Chapter 1: Bag End\n\nFrodo Baggins gripped the cold latch of Bag End as damp mist rolled over Hobbiton. *Something is wrong out there.* Down the lane, Samwise Gamgee stared past the hedge at a motionless Black Rider.';
        }
        if (payload.userPrompt.includes('SOURCE CHAPTER TO TRANSPOSE (Chapter 2: The Ferry')) {
          return '# Chapter 2: The Ferry\n\nFrodo Baggins ran hard with Samwise Gamgee down the muddy lane toward Bucklebury Ferry. Behind them in the trees, the Black Rider breathed like wet leather.';
        }
        return 'OK';
      },
    };

    const state = useStudioStore.getState();
    const out = await runDagPipeline({
      nodes: state.nodes,
      edges: state.edges,
      mode: 'architect',
      engineConfig: {
        provider: 'gemini',
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
        model: 'gemini-2.5-pro',
        temperature: 0.65,
        apiKeyRef: 'gemini_api_key',
      },
      adapter: mockAdapter,
      forceRerun: true,
    });

    // Transposer ran both chapters sequentially and injected Chapter 1 continuity into Chapter 2
    const transposeCalls = calls.filter((c) => c.systemPrompt.includes('Book Style Transposer'));
    expect(transposeCalls).toHaveLength(2);
    expect(transposeCalls[0].systemPrompt).toContain('Stephen King');
    expect(transposeCalls[0].systemPrompt).toContain('blue chambray');
    expect(transposeCalls[1].userPrompt).toContain('ROLLING CONTINUITY FROM PREVIOUS CHAPTERS');
    expect(transposeCalls[1].userPrompt).toContain('Chapter 1: Bag End');

    const transNode = out.get('transpose')!;
    expect(transNode.metrics?.chapters).toBe(2);
    expect(transNode.metrics?.passedChapters).toBe(2);
    expect(transNode.secondaryOutput).toContain('PLOT FIDELITY & VOICE AUDIT');
  });

  const twoChapterBook = [
    '# Chapter 1: Bag End',
    'Frodo Baggins waited at Bag End in Hobbiton while Samwise Gamgee watched a Black Rider near the hedge.',
    '',
    '# Chapter 2: The Ferry',
    'Frodo Baggins and Samwise Gamgee fled through the woods toward Bucklebury Ferry ahead of the Black Rider.',
  ].join('\n');

  async function runTransposerWith(streamImpl: (payload: AIRequestPayload) => Promise<string>) {
    const preset = getPresetById('37-pro-author-style-transposer')!;
    const store = useStudioStore.getState();
    store.loadPreset(preset);
    store.updateNodeField('book', 'draftText', twoChapterBook);
    const baseAdapter = getPlatformAdapter();
    const adapter: PlatformAdapter = {
      ...baseAdapter,
      streamCompletion: async (payload) => streamImpl(payload),
    };
    const state = useStudioStore.getState();
    return runDagPipeline({
      nodes: state.nodes,
      edges: state.edges,
      mode: 'architect',
      engineConfig: {
        provider: 'gemini',
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
        model: 'gemini-2.5-pro',
        temperature: 0.65,
        apiKeyRef: 'gemini_api_key',
      },
      adapter,
      forceRerun: true,
    });
  }

  const isTransposerCall = (p: AIRequestPayload) => p.systemPrompt.includes('Book Style Transposer');

  it('reports why a chapter failed instead of emitting a bare error', async () => {
    const out = await runTransposerWith(async (payload) => {
      if (!isTransposerCall(payload)) return 'OK';
      throw new Error('Ollama request timed out after 180s');
    });
    const trans = out.get('transpose')!;
    expect(trans.output).toContain('[BOOK STYLE TRANSPOSER — FAILED AT Chapter 1: Bag End]');
    expect(trans.output).toContain('Ollama request timed out after 180s');
    expect(trans.output).toContain('Completed: 0/2 chapters');
    expect(trans.metrics?.error).toContain('timed out');
  });

  it('keeps the chapters that finished when a later chapter fails', async () => {
    const out = await runTransposerWith(async (payload) => {
      if (!isTransposerCall(payload)) return 'OK';
      if (payload.userPrompt.includes('SOURCE CHAPTER TO TRANSPOSE (Chapter 1: Bag End')) {
        return '# Chapter 1: Bag End\n\nFrodo Baggins gripped the cold latch of Bag End as damp mist rolled over Hobbiton. Samwise Gamgee stared past the hedge at a motionless Black Rider.';
      }
      throw new Error('provider closed the stream mid-chapter');
    });
    const trans = out.get('transpose')!;
    // chapter 1 survives in the prose output...
    expect(trans.output).toContain('gripped the cold latch');
    expect(trans.output).not.toContain('FAILED AT');
    // ...the audit says the run stopped early and why...
    expect(trans.secondaryOutput).toContain('STOPPED EARLY: 1 chapter(s) not transposed');
    expect(trans.secondaryOutput).toContain('provider closed the stream mid-chapter');
    // ...and the node reports the shortfall rather than looking complete
    expect(trans.metrics?.chapters).toBe(1);
    expect(trans.metrics?.failedChapters).toBe(1);
  });
});
