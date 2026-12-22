import { AlertTriangle, Camera, Trash2, X } from 'lucide-react';
import { useStudioStore } from '@/store/useStudioStore';

export function ClearConfirmModal() {
  const nodes = useStudioStore((s) => s.nodes);
  const edges = useStudioStore((s) => s.edges);
  const projectTitle = useStudioStore((s) => s.projectTitle);
  const saveSnapshot = useStudioStore((s) => s.saveSnapshot);
  const clearGraph = useStudioStore((s) => s.clearGraph);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const showToast = useStudioStore((s) => s.showToast);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2 text-rose-300">
            <AlertTriangle className="h-5 w-5" />
            <h2 className="text-sm font-semibold">Clear Workspace?</h2>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="Cancel clear"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4 text-xs leading-relaxed text-slate-300">
          <p>
            This will remove all <strong className="text-slate-100">{nodes.length} nodes</strong> and{' '}
            <strong className="text-slate-100">{edges.length} wires</strong> from{' '}
            <span className="text-sky-300">{projectTitle}</span>.
          </p>
          <p className="text-slate-400">
            You can save a local snapshot first or reload any of the 26 presets at any time.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800 bg-slate-950/60 px-5 py-3.5">
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              saveSnapshot(`Before Clear: ${projectTitle}`);
              clearGraph();
              showToast('Saved snapshot and cleared canvas.');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/25"
          >
            <Camera className="h-3.5 w-3.5" />
            Snapshot &amp; Clear
          </button>
          <button
            type="button"
            onClick={() => {
              clearGraph();
              showToast('Canvas cleared.');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Canvas
          </button>
        </div>
      </div>
    </div>
  );
}
