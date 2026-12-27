import { useEffect, useState } from 'react';
import {
  BookOpen,
  Bot,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Command,
  Copy,
  Database,
  Globe,
  LayoutGrid,
  Lock,
  Maximize2,
  MessageSquare,
  Palette,
  Pin,
  Play,
  Plus,
  Receipt,
  Redo2,
  Star,
  StickyNote,
  Store,
  Trash2,
  Undo2,
  Unlink,
  Upload,
  Zap,
} from 'lucide-react';
import type { NodeCategory, NodeTypeId } from '@/engine/types';
import { NODE_LIST, NODE_REGISTRY } from '@/nodes/registry';

export interface ContextMenuState {
  kind: 'pane' | 'node';
  screenX: number;
  screenY: number;
  flowPos: { x: number; y: number };
  nodeId?: string;
}

interface CanvasContextMenuProps {
  menu: ContextMenuState;
  canUndo: boolean;
  canRedo: boolean;
  onClose: () => void;
  onAddNodeAt: (nodeType: NodeTypeId, pos: { x: number; y: number }) => void;
  onImportDocument: () => void;
  onTidy: () => void;
  onFitView: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onRunPipeline: (startFromNodeId?: string) => void;
  onOpenCommandPalette: () => void;
  onClearWorkspace: () => void;
  onOpenThemeStudio: () => void;
  onOpenMarketplace: () => void;
  onDuplicateNode: (nodeId: string) => void;
  onTogglePin: (nodeId: string) => void;
  onToggleLayoutPin: (nodeId: string) => void;
  onOpenZen: (nodeId: string) => void;
  onDisconnectNode: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  nodeType?: NodeTypeId;
  nodePinned?: boolean;
  nodeLayoutPinned?: boolean;
}

type CategoryTabId = 'favorites' | NodeCategory;

const FAVORITES_KEY = 'graphite_favorite_nodes_v1';
const QUICK_ADD_KEY = 'graphite_quick_add_nodes_v1';

const DEFAULT_FAVORITES: NodeTypeId[] = ['stickyNote', 'chatArchitect', 'manuscriptStudio', 'slopGate'];
const DEFAULT_QUICK_ADD: NodeTypeId[] = ['stickyNote', 'chatArchitect', 'memoryBank', 'webBrowser'];

function loadNodeListPref(key: string, fallback: NodeTypeId[]): NodeTypeId[] {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return fallback;
    const valid = parsed.filter((id): id is NodeTypeId => typeof id === 'string' && id in NODE_REGISTRY);
    return valid.length > 0 ? valid : fallback;
  } catch {
    return fallback;
  }
}

