import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type MouseEvent as ReactMouseEvent } from 'react';
import {
  applyNodeChanges,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  useNodesInitialized,
  useReactFlow,
  useStore,
  type Connection,
  type Edge,
  type EdgeChange,
  type IsValidConnection,
  type NodeChange,
} from '@xyflow/react';
import { Bot, Clock, FolderKanban, Plus, Sparkles, Upload } from 'lucide-react';
import { getPlatformAdapter, pickStudioFile } from '@/adapters';
import { formatTimerClock } from '@/engine/billingEngine';
import { extractDocumentFromFile } from '@/engine/documentImporter';
import { parseProjectBundle } from '@/engine/projectFile';
import { extractCsvFromXlsxBytes } from '@/engine/xlsxExporter';
import { createRouteCache, type EdgeEndpointSpec, type NodeRect } from '@/engine/edgeRouter';
import { estimateNodeSize, layoutNodesNoOverlap } from '@/engine/layoutGraph';
import { isPortCompatible, PORT_COLORS } from '@/engine/portRules';
import type { NodeTypeId, StudioEdge, StudioNode } from '@/engine/types';
import { NODE_REGISTRY } from '@/nodes/registry';
import { useStudioStore } from '@/store/useStudioStore';
import { resolveEffectiveStyle } from '@/theme/styleEngine';
import { resolveEffectiveTheme } from '@/theme/themeEngine';
import { CanvasContextMenu, type ContextMenuState } from './CanvasContextMenu';
import { ObstacleAvoidingEdge } from './ObstacleAvoidingEdge';
import { ProseNodeCard, type ProseFlowNode } from './ProseNodeCard';

const NODE_TYPES = { proseNode: ProseNodeCard };
const EDGE_TYPES = { smartEdge: ObstacleAvoidingEdge };

const ACCENT_HEX: Record<string, string> = {
  emerald: '#10b981',
  purple: '#a855f7',
  rose: '#f43f5e',
  amber: '#f59e0b',
  sky: '#38bdf8',
  orange: '#fb923c',
  slate: '#94a3b8',
};

