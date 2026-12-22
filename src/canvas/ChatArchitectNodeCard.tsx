import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Handle, Position } from '@xyflow/react';
import {
  Activity,
  Bot,
  Brain,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { getPlatformAdapter } from '@/adapters';
import type { AIProviderId, ReasoningEffort } from '@/adapters/types';
import { BUILT_IN_SKILLS } from '@/engine/builtInSkills';
import { EFFORT_LEVELS, PROVIDER_DEFAULTS } from '@/engine/modelRouter';
import { PORT_COLORS } from '@/engine/portRules';
import type { ChoiceGroup, GraphNodeData, NodeModelOverride } from '@/engine/types';
import { NODE_REGISTRY } from '@/nodes/registry';
import { useStudioStore } from '@/store/useStudioStore';

interface ChatArchitectNodeCardProps {
  id: string;
  data: GraphNodeData;
  selected?: boolean;
}

const PROVIDER_KEYS = Object.keys(PROVIDER_DEFAULTS) as Array<Exclude<AIProviderId, 'offline'>>;

function renderInlineFormattedText(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-slate-50">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={i} className="rounded bg-slate-800 px-1 py-0.5 font-mono text-[11px] text-sky-300">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

export function ChatArchitectNodeCard({ id, data, selected }: ChatArchitectNodeCardProps) {
  const edges = useStudioStore((s) => s.edges);
  const engineConfig = useStudioStore((s) => s.engineConfig);
  const localEnv = useStudioStore((s) => s.localEnv);
  const userMemories = useStudioStore((s) => s.userMemories);
  const chatBusyNodeIds = useStudioStore((s) => s.chatBusyNodeIds);
  const sendChatMessage = useStudioStore((s) => s.sendChatMessage);
  const updateNodeField = useStudioStore((s) => s.updateNodeField);
  const updateNodeData = useStudioStore((s) => s.updateNodeData);
  const removeNode = useStudioStore((s) => s.removeNode);

  const [draftInput, setDraftInput] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [liveProviderModels, setLiveProviderModels] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [expandedThinkingIds, setExpandedThinkingIds] = useState<Record<string, boolean>>({});
  // Multi-selection map: `${msgId}::${groupIdx}` -> selected option strings
  const [selectedByGroup, setSelectedByGroup] = useState<Record<string, string[]>>({});
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const showThinking = Boolean(data.fields.showThinking ?? true);

  const def = NODE_REGISTRY.chatArchitect;
  const isBusy = chatBusyNodeIds.includes(id);
  const messages = data.chatMessages ?? [];

  const linkedCount = useMemo(
    () => edges.filter((e) => e.source === id || e.target === id).length,
    [edges, id]
  );

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, isBusy]);

  const override = data.modelOverride;
  const activeProvider: AIProviderId = override?.enabled ? override.provider : engineConfig.provider;
  const activeModel = override?.enabled ? override.model : engineConfig.model;
  const activeEffort: ReasoningEffort = override?.enabled
    ? override.effort ?? engineConfig.effort ?? 'medium'
    : engineConfig.effort ?? 'medium';

  const modelChoices = useMemo(() => {
    const list: string[] = [];
    if (activeProvider === 'ollama' && localEnv?.ollamaModels?.length) {
      list.push(...localEnv.ollamaModels);
    }
    if (activeProvider === 'nous-portal' && localEnv?.nousModels?.length) {
      for (const m of localEnv.nousModels) {
        if (!list.includes(m)) list.push(m);
      }
    }
    for (const m of liveProviderModels) {
      if (!list.includes(m)) list.push(m);
    }
    if (activeProvider !== 'offline') {
      for (const m of PROVIDER_DEFAULTS[activeProvider].suggestedModels) {
        if (!list.includes(m)) list.push(m);
      }
    }
    if (activeModel && !list.includes(activeModel)) {
      list.unshift(activeModel);
    }
    return list;
  }, [activeProvider, activeModel, localEnv, liveProviderModels]);

  const handleRefreshChatModels = async () => {
    if (activeProvider === 'offline') return;
    setLoadingModels(true);
    try {
      const baseUrl = override?.enabled
        ? override.baseUrl
        : PROVIDER_DEFAULTS[activeProvider].baseUrl;
      const models = await getPlatformAdapter().listProviderModels(activeProvider, baseUrl);
      if (models.length > 0) setLiveProviderModels(models);
    } finally {
      setLoadingModels(false);
    }
  };

  const patchOverride = (patch: Partial<NodeModelOverride>) => {
    const fallbackProv: Exclude<AIProviderId, 'offline'> =
      engineConfig.provider === 'offline' ? 'ollama' : engineConfig.provider;
    const base: NodeModelOverride = override ?? {
      enabled: true,
      provider: fallbackProv,
      baseUrl: PROVIDER_DEFAULTS[fallbackProv].baseUrl,
      model: activeModel || PROVIDER_DEFAULTS[fallbackProv].defaultModel,
      temperature: engineConfig.temperature,
      effort: activeEffort,
      apiKeyRef: PROVIDER_DEFAULTS[fallbackProv].apiKeyRef,
    };
    updateNodeData(id, { modelOverride: { ...base, ...patch } });
  };

  const handleProviderSelect = (val: string) => {
    if (val === 'global') {
      updateNodeData(id, {
        modelOverride: override ? { ...override, enabled: false } : undefined,
      });
      return;
    }
    const prov = val as Exclude<AIProviderId, 'offline'>;
    const spec = PROVIDER_DEFAULTS[prov];
    const preferredModel =
      prov === 'ollama' && localEnv?.ollamaModels?.length
        ? localEnv.ollamaModels.find((m) => /qwen4|qwen3\.5/i.test(m)) ??
          localEnv.ollamaModels.find((m) => /qwen3|qwen2\.5:14b|gemma4/i.test(m)) ??
          localEnv.ollamaModels[0]
        : prov === 'nous-portal' && localEnv?.nousModels?.length
        ? localEnv.nousModels[0]
        : spec.defaultModel;
    setLiveProviderModels([]);
    patchOverride({
      enabled: true,
      provider: prov,
      baseUrl: spec.baseUrl,
      model: preferredModel,
      apiKeyRef: spec.apiKeyRef,
    });
    if (prov === 'nous-portal' || prov === 'openrouter') {
      void getPlatformAdapter()
        .listProviderModels(prov, spec.baseUrl)
        .then((models) => {
          if (models.length > 0) setLiveProviderModels(models);
        });
    }
  };

  const toggleOption = (msgId: string, groupIdx: number, option: string) => {
    const key = `${msgId}::${groupIdx}`;
    setSelectedByGroup((prev) => {
      const curr = prev[key] ?? [];
      const exists = curr.includes(option);
      return {
        ...prev,
        [key]: exists ? curr.filter((o) => o !== option) : [...curr, option],
      };
    });
  };

  const handleSendMultiChoices = async (msgId: string, groups: ChoiceGroup[]) => {
    const parts: string[] = [];
    groups.forEach((g, idx) => {
      const picks = selectedByGroup[`${msgId}::${idx}`] ?? [];
      if (picks.length > 0) {
        parts.push(g.question ? `${g.question} ${picks.join(' + ')}` : picks.join(' + '));
      }
    });
    if (parts.length === 0) return;
    // Clear selection for this message after sending
    setSelectedByGroup((prev) => {
      const next = { ...prev };
      groups.forEach((_, idx) => {
        delete next[`${msgId}::${idx}`];
      });
      return next;
    });
    await handleSend(parts.join('\n'));
  };

  const handleSend = async (textOverride?: string) => {
    const msg = (textOverride ?? draftInput).trim();
    if (!msg || isBusy) return;
    if (!textOverride) setDraftInput('');
    await sendChatMessage(id, msg);
  };

  const maxPorts = Math.max(def.inputs.length, def.outputs.length);

  return (
    <div
      data-node-id={id}
      data-node-type="chatArchitect"
      data-node-active={isBusy || data.status === 'running' ? 'true' : 'false'}
      className={`flex h-[760px] w-[440px] flex-col rounded-xl border bg-slate-900 shadow-lg ${
        selected ? 'border-sky-400 ring-2 ring-sky-400/70' : 'border-sky-500/50'
      }`}
    >
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 rounded-t-xl border-b border-slate-800 bg-gradient-to-r from-sky-950/90 to-indigo-950/80 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Bot className="h-4 w-4 shrink-0 text-sky-400" />
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-slate-100">{data.title}</div>
            <div className="flex items-center gap-2 text-[10px] text-slate-400">
              <span>{linkedCount} wired</span>
              <span>-</span>
              <span className="inline-flex items-center gap-1 text-emerald-300">
                <Brain className="h-2.5 w-2.5" />
                {userMemories.length} learned
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => updateNodeField(id, 'showThinking', !showThinking)}
            className={`nodrag inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] transition-colors ${
              showThinking
                ? 'border-purple-500/40 bg-purple-500/15 text-purple-200 hover:bg-purple-500/25'
                : 'border-slate-700 bg-slate-900/80 text-slate-400 hover:bg-slate-800'
            }`}
            title={showThinking ? 'Hide model thinking, working steps, and tool calls' : 'Show model thinking, working steps, and tool calls'}
          >
            {showThinking ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
            Thinking
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            className="nodrag inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900/80 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800"
            title="Show or hide config bar (node height stays fixed)"
          >
            <Sparkles className="h-3 w-3 text-sky-400" />
            Config
            {settingsOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
          <button
            type="button"
            onClick={() => removeNode(id)}
            title="Delete chat node"
            className="nodrag rounded-md p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Typed Ports */}
      <div className="shrink-0 border-b border-slate-800/80 bg-slate-950/60 py-1.5">
        {Array.from({ length: maxPorts }).map((_, idx) => {
          const inp = def.inputs[idx];
          const out = def.outputs[idx];
          return (
            <div key={idx} className="relative flex min-h-[22px] items-center justify-between px-3 py-0.5 text-[10px]">
              <div className="flex items-center gap-1.5">
                {inp && (
                  <>
                    <Handle
                      type="target"
                      position={Position.Left}
                      id={inp.id}
                      style={{
                        background: PORT_COLORS[inp.type].hex,
                        width: 10,
                        height: 10,
                        border: '2px solid #090d16',
                        left: -5,
                      }}
                    />
                    <span className={`rounded border px-1.5 py-0.2 font-medium ${PORT_COLORS[inp.type].tailwind}`}>
                      {inp.label}
                    </span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {out && (
                  <>
                    <span className={`rounded border px-1.5 py-0.2 font-medium ${PORT_COLORS[out.type].tailwind}`}>
                      {out.label}
                    </span>
                    <Handle
                      type="source"
                      position={Position.Right}
                      id={out.id}
                      style={{
                        background: PORT_COLORS[out.type].hex,
                        width: 10,
                        height: 10,
                        border: '2px solid #090d16',
                        right: -5,
                      }}
                    />
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Model, Effort & Skill Config Bar */}
      {settingsOpen && (
        <div className="nodrag nowheel shrink-0 space-y-2 border-b border-slate-800 bg-slate-950/85 px-3 py-2 text-[11px]">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-0.5 block text-[10px] text-slate-400">AI Provider</label>
              <select
                value={override?.enabled ? override.provider : 'global'}
                onChange={(e) => handleProviderSelect(e.target.value)}
                className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-100"
              >
                <option value="global">
                  Global ({engineConfig.provider === 'offline' ? 'Offline Guided' : PROVIDER_DEFAULTS[engineConfig.provider].shortLabel})
                </option>
                {PROVIDER_KEYS.map((pk) => (
                  <option key={pk} value={pk}>
                    {PROVIDER_DEFAULTS[pk].shortLabel}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-0.5 flex items-center justify-between">
                <label className="text-[10px] text-slate-400">Model</label>
                {activeProvider !== 'offline' && (
                  <button
                    type="button"
                    onClick={() => void handleRefreshChatModels()}
                    title="Refresh available models for this provider"
                    className="inline-flex items-center gap-0.5 text-[9px] text-sky-400 hover:text-sky-300"
                  >
                    <RefreshCw className={`h-2.5 w-2.5 ${loadingModels ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                )}
              </div>
              {activeProvider === 'offline' ? (
                <div className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] text-emerald-300">
                  Offline Guided Skill
                </div>
              ) : activeProvider === 'nous-portal' || activeProvider === 'ollama' ? (
                <select
                  value={activeModel}
                  onChange={(e) => patchOverride({ enabled: true, model: e.target.value })}
                  className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-100"
                >
                  {modelChoices.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  list={`chat-models-${id}`}
                  value={activeModel}
                  onChange={(e) => patchOverride({ enabled: true, model: e.target.value })}
                  placeholder="e.g. nousresearch/hermes-4-70b"
                  className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-100"
                />
              )}
              <datalist id={`chat-models-${id}`}>
                {modelChoices.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Effort Selector */}
            <div className="flex items-center gap-1">
              <span className="text-[10px] text-slate-400">Effort:</span>
              {EFFORT_LEVELS.map((ef) => (
                <button
                  key={ef.id}
                  type="button"
                  onClick={() => patchOverride({ enabled: Boolean(override?.enabled), effort: ef.id })}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                    activeEffort === ef.id
                      ? 'bg-sky-500 text-slate-950'
                      : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                  title={ef.hint}
                >
                  {ef.label}
                </button>
              ))}
            </div>

            {/* Active Craft Skill */}
            <select
              value={String(data.fields.activeSkill || 'auto')}
              onChange={(e) => updateNodeField(id, 'activeSkill', e.target.value)}
              className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-200"
              title="Built-in Craft Skill"
            >
              <option value="auto">Skill: Auto-Detect</option>
              {BUILT_IN_SKILLS.map((sk) => (
                <option key={sk.id} value={sk.id}>
                  Skill: {sk.shortLabel}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-3 text-[10px] text-slate-400">
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={Boolean(data.fields.autoSpawnNodes ?? true)}
                onChange={(e) => updateNodeField(id, 'autoSpawnNodes', e.target.checked)}
              />
              Auto-populate &amp; wire nodes
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={Boolean(data.fields.learnMemory ?? true)}
                onChange={(e) => updateNodeField(id, 'learnMemory', e.target.checked)}
              />
              Learn user style (Hermes memory)
            </label>
          </div>
        </div>
      )}

      {/* Conversation Thread (fills all remaining fixed height) */}
      <div
        ref={scrollRef}
        className="nodrag nowheel flex-1 min-h-0 space-y-2.5 overflow-y-auto bg-slate-950/75 p-3"
      >
        {messages.map((msg, msgIdx) => {
          const isStreamingThis = isBusy && msg.role === 'assistant' && msgIdx === messages.length - 1;
          const hasTrace = Boolean(
            msg.thinking?.trim() || (msg.activityTrace && msg.activityTrace.length > 0)
          );
          const traceExpanded = expandedThinkingIds[msg.id] ?? isStreamingThis;

          return (
          <div
            key={msg.id}
            className={`rounded-xl px-3 py-2 text-xs leading-relaxed ${
              msg.role === 'user'
                ? 'ml-8 border border-sky-500/35 bg-sky-500/15 text-sky-100'
                : 'mr-4 border border-slate-800 bg-slate-900/95 text-slate-200'
            }`}
          >
            {/* Collapsible Thinking, Working Steps & Tool Call Trace */}
            {msg.role === 'assistant' && showThinking && hasTrace && (
              <div className="mb-2 rounded-lg border border-purple-500/25 bg-purple-950/35 text-[10px]">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedThinkingIds((prev) => ({ ...prev, [msg.id]: !traceExpanded }))
                  }
                  className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left font-medium text-purple-200 hover:bg-purple-500/10"
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    {isStreamingThis ? (
                      <Loader2 className="h-3 w-3 shrink-0 animate-spin text-purple-300" />
                    ) : (
                      <Activity className="h-3 w-3 shrink-0 text-purple-300" />
                    )}
                    <span className="truncate">
                      {msg.thinking
                        ? 'Model Thinking & Working Trace'
                        : `Working Trace (${msg.activityTrace?.length ?? 0} steps)`}
                    </span>
                  </span>
                  {traceExpanded ? (
                    <ChevronUp className="h-3 w-3 shrink-0" />
                  ) : (
                    <ChevronDown className="h-3 w-3 shrink-0" />
                  )}
                </button>
                {traceExpanded && (
                  <div className="space-y-1.5 border-t border-purple-500/20 px-2.5 py-2 text-slate-300">
                    {msg.activityTrace && msg.activityTrace.length > 0 && (
                      <ul className="space-y-0.5 font-mono text-[10px] text-purple-200/90">
                        {msg.activityTrace.map((step, sIdx) => (
                          <li key={sIdx} className="truncate" title={step}>
                            - {step}
                          </li>
                        ))}
                      </ul>
                    )}
                    {msg.thinking && (
                      <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap break-words rounded border border-purple-500/20 bg-slate-950/70 p-2 font-mono text-[10px] leading-relaxed text-slate-300">
                        {msg.thinking}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            )}

            {msg.content && (
              <div className="whitespace-pre-wrap break-words">{renderInlineFormattedText(msg.content)}</div>
            )}

            {msg.actionsTaken && msg.actionsTaken.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {msg.actionsTaken.map((act, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300"
                  >
                    <Wand2 className="h-2.5 w-2.5" />
                    {act}
                  </span>
                ))}
              </div>
            )}

            {(() => {
              const groups: ChoiceGroup[] =
                msg.choiceGroups && msg.choiceGroups.length > 0
                  ? msg.choiceGroups
                  : msg.nextSteps && msg.nextSteps.length > 0
                  ? [{ options: msg.nextSteps }]
                  : [];
              if (groups.length === 0) return null;

              const multiMode = groups.length > 1;
              const totalSelected = groups.reduce(
                (acc, _, gIdx) => acc + (selectedByGroup[`${msg.id}::${gIdx}`]?.length ?? 0),
                0
              );

              return (
                <div className="mt-2 space-y-2 border-t border-slate-800 pt-2">
                  {groups.map((grp, gIdx) => {
                    const picks = selectedByGroup[`${msg.id}::${gIdx}`] ?? [];
                    return (
                      <div key={gIdx} className="space-y-1">
                        {grp.question && (
                          <div className="text-[10px] font-semibold text-slate-300">
                            {grp.question}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-1.5">
                          {grp.options.map((opt, oIdx) => {
                            const isPicked = picks.includes(opt);
                            return (
                              <button
                                key={oIdx}
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  if (multiMode) {
                                    toggleOption(msg.id, gIdx, opt);
                                  } else {
                                    void handleSend(opt);
                                  }
                                }}
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-left text-[10px] font-medium transition-colors disabled:opacity-40 ${
                                  isPicked
                                    ? 'border-sky-400 bg-sky-500/25 text-sky-100 ring-1 ring-sky-400/50'
                                    : 'border-indigo-500/35 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25'
                                }`}
                              >
                                {isPicked && <Check className="h-3 w-3 shrink-0 text-sky-300" />}
                                <span>{opt}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {multiMode && (
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[10px] text-slate-400">
                        Select options under each question, then send
                      </span>
                      <button
                        type="button"
                        disabled={isBusy || totalSelected === 0}
                        onClick={() => void handleSendMultiChoices(msg.id, groups)}
                        className="inline-flex items-center gap-1 rounded-md bg-sky-500 px-2.5 py-1 text-[10px] font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-40"
                      >
                        <Send className="h-2.5 w-2.5" />
                        Send Choices ({totalSelected})
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}

            {msg.modelUsed && (
              <div className="mt-1.5 text-[9px] text-slate-500">
                {msg.modelUsed}
                {msg.effortUsed ? ` (${msg.effortUsed} effort)` : ''}
              </div>
            )}
          </div>
          );
        })}

        {isBusy && (
          <div className="inline-flex items-center gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs text-sky-300">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Thinking &amp; wiring nodes...
          </div>
        )}
      </div>

      {data.errorMessage && (
        <div className="shrink-0 border-t border-rose-500/30 bg-rose-950/60 px-3 py-2 text-[11px] text-rose-200">
          {data.errorMessage}
        </div>
      )}

      {/* Composer */}
      <div className="nodrag nowheel flex shrink-0 items-end gap-2 rounded-b-xl border-t border-slate-800 bg-slate-900 p-2.5">
        <textarea
          rows={2}
          value={draftInput}
          onChange={(e) => setDraftInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void handleSend();
            }
          }}
          placeholder="Tell me what you want to build (e.g. 'I want to build a dark maritime world')..."
          className="flex-1 resize-none rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
        />
        <button
          type="button"
          disabled={isBusy || !draftInput.trim()}
          onClick={() => void handleSend()}
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-lg bg-sky-500 px-3 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
          Send
        </button>
      </div>
    </div>
  );
}
