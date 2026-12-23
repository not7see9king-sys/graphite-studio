import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  BookOpen,
  Brain,
  FilePlus,
  FileText,
  FolderOpen,
  GripVertical,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { getPlatformAdapter, pickStudioFile } from '@/adapters';
import { extractDocumentFromFile } from '@/engine/documentImporter';
import type { NodeCategory, NodeTypeId } from '@/engine/types';
import { NODE_LIST } from '@/nodes/registry';
import { useStudioStore } from '@/store/useStudioStore';

const CATEGORY_META: Array<{ id: NodeCategory; label: string; dot: string; description: string }> = [
  { id: 'context', label: 'Context & Canon', dot: 'bg-emerald-400', description: 'Worlds, characters, lore, memory, drafts' },
  { id: 'craft', label: 'Craft & Structure', dot: 'bg-purple-400', description: 'Voice DNA, blacklists, beats, D&D, comics' },
  { id: 'execution', label: 'Execution & Audit', dot: 'bg-sky-400', description: 'Chat Architect, drafters, Slop Gate, Legal Audit' },
  { id: 'office', label: 'Office, Notes, Calendar & Web', dot: 'bg-amber-400', description: 'Sticky Notes, Calendar, Google Workspace, Email, Web Browser, Word, Excel, SQLite' },
  { id: 'output', label: 'Output & Bridges', dot: 'bg-slate-300', description: 'Manuscript Studio & webhooks' },
];

