import { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Eye,
  GraduationCap,
  Layers,
  Loader2,
  Plus,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { layoutNodesNoOverlap } from '@/engine/layoutGraph';
import { writeAutosaveBundle } from '@/engine/projectFile';
import type { NodeTypeId } from '@/engine/types';
import { useStudioStore } from '@/store/useStudioStore';
import {
  ACADEMY_HONEST_EXPECTATION,
  ACADEMY_LESSONS,
  DUMMIES_NODE_GUIDE,
  PHILOSOPHY_BENCHMARK_RESULTS,
  type PhilosophyBenchmarkEntry,
} from './academyContent';
import {
  isValidShowcaseId,
  loadPhilosophyShowcase,
  type LoadedPhilosophyShowcase,
} from './showcaseLoader';

export function AcademyDrawer() {
  const setRightDrawer = useStudioStore((s) => s.setRightDrawer);
  const addNode = useStudioStore((s) => s.addNode);
  const showToast = useStudioStore((s) => s.showToast);

  const [tab, setTab] = useState<'lessons' | 'dummies' | 'results'>('lessons');
  const [openId, setOpenId] = useState<string>(ACADEMY_LESSONS[0]?.id ?? '');
  const [openGuideNum, setOpenGuideNum] = useState<number>(1);
  const [openResultId, setOpenResultId] = useState<string>(PHILOSOPHY_BENCHMARK_RESULTS[0]?.id ?? '');
  const [guideQuery, setGuideQuery] = useState('');
  const [loadingShowcaseId, setLoadingShowcaseId] = useState<string | null>(null);
  const [readerView, setReaderView] = useState<{
    entry: PhilosophyBenchmarkEntry;
    data: LoadedPhilosophyShowcase;
    section: 'essay' | 'audit';
  } | null>(null);

  const handleLoadShowcaseToCanvas = async (entry: PhilosophyBenchmarkEntry) => {
    if (!entry.hasValidSnapshot || !isValidShowcaseId(entry.id)) return;
    setLoadingShowcaseId(entry.id);
    try {
      const loaded = await loadPhilosophyShowcase(entry.id);
      const arranged = layoutNodesNoOverlap(loaded.bundle.nodes, loaded.bundle.edges);
      useStudioStore.setState({
        projectTitle: loaded.bundle.projectTitle,
        activePresetId: loaded.bundle.activePresetId,
        nodes: arranged,
        edges: loaded.bundle.edges,
      });
      writeAutosaveBundle({ ...loaded.bundle, nodes: arranged });
      setReaderView(null);
      showToast(
        `Loaded "${entry.model}" snapshot (${loaded.nodeCount} nodes, ${loaded.edgeCount} wires) onto live canvas.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load showcase snapshot.');
    } finally {
      setLoadingShowcaseId(null);
    }
  };

  const handleOpenLiveReader = async (entry: PhilosophyBenchmarkEntry) => {
    if (!entry.hasValidSnapshot || !isValidShowcaseId(entry.id)) return;
    setLoadingShowcaseId(entry.id);
    try {
      const data = await loadPhilosophyShowcase(entry.id);
      setReaderView({ entry, data, section: 'essay' });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to open showcase result.');
    } finally {
      setLoadingShowcaseId(null);
    }
  };

  const filteredGuide = useMemo(() => {
    const q = guideQuery.trim().toLowerCase();
    if (!q) return DUMMIES_NODE_GUIDE;
    return DUMMIES_NODE_GUIDE.filter(
      (g) =>
        g.label.toLowerCase().includes(q) ||
        g.purpose.toLowerCase().includes(q) ||
        g.connectTo.toLowerCase().includes(q) ||
        g.stoneAge.toLowerCase().includes(q) ||
        String(g.number) === q
    );
  }, [guideQuery]);

  return (
    <aside className="flex h-full w-96 shrink-0 flex-col border-l border-slate-800 bg-slate-950/95">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <GraduationCap className="h-4 w-4 text-amber-400" />
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Writing Craft Academy
            </h2>
            <p className="text-[11px] text-slate-500">
              Anti-slop craft lessons, {DUMMIES_NODE_GUIDE.length}-Node Guide &amp; Real Results
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setRightDrawer(null)}
          className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          aria-label="Close academy"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Tab Switcher */}
      <div className="grid grid-cols-3 gap-1 border-b border-slate-800 bg-slate-900/60 p-1.5 text-[11px] font-medium">
        <button
          type="button"
          onClick={() => setTab('lessons')}
          className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 ${
            tab === 'lessons' ? 'bg-amber-500/20 text-amber-200' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <GraduationCap className="h-3.5 w-3.5" />
          Lessons ({ACADEMY_LESSONS.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('dummies')}
          className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 ${
            tab === 'dummies' ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" />
          {DUMMIES_NODE_GUIDE.length} Nodes
        </button>
        <button
          type="button"
          onClick={() => setTab('results')}
          className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 ${
            tab === 'results' ? 'bg-emerald-500/20 text-emerald-200' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Award className="h-3.5 w-3.5" />
          Real Results
        </button>
      </div>

      {tab === 'lessons' ? (
        <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
          {/* Honest Expectation Callout always visible at top of Lessons */}
          <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 p-3 text-[11px] leading-relaxed text-amber-100">
            <div className="flex items-center gap-1.5 font-semibold text-amber-200">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              {ACADEMY_HONEST_EXPECTATION.headline}
            </div>
            <p className="mt-1.5 text-slate-200">{ACADEMY_HONEST_EXPECTATION.body}</p>
          </div>

          {ACADEMY_LESSONS.map((lesson) => {
            const isOpen = openId === lesson.id;
            return (
              <div
                key={lesson.id}
                className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/80"
              >
                <button
                  type="button"
                  onClick={() => setOpenId(isOpen ? '' : lesson.id)}
                  className="flex w-full items-start justify-between gap-2 p-3 text-left hover:bg-slate-900"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-100">{lesson.title}</div>
                    <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-400">
                      <span className="rounded border border-amber-500/30 bg-amber-500/15 px-1.5 py-0.5 text-amber-300">
                        {lesson.level}
                      </span>
                      <span>{lesson.readTime} read</span>
                    </div>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  )}
                </button>

                {isOpen && (
                  <div className="space-y-3 border-t border-slate-800 bg-slate-950/70 p-3 text-xs">
                    <p className="leading-relaxed text-slate-300">{lesson.summary}</p>

                    <ul className="list-disc space-y-1.5 pl-4 text-[11px] text-slate-300">
                      {lesson.rules.map((r, i) => (
                        <li key={i} className="leading-relaxed">
                          {r}
                        </li>
                      ))}
                    </ul>

                    <div className="space-y-2.5 pt-1">
                      <div className="rounded-lg border border-rose-500/45 border-l-4 border-l-rose-500 bg-slate-900 p-3 shadow-sm">
                        <div className="inline-flex items-center rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-300">
                          Before (Weak / Filtered)
                        </div>
                        <p className="mt-2 text-[13px] leading-6 text-slate-100">
                          {lesson.beforeBad}
                        </p>
                      </div>

                      <div className="rounded-lg border border-emerald-500/45 border-l-4 border-l-emerald-500 bg-slate-900 p-3 shadow-sm">
                        <div className="inline-flex items-center rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                          After (Grounded Craft)
                        </div>
                        <p className="mt-2 text-[13px] leading-6 text-slate-100">
                          {lesson.afterGood}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : tab === 'results' ? (
        <div className="flex-1 space-y-3 overflow-y-auto p-3">
          <div className="rounded-xl border border-amber-500/40 bg-amber-950/25 p-3 text-[11px] leading-relaxed">
            <div className="flex items-center gap-1.5 font-semibold text-amber-200">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              {ACADEMY_HONEST_EXPECTATION.headline}
            </div>
            <p className="mt-1.5 text-slate-200">{ACADEMY_HONEST_EXPECTATION.body}</p>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-300">
              {ACADEMY_HONEST_EXPECTATION.pillars.map((p, idx) => (
                <li key={idx}>{p}</li>
              ))}
            </ul>
          </div>

          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            The Philosophy of Writing - Real Benchmark Runs ({PHILOSOPHY_BENCHMARK_RESULTS.length})
          </div>

          {PHILOSOPHY_BENCHMARK_RESULTS.map((res) => {
            const isOpen = openResultId === res.id;
            return (
              <div
                key={res.id}
                className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/80"
              >
                <button
                  type="button"
                  onClick={() => setOpenResultId(isOpen ? '' : res.id)}
                  className="flex w-full items-start justify-between gap-2 p-3 text-left hover:bg-slate-900"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-100">{res.model}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span className="rounded border border-sky-500/30 bg-sky-500/15 px-1.5 py-0.5 text-sky-200">
                        {res.words}
                      </span>
                      <span className="rounded border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 text-emerald-200">
                        {res.slopScore}
                      </span>
                      <span className="text-slate-400">{res.runtime}</span>
                    </div>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  )}
                </button>

                {isOpen && (
                  <div className="space-y-2.5 border-t border-slate-800 bg-slate-950/75 p-3 text-[11px] leading-relaxed text-slate-300">
                    <div className="font-semibold text-slate-100">{res.verdict}</div>
                    <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/20 p-2.5">
                      <span className="font-semibold text-emerald-300">What worked: </span>
                      {res.whatWorked}
                    </div>
                    <div className="rounded-lg border border-rose-500/35 bg-rose-950/20 p-2.5">
                      <span className="font-semibold text-rose-300">Honest limits: </span>
                      {res.honestFlaws}
                    </div>
                    <blockquote className="rounded-lg border-l-2 border-sky-400 bg-slate-900/90 px-3 py-2 font-serif text-xs italic text-slate-200">
                      &ldquo;{res.excerpt}&rdquo;
                    </blockquote>

                    {res.hasValidSnapshot ? (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          disabled={loadingShowcaseId === res.id}
                          onClick={() => void handleOpenLiveReader(res)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                        >
                          {loadingShowcaseId === res.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                          Read Full Result
                        </button>
                        <button
                          type="button"
                          disabled={loadingShowcaseId === res.id}
                          onClick={() => void handleLoadShowcaseToCanvas(res)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-500/45 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-medium text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
                        >
                          <Layers className="h-3.5 w-3.5" />
                          Load Canvas
                        </button>
                      </div>
                    ) : (
                      <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5 text-[10px] text-slate-400">
                        Hardware-gated run (no completed draft output - diagnostic benchmark only).
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="space-y-2 border-b border-slate-800 p-3">
            <div className="rounded-lg border border-sky-500/30 bg-sky-950/30 p-2.5 text-[11px] leading-relaxed text-slate-200">
              <div className="font-semibold text-sky-200">The 60-Second Left-to-Right Rule</div>
              <p className="mt-1 text-slate-300">
                Put <strong>Ingredients</strong> (facts, canon, files) on the far left, <strong>Rules &amp; Beats</strong> next, <strong>Drafter / Gate / Auditor</strong> in the middle, and <strong>Manuscript / Invoice / Webhooks</strong> on the far right. Wires only snap between matching colours.
              </p>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                value={guideQuery}
                onChange={(e) => setGuideQuery(e.target.value)}
                placeholder="Search all 35 nodes or Stone-Age equivalents..."
                className="w-full rounded-lg border border-slate-800 bg-slate-900 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500"
              />
            </div>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {filteredGuide.map((entry) => {
              const isOpen = openGuideNum === entry.number;
              return (
                <div
                  key={entry.nodeType}
                  className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/80"
                >
                  <button
                    type="button"
                    onClick={() => setOpenGuideNum(isOpen ? -1 : entry.number)}
                    className="flex w-full items-center justify-between gap-2 p-2.5 text-left hover:bg-slate-900"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-slate-100">
                        {entry.number}. {entry.label}
                      </div>
                      <div className="mt-0.5 text-[10px] text-sky-300/90">{entry.column}</div>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="space-y-2 border-t border-slate-800 bg-slate-950/75 p-3 text-[11px] leading-relaxed text-slate-300">
                      <div>
                        <span className="font-semibold text-slate-100">Purpose: </span>
                        {entry.purpose}
                      </div>
                      <div>
                        <span className="font-semibold text-emerald-300">Connect to: </span>
                        {entry.connectTo}
                      </div>
                      <div className="rounded-lg border border-amber-500/30 bg-amber-950/25 p-2 text-amber-100/90">
                        <span className="font-semibold text-amber-300">Stone-Age Equivalent: </span>
                        {entry.stoneAge}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          addNode(entry.nodeType as NodeTypeId);
                          showToast(`Added ${entry.label} to canvas.`);
                        }}
                        className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 py-1.5 text-[11px] font-medium text-sky-200 hover:bg-sky-500/25"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add {entry.label} to Canvas
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Live Full-Result Reader Modal (Essay + Slop Gate + Auditor Critique + Load Canvas) */}
      {readerView && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          onClick={() => setReaderView(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-5 py-3.5">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-100">
                  The Philosophy of Writing - {readerView.entry.model}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                  <span className="text-sky-300">{readerView.entry.words}</span>
                  <span className="text-emerald-300">{readerView.entry.slopScore}</span>
                  <span>
                    {readerView.data.nodeCount} nodes · {readerView.data.edgeCount} wires
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleLoadShowcaseToCanvas(readerView.entry)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
                >
                  <Layers className="h-3.5 w-3.5" />
                  Load 10-Node Canvas
                </button>
                <button
                  type="button"
                  onClick={() => setReaderView(null)}
                  className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"
                  aria-label="Close result reader"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 border-b border-slate-800 bg-slate-950/60 px-5 py-2 text-xs">
              <button
                type="button"
                onClick={() => setReaderView((prev) => (prev ? { ...prev, section: 'essay' } : null))}
                className={`rounded-lg px-3 py-1 font-medium ${
                  readerView.section === 'essay'
                    ? 'bg-emerald-500/20 text-emerald-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Full Essay Output
              </button>
              <button
                type="button"
                onClick={() => setReaderView((prev) => (prev ? { ...prev, section: 'audit' } : null))}
                className={`rounded-lg px-3 py-1 font-medium ${
                  readerView.section === 'audit'
                    ? 'bg-amber-500/20 text-amber-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Slop Gate &amp; Auditor Critique
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {readerView.section === 'essay' ? (
                <article className="space-y-4 font-serif text-[15px] leading-8 text-slate-100">
                  {readerView.data.essayText.split(/\n\n+/).map((block, idx) => {
                    const trimmed = block.trim();
                    if (trimmed.startsWith('# ')) {
                      return (
                        <h1 key={idx} className="font-sans text-2xl font-bold tracking-tight text-white">
                          {trimmed.replace(/^#\s+/, '')}
                        </h1>
                      );
                    }
                    if (trimmed.startsWith('### ') || trimmed.startsWith('## ')) {
                      return (
                        <h2 key={idx} className="pt-2 font-sans text-base font-semibold text-sky-300">
                          {trimmed.replace(/^#{2,3}\s+/, '')}
                        </h2>
                      );
                    }
                    return (
                      <p key={idx} className="whitespace-pre-wrap text-slate-200">
                        {trimmed}
                      </p>
                    );
                  })}
                </article>
              ) : (
                <div className="space-y-4 text-xs leading-relaxed">
                  <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-4">
                    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                      Zero-AI Slop Gate Telemetry
                    </div>
                    <pre className="whitespace-pre-wrap font-mono text-[11px] text-slate-200">
                      {readerView.data.slopGateReport}
                    </pre>
                  </div>
                  <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 p-4">
                    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                      Comparative Craft Auditor Critique
                    </div>
                    <div className="whitespace-pre-wrap text-slate-200">{readerView.data.auditorCritique}</div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
