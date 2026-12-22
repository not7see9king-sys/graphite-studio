import { useRef, useState, type ChangeEvent } from 'react';
import { Camera, Download, History, RotateCcw, Trash2, Upload, X } from 'lucide-react';
import { exportWorkflowBundle } from '@/engine/exporters';
import type { StudioEdge, StudioNode } from '@/engine/types';
import { useStudioStore } from '@/store/useStudioStore';

export function SnapshotsModal() {
  const projectTitle = useStudioStore((s) => s.projectTitle);
  const nodes = useStudioStore((s) => s.nodes);
  const edges = useStudioStore((s) => s.edges);
  const snapshots = useStudioStore((s) => s.snapshots);
  const saveSnapshot = useStudioStore((s) => s.saveSnapshot);
  const restoreSnapshot = useStudioStore((s) => s.restoreSnapshot);
  const deleteSnapshot = useStudioStore((s) => s.deleteSnapshot);
  const setNodes = useStudioStore((s) => s.setNodes);
  const setEdges = useStudioStore((s) => s.setEdges);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const showToast = useStudioStore((s) => s.showToast);

  const [name, setName] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSave = () => {
    saveSnapshot(name || `${projectTitle} (${new Date().toLocaleTimeString()})`);
    setName('');
    showToast('Saved graph snapshot locally.');
  };

  const handleExportJson = () => {
    const json = exportWorkflowBundle(projectTitle, nodes, edges);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const slug = projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'workflow';
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.graphite.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Exported ${slug}.graphite.json (secrets stripped).`);
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw) as { name?: string; nodes?: StudioNode[]; edges?: StudioEdge[] };
      if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
        throw new Error('Invalid .prosegraph.json bundle format.');
      }
      setNodes(parsed.nodes);
      setEdges(parsed.edges);
      useStudioStore.setState({ projectTitle: parsed.name || file.name, activePresetId: null });
      setActiveModal(null);
      showToast(`Imported workflow "${parsed.name || file.name}" (${parsed.nodes.length} nodes).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to import bundle.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <History className="h-5 w-5 text-sky-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-100">Snapshots &amp; Graph Bundles</h2>
              <p className="text-xs text-slate-400">
                Save local restore points or export/import `.graphite.json` / `.prosegraph.json` workflows.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="Close snapshots"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Save + Import/Export Bar */}
        <div className="space-y-3 border-b border-slate-800 bg-slate-950/60 px-6 py-4">
          <div className="flex gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Snapshot name (e.g. Draft v2 before rewrite)..."
              className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
            >
              <Camera className="h-3.5 w-3.5" />
              Save Snapshot
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              Export .graphite.json
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
            >
              <Upload className="h-3.5 w-3.5" />
              Import .json Bundle
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={(e) => void handleImportFile(e)}
              className="hidden"
            />
          </div>
        </div>

        {/* Saved Snapshots List */}
        <div className="flex-1 space-y-2 overflow-y-auto p-6">
          {snapshots.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-6 text-center text-xs text-slate-400">
              No snapshots saved yet. Save a checkpoint before making major structural changes.
            </div>
          ) : (
            snapshots.map((snap) => (
              <div
                key={snap.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-slate-100">{snap.name}</div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    {new Date(snap.createdAt).toLocaleString()} - {snap.nodes.length} nodes, {snap.edges.length} wires
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      restoreSnapshot(snap.id);
                      showToast(`Restored snapshot "${snap.name}".`);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/30"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restore
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteSnapshot(snap.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                    title="Delete snapshot"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
