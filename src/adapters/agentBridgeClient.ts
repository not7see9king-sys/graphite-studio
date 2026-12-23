import { isTauriRuntime } from '@/adapters';
import type { AIProviderId, ReasoningEffort } from '@/adapters/types';
import { fetchAuthMe, getDefaultApiBaseUrl } from '@/engine/accountBilling';
import type { NodeTypeId, PortType } from '@/engine/types';
import type { MemoryCategory } from '@/engine/userMemory';
import { ALL_PRESETS, getPresetById } from '@/presets';
import { useStudioStore } from '@/store/useStudioStore';

export interface BridgeCommand {
  requestId: string;
  action: string;
  payload?: Record<string, unknown>;
}

function buildStateSnapshot(includePresets = false) {
  const s = useStudioStore.getState();
  return {
    ok: true,
    projectTitle: s.projectTitle,
    activePresetId: s.activePresetId,
    mode: s.mode,
    viewLayout: s.viewLayout,
    isRunning: s.isRunning,
    engineConfig: s.engineConfig,
    nodeCount: s.nodes.length,
    edgeCount: s.edges.length,
    nodes: s.nodes.map((n) => ({
      id: n.id,
      nodeType: n.data.nodeType,
      title: n.data.title,
      status: n.data.status,
      fields: n.data.fields,
      metrics: n.data.metrics,
      output: n.data.output,
    })),
    edges: s.edges,
    userMemories: s.userMemories,
    ...(includePresets
      ? { availablePresets: ALL_PRESETS.map((p) => ({ id: p.id, name: p.name, category: p.category })) }
      : {}),
  };
}

export async function executeAgentAction(
  action: string,
  payload: Record<string, unknown> = {}
): Promise<Record<string, unknown>> {
  const store = useStudioStore.getState();

  switch (action) {
    case 'get_state':
      return buildStateSnapshot(true);

    case 'list_presets':
      return {
        ok: true,
        presets: ALL_PRESETS.map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          difficulty: p.difficulty,
          tagline: p.tagline,
        })),
      };

    case 'load_preset': {
      const presetId = String(payload.presetId || '');
      const found = getPresetById(presetId);
      if (!found) return { ok: false, error: `Preset not found: ${presetId}` };
      store.loadPreset(found);
      return { ok: true, loaded: found.id, nodeCount: found.nodes.length };
    }

    case 'clear_graph':
      store.clearGraph();
      return { ok: true };

    case 'tidy_layout':
      store.tidyLayout();
      return { ok: true };

    case 'add_node': {
      const nodeType = payload.nodeType as NodeTypeId;
      const id = store.addNode(nodeType);
      if (payload.title) store.updateNodeData(id, { title: String(payload.title) });
      if (payload.fields && typeof payload.fields === 'object') {
        for (const [k, v] of Object.entries(payload.fields as Record<string, string | number | boolean>)) {
          store.updateNodeField(id, k, v);
        }
      }
      return { ok: true, nodeId: id };
    }

    case 'update_node': {
      const nodeId = String(payload.nodeId || '');
      if (payload.title) store.updateNodeData(nodeId, { title: String(payload.title) });
      if (payload.fields && typeof payload.fields === 'object') {
        for (const [k, v] of Object.entries(payload.fields as Record<string, string | number | boolean>)) {
          store.updateNodeField(nodeId, k, v);
        }
      }
      return { ok: true, nodeId };
    }

    case 'remove_node': {
      const nodeId = String(payload.nodeId || '');
      store.removeNode(nodeId);
      return { ok: true, removed: nodeId };
    }

    case 'connect_edge':
      store.connectEdge({
        source: String(payload.source),
        sourceHandle: String(payload.sourceHandle),
        target: String(payload.target),
        targetHandle: String(payload.targetHandle),
        portType: String(payload.portType) as PortType,
      });
      return { ok: true };

    case 'set_engine':
      store.setEngineConfig({
        ...(payload.provider ? { provider: payload.provider as AIProviderId } : {}),
        ...(payload.baseUrl ? { baseUrl: String(payload.baseUrl) } : {}),
        ...(payload.model ? { model: String(payload.model) } : {}),
        ...(payload.effort ? { effort: payload.effort as ReasoningEffort } : {}),
        ...(typeof payload.temperature === 'number' ? { temperature: payload.temperature } : {}),
      });
      return { ok: true, engineConfig: useStudioStore.getState().engineConfig };

    case 'run_pipeline': {
      const startFrom = payload.startFromNodeId ? String(payload.startFromNodeId) : undefined;
      await store.runPipeline(startFrom, Boolean(payload.forceRerun ?? true));
      return buildStateSnapshot();
    }

    case 'chat_send': {
      let chatNodeId = payload.chatNodeId ? String(payload.chatNodeId) : '';
      if (!chatNodeId) {
        const existing = useStudioStore.getState().nodes.find((n) => n.data.nodeType === 'chatArchitect');
        chatNodeId = existing ? existing.id : store.addNode('chatArchitect');
      }
      await store.sendChatMessage(chatNodeId, String(payload.message || ''));
      const node = useStudioStore.getState().nodes.find((n) => n.id === chatNodeId);
      return {
        ok: true,
        chatNodeId,
        lastMessage: node?.data.chatMessages?.[node.data.chatMessages.length - 1] ?? null,
        nodeCount: useStudioStore.getState().nodes.length,
        edgeCount: useStudioStore.getState().edges.length,
      };
    }

    case 'add_memory':
      store.addMemory(
        (payload.category as MemoryCategory) || 'preference',
        String(payload.fact || ''),
        'manual'
      );
      return { ok: true, memories: useStudioStore.getState().userMemories };

    default:
      return { ok: false, error: `Unknown agent action: ${action}` };
  }
}