export function GraphWorkspace() {
  const nodes = useStudioStore((s) => s.nodes);
  const edges = useStudioStore((s) => s.edges);
  const activePresetId = useStudioStore((s) => s.activePresetId);
  const isRunning = useStudioStore((s) => s.isRunning);
  const chatBusyNodeIds = useStudioStore((s) => s.chatBusyNodeIds);
  const historyPast = useStudioStore((s) => s.historyPast);
  const historyFuture = useStudioStore((s) => s.historyFuture);
  const themeState = useStudioStore((s) => s.themeState);
  const styleState = useStudioStore((s) => s.styleState);
  const effectiveTheme = useMemo(() => resolveEffectiveTheme(themeState), [themeState]);
  const effectiveStyle = useMemo(() => resolveEffectiveStyle(styleState), [styleState]);
  const setNodes = useStudioStore((s) => s.setNodes);
  const connectEdge = useStudioStore((s) => s.connectEdge);
  const removeEdge = useStudioStore((s) => s.removeEdge);
  const addNode = useStudioStore((s) => s.addNode);
  const duplicateNode = useStudioStore((s) => s.duplicateNode);
  const disconnectNodeWires = useStudioStore((s) => s.disconnectNodeWires);
  const removeNode = useStudioStore((s) => s.removeNode);
  const togglePinNode = useStudioStore((s) => s.togglePinNode);
  const toggleLayoutPin = useStudioStore((s) => s.toggleLayoutPin);
  const tidyLayout = useStudioStore((s) => s.tidyLayout);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const runPipeline = useStudioStore((s) => s.runPipeline);
  const setEdges = useStudioStore((s) => s.setEdges);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const setActiveDrawer = useStudioStore((s) => s.setActiveDrawer);
  const startDocumentImport = useStudioStore((s) => s.startDocumentImport);
  const showToast = useStudioStore((s) => s.showToast);

  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const routeCacheRef = useRef(createRouteCache());
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isDraggingNode, setIsDraggingNode] = useState(false);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const { screenToFlowPosition, fitView, setCenter } = useReactFlow();
  const nodesInitialized = useNodesInitialized();
  const nodeLookup = useStore((s) => s.nodeLookup);
  const viewportTransform = useStore((s) => s.transform);
  const lastFittedRef = useRef<string | null>(null);

  // Fit viewport cleanly once nodes are measured after initial mount or preset load
  const graphSignature = `${activePresetId ?? 'custom'}:${nodes[0]?.id ?? 'empty'}`;
  useEffect(() => {
    if (!nodesInitialized || nodes.length === 0) return;
    if (lastFittedRef.current === graphSignature) return;
    let cancelled = false;
    let raf = 0;
    let tries = 0;
    // fitView returns false while nodes are still unmeasured (dimensions 0) - a one-shot
    // attempt on preset load lands in exactly that window and leaves the graph unfitted
    // forever. Retry on animation frames, bounded, and only spend the signature when it
    // actually fitted.
    const attempt = () => {
      if (cancelled) return;
      void fitView({ padding: 0.16, duration: 220, maxZoom: 0.95 }).then((done) => {
        if (cancelled) return;
        if (done) {
          lastFittedRef.current = graphSignature;
          return;
        }
        if (tries++ < 20) raf = window.requestAnimationFrame(attempt);
      });
    };
    raf = window.requestAnimationFrame(attempt);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, [nodesInitialized, nodes.length, graphSignature, fitView]);

  const flowNodes = useMemo(
    () => nodes as unknown as ProseFlowNode[],
    [nodes]
  );

  const flowEdges = useMemo<Edge[]>(() => {
    const rects: NodeRect[] = nodes.map((n) => {
      const internal = nodeLookup.get(n.id);
      const fallback = estimateNodeSize(n);
      return {
        id: n.id,
        x: internal?.internals.positionAbsolute.x ?? n.position.x,
        y: internal?.internals.positionAbsolute.y ?? n.position.y,
        width: internal?.measured.width ?? fallback.width,
        height: internal?.measured.height ?? fallback.height,
      };
    });
    const rectMap = new Map(rects.map((r) => [r.id, r]));
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));

    const specs: EdgeEndpointSpec[] = [];
    for (const e of edges) {
      const srcRect = rectMap.get(e.source);
      const tgtRect = rectMap.get(e.target);
      if (!srcRect || !tgtRect) continue;

      const srcInternal = nodeLookup.get(e.source);
      const tgtInternal = nodeLookup.get(e.target);
      const srcH = srcInternal?.internals.handleBounds?.source?.find((h) => h.id === e.sourceHandle);
      const tgtH = tgtInternal?.internals.handleBounds?.target?.find((h) => h.id === e.targetHandle);

      const srcNode = nodeMap.get(e.source);
      const tgtNode = nodeMap.get(e.target);
      const srcIdx = srcNode
        ? Math.max(0, NODE_REGISTRY[srcNode.data.nodeType].outputs.findIndex((p) => p.id === e.sourceHandle))
        : 0;
      const tgtIdx = tgtNode
        ? Math.max(0, NODE_REGISTRY[tgtNode.data.nodeType].inputs.findIndex((p) => p.id === e.targetHandle))
        : 0;

      const sourceX = srcH ? srcRect.x + srcH.x + srcH.width : srcRect.x + srcRect.width;
      const sourceY = srcH ? srcRect.y + srcH.y + srcH.height / 2 : srcRect.y + 104 + srcIdx * 26;
      const targetX = tgtH ? tgtRect.x + tgtH.x : tgtRect.x;
      const targetY = tgtH ? tgtRect.y + tgtH.y + tgtH.height / 2 : tgtRect.y + 104 + tgtIdx * 26;

      specs.push({
        id: e.id,
        source: e.source,
        sourceHandle: e.sourceHandle,
        target: e.target,
        targetHandle: e.targetHandle,
        sourceX,
        sourceY,
        targetX,
        targetY,
      });
    }

    // While actively dragging a node, skip heavy A* obstacle routing to eliminate 60fps stutter on large graphs.
    // Otherwise route through the cache: hover, chat streaming, run progress and theme swaps all
    // re-render this memo without moving a single node, and used to pay the full pass every time.
    const routedMap = isDraggingNode
      ? new Map<string, { points: Array<{ x: number; y: number }>; svgPath: string }>()
      : routeCacheRef.current.route(rects, specs);
    const wireStyle = effectiveStyle.tokens;

    return edges.map((e) => {
      const color = e.data?.portType ? PORT_COLORS[e.data.portType].hex : '#94a3b8';
      const routed = routedMap.get(e.id);
      const srcNode = nodeMap.get(e.source);
      const tgtNode = nodeMap.get(e.target);
      const isActive =
        isRunning ||
        srcNode?.data.status === 'running' ||
        tgtNode?.data.status === 'running' ||
        chatBusyNodeIds.includes(e.source) ||
        chatBusyNodeIds.includes(e.target);
      const isHovered = hoveredNodeId === e.source || hoveredNodeId === e.target;
      return {
        id: e.id,
        source: e.source,
        sourceHandle: e.sourceHandle,
        target: e.target,
        targetHandle: e.targetHandle,
        type: 'smartEdge',
        animated: false,
        style: { stroke: color, strokeWidth: wireStyle.wireWidthPx },
        data: {
          ...e.data,
          routedPoints: routed?.points,
          routedPath: routed?.svgPath,
          isActive,
          isHovered,
          wireStyle: {
            wireWidthPx: wireStyle.wireWidthPx,
            wireIdlePattern: wireStyle.wireIdlePattern,
            wireActivePattern: wireStyle.wireActivePattern,
            wireIdleGlow: wireStyle.wireIdleGlow,
            wireActiveGlow: wireStyle.wireActiveGlow,
            packetSpeed: wireStyle.packetSpeed,
            ribbonArch: wireStyle.ribbonArch,
            ribbonMarker: wireStyle.ribbonMarker,
            alwaysAnimateWires: wireStyle.alwaysAnimateWires,
          },
        },
      };
    });
  }, [edges, nodes, nodeLookup, isRunning, chatBusyNodeIds, effectiveStyle, isDraggingNode, hoveredNodeId]);

  // Detect any running Work & Billable Timer that has scrolled off-screen so we can pulse the screen edge red
  const offscreenRunningTimer = useMemo(() => {
    const runningTimers = nodes.filter(
      (n) => n.data.nodeType === 'workTracker' && n.data.fields.timerState === 'running'
    );
    if (runningTimers.length === 0) return null;
    const rect = containerRef.current?.getBoundingClientRect();
    const viewW = rect?.width || (typeof window !== 'undefined' ? window.innerWidth : 1280);
    const viewH = rect?.height || (typeof window !== 'undefined' ? window.innerHeight : 800);
    const [tx, ty, zoom] = viewportTransform;
    for (const timerNode of runningTimers) {
      const internal = nodeLookup.get(timerNode.id);
      const fallback = estimateNodeSize(timerNode);
      const x = internal?.internals.positionAbsolute.x ?? timerNode.position.x;
      const y = internal?.internals.positionAbsolute.y ?? timerNode.position.y;
      const w = internal?.measured.width ?? fallback.width;
      const h = internal?.measured.height ?? fallback.height;
      const sx1 = x * zoom + tx;
      const sy1 = y * zoom + ty;
      const sx2 = (x + w) * zoom + tx;
      const sy2 = (y + h) * zoom + ty;
      const isOffscreen = sx2 < 24 || sx1 > viewW - 24 || sy2 < 24 || sy1 > viewH - 24;
      if (isOffscreen) {
        return {
          node: timerNode,
          cx: x + w / 2,
          cy: y + h / 2,
          elapsedSeconds: Number(timerNode.data.fields.elapsedSeconds || 0),
        };
      }
    }
    return null;
  }, [nodes, nodeLookup, viewportTransform]);

  const handleNodesChange = useCallback(
    (changes: NodeChange<ProseFlowNode>[]) => {
      const current = useStudioStore.getState().nodes as unknown as ProseFlowNode[];
      const next = applyNodeChanges(changes, current);
      // Preserve React Flow v12 internal fields (measured, selected, dragging, width, height)
      setNodes(next as unknown as StudioNode[]);

      // Clean up any edges attached to removed nodes
      const removedIds = new Set(
        changes.filter((c): c is Extract<NodeChange<ProseFlowNode>, { type: 'remove' }> => c.type === 'remove').map((c) => c.id)
      );
      if (removedIds.size > 0) {
        const currentEdges = useStudioStore.getState().edges;
        for (const e of currentEdges) {
          if (removedIds.has(e.source) || removedIds.has(e.target)) {
            removeEdge(e.id);
          }
        }
      }
    },
    [setNodes, removeEdge]
  );

  const handleEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      for (const ch of changes) {
        if (ch.type === 'remove') {
          removeEdge(ch.id);
        }
      }
    },
    [removeEdge]
  );

  const checkCompatibility = useCallback((conn: Connection | Edge): { ok: boolean; portType?: keyof typeof PORT_COLORS; reason?: string } => {
    if (!conn.source || !conn.target || !conn.sourceHandle || !conn.targetHandle) {
      return { ok: false, reason: 'Incomplete wire handles.' };
    }
    if (conn.source === conn.target) {
      return { ok: false, reason: 'Cannot wire a node to itself.' };
    }
    const currentNodes = useStudioStore.getState().nodes;
    const srcNode = currentNodes.find((n) => n.id === conn.source);
    const tgtNode = currentNodes.find((n) => n.id === conn.target);
    if (!srcNode || !tgtNode) return { ok: false, reason: 'Missing source or target node.' };

    const srcPort = NODE_REGISTRY[srcNode.data.nodeType].outputs.find((p) => p.id === conn.sourceHandle);
    const tgtPort = NODE_REGISTRY[tgtNode.data.nodeType].inputs.find((p) => p.id === conn.targetHandle);
    if (!srcPort || !tgtPort) {
      return { ok: false, reason: 'Invalid port handle.' };
    }
    if (!isPortCompatible(srcPort.type, tgtPort.type)) {
      return {
        ok: false,
        reason: `Incompatible ports: ${srcPort.type} cannot connect to ${tgtPort.type}.`,
      };
    }
    return { ok: true, portType: srcPort.type };
  }, []);

  const isValidConnection = useCallback<IsValidConnection>(
    (conn) => checkCompatibility(conn).ok,
    [checkCompatibility]
  );

  const handleConnect = useCallback(
    (conn: Connection) => {
      const verdict = checkCompatibility(conn);
      if (!verdict.ok || !verdict.portType || !conn.source || !conn.target || !conn.sourceHandle || !conn.targetHandle) {
        if (verdict.reason) showToast(verdict.reason);
        return;
      }
      connectEdge({
        source: conn.source,
        sourceHandle: conn.sourceHandle,
        target: conn.target,
        targetHandle: conn.targetHandle,
        portType: verdict.portType,
      });
    },
    [checkCompatibility, connectEdge, showToast]
  );

  const handleEdgeClick = useCallback(
    (_event: React.MouseEvent, edge: Edge) => {
      removeEdge(edge.id);
      showToast('Disconnected wire (click any wire to delete).');
    },
    [removeEdge, showToast]
  );

  const handleIncomingFiles = useCallback(
    (files: File[]) => {
      void (async () => {
        for (const file of files) {
          if (/\.json$/i.test(file.name)) {
            try {
              const text = await file.text();
              const bundle = parseProjectBundle(text);
              if (bundle) {
                setNodes(layoutNodesNoOverlap(bundle.nodes, bundle.edges));
                setEdges(bundle.edges);
                useStudioStore.setState({ projectTitle: bundle.projectTitle || file.name, activePresetId: null });
                showToast(`Opened Graphite project "${bundle.projectTitle || file.name}".`);
                continue;
              }
              const parsed = JSON.parse(text) as { name?: string; nodes?: StudioNode[]; edges?: StudioEdge[] };
              if (Array.isArray(parsed.nodes) && Array.isArray(parsed.edges)) {
                setNodes(layoutNodesNoOverlap(parsed.nodes, parsed.edges));
                setEdges(parsed.edges);
                useStudioStore.setState({ projectTitle: parsed.name || file.name, activePresetId: null });
                showToast(`Imported graph bundle "${parsed.name || file.name}".`);
                continue;
              }
            } catch {
              // Fall through to document importer
            }
          }
          if (/\.(xlsx|csv)$/i.test(file.name)) {
            try {
              const csvText = /\.xlsx$/i.test(file.name)
                ? await extractCsvFromXlsxBytes(new Uint8Array(await file.arrayBuffer()))
                : await file.text();
              const id = addNode('spreadsheetGrid');
              useStudioStore.getState().updateNodeField(id, 'sheetName', file.name.replace(/\.(xlsx|csv)$/i, ''));
              useStudioStore.getState().updateNodeField(id, 'csvData', csvText);
              showToast(`Loaded "${file.name}" into Spreadsheet / Financial Ledger.`);
              continue;
            } catch (err) {
              showToast(err instanceof Error ? err.message : `Failed to load spreadsheet ${file.name}`);
              continue;
            }
          }
          try {
            const doc = await extractDocumentFromFile(file);
            startDocumentImport(doc);
            break;
          } catch (err) {
            showToast(err instanceof Error ? err.message : `Failed to import ${file.name}`);
          }
        }
      })();
    },
    [addNode, setEdges, setNodes, showToast, startDocumentImport]
  );

  const handleDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const isFileOrBinder =
      event.dataTransfer.types.includes('Files') ||
      event.dataTransfer.types.includes('application/graphite-binder-item');
    event.dataTransfer.dropEffect = isFileOrBinder ? 'copy' : 'move';
    if (event.dataTransfer.types.includes('Files')) {
      setIsDraggingFile(true);
    }
  }, []);

  const handleDragLeave = useCallback((event: DragEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as globalThis.Node | null)) return;
    setIsDraggingFile(false);
  }, []);

  const handleDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      setIsDraggingFile(false);

      // 1) Binder Explorer drag-and-drop (file OR folder dragged onto canvas)
      const binderRaw = event.dataTransfer.getData('application/graphite-binder-item');
      if (binderRaw) {
        const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });
        void (async () => {
          try {
            const item = JSON.parse(binderRaw) as {
              kind: 'dir' | 'file';
              projectRoot: string;
              relPath: string;
              name: string;
            };
            const adapter = getPlatformAdapter();
            if (item.kind === 'dir') {
              const allFiles = await adapter.listProjectFiles(item.projectRoot, item.relPath);
              const textFiles = allFiles
                .filter((f) => /\.(md|markdown|txt|fountain|csv|json|yaml|yml)$/i.test(f))
                .slice(0, 12);
              const excerpts: string[] = [];
              let totalChars = 0;
              for (const rel of textFiles) {
                if (totalChars > 18000) break;
                try {
                  const raw = await adapter.readTextFile(item.projectRoot, rel);
                  const snippet = raw.slice(0, 2400).trim();
                  if (snippet) {
                    excerpts.push(`### ${rel}\n${snippet}`);
                    totalChars += snippet.length;
                  }
                } catch {
                  // Skip unreadable file
                }
              }
              const id = addNode('researchFileLock', position);
              useStudioStore.getState().updateNodeData(id, { title: `Folder: ${item.name}` });
              useStudioStore.getState().updateNodeField(id, 'label', `Folder: ${item.relPath}`);
              useStudioStore.getState().updateNodeField(id, 'filePath', item.relPath);
              useStudioStore
                .getState()
                .updateNodeField(
                  id,
                  'content',
                  excerpts.length > 0
                    ? `[FOLDER CANON: ${item.relPath} (${allFiles.length} files, ${excerpts.length} indexed)]\n\n${excerpts.join('\n\n')}`
                    : `[FOLDER: ${item.relPath} - ${allFiles.length} file(s) listed]\n${allFiles.slice(0, 40).join('\n')}`
                );
              showToast(`Dropped folder "${item.name}" onto canvas (${allFiles.length} files indexed).`);
              return;
            }

            // Binder File dropped onto canvas
            if (/\.graphite\.json$/i.test(item.name)) {
              const raw = await adapter.readTextFile(item.projectRoot, item.relPath);
              const bundle = parseProjectBundle(raw);
              setNodes(layoutNodesNoOverlap(bundle.nodes, bundle.edges));
              setEdges(bundle.edges);
              useStudioStore.setState({ projectTitle: bundle.projectTitle || item.name, activePresetId: null });
              showToast(`Loaded project "${bundle.projectTitle || item.name}" from Binder.`);
              return;
            }

            const content = await adapter.readTextFile(item.projectRoot, item.relPath);
            if (/\.(csv|tsv)$/i.test(item.name)) {
              const id = addNode('spreadsheetGrid', position);
              useStudioStore.getState().updateNodeField(id, 'sheetName', item.name.replace(/\.[^.]+$/, ''));
              useStudioStore.getState().updateNodeField(id, 'csvData', content);
              showToast(`Dropped "${item.name}" onto canvas as a Spreadsheet Ledger.`);
              return;
            }

            const wordCount = content.trim().split(/\s+/).filter(Boolean).length;
            if (wordCount >= 350 || /chapter|draft|manuscript|scene/i.test(item.relPath)) {
              const id = addNode('importedDraft', position);
              const cleanTitle = item.name.replace(/\.[^.]+$/, '');
              useStudioStore.getState().updateNodeData(id, { title: cleanTitle });
              useStudioStore.getState().updateNodeField(id, 'title', cleanTitle);
              useStudioStore.getState().updateNodeField(id, 'sourceFile', item.relPath);
              useStudioStore.getState().updateNodeField(id, 'draftText', content);
              showToast(`Dropped "${item.name}" onto canvas as an Existing Draft (${wordCount}w).`);
            } else {
              const id = addNode('researchFileLock', position);
              useStudioStore.getState().updateNodeData(id, { title: `File: ${item.name}` });
              useStudioStore.getState().updateNodeField(id, 'label', item.name);
              useStudioStore.getState().updateNodeField(id, 'filePath', item.relPath);
              useStudioStore.getState().updateNodeField(id, 'content', content);
              showToast(`Dropped "${item.name}" onto canvas as a Canon / Research Lock.`);
            }
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'Unable to drop binder item onto canvas.');
          }
        })();
        return;
      }

      // 2) OS file drop (.md, .docx, .txt, .pdf, .fountain, .xlsx, .csv, .graphite.json)
      if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
        handleIncomingFiles(Array.from(event.dataTransfer.files));
        return;
      }

      // 3) Palette node drag-and-drop
      const rawType = event.dataTransfer.getData('application/graphite-node') as NodeTypeId | '';
      if (!rawType || !(rawType in NODE_REGISTRY)) return;
      const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });
      addNode(rawType, position);
      showToast(`Added ${NODE_REGISTRY[rawType].label}`);
    },
    [addNode, handleIncomingFiles, screenToFlowPosition, setEdges, setNodes, showToast]
  );

  const handlePaneContextMenu = useCallback(
    (event: MouseEvent | ReactMouseEvent) => {
      event.preventDefault();
      const flowPos = screenToFlowPosition({ x: event.clientX, y: event.clientY });
      setContextMenu({
        kind: 'pane',
        screenX: event.clientX,
        screenY: event.clientY,
        flowPos,
      });
    },
    [screenToFlowPosition]
  );

  const handleNodeContextMenu = useCallback(
    (event: ReactMouseEvent, node: ProseFlowNode) => {
      event.preventDefault();
      const flowPos = screenToFlowPosition({ x: event.clientX, y: event.clientY });
      setContextMenu({
        kind: 'node',
        screenX: event.clientX,
        screenY: event.clientY,
        flowPos,
        nodeId: node.id,
      });
    },
    [screenToFlowPosition]
  );

  const contextNode = contextMenu?.nodeId ? nodes.find((n) => n.id === contextMenu.nodeId) : undefined;

  const renderContextMenu = () => (
    <>
      <input
        ref={importInputRef}
        type="file"
        accept=".md,.markdown,.txt,.fountain,.docx,.pdf,.xlsx,.csv,.json"
        className="hidden"
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          if (files.length > 0) {
            handleIncomingFiles(files);
          }
          e.target.value = '';
        }}
      />
      {contextMenu && (
        <CanvasContextMenu
          menu={contextMenu}
          canUndo={historyPast.length > 0}
          canRedo={historyFuture.length > 0}
          nodeType={contextNode?.data.nodeType}
          nodePinned={contextNode?.data.pinned}
          nodeLayoutPinned={contextNode?.data.layoutPinned}
          onClose={() => setContextMenu(null)}
          onAddNodeAt={(nodeType, pos) => {
            addNode(nodeType, pos);
            showToast(`Added ${NODE_REGISTRY[nodeType].label}`);
          }}
          onImportDocument={() =>
            void pickStudioFile(
              {
                title: 'Import File into Graphite Studio',
                extensions: ['md', 'markdown', 'txt', 'fountain', 'docx', 'pdf', 'xlsx', 'csv', 'json'],
              },
              importInputRef.current,
              (file) => handleIncomingFiles([file])
            )
          }
          onTidy={() => {
            tidyLayout();
            showToast('Arranged nodes cleanly with zero overlaps.');
          }}
          onFitView={() => {
            void fitView({ padding: 0.16, duration: 220, maxZoom: 0.95 });
          }}
          onUndo={undo}
          onRedo={redo}
          onRunPipeline={(startId) => void runPipeline(startId, Boolean(startId))}
          onOpenCommandPalette={() => setActiveModal('commandPalette')}
          onOpenThemeStudio={() => setActiveModal('theme')}
          onOpenMarketplace={() => setActiveModal('marketplace')}
          onClearWorkspace={() => setActiveModal('clearConfirm')}
          onDuplicateNode={(nid) => duplicateNode(nid)}
          onTogglePin={(nid) => togglePinNode(nid)}
          onToggleLayoutPin={(nid) => toggleLayoutPin(nid)}
          onOpenZen={(nid) => setActiveModal('zen', nid)}
          onDisconnectNode={(nid) => disconnectNodeWires(nid)}
          onDeleteNode={(nid) => removeNode(nid)}
        />
      )}
    </>
  );

  if (nodes.length === 0) {
    return (
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onContextMenu={handlePaneContextMenu}
        className="flex h-full w-full flex-col items-center justify-center p-8 text-center"
        style={{ backgroundColor: 'var(--gr-canvas-bg)' }}
      >
        <div
          className={`w-full max-w-lg rounded-2xl border-2 border-dashed p-8 shadow-2xl transition-colors ${
            isDraggingFile
              ? 'border-sky-400 bg-sky-500/10'
              : 'border-slate-700 bg-slate-900/90'
          }`}
        >
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-sky-500/35 bg-sky-500/15 text-sky-300">
            <Upload className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-semibold text-slate-100">
            {isDraggingFile ? 'Drop File to Load into Graphite Studio' : 'Canvas is Empty'}
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Drag and drop a `.md`, `.docx`, `.txt`, `.pdf`, `.fountain`, `.xlsx`, `.csv`, or `.graphite.json` file anywhere here, or upload one below.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                void pickStudioFile(
                  {
                    title: 'Upload or Import File into Graphite Studio',
                    extensions: ['md', 'markdown', 'txt', 'fountain', 'docx', 'pdf', 'xlsx', 'csv', 'json'],
                  },
                  importInputRef.current,
                  (file) => handleIncomingFiles([file])
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <Upload className="h-4 w-4" />
              Upload / Import File
            </button>
            <button
              type="button"
              onClick={() => {
                addNode('chatArchitect');
                showToast('Added AI Chat Architect node - tell it what you want to build!');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
            >
              <Bot className="h-4 w-4" />
              Start with AI Chat Node
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('presets')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3.5 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
            >
              <FolderKanban className="h-4 w-4" />
              Browse Presets
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('customWizard')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-3.5 py-2 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/25"
            >
              <Sparkles className="h-4 w-4" />
              Custom Graph Wizard
            </button>
            <button
              type="button"
              onClick={() => setActiveDrawer('nodes')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              <Plus className="h-4 w-4" />
              Open Node Palette
            </button>
          </div>
        </div>
        {renderContextMenu()}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        // The hit-pad utility divides by this: the invisible expanded area is computed in
        // screen pixels no matter how far the canvas is zoomed out, so card controls stay
        // reachable at the minZoom of 0.2 where a 22px button would otherwise render ~4px.
        style={{ ['--gr-zoom' as string]: String(viewportTransform[2] || 1) } as React.CSSProperties}
        onNodesChange={handleNodesChange}
        onEdgesChange={handleEdgesChange}
        onNodeDragStart={() => setIsDraggingNode(true)}
        onNodeDragStop={() => setIsDraggingNode(false)}
        onNodeMouseEnter={(_evt, node) => setHoveredNodeId(node.id)}
        onNodeMouseLeave={() => setHoveredNodeId(null)}
        onConnect={handleConnect}
        isValidConnection={isValidConnection}
        onEdgeClick={handleEdgeClick}
        onPaneContextMenu={handlePaneContextMenu}
        onNodeContextMenu={handleNodeContextMenu}
        onPaneClick={() => setContextMenu(null)}
        fitView
        fitViewOptions={{ padding: 0.16, maxZoom: 0.95 }}
        minZoom={0.2}
        maxZoom={1.75}
        deleteKeyCode={['Delete', 'Backspace']}
        // Offscreen cards and wires leave the DOM entirely. Both card and edge components are
        // already memoised, so this is the remaining structural cost on a large board: nodes
        // scrolled far out of view were still mounting, laying out and animating. The minimap
        // keeps showing them, because it reads the node list, not the DOM.
        onlyRenderVisibleElements
        // Selection must not restack the DOM; z-index churn on click is pure layout work.
        elevateNodesOnSelect={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={22} size={1.2} color={effectiveTheme.tokens.canvasDot} />
        <Controls showInteractive={false} />
        <MiniMap
          pannable
          zoomable
          nodeColor={(node) => {
            const data = node.data as ProseFlowNode['data'] | undefined;
            if (!data?.nodeType) return '#475569';
            const accent = NODE_REGISTRY[data.nodeType]?.accent ?? 'slate';
            return ACCENT_HEX[accent] ?? '#94a3b8';
          }}
          maskColor={effectiveTheme.mode === 'light' ? 'rgba(241, 245, 249, 0.72)' : 'rgba(9, 13, 22, 0.75)'}
        />
      </ReactFlow>

      {/* Off-Screen Running Billable Timer Red Pulsing Edge Alert */}
      {offscreenRunningTimer && (
        <>
          <div className="gr-timer-edge-alert pointer-events-none fixed inset-0 z-30 border-2 border-rose-500/80" />
          <button
            type="button"
            onClick={() => {
              void setCenter(offscreenRunningTimer.cx, offscreenRunningTimer.cy, { zoom: 0.9, duration: 320 });
            }}
            className="fixed left-1/2 top-14 z-40 inline-flex -translate-x-1/2 items-center gap-2 rounded-full border border-rose-400/80 bg-rose-950/95 px-4 py-1.5 text-xs font-semibold text-rose-100 shadow-2xl backdrop-blur hover:bg-rose-900"
          >
            <Clock className="h-3.5 w-3.5 animate-pulse text-rose-400" />
            <span>
              Billable Timer Running Off-Screen ({formatTimerClock(offscreenRunningTimer.elapsedSeconds)}) - Click to Jump
            </span>
          </button>
        </>
      )}

      {/* Subtle Canvas Hint */}
      <div className="pointer-events-none absolute bottom-3 left-14 hidden rounded-lg border border-slate-800/80 bg-slate-900/85 px-2.5 py-1 text-[11px] text-slate-400 backdrop-blur sm:block">
        Right-click canvas to add nodes - Drop .md/.docx/.txt/.pdf to audit or edit - Ctrl+K Command Palette
      </div>

      {renderContextMenu()}
    </div>
  );
}