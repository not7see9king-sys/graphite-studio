// The static top half of a prose node card: header, action toolbar, typed ports,
// apprentice craft tip and the architect model-override drawer. Sections moved verbatim
// from ProseNodeCard.tsx (split pass, 2026-12-29); store access moved to local selectors
// so the card body and the chrome re-render independently. Collapsed state stays in the
// card (the body gate needs it) and is passed down.
import { useState } from 'react';
import { Handle, Position } from '@xyflow/react';
import {
  AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Cpu, Lightbulb, Loader2, Pin, Play, ShieldAlert, Trash2,
} from 'lucide-react';
import type { AIProviderId } from '@/adapters/types';
import { PROVIDER_DEFAULTS } from '@/engine/modelRouter';
import { PORT_COLORS } from '@/engine/portRules';
import type { GraphNodeData, NodeModelOverride } from '@/engine/types';
import { NODE_REGISTRY } from '@/nodes/registry';
import { useStudioStore } from '@/store/useStudioStore';
import { ACCENT_STYLES, getPortHandleClass, getPortSigil, STATUS_BADGE } from './proseNodeMeta';

export function NodeChrome({
  id,
  data,
  selected,
  collapsed,
  onToggleCollapse,
  isTimerRunning,
}: {
  id: string;
  data: GraphNodeData & Record<string, unknown>;
  selected: boolean;
  collapsed: boolean;
  onToggleCollapse: () => void;
  isTimerRunning: boolean;
}) {
  const mode = useStudioStore((s) => s.mode);
  const isRunning = useStudioStore((s) => s.isRunning);
  const updateNodeData = useStudioStore((s) => s.updateNodeData);
  const togglePinNode = useStudioStore((s) => s.togglePinNode);
  const removeNode = useStudioStore((s) => s.removeNode);
  const runPipeline = useStudioStore((s) => s.runPipeline);

  const [tipOpen, setTipOpen] = useState(true);
  const [modelOpen, setModelOpen] = useState(Boolean(data.modelOverride?.enabled));

  const def = NODE_REGISTRY[data.nodeType];
  const accent = ACCENT_STYLES[def.accent] ?? ACCENT_STYLES.slate;
  const statusKey = data.status ?? 'idle';
  const statusInfo = STATUS_BADGE[statusKey];
  const maxPorts = Math.max(def.inputs.length, def.outputs.length);

  const handleModelOverridePatch = (patch: Partial<NodeModelOverride>) => {
    const current: NodeModelOverride = data.modelOverride ?? {
      enabled: false,
      provider: 'openrouter',
      baseUrl: PROVIDER_DEFAULTS.openrouter.baseUrl,
      model: PROVIDER_DEFAULTS.openrouter.defaultModel,
      temperature: 0.7,
      apiKeyRef: PROVIDER_DEFAULTS.openrouter.apiKeyRef,
    };
    const next: NodeModelOverride = { ...current, ...patch };
    updateNodeData(id, { modelOverride: next, cacheHash: undefined });
  };

  const handleProviderSwitch = (provider: Exclude<AIProviderId, 'offline'>) => {
    const defaults = PROVIDER_DEFAULTS[provider];
    handleModelOverridePatch({
      provider,
      baseUrl: defaults.baseUrl,
      model: defaults.defaultModel,
      apiKeyRef: defaults.apiKeyRef,
    });
  };

  return (
    <>
      {/* Header */}
      <div className={`flex items-center justify-between gap-2 rounded-t-xl border-b border-slate-800/90 px-3 py-2.5 ${accent.headerBg}`}>
        <div className="flex min-w-0 items-center gap-2.5">
          <span className={`h-2.5 w-2.5 shrink-0 rotate-45 rounded-[2px] ${accent.dot}`} />
          <div className="min-w-0">
            <div className="truncate text-xs font-bold tracking-wide text-slate-100" title={data.title}>
              {data.title}
            </div>
            <div className="font-mono text-[9.5px] font-semibold uppercase tracking-widest text-slate-400">
              {def.label}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${statusInfo.cls}`}>
            {statusKey === 'running' && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
            {statusKey === 'done' && <CheckCircle2 className="h-2.5 w-2.5" />}
            {statusKey === 'blocked' && <ShieldAlert className="h-2.5 w-2.5" />}
            {statusKey === 'error' && <AlertTriangle className="h-2.5 w-2.5" />}
            {statusInfo.label}
          </span>
        </div>
      </div>

      {/* Action Toolbar */}
      {/* overflow-hidden keeps hit-pad invisible zones inside this band: a pad that bleeds
          into the header steals drag-starts (nodrag), and one over the title is a missed click. */}
      <div className="flex items-center justify-between overflow-hidden border-b border-slate-800/80 bg-slate-950/60 px-2.5 py-1.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={isRunning}
            onClick={() => void runPipeline(id, true)}
            title="Run pipeline starting from this node"
            className="nodrag hit-pad inline-flex items-center gap-1 rounded-md bg-sky-500/15 px-2 py-1 text-[11px] font-medium text-sky-300 hover:bg-sky-500/25 disabled:opacity-40"
          >
            <Play className="h-3 w-3" />
            Run Here
          </button>
          <button
            type="button"
            onClick={() => togglePinNode(id)}
            title={data.pinned ? 'Unlock output (pipeline may recompute)' : 'Lock output (reuse cached result)'}
            className={`nodrag hit-pad inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
              data.pinned
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
            }`}
          >
            <Pin className="h-3 w-3" />
            {data.pinned ? 'Locked' : 'Lock'}
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleCollapse}
            title={collapsed ? 'Expand fields' : 'Collapse fields'}
            className="nodrag hit-pad rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            {collapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => removeNode(id)}
            title="Remove node"
            className="nodrag hit-pad rounded-md p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Typed Input & Output Ports */}
      {maxPorts > 0 && (
        <div className="border-b border-slate-800/80 bg-slate-900/70 py-2">
          {Array.from({ length: maxPorts }).map((_, idx) => {
            const inp = def.inputs[idx];
            const out = def.outputs[idx];
            return (
              <div key={idx} className="relative flex min-h-[26px] items-center justify-between px-3 py-0.5 text-[11px]">
                {/* Input Handle */}
                <div className="flex items-center gap-1.5">
                  {inp && (
                    <>
                      <Handle
                        type="target"
                        position={Position.Left}
                        id={inp.id}
                        className={getPortHandleClass(inp.type)}
                        style={{
                          background: PORT_COLORS[inp.type].hex,
                          boxShadow: `0 0 10px ${PORT_COLORS[inp.type].hex}aa`,
                          left: -6,
                        }}
                      />
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${PORT_COLORS[inp.type].tailwind}`}
                        title={`Input (${inp.type})${inp.multiple ? ' - accepts multiple wires' : ''}`}
                      >
                        <span className="opacity-80 text-[8px]">{getPortSigil(inp.type)}</span>
                        {inp.label}
                      </span>
                    </>
                  )}
                </div>

                {/* Output Handle */}
                <div className="flex items-center gap-1.5">
                  {out && (
                    <>
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${PORT_COLORS[out.type].tailwind}`}
                        title={`Output (${out.type})`}
                      >
                        {out.label}
                        <span className="opacity-80 text-[8px]">{getPortSigil(out.type)}</span>
                      </span>
                      <Handle
                        type="source"
                        position={Position.Right}
                        id={out.id}
                        className={getPortHandleClass(out.type)}
                        style={{
                          background: PORT_COLORS[out.type].hex,
                          boxShadow: `0 0 10px ${PORT_COLORS[out.type].hex}aa`,
                          right: -6,
                        }}
                      />
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Apprentice Craft Tip */}
      {mode === 'apprentice' && (
        <div className="border-b border-slate-800/70 bg-amber-500/5 px-3 py-1.5">
          <button
            type="button"
            onClick={() => setTipOpen((v) => !v)}
            className="nodrag flex w-full items-center justify-between text-left text-[11px] font-medium text-amber-300"
          >
            <span className="inline-flex items-center gap-1.5">
              <Lightbulb className="h-3.5 w-3.5 text-amber-400" />
              Craft Tip
            </span>
            {tipOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
          {tipOpen && (
            <p className="mt-1 text-[11px] leading-relaxed text-amber-100/80">
              {def.craftTip}
            </p>
          )}
        </div>
      )}

      {/* Architect Per-Node Model Override Drawer */}
      {mode === 'architect' && def.supportsModelOverride && (
        <div className="border-b border-slate-800/70 bg-indigo-950/30 px-3 py-1.5">
          <button
            type="button"
            onClick={() => setModelOpen((v) => !v)}
            className="nodrag flex w-full items-center justify-between text-left text-[11px] font-medium text-indigo-300"
          >
            <span className="inline-flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5" />
              Model Override
              {data.modelOverride?.enabled && (
                <span className="rounded bg-indigo-500/25 px-1.5 py-0.2 text-[10px] text-indigo-200">
                  {data.modelOverride.model}
                </span>
              )}
            </span>
            {modelOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>

          {modelOpen && (
            <div className="nodrag nowheel mt-2 space-y-2 rounded-lg border border-indigo-500/25 bg-slate-950/70 p-2 text-[11px]">
              <label className="flex items-center gap-2 text-slate-200">
                <input
                  type="checkbox"
                  checked={Boolean(data.modelOverride?.enabled)}
                  onChange={(e) => handleModelOverridePatch({ enabled: e.target.checked })}
                  className="rounded border-slate-700 bg-slate-900 text-indigo-500"
                />
                Override global engine for this node
              </label>

              {data.modelOverride?.enabled && (
                <>
                  <div>
                    <label className="mb-0.5 block text-[10px] text-slate-400">Provider</label>
                    <select
                      value={data.modelOverride.provider}
                      onChange={(e) => handleProviderSwitch(e.target.value as Exclude<AIProviderId, 'offline'>)}
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                    >
                      {(Object.keys(PROVIDER_DEFAULTS) as Array<Exclude<AIProviderId, 'offline'>>).map((pk) => (
                        <option key={pk} value={pk}>
                          {PROVIDER_DEFAULTS[pk].shortLabel}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[10px] text-slate-400">Model ID</label>
                    <input
                      type="text"
                      value={data.modelOverride.model}
                      onChange={(e) => handleModelOverridePatch({ model: e.target.value })}
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[10px] text-slate-400">Base URL</label>
                    <input
                      type="text"
                      value={data.modelOverride.baseUrl}
                      onChange={(e) => handleModelOverridePatch({ baseUrl: e.target.value })}
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[10px] text-slate-400">
                      Temp: {data.modelOverride.temperature.toFixed(2)}
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.05}
                      value={data.modelOverride.temperature}
                      onChange={(e) => handleModelOverridePatch({ temperature: Number(e.target.value) })}
                      className="w-32 accent-indigo-400"
                    />
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
