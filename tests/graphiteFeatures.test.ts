import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WebAdapter } from '@/adapters/webAdapter';
import { BUILT_IN_SKILLS, detectSkillForMessage } from '@/engine/builtInSkills';
import { NODE_LIST } from '@/nodes/registry';
import { analyzeCraftDiagnostics, normalizeManuscriptText } from '@/engine/craftDiagnostics';
import {
  extractChoiceGroupsFromReply,
  extractInlineThinkBlocks,
  extractOptionsFromReply,
  normalizeNodeFieldsForType,
  parseActionBlock,
  resolveNodeTypeAlias,
} from '@/engine/chatArchitectEngine';
import { buildDocxBytes, buildPrintableHtml } from '@/engine/docxExporter';
import { extractDocxFromBytes } from '@/engine/documentImporter';
import { learnFromProjectFolder } from '@/engine/folderLearner';
import { runInlinePolish } from '@/engine/inlinePolish';
import { detectNodeOverlaps } from '@/engine/layoutGraph';
import { PROVIDER_DEFAULTS } from '@/engine/modelRouter';
import { getDefaultPreset } from '@/presets';
import { useStudioStore } from '@/store/useStudioStore';
import { App } from '@/App';
import { CanvasContextMenu } from '@/canvas/CanvasContextMenu';
import { PLAN_CATALOG } from '@/engine/accountBilling';
import { MARKETPLACE_CATALOG } from '@/engine/pluginRegistry';
import { AcademyDrawer } from '@/studio/AcademyDrawer';
import { ACADEMY_HONEST_EXPECTATION, PHILOSOPHY_BENCHMARK_RESULTS } from '@/studio/academyContent';
import { isValidShowcaseId, loadPhilosophyShowcase } from '@/studio/showcaseLoader';
import { UpdateModal } from '@/studio/UpdateModal';
import { isNewerVersion } from '@/engine/releaseNotes';
import { AccountBillingModal } from '@/studio/AccountBillingModal';
import { CommandPaletteModal } from '@/studio/CommandPaletteModal';
import { DocumentImportModal } from '@/studio/DocumentImportModal';
import { EngineSettingsModal } from '@/studio/EngineSettingsModal';
import { MarketplaceModal } from '@/studio/MarketplaceModal';
import { NodePaletteDrawer } from '@/studio/NodePaletteDrawer';
import { OnboardingTourModal } from '@/studio/OnboardingTourModal';
import { ThemeStudioModal } from '@/studio/ThemeStudioModal';
import { ZenEditorModal } from '@/studio/ZenEditorModal';
import {
  BETA_VAULT_EDITIONS,
  EXTENDED_PREMIUM_THEMES,
  REACTIVE_MODE_LIST,
  RIBBON_PRESETS,
} from '@/theme/premiumVault';
import { BUILT_IN_STYLES, resolveEffectiveStyle } from '@/theme/styleEngine';
import { BUILT_IN_THEMES, resolveEffectiveTheme } from '@/theme/themeEngine';

