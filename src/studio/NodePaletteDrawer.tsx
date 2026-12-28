import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  BookOpen,
  Brain,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FilePlus,
  FileText,
  Folder,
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
import type { DirectoryEntryInfo } from '@/adapters/types';
import { extractDocumentFromFile } from '@/engine/documentImporter';
import type { NodeCategory, NodeTypeId, WorkspacePackId } from '@/engine/types';
import { NODE_LIST } from '@/nodes/registry';
import {
  areAllFolded,
  foldAllCategories,
  isCategoryFolded,
  readFoldState,
  toggleCategoryFold,
  type FoldState,
} from '@/studio/paletteFold';
import { useStudioStore } from '@/store/useStudioStore';

const PACK_PILLS: Array<{ id: WorkspacePackId; label: string; activeClass: string }> = [
  { id: 'core', label: 'Core', activeClass: 'border-sky-400/60 bg-sky-500/20 text-sky-200' },
  { id: 'pro', label: 'Pro', activeClass: 'border-indigo-400/60 bg-indigo-500/20 text-indigo-200' },
  { id: 'legal', label: 'Legal', activeClass: 'border-amber-400/60 bg-amber-500/20 text-amber-200' },
  { id: 'pm', label: 'PM & Ops', activeClass: 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200' },
];

const CATEGORY_META: Array<{ id: NodeCategory; label: string; dot: string; description: string }> = [
  { id: 'context', label: 'Context & Canon', dot: 'bg-emerald-400', description: 'Worlds, characters, lore, memory, drafts' },
  { id: 'craft', label: 'Craft & Structure', dot: 'bg-purple-400', description: 'Voice DNA, blacklists, beats, D&D, comics' },
  { id: 'execution', label: 'Execution & Audit', dot: 'bg-sky-400', description: 'Chat Architect, drafters, Slop Gate, Legal Audit' },
  { id: 'office', label: 'Office, Notes, Calendar & Web', dot: 'bg-amber-400', description: 'Sticky Notes, Calendar, Billing, Invoices, Messaging, Google, Email, Web, Word, Excel, SQLite' },
  { id: 'output', label: 'Output & Bridges', dot: 'bg-slate-300', description: 'Manuscript Studio & webhooks' },
];

const PALETTE_FOLD_KEY = 'graphite.palette.collapsedCategories';

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function NodePaletteDrawer() {
  const projectRoot = useStudioStore((s) => s.projectRoot);
  const activeDocumentPath = useStudioStore((s) => s.activeDocumentPath);
  const folderReport = useStudioStore((s) => s.folderReport);
  const folderScanning = useStudioStore((s) => s.folderScanning);
  const nodes = useStudioStore((s) => s.nodes);
  const enabledPacks = useStudioStore((s) => s.enabledPacks);
  const toggleWorkspacePack = useStudioStore((s) => s.toggleWorkspacePack);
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

  // Foldable palette categories. Absent key = expanded, so the palette reads as it
  // always has until the writer collapses something. Hydrated in an effect rather
  // than a state initialiser: this component is rendered to static markup in the
  // node-environment tests, where `window` does not exist.
  const [collapsedCats, setCollapsedCats] = useState<FoldState>({});
  useEffect(() => {
    try {
      setCollapsedCats(readFoldState(window.localStorage.getItem(PALETTE_FOLD_KEY)));
    } catch {
      /* private mode: start fully expanded */
    }
  }, []);
  const persistCats = useCallback((next: FoldState) => {
    setCollapsedCats(next);
    try {
      window.localStorage.setItem(PALETTE_FOLD_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable: folding still works for this session */
    }
  }, []);

  // File Explorer Binder state (lazy per-folder tree so 10,000-file folders stay instantaneous)
  const [dirEntriesMap, setDirEntriesMap] = useState<Record<string, DirectoryEntryInfo[]>>({});
  const [expandedDirs, setExpandedDirs] = useState<Record<string, boolean>>({});
  const [loadingDir, setLoadingDir] = useState<string | null>(null);
  const [binderFilter, setBinderFilter] = useState('');
  const [newChapterName, setNewChapterName] = useState('');

  const visibleNodes = useMemo(
    () => NODE_LIST.filter((n) => enabledPacks.includes(n.pack ?? 'core')),
    [enabledPacks]
  );

  const filteredByCategory = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CATEGORY_META.map((cat) => ({
      ...cat,
      items: visibleNodes.filter(
        (n) =>
          n.category === cat.id &&
          (!q ||
            n.label.toLowerCase().includes(q) ||
            n.craftTip.toLowerCase().includes(q) ||
            n.type.toLowerCase().includes(q))
      ),
    }));
  }, [query, visibleNodes]);

  const searching = query.trim().length > 0;
  const groupsWithItems = filteredByCategory.filter((g) => g.items.length > 0);
  const groupedNodeCount = groupsWithItems.reduce((total, g) => total + g.items.length, 0);
  const groupIds = groupsWithItems.map((g) => g.id);
  const allGroupsFolded = areAllFolded(collapsedCats, groupIds);

  const toggleCategory = (id: NodeCategory) => persistCats(toggleCategoryFold(collapsedCats, id));

  const toggleAllCategories = () =>
    persistCats(allGroupsFolded ? {} : foldAllCategories(groupIds));

  const loadDirectory = useCallback(
    async (relDir: string) => {
      if (!projectRoot) return;
      setLoadingDir(relDir || '__root__');
      try {
        const entries = await getPlatformAdapter().listDirectoryEntries(projectRoot, relDir);
        setDirEntriesMap((prev) => ({ ...prev, [relDir]: entries }));
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to read folder contents.');
      } finally {
        setLoadingDir(null);
      }
    },
    [projectRoot, showToast]
  );

  const refreshRoot = useCallback(async () => {
    if (!projectRoot) {
      setDirEntriesMap({});
      setExpandedDirs({});
      return;
    }
    setExpandedDirs({});
    setDirEntriesMap({});
    await loadDirectory('');
  }, [projectRoot, loadDirectory]);

  useEffect(() => {
    if (tab === 'binder' && projectRoot && !dirEntriesMap['']) {
      void loadDirectory('');
    }
  }, [tab, projectRoot, dirEntriesMap, loadDirectory]);

  const toggleFolder = async (relPath: string) => {
    const willOpen = !expandedDirs[relPath];
    setExpandedDirs((prev) => ({ ...prev, [relPath]: willOpen }));
    if (willOpen && !dirEntriesMap[relPath]) {
      await loadDirectory(relPath);
    }
  };

  const handleLinkFolder = async () => {
    const folder = await getPlatformAdapter().openProjectFolder();
    if (folder) {
      setProjectRoot(folder);
      setDirEntriesMap({});
      setExpandedDirs({});
      showToast(`Project Explorer linked: ${folder} - scanning locally (Zero-AI)...`);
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
    const rootCount = (dirEntriesMap[''] ?? []).length;
    const rawName = newChapterName.trim() || `chapter-${String(rootCount + 1).padStart(2, '0')}.md`;
    const fileName = /\.[a-z0-9]+$/i.test(rawName) ? rawName : `${rawName}.md`;
    const title = fileName.split('/').pop()?.replace(/\.[^.]+$/, '') || 'Chapter';
    try {
      const savedPath = await getPlatformAdapter().saveExportFile({
        defaultFileName: fileName.split('/').pop() || 'chapter-01.md',
        content: `# ${title}\n\n`,
        mimeType: 'text/markdown;charset=utf-8',
        extensions: ['md', 'txt', 'fountain'],
        filterLabel: 'New Document',
        startDir: projectRoot,
      });
      if (!savedPath) return;
      setNewChapterName('');
      if (projectRoot && savedPath.startsWith(projectRoot)) {
        const rel = savedPath.slice(projectRoot.length).replace(/^[/\\]+/, '');
        setActiveDocumentPath(rel);
      } else {
        setActiveDocumentPath(savedPath);
      }
      await refreshRoot();
      showToast(`Created new file at "${savedPath}".`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create file.');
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
    const msNode =
      nodes.find((n) => n.data.nodeType === 'manuscriptStudio') ??
      nodes.find((n) => n.data.nodeType === 'importedDraft') ??
      nodes.find((n) => n.data.nodeType === 'surgicalRewriter');
    const prose =
      msNode?.data.output ||
      String(msNode?.data.fields.manualDraft || msNode?.data.fields.draftText || '');
    if (!prose.trim()) {
      showToast('No manuscript draft to save yet.');
      return;
    }
    const suggested =
      (activeDocumentPath ? activeDocumentPath.split(/[\\/]/).pop() : null) ||
      `${String(msNode?.data.fields.title || 'manuscript')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'manuscript'}.md`;
    try {
      const savedPath = await getPlatformAdapter().saveExportFile({
        defaultFileName: suggested,
        content: prose,
        mimeType: 'text/markdown;charset=utf-8',
        extensions: ['md', 'txt', 'fountain'],
        filterLabel: 'Manuscript Document',
        startDir: projectRoot,
      });
      if (!savedPath) return;
      if (projectRoot && savedPath.startsWith(projectRoot)) {
        const rel = savedPath.slice(projectRoot.length).replace(/^[/\\]+/, '');
        setActiveDocumentPath(rel);
      }
      await refreshRoot();
      showToast(`Saved manuscript to "${savedPath}".`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed.');
    }
  };

  const handleBinderItemDragStart = (
    event: DragEvent<HTMLElement>,
    entry: DirectoryEntryInfo
  ) => {
    if (!projectRoot) return;
    event.dataTransfer.setData(
      'application/graphite-binder-item',
      JSON.stringify({
        kind: entry.isDir ? 'dir' : 'file',
        projectRoot,
        relPath: entry.relPath,
        name: entry.name,
      })
    );
    event.dataTransfer.effectAllowed = 'copy';
  };

  const handleRevealInFileManager = async (relPath?: string) => {
    if (!projectRoot) return;
    const fullTarget = relPath ? `${projectRoot.replace(/\/$/, '')}/${relPath}` : projectRoot;
    try {
      await getPlatformAdapter().revealInFileManager(fullTarget);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to open in file manager.');
    }
  };

  const handleDragStart = (event: DragEvent<HTMLButtonElement>, nodeType: NodeTypeId) => {
    event.dataTransfer.setData('application/graphite-node', nodeType);
    event.dataTransfer.effectAllowed = 'move';
  };

  const filterQ = binderFilter.trim().toLowerCase();
  const rootEntries = dirEntriesMap[''] ?? [];

  const renderTree = (parentRel: string, depth: number) => {
    const items = dirEntriesMap[parentRel] ?? [];
    const filtered = filterQ
      ? items.filter((e) => e.isDir || e.name.toLowerCase().includes(filterQ) || e.relPath.toLowerCase().includes(filterQ))
      : items;

    return filtered.map((entry) => {
      const indentPx = depth * 12;
      if (entry.isDir) {
        const isOpen = Boolean(expandedDirs[entry.relPath]);
        const isBusy = loadingDir === entry.relPath;
        return (
          <div key={entry.relPath}>
            <div
              draggable
              onDragStart={(e) => handleBinderItemDragStart(e, entry)}
              title={`Click to expand, or drag "${entry.name}" onto canvas as a Folder Canon node`}
              className="group flex cursor-grab items-center justify-between gap-1 rounded-md px-1.5 py-1 text-xs text-slate-200 hover:bg-slate-800/80 active:cursor-grabbing"
              style={{ paddingLeft: `${indentPx + 6}px` }}
            >
              <button
                type="button"
                onClick={() => void toggleFolder(entry.relPath)}
                className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
              >
                {isOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                )}
                {isOpen ? (
                  <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                ) : (
                  <Folder className="h-3.5 w-3.5 shrink-0 text-amber-400/80" />
                )}
                <span className="truncate font-medium" title={entry.relPath}>
                  {entry.name}
                </span>
                {isBusy && <RefreshCw className="h-3 w-3 shrink-0 animate-spin text-sky-400" />}
              </button>
              <button
                type="button"
                onClick={() => void handleRevealInFileManager(entry.relPath)}
                title="Open folder in system file manager"
                className="hidden rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-sky-300 group-hover:inline-flex"
              >
                <ExternalLink className="h-3 w-3" />
              </button>
            </div>
            {isOpen && <div>{renderTree(entry.relPath, depth + 1)}</div>}
          </div>
        );
      }

      const isActive = entry.relPath === activeDocumentPath;
      const isTextLike = /\.(md|markdown|txt|fountain|json|csv|tsv|html|xml|yaml|yml)$/i.test(entry.name);
      return (
        <div
          key={entry.relPath}
          draggable
          onDragStart={(e) => handleBinderItemDragStart(e, entry)}
          title={`Drag "${entry.name}" onto canvas to spawn a node, or click to open`}
          className={`group cursor-grab rounded-md px-1.5 py-1.5 text-xs transition-colors active:cursor-grabbing ${
            isActive
              ? 'border border-emerald-400/50 bg-emerald-500/10'
              : 'hover:bg-slate-900/90'
          }`}
          style={{ paddingLeft: `${indentPx + 14}px` }}
        >
          <div className="flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => {
                if (isTextLike) void handleOpenInZen(entry.relPath);
                else void handleRevealInFileManager(entry.relPath);
              }}
              className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
              title={entry.relPath}
            >
              <FileText className="h-3.5 w-3.5 shrink-0 text-emerald-400/90" />
              <span className="truncate text-slate-100">{entry.name}</span>
            </button>
            {entry.size ? (
              <span className="shrink-0 font-mono text-[9px] text-slate-500">{formatFileSize(entry.size)}</span>
            ) : null}
          </div>
          <div className="mt-1 hidden items-center gap-1 group-hover:flex">
            {isTextLike && (
              <>
                <button
                  type="button"
                  onClick={() => void handleOpenInZen(entry.relPath)}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-medium text-sky-200 hover:bg-sky-500/30"
                >
                  <BookOpen className="h-2.5 w-2.5" />
                  Zen
                </button>
                <button
                  type="button"
                  onClick={() => void handleAttachAsCanon(entry.relPath)}
                  className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-200 hover:bg-slate-700"
                >
                  + Canon
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => void handleRevealInFileManager(entry.relPath)}
              title="Reveal in system file manager"
              className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-slate-700"
            >
              Reveal
            </button>
          </div>
        </div>
      );
    });
  };

  return (
    <aside className="flex h-full w-72 shrink-0 flex-col border-r border-slate-800 bg-slate-950/95">
      <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-3">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            {tab === 'nodes' ? `Node Palette (${visibleNodes.length}/${NODE_LIST.length})` : 'File Explorer Binder'}
          </h2>
          <p className="text-[11px] text-slate-500">
            {tab === 'nodes' ? 'Click or drag onto canvas' : 'Lazy folder tree + system file manager'}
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
          Nodes ({visibleNodes.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('binder')}
          className={`rounded-lg py-1.5 ${
            tab === 'binder' ? 'bg-emerald-500/20 text-emerald-200' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Binder ({rootEntries.length})
        </button>
      </div>

      {tab === 'nodes' ? (
        <>
          {/* Workspace Pack Switcher (toggle Pro / Legal / PM & Ops packs cleanly without bloat) */}
          <div className="border-b border-slate-800/80 bg-slate-900/40 px-3 py-2">
            <div className="mb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <span>Workspace Packs</span>
              <span className="text-slate-500">{visibleNodes.length} active</span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {PACK_PILLS.map((pill) => {
                const active = enabledPacks.includes(pill.id);
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => toggleWorkspacePack(pill.id)}
                    title={
                      pill.id === 'core'
                        ? 'Core Writing & Canvas Pack (always active)'
                        : `${active ? 'Hide' : 'Show'} ${pill.label} nodes in palette`
                    }
                    className={`rounded-md border px-1 py-1 text-[10px] font-medium transition-colors ${
                      active
                        ? pill.activeClass
                        : 'border-slate-800 bg-slate-950/60 text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          </div>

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
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-slate-500">
              <span>
                {groupsWithItems.length} {groupsWithItems.length === 1 ? 'group' : 'groups'} ·{' '}
                {groupedNodeCount} nodes
              </span>
              <button
                type="button"
                onClick={toggleAllCategories}
                className="rounded px-1.5 py-0.5 normal-case tracking-normal text-slate-400 hover:bg-slate-800 hover:text-sky-300"
                title={allGroupsFolded ? 'Expand every category' : 'Fold every category'}
              >
                {allGroupsFolded ? 'Expand all' : 'Collapse all'}
              </button>
            </div>
            {filteredByCategory.map((group) => {
              if (group.items.length === 0) return null;
              // A filter always wins: while searching, every matching group is opened
              // so a hit can never hide inside a folded category.
              const folded = isCategoryFolded(collapsedCats, group.id, searching);
              return (
                <div key={group.id}>
                  <button
                    type="button"
                    onClick={() => toggleCategory(group.id)}
                    aria-expanded={!folded}
                    title={`${folded ? 'Expand' : 'Fold'} ${group.label} — ${group.description}`}
                    className="mb-2 flex w-full items-center justify-between rounded-md px-1 py-0.5 text-left hover:bg-slate-900/80"
                  >
                    <span className="flex items-center gap-1.5">
                      {folded ? (
                        <ChevronRight className="h-3 w-3 shrink-0 text-slate-500" />
                      ) : (
                        <ChevronDown className="h-3 w-3 shrink-0 text-slate-500" />
                      )}
                      <span className={`h-2 w-2 rounded-full ${group.dot}`} />
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                        {group.label}
                      </span>
                    </span>
                    <span className="text-[10px] text-slate-500">{group.items.length}</span>
                  </button>

                  {!folded && (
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
                  )}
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
                Open any folder with your system file picker to browse chapters, canon notes, and exhibits in a fast tree explorer.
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
                  <span className="truncate font-mono" title={projectRoot}>
                    {projectRoot}
                  </span>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => void handleRevealInFileManager()}
                      className="rounded p-1 hover:bg-slate-800 hover:text-sky-300"
                      title="Open folder in system file manager"
                    >
                      <ExternalLink className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleLinkFolder()}
                      className="rounded p-1 hover:bg-slate-800 hover:text-emerald-300"
                      title="Switch project folder"
                    >
                      <FolderOpen className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void refreshRoot()}
                      className="rounded p-1 hover:bg-slate-800 hover:text-slate-200"
                      title="Refresh explorer"
                    >
                      <RefreshCw className={`h-3 w-3 ${loadingDir === '__root__' ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>

                {/* Filter visible tree items */}
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2 top-1.5 h-3.5 w-3.5 text-slate-500" />
                  <input
                    type="text"
                    value={binderFilter}
                    onChange={(e) => setBinderFilter(e.target.value)}
                    placeholder="Filter folder tree..."
                    className="w-full rounded-lg border border-slate-800 bg-slate-900 py-1 pl-7 pr-2.5 text-[11px] text-slate-100 placeholder:text-slate-500"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newChapterName}
                    onChange={(e) => setNewChapterName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleCreateChapter();
                    }}
                    placeholder="chapter-01.md"
                    className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-100 placeholder:text-slate-500"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCreateChapter()}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-500 px-2 py-1 text-[11px] font-semibold text-slate-950 hover:bg-emerald-400"
                    title="Choose folder & filename to create a new document"
                  >
                    <FilePlus className="h-3 w-3" />
                    New File...
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void handleSaveActiveToBinder()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25"
                  title="Open Save As dialog to choose where to save the current Manuscript"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Manuscript As...
                </button>
                <p className="text-[10px] text-slate-400">
                  Tip: Drag any file or folder below straight onto the canvas.
                </p>

                {/* Zero-AI Folder Learning Panel */}
                <div className="rounded-lg border border-purple-500/30 bg-purple-950/25 p-2 text-[11px]">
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
                      {folderScanning ? 'Scanning...' : 'Scan'}
                    </button>
                  </div>
                  {folderReport ? (
                    <div className="mt-1 space-y-1 text-[10px] text-slate-300">
                      <div>
                        <strong>{folderReport.filesScanned}</strong> files (~{folderReport.totalWords.toLocaleString()}w) ·{' '}
                        <strong>{folderReport.voiceMetrics.rhythmProfile}</strong>
                      </div>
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
                      Extracts Voice DNA, recurring entities &amp; canon locally with zero AI.
                    </p>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2">
                {rootEntries.length === 0 ? (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-center text-xs text-slate-400">
                    {loadingDir === '__root__' ? 'Loading folder...' : 'Folder is empty. Create a file above.'}
                  </div>
                ) : (
                  <div className="space-y-0.5">{renderTree('', 0)}</div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </aside>
  );
}
