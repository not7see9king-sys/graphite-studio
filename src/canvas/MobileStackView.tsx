import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  BookOpen,
  CheckCircle2,
  Cpu,
  GitCompare,
  Lightbulb,
  Loader2,
  Pin,
  Play,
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
import { useStudioStore } from '@/store/useStudioStore';

const PROSE_ZEN_NODES = new Set(['manuscriptStudio', 'aiSynthesizer', 'surgicalRewriter', 'slopGate']);

export function MobileStackView() {
  const nodes = useStudioStore((s) => s.nodes);
  const edges = useStudioStore((s) => s.edges);
  const mode = useStudioStore((s) => s.mode);
  const isRunning = useStudioStore((s) => s.isRunning);
  const updateNodeField = useStudioStore((s) => s.updateNodeField);
  const updateNodeData = useStudioStore((s) => s.updateNodeData);
  const togglePinNode = useStudioStore((s) => s.togglePinNode);
  const removeNode = useStudioStore((s) => s.removeNode);
  const runPipeline = useStudioStore((s) => s.runPipeline);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const showToast = useStudioStore((s) => s.showToast);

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
            Load one of 26 presets or launch the Custom Graph Wizard to populate your linear pipeline.
          </p>
          <button
            type="button"
            onClick={() => setActiveModal('presets')}
            className="mt-4 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
          >
            Open Presets (26)
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="h-full w-full overflow-y-auto px-4 py-5"
      style={{ backgroundColor: 'var(--gr-canvas-bg)' }}
    >
      <div className="mx-auto max-w-2xl space-y-3 pb-16">
        <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-2.5 text-xs text-slate-300">
          <span>
            Topological Stack View ({orderedNodes.length} nodes, {edges.length} wires)
          </span>
          <span className="text-[11px] text-slate-500">Executes top to bottom</span>
        </div>

        {orderedNodes.map((node, idx) => {
          const def = NODE_REGISTRY[node.data.nodeType];
          const status = node.data.status ?? 'idle';
          const incomingNames = edges
            .filter((e) => e.target === node.id)
            .map((e) => nodes.find((n) => n.id === e.source)?.data.title)
            .filter(Boolean);

          return (
            <div key={node.id} className="space-y-2">
              <div className="rounded-xl border border-slate-800 bg-slate-900/95 shadow-lg">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-800 text-[11px] font-bold text-sky-300">
                      {idx + 1}
                    </span>
                    <div>
                      <div className="text-sm font-semibold text-slate-100">{node.data.title}</div>
                      <div className="text-[11px] text-slate-400">
                        {def.label}
                        {incomingNames.length > 0 && ` - Feeds from: ${incomingNames.join(', ')}`}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-200">
                      {status === 'running' && <Loader2 className="h-3 w-3 animate-spin text-sky-400" />}
                      {status === 'done' && <CheckCircle2 className="h-3 w-3 text-emerald-400" />}
                      {status === 'blocked' && <ShieldAlert className="h-3 w-3 text-orange-400" />}
                      {status === 'error' && <AlertTriangle className="h-3 w-3 text-rose-400" />}
                      {status}
                    </span>
                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={() => void runPipeline(node.id, true)}
                      className="inline-flex items-center gap-1 rounded-md bg-sky-500/20 px-2.5 py-1 text-xs font-medium text-sky-300 hover:bg-sky-500/30 disabled:opacity-40"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Run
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
