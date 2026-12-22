import { useState } from 'react';
import {
  BookOpen,
  Bot,
  ChevronRight,
  Command,
  Copy,
  Database,
  Globe,
  LayoutGrid,
  Maximize2,
  Palette,
  Pin,
  Play,
  Plus,
  Redo2,
  Store,
  Trash2,
  Undo2,
  Unlink,
  Upload,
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
  onOpenThemeStudio: () => void;
  onOpenMarketplace: () => void;
  onDuplicateNode: (nodeId: string) => void;
  onTogglePin: (nodeId: string) => void;
  onOpenZen: (nodeId: string) => void;
  onDisconnectNode: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  nodeType?: NodeTypeId;
  nodePinned?: boolean;
}

const GROUPS: Array<{ id: NodeCategory; label: string; dot: string }> = [
  { id: 'context', label: 'Context & Memory', dot: 'bg-emerald-400' },
  { id: 'craft', label: 'Craft & Structure', dot: 'bg-purple-400' },
  { id: 'execution', label: 'Execution, Chat & Audit', dot: 'bg-sky-400' },
  { id: 'office', label: 'Office, Google, Mail & Web', dot: 'bg-amber-400' },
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

export function CanvasContextMenu(props: CanvasContextMenuProps) {
  const { menu, onClose } = props;
  const [addSubmenuOpen, setAddSubmenuOpen] = useState(false);
  const [activeCat, setActiveCat] = useState<NodeCategory>('context');

  // Keep menu cleanly inside viewport
  const left = typeof window !== 'undefined' ? Math.min(menu.screenX, window.innerWidth - 260) : menu.screenX;
  const top = typeof window !== 'undefined' ? Math.min(menu.screenY, window.innerHeight - 360) : menu.screenY;

  if (menu.kind === 'node' && menu.nodeId) {
    const nid = menu.nodeId;
    const label = props.nodeType ? NODE_REGISTRY[props.nodeType].label : 'Node';
    const canZen = Boolean(props.nodeType && ZEN_COMPAT.has(props.nodeType));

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
            <Pin className="h-3.5 w-3.5 text-amber-400" />
            {props.nodePinned ? 'Unpin Cached Output' : 'Pin Output Cache'}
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

  const categoryNodes = NODE_LIST.filter((n) => n.category === activeCat);

  return (
    <div className="fixed inset-0 z-50" onClick={onClose} onContextMenu={(e) => { e.preventDefault(); onClose(); }}>
      <div
        style={{ left, top }}
        onClick={(e) => e.stopPropagation()}
        className="fixed flex items-start gap-1"
      >
        {/* Main Canvas Context Menu */}
        <div className="w-60 rounded-xl border border-slate-700 bg-slate-900 p-1.5 text-xs text-slate-100 shadow-2xl">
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
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          </button>

          {/* Quick-Add High-Frequency Nodes */}
          <button
            type="button"
            onClick={() => { props.onAddNodeAt('chatArchitect', menu.flowPos); onClose(); }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
          >
            <Bot className="h-3.5 w-3.5 text-sky-400" />
            Quick Add: AI Chat Architect
          </button>
          <button
            type="button"
            onClick={() => { props.onAddNodeAt('memoryBank', menu.flowPos); onClose(); }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
          >
            <Database className="h-3.5 w-3.5 text-purple-400" />
            Quick Add: Memory Bank
          </button>
          <button
            type="button"
            onClick={() => { props.onAddNodeAt('webBrowser', menu.flowPos); onClose(); }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
          >
            <Globe className="h-3.5 w-3.5 text-emerald-400" />
            Quick Add: Web Browser Node
          </button>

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
        </div>

        {/* Categorised Add Node Flyout */}
        {addSubmenuOpen && (
          <div className="flex overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-2xl">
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
                    <span className={`h-2 w-2 shrink-0 rounded-full ${g.dot}`} />
                    <span className="truncate">{g.label}</span>
                  </span>
                  <ChevronRight className="h-3 w-3 shrink-0 text-slate-500" />
                </button>
              ))}
            </div>

            <div className="max-h-80 w-60 overflow-y-auto p-1.5 text-xs">
              {categoryNodes.map((def) => (
                <button
                  key={def.type}
                  type="button"
                  onClick={() => {
                    props.onAddNodeAt(def.type, menu.flowPos);
                    onClose();
                  }}
                  className="flex w-full flex-col rounded-lg px-2.5 py-1.5 text-left hover:bg-sky-500/20"
                >
                  <span className="font-medium text-slate-100">{def.label}</span>
                  <span className="line-clamp-1 text-[10px] text-slate-400">{def.craftTip}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