function saveNodeListPref(key: string, list: NodeTypeId[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

const GROUPS: Array<{ id: CategoryTabId; label: string; dot: string }> = [
  { id: 'favorites', label: 'Favorites', dot: 'bg-amber-400' },
  { id: 'context', label: 'Context & Memory', dot: 'bg-emerald-400' },
  { id: 'craft', label: 'Craft & Structure', dot: 'bg-purple-400' },
  { id: 'execution', label: 'Execution, Chat & Audit', dot: 'bg-sky-400' },
  { id: 'office', label: 'Office, Notes, Work & Web', dot: 'bg-amber-400' },
  { id: 'output', label: 'Output & Webhooks', dot: 'bg-slate-300' },
];

const ZEN_COMPAT = new Set<NodeTypeId>([
  'manuscriptStudio',
  'importedDraft',
  'officeDoc',
  'aiSynthesizer',
  'surgicalRewriter',
  'slopGate',
  'emailClient',
]);

function quickAddIcon(nodeType: NodeTypeId) {
  switch (nodeType) {
    case 'stickyNote':
      return <StickyNote className="h-3.5 w-3.5 text-amber-400" />;
    case 'chatArchitect':
      return <Bot className="h-3.5 w-3.5 text-sky-400" />;
    case 'memoryBank':
      return <Database className="h-3.5 w-3.5 text-purple-400" />;
    case 'webBrowser':
      return <Globe className="h-3.5 w-3.5 text-emerald-400" />;
    case 'calendarNode':
      return <Calendar className="h-3.5 w-3.5 text-sky-400" />;
    case 'workTracker':
      return <Clock className="h-3.5 w-3.5 text-amber-400" />;
    case 'invoiceNode':
      return <Receipt className="h-3.5 w-3.5 text-emerald-400" />;
    case 'messagingHub':
      return <MessageSquare className="h-3.5 w-3.5 text-sky-400" />;
    default:
      return <Zap className="h-3.5 w-3.5 text-sky-400" />;
  }
}

export function CanvasContextMenu(props: CanvasContextMenuProps) {
  const { menu, onClose } = props;
  const [addSubmenuOpen, setAddSubmenuOpen] = useState(false);
  const [activeCat, setActiveCat] = useState<CategoryTabId>('favorites');
  const [favoriteNodes, setFavoriteNodes] = useState<NodeTypeId[]>(() =>
    loadNodeListPref(FAVORITES_KEY, DEFAULT_FAVORITES)
  );
  const [quickAddNodes, setQuickAddNodes] = useState<NodeTypeId[]>(() =>
    loadNodeListPref(QUICK_ADD_KEY, DEFAULT_QUICK_ADD)
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const toggleFavorite = (nodeType: NodeTypeId) => {
    setFavoriteNodes((prev) => {
      const next = prev.includes(nodeType) ? prev.filter((id) => id !== nodeType) : [nodeType, ...prev];
      saveNodeListPref(FAVORITES_KEY, next);
      return next;
    });
  };

  const toggleQuickAdd = (nodeType: NodeTypeId) => {
    setQuickAddNodes((prev) => {
      const next = prev.includes(nodeType)
        ? prev.filter((id) => id !== nodeType)
        : [nodeType, ...prev].slice(0, 6);
      saveNodeListPref(QUICK_ADD_KEY, next);
      return next;
    });
  };

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const margin = 12;

  if (menu.kind === 'node' && menu.nodeId) {
    const nid = menu.nodeId;
    const label = props.nodeType ? NODE_REGISTRY[props.nodeType].label : 'Node';
    const canZen = Boolean(props.nodeType && ZEN_COMPAT.has(props.nodeType));
    const nodeMenuW = 224;
    const nodeMenuH = 290;
    const left = Math.max(margin, Math.min(menu.screenX, vw - nodeMenuW - margin));
    const top = Math.max(margin, Math.min(menu.screenY, vh - nodeMenuH - margin));

    return (
      <div className="fixed inset-0 z-50" onClick={onClose} onContextMenu={(e) => { e.preventDefault(); onClose(); }}>
        <div
          style={{ left, top }}
          onClick={(e) => e.stopPropagation()}
          className="fixed w-56 rounded-xl border border-slate-700 bg-slate-900 p-1.5 text-xs text-slate-100 shadow-2xl"
        >
          <div className="border-b border-slate-800 px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {label}
          </div>
          <button
            type="button"
            onClick={() => { props.onRunPipeline(nid); onClose(); }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-sky-500/20 hover:text-sky-200"
          >
            <Play className="h-3.5 w-3.5 text-sky-400" />
            Run Pipeline From Here
          </button>
          <button
            type="button"
            onClick={() => { props.onDuplicateNode(nid); onClose(); }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
          >
            <Copy className="h-3.5 w-3.5 text-slate-400" />
            Duplicate Node
          </button>
          <button
            type="button"
            onClick={() => { props.onTogglePin(nid); onClose(); }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
          >
            <Lock className="h-3.5 w-3.5 text-amber-400" />
            {props.nodePinned ? 'Unlock Output' : 'Lock Output (reuse cached result)'}
          </button>
          <button
            type="button"
            onClick={() => { props.onToggleLayoutPin(nid); onClose(); }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
            title="Pin position: Tidy leaves this node where it is"
          >
            <Pin className="h-3.5 w-3.5 text-slate-400" />
            {props.nodeLayoutPinned ? 'Unpin Position (Tidy moves it)' : 'Pin Position (Tidy skips it)'}
          </button>
          {canZen && (
            <button
              type="button"
              onClick={() => { props.onOpenZen(nid); onClose(); }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
            >
              <BookOpen className="h-3.5 w-3.5 text-emerald-400" />
              Open in Zen Focus Editor
            </button>
          )}
          <button
            type="button"
            onClick={() => { props.onDisconnectNode(nid); onClose(); }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
          >
            <Unlink className="h-3.5 w-3.5 text-slate-400" />
            Disconnect All Wires
          </button>
          <div className="my-1 border-t border-slate-800" />
          <button
            type="button"
            onClick={() => { props.onDeleteNode(nid); onClose(); }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-rose-300 hover:bg-rose-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Node
          </button>
        </div>
      </div>
    );
  }

  // Strictly keep main menu AND Add Node flyout inside viewport boundaries!
  const mainW = 248;
  const flyoutW = 440; // 176px categories + 260px node list + gap
  const menuH = Math.min(440, vh - margin * 2);
  const clampedMainLeft = Math.max(margin, Math.min(menu.screenX, vw - mainW - margin));
  const openFlyoutLeft = clampedMainLeft + mainW + 6 + flyoutW > vw - margin;
  const containerLeft =
    addSubmenuOpen && openFlyoutLeft
      ? Math.max(margin, clampedMainLeft - flyoutW - 6)
      : clampedMainLeft;
  const top = Math.max(margin, Math.min(menu.screenY, vh - menuH - margin));

  const categoryNodes =
    activeCat === 'favorites'
      ? favoriteNodes.map((id) => NODE_REGISTRY[id]).filter(Boolean)
      : NODE_LIST.filter((n) => n.category === activeCat);

  const quickItems = quickAddNodes.length > 0 ? quickAddNodes : DEFAULT_QUICK_ADD;

  return (
    <div className="fixed inset-0 z-50" onClick={onClose} onContextMenu={(e) => { e.preventDefault(); onClose(); }}>
      <div
        style={{ left: containerLeft, top }}
        onClick={(e) => e.stopPropagation()}
        className={`fixed flex items-start gap-1.5 ${addSubmenuOpen && openFlyoutLeft ? 'flex-row-reverse' : 'flex-row'}`}
      >
        {/* Main Canvas Context Menu */}
        <div className="w-[248px] max-h-[calc(100vh-24px)] overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 p-1.5 text-xs text-slate-100 shadow-2xl">
          <div className="border-b border-slate-800 px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Canvas Menu
          </div>

          {/* Add Node Submenu Trigger */}
          <button
            type="button"
            onMouseEnter={() => setAddSubmenuOpen(true)}
            onClick={() => setAddSubmenuOpen((v) => !v)}
            className={`mt-1 flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left font-medium ${
              addSubmenuOpen ? 'bg-sky-500/20 text-sky-200' : 'hover:bg-slate-800'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Plus className="h-3.5 w-3.5 text-sky-400" />
              Add Node ({NODE_LIST.length})
            </span>
            {openFlyoutLeft ? (
              <ChevronLeft className="h-3.5 w-3.5 text-slate-400" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
            )}
          </button>

          {/* Customisable Quick-Add High-Frequency Nodes (Sticky Note on top by default) */}
          {quickItems.map((qType) => {
            const def = NODE_REGISTRY[qType];
            if (!def) return null;
            return (
              <button
                key={qType}
                type="button"
                onClick={() => { props.onAddNodeAt(qType, menu.flowPos); onClose(); }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
              >
                {quickAddIcon(qType)}
                <span className="truncate">
                  {qType === 'stickyNote' ? 'Add Sticky Note' : `Quick Add: ${def.label}`}
                </span>
              </button>
            );
          })}

          <div className="my-1 border-t border-slate-800" />

          <button
            type="button"
            onClick={() => { props.onImportDocument(); onClose(); }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
          >
            <Upload className="h-3.5 w-3.5 text-emerald-400" />
            Import Document (.md/.docx/.pdf)
          </button>
          <button
            type="button"
            onClick={() => { props.onRunPipeline(); onClose(); }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
          >
            <Play className="h-3.5 w-3.5 text-sky-400" />
            Queue Graph (Run All)
          </button>
          <button
            type="button"
            onClick={() => { props.onTidy(); onClose(); }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
          >
            <LayoutGrid className="h-3.5 w-3.5 text-slate-400" />
            Tidy Layout (Zero Overlap)
          </button>
          <button
            type="button"
            onClick={() => { props.onFitView(); onClose(); }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
          >
            <Maximize2 className="h-3.5 w-3.5 text-slate-400" />
            Fit Canvas to Screen
          </button>

          <div className="my-1 border-t border-slate-800" />

          <div className="grid grid-cols-2 gap-1 px-1 py-0.5">
            <button
              type="button"
              disabled={!props.canUndo}
              onClick={() => { props.onUndo(); onClose(); }}
              className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-800 bg-slate-950/70 py-1 text-[11px] hover:bg-slate-800 disabled:opacity-40"
            >
              <Undo2 className="h-3 w-3" />
              Undo
            </button>
            <button
              type="button"
              disabled={!props.canRedo}
              onClick={() => { props.onRedo(); onClose(); }}
              className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-800 bg-slate-950/70 py-1 text-[11px] hover:bg-slate-800 disabled:opacity-40"
            >
              <Redo2 className="h-3 w-3" />
              Redo
            </button>
          </div>

          <div className="my-1 border-t border-slate-800" />

          <button
            type="button"
            onClick={() => { props.onOpenThemeStudio(); onClose(); }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
          >
            <Palette className="h-3.5 w-3.5 text-sky-400" />
            Themes &amp; Studio Styles
          </button>
          <button
            type="button"
            onClick={() => { props.onOpenMarketplace(); onClose(); }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
          >
            <Store className="h-3.5 w-3.5 text-amber-400" />
            Marketplace &amp; Plugins
          </button>
          <button
            type="button"
            onClick={() => { props.onOpenCommandPalette(); onClose(); }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
          >
            <Command className="h-3.5 w-3.5 text-slate-400" />
            Command Palette (Ctrl+K)
          </button>

          <div className="my-1 border-t border-slate-800" />

          <button
            type="button"
            onClick={() => { props.onClearWorkspace(); onClose(); }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-rose-300 hover:bg-rose-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Workspace
          </button>
        </div>

        {/* Categorised Add Node Flyout (Always inside window bounds!) */}
        {addSubmenuOpen && (
          <div className="flex max-h-[calc(100vh-24px)] overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-2xl">
            <div className="w-44 border-r border-slate-800 bg-slate-950/70 p-1.5 text-xs">
              {GROUPS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onMouseEnter={() => setActiveCat(g.id)}
                  onClick={() => setActiveCat(g.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left ${
                    activeCat === g.id ? 'bg-sky-500/20 text-sky-200' : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    {g.id === 'favorites' ? (
                      <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" />
                    ) : (
                      <span className={`h-2 w-2 shrink-0 rounded-full ${g.dot}`} />
                    )}
                    <span className="truncate">
                      {g.id === 'favorites' ? `Favorites (${favoriteNodes.length})` : g.label}
                    </span>
                  </span>
                  <ChevronRight className="h-3 w-3 shrink-0 text-slate-500" />
                </button>
              ))}
            </div>

            <div className="max-h-96 w-64 overflow-y-auto p-1.5 text-xs">
              <div className="mb-1 flex items-center justify-between border-b border-slate-800 px-2 pb-1 text-[10px] text-slate-400">
                <span>Click to add</span>
                <span>★ Fav · ⚡ Quick</span>
              </div>
              {categoryNodes.length === 0 ? (
                <div className="px-2.5 py-4 text-center text-[11px] text-slate-500">
                  No favorites yet. Click ★ next to any node in another category.
                </div>
              ) : (
                categoryNodes.map((def) => {
                  const isFav = favoriteNodes.includes(def.type);
                  const isQuick = quickAddNodes.includes(def.type);
                  return (
                    <div
                      key={def.type}
                      className="group flex items-start justify-between gap-1 rounded-lg px-2 py-1.5 hover:bg-sky-500/15"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          props.onAddNodeAt(def.type, menu.flowPos);
                          onClose();
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate font-medium text-slate-100">{def.label}</div>
                        <div className="line-clamp-1 text-[10px] text-slate-400">{def.craftTip}</div>
                      </button>
                      <div className="flex shrink-0 items-center gap-0.5 pt-0.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavorite(def.type);
                          }}
                          title={isFav ? 'Remove from Favorites' : 'Add to Favorites'}
                          className={`rounded p-1 transition-colors ${
                            isFav
                              ? 'text-amber-400 hover:bg-amber-500/20'
                              : 'text-slate-600 hover:bg-slate-800 hover:text-amber-300'
                          }`}
                        >
                          <Star className={`h-3 w-3 ${isFav ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleQuickAdd(def.type);
                          }}
                          title={isQuick ? 'Remove from Quick Add' : 'Pin to Quick Add menu'}
                          className={`rounded p-1 transition-colors ${
                            isQuick
                              ? 'text-sky-400 hover:bg-sky-500/20'
                              : 'text-slate-600 hover:bg-slate-800 hover:text-sky-300'
                          }`}
                        >
                          <Zap className={`h-3 w-3 ${isQuick ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}