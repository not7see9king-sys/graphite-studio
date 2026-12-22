import { describe, expect, it } from 'vitest';
import { executeAgentAction } from '@/adapters/agentBridgeClient';
import { detectNodeOverlaps } from '@/engine/layoutGraph';
import { ALL_PRESETS, getPresetById } from '@/presets';
import { useStudioStore } from '@/store/useStudioStore';

describe('All 26 Presets Offline Execution & Zero-Overlap Layout Audit', () => {
  it('loads all 26 presets with zero overlapping node bounding boxes and runs cleanly in Offline Zero-AI mode', async () => {
    const store = useStudioStore.getState();
    store.setEngineConfig({ provider: 'offline' });

    const summary: Array<{
      id: string;
      nodes: number;
      overlaps: number;
      slopScore: number | string;
      msWords: number | string;
    }> = [];

    for (const preset of ALL_PRESETS) {
      store.loadPreset(preset);
      const loaded = useStudioStore.getState();
      const overlaps = detectNodeOverlaps(loaded.nodes);
      expect(overlaps, `Overlap detected in preset ${preset.id}`).toEqual([]);

      // Assert zero unconnected / orphan nodes in every loaded preset
      const wiredIds = new Set<string>();
      for (const e of loaded.edges) {
        wiredIds.add(e.source);
        wiredIds.add(e.target);
      }
      const orphans = loaded.nodes
        .filter((n) => !wiredIds.has(n.id))
        .map((n) => `${n.id}(${n.data.nodeType})`);
      expect(orphans, `Unconnected orphan nodes in preset ${preset.id}`).toEqual([]);

      await store.runPipeline(undefined, true);
      const after = useStudioStore.getState();

      // Ensure zero nodes errored in offline mode
      const errored = after.nodes.filter((n) => n.data.status === 'error');
      expect(errored, `Offline error in ${preset.id}: ${errored.map((e) => e.data.errorMessage).join(', ')}`).toEqual([]);

      const gate = after.nodes.find((n) => n.data.nodeType === 'slopGate');
      const ms = after.nodes.find((n) => n.data.nodeType === 'manuscriptStudio');
      summary.push({
        id: preset.id,
        nodes: after.nodes.length,
        overlaps: overlaps.length,
        slopScore: gate?.data.metrics?.score !== undefined ? Number(gate.data.metrics.score) : 'n/a',
        msWords: ms?.data.metrics?.words !== undefined ? Number(ms.data.metrics.words) : 'n/a',
      });
    }

    // Confirm 02-zero-ai-manual-studio passes actual prose through Slop Gate out-prose -> Manuscript Studio
    store.loadPreset(getPresetById('02-zero-ai-manual-studio')!);
    await store.runPipeline(undefined, true);
    const manualMs = useStudioStore.getState().nodes.find((n) => n.data.nodeType === 'manuscriptStudio');
    expect(manualMs?.data.output).toContain('Dusk emptied the canal bed.');
    expect(manualMs?.data.output).not.toContain('ZERO-AI SLOP GATE PASSED');

    expect(summary.length).toBe(33);
  });

  it('supports multiple Chat Architect nodes, auto-spawns wired worldbuilding nodes without overlap, and learns user preferences', async () => {
    const store = useStudioStore.getState();
    store.clearGraph();
    store.setEngineConfig({ provider: 'offline' });

    const chat1 = store.addNode('chatArchitect');
    const chat2 = store.addNode('chatArchitect');
    expect(useStudioStore.getState().nodes.filter((n) => n.data.nodeType === 'chatArchitect').length).toBe(2);

    // Chat in window 1 to build a world + teach a Hermes-style writing preference
    await store.sendChatMessage(
      chat1,
      'I want to build a dark maritime world. Remember I prefer short declarative sentences and never use purple prose.'
    );

    const state = useStudioStore.getState();
    // Spawned World Setting node and wired it into chat1
    const worldNode = state.nodes.find((n) => n.data.nodeType === 'worldSetting');
    expect(worldNode).toBeDefined();
    const wireToChat = state.edges.find((e) => e.source === worldNode!.id && e.target === chat1);
    expect(wireToChat).toBeDefined();
    expect(wireToChat?.targetHandle).toBe('in-canon');

    // Zero overlaps across all nodes on canvas
    expect(detectNodeOverlaps(state.nodes)).toEqual([]);

    // Learned user preferences persisted
    expect(state.userMemories.length).toBeGreaterThanOrEqual(1);
    expect(state.userMemories.some((m) => /short declarative sentences/i.test(m.fact))).toBe(true);

    // Deleting chat2 leaves chat1 and its wired world intact
    store.removeNode(chat2);
    expect(useStudioStore.getState().nodes.some((n) => n.id === chat1)).toBe(true);
    expect(useStudioStore.getState().nodes.some((n) => n.id === chat2)).toBe(false);
  });

  it('exposes full Agent Bridge actions for external agents (Antigravity, Claude Code, OpenCode, Hermes)', async () => {
    const loadRes = await executeAgentAction('load_preset', { presetId: '15-dnd-campaign-session' });
    expect(loadRes.ok).toBe(true);

    const runRes = await executeAgentAction('run_pipeline', { forceRerun: true });
    expect(runRes.ok).toBe(true);
    expect(runRes.activePresetId).toBe('15-dnd-campaign-session');

    const chatRes = await executeAgentAction('chat_send', { message: 'Add a rival faction to this campaign' });
    expect(chatRes.ok).toBe(true);
    expect(Number(chatRes.nodeCount)).toBeGreaterThanOrEqual(7);
  });
});
