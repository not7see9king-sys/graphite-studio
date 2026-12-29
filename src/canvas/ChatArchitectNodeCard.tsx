import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { Handle, Position } from '@xyflow/react';
import {
  Activity,
  Bot,
  Brain,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { getPlatformAdapter, pickStudioFile } from '@/adapters';
import type { AIProviderId, ReasoningEffort } from '@/adapters/types';
import { BUILT_IN_SKILLS } from '@/engine/builtInSkills';
import { extractDocumentFromFile } from '@/engine/documentImporter';
import { EFFORT_LEVELS, PROVIDER_DEFAULTS } from '@/engine/modelRouter';
import { PORT_COLORS } from '@/engine/portRules';
import {
  joinTranscriptSegments,
  startLiveDictation,
  type TinyAsrLiveSession,
} from '@/engine/tinyAsrClient';
import type { GraphNodeData, NodeModelOverride } from '@/engine/types';
import { extractCsvFromXlsxBytes } from '@/engine/xlsxExporter';
import { NODE_REGISTRY } from '@/nodes/registry';
import { useStudioStore } from '@/store/useStudioStore';
import { getPortHandleClass, getPortSigil } from './proseNodeMeta';

interface ChatAttachment {
  id: string;
  filename: string;
  content: string;
  wordCount: number;
}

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
  const nodes = useStudioStore((s) => s.nodes);
  const edges = useStudioStore((s) => s.edges);
  const engineConfig = useStudioStore((s) => s.engineConfig);
  const localEnv = useStudioStore((s) => s.localEnv);
  const userMemories = useStudioStore((s) => s.userMemories);
  const chatBusyNodeIds = useStudioStore((s) => s.chatBusyNodeIds);
  const sendChatMessage = useStudioStore((s) => s.sendChatMessage);
  const relayChatToPeer = useStudioStore((s) => s.relayChatToPeer);
  const updateNodeField = useStudioStore((s) => s.updateNodeField);
  const updateNodeData = useStudioStore((s) => s.updateNodeData);
  const removeNode = useStudioStore((s) => s.removeNode);
  const showToast = useStudioStore((s) => s.showToast);

  const [draftInput, setDraftInput] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [selectedPeerChatId, setSelectedPeerChatId] = useState<string>('');
  const [liveProviderModels, setLiveProviderModels] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [expandedThinkingIds, setExpandedThinkingIds] = useState<Record<string, boolean>>({});
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isDictating, setIsDictating] = useState(false);
  const [dictateBusy, setDictateBusy] = useState(false);
  const [livePartial, setLivePartial] = useState('');
  const dictationRef = useRef<TinyAsrLiveSession | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const autoScrollRef = useRef<boolean>(true);
  const attachInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      void dictationRef.current?.stop().catch(() => {});
      dictationRef.current = null;
    };
  }, []);

  const handleToggleChatDictation = async () => {
    if (isDictating || dictationRef.current?.isActive()) {
      setDictateBusy(true);
      try {
        await dictationRef.current?.stop();
      } finally {
        dictationRef.current = null;
        setIsDictating(false);
        setDictateBusy(false);
        setLivePartial('');
      }
      return;
    }
    if (dictateBusy) return;
    setDictateBusy(true);
    try {
      const session = await startLiveDictation({
        lang: 'en',
        onStatus: (msg) => showToast(msg),
        onPartial: (partial) => setLivePartial(partial),
        onCommit: (committed) => {
          setDraftInput((prev) => joinTranscriptSegments(prev, committed));
        },
        onError: (err) => {
          showToast(`TinyASR: ${err}`);
          setIsDictating(false);
          setLivePartial('');
        },
      });
      dictationRef.current = session;
      setIsDictating(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to start offline dictation.');
      setIsDictating(false);
    } finally {
      setDictateBusy(false);
    }
  };

  const showThinking = Boolean(data.fields.showThinking ?? true);

  const def = NODE_REGISTRY.chatArchitect;
  const isBusy = chatBusyNodeIds.includes(id);
  const messages = data.chatMessages ?? [];
  const lastMsg = messages[messages.length - 1];
  const lastContentLen = lastMsg?.content?.length ?? 0;
  const lastThinkingLen = lastMsg?.thinking?.length ?? 0;
  const lastTraceLen = lastMsg?.activityTrace?.length ?? 0;

  const linkedCount = useMemo(
    () => edges.filter((e) => e.source === id || e.target === id).length,
    [edges, id]
  );

  // Detect any OTHER Chat Architect nodes wired to/from this chat window for live AI-to-AI conversations
  const linkedPeerChats = useMemo(() => {
    const peerIds = new Set<string>();
    for (const e of edges) {
      if (e.source === id && e.target !== id) peerIds.add(e.target);
      if (e.target === id && e.source !== id) peerIds.add(e.source);
    }
    return nodes.filter((n) => peerIds.has(n.id) && n.data.nodeType === 'chatArchitect');
  }, [edges, nodes, id]);

  const activePeerChat =
    linkedPeerChats.find((p) => p.id === selectedPeerChatId) ?? linkedPeerChats[0] ?? null;
  const isAnyLinkedPeerBusy = activePeerChat ? chatBusyNodeIds.includes(activePeerChat.id) : false;

  // Re-engage auto-scroll whenever a new message starts (user sends or assistant begins)
  useEffect(() => {
    autoScrollRef.current = true;
  }, [messages.length]);

  // Smoothly follow streaming tokens, thinking traces, and activity steps as the LLM types
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !autoScrollRef.current) return;
    const raf = window.requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
    return () => window.cancelAnimationFrame(raf);
  }, [messages.length, lastContentLen, lastThinkingLen, lastTraceLen, isBusy]);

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
    if (prov === 'magnitude' || prov === 'nous-portal' || prov === 'openrouter') {
      void getPlatformAdapter()
        .listProviderModels(prov, spec.baseUrl)
        .then((models) => {
          if (models.length > 0) setLiveProviderModels(models);
        });
    }
  };

  const attachFiles = async (files: File[]) => {
    for (const file of files) {
      try {
        let extracted = '';
        if (/\.xlsx$/i.test(file.name)) {
          extracted = await extractCsvFromXlsxBytes(new Uint8Array(await file.arrayBuffer()));
        } else if (/\.(csv|tsv|json)$/i.test(file.name)) {
          extracted = await file.text();
        } else {
          const doc = await extractDocumentFromFile(file);
          extracted = doc.content;
        }
        const cleaned = extracted.trim();
        if (!cleaned) {
          showToast(`No readable text found in ${file.name}`);
          continue;
        }
        const wc = cleaned.split(/\s+/).filter(Boolean).length;
        setAttachments((prev) => [
          ...prev,
          {
            id: `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
            filename: file.name,
            content: cleaned.slice(0, 24000),
            wordCount: wc,
          },
        ]);
        showToast(`Attached ${file.name} (${wc} words) to chat.`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : `Unable to attach ${file.name}`);
      }
    }
  };

  const handleChatDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
    setIsDraggingFile(true);
  };

  const handleChatDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as globalThis.Node | null)) return;
    setIsDraggingFile(false);
  };

  const handleChatDrop = (e: DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.files || e.dataTransfer.files.length === 0) return;
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
    void attachFiles(Array.from(e.dataTransfer.files));
  };

  const handleSend = async (textOverride?: string) => {
    const rawMsg = (textOverride ?? draftInput).trim();
    const pendingFiles = textOverride ? [] : attachments;
    if ((!rawMsg && pendingFiles.length === 0) || isBusy) return;
    if (!textOverride) {
      setDraftInput('');
      setAttachments([]);
    }
    const attachmentBlock =
      pendingFiles.length > 0
        ? pendingFiles
            .map(
              (a) =>
                `[ATTACHED FILE: ${a.filename} (${a.wordCount} words)]\n${a.content}`
            )
            .join('\n\n')
        : '';
    const combined = [
      rawMsg || `I attached ${pendingFiles.map((a) => a.filename).join(', ')}. Review it and guide my next steps.`,
      attachmentBlock,
    ]
      .filter(Boolean)
      .join('\n\n');
    await sendChatMessage(id, combined);
  };

  const maxPorts = Math.max(def.inputs.length, def.outputs.length);

  return (
    <div
      data-node-id={id}
      data-node-type="chatArchitect"
      data-node-active={isBusy || data.status === 'running' ? 'true' : 'false'}
      onMouseMove={(e) => {
        const ds = document.documentElement.dataset;
        if (ds.reactiveMode === 'none' || ds.perfMode === 'ultra-fast') return;
        // mid-drag, gradient coords are pure repaint cost: the card must trail nothing
        if (e.currentTarget.closest('.react-flow__node.dragging')) return;
        const r = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty('--mx', `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
        e.currentTarget.style.setProperty('--my', `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
      }}
      onDragOver={handleChatDragOver}
      onDragLeave={handleChatDragLeave}
      onDrop={handleChatDrop}
      className={`gr-card-sculpt relative flex h-[760px] w-[440px] flex-col rounded-xl border bg-slate-900 shadow-[0_22px_54px_rgba(0,0,0,0.68),0_0_28px_rgba(56,189,248,0.14)] ${
        isDraggingFile
          ? 'border-emerald-400 ring-2 ring-emerald-400/70'
          : selected
          ? 'border-sky-400 ring-2 ring-sky-400/70'
          : 'border-sky-500/60 hover:border-sky-400/85'
      }`}
    >
      {isDraggingFile && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center rounded-xl border-2 border-dashed border-emerald-400 bg-slate-950/85 text-center">
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/70 px-5 py-3 text-xs font-semibold text-emerald-200">
            Drop file to attach to AI Chat Architect
          </div>
        </div>
      )}
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 overflow-hidden rounded-t-xl border-b border-slate-800 bg-gradient-to-r from-sky-950/90 to-indigo-950/80 px-3.5 py-2.5">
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
            className="nodrag hit-pad inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900/80 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800"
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
            className="nodrag hit-pad rounded-md p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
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
                      className={getPortHandleClass(inp.type)}
                      style={{
                        background: PORT_COLORS[inp.type].hex,
                        boxShadow: `0 0 10px ${PORT_COLORS[inp.type].hex}aa`,
                        left: -6,
                      }}
                    />
                    <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.2 font-semibold ${PORT_COLORS[inp.type].tailwind}`}>
                      <span className="opacity-80 text-[8px]">{getPortSigil(inp.type)}</span>
                      {inp.label}
                    </span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {out && (
                  <>
                    <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.2 font-semibold ${PORT_COLORS[out.type].tailwind}`}>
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
              ) : activeProvider === 'nous-portal' || activeProvider === 'ollama' || activeProvider === 'magnitude' ? (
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

      {/* Linked AI-to-AI Conversation Bar (appears ONLY when wired to another Chat Architect node) */}
      {activePeerChat && (
        <div className="nodrag shrink-0 flex flex-wrap items-center justify-between gap-1.5 border-b border-violet-500/30 bg-violet-950/35 px-3 py-1.5 text-[10px]">
          <div className="flex items-center gap-1.5 min-w-0">
            <Bot className="h-3 w-3 shrink-0 text-violet-300" />
            <span className="font-semibold text-violet-200">Linked Chat:</span>
            {linkedPeerChats.length > 1 ? (
              <select
                value={activePeerChat.id}
                onChange={(e) => setSelectedPeerChatId(e.target.value)}
                className="max-w-[140px] truncate rounded border border-violet-500/40 bg-slate-900 px-1.5 py-0.5 text-[10px] text-violet-100"
              >
                {linkedPeerChats.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.data.title}
                  </option>
                ))}
              </select>
            ) : (
              <span className="truncate font-medium text-violet-100">{activePeerChat.data.title}</span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={isBusy || isAnyLinkedPeerBusy}
              onClick={() => void relayChatToPeer(id, activePeerChat.id, 1)}
              title={`Send this chat's latest reply to ${activePeerChat.data.title}`}
              className="rounded border border-violet-500/45 bg-violet-500/20 px-1.5 py-0.5 font-medium text-violet-100 hover:bg-violet-500/35 disabled:opacity-40"
            >
              Relay 1x
            </button>
            <button
              type="button"
              disabled={isBusy || isAnyLinkedPeerBusy}
              onClick={() => void relayChatToPeer(id, activePeerChat.id, 2)}
              title="Run a 2-turn back-and-forth exchange between these two AI Chat windows"
              className="rounded border border-sky-500/45 bg-sky-500/20 px-1.5 py-0.5 font-medium text-sky-100 hover:bg-sky-500/35 disabled:opacity-40"
            >
              Converse 2x
            </button>
            <button
              type="button"
              disabled={isBusy || isAnyLinkedPeerBusy}
              onClick={() => void relayChatToPeer(id, activePeerChat.id, 4)}
              title="Run a 4-turn live debate between these two AI Chat windows"
              className="rounded border border-emerald-500/45 bg-emerald-500/20 px-1.5 py-0.5 font-medium text-emerald-100 hover:bg-emerald-500/35 disabled:opacity-40"
            >
              Debate 4x
            </button>
          </div>
        </div>
      )}

      {/* Conversation Thread (fills all remaining fixed height, auto-scrolls while streaming) */}
      <div
        ref={scrollRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
          autoScrollRef.current = distFromBottom < 48;
        }}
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

            {/* Randomised starter prompt boxes ONLY on the initial welcome message; subsequent turns require typed answers */}
            {msg.id.startsWith('welcome_') && msg.nextSteps && msg.nextSteps.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5 border-t border-slate-800 pt-2">
                {msg.nextSteps.map((starter, sIdx) => (
                  <button
                    key={sIdx}
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleSend(starter)}
                    className="inline-flex items-center gap-1 rounded-md border border-indigo-500/35 bg-indigo-500/15 px-2 py-1 text-left text-[10px] font-medium text-indigo-200 transition-colors hover:bg-indigo-500/25 disabled:opacity-40"
                  >
                    <span>{starter}</span>
                  </button>
                ))}
              </div>
            )}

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

      {/* Composer with Attachment Chips & Drag/Drop Upload */}
      <div className="nodrag nowheel shrink-0 space-y-2 rounded-b-xl border-t border-slate-800 bg-slate-900 p-2.5">
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {attachments.map((att) => (
              <span
                key={att.id}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-200"
              >
                <FileText className="h-3 w-3 shrink-0" />
                <span className="max-w-[160px] truncate">{att.filename}</span>
                <span className="text-emerald-300/75">({att.wordCount}w)</span>
                <button
                  type="button"
                  onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                  className="ml-0.5 rounded p-0.5 hover:bg-emerald-500/20"
                  aria-label={`Remove ${att.filename}`}
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            ))}
          </div>
        )}

        {isDictating && (
          <div className="flex items-center justify-between gap-2 rounded-md border border-rose-500/35 bg-rose-950/40 px-2 py-1 text-[10px] text-rose-200">
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400 animate-ping" />
              <span className="truncate italic">
                {livePartial || 'TinyASR listening offline...'}
              </span>
            </span>
          </div>
        )}

        <div className="flex items-end gap-2">
          <button
            type="button"
            disabled={isBusy}
            onClick={() =>
              void pickStudioFile(
                {
                  title: 'Attach File to Chat Architect',
                  extensions: ['md', 'txt', 'docx', 'pdf', 'fountain', 'xlsx', 'csv', 'json'],
                },
                attachInputRef.current,
                (file) => void attachFiles([file])
              )
            }
            title="Attach .md, .docx, .pdf, .txt, .xlsx, .csv, or .json file (or drag & drop onto chat)"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-950 text-slate-300 hover:border-sky-500/50 hover:text-sky-300 disabled:opacity-40"
          >
            <Paperclip className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={isBusy || (dictateBusy && !isDictating)}
            onClick={() => void handleToggleChatDictation()}
            title={
              isDictating
                ? 'Stop offline voice dictation'
                : 'Dictate prompt offline via TinyASR WebAssembly'
            }
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors disabled:opacity-40 ${
              isDictating
                ? 'border-rose-400 bg-rose-500/25 text-rose-200 animate-pulse'
                : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-rose-500/50 hover:text-rose-300'
            }`}
          >
            {dictateBusy && !isDictating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isDictating ? (
              <MicOff className="h-4 w-4" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </button>
          <input
            ref={attachInputRef}
            type="file"
            multiple
            accept=".md,.markdown,.txt,.fountain,.docx,.pdf,.xlsx,.csv,.json"
            className="hidden"
            onChange={(e) => {
              const files = e.target.files ? Array.from(e.target.files) : [];
              if (files.length > 0) void attachFiles(files);
              e.target.value = '';
            }}
          />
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
            placeholder="Write your reply..."
            className="flex-1 resize-none rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
          />
          <button
            type="button"
            disabled={isBusy || (!draftInput.trim() && attachments.length === 0)}
            onClick={() => void handleSend()}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-lg bg-sky-500 px-3 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
            Send
          </button>
        </div>
      </div>
    </div>
  );
}
