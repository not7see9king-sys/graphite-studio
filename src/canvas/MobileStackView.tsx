import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  GitCompare,
  Lightbulb,
  Loader2,
  Pin,
  Play,
  Send,
  ShieldAlert,
  Trash2,
  Zap,
} from 'lucide-react';
import type { AIProviderId } from '@/adapters/types';
import { topologicalSort } from '@/engine/dagRunner';
import { PROVIDER_DEFAULTS } from '@/engine/modelRouter';
import type { NodeModelOverride, StudioNode } from '@/engine/types';
import { BEAT_TEMPLATES } from '@/nodes/beatTemplates';
import { NODE_REGISTRY } from '@/nodes/registry';
import { ALL_PRESETS } from '@/presets';
import { useStudioStore } from '@/store/useStudioStore';

const PROSE_ZEN_NODES = new Set(['manuscriptStudio', 'aiSynthesizer', 'surgicalRewriter', 'slopGate']);

export function MobileStackView() {
  const nodes = useStudioStore((s) => s.nodes);
  const edges = useStudioStore((s) => s.edges);
  const mode = useStudioStore((s) => s.mode);
  const isRunning = useStudioStore((s) => s.isRunning);
  const chatBusyNodeIds = useStudioStore((s) => s.chatBusyNodeIds);
  const sendChatMessage = useStudioStore((s) => s.sendChatMessage);
  const addNode = useStudioStore((s) => s.addNode);
  const updateNodeField = useStudioStore((s) => s.updateNodeField);
  const updateNodeData = useStudioStore((s) => s.updateNodeData);
  const togglePinNode = useStudioStore((s) => s.togglePinNode);
  const removeNode = useStudioStore((s) => s.removeNode);
  const runPipeline = useStudioStore((s) => s.runPipeline);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const showToast = useStudioStore((s) => s.showToast);

  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [chatDrafts, setChatDrafts] = useState<Record<string, string>>({});

  const toggleCollapsed = (id: string) =>
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));

  const orderedNodes = useMemo<StudioNode[]>(() => {
    if (nodes.length === 0) return [];
    try {
      const ids = topologicalSort(nodes, edges);
      const map = new Map(nodes.map((n) => [n.id, n]));
      return ids.map((id) => map.get(id)).filter((n): n is StudioNode => Boolean(n));
    } catch {
      return nodes;
    }
  }, [nodes, edges]);

  const handleModelOverridePatch = (node: StudioNode, patch: Partial<NodeModelOverride>) => {
    const current: NodeModelOverride = node.data.modelOverride ?? {
      enabled: false,
      provider: 'openrouter',
      baseUrl: PROVIDER_DEFAULTS.openrouter.baseUrl,
      model: PROVIDER_DEFAULTS.openrouter.defaultModel,
      temperature: 0.7,
      apiKeyRef: PROVIDER_DEFAULTS.openrouter.apiKeyRef,
    };
    updateNodeData(node.id, { modelOverride: { ...current, ...patch }, cacheHash: undefined });
  };

  if (orderedNodes.length === 0) {
    return (
      <div
        className="flex h-full items-center justify-center p-6 text-center"
        style={{ backgroundColor: 'var(--gr-canvas-bg)' }}
      >
        <div className="max-w-sm rounded-2xl border border-slate-800 bg-slate-900/90 p-6">
          <h2 className="text-base font-semibold text-slate-100">Stack Pipeline Empty</h2>
          <p className="mt-2 text-xs text-slate-400">
            Load one of {ALL_PRESETS.length} presets, launch the Custom Graph Wizard, or start with an AI Chat Architect.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setActiveModal('presets')}
              className="rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
            >
              Open Presets ({ALL_PRESETS.length})
            </button>
            <button
              type="button"
              onClick={() => {
                addNode('chatArchitect');
                showToast('Added AI Chat Architect + fresh Memory Bank.');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3.5 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
            >
              <Bot className="h-3.5 w-3.5" />
              Start AI Chat
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="h-full w-full overflow-y-auto px-3 py-4 sm:px-4 sm:py-5"
      style={{ backgroundColor: 'var(--gr-canvas-bg)' }}
    >
      <div className="mx-auto max-w-2xl space-y-3 pb-28 md:pb-16">
        <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-3.5 py-2.5 text-xs text-slate-300">
          <span>
            Topological Stack ({orderedNodes.length} nodes, {edges.length} wires)
          </span>
          <span className="text-[11px] text-slate-500">Top to bottom</span>
        </div>

        {orderedNodes.map((node, idx) => {
          const def = NODE_REGISTRY[node.data.nodeType];
          const status = node.data.status ?? 'idle';
          const isCollapsed = Boolean(collapsedIds[node.id]);
          const isChatNode = node.data.nodeType === 'chatArchitect';
          const isChatBusy = chatBusyNodeIds.includes(node.id);
          const chatMessages = Array.isArray(node.data.chatMessages) ? node.data.chatMessages : [];
          const incomingNames = edges
            .filter((e) => e.target === node.id)
            .map((e) => nodes.find((n) => n.id === e.source)?.data.title)
            .filter(Boolean);

          return (
            <div key={node.id} className="space-y-2">
              <div className="rounded-xl border border-slate-800 bg-slate-900/95 shadow-lg">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-3.5 py-3">
                  <button
                    type="button"
                    onClick={() => toggleCollapsed(node.id)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[11px] font-bold text-sky-300">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-100">{node.data.title}</div>
                      <div className="truncate text-[11px] text-slate-400">
                        {def.label}
                        {incomingNames.length > 0 && ` - Feeds from: ${incomingNames.join(', ')}`}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-200">
                      {(status === 'running' || isChatBusy) && <Loader2 className="h-3 w-3 animate-spin text-sky-400" />}
                      {status === 'done' && !isChatBusy && <CheckCircle2 className="h-3 w-3 text-emerald-400" />}
                      {status === 'blocked' && <ShieldAlert className="h-3 w-3 text-orange-400" />}
                      {status === 'error' && <AlertTriangle className="h-3 w-3 text-rose-400" />}
                      {isChatBusy ? 'thinking' : status}
                    </span>
                    {!isChatNode && (
                      <button
                        type="button"
                        disabled={isRunning}
                        onClick={() => void runPipeline(node.id, true)}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-md bg-sky-500/20 px-2.5 py-1 text-xs font-medium text-sky-300 hover:bg-sky-500/30 disabled:opacity-40"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Run
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleCollapsed(node.id)}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                      title={isCollapsed ? 'Expand node' : 'Collapse node'}
                    >
                      {isCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => togglePinNode(node.id)}
                      className={`rounded-md p-1.5 ${
                        node.data.pinned ? 'bg-amber-500/20 text-amber-300' : 'text-slate-400 hover:bg-slate-800'
                      }`}
                      title="Lock output cache"
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeNode(node.id)}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                      title="Remove node"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {!isCollapsed && isChatNode && (
                  <div className="space-y-3 px-3.5 py-3">
                    <div className="max-h-72 space-y-2 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950/90 p-3 text-xs">
                      {chatMessages.length === 0 ? (
                        <p className="text-slate-400">
                          Ask the AI Chat Architect to build nodes, audit a draft, or outline a chapter.
                        </p>
                      ) : (
                        chatMessages.map((msg) => (
                          <div
                            key={msg.id}
                            className={`rounded-lg px-3 py-2 ${
                              msg.role === 'user'
                                ? 'ml-6 bg-sky-500/20 text-sky-100'
                                : 'mr-4 border border-slate-800 bg-slate-900 text-slate-200'
                            }`}
                          >
                            <div className="whitespace-pre-wrap leading-relaxed">{msg.content}</div>
                          </div>
                        ))
                      )}
                    </div>
                    <form
                      className="flex items-center gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const text = (chatDrafts[node.id] ?? '').trim();
                        if (!text || isChatBusy) return;
                        setChatDrafts((prev) => ({ ...prev, [node.id]: '' }));
                        void sendChatMessage(node.id, text);
                      }}
                    >
                      <input
                        type="text"
                        value={chatDrafts[node.id] ?? ''}
                        onChange={(e) =>
                          setChatDrafts((prev) => ({ ...prev, [node.id]: e.target.value }))
                        }
                        placeholder="Message AI Chat Architect..."
                        className="min-h-[38px] flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={isChatBusy || !(chatDrafts[node.id] ?? '').trim()}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-40"
                      >
                        {isChatBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                        Send
                      </button>
                    </form>
                  </div>
                )}

                {!isCollapsed && !isChatNode && (
                  <>
                {/* Apprentice Craft Tip */}
                {mode === 'apprentice' && (
                  <div className="flex items-start gap-2 border-b border-slate-800/70 bg-amber-500/5 px-4 py-2 text-xs text-amber-100/85">
                    <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span>{def.craftTip}</span>
                  </div>
                )}

                {/* Architect Model Override */}
                {mode === 'architect' && def.supportsModelOverride && (
                  <div className="border-b border-slate-800/70 bg-indigo-950/25 px-4 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 font-medium text-indigo-200">
                        <input
                          type="checkbox"
                          checked={Boolean(node.data.modelOverride?.enabled)}
                          onChange={(e) => handleModelOverridePatch(node, { enabled: e.target.checked })}
                        />
                        <Cpu className="h-3.5 w-3.5" />
                        Per-node model override
                      </label>
                      {node.data.modelOverride?.enabled && (
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={node.data.modelOverride.provider}
                            onChange={(e) => {
                              const prov = e.target.value as Exclude<AIProviderId, 'offline'>;
                              const d = PROVIDER_DEFAULTS[prov];
                              handleModelOverridePatch(node, {
                                provider: prov,
                                baseUrl: d.baseUrl,
                                model: d.defaultModel,
                                apiKeyRef: d.apiKeyRef,
                              });
                            }}
                            className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
                          >
                            {(Object.keys(PROVIDER_DEFAULTS) as Array<Exclude<AIProviderId, 'offline'>>).map((pk) => (
                              <option key={pk} value={pk}>
                                {PROVIDER_DEFAULTS[pk].shortLabel}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={node.data.modelOverride.model}
                            onChange={(e) => handleModelOverridePatch(node, { model: e.target.value })}
                            className="w-40 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
                            placeholder="model id"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Fields */}
                <div className="space-y-3 px-4 py-3">
                  {node.data.nodeType === 'beatSheet' && (
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const tpl = BEAT_TEMPLATES.find((t) => t.id === e.target.value);
                        if (tpl) {
                          updateNodeField(node.id, 'templateName', tpl.name);
                          updateNodeField(node.id, 'beats', tpl.beats);
                          showToast(`Applied beat template: ${tpl.name}`);
                        }
                        e.target.value = '';
                      }}
                      className="w-full rounded-lg border border-amber-500/30 bg-slate-950 px-2.5 py-2 text-xs text-amber-200"
                    >
                      <option value="">Auto-fill from 9 Beat Templates...</option>
                      {BEAT_TEMPLATES.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          [{tpl.category}] {tpl.name}
                        </option>
                      ))}
                    </select>
                  )}

                  {def.fields
                    .filter((f) => !f.architectOnly || mode === 'architect')
                    .map((field) => {
                      const val = node.data.fields[field.key] ?? def.defaultFields[field.key] ?? '';
                      if (field.kind === 'checkbox') {
                        return (
                          <label key={field.key} className="flex items-center gap-2 text-xs text-slate-300">
                            <input
                              type="checkbox"
                              checked={Boolean(val)}
                              onChange={(e) => updateNodeField(node.id, field.key, e.target.checked)}
                            />
                            {field.label}
                          </label>
                        );
                      }
                      if (field.kind === 'select') {
                        return (
                          <div key={field.key}>
                            <label className="mb-1 block text-[11px] font-medium text-slate-400">
                              {field.label}
                            </label>
                            <select
                              value={String(val)}
                              onChange={(e) => updateNodeField(node.id, field.key, e.target.value)}
                              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100"
                            >
                              {(field.options ?? []).map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </div>
                        );
                      }
                      if (field.kind === 'textarea') {
                        return (
                          <div key={field.key}>
                            <label className="mb-1 block text-[11px] font-medium text-slate-400">
                              {field.label}
                            </label>
                            <textarea
                              rows={3}
                              value={String(val)}
                              placeholder={field.placeholder}
                              onChange={(e) => updateNodeField(node.id, field.key, e.target.value)}
                              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100"
                            />
                          </div>
                        );
                      }
                      return (
                        <div key={field.key}>
                          <label className="mb-1 block text-[11px] font-medium text-slate-400">
                            {field.label}
                          </label>
                          <input
                            type={field.kind === 'number' ? 'number' : 'text'}
                            value={field.kind === 'number' ? Number(val) : String(val)}
                            placeholder={field.placeholder}
                            onChange={(e) =>
                              updateNodeField(
                                node.id,
                                field.key,
                                field.kind === 'number' ? Number(e.target.value) : e.target.value
                              )
                            }
                            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100"
                          />
                        </div>
                      );
                    })}
                </div>

                {/* Metrics & Output */}
                {node.data.metrics && (
                  <div className="flex flex-wrap gap-1.5 border-t border-slate-800 bg-slate-950/60 px-4 py-2 text-[11px]">
                    {node.data.nodeType === 'slopGate' && typeof node.data.metrics.score === 'number' ? (
                      <span
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold ${
                          node.data.metrics.passed
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-orange-500/20 text-orange-300'
                        }`}
                      >
                        <Zap className="h-3 w-3" />
                        Slop Score: {node.data.metrics.score}/100
                      </span>
                    ) : (
                      Object.entries(node.data.metrics).map(([k, v]) => (
                        <span key={k} className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                          {k}: {String(v)}
                        </span>
                      ))
                    )}
                  </div>
                )}

                {node.data.errorMessage && (
                  <div className="border-t border-rose-500/30 bg-rose-950/50 px-4 py-2 text-xs text-rose-200">
                    {node.data.errorMessage}
                  </div>
                )}

                {node.data.output && (
                  <div className="border-t border-slate-800 bg-slate-950/90 px-4 py-3">
                    <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap font-mono text-xs text-slate-300">
                      {node.data.output}
                    </pre>
                  </div>
                )}

                {/* Deep Editor Actions */}
                {(PROSE_ZEN_NODES.has(node.data.nodeType) || node.data.nodeType === 'surgicalRewriter') && (
                  <div className="flex flex-wrap gap-2 border-t border-slate-800 px-4 py-2.5">
                    {PROSE_ZEN_NODES.has(node.data.nodeType) && (
                      <button
                        type="button"
                        onClick={() => setActiveModal('zen', node.id)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-500/20 px-3 py-2 text-xs font-medium text-sky-200 hover:bg-sky-500/30"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        Open Zen Editor
                      </button>
                    )}
                    {node.data.nodeType === 'surgicalRewriter' && (
                      <button
                        type="button"
                        onClick={() => setActiveModal('diff', node.id)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500/20 px-3 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/30"
                      >
                        <GitCompare className="h-3.5 w-3.5" />
                        View Diff
                      </button>
                    )}
                  </div>
                )}
                  </>
                )}
              </div>

              {idx < orderedNodes.length - 1 && (
                <div className="flex justify-center py-0.5 text-slate-600">
                  <ArrowDown className="h-4 w-4" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