describe('Graphite High-Leverage Features', () => {
  it('generates valid OpenXML .docx ZIP bytes and print-ready PDF HTML', () => {
    const bytes = buildDocxBytes(
      'Chapter 1: Dry Lock',
      'Mara Vance',
      '[[LOCK]]Rust flaked off under her palms.[[/LOCK]]\n\nUp on the stone arch, a boot scraped gravel.'
    );
    // ZIP magic header PK\x03\x04
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);

    const decoded = new TextDecoder().decode(bytes);
    expect(decoded).toContain('[Content_Types].xml');
    expect(decoded).toContain('word/document.xml');
    expect(decoded).toContain('Chapter 1: Dry Lock');
    expect(decoded).toContain('Rust flaked off under her palms.');
    expect(decoded).not.toContain('[[LOCK]]');

    const html = buildPrintableHtml('Chapter 1: Dry Lock', 'Mara Vance', 'Cold air rose.');
    expect(html).toContain('@page');
    expect(html).toContain('Chapter 1: Dry Lock');
    expect(html).toContain('Cold air rose.');
  });

  it('extracts continuity State Delta into a Timeline node and supports Undo/Redo history', async () => {
    const store = useStudioStore.getState();
    store.clearGraph();
    store.setEngineConfig({ provider: 'offline' });
    store.loadPreset(getDefaultPreset());

    const initialCount = useStudioStore.getState().nodes.length;
    const addedId = store.addNode('faction');
    expect(useStudioStore.getState().nodes.length).toBe(initialCount + 1);

    store.undo();
    expect(useStudioStore.getState().nodes.some((n) => n.id === addedId)).toBe(false);

    store.redo();
    expect(useStudioStore.getState().nodes.some((n) => n.id === addedId)).toBe(true);

    // Run pipeline then extract state delta from Manuscript Studio
    await store.runPipeline(undefined, true);
    await store.extractStateDelta();

    const timeline = useStudioStore.getState().nodes.find((n) => n.data.nodeType === 'timelineState');
    expect(timeline).toBeDefined();
    expect(String(timeline?.data.fields.sceneClock)).toContain('Dusk');
  });

  it('runs deterministic offline inline polish actions cleanly', async () => {
    const adapter = new WebAdapter();
    const stripped = await runInlinePolish({
      action: 'strip-filters',
      selection: 'She felt that the iron wheel suddenly jammed.',
      codex: [],
      modelCfg: null,
      adapter,
    });
    expect(stripped.proposed).toBe('The iron wheel jammed.');

    const tightened = await runInlinePolish({
      action: 'tighten',
      selection: 'She began to walk very fast in order to reach the bridge.',
      codex: [],
      modelCfg: null,
      adapter,
    });
    expect(tightened.proposed).toBe('She walk fast to reach the bridge.');
  });

  it('renders Graphite branding, Project Binder tab, Command Palette, and upgraded Zen Editor cleanly', () => {
    const appHtml = renderToStaticMarkup(createElement(App));
    expect(appHtml).toContain('Graphite');

    const drawerHtml = renderToStaticMarkup(createElement(NodePaletteDrawer));
    expect(drawerHtml).toContain('Binder');

    const cmdHtml = renderToStaticMarkup(createElement(CommandPaletteModal));
    expect(cmdHtml).toContain('Queue Graph (Run Pipeline)');
    expect(cmdHtml).toContain('Extract Continuity State Delta');

    const zenHtml = renderToStaticMarkup(createElement(ZenEditorModal));
    expect(zenHtml).toContain('.docx');
    expect(zenHtml).toContain('PDF');
    expect(zenHtml).toContain('Selection Polish:');
    expect(zenHtml).toContain('State Delta');
  });

  it('extracts numbered/bulleted chat choices directly into selectable next-step buttons', () => {
    const sampleReply = [
      'What lens do you want for the essay? Choose one:',
      '1. **Economic restructuring** — labor, wealth concentration, automation',
      '2. **Social fabric** — identity, intimacy, trust networks',
      '3. **Power architecture** — surveillance, governance, hidden control',
      '',
      'Tell me your choice and I will wire the board.',
    ].join('\n');

    const extracted = extractOptionsFromReply(sampleReply);
    expect(extracted).toEqual([
      'Economic restructuring — labor, wealth concentration, automation',
      'Social fabric — identity, intimacy, trust networks',
      'Power architecture — surveillance, governance, hidden control',
    ]);

    // Multi-question prompt: questions stay headers, ONLY child options become selectable boxes
    const multiQuestionReply = [
      'Before I wire the board, pick your direction:',
      '1. **What scope?**',
      '   - **Macro** — global economic shifts',
      '   - **Micro** — one worker in a single shift',
      '2. **What lens?**',
      '   - **Economic restructuring** — labor, wealth concentration, automation',
      '   - **Social fabric** — identity, intimacy, trust networks',
      '   - **Power architecture** — surveillance, governance, hidden control',
    ].join('\n');

    const groups = extractChoiceGroupsFromReply(multiQuestionReply);
    expect(groups.length).toBe(2);
    expect(groups[0].question).toBe('What scope?');
    expect(groups[0].options).toEqual([
      'Macro — global economic shifts',
      'Micro — one worker in a single shift',
    ]);
    expect(groups[1].question).toBe('What lens?');
    expect(groups[1].options).toEqual([
      'Economic restructuring — labor, wealth concentration, automation',
      'Social fabric — identity, intimacy, trust networks',
      'Power architecture — surveillance, governance, hidden control',
    ]);
  });

  it('strips graphite-actions fences even on malformed JSON and maps LLM field aliases to real node fields', () => {
    const rawWithBrokenJson = [
      'The draft is complete.',
      '```graphite-actions',
      '{ "update": [{ "nodeId": "ms1", "fields": { "title": "AI Essay", "content": "Line one\nLine two" } }], }',
      '```',
    ].join('\n');

    const parsed = parseActionBlock(rawWithBrokenJson);
    expect(parsed.cleanReply).toBe('The draft is complete.');
    expect(parsed.cleanReply).not.toContain('graphite-actions');
    expect(parsed.plan?.update?.[0]?.nodeId).toBe('ms1');

    const normalized = normalizeNodeFieldsForType('manuscriptStudio', {
      title: 'AI Essay',
      content: 'Body prose here',
      theme: 'ignored phantom key',
    });
    expect(normalized).toEqual({ title: 'AI Essay', manualDraft: 'Body prose here' });
  });

  it('provides 5 dark + 5 light built-in themes with live tuning, reset, and custom preset creation', () => {
    expect(BUILT_IN_THEMES.length).toBe(10);
    expect(BUILT_IN_THEMES.filter((t) => t.mode === 'dark').length).toBe(5);
    expect(BUILT_IN_THEMES.filter((t) => t.mode === 'light').length).toBe(5);

    const store = useStudioStore.getState();
    store.selectTheme('vellum-paper');
    expect(resolveEffectiveTheme(useStudioStore.getState().themeState).mode).toBe('light');

    // Tune active built-in preset
    store.tuneActiveTheme({ accent: '#ff5500' });
    expect(resolveEffectiveTheme(useStudioStore.getState().themeState).tokens.accent).toBe('#ff5500');

    // Reset preset restores factory accent
    store.resetThemePreset('vellum-paper');
    expect(resolveEffectiveTheme(useStudioStore.getState().themeState).tokens.accent).toBe('#2563eb');

    // Create & delete custom preset
    const customId = store.createCustomTheme('My Espresso', 'dark', BUILT_IN_THEMES[0].tokens);
    expect(useStudioStore.getState().themeState.customPresets.some((c) => c.id === customId)).toBe(true);
    expect(useStudioStore.getState().themeState.activeThemeId).toBe(customId);

    store.deleteCustomTheme(customId);
    expect(useStudioStore.getState().themeState.customPresets.some((c) => c.id === customId)).toBe(false);

    // Render Theme Studio modal cleanly
    const themeHtml = renderToStaticMarkup(createElement(ThemeStudioModal));
    expect(themeHtml).toContain('Graphite Theme Studio');
    expect(themeHtml).toContain('Dark Presets (5)');
    expect(themeHtml).toContain('Light Presets (5)');
  });

  it('wires antiSlopBlacklist into Chat Architect and auto-fills blank spawned Beat Sheets', async () => {
    const store = useStudioStore.getState();
    store.clearGraph();
    store.setEngineConfig({ provider: 'offline' });

    const chatId = store.addNode('chatArchitect');
    await store.sendChatMessage(chatId, 'Add an anti-slop blacklist and a beat sheet for my essay');

    const state = useStudioStore.getState();
    const bl = state.nodes.find((n) => n.data.nodeType === 'antiSlopBlacklist');
    const bs = state.nodes.find((n) => n.data.nodeType === 'beatSheet');

    expect(bl).toBeDefined();
    expect(bs).toBeDefined();
    expect(String(bs?.data.fields.beats || '').trim().length).toBeGreaterThan(20);
    expect(
      state.edges.some((e) => e.source === bl!.id && e.target === chatId && e.targetHandle === 'in-negative')
    ).toBe(true);

    // Coerce structured beat arrays cleanly instead of "[object Object]"
    const coerced = normalizeNodeFieldsForType('beatSheet', {
      beats: [
        { beat: 'Artifact', detail: 'Notebook vs efficiency score' },
        { beat: 'Cost', detail: 'Identity fracture' },
      ],
    });
    expect(String(coerced.beats)).toContain('1. Artifact - detail: Notebook vs efficiency score');
    expect(String(coerced.beats)).not.toContain('[object Object]');

    // Explicit essay format beats incidental "world" keyword
    expect(detectSkillForMessage('I want an essay on how AI will change the world', 'auto').id).toBe(
      'nonfiction-strategist'
    );
  });

  it('creates, absorbs, saves, spawns, and auto-wires reusable Memory Bank nodes', async () => {
    const store = useStudioStore.getState();
    store.clearGraph();
    store.setEngineConfig({ provider: 'offline' });

    const msId = store.addNode('manuscriptStudio');
    store.updateNodeField(
      msId,
      'manualDraft',
      'Mara Vance owes 400 silver marks to the Canal Syndicate. Terse, tactile prose with short sentences. Who unlocked the floodgate?'
    );
    const mbId = store.addNode('memoryBank');
    store.updateNodeField(mbId, 'bankName', 'Canal Trilogy Canon');
    store.connectEdge({
      source: msId,
      sourceHandle: 'out-prose',
      target: mbId,
      targetHandle: 'in-prose',
      portType: 'PROSE',
    });

    await store.absorbIntoMemoryBank(mbId);
    const updatedMb = useStudioStore.getState().nodes.find((n) => n.id === mbId);
    expect(updatedMb?.data.status).toBe('done');
    expect(String(updatedMb?.data.fields.rollingSummary)).toContain('Mara Vance');
    expect(String(updatedMb?.data.fields.lockedFacts)).toContain('400');
    expect(String(updatedMb?.data.fields.openThreads)).toContain('Who unlocked the floodgate?');

    const savedId = store.saveMemoryBankNode(mbId);
    expect(savedId).toBeTruthy();
    expect(useStudioStore.getState().savedMemoryBanks.some((b) => b.id === savedId)).toBe(true);

    // Clear canvas, add a fresh Chat Architect, and spawn the saved Memory Bank onto it
    store.clearGraph();
    const chatId = store.addNode('chatArchitect');
    const spawnedId = store.spawnSavedMemoryBank(savedId!);
    expect(spawnedId).toBeTruthy();

    const after = useStudioStore.getState();
    expect(after.nodes.some((n) => n.id === spawnedId && n.data.fields.bankName === 'Canal Trilogy Canon')).toBe(true);
    expect(after.edges.some((e) => e.source === spawnedId && e.target === chatId && e.targetHandle === 'in-canon')).toBe(
      true
    );

    store.deleteSavedMemoryBank(savedId!);
    expect(useStudioStore.getState().savedMemoryBanks.some((b) => b.id === savedId)).toBe(false);
  });

  it('registers Nous Portal, OpenRouter OAuth PKCE, and Hugging Face in provider defaults and Engine Settings', () => {
    expect(PROVIDER_DEFAULTS['nous-portal'].category).toBe('oauth');
    expect(PROVIDER_DEFAULTS['openrouter'].category).toBe('oauth');
    expect(PROVIDER_DEFAULTS['github-models'].category).toBe('oauth');
    expect(PROVIDER_DEFAULTS['huggingface'].category).toBe('api');

    const html = renderToStaticMarkup(createElement(EngineSettingsModal));
    expect(html).toContain('In-App OAuth');
    expect(html).toContain('Nous Portal');
    expect(html).toContain('OpenRouter');
    expect(html).toContain('GitHub Models');
    expect(html).toContain('Hugging Face');
  });

  it('auto-spawns a fresh wired Memory Bank for every Chat Architect and extracts inline thinking traces', () => {
    const store = useStudioStore.getState();
    store.clearGraph();

    const chatId = store.addNode('chatArchitect');
    const state = useStudioStore.getState();
    const companionMem = state.nodes.find((n) => n.data.nodeType === 'memoryBank');
    expect(companionMem).toBeDefined();
    expect(String(companionMem?.data.fields.rollingSummary || '')).toBe('');
    expect(
      state.edges.some(
        (e) => e.source === companionMem!.id && e.target === chatId && e.targetHandle === 'in-canon'
      )
    ).toBe(true);
    expect(
      state.edges.some(
        (e) => e.source === companionMem!.id && e.target === chatId && e.targetHandle === 'in-voice'
      )
    ).toBe(true);

    const split = extractInlineThinkBlocks(
      '<think>Checking canon constraints and voice rules.</think>\n\nHere is the revised opening.'
    );
    expect(split.thinking).toBe('Checking canon constraints and voice rules.');
    expect(split.text).toBe('Here is the revised opening.');
  });

  it('supports simultaneous floating left & right drawers without closing the opposite drawer', () => {
    const store = useStudioStore.getState();
    store.setLeftDrawerOpen(true);
    store.setRightDrawer('codex');
    expect(useStudioStore.getState().leftDrawerOpen).toBe(true);
    expect(useStudioStore.getState().rightDrawer).toBe('codex');

    // Clicking Nodes toggles left drawer without closing Codex on the right
    store.setActiveDrawer('nodes');
    expect(useStudioStore.getState().leftDrawerOpen).toBe(false);
    expect(useStudioStore.getState().rightDrawer).toBe('codex');

    store.setActiveDrawer('nodes');
    expect(useStudioStore.getState().leftDrawerOpen).toBe(true);
    expect(useStudioStore.getState().rightDrawer).toBe('codex');

    // Switching right drawer to Academy keeps left Nodes/Binder drawer open
    store.setRightDrawer('academy');
    expect(useStudioStore.getState().leftDrawerOpen).toBe(true);
    expect(useStudioStore.getState().rightDrawer).toBe('academy');

    store.setRightDrawer(null);
    expect(useStudioStore.getState().leftDrawerOpen).toBe(true);
  });

  it('round-trips .docx extraction, builds an Audit workflow on document import, and auto-absorbs Memory Bank', async () => {
    const bytes = buildDocxBytes(
      'Chapter 7: The Dock',
      'Mara',
      'Rain hit the tarred planks. Kaelen checked the brass key and stepped into the alley.'
    );
    const extracted = await extractDocxFromBytes(bytes);
    expect(extracted).toContain('Chapter 7: The Dock');
    expect(extracted).toContain('Kaelen checked the brass key');

    const store = useStudioStore.getState();
    store.setEngineConfig({ provider: 'offline' });
    store.startDocumentImport({
      filename: 'chapter_07.docx',
      title: 'Chapter 7: The Dock',
      format: 'docx',
      content: extracted,
      wordCount: 20,
    });
    expect(useStudioStore.getState().activeModal).toBe('documentImport');
    expect(useStudioStore.getState().pendingImport?.filename).toBe('chapter_07.docx');

    // Verify DocumentImportModal renders cleanly without throwing
    expect(() => renderToStaticMarkup(createElement(DocumentImportModal))).not.toThrow();

    await store.applyDocumentImport('audit', true);
    const after = useStudioStore.getState();
    expect(after.activeModal).toBeNull();
    expect(after.nodes.some((n) => n.data.nodeType === 'importedDraft')).toBe(true);
    expect(after.nodes.some((n) => n.data.nodeType === 'slopGate')).toBe(true);
    expect(after.nodes.some((n) => n.data.nodeType === 'hostileAuditor')).toBe(true);
    expect(after.nodes.some((n) => n.data.nodeType === 'surgicalRewriter')).toBe(true);
    expect(detectNodeOverlaps(after.nodes)).toEqual([]);

    // Memory Bank auto-absorbs after pipeline run
    const mem = after.nodes.find((n) => n.data.nodeType === 'memoryBank');
    expect(mem).toBeDefined();
    expect(String(mem?.data.fields.rollingSummary || '')).toContain('Kaelen');
  });

  it('learns Voice DNA, entities, and slop habits from a project folder with Zero-AI', async () => {
    const files: Record<string, string> = {
      'World/lore/synod.md':
        '# Synod Doctrine\n\nThe Kurayami Network controls the iron locks beneath Sovereign City. Mara Vance stole the seal from the Grey Archive twice before winter fell. Mara Vance kept the iron seal wrapped in oiled linen.',
      'Prose/chapter_01.md':
        '# Chapter 1\n\nCold rain drummed on the slate roof. Mara Vance checked her coat pocket and stepped onto the stone bridge. Across the canal, two Synod Wardens shifted under the sodium lamp. She did not slow down. The Grey Archive bell struck midnight.',
    };
    const mockAdapter = new WebAdapter();
    mockAdapter.listProjectFiles = async () => Object.keys(files);
    mockAdapter.readTextFile = async (_root, rel) => files[rel] ?? '';

    const report = await learnFromProjectFolder('/mock/SSP', mockAdapter);
    expect(report.filesScanned).toBe(2);
    expect(report.totalWords).toBeGreaterThan(50);
    expect(report.loreFiles).toContain('World/lore/synod.md');
    expect(report.topEntities.some((e) => e.name === 'Mara Vance')).toBe(true);
    expect(report.voiceMetrics.avgSentenceLength).toBeGreaterThan(5);
    expect(report.memoryBankDraft.bankName).toBe('SSP Folder Index');
  });

  it('provides 10 Studio Style presets (with dark & light glowing packet connectors), live tuning, and Marketplace packages', () => {
    expect(BUILT_IN_STYLES.length).toBe(10);
    const darkGlow = BUILT_IN_STYLES.find((s) => s.id === 'cyber-pulse-dark');
    const lightGlow = BUILT_IN_STYLES.find((s) => s.id === 'solar-prism-light');
    expect(darkGlow?.tokens.wireIdlePattern).toBe('glow');
    expect(darkGlow?.tokens.wireActivePattern).toBe('packets');
    expect(lightGlow?.recommendedMode).toBe('light');
    expect(lightGlow?.tokens.wireIdleGlow).toBeGreaterThan(40);
    expect(lightGlow?.tokens.wireActivePattern).toBe('packets');

    const store = useStudioStore.getState();
    store.selectStyle('solar-prism-light');
    store.tuneActiveStyle({ cardRadiusPx: 18, wireActiveGlow: 100 });
    expect(resolveEffectiveStyle(useStudioStore.getState().styleState).tokens.cardRadiusPx).toBe(18);
    store.resetStylePreset('solar-prism-light');
    expect(resolveEffectiveStyle(useStudioStore.getState().styleState).tokens.cardRadiusPx).toBe(14);

    const customStyleId = store.createCustomStyle('My Conduit', 'dark', darkGlow!.tokens);
    expect(useStudioStore.getState().styleState.customStyles.some((s) => s.id === customStyleId)).toBe(true);
    store.deleteCustomStyle(customStyleId);

    // Marketplace install & modal render
    store.installMarketplacePackage('pkg-style-holo-conduit');
    expect(useStudioStore.getState().installedPackages).toContain('pkg-style-holo-conduit');
    const mktHtml = renderToStaticMarkup(createElement(MarketplaceModal));
    expect(mktHtml).toContain('Graphite Marketplace');
    expect(mktHtml).toContain('Legal Discovery');

    // Canvas Context Menu renders cleanly
    const ctxHtml = renderToStaticMarkup(
      createElement(CanvasContextMenu, {
        menu: { kind: 'pane', screenX: 100, screenY: 100, flowPos: { x: 100, y: 100 } },
        canUndo: true,
        canRedo: false,
        onClose: () => {},
        onAddNodeAt: () => {},
        onImportDocument: () => {},
        onTidy: () => {},
        onFitView: () => {},
        onUndo: () => {},
        onRedo: () => {},
        onRunPipeline: () => {},
        onOpenCommandPalette: () => {},
        onClearWorkspace: () => {},
        onOpenThemeStudio: () => {},
        onOpenMarketplace: () => {},
        onDuplicateNode: () => {},
        onTogglePin: () => {},
        onToggleLayoutPin: () => {},
        onOpenZen: () => {},
        onDisconnectNode: () => {},
        onDeleteNode: () => {},
      })
    );
    expect(ctxHtml).toContain(`Add Node (${NODE_LIST.length})`);
    expect(ctxHtml).toContain('Add Sticky Note');
    expect(ctxHtml).toContain('Quick Add: Web Browser');
    // Destructive actions must be reachable from the right-click menu, not only the Studio menu.
    expect(ctxHtml).toContain('Clear Workspace');
  });

  it('executes Legal Contradiction Auditor, Spreadsheet Totals, Database Query, and Email Drafter deterministically offline', async () => {
    const store = useStudioStore.getState();
    store.setEngineConfig({ provider: 'offline' });
    const legalPreset = (await import('@/presets')).getPresetById('31-legal-contradiction-audit');
    expect(legalPreset).toBeDefined();
    store.loadPreset(legalPreset!);
    await store.runPipeline(undefined, true);

    const xref = useStudioStore.getState().nodes.find((n) => n.data.nodeType === 'legalCrossRef');
    expect(xref?.data.status).toBe('done');
    expect(Number(xref?.data.metrics?.dateFlags)).toBeGreaterThanOrEqual(1);
    expect(Number(xref?.data.metrics?.amountFlags)).toBeGreaterThanOrEqual(1);

    const finPreset = (await import('@/presets')).getPresetById('32-financial-email-briefing');
    expect(finPreset).toBeDefined();
    store.loadPreset(finPreset!);
    await store.runPipeline(undefined, true);

    const sheet = useStudioStore.getState().nodes.find((n) => n.data.nodeType === 'spreadsheetGrid');
    expect(sheet?.data.status).toBe('done');
    expect(String(sheet?.data.output)).toMatch(/86[\s,\u00a0]500/);

    // Verify Zero-AI ComfyUI bridge accepts BEAT -> PAYLOAD and compiles full prompt JSON offline
    store.clearGraph();
    const beatsId = store.addNode('beatSheet');
    store.updateNodeField(beatsId, 'beats', 'Rain-slicked canal lock at dusk, moody chiaroscuro lighting');
    const comfyId = store.addNode('universalWebhook');
    store.connectEdge({
      source: beatsId,
      sourceHandle: 'out-beat',
      target: comfyId,
      targetHandle: 'in-payload',
      portType: 'BEAT',
    });
    await store.runPipeline(undefined, true);
    const comfyOut = useStudioStore.getState().nodes.find((n) => n.id === comfyId)?.data.output ?? '';
    expect(comfyOut).toContain('127.0.0.1:8188/prompt');
    expect(comfyOut).toContain('CLIPTextEncode');
    expect(comfyOut).toContain('Rain-slicked canal lock at dusk');
  });

  it('provides Account/Stripe 4-tier catalog, paid glowing styles/themes, and D&D Live DM preset', async () => {
    expect(PLAN_CATALOG.map((p) => p.id)).toEqual(['free', 'pro-lifetime', 'business', 'enterprise']);
    const accHtml = renderToStaticMarkup(createElement(AccountBillingModal));
    expect(accHtml).toContain('sudobot.work');
    expect(accHtml).toContain('Continue with Google');

    const paidThemes = MARKETPLACE_CATALOG.filter((p) => p.kind === 'theme' && p.tier === 'paid');
    const paidStyles = MARKETPLACE_CATALOG.filter((p) => p.kind === 'style' && p.tier === 'paid');
    expect(paidThemes.length).toBeGreaterThanOrEqual(4);
    expect(paidStyles.length).toBeGreaterThanOrEqual(2);
    expect(paidStyles.every((s) => (s.stylePayload?.tokens.nodeUnderGlow ?? 0) >= 60 && s.stylePayload?.tokens.activeBorderPulse)).toBe(true);

    const dmPreset = (await import('@/presets')).getPresetById('33-dnd-live-dm-table');
    expect(dmPreset).toBeDefined();
    const store = useStudioStore.getState();
    store.loadPreset(dmPreset!);
    const chat = useStudioStore.getState().nodes.find((n) => n.data.nodeType === 'chatArchitect');
    expect(chat?.data.fields.activeSkill).toBe('dnd-session-master');
  });

  it('supports Save & Next Chapter detachment, zero-effect Sticky Notes, and Calendar .ics round-trip', async () => {
    const { isPortCompatible } = await import('@/engine/portRules');
    const { exportEventsToIcs, parseIcsCalendar, formatScheduleBrief } = await import('@/engine/calendarEngine');

    // 1. Save & Next Chapter freezes Chapter 1, detaches wire, and wires Chapter 2
    const store = useStudioStore.getState();
    store.setEngineConfig({ provider: 'offline' });
    store.clearGraph();
    const synthId = store.addNode('aiSynthesizer');
    store.updateNodeField(synthId, 'offlineManualDraft', 'Chapter 1 final text.');
    const ch1Id = store.addNode('manuscriptStudio');
    store.updateNodeField(ch1Id, 'title', 'Chapter 1: The Anchor');
    store.updateNodeData(ch1Id, { title: 'Chapter 1: The Anchor', output: 'Chapter 1 final text.' });
    store.connectEdge({
      source: synthId,
      sourceHandle: 'out-prose',
      target: ch1Id,
      targetHandle: 'in-prose',
      portType: 'PROSE',
    });

    const ch2Id = store.saveAndDetachChapter(ch1Id);
    expect(ch2Id).toBeTruthy();
    const afterDetach = useStudioStore.getState();
    const ch1 = afterDetach.nodes.find((n) => n.id === ch1Id);
    const ch2 = afterDetach.nodes.find((n) => n.id === ch2Id);
    expect(ch1?.data.pinned).toBe(true);
    expect(ch1?.data.fields.manualDraft).toBe('Chapter 1 final text.');
    expect(ch2?.data.title).toContain('Chapter 2');
    expect(afterDetach.edges.some((e) => e.target === ch1Id && e.targetHandle === 'in-prose')).toBe(false);
    expect(afterDetach.edges.some((e) => e.source === synthId && e.target === ch2Id && e.targetHandle === 'in-prose')).toBe(true);

    // 2. Sticky Note attaches visually to any node without polluting downstream prose
    expect(isPortCompatible('NOTE', 'PROSE')).toBe(true);
    expect(isPortCompatible('NOTE', 'CANON')).toBe(true);
    const noteId = store.addNode('stickyNote');
    store.updateNodeField(noteId, 'body', 'PRIVATE REMINDER DO NOT LEAK INTO PROSE');
    store.connectEdge({
      source: noteId,
      sourceHandle: 'out-note',
      target: ch2Id!,
      targetHandle: 'in-prose',
      portType: 'NOTE',
    });
    await store.runPipeline(undefined, true);
    const ch2Out = useStudioStore.getState().nodes.find((n) => n.id === ch2Id)?.data.output ?? '';
    expect(ch2Out).not.toContain('PRIVATE REMINDER DO NOT LEAK');

    // 3. Calendar .ics export/parse round-trip & schedule brief
    const today = new Date().toISOString().slice(0, 10);
    const ics = exportEventsToIcs([
      {
        id: 'ev_test_1',
        title: 'Finish Chapter 2 Draft',
        date: today,
        startTime: '09:00',
        endTime: '11:00',
        category: 'writing',
        notes: 'Hit 1,500 words',
        source: 'local',
      },
    ]);
    const parsed = parseIcsCalendar(ics, 'ics');
    expect(parsed.length).toBe(1);
    expect(parsed[0].title).toBe('Finish Chapter 2 Draft');
    expect(parsed[0].date).toBe(today);
    expect(formatScheduleBrief(parsed, 7)).toContain('Finish Chapter 2 Draft');

    // 4. Work Tracker -> Invoice Generator billing pipeline + Messaging Hub dry run + Graphite Beta Exclusive pack
    store.clearGraph();
    const workId = store.addNode('workTracker');
    store.updateNodeField(workId, 'clientName', 'Northbridge Holdings');
    store.updateNodeField(workId, 'hourlyRate', 400);
    store.updateNodeField(workId, 'minutesWorked', 30);
    store.updateNodeField(workId, 'pagesReviewed', 6);
    store.updateNodeField(workId, 'perPageRate', 10);
    const invId = store.addNode('invoiceNode');
    store.updateNodeField(invId, 'invoiceNumber', 'INV-2026-099');
    store.connectEdge({
      source: workId,
      sourceHandle: 'out-payload',
      target: invId,
      targetHandle: 'in-payload',
      portType: 'PAYLOAD',
    });
    const msgId = store.addNode('messagingHub');
    store.updateNodeField(msgId, 'platform', 'Slack Webhook');
    store.connectEdge({
      source: invId,
      sourceHandle: 'out-prose',
      target: msgId,
      targetHandle: 'in-prose',
      portType: 'PROSE',
    });
    await store.runPipeline(undefined, true);
    const invOut = useStudioStore.getState().nodes.find((n) => n.id === invId)?.data.output ?? '';
    expect(invOut).toContain('INVOICE INV-2026-099');
    expect(invOut).toContain('Northbridge Holdings');
    expect(invOut).toContain('$260.00');
    const msgOut = useStudioStore.getState().nodes.find((n) => n.id === msgId)?.data.output ?? '';
    expect(msgOut).toContain('MESSAGING DRY RUN - Slack Webhook');

    const betaPack = MARKETPLACE_CATALOG.find((p) => p.id === 'pkg-graphite-beta-exclusive');
    expect(betaPack?.tier).toBe('free');
    expect(betaPack?.betaExclusive).toBe(true);
    expect(betaPack?.stylePayload?.tokens.surfaceFinish).toBe('machined-graphite');
  });

  it('hardens workTracker logged pages sum, messagingHub keychain-only secrets & Twilio form encoding, and billingEngine encryption/progression', async () => {
    const { runDagPipeline } = await import('@/engine/dagRunner');
    const {
      encryptWorkRecordToUser,
      incrementInvoiceNumber,
      formatTimerClock,
    } = await import('@/engine/billingEngine');
    const adapter = new WebAdapter();
    const offlineCfg = {
      provider: 'offline' as const,
      baseUrl: '',
      model: '',
      temperature: 0.7,
      effort: 'medium' as const,
      requestTimeoutSec: 180,
      apiKeyRef: '',
    };

    // 1. workTracker sums loggedItems pages alongside pagesReviewed
    const workNode = {
      id: 'wt_test',
      type: 'proseNode' as const,
      position: { x: 0, y: 0 },
      data: {
        nodeType: 'workTracker' as const,
        title: 'Attorney Billing',
        fields: {
          clientName: 'Sterling & Co',
          hourlyRate: 300,
          perPageRate: 15,
          minutesWorked: 20,
          pagesReviewed: 4,
          timeLogJson: JSON.stringify([
            { date: '2026-04-01', minutes: 40, pages: 6, description: 'Deposition review' },
            { date: '2026-04-02', minutes: 12, pages: 3, description: 'Exhibit index' },
          ]),
          currency: '$',
        },
        status: 'idle' as const,
      },
    };
    const workRun = await runDagPipeline({
      nodes: [workNode],
      edges: [],
      mode: 'architect',
      engineConfig: offlineCfg,
      adapter,
      forceRerun: true,
    });
    const workRes = workRun.get('wt_test');
    // Total mins = 20 + 40 + 12 = 72m -> 1.2h @ $300 = $360.00; Total pages = 4 + 6 + 3 = 13p @ $15 = $195.00; Total = $555.00
    expect(workRes?.metrics?.pages).toBe(13);
    expect(workRes?.metrics?.minutes).toBe(72);
    expect(workRes?.output).toContain('$555.00');

    // 2. messagingHub rejects raw pasted secrets in authTokenRef and resolves strictly via adapter.getSecret
    const rawSecretNode = {
      id: 'msg_raw_secret',
      type: 'proseNode' as const,
      position: { x: 0, y: 0 },
      data: {
        nodeType: 'messagingHub' as const,
        title: 'Slack Alert',
        fields: {
          platform: 'Slack Webhook',
          endpointUrl: 'https://hooks.slack.com/services/T00/B00/XXX',
          authTokenRef: 'xoxb-1234567890-raw-secret-token',
          dryRun: false,
          messageText: 'Hello',
        },
        status: 'idle' as const,
      },
    };
    await expect(
      runDagPipeline({
        nodes: [rawSecretNode],
        edges: [],
        mode: 'architect',
        engineConfig: offlineCfg,
        adapter,
        forceRerun: true,
      })
    ).rejects.toThrow(/Security Guard/i);

    // 3. messagingHub resolves secret ref through adapter.getSecret & formats Twilio SMS as Basic Auth + x-www-form-urlencoded
    const capturedRequests: Array<{ url: string; headers: Record<string, string>; body?: string }> = [];
    const mockMsgAdapter = new WebAdapter();
    mockMsgAdapter.getSecret = async (key: string) =>
      key === 'twilio_sms_creds' ? 'AC123456:supersecret' : null;
    mockMsgAdapter.dispatchWebhook = async (req) => {
      capturedRequests.push({ url: req.url, headers: req.headers, body: req.body });
      return { status: 201, body: '{"sid":"SM123"}' };
    };
    const twilioNode = {
      id: 'msg_twilio',
      type: 'proseNode' as const,
      position: { x: 0, y: 0 },
      data: {
        nodeType: 'messagingHub' as const,
        title: 'Twilio SMS',
        fields: {
          platform: 'Twilio SMS',
          endpointUrl: 'https://api.twilio.com/2010-04-01/Accounts/AC123456/Messages.json',
          authTokenRef: 'twilio_sms_creds',
          recipientOrChannel: '+15551234567',
          senderNumber: '+15559876543',
          dryRun: false,
          messageTemplate: 'Filing confirmed',
        },
        status: 'idle' as const,
      },
    };
    const twilioRun = await runDagPipeline({
      nodes: [twilioNode],
      edges: [],
      mode: 'architect',
      engineConfig: offlineCfg,
      adapter: mockMsgAdapter,
      forceRerun: true,
    });
    const twilioRes = twilioRun.get('msg_twilio');
    expect(twilioRes?.output).toContain('SENT via Twilio SMS');
    expect(capturedRequests.length).toBe(1);
    expect(capturedRequests[0].headers['Content-Type']).toBe('application/x-www-form-urlencoded');
    expect(capturedRequests[0].headers.Authorization).toMatch(/^Basic /);
    expect(capturedRequests[0].body).toContain('To=%2B15551234567');
    expect(capturedRequests[0].body).toContain('From=%2B15559876543');
    expect(capturedRequests[0].body).toContain('Body=Filing+confirmed');

    // 4. billingEngine invoice auto-progression & AES-256-GCM user-bound timer encryption
    expect(incrementInvoiceNumber('INV-2026-001')).toBe('INV-2026-002');
    expect(incrementInvoiceNumber('LAW-0099')).toBe('LAW-0100');
    expect(formatTimerClock(3665)).toBe('01:01:05');

    const sealed = await encryptWorkRecordToUser(
      {
        version: 1,
        lockedBy: 'counsel@firm.com',
        lockedAt: '2026-12-23T18:00:00.000Z',
        clientName: 'Sterling & Co',
        secondsWorked: 1800,
        minutesWorked: 30,
        pagesReviewed: 6,
        shiftLimitMinutes: 480,
        workSummary: 'Contract review',
      },
      'counsel@firm.com'
    );
    expect(sealed.sealedCiphertext).toMatch(/^(AES256GCM:|SEALED:)/);
    expect(sealed.digestHex.length).toBeGreaterThanOrEqual(8);
  });

  it('enforces Beta V1.0 launch labels (no dollar pricing), 50-theme Beta Vault, new skills, Craft Diagnostics & Academy Real Results', () => {
    // 1. No dollar pricing in Plans or Marketplace during beta
    for (const plan of PLAN_CATALOG) {
      expect(plan.price).not.toMatch(/\$/);
      if (plan.id !== 'free') {
        expect(plan.price).toBe('Available at V1.0 Launch');
      }
    }
    for (const item of MARKETPLACE_CATALOG) {
      expect(item.priceLabel).not.toMatch(/\$/);
      if (item.tier !== 'free') {
        expect(item.priceLabel).toBe('Available at V1.0 Launch');
      }
    }
    const accountHtml = renderToStaticMarkup(createElement(AccountBillingModal));
    const marketHtml = renderToStaticMarkup(createElement(MarketplaceModal));
    expect(accountHtml).toContain('Available at V1.0 Launch');
    expect(accountHtml).not.toMatch(/\$\d+/);
    expect(marketHtml).toContain('Available at V1.0 Launch');
    expect(marketHtml).not.toMatch(/\$\d+/);

    // 2. Premium Beta Vault (10 suites, 51 total themes, 10 reactive modes, 16 ribbons)
    expect(BETA_VAULT_EDITIONS.length).toBe(10);
    expect(BUILT_IN_THEMES.length + BETA_VAULT_EDITIONS.length + EXTENDED_PREMIUM_THEMES.length).toBe(51);
    expect(REACTIVE_MODE_LIST.length).toBe(10);
    expect(RIBBON_PRESETS.length).toBe(16);
    const themeHtml = renderToStaticMarkup(createElement(ThemeStudioModal));
    expect(themeHtml).toContain('Beta Vault Editions (10)');
    expect(themeHtml).toContain('Colour Themes (51)');

    // 3. Expanded built-in skills (12 total) + intent detection
    expect(BUILT_IN_SKILLS.length).toBe(12);
    expect(detectSkillForMessage('Audit this legal brief and deposition for contradictions', 'auto').id).toBe(
      'legal-discovery'
    );
    expect(detectSkillForMessage('Structure a dissertation literature review', 'auto').id).toBe('academic-research');
    expect(detectSkillForMessage('Draft a feature film screenplay scene in Fountain', 'auto').id).toBe(
      'screenplay-director'
    );
    expect(detectSkillForMessage('Write a product launch landing page', 'auto').id).toBe('copywriting-strategist');
    expect(detectSkillForMessage('Organise my family history memoir', 'auto').id).toBe('memoir-biographer');

    // 4. Deterministic Zero-AI Craft Diagnostics & Lock-safe normaliser
    const sample =
      'Two slabs were carried across the valley.  [[LOCK]]Keep—this—exact.[[/LOCK]]\n\n\n"Stand still," Mara said — without blinking.';
    const diag = analyzeCraftDiagnostics(sample);
    expect(diag.words).toBeGreaterThan(10);
    expect(diag.passiveHits).toBeGreaterThanOrEqual(1);
    expect(diag.dialoguePct).toBeGreaterThan(0);
    expect(diag.emDashCount).toBe(3);

    const cleaned = normalizeManuscriptText(sample, { replaceEmDashes: true });
    expect(cleaned.text).toContain('[[LOCK]]Keep—this—exact.[[/LOCK]]');
    expect(cleaned.text).toContain('"Stand still," Mara said - without blinking.');
    expect(cleaned.text).not.toContain('  ');

    // 5. Academy honest expectations & Philosophy of Writing Real Results + live snapshots (17 same-prompt runs, all local entries labelled Local GPU, no spilled 14B)
    expect(ACADEMY_HONEST_EXPECTATION.headline).toContain('Stephen King');
    expect(PHILOSOPHY_BENCHMARK_RESULTS.length).toBe(17);
    expect(PHILOSOPHY_BENCHMARK_RESULTS.filter((r) => r.hasValidSnapshot).length).toBe(17);
    expect(PHILOSOPHY_BENCHMARK_RESULTS.some((r) => r.id === 'graphite-architect-14b')).toBe(false);
    for (const entry of PHILOSOPHY_BENCHMARK_RESULTS) {
      if (entry.tier !== 'Cloud Frontier') {
        expect(entry.model).toContain('Local GPU');
        expect(entry.tier).toContain('Local GPU');
      }
    }
    const academyHtml = renderToStaticMarkup(createElement(AcademyDrawer));
    expect(academyHtml).toContain('Real Results');
    expect(academyHtml).toContain('No Day-One Stephen King Button');

    // 6. Skippable 6-step Quick Tour modal renders cleanly
    const tourHtml = renderToStaticMarkup(createElement(OnboardingTourModal));
    expect(tourHtml).toContain('Skip Tour');
    expect(tourHtml).toContain('Step 1 of 6');
  });

  it('loads all 17 same-prompt Philosophy of Writing canvas snapshots and supports AI-to-AI linked chat conversations', async () => {
    const validEntries = PHILOSOPHY_BENCHMARK_RESULTS.filter((r) => r.hasValidSnapshot);
    expect(validEntries.length).toBe(17);
    for (const entry of validEntries) {
      expect(isValidShowcaseId(entry.id)).toBe(true);
      if (!isValidShowcaseId(entry.id)) continue;
      const loaded = await loadPhilosophyShowcase(entry.id);
      expect(loaded.nodeCount).toBe(10);
      expect(loaded.edgeCount).toBeGreaterThanOrEqual(16);
      expect(loaded.essayText.length).toBeGreaterThan(1000);
      expect(loaded.slopGateReport).toContain('SLOP GATE');
      expect(loaded.auditorCritique.length).toBeGreaterThan(200);
    }

    // Wire two Chat Architect windows together and run a 2-turn AI-to-AI exchange offline
    const store = useStudioStore.getState();
    store.clearGraph();
    store.setEngineConfig({ provider: 'offline' });
    const chatA = store.addNode('chatArchitect');
    const chatB = store.addNode('chatArchitect');
    store.updateNodeData(chatA, { title: 'Chat Strategist' });
    store.updateNodeData(chatB, { title: 'Chat Critic' });
    store.connectEdge({
      source: chatA,
      sourceHandle: 'out-prose',
      target: chatB,
      targetHandle: 'in-prose',
      portType: 'PROSE',
    });
    await store.sendChatMessage(chatA, 'Outline a grim maritime mystery setting.');
    await store.relayChatToPeer(chatA, chatB, 2);

    const afterChats = useStudioStore.getState();
    const nodeA = afterChats.nodes.find((n) => n.id === chatA);
    const nodeB = afterChats.nodes.find((n) => n.id === chatB);
    expect((nodeB?.data.chatMessages?.length ?? 0)).toBeGreaterThanOrEqual(3);
    expect(
      nodeB?.data.chatMessages?.some((m) => m.content.includes('Live AI-to-AI Exchange - Turn 1 of 2'))
    ).toBe(true);
    expect(
      nodeA?.data.chatMessages?.some((m) => m.content.includes('Live AI-to-AI Exchange - Turn 2 of 2'))
    ).toBe(true);

    // In-app updater version comparison & What's New modal render
    expect(isNewerVersion('0.9.1-beta', '0.9.0-beta')).toBe(true);
    expect(isNewerVersion('0.9.0', '0.9.0-beta')).toBe(true);
    expect(isNewerVersion('1.0.0', '0.9.0-beta')).toBe(true);
    expect(isNewerVersion('0.9.0-beta', '0.9.0-beta')).toBe(false);
    expect(isNewerVersion('0.8.9', '0.9.0-beta')).toBe(false);

    const updateHtml = renderToStaticMarkup(createElement(UpdateModal));
    expect(updateHtml).toContain("Graphite Studio Updates &amp; What&#x27;s New");
    expect(updateHtml).toContain('Check Now');
  });

  it('chunks long prose safely for VoiceStudio Read Aloud and renders VoiceStudio + Native Notification controls', async () => {
    const { chunkTextForSpeech, loadVoiceStudioSettings, saveVoiceStudioSettings } = await import(
      '@/engine/voiceStudioClient'
    );
    const longProse =
      '# Chapter 1\n\n[[LOCK]]Stone tablets weighed forty kilograms.[[/LOCK]] ' +
      'Each chisel strike cost sweat and daylight. '.repeat(25);
    const chunks = chunkTextForSpeech(longProse, 300);
    expect(chunks.length).toBeGreaterThanOrEqual(3);
    expect(chunks.every((c) => c.length <= 300)).toBe(true);
    expect(chunks[0]).not.toContain('[[LOCK]]');
    expect(chunks[0]).not.toContain('# ');

    const defaults = loadVoiceStudioSettings();
    expect(defaults.baseUrl).toBe('http://127.0.0.1:3900');
    saveVoiceStudioSettings({ ...defaults, voice: '2756c495', speed: 1.15 });

    const engHtml = renderToStaticMarkup(createElement(EngineSettingsModal));
    expect(engHtml).toContain('VoiceStudio Local TTS');
    expect(engHtml).toContain('Test Notification');
  });

  it('executes all 13 Pro Creator, Legal Practice, and Project Management engines + Workspace Pack switcher offline', async () => {
    const { buildEpubBytes } = await import('@/engine/epubExporter');
    const {
      assembleLegalDocument,
      buildFactChronology,
      extractMeetingMinutes,
      runBatchChapterAudit,
      runContractPlaybookAudit,
      runDeterministicVectorSearch,
      runKanbanBoard,
      runModelArenaComparison,
      runPiiRedaction,
      runRaidMatrix,
      runSopApprovalGate,
      verifyCitationsAndExhibits,
    } = await import('@/engine/proLegalPmEngines');
    const { ALL_PRESETS } = await import('@/presets');

    // 1. All 67 presets load (33 core + 34 Pro/Legal/PM/Verticals)
    expect(ALL_PRESETS.length).toBeGreaterThanOrEqual(67);

    // 2. Pro Creator: Batch Runner, Vector Vault, Model Arena, EPUB 3 ZIP
    const batch = runBatchChapterAudit('# Ch 1\n\nSalt crusted the chain.\n\n# Ch 2\n\nIn an era where tapestry was a testament to delve.', 20);
    expect(batch.results.length).toBe(2);
    expect(batch.passedCount).toBe(1);

    const vec = runDeterministicVectorSearch('harbour brass ward key', [
      { source: 'Book1', text: 'Mara hid the brass ward key inside Lock Four near the harbour.' },
      { source: 'Book2', text: 'The bakery closed early on Sunday morning.' },
    ]);
    expect(vec.hits[0]?.source).toBe('Book1');

    const arena = runModelArenaComparison([
      { label: 'Clean Model', draft: 'Salt crusted the harbour piling before sunrise.' },
      { label: 'Slop Model', draft: 'In an era where shadows danced, it was a relentless testament to the tapestry.' },
    ]);
    expect(arena.winner?.label).toBe('Clean Model');

    const epub = buildEpubBytes({ title: 'Salt Ledger', author: 'Mara Vance', manuscript: '# Chapter 1\n\nCold rain hit the quay.' });
    expect(epub.bytes[0]).toBe(0x50);
    expect(epub.bytes[1]).toBe(0x4b);
    expect(new TextDecoder().decode(epub.bytes)).toContain('application/epub+zip');

    // 3. Legal Practice: PII Redactor, Contract Playbook, Chronology, Fail-Closed Citation Gate, Intake Assembler
    const pii = runPiiRedaction('Client Jane Doe (SSN 123-45-6789, jane@example.com) paid $5,000.', 'Jane Doe');
    expect(pii.redactedText).not.toContain('Jane Doe');
    expect(pii.redactedText).not.toContain('123-45-6789');
    expect(pii.redactionCount).toBe(3);

    const playbook = runContractPlaybookAudit('Agreement automatically renews with unlimited liability at sole discretion.');
    expect(playbook.riskScore).toBeGreaterThanOrEqual(60);
    expect(playbook.redFlags.length).toBeGreaterThanOrEqual(3);

    const chron = buildFactChronology('2026-02-10 MED-02 Surgery $4,000.00\n2026-01-05 EXH-01 Incident report\n2026-01-06 MED-01 ER bill $1,250.00');
    expect(chron.entries[0]?.sortKey).toBe('2026-01-05');
    expect(chron.totalDamages).toBe(5250);

    const citeFail = verifyCitationsAndExhibits('Under Exhibit Z-99, damages equal $999,999.', 'Exhibit A-1 shows $10,000.');
    expect(citeFail.passed).toBe(false);
    expect(citeFail.unverified.length).toBeGreaterThanOrEqual(2);

    const assembled = assembleLegalDocument('Formal Letter of Demand', 'Client: Acme\nOpposing Party: Delta\nAmount: $25,000');
    expect(assembled.assembled).toContain('FORMAL LETTER OF DEMAND');
    expect(assembled.assembled).toContain('$25,000');

    // 4. Project Management & Ops: Kanban, RAID, Meeting Extractor, Fail-Closed SOP Gate
    const kb = runKanbanBoard('API Audit | Alex | Done | 8 | 2026-05-05\nUAT | Sam | Blocked | 12 | 2026-05-08', 'Sprint 1', 15);
    expect(kb.tasks.length).toBe(2);
    expect(kb.blockedCount).toBe(1);
    expect(kb.report).toContain('[OVER CAPACITY]');

    const raid = runRaidMatrix('Risk | Vendor outage | 5 | 4 | SRE | Failover\nIssue | Minor typo | 1 | 2 | Docs | Fix');
    expect(raid.criticalCount).toBe(1);
    expect(raid.items[0]?.severity).toBe(20);

    const mins = extractMeetingMinutes('DECISION: Ship Friday.\nACTION: @Maya will send SOW by 2026-05-12.\nIs SSO included?');
    expect(mins.decisions.length).toBe(1);
    expect(mins.actions[0]?.owner).toBe('Maya');

    const sopBlocked = runSopApprovalGate('[x] Checked\n[ ] Missing Signoff', 'Deliverable body', 'Counsel');
    expect(sopBlocked.passed).toBe(false);
    const sopClear = runSopApprovalGate('[x] Checked\n[x] Signed', 'Deliverable body', 'Counsel');
    expect(sopClear.passed).toBe(true);

    // 5. Workspace Pack Switcher toggles cleanly without ever hiding Core
    const store = useStudioStore.getState();
    store.toggleWorkspacePack('legal');
    expect(useStudioStore.getState().enabledPacks).not.toContain('legal');
    store.toggleWorkspacePack('core');
    expect(useStudioStore.getState().enabledPacks).toContain('core');
    store.toggleWorkspacePack('legal');
    expect(useStudioStore.getState().enabledPacks).toContain('legal');
  });

  it('normalises small-LLM Legal, CFO, and PM nodeType and field aliases deterministically', () => {
    expect(resolveNodeTypeAlias('intakeAssembler')).toBe('intakeDocumentAssembler');
    expect(resolveNodeTypeAlias('litigation_chronology')).toBe('factChronologyBuilder');
    expect(resolveNodeTypeAlias('contract_redliner')).toBe('contractPlaybookRedliner');
    expect(resolveNodeTypeAlias('spreadsheet')).toBe('spreadsheetGrid');
    expect(resolveNodeTypeAlias('Spreadsheet')).toBe('spreadsheetGrid');
    expect(resolveNodeTypeAlias('db-sqlite')).toBe('databaseQuery');
    expect(resolveNodeTypeAlias('sqlite-local')).toBe('databaseQuery');
    expect(resolveNodeTypeAlias('kanbanBoard')).toBe('kanbanTaskBoard');
    expect(resolveNodeTypeAlias('sprint Kanban')).toBe('kanbanTaskBoard');
    expect(resolveNodeTypeAlias('raidLog')).toBe('raidRiskMatrix');
    expect(resolveNodeTypeAlias('raid')).toBe('raidRiskMatrix');
    expect(resolveNodeTypeAlias('policyContradiction')).toBe('legalCrossRef');
    expect(resolveNodeTypeAlias('sop_gate')).toBe('sopApprovalGate');
    expect(resolveNodeTypeAlias('canvas')).toBeNull();

    expect(normalizeNodeFieldsForType('spreadsheetGrid', { sheet: 'COGS', csv: 'A,B\n1,2' })).toEqual({
      sheetName: 'COGS',
      csvData: 'A,B\n1,2',
    });
    expect(normalizeNodeFieldsForType('databaseQuery', { db: 'ledger.db', sql: 'SELECT 1' })).toEqual({
      dbPath: 'ledger.db',
      sqlQuery: 'SELECT 1',
    });
    expect(normalizeNodeFieldsForType('kanbanTaskBoard', { sprint: 'Q3', tasks: 'Task A' })).toEqual({
      sprintName: 'Q3',
      tasksList: 'Task A',
    });
    expect(normalizeNodeFieldsForType('factChronologyBuilder', { timeline: '2026-01-05 Charge' })).toEqual({
      rawRecords: '2026-01-05 Charge',
    });
  });
});
