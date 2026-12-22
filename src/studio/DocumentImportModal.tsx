import { useState } from 'react';
import {
  Bot,
  Database,
  FileCheck2,
  FilePlus2,
  FileText,
  PenLine,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { useStudioStore, type DocumentImportAction } from '@/store/useStudioStore';

const WORKFLOW_OPTIONS: Array<{
  id: DocumentImportAction;
  title: string;
  subtitle: string;
  nodesSummary: string;
  accent: string;
  icon: typeof ShieldAlert;
}> = [
  {
    id: 'audit',
    title: 'Full Audit & Surgical Rewrite',
    subtitle: 'Score for AI slop, run Hostile Line Editor, and surgically rewrite weak passages.',
    nodesSummary: 'Imported Draft -> Voice DNA + Blacklist -> Slop Gate + Hostile Auditor -> Surgical Rewriter -> Manuscript',
    accent: 'border-orange-500/40 bg-orange-500/10 hover:bg-orange-500/20 text-orange-200',
    icon: ShieldAlert,
  },
  {
    id: 'edit',
    title: 'Line Edit & Polish',
    subtitle: 'Tighten cadence, strip filter verbs, and polish prose while keeping your structure intact.',
    nodesSummary: 'Imported Draft -> Voice Rules -> Zero-AI Slop Gate -> Surgical Rewriter -> Final Manuscript',
    accent: 'border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-200',
    icon: PenLine,
  },
  {
    id: 'review',
    title: 'Editorial Review & Chat Critique',
    subtitle: 'Attach an interactive AI Chat Architect + Hostile Auditor to critique and workshop the draft.',
    nodesSummary: 'Imported Draft -> Hostile Auditor + AI Chat Architect + Fresh Memory Bank',
    accent: 'border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-200',
    icon: Bot,
  },
  {
    id: 'expand',
    title: 'Expand & Continue Draft',
    subtitle: 'Distil your draft into a Memory Bank, plan next beats, and generate the next section cleanly.',
    nodesSummary: 'Imported Draft -> Memory Bank + Beat Sheet -> AI Synthesizer -> Slop Gate -> Manuscript',
    accent: 'border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-200',
    icon: Sparkles,
  },
  {
    id: 'extract',
    title: 'Extract Canon, Lore & Memory',
    subtitle: 'Distil facts, style rules, injuries, and inventory into a reusable Memory Bank + Timeline Delta.',
    nodesSummary: 'Imported Draft -> Auto-Absorbed Memory Bank + Timeline State Delta + Chat Architect',
    accent: 'border-purple-500/40 bg-purple-500/10 hover:bg-purple-500/20 text-purple-200',
    icon: Database,
  },
  {
    id: 'attach',
    title: 'Attach Draft Node Only',
    subtitle: 'Place the document on your current canvas as an Existing Draft node to wire manually.',
    nodesSummary: 'Imported Draft node only (keeps your existing graph untouched)',
    accent: 'border-slate-700 bg-slate-900/80 hover:bg-slate-800 text-slate-200',
    icon: FilePlus2,
  },
];

export function DocumentImportModal() {
  const pendingImport = useStudioStore((s) => s.pendingImport);
  const applyDocumentImport = useStudioStore((s) => s.applyDocumentImport);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);

  const [replaceCanvas, setReplaceCanvas] = useState(true);
  const [customTitle, setCustomTitle] = useState(pendingImport?.title ?? 'Imported Draft');

  if (!pendingImport) return null;

  const handleChoose = (action: DocumentImportAction) => {
    void applyDocumentImport(action, action === 'attach' ? false : replaceCanvas, customTitle.trim() || pendingImport.title);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <FileCheck2 className="h-5 w-5 text-sky-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                What would you like to do with this document?
              </h2>
              <p className="text-xs text-slate-400">
                Graphite will populate and wire the matching nodes onto your canvas automatically.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="Close document import"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {/* Document Summary Card */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-sky-400" />
                <span className="text-xs font-semibold text-slate-100">{pendingImport.filename}</span>
                <span className="rounded border border-sky-500/30 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-sky-300">
                  .{pendingImport.format}
                </span>
              </div>
              <span className="text-xs font-medium text-emerald-300">
                {pendingImport.wordCount.toLocaleString()} words extracted
              </span>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Draft Title</label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={replaceCanvas}
                    onChange={(e) => setReplaceCanvas(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-950 text-sky-500"
                  />
                  Start clean canvas for this workflow
                </label>
              </div>
            </div>

            <p className="mt-3 line-clamp-3 rounded-lg border border-slate-800/80 bg-slate-900/70 p-2.5 font-mono text-[11px] leading-relaxed text-slate-400">
              {pendingImport.content.slice(0, 320)}
              {pendingImport.content.length > 320 ? '...' : ''}
            </p>
          </div>

          {/* Action Cards */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {WORKFLOW_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleChoose(opt.id)}
                  className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-colors ${opt.accent}`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="text-xs font-semibold">{opt.title}</span>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed opacity-90">{opt.subtitle}</p>
                  </div>
                  <div className="mt-2.5 border-t border-current/15 pt-2 text-[10px] opacity-75">
                    {opt.nodesSummary}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
