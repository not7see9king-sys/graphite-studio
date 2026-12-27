import { describe, expect, it } from 'vitest';
import { getPresetById } from '@/presets';
import { useStudioStore } from '@/store/useStudioStore';

/**
 * Product-level proof that the declared form survives the whole chain:
 * preset JSON -> node fields -> runner -> gate metrics.
 *
 * The unit tests prove the geometry of the axes. These prove the wiring, which is the part
 * that was missing when a model could call 120 words a chapter and every check passed.
 */

const runPreset = async (id: string) => {
  const preset = getPresetById(id);
  expect(preset, `preset ${id} must exist`).toBeTruthy();
  const store = useStudioStore.getState();
  store.setEngineConfig({ provider: 'offline' });
  store.loadPreset(preset!);
  await store.runPipeline(undefined, true);
  const nodes = useStudioStore.getState().nodes;
  return nodes.find((n) => n.data.nodeType === 'slopGate');
};

describe('declared form reaches the gate', () => {
  it('blocks a chapter preset that produced a fragment', async () => {
    const gate = await runPreset('10-novel-chapter-pro');
    expect(gate).toBeTruthy();
    // The offline draft is a few dozen words, so a pipeline that declares a chapter is
    // correctly refused - which is exactly the failure the gate used to let through.
    expect(gate!.data.metrics?.form).toBe('novel-chapter');
    expect(gate!.data.metrics?.structureVerdict).toBe('far-below-form');
    expect(gate!.data.metrics?.structurePassed).toBe(false);
    expect(gate!.data.status).toBe('blocked');
  });

  it('reports both axes separately on the node', async () => {
    const gate = await runPreset('10-novel-chapter-pro');
    const m = gate!.data.metrics ?? {};
    expect(typeof m.score).toBe('number'); // prose score
    expect(typeof m.structureScore).toBe('number'); // structure score
    expect(m.band).toBe('1500-5000');
    expect(m.structureVerdict).not.toBe('not-declared');
  });

  it('leaves the scoring demo alone: it declares no form', async () => {
    const gate = await runPreset('01-anti-slop-showcase');
    expect(gate!.data.metrics?.form).toBe('unspecified');
    expect(gate!.data.metrics?.structureVerdict).toBe('not-declared');
    expect(gate!.data.metrics?.structurePassed).toBe(true);
  });

  it('lets the writer override the form on the node itself', async () => {
    const store = useStudioStore.getState();
    const preset = getPresetById('10-novel-chapter-pro');
    store.setEngineConfig({ provider: 'offline' });
    store.loadPreset(preset!);

    // Override after load: the node field wins over whatever the preset suggested.
    const gateNode = useStudioStore
      .getState()
      .nodes.find((n) => n.data.nodeType === 'slopGate')!;
    useStudioStore.getState().updateNodeField(gateNode.id, 'form', 'flash-fiction');

    await useStudioStore.getState().runPipeline(undefined, true);
    const gate = useStudioStore.getState().nodes.find((n) => n.data.nodeType === 'slopGate')!;
    expect(gate.data.metrics?.form).toBe('flash-fiction');
    // Same short draft is now inside the form it was relabelled to.
    expect(gate.data.metrics?.structurePassed).toBe(true);
  });
});
