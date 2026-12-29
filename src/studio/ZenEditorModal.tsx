import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Check,
  Clock,
  Download,
  Eye,
  FileAudio,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Pause,
  Play,
  Printer,
  RotateCcw,
  Save,
  Sparkles,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getPlatformAdapter, pickStudioFile } from '@/adapters';
import type { VoiceStudioStatus } from '@/adapters/types';
import { analyzeCraftDiagnostics, normalizeManuscriptText } from '@/engine/craftDiagnostics';
import {
  joinTranscriptSegments,
  startLiveDictation,
  transcribeAudioFile,
  type TinyAsrLiveSession,
} from '@/engine/tinyAsrClient';
import {
  formatVoiceLabel,
  loadVoiceStudioSettings,
  probeVoiceStudio,
  readAloudSmart,
  saveVoiceStudioSettings,
  stopReadAloudSmart,
} from '@/engine/voiceStudioClient';
import { computeWordDiff } from '@/engine/diffEngine';
import { buildDocxBytes, buildPrintableHtml } from '@/engine/docxExporter';
import { exportFountain, exportMarkdown, exportPlainText } from '@/engine/exporters';
import { runInlinePolish, type InlinePolishAction, type InlinePolishResult } from '@/engine/inlinePolish';
import { stripLockMarkers } from '@/engine/lockGuard';
import { resolveModelConfig } from '@/engine/modelRouter';
import { runSlopGate } from '@/engine/slopGate';
import { countWords, splitSentences } from '@/engine/voiceDnaAnalyzer';
import { useStudioStore } from '@/store/useStudioStore';

const SPRINT_SECONDS = 15 * 60;

const XRAY_PATTERNS: Array<{ regex: RegExp; className: string; label: string }> = [
  { regex: /\[\[LOCK\]\][\s\S]*?\[\[\/LOCK\]\]/g, className: 'lock-span', label: 'Human Lock' },
  {
    regex: /\b(?:delve(?:s|d|ing)?|tapestry|testament to|kaleidoscope|symphony of|weight of (?:the )?silence|(?:chill|shiver) (?:ran|went|crept) down (?:his|her|their|my) spine|let out a breath (?:he|she|they|I) didn'?t know|couldn'?t help but|haunting shadows?|eyes widened|unspoken (?:truth|promise|understanding)|danced (?:across|in the|on the)|palpable|resonated)\b/gi,
    className: 'xray-cliche',
    label: 'Cliché',
  },
  {
    regex: /\bit wasn'?t (?:just )?[^.;!?\n]{2,55}[;—–,-]\s*it was\b|\bnot (?:just|merely|only) [^.;!?\n]{2,45},\s*but (?:also )?(?:a |an |the )?|\bless like [^.;!?\n]{2,40},\s*more like\b|\bthe [a-z]+,\s*the [a-z]+,\s*and the [a-z]+\b/gi,
    className: 'xray-crutch',
    label: 'Structural Crutch',
  },
  {
    regex: /\b(?:felt|saw|heard|noticed|realized|seemed|appeared|wondered|knew that|watched as|suddenly|just|somewhat|almost|slightly|quietly|softly|gently|merely|nearly)\b/gi,
    className: 'xray-filter',
    label: 'Filter / Hedge',
  },
  {
    regex: /\b(?!only\b|early\b|family\b|belly\b|daily\b|rally\b|reply\b|supply\b|apply\b|holy\b|ugly\b|jelly\b|folly\b|ally\b|rely\b|silly\b|bully\b)[a-z]{4,}ly\b/gi,
    className: 'xray-adverb',
    label: '-ly Adverb',
  },
];

