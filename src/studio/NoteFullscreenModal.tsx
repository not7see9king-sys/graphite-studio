import { useEffect } from 'react';
import { Download, Minimize2, StickyNote, X } from 'lucide-react';
import { countWords } from '@/engine/voiceDnaAnalyzer';
import { useStudioStore } from '@/store/useStudioStore';

const NOTE_PALETTES: Record<string, { bg: string; border: string; badge: string; dot: string }> = {
  Amber: {
    bg: 'bg-amber-950/30',
    border: 'border-amber-500/40',
    badge: 'bg-amber-500/20 text-amber-200 border-amber-500/40',
    dot: 'bg-amber-400',
  },
  Emerald: {
    bg: 'bg-emerald-950/30',
    border: 'border-emerald-500/40',
    badge: 'bg-emerald-500/20 text-emerald-200 border-emerald-500/40',
    dot: 'bg-emerald-400',
  },
  Sky: {
    bg: 'bg-sky-950/30',
    border: 'border-sky-500/40',
    badge: 'bg-sky-500/20 text-sky-200 border-sky-500/40',
    dot: 'bg-sky-400',
  },
  Rose: {
    bg: 'bg-rose-950/30',
    border: 'border-rose-500/40',
    badge: 'bg-rose-500/20 text-rose-200 border-rose-500/40',
    dot: 'bg-rose-400',
  },
  Slate: {
    bg: 'bg-slate-900/90',
    border: 'border-slate-600/50',
    badge: 'bg-slate-700/50 text-slate-200 border-slate-500/40',
    dot: 'bg-slate-400',
  },
};

export function NoteFullscreenModal() {
  const targetId = useStudioStore((s) => s.noteFullscreenNodeId);
  const node = useStudioStore((s) => s.nodes.find((n) => n.id === targetId));
  const updateNodeData = useStudioStore((s) => s.updateNodeData);
  const updateNodeField = useStudioStore((s) => s.updateNodeField);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const showToast = useStudioStore((s) => s.showToast);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setActiveModal]);

  if (!node || !targetId) return null;

  const noteColor = String(node.data.fields.noteColor || 'Amber');
  const body = String(node.data.fields.body || '');
  const palette = NOTE_PALETTES[noteColor] ?? NOTE_PALETTES.Amber;
  const words = countWords(body);

  const handleExport = () => {
    const slug = (node.data.title || 'note').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const blob = new Blob([`# ${node.data.title}\n\n${body}\n`], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported note "${slug}.md".`);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950/95 backdrop-blur-md">
      {/* Top Bar */}
      <div className={`flex flex-wrap items-center justify-between gap-3 border-b px-6 py-3.5 ${palette.border} ${palette.bg}`}>
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <StickyNote className="h-5 w-5 shrink-0 text-amber-400" />
          <input
            type="text"
            value={node.data.title}
            onChange={(e) => updateNodeData(targetId, { title: e.target.value })}
            placeholder="Note title..."
            className="min-w-0 flex-1 bg-transparent text-base font-semibold text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          {/* Colour Swatches */}
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1.5">
            {Object.keys(NOTE_PALETTES).map((colorName) => (
              <button
                key={colorName}
                type="button"
                onClick={() => updateNodeField(targetId, 'noteColor', colorName)}
                title={`${colorName} note`}
                className={`h-4 w-4 rounded-full transition-transform ${NOTE_PALETTES[colorName].dot} ${
                  noteColor === colorName ? 'scale-125 ring-2 ring-white' : 'opacity-65 hover:opacity-100'
                }`}
              />
            ))}
          </div>

          <span className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs text-slate-300">
            {words.toLocaleString()} words · {body.length.toLocaleString()} chars
          </span>

          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            Export .md
          </button>

          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            Exit Full Screen
          </button>

          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="Close full-screen note"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Distraction-free Note Body */}
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-6">
        <textarea
          autoFocus
          value={body}
          onChange={(e) => updateNodeField(targetId, 'body', e.target.value)}
          placeholder="Write scratch notes, ideas, research reminders, or checklists here... Attaching this note to any canvas node is purely visual and never alters that node's output."
          className={`flex-1 resize-none rounded-2xl border p-6 font-sans text-base leading-relaxed text-slate-100 placeholder:text-slate-500 focus:outline-none ${palette.border} ${palette.bg}`}
        />
      </div>
    </div>
  );
}