interface GraphiteBridgeGlobals {
  __GRAPHITE_BRIDGE_UNLISTEN__?: (() => void) | null;
  __GRAPHITE_AUTH_UNLISTEN__?: (() => void) | null;
  __GRAPHITE_BRIDGE_UNSUB__?: (() => void) | null;
  __GRAPHITE_BRIDGE_HANDLED__?: Set<string>;
}

const bridgeGlobals = (typeof window !== 'undefined' ? window : globalThis) as unknown as GraphiteBridgeGlobals;
if (!bridgeGlobals.__GRAPHITE_BRIDGE_HANDLED__) {
  bridgeGlobals.__GRAPHITE_BRIDGE_HANDLED__ = new Set<string>();
}

/**
 * Registers `window.__GRAPHITE_API__` (and legacy `window.__PROSEGRAPH_API__`) and, when running
 * inside Tauri Desktop, wires live state sync + command handling with the localhost Agent Bridge (`127.0.0.1:1429`).
 */
export function initAgentBridgeClient(): () => void {
  if (typeof window !== 'undefined') {
    const api = {
      getState: buildStateSnapshot,
      executeAction: executeAgentAction,
    };
    (window as unknown as Record<string, unknown>).__GRAPHITE_API__ = api;
    (window as unknown as Record<string, unknown>).__PROSEGRAPH_API__ = api;
  }

  if (!isTauriRuntime()) {
    return () => {};
  }

  // Tear down any previous HMR / StrictMode listener stored on window before registering a fresh one
  bridgeGlobals.__GRAPHITE_BRIDGE_UNLISTEN__?.();
  bridgeGlobals.__GRAPHITE_BRIDGE_UNLISTEN__ = null;
  bridgeGlobals.__GRAPHITE_AUTH_UNLISTEN__?.();
  bridgeGlobals.__GRAPHITE_AUTH_UNLISTEN__ = null;
  bridgeGlobals.__GRAPHITE_BRIDGE_UNSUB__?.();
  bridgeGlobals.__GRAPHITE_BRIDGE_UNSUB__ = null;

  let unlistenFn: (() => void) | null = null;
  let unlistenAuthFn: (() => void) | null = null;
  let unsubscribeStore: (() => void) | null = null;
  let disposed = false;

  void (async () => {
    const { invoke } = await import('@tauri-apps/api/core');
    const { listen } = await import('@tauri-apps/api/event');
    if (disposed) return;

    let syncTimer: ReturnType<typeof setTimeout> | null = null;
    const pushSnapshotImmediate = () => {
      void invoke('sync_agent_bridge_state', { snapshot: buildStateSnapshot(false) });
    };
    const pushSnapshotDebounced = () => {
      if (syncTimer) clearTimeout(syncTimer);
      syncTimer = setTimeout(() => {
        syncTimer = null;
        if (!disposed) pushSnapshotImmediate();
      }, 450);
    };

    pushSnapshotImmediate();
    unsubscribeStore = useStudioStore.subscribe(pushSnapshotDebounced);
    bridgeGlobals.__GRAPHITE_BRIDGE_UNSUB__ = () => {
      if (syncTimer) clearTimeout(syncTimer);
      unsubscribeStore?.();
    };

    const handled = bridgeGlobals.__GRAPHITE_BRIDGE_HANDLED__!;
    const unlisten = await listen<BridgeCommand>('agent-bridge-command', async (event) => {
      const { requestId, action, payload } = event.payload;
      if (handled.has(requestId)) return;
      handled.add(requestId);
      if (handled.size > 500) {
        const first = handled.values().next().value;
        if (first) handled.delete(first);
      }
      try {
        const result = await executeAgentAction(action, payload ?? {});
        await invoke('resolve_agent_bridge_response', { requestId, result });
      } catch (err) {
        await invoke('resolve_agent_bridge_response', {
          requestId,
          result: { ok: false, error: err instanceof Error ? err.message : String(err) },
        });
      }
    });

    const unlistenAuth = await listen<{ token?: string }>('sudobot-auth-token', async (event) => {
      const token = event.payload?.token?.trim();
      if (!token) return;
      try {
        const session = await fetchAuthMe(getDefaultApiBaseUrl(), token);
        useStudioStore.getState().setAccountSession(session);
        useStudioStore.getState().showToast(`Signed in via Google as ${session.email} (${session.plan}).`);
      } catch (err) {
        useStudioStore
          .getState()
          .showToast(err instanceof Error ? err.message : 'Unable to verify Google Sign-In session.');
      }
    });

    if (disposed) {
      unlisten();
      unlistenAuth();
      return;
    }
    unlistenFn = unlisten;
    unlistenAuthFn = unlistenAuth;
    bridgeGlobals.__GRAPHITE_BRIDGE_UNLISTEN__ = unlisten;
    bridgeGlobals.__GRAPHITE_AUTH_UNLISTEN__ = unlistenAuth;
  })();

  return () => {
    disposed = true;
    unlistenFn?.();
    unlistenAuthFn?.();
    unsubscribeStore?.();
    if (bridgeGlobals.__GRAPHITE_BRIDGE_UNLISTEN__ === unlistenFn) bridgeGlobals.__GRAPHITE_BRIDGE_UNLISTEN__ = null;
    if (bridgeGlobals.__GRAPHITE_AUTH_UNLISTEN__ === unlistenAuthFn) bridgeGlobals.__GRAPHITE_AUTH_UNLISTEN__ = null;
    if (bridgeGlobals.__GRAPHITE_BRIDGE_UNSUB__ === unsubscribeStore) bridgeGlobals.__GRAPHITE_BRIDGE_UNSUB__ = null;
  };
}