function renderXRayParagraph(paragraph: string, paraIdx: number): ReactNode {
  if (!paragraph.trim()) return <br key={`br-${paraIdx}`} />;

  interface Span {
    start: number;
    end: number;
    className: string;
    label: string;
  }

  const spans: Span[] = [];
  for (const rule of XRAY_PATTERNS) {
    rule.regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = rule.regex.exec(paragraph)) !== null) {
      if (m[0].length === 0) break;
      spans.push({ start: m.index, end: m.index + m[0].length, className: rule.className, label: rule.label });
    }
  }

  let cursorOffset = 0;
  for (const sent of splitSentences(paragraph)) {
    const pos = paragraph.indexOf(sent, cursorOffset);
    if (pos !== -1) {
      if (countWords(sent) > 26) {
        spans.push({ start: pos, end: pos + sent.length, className: 'xray-long', label: 'Long sentence (>26w)' });
      }
      cursorOffset = pos + sent.length;
    }
  }

  spans.sort((a, b) => a.start - b.start || (a.className === 'xray-long' ? 1 : -1));

  const nonOverlapping: Span[] = [];
  let lastEnd = 0;
  for (const s of spans) {
    if (s.start >= lastEnd) {
      nonOverlapping.push(s);
      lastEnd = s.end;
    }
  }

  const out: ReactNode[] = [];
  let idx = 0;
  nonOverlapping.forEach((s, i) => {
    if (s.start > idx) {
      out.push(<span key={`t-${paraIdx}-${i}`}>{paragraph.slice(idx, s.start)}</span>);
    }
    out.push(
      <span key={`h-${paraIdx}-${i}`} className={s.className} title={s.label}>
        {paragraph.slice(s.start, s.end)}
      </span>
    );
    idx = s.end;
  });
  if (idx < paragraph.length) {
    out.push(<span key={`tail-${paraIdx}`}>{paragraph.slice(idx)}</span>);
  }
  return (
    <p key={`p-${paraIdx}`} className="mb-4 leading-8 text-slate-200">
      {out}
    </p>
  );
}

function triggerPrintPdf(html: string) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  iframe.contentWindow?.focus();
  iframe.contentWindow?.print();
  window.setTimeout(() => {
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
  }, 1500);
}

