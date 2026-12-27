import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { applyNodeChanges, type Node } from '@xyflow/react';
import { describe, expect, it } from 'vitest';
import { computeWordDiff } from '@/engine/diffEngine';
import { exportFountain, exportMarkdown, exportPlainText } from '@/engine/exporters';
import { isPortCompatible } from '@/engine/portRules';
import { runSlopGate } from '@/engine/slopGate';
import { NODE_LIST } from '@/nodes/registry';
import { ALL_PRESETS, getDefaultPreset, getPresetById } from '@/presets';
import { useStudioStore } from '@/store/useStudioStore';
import { App } from '@/App';
import { AcademyDrawer } from '@/studio/AcademyDrawer';
import { ClearConfirmModal } from '@/studio/ClearConfirmModal';
import { CodexDrawer } from '@/studio/CodexDrawer';
import { CustomGraphWizardModal } from '@/studio/CustomGraphWizardModal';
import { DiffViewerModal } from '@/studio/DiffViewerModal';
import { EngineSettingsModal } from '@/studio/EngineSettingsModal';
import { NodePaletteDrawer } from '@/studio/NodePaletteDrawer';
import { PresetGalleryModal } from '@/studio/PresetGalleryModal';
import { SnapshotsModal } from '@/studio/SnapshotsModal';
import { ZenEditorModal } from '@/studio/ZenEditorModal';

describe('Graphite Studio End-to-End UI & Store Flow', () => {
  it('loads Anti-Slop Showcase, D&D Campaign Session, and Comic Book Issue presets cleanly', () => {
    const store = useStudioStore.getState();

    const dnd = getPresetById('15-dnd-campaign-session');
    expect(dnd).toBeDefined();
    store.loadPreset(dnd!);
    expect(useStudioStore.getState().nodes.length).toBe(dnd!.nodes.length + 1);
    expect(useStudioStore.getState().nodes.some((n) => n.data.nodeType === 'memoryBank')).toBe(true);
    expect(useStudioStore.getState().getCodexEntries().length).toBeGreaterThanOrEqual(2);

    const comic = getPresetById('16-comic-book-issue');
    expect(comic).toBeDefined();
    store.loadPreset(comic!);
    expect(useStudioStore.getState().nodes.length).toBe(comic!.nodes.length + 1);

    const showcase = getDefaultPreset();
    expect(showcase.id).toBe('01-anti-slop-showcase');
    store.loadPreset(showcase);
    expect(useStudioStore.getState().nodes.length).toBe(showcase.nodes.length + 1);
    expect(ALL_PRESETS.length).toBe(67);

    // Ensure React Flow v12 dimensions changes preserve `measured` through Zustand + Immer
    const current = useStudioStore.getState().nodes as unknown as Node[];
    const measured = applyNodeChanges(
      [{ id: current[0].id, type: 'dimensions', dimensions: { width: 320, height: 420 } }],
      current
    );
    store.setNodes(measured as unknown as typeof useStudioStore.getState extends () => infer S ? S extends { nodes: infer N } ? N : never : never);
    const updatedFirst = useStudioStore.getState().nodes[0] as unknown as Node;
    expect(updatedFirst.measured).toEqual({ width: 320, height: 420 });
  });

  it('executes Queue Graph in Zero-AI Offline mode and updates Slop Gate & Manuscript Studio', async () => {
    const store = useStudioStore.getState();
    store.setEngineConfig({ provider: 'offline' });
    store.loadPreset(getDefaultPreset());

    await store.runPipeline(undefined, true);

    const after = useStudioStore.getState();
    const gate = after.nodes.find((n) => n.data.nodeType === 'slopGate');
    const ms = after.nodes.find((n) => n.data.nodeType === 'manuscriptStudio');

    expect(gate?.data.status).toBe('done');
    expect(gate?.data.metrics?.score).toBe(0);
    expect(gate?.data.metrics?.passed).toBe(true);

    expect(ms?.data.status).toBe('done');
    expect(Number(ms?.data.metrics?.words)).toBeGreaterThan(20);
    expect(ms?.data.output).toContain('Mara put both hands on the lock wheel');

    // Verify Craft X-Ray detection, word diff, port compatibility, and exporters
    const slopReport = runSlopGate("It wasn't just the silence—it was a tapestry of haunting shadows.", { threshold: 25 });
    expect(slopReport.score).toBeGreaterThan(25);
    expect(slopReport.passed).toBe(false);

    const diff = computeWordDiff('Cold water rose.', 'Dark water rose fast.');
    expect(diff.some((d) => d.type === 'removed')).toBe(true);
    expect(diff.some((d) => d.type === 'added')).toBe(true);

    expect(isPortCompatible('CANON', 'CANON')).toBe(true);
    expect(isPortCompatible('PROSE', 'PAYLOAD')).toBe(true);
    expect(isPortCompatible('BEAT', 'PROSE')).toBe(false);

    expect(exportMarkdown('Ch 1', '[[LOCK]]Rust flaked.[[/LOCK]]')).toContain('# Ch 1\n\nRust flaked.');
    expect(exportPlainText('Ch 1', '**Rust** flaked.')).toContain('CH 1');
    expect(exportFountain('Scene 1', 'Mara', 'INT. LOCK - DUSK')).toContain('Author: Mara');
  });

  it('renders App top bar, drawers, and all dark-mode modals with zero runtime exceptions', () => {
    const appHtml = renderToStaticMarkup(createElement(App));
    for (const label of [
      'Presets (67)',
      `Nodes (${NODE_LIST.length})`,
      '+ Chat',
      'Apprentice',
      'Graph',
      'Offline Zero-AI',
      'Codex',
      'Studio',
      'Queue Graph',
    ]) {
      expect(appHtml).toContain(label);
    }

    expect(renderToStaticMarkup(createElement(NodePaletteDrawer))).toContain(`Node Palette (${NODE_LIST.length}/${NODE_LIST.length})`);
    expect(renderToStaticMarkup(createElement(PresetGalleryModal))).toContain('Preset Pipeline Gallery (67)');
    expect(renderToStaticMarkup(createElement(CustomGraphWizardModal))).toContain('Custom Graph Starter Wizard');
    expect(renderToStaticMarkup(createElement(EngineSettingsModal))).toContain('Offline Zero-AI');
    expect(renderToStaticMarkup(createElement(CodexDrawer))).toContain('Live Story Codex');
    expect(renderToStaticMarkup(createElement(AcademyDrawer))).toContain('Writing Craft Academy');
    expect(renderToStaticMarkup(createElement(SnapshotsModal))).toContain('Snapshots');
    expect(renderToStaticMarkup(createElement(ClearConfirmModal))).toContain('Clear Workspace?');
    expect(renderToStaticMarkup(createElement(DiffViewerModal))).toContain('Surgical Rewrite Diff');

    const zenHtml = renderToStaticMarkup(createElement(ZenEditorModal));
    expect(zenHtml).toContain('Zen Focus Editor');
    expect(zenHtml).toContain('Live Craft X-Ray');
    expect(zenHtml).toContain('Lock Selected');
    expect(zenHtml).toContain('Read Aloud');
    expect(zenHtml).toContain('.md');
    expect(zenHtml).toContain('.txt');
    expect(zenHtml).toContain('.fountain');
  });
});
