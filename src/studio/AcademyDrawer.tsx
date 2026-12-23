import { useMemo, useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, GraduationCap, Plus, Search, X } from 'lucide-react';
import type { NodeTypeId } from '@/engine/types';
import { useStudioStore } from '@/store/useStudioStore';
import { ACADEMY_LESSONS, DUMMIES_NODE_GUIDE } from './academyContent';

export function AcademyDrawer() {
  const setRightDrawer = useStudioStore((s) => s.setRightDrawer);
  const addNode = useStudioStore((s) => s.addNode);
  const showToast = useStudioStore((s) => s.showToast);

  const [tab, setTab] = useState<'lessons' | 'dummies'>('lessons');
  const [openId, setOpenId] = useState<string>(ACADEMY_LESSONS[0]?.id ?? '');
  const [openGuideNum, setOpenGuideNum] = useState<number>(1);
  const [guideQuery, setGuideQuery] = useState('');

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
              Anti-slop craft lessons &amp; 35-Node Beginner&apos;s Guide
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
      <div className="grid grid-cols-2 gap-1 border-b border-slate-800 bg-slate-900/60 p-1.5 text-xs font-medium">
        <button
          type="button"
          onClick={() => setTab('lessons')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 ${
            tab === 'lessons' ? 'bg-amber-500/20 text-amber-200' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <GraduationCap className="h-3.5 w-3.5" />
          Craft Lessons ({ACADEMY_LESSONS.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('dummies')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 ${
            tab === 'dummies' ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" />
          For Dummies ({DUMMIES_NODE_GUIDE.length})
        </button>
      </div>

      {tab === 'lessons' ? (
        <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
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
    </aside>
  );
}
