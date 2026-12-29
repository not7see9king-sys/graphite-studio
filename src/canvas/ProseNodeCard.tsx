import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import {
  AlertTriangle,
  BookmarkPlus,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Cpu,
  Database,
  Download,
  FileAudio,
  FilePlus2,
  GitCompare,
  Globe,
  Lightbulb,
  Loader2,
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Pause,
  Pin,
  Play,
  Plus,
  Ruler,
  ShieldAlert,
  Square,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { getPlatformAdapter, pickStudioFile } from '@/adapters';
import type { AIProviderId } from '@/adapters/types';
import {
  encryptWorkRecordToUser,
  formatTimerClock,
  incrementInvoiceNumber,
  loadInvoiceProfile,
  saveInvoiceProfile,
  saveShiftLimitMinutes,
} from '@/engine/billingEngine';
import { toIsoDate } from '@/engine/calendarEngine';
import { buildEpubBytes } from '@/engine/epubExporter';
import { buildDocxBytes } from '@/engine/docxExporter';
import { extractDocumentFromFile } from '@/engine/documentImporter';
import { buildXlsxBytes, extractCsvFromXlsxBytes } from '@/engine/xlsxExporter';
import { PROVIDER_DEFAULTS } from '@/engine/modelRouter';
import { PORT_COLORS } from '@/engine/portRules';
import {
  joinTranscriptSegments,
  startLiveDictation,
  transcribeAudioFile,
  type TinyAsrLiveSession,
} from '@/engine/tinyAsrClient';
import type { GraphNodeData, NodeModelOverride } from '@/engine/types';
import { BEAT_TEMPLATES } from '@/nodes/beatTemplates';
import { NODE_REGISTRY } from '@/nodes/registry';
import { useStudioStore } from '@/store/useStudioStore';
import { ChatArchitectNodeCard } from './ChatArchitectNodeCard';

export type FlowNodeData = GraphNodeData & Record<string, unknown>;
export type ProseFlowNode = Node<FlowNodeData, 'proseNode'>;

const ACCENT_STYLES: Record<string, { border: string; headerBg: string; badge: string; dot: string }> = {
  emerald: {
    border: 'border-emerald-500/40',
    headerBg: 'bg-emerald-950/60',
    badge: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30',
    dot: 'bg-emerald-400',
  },
  purple: {
    border: 'border-purple-500/40',
    headerBg: 'bg-purple-950/60',
    badge: 'text-purple-300 bg-purple-500/15 border-purple-500/30',
    dot: 'bg-purple-400',
  },
  rose: {
    border: 'border-rose-500/40',
    headerBg: 'bg-rose-950/60',
    badge: 'text-rose-300 bg-rose-500/15 border-rose-500/30',
    dot: 'bg-rose-400',
  },
  amber: {
    border: 'border-amber-500/40',
    headerBg: 'bg-amber-950/60',
    badge: 'text-amber-300 bg-amber-500/15 border-amber-500/30',
    dot: 'bg-amber-400',
  },
  sky: {
    border: 'border-sky-500/40',
    headerBg: 'bg-sky-950/60',
    badge: 'text-sky-300 bg-sky-500/15 border-sky-500/30',
    dot: 'bg-sky-400',
  },
  orange: {
    border: 'border-orange-500/40',
    headerBg: 'bg-orange-950/60',
    badge: 'text-orange-300 bg-orange-500/15 border-orange-500/30',
    dot: 'bg-orange-400',
  },
  slate: {
    border: 'border-slate-500/40',
    headerBg: 'bg-slate-800/80',
    badge: 'text-slate-200 bg-slate-500/20 border-slate-500/40',
    dot: 'bg-slate-300',
  },
};

const STATUS_BADGE: Record<
  NonNullable<GraphNodeData['status']>,
  { label: string; cls: string }
> = {
  idle: { label: 'IDLE', cls: 'bg-slate-800 text-slate-400 border-slate-700' },
  running: { label: 'RUNNING', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
  cached: { label: 'CACHED', cls: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40' },
  done: { label: 'DONE', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
  blocked: { label: 'BLOCKED', cls: 'bg-orange-500/20 text-orange-300 border-orange-500/40' },
  error: { label: 'ERROR', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
};

const PROSE_ZEN_NODES = new Set([
  'manuscriptStudio',
  'importedDraft',
  'officeDoc',
  'emailClient',
  'aiSynthesizer',
  'surgicalRewriter',
  'slopGate',
]);

const WEBHOOK_PRESET_TEMPLATES: Record<string, { url: string; method: string; bodyTemplate: string }> = {
  'ComfyUI Local (127.0.0.1:8188)': {
    url: 'http://127.0.0.1:8188/prompt',
    method: 'POST',
    bodyTemplate:
      '{"prompt":{"3":{"class_type":"KSampler","inputs":{"seed":42,"steps":25,"cfg":7,"sampler_name":"euler","scheduler":"normal","denoise":1,"model":["4",0],"positive":["6",0],"negative":["7",0],"latent_image":["5",0]}},"4":{"class_type":"CheckpointLoaderSimple","inputs":{"ckpt_name":"sd_xl_base_1.0.safetensors"}},"5":{"class_type":"EmptyLatentImage","inputs":{"width":1024,"height":1024,"batch_size":1}},"6":{"class_type":"CLIPTextEncode","inputs":{"text":"{{INPUT}}","clip":["4",1]}},"7":{"class_type":"CLIPTextEncode","inputs":{"text":"blurry, watermark, lowres","clip":["4",1]}},"8":{"class_type":"VAEDecode","inputs":{"samples":["3",0],"vae":["4",2]}},"9":{"class_type":"SaveImage","inputs":{"filename_prefix":"Graphite","images":["8",0]}}}}',
  },
  'Automatic1111 / Forge (127.0.0.1:7860)': {
    url: 'http://127.0.0.1:7860/sdapi/v1/txt2img',
    method: 'POST',
    bodyTemplate: '{"prompt":"{{INPUT}}","negative_prompt":"blurry, watermark, lowres","steps":25,"width":1024,"height":1024}',
  },
  'Discord / Slack Webhook': {
    url: 'https://discord.com/api/webhooks/YOUR_ID/YOUR_TOKEN',
    method: 'POST',
    bodyTemplate: '{"content":"{{INPUT}}"}',
  },
  'n8n / Zapier / Make': {
    url: 'http://127.0.0.1:5678/webhook/graphite',
    method: 'POST',
    bodyTemplate: '{"source":"graphite","payload":"{{INPUT}}"}',
  },
  'Home Assistant / Local REST': {
    url: 'http://127.0.0.1:8123/api/services/notify/persistent_notification',
    method: 'POST',
    bodyTemplate: '{"title":"Graphite Studio","message":"{{INPUT}}"}',
  },
};

function toEmbeddableUrl(raw: string): { embedUrl: string; kind: 'youtube' | 'spotify' | 'web' } {
  const url = raw.trim();
  const ytMatch = url.match(
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/
  );
  if (ytMatch) {
    return { embedUrl: `https://www.youtube.com/embed/${ytMatch[1]}`, kind: 'youtube' };
  }
  const spMatch = url.match(/open\.spotify\.com\/(track|album|playlist|episode|show)\/([A-Za-z0-9]+)/);
  if (spMatch) {
    return { embedUrl: `https://open.spotify.com/embed/${spMatch[1]}/${spMatch[2]}`, kind: 'spotify' };
  }
  return { embedUrl: url, kind: 'web' };
}

export const ProseNodeCard = memo(function ProseNodeCard({ id, data, selected }: NodeProps<ProseFlowNode>) {
  if (data.nodeType === 'chatArchitect') {
    return <ChatArchitectNodeCard id={id} data={data} selected={selected} />;
  }

  const mode = useStudioStore((s) => s.mode);
  const isRunning = useStudioStore((s) => s.isRunning);
  const accountSession = useStudioStore((s) => s.accountSession);
  const updateNodeField = useStudioStore((s) => s.updateNodeField);
  const updateNodeData = useStudioStore((s) => s.updateNodeData);
  const togglePinNode = useStudioStore((s) => s.togglePinNode);
  const removeNode = useStudioStore((s) => s.removeNode);
  const runPipeline = useStudioStore((s) => s.runPipeline);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const extractStateDelta = useStudioStore((s) => s.extractStateDelta);
  const saveAndDetachChapter = useStudioStore((s) => s.saveAndDetachChapter);
  const calendarEvents = useStudioStore((s) => s.calendarEvents);
  const addCalendarEvent = useStudioStore((s) => s.addCalendarEvent);
  const savedMemoryBanks = useStudioStore((s) => s.savedMemoryBanks);
  const absorbIntoMemoryBank = useStudioStore((s) => s.absorbIntoMemoryBank);
  const saveMemoryBankNode = useStudioStore((s) => s.saveMemoryBankNode);
  const loadMemoryBankIntoNode = useStudioStore((s) => s.loadMemoryBankIntoNode);
  const showToast = useStudioStore((s) => s.showToast);

  const [collapsed, setCollapsed] = useState(false);
  const [tipOpen, setTipOpen] = useState(true);
  const [modelOpen, setModelOpen] = useState(Boolean(data.modelOverride?.enabled));
  const [outputExpanded, setOutputExpanded] = useState(false);
  const [calMonthOffset, setCalMonthOffset] = useState(0);
  const [calSelectedDate, setCalSelectedDate] = useState(() => toIsoDate(new Date()));
  const [calQuickTitle, setCalQuickTitle] = useState('');
  const [invoiceFormatConfirmed, setInvoiceFormatConfirmed] = useState(() => loadInvoiceProfile().formatConfirmed);
  const [meetingDictating, setMeetingDictating] = useState(false);
  const [meetingAudioBusy, setMeetingAudioBusy] = useState(false);
  const [meetingLivePartial, setMeetingLivePartial] = useState('');
  const meetingDictationRef = useRef<TinyAsrLiveSession | null>(null);
  const meetingAudioInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const draftFileInputRef = useRef<HTMLInputElement | null>(null);
  const sheetFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      void meetingDictationRef.current?.stop().catch(() => {});
      meetingDictationRef.current = null;
    };
  }, []);

  // Work & Billable Timer state (stored on node fields so off-screen monitor & persistence stay synced)
  const timerState = String(data.fields.timerState || 'idle') as 'idle' | 'running' | 'paused' | 'locked';
  const elapsedSeconds = Math.max(0, Number(data.fields.elapsedSeconds || 0));
  const shiftLimitMinutes = Math.max(15, Number(data.fields.shiftLimitMinutes || 480));
  const shiftLimitSeconds = shiftLimitMinutes * 60;
  const isTimerRunning = data.nodeType === 'workTracker' && timerState === 'running';
  const isTimerLocked = data.nodeType === 'workTracker' && timerState === 'locked';

  const stopAndLockWorkTimer = useCallback(
    async (finalSeconds: number, hitShiftCap = false) => {
      const cappedSeconds = Math.min(finalSeconds, shiftLimitSeconds);
      const billedMins = Math.min(shiftLimitMinutes, Math.max(1, Math.round(cappedSeconds / 60)));
      const lockedAt = new Date().toISOString();
      const lockedBy = accountSession?.email || 'local-user@graphite.studio';
      const { sealedCiphertext, digestHex } = await encryptWorkRecordToUser(
        {
          version: 1,
          lockedBy,
          lockedAt,
          clientName: String(data.fields.clientName || data.title || 'Client Matter'),
          secondsWorked: cappedSeconds,
          minutesWorked: billedMins,
          pagesReviewed: Math.max(0, Number(data.fields.pagesReviewed || 0)),
          shiftLimitMinutes,
          workSummary: String(data.fields.workSummary || ''),
        },
        lockedBy
      );
      updateNodeField(id, 'timerState', 'locked');
      updateNodeField(id, 'elapsedSeconds', cappedSeconds);
      updateNodeField(id, 'minutesWorked', billedMins);
      updateNodeField(id, 'encryptedSeal', `${digestHex.slice(0, 16)}::${sealedCiphertext}`);
      updateNodeField(id, 'lockedAt', lockedAt);
      updateNodeField(id, 'lockedBy', lockedBy);
      showToast(
        hitShiftCap
          ? `Shift limit (${shiftLimitMinutes}m) reached. Timer permanently locked & encrypted to ${lockedBy}.`
          : `Timer stopped & permanently locked (${formatTimerClock(cappedSeconds)} -> ${billedMins}m). Encrypted to ${lockedBy}.`
      );
    },
    [
      accountSession?.email,
      data.fields.clientName,
      data.fields.pagesReviewed,
      data.fields.workSummary,
      data.title,
      id,
      shiftLimitMinutes,
      shiftLimitSeconds,
      showToast,
      updateNodeField,
    ]
  );

  // 1-second ticking live clock while Work Timer is running; enforces shift ceiling automatically
  useEffect(() => {
    if (!isTimerRunning) return;
    const handle = window.setInterval(() => {
      const stNode = useStudioStore.getState().nodes.find((n) => n.id === id);
      if (!stNode || stNode.data.fields.timerState !== 'running') return;
      const curSec = Math.max(0, Number(stNode.data.fields.elapsedSeconds || 0));
      const limitMin = Math.max(15, Number(stNode.data.fields.shiftLimitMinutes || 480));
      const nextSec = curSec + 1;
      if (nextSec >= limitMin * 60) {
        void stopAndLockWorkTimer(limitMin * 60, true);
      } else {
        updateNodeField(id, 'elapsedSeconds', nextSec);
        if (nextSec % 60 === 0) {
          updateNodeField(id, 'minutesWorked', Math.floor(nextSec / 60));
        }
      }
    }, 1000);
    return () => window.clearInterval(handle);
  }, [id, isTimerRunning, stopAndLockWorkTimer, updateNodeField]);

  const handleNodeFieldChange = (key: string, value: string | number | boolean) => {
    if (data.nodeType === 'workTracker') {
      if (isTimerLocked && (key === 'minutesWorked' || key === 'shiftLimitMinutes')) {
        showToast('This work timer is permanently locked and cannot be altered.');
        return;
      }
      if (key === 'shiftLimitMinutes') {
        const savedCap = saveShiftLimitMinutes(Number(value));
        updateNodeField(id, key, savedCap);
        return;
      }
    }
    if (data.nodeType === 'invoiceNode') {
      if (key === 'issuerName') saveInvoiceProfile({ issuerName: String(value) });
      else if (key === 'currency') saveInvoiceProfile({ currency: String(value) });
      else if (key === 'taxRatePct') saveInvoiceProfile({ taxRatePct: Number(value) });
      else if (key === 'dueDate') saveInvoiceProfile({ dueDate: String(value) });
      else if (key === 'paymentNotes') saveInvoiceProfile({ paymentNotes: String(value) });
    }
    updateNodeField(id, key, value);
  };

  const handleLoadDraftFileIntoNode = (file: File | undefined) => {
    if (!file) return;
    void extractDocumentFromFile(file)
      .then((doc) => {
        updateNodeField(id, 'title', doc.title);
        updateNodeField(id, 'sourceFile', doc.filename);
        updateNodeField(id, 'draftText', doc.content);
        updateNodeData(id, {
          title: `Draft: ${doc.title}`,
          output: doc.content,
          status: 'done',
          metrics: { words: doc.wordCount },
        });
        showToast(`Loaded "${doc.filename}" (${doc.wordCount.toLocaleString()} words).`);
      })
      .catch((err) => {
        showToast(err instanceof Error ? err.message : 'Unable to extract document text.');
      });
  };

  const handleExportMemoryFile = () => {
    const payload = {
      name: String(data.fields.bankName || data.title || 'Memory Bank'),
      rollingSummary: String(data.fields.rollingSummary || ''),
      lockedFacts: String(data.fields.lockedFacts || ''),
      styleDirectives: String(data.fields.styleDirectives || ''),
      openThreads: String(data.fields.openThreads || ''),
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${payload.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.memory.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported "${payload.name}" to JSON file.`);
  };

  const handleImportMemoryFile = (file: File | undefined) => {
    if (!file) return;
    void file.text().then((raw) => {
      try {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        const name = String(parsed.name || parsed.bankName || file.name.replace(/\.json$/i, ''));
        updateNodeField(id, 'bankName', name);
        updateNodeField(id, 'rollingSummary', String(parsed.rollingSummary || ''));
        updateNodeField(id, 'lockedFacts', String(parsed.lockedFacts || ''));
        updateNodeField(id, 'styleDirectives', String(parsed.styleDirectives || ''));
        updateNodeField(id, 'openThreads', String(parsed.openThreads || ''));
        updateNodeData(id, { title: `Memory: ${name}`, status: 'done' });
        showToast(`Loaded memory file "${name}".`);
      } catch {
        showToast('Invalid memory JSON file.');
      }
    });
  };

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

  const handleBeatTemplateApply = (templateId: string) => {
    const tpl = BEAT_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    updateNodeField(id, 'templateName', tpl.name);
    updateNodeField(id, 'beats', tpl.beats);
    showToast(`Applied beat template: ${tpl.name}`);
  };

  const canOpenZen = PROSE_ZEN_NODES.has(data.nodeType);

  return (
    <div
      data-node-id={id}
      data-node-type={data.nodeType}
      data-node-active={statusKey === 'running' ? 'true' : 'false'}
      data-timer-active={isTimerRunning ? 'true' : 'false'}
      onMouseMove={(e) => {
        const ds = document.documentElement.dataset;
        if (ds.reactiveMode === 'none' || ds.perfMode === 'ultra-fast') return;
        const r = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty('--mx', `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
        e.currentTarget.style.setProperty('--my', `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
      }}
      className={`w-[320px] rounded-xl border bg-slate-900 shadow-lg ${
        isTimerRunning
          ? 'border-rose-500 ring-2 ring-rose-500/70'
          : selected
          ? 'ring-2 ring-sky-400/70 border-sky-400/60'
          : accent.border
      }`}
    >
      {/* Header */}
      <div className={`flex items-center justify-between gap-2 rounded-t-xl border-b border-slate-800 px-3 py-2 ${accent.headerBg}`}>
        <div className="flex min-w-0 items-center gap-2">
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${accent.dot}`} />
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-slate-100" title={data.title}>
              {data.title}
            </div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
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
      <div className="flex items-center justify-between border-b border-slate-800/80 bg-slate-950/60 px-2.5 py-1.5">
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
            onClick={() => setCollapsed((v) => !v)}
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
                        style={{
                          background: PORT_COLORS[inp.type].hex,
                          width: 11,
                          height: 11,
                          border: '2px solid #090d16',
                          left: -6,
                        }}
                      />
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${PORT_COLORS[inp.type].tailwind}`}
                        title={`Input (${inp.type})${inp.multiple ? ' - accepts multiple wires' : ''}`}
                      >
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
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${PORT_COLORS[out.type].tailwind}`}
                        title={`Output (${out.type})`}
                      >
                        {out.label}
                      </span>
                      <Handle
                        type="source"
                        position={Position.Right}
                        id={out.id}
                        style={{
                          background: PORT_COLORS[out.type].hex,
                          width: 11,
                          height: 11,
                          border: '2px solid #090d16',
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

      {/* Body Fields */}
      {!collapsed && (
        <div className="nodrag nowheel max-h-[280px] space-y-2.5 overflow-y-auto px-3 py-2.5">
          {/* Beat Template Quick Auto-Fill */}
          {data.nodeType === 'beatSheet' && (
            <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-2">
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                Auto-Fill Beat Template (9 Frameworks)
              </label>
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) handleBeatTemplateApply(e.target.value);
                  e.target.value = '';
                }}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
              >
                <option value="">Choose a structure template...</option>
                {BEAT_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    [{tpl.category}] {tpl.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {def.fields
            .filter((field) => !field.architectOnly || mode === 'architect')
            .map((field) => {
              const rawVal = data.fields[field.key] ?? def.defaultFields[field.key] ?? '';
              if (field.kind === 'checkbox') {
                return (
                  <label key={field.key} className="flex items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={Boolean(rawVal)}
                      onChange={(e) => handleNodeFieldChange(field.key, e.target.checked)}
                      className="rounded border-slate-700 bg-slate-950 text-sky-500"
                    />
                    <span>{field.label}</span>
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
                      value={String(rawVal)}
                      onChange={(e) => {
                        const nextVal = e.target.value;
                        updateNodeField(id, field.key, nextVal);
                        if (data.nodeType === 'universalWebhook' && field.key === 'servicePreset') {
                          const tpl = WEBHOOK_PRESET_TEMPLATES[nextVal];
                          if (tpl) {
                            updateNodeField(id, 'url', tpl.url);
                            updateNodeField(id, 'method', tpl.method);
                            updateNodeField(id, 'bodyTemplate', tpl.bodyTemplate);
                            showToast(`Loaded ${nextVal} endpoint & template.`);
                          }
                        }
                      }}
                      className="w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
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
                      value={String(rawVal)}
                      placeholder={field.placeholder}
                      onChange={(e) => handleNodeFieldChange(field.key, e.target.value)}
                      className="w-full resize-y rounded-md border border-slate-700/90 bg-slate-950 px-2 py-1.5 text-xs leading-relaxed text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                );
              }
              if (field.kind === 'number') {
                return (
                  <div key={field.key}>
                    <label className="mb-1 block text-[11px] font-medium text-slate-400">
                      {field.label}
                    </label>
                    <input
                      type="number"
                      disabled={isTimerLocked && (field.key === 'minutesWorked' || field.key === 'shiftLimitMinutes')}
                      value={Number(rawVal)}
                      onChange={(e) => handleNodeFieldChange(field.key, Number(e.target.value))}
                      className="w-full rounded-md border border-slate-700/90 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none disabled:opacity-55"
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
                    type="text"
                    value={String(rawVal)}
                    placeholder={field.placeholder}
                    onChange={(e) => handleNodeFieldChange(field.key, e.target.value)}
                    className="w-full rounded-md border border-slate-700/90 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none"
                  />
                </div>
              );
            })}
        </div>
      )}

      {/* Embedded Live Web / YouTube / Spotify Player Frame on Web Browser Node */}
      {!collapsed && data.nodeType === 'webBrowser' && Boolean(data.fields.showLivePreview) && String(data.fields.url || '').startsWith('http') && (() => {
        const { embedUrl, kind } = toEmbeddableUrl(String(data.fields.url));
        return (
          <div className="nodrag border-t border-slate-800 bg-slate-950 p-2">
            <div className="mb-1 flex items-center justify-between text-[10px] text-slate-400">
              <span className="uppercase">{kind === 'youtube' ? 'YouTube Player' : kind === 'spotify' ? 'Spotify Embed' : 'Live Web Frame'}</span>
              <span>Sites blocking iframes -&gt; Pop-Out Window</span>
            </div>
            <iframe
              src={embedUrl}
              title={data.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-presentation"
              className={`w-full rounded border border-slate-700 bg-black ${kind === 'spotify' ? 'h-40' : 'h-48'}`}
            />
          </div>
        );
      })()}

      {/* Telemetry & Special Node Metrics */}
      {data.metrics && Object.keys(data.metrics).length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-800/80 bg-slate-950/70 px-3 py-2 text-[10px]">
          {data.nodeType === 'slopGate' && typeof data.metrics.score === 'number' && (
            <>
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold ${
                  data.metrics.passed
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-orange-500/40 bg-orange-500/20 text-orange-300'
                }`}
              >
                <Zap className="h-3 w-3" />
                Prose {String(data.metrics.score)}/100 ({data.metrics.passed ? 'PASS' : 'BLOCKED'})
              </span>
              <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-slate-300">
                {String(data.metrics.violations ?? 0)} flags
              </span>
              {(() => {
                const verdict = String(data.metrics.structureVerdict ?? 'not-declared');
                // Structure is shown as its own chip because it fails for a different reason:
                // clean prose at the wrong length. Collapsing it into the prose score would
                // tell the writer the wrong thing to fix.
                if (verdict === 'not-declared') {
                  return (
                    <span
                      className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-400"
                      title="No form declared - structure abstains rather than guess"
                    >
                      <Ruler className="h-3 w-3" />
                      Structure: no form
                    </span>
                  );
                }
                const ok = Boolean(data.metrics.structurePassed);
                return (
                  <span
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold ${
                      ok
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-rose-500/40 bg-rose-500/20 text-rose-300'
                    }`}
                    title={String(data.metrics.band ?? '')}
                  >
                    <Ruler className="h-3 w-3" />
                    {String(data.metrics.form)} {String(data.metrics.wordCount ?? 0)}w /{' '}
                    {String(data.metrics.band ?? '?')} · {verdict}
                  </span>
                );
              })()}
            </>
          )}

          {data.nodeType === 'voiceDna' && typeof data.metrics.avgSentenceLength === 'number' && (
            <>
              <span className="rounded border border-purple-500/30 bg-purple-500/15 px-1.5 py-0.5 text-purple-200">
                {String(data.metrics.rhythmProfile)}
              </span>
              <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-slate-300">
                Avg {data.metrics.avgSentenceLength}w
              </span>
              <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-slate-300">
                Punch {String(data.metrics.shortPunchPct)}%
              </span>
            </>
          )}

          {data.nodeType === 'manuscriptStudio' && typeof data.metrics.words === 'number' && (
            <>
              <span className="rounded border border-sky-500/30 bg-sky-500/15 px-1.5 py-0.5 font-medium text-sky-200">
                {data.metrics.words} words
              </span>
              <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-slate-300">
                ~{String(data.metrics.readMins ?? 1)} min read
              </span>
            </>
          )}

          {data.nodeType !== 'slopGate' &&
            data.nodeType !== 'voiceDna' &&
            data.nodeType !== 'manuscriptStudio' &&
            Object.entries(data.metrics).map(([k, v]) => (
              <span
                key={k}
                className="rounded border border-slate-700/80 bg-slate-900 px-1.5 py-0.5 text-slate-300"
              >
                {k}: {String(v)}
              </span>
            ))}
        </div>
      )}

      {/* Error Message */}
      {data.errorMessage && (
        <div className="border-t border-rose-500/30 bg-rose-950/50 px-3 py-2 text-[11px] text-rose-200">
          {data.errorMessage}
        </div>
      )}

      {/* Live Output Preview */}
      {data.output && (
        <div className="nodrag nowheel border-t border-slate-800/80 bg-slate-950/90 px-3 py-2">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Output Preview
            </span>
            <button
              type="button"
              onClick={() => setOutputExpanded((v) => !v)}
              className="text-[10px] text-sky-400 hover:text-sky-300"
            >
              {outputExpanded ? 'Compact' : 'Expand'}
            </button>
          </div>
          <pre
            className={`whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-slate-300 overflow-y-auto ${
              outputExpanded ? 'max-h-60' : 'max-h-20'
            }`}
          >
            {data.output}
          </pre>
        </div>
      )}

      {/* Memory Bank Save / Load Controls */}
      {data.nodeType === 'memoryBank' && (
        <div className="nodrag space-y-1.5 rounded-b-xl border-t border-slate-800 bg-slate-950/90 px-3 py-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={statusKey === 'running'}
              onClick={() => void absorbIntoMemoryBank(id)}
              title="Distil connected Chat, Manuscript, and Canon nodes into this Memory Bank"
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-purple-500/40 bg-purple-500/20 px-2 py-1.5 text-[11px] font-medium text-purple-200 hover:bg-purple-500/30 disabled:opacity-40"
            >
              <Database className="h-3.5 w-3.5" />
              Absorb
            </button>
            <button
              type="button"
              onClick={() => saveMemoryBankNode(id)}
              title="Save this Memory Bank into your reusable library"
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              Save
            </button>
            <button
              type="button"
              onClick={handleExportMemoryFile}
              title="Export Memory Bank to a .memory.json file"
              className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-slate-100"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                void pickStudioFile(
                  { title: 'Import Memory Bank (.memory.json)', extensions: ['json'] },
                  fileInputRef.current,
                  (file) => handleImportMemoryFile(file)
                )
              }
              title="Import a .memory.json file into this node"
              className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-slate-100"
            >
              <Upload className="h-3.5 w-3.5" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                handleImportMemoryFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
          <select
            defaultValue=""
            disabled={savedMemoryBanks.length === 0}
            onChange={(e) => {
              if (e.target.value) loadMemoryBankIntoNode(id, e.target.value);
              e.target.value = '';
            }}
            className="w-full rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200 disabled:opacity-60"
          >
            <option value="">
              {savedMemoryBanks.length > 0
                ? `Load saved memory (${savedMemoryBanks.length})...`
                : 'Load saved memory (none saved yet - click Save)'}
            </option>
            {savedMemoryBanks.map((bank) => (
              <option key={bank.id} value={bank.id}>
                {bank.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Contextual Deep-Editor & Connector Footer Actions */}
      {(canOpenZen ||
        data.nodeType === 'surgicalRewriter' ||
        data.nodeType === 'webBrowser' ||
        data.nodeType === 'googleWorkspace' ||
        data.nodeType === 'spreadsheetGrid' ||
        data.nodeType === 'stickyNote' ||
        data.nodeType === 'calendarNode' ||
        data.nodeType === 'workTracker' ||
        data.nodeType === 'invoiceNode' ||
        data.nodeType === 'messagingHub' ||
        data.nodeType === 'epubTypesetter' ||
        data.nodeType === 'kanbanTaskBoard' ||
        data.nodeType === 'meetingMinutesExtractor') && (
        <div className="nodrag flex flex-wrap items-center gap-2 rounded-b-xl border-t border-slate-800 bg-slate-950/80 px-3 py-2">
          {data.nodeType === 'spreadsheetGrid' && (
            <>
              <button
                type="button"
                onClick={() =>
                  void pickStudioFile(
                    { title: 'Load Spreadsheet (.xlsx / .csv)', extensions: ['xlsx', 'csv', 'tsv', 'txt'] },
                    sheetFileInputRef.current,
                    (file) => {
                      void (async () => {
                        try {
                          const csv = /\.xlsx$/i.test(file.name)
                            ? await extractCsvFromXlsxBytes(new Uint8Array(await file.arrayBuffer()))
                            : await file.text();
                          updateNodeField(id, 'sheetName', file.name.replace(/\.[^.]+$/, ''));
                          updateNodeField(id, 'csvData', csv);
                          showToast(`Loaded "${file.name}" into Spreadsheet Ledger.`);
                        } catch (err) {
                          showToast(err instanceof Error ? err.message : 'Unable to read spreadsheet.');
                        }
                      })();
                    }
                  )
                }
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25"
                title="Import Excel .xlsx or .csv file into this ledger"
              >
                <Upload className="h-3.5 w-3.5" />
                Load .xlsx / .csv
              </button>
              <input
                ref={sheetFileInputRef}
                type="file"
                accept=".xlsx,.csv,.tsv,.txt"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void (async () => {
                      try {
                        const csv = /\.xlsx$/i.test(file.name)
                          ? await extractCsvFromXlsxBytes(new Uint8Array(await file.arrayBuffer()))
                          : await file.text();
                        updateNodeField(id, 'sheetName', file.name.replace(/\.[^.]+$/, ''));
                        updateNodeField(id, 'csvData', csv);
                        showToast(`Loaded "${file.name}" into Spreadsheet Ledger.`);
                      } catch (err) {
                        showToast(err instanceof Error ? err.message : 'Unable to read spreadsheet.');
                      }
                    })();
                  }
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => {
                  const sheetName = String(data.fields.sheetName || 'Ledger');
                  const csv = String(data.fields.csvData || '');
                  const bytes = buildXlsxBytes(sheetName, csv);
                  const blob = new Blob([bytes.slice().buffer as ArrayBuffer], {
                    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${sheetName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.xlsx`;
                  a.click();
                  URL.revokeObjectURL(url);
                  showToast(`Exported "${sheetName}.xlsx" with SUM formulas.`);
                }}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-medium text-sky-200 hover:bg-sky-500/25"
                title="Export Excel .xlsx workbook with automatic SUM row"
              >
                <Download className="h-3.5 w-3.5" />
                Export .xlsx
              </button>
            </>
          )}
          {data.nodeType === 'googleWorkspace' && (
            <button
              type="button"
              onClick={() => setActiveModal('engine')}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25"
            >
              <Globe className="h-3.5 w-3.5" />
              Connect Google OAuth
            </button>
          )}
          {data.nodeType === 'webBrowser' && (
            <>
              <button
                type="button"
                disabled={isRunning}
                onClick={() => void runPipeline(id, true)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/20 px-2.5 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/30 disabled:opacity-40"
              >
                <Globe className="h-3.5 w-3.5" />
                Fetch Text
              </button>
              <button
                type="button"
                onClick={() => {
                  const u = String(data.fields.url || '').trim();
                  if (!u.startsWith('http')) {
                    showToast('Enter a valid http:// or https:// URL first.');
                    return;
                  }
                  void getPlatformAdapter().openBrowserWindow(u, data.title);
                }}
                title="Open full native browser window (supports Reddit, Spotify, YouTube, Gmail without iframe blocks)"
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25"
              >
                Pop-Out
              </button>
            </>
          )}
          {(data.nodeType === 'importedDraft' || data.nodeType === 'officeDoc') && (
            <>
              <button
                type="button"
                onClick={() =>
                  void pickStudioFile(
                    {
                      title: 'Load Document (.md, .docx, .txt, .pdf, .fountain)',
                      extensions: ['md', 'markdown', 'docx', 'txt', 'pdf', 'fountain'],
                    },
                    draftFileInputRef.current,
                    (file) => handleLoadDraftFileIntoNode(file)
                  )
                }
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25"
                title="Load .md, .docx, .txt, .pdf, or .fountain file"
              >
                <Upload className="h-3.5 w-3.5" />
                Load
              </button>
              <input
                ref={draftFileInputRef}
                type="file"
                accept=".md,.markdown,.txt,.fountain,.docx,.pdf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (data.nodeType === 'officeDoc' && file) {
                    void extractDocumentFromFile(file).then((doc) => {
                      updateNodeField(id, 'docTitle', doc.title);
                      updateNodeField(id, 'bodyText', doc.content);
                      updateNodeData(id, { title: `Doc: ${doc.title}`, output: doc.content, status: 'done' });
                      showToast(`Loaded "${doc.filename}" into Office Doc node.`);
                    });
                  } else {
                    handleLoadDraftFileIntoNode(file);
                  }
                  e.target.value = '';
                }}
              />
            </>
          )}
          {data.nodeType === 'officeDoc' && (
            <button
              type="button"
              onClick={() => {
                const body = String(data.output || data.fields.bodyText || '');
                const title = String(data.fields.docTitle || data.title || 'document');
                const bytes = buildDocxBytes(title, '', body);
                const blob = new Blob([bytes.slice().buffer as ArrayBuffer], {
                  type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.docx`;
                a.click();
                URL.revokeObjectURL(url);
                showToast(`Exported "${title}.docx".`);
              }}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2 py-1.5 text-[11px] font-medium text-sky-200 hover:bg-sky-500/25"
            >
              <Download className="h-3.5 w-3.5" />
              .docx
            </button>
          )}
          {canOpenZen && (
            <button
              type="button"
              onClick={() => setActiveModal('zen', id)}
              title="Open in Zen Focus Editor"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-500/20 px-2.5 py-1.5 text-xs font-medium text-sky-200 border border-sky-500/35 hover:bg-sky-500/30"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Zen
            </button>
          )}
          {data.nodeType === 'workTracker' && (
            <div className="w-full space-y-2">
              {/* Live Zero-Start Billable Clock + Shift Cap + Encryption Badge */}
              <div
                className={`flex items-center justify-between rounded-lg border px-2.5 py-2 ${
                  isTimerRunning
                    ? 'border-rose-500/70 bg-rose-950/50 text-rose-100'
                    : timerState === 'paused'
                    ? 'border-amber-500/50 bg-amber-950/35 text-amber-100'
                    : isTimerLocked
                    ? 'border-emerald-500/50 bg-emerald-950/35 text-emerald-100'
                    : 'border-slate-700 bg-slate-900 text-slate-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  {isTimerLocked ? (
                    <Lock className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <Clock className={`h-4 w-4 ${isTimerRunning ? 'animate-pulse text-rose-400' : 'text-slate-400'}`} />
                  )}
                  <div>
                    <div className="font-mono text-sm font-bold tabular-nums tracking-wider">
                      {formatTimerClock(elapsedSeconds)}
                    </div>
                    <div className="text-[10px] opacity-80">
                      {isTimerRunning
                        ? `LIVE · Shift cap ${shiftLimitMinutes}m`
                        : timerState === 'paused'
                        ? `PAUSED · Shift cap ${shiftLimitMinutes}m`
                        : isTimerLocked
                        ? `LOCKED & ENCRYPTED (${String(data.fields.lockedBy || 'user')})`
                        : `READY (00:00:00) · Shift cap ${shiftLimitMinutes}m`}
                    </div>
                  </div>
                </div>
                {isTimerLocked && (
                  <span
                    className="rounded border border-emerald-500/40 bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[9px] text-emerald-200"
                    title={String(data.fields.encryptedSeal || '')}
                  >
                    AES-256
                  </span>
                )}
              </div>

              {/* Start / Pause / Resume / Stop & Lock Controls */}
              {!isTimerLocked ? (
                <div className="flex items-center gap-1.5">
                  {timerState === 'idle' && (
                    <button
                      type="button"
                      onClick={() => {
                        updateNodeField(id, 'timerState', 'running');
                        updateNodeField(id, 'elapsedSeconds', 0);
                        showToast('Billable timer started. Node glows red while active.');
                      }}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-rose-500/50 bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/30"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Start Timer
                    </button>
                  )}

                  {timerState === 'running' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          updateNodeField(id, 'timerState', 'paused');
                          showToast(`Timer paused at ${formatTimerClock(elapsedSeconds)}.`);
                        }}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-amber-500/50 bg-amber-500/20 px-2 py-1.5 text-[11px] font-medium text-amber-100 hover:bg-amber-500/30"
                      >
                        <Pause className="h-3.5 w-3.5" />
                        Pause
                      </button>
                      <button
                        type="button"
                        onClick={() => void stopAndLockWorkTimer(elapsedSeconds, false)}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-rose-500/60 bg-rose-600/30 px-2 py-1.5 text-[11px] font-semibold text-rose-100 hover:bg-rose-600/45"
                      >
                        <Square className="h-3 w-3 fill-current" />
                        Stop &amp; Lock
                      </button>
                    </>
                  )}

                  {timerState === 'paused' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          updateNodeField(id, 'timerState', 'running');
                          showToast('Timer resumed.');
                        }}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-emerald-500/50 bg-emerald-500/20 px-2 py-1.5 text-[11px] font-semibold text-emerald-100 hover:bg-emerald-500/30"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        Resume
                      </button>
                      <button
                        type="button"
                        onClick={() => void stopAndLockWorkTimer(elapsedSeconds, false)}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-rose-500/60 bg-rose-600/30 px-2 py-1.5 text-[11px] font-semibold text-rose-100 hover:bg-rose-600/45"
                      >
                        <Lock className="h-3 w-3" />
                        Stop &amp; Lock
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const record = {
                        clientName: String(data.fields.clientName || data.title || 'Client Matter'),
                        lockedBy: String(data.fields.lockedBy || 'local-user'),
                        lockedAt: String(data.fields.lockedAt || new Date().toISOString()),
                        elapsedSeconds,
                        minutesWorked: Number(data.fields.minutesWorked || 0),
                        pagesReviewed: Number(data.fields.pagesReviewed || 0),
                        shiftLimitMinutes,
                        workSummary: String(data.fields.workSummary || ''),
                        encryptedSeal: String(data.fields.encryptedSeal || ''),
                      };
                      const blob = new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `sealed-time-entry-${Date.now()}.json`;
                      a.click();
                      URL.revokeObjectURL(url);
                      showToast('Exported encrypted work record (.json).');
                    }}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export Sealed Record
                  </button>
                </div>
              )}

              {/* Push to Calendar */}
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  const mins = Math.max(1, Number(data.fields.minutesWorked || Math.round(elapsedSeconds / 60)));
                  const pages = Math.max(0, Number(data.fields.pagesReviewed || 0));
                  const rate = Math.max(0, Number(data.fields.hourlyRate || 0));
                  const hrs = Math.ceil(mins / 6) / 10;
                  const curr = String(data.fields.currency || '$');
                  const client = String(data.fields.clientName || data.title || 'Client Matter');
                  const summary = String(data.fields.workSummary || 'Billable work session').trim();
                  const endStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
                  const startDate = new Date(now.getTime() - mins * 60000);
                  const startStr = `${String(startDate.getHours()).padStart(2, '0')}:${String(startDate.getMinutes()).padStart(2, '0')}`;
                  addCalendarEvent({
                    title: `[Billable ${hrs.toFixed(1)}h] ${client}`,
                    date: toIsoDate(now),
                    startTime: startStr,
                    endTime: endStr,
                    category: 'writing',
                    notes: `${summary} | ${mins} min (${hrs.toFixed(1)}h @ ${curr}${rate}/hr), ${pages} page(s).${
                      data.fields.encryptedSeal ? ` | Seal: ${String(data.fields.encryptedSeal).slice(0, 16)}` : ''
                    }`,
                    source: 'local',
                  });
                }}
                title="Upload logged work time, pages, and summary directly to the Studio Calendar"
                className="flex w-full items-center justify-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-medium text-sky-200 hover:bg-sky-500/25"
              >
                <Calendar className="h-3.5 w-3.5" />
                Push to Calendar
              </button>
            </div>
          )}
          {data.nodeType === 'invoiceNode' && (
            <div className="w-full space-y-2">
              {/* Persistent Firm Profile + Auto-Incrementing Invoice Number Controls */}
              <div className="flex items-center justify-between gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-2 py-1.5 text-[10px]">
                <span className="truncate text-slate-300">
                  {invoiceFormatConfirmed ? 'Format locked (auto-increments)' : 'Firm saved · Confirm # format'}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  {!invoiceFormatConfirmed ? (
                    <button
                      type="button"
                      onClick={() => {
                        const curNum = String(data.fields.invoiceNumber || 'INV-2026-001');
                        const nextSeq = incrementInvoiceNumber(curNum);
                        saveInvoiceProfile({
                          issuerName: String(data.fields.issuerName || ''),
                          currency: String(data.fields.currency || '$'),
                          taxRatePct: Number(data.fields.taxRatePct || 0),
                          dueDate: String(data.fields.dueDate || 'Net 15'),
                          paymentNotes: String(data.fields.paymentNotes || ''),
                          invoiceFormat: nextSeq,
                          formatConfirmed: true,
                        });
                        setInvoiceFormatConfirmed(true);
                        showToast(`Confirmed invoice format "${curNum}". Next invoice will auto-assign "${nextSeq}".`);
                      }}
                      className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-1.5 py-0.5 font-semibold text-emerald-200 hover:bg-emerald-500/30"
                    >
                      <Check className="h-3 w-3" />
                      Confirm Format
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const curNum = String(data.fields.invoiceNumber || 'INV-2026-001');
                        const nextSeq = incrementInvoiceNumber(curNum);
                        updateNodeField(id, 'invoiceNumber', nextSeq);
                        saveInvoiceProfile({ invoiceFormat: incrementInvoiceNumber(nextSeq), formatConfirmed: true });
                        showToast(`Advanced invoice number to ${nextSeq}.`);
                      }}
                      className="inline-flex items-center gap-1 rounded bg-sky-500/20 px-1.5 py-0.5 font-semibold text-sky-200 hover:bg-sky-500/30"
                    >
                      Next #
                    </button>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const body = String(data.output || 'Run this node to generate the itemized invoice first.');
                    const invNum = String(data.fields.invoiceNumber || 'INV-001');
                    const bytes = buildDocxBytes(`Invoice ${invNum}`, String(data.fields.issuerName || ''), body);
                    const blob = new Blob([bytes.slice().buffer as ArrayBuffer], {
                      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                    });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${invNum.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.docx`;
                    a.click();
                    URL.revokeObjectURL(url);
                    showToast(`Exported Invoice "${invNum}.docx".`);
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export .docx
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const body = String(data.output || 'Run this node to generate the itemized invoice first.');
                    const invNum = String(data.fields.invoiceNumber || 'INV-001');
                    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${invNum}</title><style>body{font-family:system-ui,sans-serif;max-width:760px;margin:40px auto;padding:0 24px;color:#111;line-height:1.6}pre{white-space:pre-wrap;font-family:inherit}</style></head><body><pre>${body.replace(/</g, '&lt;')}</pre></body></html>`;
                    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${invNum.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.html`;
                    a.click();
                    URL.revokeObjectURL(url);
                    showToast(`Exported printable invoice "${invNum}.html" (open & Print to PDF).`);
                  }}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-medium text-sky-200 hover:bg-sky-500/25"
                >
                  <Download className="h-3.5 w-3.5" />
                  Print HTML
                </button>
              </div>
            </div>
          )}
          {data.nodeType === 'messagingHub' && (
            <button
              type="button"
              disabled={isRunning}
              onClick={() => void runPipeline(id, true)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/20 px-2.5 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/30 disabled:opacity-40"
            >
              <Zap className="h-3.5 w-3.5" />
              {data.fields.dryRun ? 'Preview Message' : 'Send Message'}
            </button>
          )}
          {data.nodeType === 'surgicalRewriter' && (
            <button
              type="button"
              onClick={() => setActiveModal('diff', id)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500/20 px-2.5 py-1.5 text-xs font-medium text-emerald-200 border border-emerald-500/35 hover:bg-emerald-500/30"
            >
              <GitCompare className="h-3.5 w-3.5" />
              View Diff
            </button>
          )}
          {data.nodeType === 'stickyNote' && (
            <button
              type="button"
              onClick={() => setActiveModal('noteFullscreen', id)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/25"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Full Screen Note
            </button>
          )}
          {data.nodeType === 'calendarNode' && (
            <div className="w-full space-y-2">
              {(() => {
                const now = new Date();
                const viewDate = new Date(now.getFullYear(), now.getMonth() + calMonthOffset, 1);
                const y = viewDate.getFullYear();
                const m = viewDate.getMonth();
                const firstOffset = (viewDate.getDay() + 6) % 7;
                const daysInMonth = new Date(y, m + 1, 0).getDate();
                const todayIso = toIsoDate(now);
                const monthTitle = viewDate.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
                const dayEvs = calendarEvents.filter((e) => e.date === calSelectedDate);
                return (
                  <div className="nodrag rounded-lg border border-slate-800 bg-slate-950/80 p-2">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-sky-200">{monthTitle}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setCalMonthOffset((v) => v - 1)}
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCalMonthOffset(0);
                            setCalSelectedDate(todayIso);
                          }}
                          className="rounded px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800"
                        >
                          Today
                        </button>
                        <button
                          type="button"
                          onClick={() => setCalMonthOffset((v) => v + 1)}
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-7 gap-0.5 text-center text-[9px] text-slate-500">
                      {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                        <div key={i}>{d}</div>
                      ))}
                      {Array.from({ length: firstOffset }).map((_, i) => (
                        <div key={`pad_${i}`} />
                      ))}
                      {Array.from({ length: daysInMonth }).map((_, idx) => {
                        const dayNum = idx + 1;
                        const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                        const hasEv = calendarEvents.some((e) => e.date === iso);
                        const isSel = iso === calSelectedDate;
                        const isTod = iso === todayIso;
                        return (
                          <button
                            key={iso}
                            type="button"
                            onClick={() => setCalSelectedDate(iso)}
                            className={`relative rounded py-0.5 text-[10px] ${
                              isSel
                                ? 'bg-sky-500 font-bold text-slate-950'
                                : isTod
                                ? 'border border-emerald-400/70 text-emerald-300'
                                : 'text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            {dayNum}
                            {hasEv && (
                              <span className="absolute bottom-0 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-amber-400" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-2 border-t border-slate-800 pt-1.5">
                      <div className="text-[10px] font-medium text-slate-400">
                        {calSelectedDate} · {dayEvs.length} event(s)
                      </div>
                      {dayEvs.slice(0, 3).map((ev) => (
                        <div key={ev.id} className="mt-0.5 truncate text-[10px] text-slate-200">
                          • {ev.startTime ? `${ev.startTime} ` : ''}{ev.title}
                        </div>
                      ))}
                      <div className="mt-1.5 flex items-center gap-1">
                        <input
                          type="text"
                          value={calQuickTitle}
                          onChange={(e) => setCalQuickTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && calQuickTitle.trim()) {
                              addCalendarEvent({
                                title: calQuickTitle.trim(),
                                date: calSelectedDate,
                                category: 'writing',
                                source: 'local',
                              });
                              setCalQuickTitle('');
                            }
                          }}
                          placeholder="Quick add event..."
                          className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-[10px] text-slate-100 placeholder:text-slate-500"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!calQuickTitle.trim()) return;
                            addCalendarEvent({
                              title: calQuickTitle.trim(),
                              date: calSelectedDate,
                              category: 'writing',
                              source: 'local',
                            });
                            setCalQuickTitle('');
                          }}
                          className="rounded bg-sky-500/20 px-1.5 py-1 text-[10px] font-medium text-sky-200 hover:bg-sky-500/30"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}
              <button
                type="button"
                onClick={() => setActiveModal('calendar')}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/25"
              >
                <Calendar className="h-3.5 w-3.5" />
                Full Calendar &amp; Sync (.ics)
              </button>
            </div>
          )}
          {data.nodeType === 'epubTypesetter' && (
            <button
              type="button"
              onClick={() => {
                void (async () => {
                  const title = String(data.fields.bookTitle || data.title || 'Untitled Book').trim();
                  const author = String(data.fields.author || 'Author').trim();
                  const manual = String(data.fields.manualManuscript || '').trim();
                  const st = useStudioStore.getState();
                  const incomingProse = st.edges
                    .filter((e) => e.target === id && e.targetHandle === 'in-prose')
                    .map((e) => st.nodes.find((n) => n.id === e.source)?.data.output ?? '')
                    .filter(Boolean)
                    .join('\n\n');
                  const manuscript = [incomingProse, manual].filter(Boolean).join('\n\n') || data.output || '';
                  const built = buildEpubBytes({
                    title,
                    subtitle: String(data.fields.subtitle || ''),
                    author,
                    language: String(data.fields.language || 'en'),
                    isbn: String(data.fields.isbn || ''),
                    manuscript,
                  });
                  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'book';
                  const saved = await getPlatformAdapter().saveExportFile({
                    defaultFileName: `${slug}.epub`,
                    content: built.bytes,
                    mimeType: 'application/epub+zip',
                    extensions: ['epub'],
                    filterLabel: 'EPUB 3 E-Book (.epub)',
                  });
                  if (saved) showToast(`Exported EPUB 3 (${built.chapters.length} chapters) to ${saved}.`);
                })();
              }}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-emerald-500/45 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25"
            >
              <Download className="h-3.5 w-3.5" />
              Export KDP .epub
            </button>
          )}
          {data.nodeType === 'kanbanTaskBoard' && (
            <button
              type="button"
              onClick={() => {
                try {
                  const events = JSON.parse(data.secondaryOutput || '[]') as Array<{
                    title: string;
                    date: string;
                    notes?: string;
                  }>;
                  if (!Array.isArray(events) || events.length === 0) {
                    showToast('Run the Kanban node first to generate open task deadlines.');
                    return;
                  }
                  for (const ev of events) {
                    addCalendarEvent({
                      title: ev.title,
                      date: ev.date,
                      category: 'deadline',
                      notes: ev.notes,
                      source: 'local',
                    });
                  }
                  showToast(`Pushed ${events.length} open task deadline(s) to Studio Calendar.`);
                } catch {
                  showToast('Run the Kanban node first to generate task deadlines.');
                }
              }}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-sky-500/45 bg-sky-500/15 px-2.5 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/25"
            >
              <Calendar className="h-3.5 w-3.5" />
              Push Deadlines to Calendar
            </button>
          )}
          {data.nodeType === 'meetingMinutesExtractor' && (
            <div className="w-full space-y-1.5">
              {meetingDictating && (
                <div className="flex items-center gap-1.5 rounded border border-rose-500/35 bg-rose-950/40 px-2 py-1 text-[10px] text-rose-200">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400 animate-ping" />
                  <span className="truncate italic">
                    {meetingLivePartial || 'TinyASR recording meeting audio offline...'}
                  </span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={meetingAudioBusy && !meetingDictating}
                  onClick={() => {
                    void (async () => {
                      if (meetingDictating || meetingDictationRef.current?.isActive()) {
                        setMeetingAudioBusy(true);
                        try {
                          await meetingDictationRef.current?.stop();
                        } finally {
                          meetingDictationRef.current = null;
                          setMeetingDictating(false);
                          setMeetingAudioBusy(false);
                          setMeetingLivePartial('');
                        }
                        return;
                      }
                      setMeetingAudioBusy(true);
                      try {
                        const session = await startLiveDictation({
                          lang: 'en',
                          onStatus: (msg) => showToast(msg),
                          onPartial: (partial) => setMeetingLivePartial(partial),
                          onCommit: (committed) => {
                            const curr = String(
                              useStudioStore.getState().nodes.find((n) => n.id === id)?.data.fields
                                .rawTranscript || ''
                            );
                            updateNodeField(id, 'rawTranscript', joinTranscriptSegments(curr, committed));
                          },
                          onError: (err) => {
                            showToast(`TinyASR: ${err}`);
                            setMeetingDictating(false);
                            setMeetingLivePartial('');
                          },
                        });
                        meetingDictationRef.current = session;
                        setMeetingDictating(true);
                      } catch (err) {
                        showToast(err instanceof Error ? err.message : 'Unable to start offline dictation.');
                        setMeetingDictating(false);
                      } finally {
                        setMeetingAudioBusy(false);
                      }
                    })();
                  }}
                  className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium ${
                    meetingDictating
                      ? 'border-rose-400 bg-rose-500/25 text-rose-100 animate-pulse'
                      : 'border-rose-500/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                  } disabled:opacity-40`}
                  title="Dictate live meeting notes offline via TinyASR WASM"
                >
                  {meetingAudioBusy && !meetingDictating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : meetingDictating ? (
                    <MicOff className="h-3.5 w-3.5" />
                  ) : (
                    <Mic className="h-3.5 w-3.5" />
                  )}
                  {meetingDictating ? 'Stop Mic' : 'Dictate'}
                </button>
                <button
                  type="button"
                  disabled={meetingAudioBusy || meetingDictating}
                  onClick={() =>
                    void pickStudioFile(
                      {
                        title: 'Transcribe Meeting Recording Offline (TinyASR)',
                        extensions: ['wav', 'mp3', 'm4a', 'ogg', 'webm', 'flac'],
                      },
                      meetingAudioInputRef.current,
                      (file) => {
                        void (async () => {
                          setMeetingAudioBusy(true);
                          try {
                            const res = await transcribeAudioFile(file, {
                              lang: 'en',
                              onStatus: (msg) => showToast(msg),
                            });
                            if (!res.text) {
                              showToast(`No speech detected in "${file.name}".`);
                              return;
                            }
                            const curr = String(
                              useStudioStore.getState().nodes.find((n) => n.id === id)?.data.fields
                                .rawTranscript || ''
                            );
                            const next = curr.trim() ? `${curr.trimEnd()}\n\n${res.text}` : res.text;
                            updateNodeField(id, 'rawTranscript', next);
                            const speed = res.rtf > 0 ? `${(1 / res.rtf).toFixed(1)}x realtime` : 'offline';
                            showToast(`Transcribed "${file.name}" (${speed} via TinyASR).`);
                          } catch (err) {
                            showToast(
                              err instanceof Error ? err.message : `Failed to transcribe "${file.name}".`
                            );
                          } finally {
                            setMeetingAudioBusy(false);
                          }
                        })();
                      }
                    )
                  }
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2 py-1.5 text-[11px] font-medium text-sky-200 hover:bg-sky-500/25 disabled:opacity-40"
                  title="Transcribe .wav, .mp3, .m4a, .ogg, .webm, or .flac recording offline via TinyASR"
                >
                  <FileAudio className="h-3.5 w-3.5" />
                  Transcribe Audio
                </button>
                <input
                  ref={meetingAudioInputRef}
                  type="file"
                  accept=".wav,.mp3,.m4a,.ogg,.webm,.flac,audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      void (async () => {
                        setMeetingAudioBusy(true);
                        try {
                          const res = await transcribeAudioFile(file, {
                            lang: 'en',
                            onStatus: (msg) => showToast(msg),
                          });
                          if (!res.text) {
                            showToast(`No speech detected in "${file.name}".`);
                            return;
                          }
                          const curr = String(
                            useStudioStore.getState().nodes.find((n) => n.id === id)?.data.fields
                              .rawTranscript || ''
                          );
                          const next = curr.trim() ? `${curr.trimEnd()}\n\n${res.text}` : res.text;
                          updateNodeField(id, 'rawTranscript', next);
                          const speed = res.rtf > 0 ? `${(1 / res.rtf).toFixed(1)}x realtime` : 'offline';
                          showToast(`Transcribed "${file.name}" (${speed} via TinyASR).`);
                        } catch (err) {
                          showToast(
                            err instanceof Error ? err.message : `Failed to transcribe "${file.name}".`
                          );
                        } finally {
                          setMeetingAudioBusy(false);
                        }
                      })();
                    }
                    e.target.value = '';
                  }}
                />
              </div>
            </div>
          )}
          {data.nodeType === 'manuscriptStudio' && (
            <>
              <button
                type="button"
                onClick={() => saveAndDetachChapter(id)}
                title="Freeze & pin this chapter, detach incoming Prose wires, and spawn a fresh Manuscript node wired for the next chapter"
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-1.5 text-[11px] font-medium text-emerald-200 border border-emerald-500/35 hover:bg-emerald-500/25"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                Save &amp; Next
              </button>
              <button
                type="button"
                onClick={() => void extractStateDelta(id)}
                title="Extract injuries, inventory, and secrets into Timeline & State Delta node"
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-amber-500/15 px-2 py-1.5 text-[11px] font-medium text-amber-200 border border-amber-500/35 hover:bg-amber-500/25"
              >
                <Clock className="h-3.5 w-3.5" />
                State Delta
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
});
