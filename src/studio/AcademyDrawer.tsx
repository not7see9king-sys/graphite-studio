import { useState } from 'react';
import { ChevronDown, ChevronUp, GraduationCap, X } from 'lucide-react';
import { ACADEMY_LESSONS } from './academyContent';
import { useStudioStore } from '@/store/useStudioStore';

export function AcademyDrawer() {
  const setRightDrawer = useStudioStore((s) => s.setRightDrawer);
  const [openId, setOpenId] = useState<string>(ACADEMY_LESSONS[0]?.id ?? '');

  return (
    <aside className="flex h-full w-96 shrink-0 flex-col border-l border-slate-800 bg-slate-950/95">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <GraduationCap className="h-4 w-4 text-amber-400" />
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Writing Craft Academy ({ACADEMY_LESSONS.length})
            </h2>
            <p className="text-[11px] text-slate-500">Concrete anti-slop &amp; structure lessons</p>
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

                  <ul className="space-y-1.5 pl-4 text-[11px] text-slate-300 list-disc">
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
    </aside>
  );
}