export function ZenEditorModal() {
  const nodes = useStudioStore((s) => s.nodes);
  const zenTargetNodeId = useStudioStore((s) => s.zenTargetNodeId);
  const projectTitle = useStudioStore((s) => s.projectTitle);
  const projectRoot = useStudioStore((s) => s.projectRoot);
  const activeDocumentPath = useStudioStore((s) => s.activeDocumentPath);
  const engineConfig = useStudioStore((s) => s.engineConfig);
  const getCodexEntries = useStudioStore((s) => s.getCodexEntries);
  const updateNodeData = useStudioStore((s) => s.updateNodeData);
  const updateNodeField = useStudioStore((s) => s.updateNodeField);
  const extractStateDelta = useStudioStore((s) => s.extractStateDelta);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const showToast = useStudioStore((s) => s.showToast);

  const targetNode = useMemo(() => {
    if (zenTargetNodeId) {
      const exact = nodes.find((n) => n.id === zenTargetNodeId);
      if (exact) return exact;
    }
    return (
      nodes.find((n) => n.data.nodeType === 'manuscriptStudio') ??
      nodes.find((n) => n.data.nodeType === 'importedDraft') ??
      nodes.find((n) => n.data.nodeType === 'surgicalRewriter') ??
      nodes.find((n) => n.data.nodeType === 'aiSynthesizer') ??
      nodes[0]
    );
  }, [nodes, zenTargetNodeId]);

  const initialText = useMemo(() => {
    if (!targetNode) return '';
    if (targetNode.data.output) return targetNode.data.output;
    const f = targetNode.data.fields;
    return String(f.draftText || f.manualDraft || f.offlineManualDraft || f.manualText || '');
  }, [targetNode]);

  const [text, setText] = useState(initialText);
  const textRef = useRef(initialText);
  textRef.current = text;
  const [xrayEnabled, setXrayEnabled] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isDictating, setIsDictating] = useState(false);
  const [dictateBusy, setDictateBusy] = useState(false);
  const [livePartial, setLivePartial] = useState('');
  const dictationRef = useRef<TinyAsrLiveSession | null>(null);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const [vsStatus, setVsStatus] = useState<VoiceStudioStatus | null>(null);
  const [selectedVoice, setSelectedVoice] = useState<string>(() => loadVoiceStudioSettings().voice);
  const [zenNotice, setZenNotice] = useState<string | null>(null);
  const [selectedWordCount, setSelectedWordCount] = useState(0);
  const selectionRangeRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });

  // Inline selection polish state
  const [polishBusy, setPolishBusy] = useState(false);
  const [polishProposal, setPolishProposal] = useState<{
    rangeStart: number;
    rangeEnd: number;
    result: InlinePolishResult;
  } | null>(null);

  // 15-minute Word Sprint Timer
  const [sprintRemaining, setSprintRemaining] = useState(SPRINT_SECONDS);
  const [sprintRunning, setSprintRunning] = useState(false);
  const [sprintStartWords, setSprintStartWords] = useState(() => countWords(initialText));

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const notifyZen = (msg: string) => {
    setZenNotice(msg);
    showToast(msg);
  };

  const syncSelectionFromTextarea = () => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    selectionRangeRef.current = { start, end };
    setSelectedWordCount(end > start ? countWords(text.slice(start, end)) : 0);
  };

  useEffect(() => {
    setText(initialText);
  }, [initialText]);

  useEffect(() => {
    if (!sprintRunning) return;
    const id = window.setInterval(() => {
      setSprintRemaining((prev) => {
        if (prev <= 1) {
          setSprintRunning(false);
          notifyZen('15-minute Word Sprint complete!');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [sprintRunning]);

  useEffect(() => {
    let active = true;
    void probeVoiceStudio()
      .then((st) => {
        if (active) setVsStatus(st);
      })
      .catch(() => {});
    return () => {
      active = false;
      void stopReadAloudSmart().catch(() => {});
      void dictationRef.current?.stop().catch(() => {});
      dictationRef.current = null;
    };
  }, []);

  const report = useMemo(() => runSlopGate(text, { threshold: 25 }), [text]);
  const diagnostics = useMemo(() => analyzeCraftDiagnostics(text), [text]);
  const words = diagnostics.words;
  const sprintDelta = Math.max(0, words - sprintStartWords);

  const docTitle = String(targetNode?.data.fields.title || projectTitle || 'Untitled');
  const docAuthor = String(targetNode?.data.fields.author || 'Author');
  const safeSlug = docTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'manuscript';

  const persistText = (nextVal: string) => {
    setText(nextVal);
    if (!targetNode) return;
    updateNodeData(targetNode.id, {
      output: nextVal,
      metrics:
        targetNode.data.nodeType === 'manuscriptStudio'
          ? { words: countWords(nextVal), readMins: Math.max(1, Math.ceil(countWords(nextVal) / 230)) }
          : targetNode.data.metrics,
    });
    if (targetNode.data.nodeType === 'manuscriptStudio') {
      updateNodeField(targetNode.id, 'manualDraft', nextVal);
    } else if (targetNode.data.nodeType === 'importedDraft') {
      updateNodeField(targetNode.id, 'draftText', nextVal);
    } else if (targetNode.data.nodeType === 'aiSynthesizer') {
      updateNodeField(targetNode.id, 'offlineManualDraft', nextVal);
    } else if (targetNode.data.nodeType === 'slopGate') {
      updateNodeField(targetNode.id, 'manualText', nextVal);
    }
  };

  const resolveActiveRange = (): { start: number; end: number; autoParagraph: boolean } | null => {
    const el = textareaRef.current;
    const liveStart = el ? el.selectionStart : selectionRangeRef.current.start;
    const liveEnd = el ? el.selectionEnd : selectionRangeRef.current.end;
    if (liveEnd > liveStart) {
      return { start: liveStart, end: liveEnd, autoParagraph: false };
    }
    if (selectionRangeRef.current.end > selectionRangeRef.current.start) {
      return {
        start: selectionRangeRef.current.start,
        end: selectionRangeRef.current.end,
        autoParagraph: false,
      };
    }
    if (!text.trim()) return null;

    // Auto-select the current paragraph around the cursor (or entire draft if short)
    const cursor = Math.max(0, Math.min(text.length, liveStart));
    const prevBreak = text.lastIndexOf('\n\n', Math.max(0, cursor - 1));
    const nextBreak = text.indexOf('\n\n', cursor);
    const start = prevBreak === -1 ? 0 : prevBreak + 2;
    const end = nextBreak === -1 ? text.length : nextBreak;
    if (end > start && text.slice(start, end).trim()) {
      return { start, end, autoParagraph: true };
    }
    return { start: 0, end: text.length, autoParagraph: true };
  };

  const handleLockSelected = () => {
    const el = textareaRef.current;
    const start =
      el && el.selectionEnd > el.selectionStart ? el.selectionStart : selectionRangeRef.current.start;
    const end =
      el && el.selectionEnd > el.selectionStart ? el.selectionEnd : selectionRangeRef.current.end;
    if (end <= start) {
      notifyZen('Highlight a sentence or phrase in the editor first to wrap it in [[LOCK]]...[[/LOCK]].');
      return;
    }
    const selected = text.slice(start, end);
    const wrapped = `[[LOCK]]${selected}[[/LOCK]]`;
    const next = text.slice(0, start) + wrapped + text.slice(end);
    persistText(next);
    selectionRangeRef.current = { start, end: start + wrapped.length };
    setSelectedWordCount(0);
    notifyZen('Wrapped selection in [[LOCK]]...[[/LOCK]] guard.');
  };

  const handleInlinePolish = async (action: InlinePolishAction) => {
    if (polishBusy) return;
    const range = resolveActiveRange();
    if (!range) {
      notifyZen('Write or load a draft first before running Selection Polish.');
      return;
    }
    const { start, end, autoParagraph } = range;
    const selection = text.slice(start, end);
    setPolishBusy(true);
    setZenNotice(null);
    try {
      const result = await runInlinePolish({
        action,
        selection,
        codex: getCodexEntries(),
        modelCfg: resolveModelConfig(engineConfig),
        adapter: getPlatformAdapter(),
      });
      setPolishProposal({ rangeStart: start, rangeEnd: end, result });
      if (autoParagraph) {
        notifyZen(
          `Applied "${action}" to current paragraph (${countWords(selection)} words) - highlight specific text to narrow scope.`
        );
      }
    } catch (err) {
      notifyZen(err instanceof Error ? err.message : 'Inline polish failed.');
    } finally {
      setPolishBusy(false);
    }
  };

  const handleAcceptPolish = () => {
    if (!polishProposal) return;
    const { rangeStart, rangeEnd, result } = polishProposal;
    const next = text.slice(0, rangeStart) + result.proposed + text.slice(rangeEnd);
    persistText(next);
    setPolishProposal(null);
    notifyZen('Applied inline polish edit.');
  };

  const handleExportAs = async (
    filename: string,
    content: string | Uint8Array,
    mimeType: string,
    extensions: string[],
    filterLabel: string
  ) => {
    try {
      const savedPath = await getPlatformAdapter().saveExportFile({
        defaultFileName: filename,
        content,
        mimeType,
        extensions,
        filterLabel,
        startDir: projectRoot,
      });
      if (savedPath) {
        notifyZen(`Saved ${filterLabel} to: ${savedPath}`);
      }
    } catch (err) {
      notifyZen(err instanceof Error ? err.message : `Failed to export ${filename}`);
    }
  };

  const handleToggleSpeech = async () => {
    if (isSpeaking) {
      await stopReadAloudSmart().catch(() => {});
      setIsSpeaking(false);
      notifyZen('Read Aloud stopped.');
      return;
    }
    const clean = stripLockMarkers(text).trim();
    if (!clean) {
      notifyZen('Nothing to read aloud yet.');
      return;
    }
    try {
      setIsSpeaking(true);
      const { engine, isAsyncQueue } = await readAloudSmart(clean, {
        voiceOverride: selectedVoice,
        onStatus: (msg) => notifyZen(msg),
        onFinish: () => {
          setIsSpeaking(false);
          notifyZen('Read Aloud complete.');
        },
        onError: (msg) => {
          setIsSpeaking(false);
          notifyZen(`VoiceStudio error: ${msg}`);
        },
      });
      if (!isAsyncQueue) {
        notifyZen(`Reading aloud via ${engine}. Click "Stop Audio" anytime.`);
      }
    } catch (err) {
      setIsSpeaking(false);
      notifyZen(err instanceof Error ? err.message : 'Read Aloud unavailable on this system.');
    }
  };

  const handleToggleDictation = async () => {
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
        onStatus: (msg) => setZenNotice(msg),
        onPartial: (partial) => setLivePartial(partial),
        onCommit: (committed) => {
          const el = textareaRef.current;
          const current = textRef.current;
          const start = el ? el.selectionStart : selectionRangeRef.current.start;
          const end = el ? el.selectionEnd : selectionRangeRef.current.end;
          let next: string;
          if (el && start >= 0 && start < current.length) {
            const before = current.slice(0, start);
            const after = current.slice(end);
            const joined = joinTranscriptSegments(before, committed);
            const spacer = after && !/^\s/.test(after) ? ' ' : '';
            next = `${joined}${spacer}${after}`;
            const caret = joined.length;
            selectionRangeRef.current = { start: caret, end: caret };
            window.requestAnimationFrame(() => {
              if (textareaRef.current) {
                textareaRef.current.selectionStart = caret;
                textareaRef.current.selectionEnd = caret;
              }
            });
          } else {
            next = joinTranscriptSegments(current, committed);
          }
          persistText(next);
        },
        onError: (err) => {
          notifyZen(`TinyASR error: ${err}`);
          setIsDictating(false);
          setLivePartial('');
        },
      });
      dictationRef.current = session;
      setIsDictating(true);
    } catch (err) {
      notifyZen(err instanceof Error ? err.message : 'Offline dictation failed to start.');
      setIsDictating(false);
    } finally {
      setDictateBusy(false);
    }
  };

  const handleTranscribeAudioFile = async (file: File) => {
    if (dictateBusy) return;
    setDictateBusy(true);
    try {
      const res = await transcribeAudioFile(file, {
        lang: 'en',
        onStatus: (msg) => setZenNotice(msg),
        onProgress: (pct) => setZenNotice(`Transcribing "${file.name}" offline... ${pct}%`),
      });
      if (!res.text) {
        notifyZen(`No speech detected in "${file.name}".`);
        return;
      }
      const next = textRef.current.trim()
        ? `${textRef.current.trimEnd()}\n\n${res.text}`
        : res.text;
      persistText(next);
      const speed = res.rtf > 0 ? `${(1 / res.rtf).toFixed(1)}x realtime` : 'offline';
      notifyZen(`Transcribed "${file.name}" (${countWords(res.text)} words, ${speed} via TinyASR).`);
    } catch (err) {
      notifyZen(err instanceof Error ? err.message : `Could not transcribe "${file.name}".`);
    } finally {
      setDictateBusy(false);
    }
  };

  const handleSaveToProject = async () => {
    if (!projectRoot) {
      showToast('Open a project folder first to save directly to disk.');
      return;
    }
    try {
      const targetPath = activeDocumentPath || `${safeSlug}.md`;
      const content = targetPath.endsWith('.md') ? exportMarkdown(docTitle, text) : text;
      await getPlatformAdapter().writeTextFile(projectRoot, targetPath, content);
      showToast(`Saved ${targetPath} to project folder.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save file');
    }
  };

  const mins = String(Math.floor(sprintRemaining / 60)).padStart(2, '0');
  const secs = String(sprintRemaining % 60).padStart(2, '0');

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-slate-100">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/95 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Zen Focus Editor - {targetNode?.data.title ?? 'Manuscript'}
            </h2>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-400">
              <span>{words} words</span>
              <span>Grade {diagnostics.fleschKincaidGrade}</span>
              <span>Passive: {diagnostics.passiveHits}</span>
              <span>Dialogue: {diagnostics.dialoguePct}%</span>
              <span>
                Read ~{diagnostics.silentReadMins}m (Audio ~{diagnostics.audiobookMins}m)
              </span>
              <span className={`font-semibold ${report.passed ? 'text-emerald-400' : 'text-orange-400'}`}>
                Craft X-Ray Slop Score: {report.score}/100 ({report.violations.length} flags)
              </span>
              {activeDocumentPath && <span className="text-emerald-300">Binder: {activeDocumentPath}</span>}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setXrayEnabled((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
              xrayEnabled
                ? 'border-orange-500/40 bg-orange-500/20 text-orange-200'
                : 'border-slate-700 bg-slate-800 text-slate-300'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            Craft X-Ray {xrayEnabled ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleLockSelected}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/25"
            title="Wrap selected text with [[LOCK]]...[[/LOCK]]"
          >
            <Lock className="h-3.5 w-3.5" />
            Lock Selected
          </button>

          <button
            type="button"
            onClick={() => void extractStateDelta(targetNode?.id)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-1.5 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25"
            title="Extract continuity delta (injuries, inventory, secrets) into Timeline node"
          >
            <Clock className="h-3.5 w-3.5" />
            State Delta
          </button>

          <button
            type="button"
            disabled={dictateBusy && !isDictating}
            onClick={() => void handleToggleDictation()}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
              isDictating
                ? 'border-rose-400 bg-rose-500/25 text-rose-100 animate-pulse'
                : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-rose-500/40 hover:text-rose-200'
            } disabled:opacity-50`}
            title="Offline live voice dictation via TinyASR WebAssembly (no audio leaves device)"
          >
            {dictateBusy && !isDictating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : isDictating ? (
              <MicOff className="h-3.5 w-3.5" />
            ) : (
              <Mic className="h-3.5 w-3.5" />
            )}
            {isDictating ? 'Stop Mic' : 'Dictate'}
          </button>

          <button
            type="button"
            disabled={dictateBusy || isDictating}
            onClick={() =>
              void pickStudioFile(
                {
                  title: 'Transcribe Audio File Offline (TinyASR)',
                  extensions: ['wav', 'mp3', 'm4a', 'ogg', 'webm', 'flac'],
                },
                audioFileInputRef.current,
                (file) => void handleTranscribeAudioFile(file)
              )
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-200 hover:border-sky-500/45 hover:text-sky-200 disabled:opacity-40"
            title="Transcribe .wav, .mp3, .m4a, .ogg, .webm, or .flac recording offline via TinyASR"
          >
            <FileAudio className="h-3.5 w-3.5" />
            Audio-&gt;Text
          </button>
          <input
            ref={audioFileInputRef}
            type="file"
            accept=".wav,.mp3,.m4a,.ogg,.webm,.flac,audio/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleTranscribeAudioFile(file);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => void handleToggleSpeech()}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
              isSpeaking
                ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                : vsStatus?.available
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                  : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
            title={
              vsStatus?.available
                ? `Read Aloud via VoiceStudio (${vsStatus.engine ?? 'local GPU'})`
                : 'Read Aloud via OS speech engine'
            }
          >
            {isSpeaking ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            {isSpeaking ? 'Stop Audio' : vsStatus?.available ? 'Read Aloud (VoiceStudio)' : 'Read Aloud'}
          </button>

          {vsStatus?.available && vsStatus.voices.length > 0 && (
            <select
              value={selectedVoice}
              onChange={(e) => {
                const nextVoice = e.target.value;
                setSelectedVoice(nextVoice);
                const curr = loadVoiceStudioSettings();
                saveVoiceStudioSettings({ ...curr, voice: nextVoice });
              }}
              title="VoiceStudio Voice / Cloned Profile"
              className="max-w-[165px] truncate rounded-lg border border-emerald-500/35 bg-slate-950 px-2 py-1.5 text-[11px] text-emerald-200 outline-none focus:border-emerald-400"
            >
              {vsStatus.voices.map((v) => (
                <option key={v.id} value={v.id}>
                  {formatVoiceLabel(v)}
                </option>
              ))}
            </select>
          )}

          {/* 15-min Word Sprint Timer */}
          <div className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs">
            <Timer className="h-3.5 w-3.5 text-emerald-400" />
            <span className="font-mono text-slate-200">
              {mins}:{secs}
            </span>
            <span className="text-[10px] text-emerald-400">(+{sprintDelta}w)</span>
            <button
              type="button"
              onClick={() => {
                if (!sprintRunning && sprintRemaining === SPRINT_SECONDS) setSprintStartWords(words);
                setSprintRunning((r) => !r);
              }}
              className="rounded p-1 text-slate-300 hover:bg-slate-800"
              title={sprintRunning ? 'Pause sprint' : 'Start 15-min sprint'}
            >
              {sprintRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setSprintRunning(false);
                setSprintRemaining(SPRINT_SECONDS);
                setSprintStartWords(words);
              }}
              className="rounded p-1 text-slate-400 hover:bg-slate-800"
              title="Reset sprint"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          </div>

          {/* Exports (.md, .txt, .fountain, .docx via Save As picker, plus Print/PDF) */}
          <button
            type="button"
            onClick={() =>
              void handleExportAs(
                `${safeSlug}.md`,
                exportMarkdown(docTitle, text),
                'text/markdown;charset=utf-8',
                ['md'],
                'Markdown Document'
              )
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
            title="Save As Markdown (.md)"
          >
            <Download className="h-3 w-3" />
            .md
          </button>
          <button
            type="button"
            onClick={() =>
              void handleExportAs(
                `${safeSlug}.txt`,
                exportPlainText(docTitle, text),
                'text/plain;charset=utf-8',
                ['txt'],
                'Plain Text Document'
              )
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
            title="Save As Plain Text (.txt)"
          >
            <Download className="h-3 w-3" />
            .txt
          </button>
          <button
            type="button"
            onClick={() =>
              void handleExportAs(
                `${safeSlug}.fountain`,
                exportFountain(docTitle, docAuthor, text),
                'text/plain;charset=utf-8',
                ['fountain'],
                'Fountain Screenplay'
              )
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
            title="Save As Fountain Screenplay (.fountain)"
          >
            <Download className="h-3 w-3" />
            .fountain
          </button>
          <button
            type="button"
            onClick={() =>
              void handleExportAs(
                `${safeSlug}.docx`,
                buildDocxBytes(docTitle, docAuthor, text),
                'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                ['docx'],
                'Word Document (.docx)'
              )
            }
            className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/25"
            title="Save As standard Word / LibreOffice .docx"
          >
            <Download className="h-3 w-3" />
            .docx
          </button>
          <button
            type="button"
            onClick={() => triggerPrintPdf(buildPrintableHtml(docTitle, docAuthor, text))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
            title="Print or Save as PDF"
          >
            <Printer className="h-3 w-3" />
            PDF
          </button>

          {projectRoot && (
            <button
              type="button"
              onClick={() => void handleSaveToProject()}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1.5 text-xs font-medium text-emerald-200 border border-emerald-500/40 hover:bg-emerald-500/30"
            >
              <Save className="h-3.5 w-3.5" />
              Save Disk
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"
            aria-label="Close Zen Editor"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Inline Selection Polish Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-950/90 px-4 py-1.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-400">
            <Sparkles className="h-3 w-3 text-sky-400" />
            Selection Polish:
          </span>
          {(
            [
              { id: 'tighten', label: 'Tighten (-25%)' },
              { id: 'strip-filters', label: 'Strip Filter Verbs' },
              { id: 'show-dont-tell', label: "Show, Don't Tell" },
              { id: 'check-canon', label: 'Check vs Canon' },
            ] as Array<{ id: InlinePolishAction; label: string }>
          ).map((btn) => (
            <button
              key={btn.id}
              type="button"
              disabled={polishBusy}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => void handleInlinePolish(btn.id)}
              className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-200 hover:border-sky-500/50 hover:text-sky-200 disabled:opacity-40"
            >
              {btn.label}
            </button>
          ))}
          <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] text-sky-300/90">
            {selectedWordCount > 0 ? `${selectedWordCount}w selected` : 'No highlight -> current paragraph'}
          </span>
          {polishBusy && <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />}
          <span className="mx-1 h-3.5 w-px bg-slate-800" />
          <button
            type="button"
            onClick={() => {
              const res = normalizeManuscriptText(text, { replaceEmDashes: false });
              if (res.changes === 0) {
                showToast('Formatting is already clean (Zero-AI normaliser).');
                return;
              }
              persistText(res.text);
              showToast(`Cleaned spacing & quote formatting (${res.changes} pass${res.changes === 1 ? '' : 'es'}, [[LOCK]] spans preserved).`);
            }}
            className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-200 hover:bg-emerald-500/20"
            title="Zero-AI normaliser: clean double spaces, smart quotes, and blank lines without touching [[LOCK]] spans"
          >
            Clean Format
          </button>
          {diagnostics.emDashCount > 0 && (
            <button
              type="button"
              onClick={() => {
                const res = normalizeManuscriptText(text, { replaceEmDashes: true });
                persistText(res.text);
                showToast(`Replaced ${diagnostics.emDashCount} em dash(es) with plain hyphens ([[LOCK]] spans preserved).`);
              }}
              className="rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-200 hover:bg-amber-500/20"
            >
              Em-Dash -&gt; Hyphen ({diagnostics.emDashCount})
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
          {diagnostics.topRepeatedWords.length > 0 ? (
            <span>
              Crutch repeats:{' '}
              {diagnostics.topRepeatedWords.map((r) => `${r.word} (${r.count}x)`).join(' · ')}
            </span>
          ) : (
            <span className="text-slate-500">
              Highlight text for surgical polish (never alters the rest of the page)
            </span>
          )}
        </div>
      </div>

      {/* Live TinyASR Partial Dictation Strip */}
      {isDictating && (
        <div className="flex items-center justify-between gap-2 border-b border-rose-500/35 bg-rose-950/35 px-4 py-1.5 text-xs text-rose-100">
          <span className="inline-flex items-center gap-2 min-w-0">
            <span className="h-2 w-2 shrink-0 rounded-full bg-rose-400 animate-ping" />
            <span className="font-semibold text-rose-200">TinyASR Offline Mic:</span>
            <span className="truncate italic text-rose-100/90">
              {livePartial || 'Listening... speak naturally; words commit automatically.'}
            </span>
          </span>
          <button
            type="button"
            onClick={() => void handleToggleDictation()}
            className="shrink-0 rounded border border-rose-400/50 bg-rose-500/20 px-2 py-0.5 text-[11px] font-medium text-rose-100 hover:bg-rose-500/35"
          >
            Stop
          </button>
        </div>
      )}

      {/* Visible In-Editor Status Notice (export paths, Read Aloud feedback, polish notices) */}
      {zenNotice && (
        <div className="flex items-center justify-between gap-2 border-b border-sky-500/30 bg-sky-950/35 px-4 py-1.5 text-xs text-sky-100">
          <span>{zenNotice}</span>
          <button
            type="button"
            onClick={() => setZenNotice(null)}
            className="rounded p-0.5 text-sky-300 hover:bg-sky-900/50"
            aria-label="Dismiss editor notice"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Inline Polish Diff Review Banner */}
      {polishProposal && (
        <div className="border-b border-sky-500/40 bg-slate-900 px-5 py-3 text-xs">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-semibold text-sky-300">Proposed Inline Edit</span>
              <span className="ml-2 text-slate-400">{polishProposal.result.notes}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleAcceptPolish}
                className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <Check className="h-3.5 w-3.5" />
                Accept
              </button>
              <button
                type="button"
                onClick={() => setPolishProposal(null)}
                className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-700"
              >
                Discard
              </button>
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 font-serif text-sm leading-relaxed">
            {computeWordDiff(polishProposal.result.original, polishProposal.result.proposed).map((seg, i) => {
              if (seg.type === 'added') {
                return (
                  <span key={i} className="rounded bg-emerald-500/20 px-0.5 text-emerald-200">
                    {seg.text}
                  </span>
                );
              }
              if (seg.type === 'removed') {
                return (
                  <span key={i} className="rounded bg-rose-500/20 px-0.5 text-rose-300 line-through">
                    {seg.text}
                  </span>
                );
              }
              return <span key={i}>{seg.text}</span>;
            })}
          </div>
        </div>
      )}

      {/* Editor + X-Ray Split */}
      <div className="flex flex-1 overflow-hidden">
        <div className={`flex flex-1 flex-col ${xrayEnabled ? 'border-r border-slate-800' : ''}`}>
          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => persistText(e.target.value)}
            onSelect={syncSelectionFromTextarea}
            onMouseUp={syncSelectionFromTextarea}
            onKeyUp={syncSelectionFromTextarea}
            placeholder="Write with concrete sensory grounding. Highlight any line for Lock Selected or Selection Polish..."
            className="h-full w-full flex-1 resize-none bg-slate-950 p-6 font-serif text-base leading-8 text-slate-100 placeholder:text-slate-600 focus:outline-none md:p-10"
          />
        </div>

        {xrayEnabled && (
          <div className="flex w-full max-w-lg flex-col overflow-hidden bg-slate-900/60">
            <div className="border-b border-slate-800 px-4 py-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                  Live Craft X-Ray (Zero-AI)
                </span>
                <span
                  className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${
                    report.passed
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-orange-500/40 bg-orange-500/20 text-orange-300'
                  }`}
                >
                  Score {report.score}/100
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2 text-[10px]">
                <span className="xray-cliche">Cliché</span>
                <span className="xray-crutch">Crutch</span>
                <span className="xray-filter">Filter/Hedge</span>
                <span className="xray-adverb">-ly Adverb</span>
                <span className="xray-long">Long (&gt;26w)</span>
                <span className="lock-span">[[LOCK]]</span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 font-serif text-sm">
              {text.trim() ? (
                text.split(/\n+/).map((para, idx) => renderXRayParagraph(para, idx))
              ) : (
                <p className="text-xs text-slate-500">Start typing to see real-time structural Craft X-Ray annotations.</p>
              )}
            </div>

            <div className="max-h-56 overflow-y-auto border-t border-slate-800 bg-slate-950/90 p-4">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Slop Gate Diagnostics ({report.violations.length})
              </div>
              {report.violations.length === 0 ? (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-300">
                  Clean prose - zero structural or lexical AI slop detected.
                </div>
              ) : (
                <ul className="space-y-2">
                  {report.violations.map((v, i) => (
                    <li key={i} className="rounded-lg border border-slate-800 bg-slate-900 p-2.5 text-xs">
                      <div className="font-semibold text-orange-300">
                        [{v.tier.toUpperCase()}] {v.rule} (+{v.weight})
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-400">"{v.excerpt}"</div>
                      <div className="mt-1 text-[11px] text-slate-300">{v.suggestion}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