export function NodePaletteDrawer() {
  const projectRoot = useStudioStore((s) => s.projectRoot);
  const activeDocumentPath = useStudioStore((s) => s.activeDocumentPath);
  const folderReport = useStudioStore((s) => s.folderReport);
  const folderScanning = useStudioStore((s) => s.folderScanning);
  const nodes = useStudioStore((s) => s.nodes);
  const addNode = useStudioStore((s) => s.addNode);
  const updateNodeData = useStudioStore((s) => s.updateNodeData);
  const updateNodeField = useStudioStore((s) => s.updateNodeField);
  const setProjectRoot = useStudioStore((s) => s.setProjectRoot);
  const setActiveDocumentPath = useStudioStore((s) => s.setActiveDocumentPath);
  const setLeftDrawerOpen = useStudioStore((s) => s.setLeftDrawerOpen);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const startDocumentImport = useStudioStore((s) => s.startDocumentImport);
  const scanProjectFolder = useStudioStore((s) => s.scanProjectFolder);
  const applyFolderLearningToCanvas = useStudioStore((s) => s.applyFolderLearningToCanvas);
  const showToast = useStudioStore((s) => s.showToast);

  const [tab, setTab] = useState<'nodes' | 'binder'>('nodes');
  const [query, setQuery] = useState('');
  const importFileRef = useRef<HTMLInputElement | null>(null);

  // Project Binder state
  const [files, setFiles] = useState<string[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [newChapterName, setNewChapterName] = useState('');

  const filteredByCategory = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CATEGORY_META.map((cat) => ({
      ...cat,
      items: NODE_LIST.filter(
        (n) =>
          n.category === cat.id &&
          (!q ||
            n.label.toLowerCase().includes(q) ||
            n.craftTip.toLowerCase().includes(q) ||
            n.type.toLowerCase().includes(q))
      ),
    }));
  }, [query]);

  const refreshFiles = useCallback(async () => {
    if (!projectRoot) {
      setFiles([]);
      return;
    }
    setLoadingFiles(true);
    try {
      const list = await getPlatformAdapter().listProjectFiles(projectRoot);
      setFiles(
        list.filter((f) => /\.(md|txt|fountain|json)$/i.test(f)).sort((a, b) => a.localeCompare(b))
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to list project files.');
    } finally {
      setLoadingFiles(false);
    }
  }, [projectRoot, showToast]);

  useEffect(() => {
    if (tab === 'binder' && projectRoot) {
      void refreshFiles();
    }
  }, [tab, projectRoot, refreshFiles]);

  const handleLinkFolder = async () => {
    const folder = await getPlatformAdapter().openProjectFolder();
    if (folder) {
      setProjectRoot(folder);
      showToast(`Project binder linked: ${folder} - scanning locally (Zero-AI)...`);
      void scanProjectFolder(folder);
    }
  };

  const handleImportDraftFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const doc = await extractDocumentFromFile(file);
      startDocumentImport(doc);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to extract text from document.');
    }
  };

  const handleCreateChapter = async () => {
    let root = projectRoot;
    if (!root) {
      root = await getPlatformAdapter().openProjectFolder();
      if (!root) return;
      setProjectRoot(root);
    }
    const rawName = newChapterName.trim() || `chapters/chapter-${String(files.length + 1).padStart(2, '0')}.md`;
    const relPath = /\.[a-z0-9]+$/i.test(rawName) ? rawName : `${rawName}.md`;
    const title = relPath.split('/').pop()?.replace(/\.[^.]+$/, '') || 'Chapter';
    try {
      await getPlatformAdapter().writeTextFile(root, relPath, `# ${title}\n\n`);
      setNewChapterName('');
      setActiveDocumentPath(relPath);
      await refreshFiles();
      showToast(`Created ${relPath} in Project Binder.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create chapter.');
    }
  };

  const handleOpenInZen = async (relPath: string) => {
    if (!projectRoot) return;
    try {
      const content = await getPlatformAdapter().readTextFile(projectRoot, relPath);
      let msNode = nodes.find((n) => n.data.nodeType === 'manuscriptStudio');
      let targetId = msNode?.id;
      if (!targetId) {
        targetId = addNode('manuscriptStudio');
      }
      const docTitle = relPath.split('/').pop()?.replace(/\.[^.]+$/, '') || relPath;
      updateNodeField(targetId, 'title', docTitle);
      updateNodeField(targetId, 'manualDraft', content);
      updateNodeData(targetId, { output: content, title: `Binder: ${docTitle}` });
      setActiveDocumentPath(relPath);
      setActiveModal('zen', targetId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : `Failed to open ${relPath}`);
    }
  };

  const handleAttachAsCanon = async (relPath: string) => {
    if (!projectRoot) return;
    try {
      const content = await getPlatformAdapter().readTextFile(projectRoot, relPath);
      const id = addNode('researchFileLock');
      const label = relPath.split('/').pop() || relPath;
      updateNodeData(id, { title: `File: ${label}` });
      updateNodeField(id, 'label', label);
      updateNodeField(id, 'filePath', relPath);
      updateNodeField(id, 'content', content);
      showToast(`Attached ${relPath} onto canvas as a Canon/Research Lock.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : `Failed to read ${relPath}`);
    }
  };

  const handleSaveActiveToBinder = async () => {
    if (!projectRoot || !activeDocumentPath) {
      showToast('Select or create a chapter in the Binder first.');
      return;
    }
    const msNode = nodes.find((n) => n.data.nodeType === 'manuscriptStudio');
    const prose = msNode?.data.output || String(msNode?.data.fields.manualDraft || '');
    try {
      await getPlatformAdapter().writeTextFile(projectRoot, activeDocumentPath, prose);
      showToast(`Saved Manuscript Studio into ${activeDocumentPath}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed.');
    }
  };

  const handleDragStart = (event: DragEvent<HTMLButtonElement>, nodeType: NodeTypeId) => {
    event.dataTransfer.setData('application/prosegraph-node', nodeType);
    event.dataTransfer.effectAllowed = 'move';
  };

  return (
    <aside className="flex h-full w-72 shrink-0 flex-col border-r border-slate-800 bg-slate-950/95">
      <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-3">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            {tab === 'nodes' ? `Node Palette (${NODE_LIST.length})` : `Project Binder (${files.length})`}
          </h2>
          <p className="text-[11px] text-slate-500">
            {tab === 'nodes' ? 'Click or drag onto canvas' : 'Multi-chapter folder documents'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setLeftDrawerOpen(false)}
          className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          title="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Tab Switcher */}
      <div className="grid grid-cols-2 border-b border-slate-800 bg-slate-900/60 p-1.5 text-xs font-medium">
        <button
          type="button"
          onClick={() => setTab('nodes')}
          className={`rounded-lg py-1.5 ${
            tab === 'nodes' ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Nodes ({NODE_LIST.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('binder')}
          className={`rounded-lg py-1.5 ${
            tab === 'binder' ? 'bg-emerald-500/20 text-emerald-200' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Binder ({files.length})
        </button>
      </div>

      {tab === 'nodes' ? (
        <>
          <div className="space-y-2 border-b border-slate-800/80 p-3">
            <button
              type="button"
              onClick={() =>
                void pickStudioFile(
                  {
                    title: 'Import Draft (.md, .docx, .txt, .pdf, .fountain)',
                    extensions: ['md', 'markdown', 'docx', 'txt', 'pdf', 'fountain'],
                  },
                  importFileRef.current,
                  (file) => void handleImportDraftFile(file)
                )
              }
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/25"
            >
              <Upload className="h-3.5 w-3.5" />
              Import Draft (.md / .docx / .txt / .pdf)
            </button>
            <input
              ref={importFileRef}
              type="file"
              accept=".md,.markdown,.txt,.fountain,.docx,.pdf"
              className="hidden"
              onChange={(e) => {
                void handleImportDraftFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Filter ${NODE_LIST.length} nodes...`}
                className="w-full rounded-lg border border-slate-800 bg-slate-900 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-3">
            {filteredByCategory.map((group) => {
              if (group.items.length === 0) return null;
              return (
                <div key={group.id}>
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className={`h-2 w-2 rounded-full ${group.dot}`} />
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                        {group.label}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-500">{group.items.length}</span>
                  </div>

                  <div className="space-y-1.5">
                    {group.items.map((def) => (
                      <button
                        key={def.type}
                        type="button"
                        draggable
                        onDragStart={(e) => handleDragStart(e, def.type)}
                        onClick={() => {
                          addNode(def.type);
                          showToast(`Added ${def.label}`);
                        }}
                        className="group flex w-full items-start justify-between gap-2 rounded-lg border border-slate-800/90 bg-slate-900/75 px-2.5 py-2 text-left transition-colors hover:border-sky-500/40 hover:bg-slate-900"
                      >
                        <div className="flex min-w-0 items-start gap-2">
                          <GripVertical className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-600 group-hover:text-slate-400" />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-medium text-slate-100">
                              {def.label}
                            </div>
                            <div className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-slate-400">
                              {def.craftTip}
                            </div>
                          </div>
                        </div>
                        <Plus className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500 group-hover:text-sky-400" />
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="flex flex-1 flex-col overflow-hidden">
          {!projectRoot ? (
            <div className="flex flex-1 flex-col items-center justify-center p-5 text-center">
              <FolderOpen className="h-8 w-8 text-emerald-400/80" />
              <p className="mt-2 text-xs font-semibold text-slate-200">No Project Folder Linked</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                Link a local folder to organise chapters, scripts, and canon notes sharing one Graphite canvas.
              </p>
              <button
                type="button"
                onClick={() => void handleLinkFolder()}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                Open Project Folder
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-2 border-b border-slate-800 p-3">
                <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400">
                  <span className="truncate" title={projectRoot}>
                    {projectRoot}
                  </span>
                  <button
                    type="button"
                    onClick={() => void refreshFiles()}
                    className="rounded p-1 hover:bg-slate-800 hover:text-slate-200"
                    title="Refresh files"
                  >
                    <RefreshCw className={`h-3 w-3 ${loadingFiles ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newChapterName}
                    onChange={(e) => setNewChapterName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleCreateChapter();
                    }}
                    placeholder="chapters/ch-01.md"
                    className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCreateChapter()}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                    title="Create new chapter/document"
                  >
                    <FilePlus className="h-3.5 w-3.5" />
                    New
                  </button>
                </div>

                {activeDocumentPath && (
                  <button
                    type="button"
                    onClick={() => void handleSaveActiveToBinder()}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save Manuscript -&gt; {activeDocumentPath.split('/').pop()}
                  </button>
                )}

                {/* Zero-AI Folder Learning Panel */}
                <div className="rounded-lg border border-purple-500/30 bg-purple-950/25 p-2.5 text-[11px]">
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 font-semibold text-purple-200">
                      <Brain className="h-3.5 w-3.5 text-purple-400" />
                      Zero-AI Folder Learner
                    </span>
                    <button
                      type="button"
                      disabled={folderScanning}
                      onClick={() => void scanProjectFolder()}
                      className="rounded border border-purple-500/40 bg-purple-500/15 px-1.5 py-0.5 text-[10px] font-medium text-purple-200 hover:bg-purple-500/25 disabled:opacity-40"
                    >
                      {folderScanning ? 'Scanning...' : 'Scan Folder'}
                    </button>
                  </div>
                  {folderReport ? (
                    <div className="mt-1.5 space-y-1.5 text-[10px] text-slate-300">
                      <div>
                        Scanned <strong>{folderReport.filesScanned}</strong> files (~{folderReport.totalWords.toLocaleString()} words) - Voice: <strong>{folderReport.voiceMetrics.rhythmProfile}</strong> ({folderReport.voiceMetrics.avgSentenceLength}w avg)
                      </div>
                      {folderReport.topEntities.length > 0 && (
                        <div className="line-clamp-2 text-slate-400">
                          Entities: {folderReport.topEntities.slice(0, 6).map((e) => e.name).join(', ')}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={applyFolderLearningToCanvas}
                        className="inline-flex w-full items-center justify-center gap-1 rounded bg-purple-500/25 py-1 text-[10px] font-semibold text-purple-100 hover:bg-purple-500/35"
                      >
                        <Sparkles className="h-3 w-3" />
                        + Add Memory Bank &amp; Voice DNA
                      </button>
                    </div>
                  ) : (
                    <p className="mt-1 text-[10px] text-slate-400">
                      Extracts Voice DNA, recurring entities, lore index, and slop habits locally with zero AI.
                    </p>
                  )}
                </div>
              </div>

              <div className="flex-1 space-y-1.5 overflow-y-auto p-3">
                {files.length === 0 ? (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-center text-xs text-slate-400">
                    No `.md`, `.txt`, or `.fountain` files yet. Create your first chapter above.
                  </div>
                ) : (
                  files.map((relPath) => {
                    const isActive = relPath === activeDocumentPath;
                    return (
                      <div
                        key={relPath}
                        className={`rounded-lg border p-2.5 text-xs ${
                          isActive
                            ? 'border-emerald-400/60 bg-emerald-500/10'
                            : 'border-slate-800 bg-slate-900/75'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-medium text-slate-100">
                          <FileText className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          <span className="truncate" title={relPath}>
                            {relPath}
                          </span>
                        </div>
                        <div className="mt-2 flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleOpenInZen(relPath)}
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded bg-sky-500/20 px-2 py-1 text-[10px] font-medium text-sky-200 hover:bg-sky-500/30"
                          >
                            <BookOpen className="h-3 w-3" />
                            Zen Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleAttachAsCanon(relPath)}
                            className="rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-700"
                          >
                            + Canon Node
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      )}
    </aside>
  );
}
