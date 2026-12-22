import { useMemo } from 'react';
import { GitCompare, X } from 'lucide-react';
import { computeWordDiff } from '@/engine/diffEngine';
import { useStudioStore } from '@/store/useStudioStore';

export function DiffViewerModal() {
  const nodes = useStudioStore((s) => s.nodes);
  const edges = useStudioStore((s) => s.edges);
  const diffTargetNodeId = useStudioStore((s) => s.diffTargetNodeId);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);

  const targetNode = useMemo(
    () =>
      nodes.find((n) => n.id === diffTargetNodeId) ??
      nodes.find((n) => n.data.nodeType === 'surgicalRewriter'),
    [nodes, diffTargetNodeId]
  );

  const beforeText = useMemo(() => {
    if (!targetNode) return '';
    const proseEdges = edges.filter(
      (e) => e.target === targetNode.id && e.targetHandle === 'in-prose'
    );
    return proseEdges
      .map((e) => nodes.find((n) => n.id === e.source)?.data.output ?? '')
      .filter(Boolean)
      .join('\n\n');
  }, [edges, nodes, targetNode]);

  const afterText = targetNode?.data.output ?? '';

  const segments = useMemo(() => computeWordDiff(beforeText, afterText), [beforeText, afterText]);

  const stats = useMemo(() => {
    let added = 0;
    let removed = 0;
    for (const seg of segments) {
      const w = seg.text.trim() ? seg.text.trim().split(/\s+/).length : 0;
      if (seg.type === 'added') added += w;
      if (seg.type === 'removed') removed += w;
    }
    return { added, removed };
  }, [segments]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <GitCompare className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Surgical Rewrite Diff - {targetNode?.data.title ?? 'Rewriter'}
              </h2>
              <div className="mt-0.5 flex items-center gap-3 text-xs">
                <span className="text-emerald-400">+{stats.added} added words</span>
                <span className="text-rose-400">-{stats.removed} removed words</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="Close diff viewer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto bg-slate-950/80 p-6 font-serif text-base leading-8 text-slate-200">
          {!beforeText && !afterText ? (
            <p className="font-sans text-sm text-slate-400">
              Run the pipeline first to compare the incoming draft against the Surgical Rewriter output.
            </p>
          ) : (
            <div className="whitespace-pre-wrap">
              {segments.map((seg, i) => {
                if (seg.type === 'added') {
                  return (
                    <span
                      key={i}
                      className="rounded bg-emerald-500/20 px-0.5 text-emerald-200 underline decoration-emerald-500/60"
                    >
                      {seg.text}
                    </span>
                  );
                }
                if (seg.type === 'removed') {
                  return (
                    <span
                      key={i}
                      className="rounded bg-rose-500/20 px-0.5 text-rose-300 line-through decoration-rose-400"
                    >
                      {seg.text}
                    </span>
                  );
                }
                return <span key={i}>{seg.text}</span>;
              })}
            </div>
          )}
        </div>

        <div className="flex justify-end border-t border-slate-800 bg-slate-900 px-6 py-3">
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="rounded-lg bg-slate-800 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
