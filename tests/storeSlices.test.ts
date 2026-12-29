import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { useStudioStore } from '@/store/useStudioStore';

/**
 * The slice contract: keys are owned by exactly one slice, and the composed store still
 * exposes every field and action. A duplicated key across slices would silently lose state
 * to spread order - invisible at runtime until a feature breaks - so it fails here instead.
 */
describe('Store slice composition', () => {
  const dir = path.resolve(__dirname, '../src/store/slices');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.ts'));

  it('every state key is claimed by exactly one slice', () => {
    const owners = new Map<string, string[]>();
    for (const f of files) {
      const src = fs.readFileSync(path.join(dir, f), 'utf-8');
      const body = src.slice(src.indexOf('=> ({'));
      for (const m of body.matchAll(/^  (\w+):/gm)) {
        owners.set(m[1], [...(owners.get(m[1]) ?? []), f]);
      }
    }
    const dupes = [...owners.entries()].filter(([, fs2]) => fs2.length > 1);
    expect(dupes.map(([k, v]) => `${k} in ${v.join('+')}`), 'duplicate keys across slices').toEqual([]);
  });

  it('the composed store carries the core state and every action is a function', () => {
    const state = useStudioStore.getState() as unknown as Record<string, unknown>;
    for (const key of ['nodes', 'edges', 'historyPast', 'historyFuture', 'accountSession', 'enabledPacks',
                       'themeState', 'styleState', 'snapshots', 'userMemories', 'calendarEvents', 'engineConfig',
                       'mode', 'chatBusyNodeIds']) {
      expect(key in state, `missing state key ${key}`).toBe(true);
    }
    const actions = Object.entries(state).filter(([, v]) => typeof v === 'function');
    expect(actions.length).toBeGreaterThanOrEqual(70); // 74 functions on the composed store (113 entries - state fields)
    for (const action of ['runPipeline', 'addNode', 'removeNode', 'undo', 'redo', 'saveSnapshot',
                          'sendChatMessage', 'selectTheme', 'toggleWorkspacePack', 'addCalendarEvent',
                          'absorbIntoMemoryBank', 'signOutAccount']) {
      expect(typeof state[action], action).toBe('function');
    }
  });

  it('cross-slice calls resolve through get() - undo after addNode works end to end', () => {
    const { addNode, removeNode, undo, setNodes } = useStudioStore.getState();
    setNodes([]);
    const id = addNode('worldSetting');
    expect(useStudioStore.getState().nodes.length).toBe(1);
    removeNode(id);
    expect(useStudioStore.getState().nodes.length).toBe(0);
    undo();
    expect(useStudioStore.getState().nodes.length).toBe(1);
    expect(useStudioStore.getState().nodes[0]?.id).toBe(id);
  });
});
