// Slice: graph. Entries moved verbatim from useStudioStore.ts by scripts/split-store.py;
// the store composes these; behaviour and storage keys are unchanged.
import type { StudioState } from '../useStudioStore';
import { getPlatformAdapter } from '@/adapters';
import { allocateNextInvoiceNumber, loadInvoiceProfile, loadShiftLimitMinutes } from '@/engine/billingEngine';
import { extractContinuityDelta } from '@/engine/continuityExtractor';
import { runDagPipeline } from '@/engine/dagRunner';
import { findNonOverlappingPosition, layoutNodesNoOverlap } from '@/engine/layoutGraph';
import { resolveModelConfig } from '@/engine/modelRouter';
import { playStudioSound, sendDesktopNotification } from '@/engine/soundEngine';
import { StudioEdge, StudioNode } from '@/engine/types';
import { NODE_REGISTRY } from '@/nodes/registry';
import { buildWelcomeChatMessage } from '../storeHelpers';

type Set = (recipe: (draft: StudioState) => void) => void;
type Get = () => StudioState;


export const createGraphSlice = (set: Set, get: Get): Partial<StudioState> => ({
  projectTitle: 'Anti-Slop Showcase Pipeline',
  projectRoot: null,
  activePresetId: null,
  activeDocumentPath: null,
  nodes: [],
  edges: [],
  selectedNodeId: null,
  historyPast: [],
  historyFuture: [],
  isRunning: false,
  setProjectRoot: (root) => set((s) => { s.projectRoot = root; }),
  setProjectTitle: (title) =>
    set((s) => {
      const cleaned = title.trim();
      s.projectTitle = cleaned || 'Untitled Graph';
    }),
  setActiveDocumentPath: (path) => set((s) => { s.activeDocumentPath = path; }),
  loadPreset: (preset, options) =>
    set((s) => {
      if (s.nodes.length > 0) {
        s.historyPast.push({
          nodes: JSON.parse(JSON.stringify(s.nodes)),
          edges: JSON.parse(JSON.stringify(s.edges)),
          projectTitle: s.projectTitle,
        });
        if (s.historyPast.length > 40) s.historyPast.shift();
        s.historyFuture = [];
      }
      s.activePresetId = preset.id;
      s.projectTitle = preset.name;
      let rawNodes: StudioNode[] = preset.nodes.map((n) => ({
        id: n.id,
        type: 'proseNode',
        position: { ...n.position },
        data: {
          nodeType: n.nodeType,
          title: n.title || NODE_REGISTRY[n.nodeType].label,
          fields: { ...NODE_REGISTRY[n.nodeType].defaultFields, ...n.fields },
          status: 'idle',
        },
      }));
      let rawEdges: StudioEdge[] = preset.edges.map((e) => ({
        id: e.id,
        source: e.source,
        sourceHandle: e.sourceHandle,
        target: e.target,
        targetHandle: e.targetHandle,
        data: { portType: e.portType },
      }));

      // Optional per-load override: remove Chat Architect node when user selects "No Chat"
      if (options?.includeChat === false) {
        const chatNodes = rawNodes.filter((n) => n.data.nodeType === 'chatArchitect');
        if (chatNodes.length > 0) {
          const chatIds = new Set(chatNodes.map((n) => n.id));
          const existingSynth = rawNodes.find((n) => n.data.nodeType === 'aiSynthesizer');
          const hadOutgoingProse = rawEdges.some((e) => chatIds.has(e.source));
          const hadIncoming = rawEdges.some((e) => chatIds.has(e.target));

          // If Chat Architect was the sole execution hub bridging inputs -> manuscript, swap it to aiSynthesizer
          let replacementId: string | null = existingSynth?.id ?? null;
          if (!replacementId && (hadOutgoingProse || hadIncoming)) {
            replacementId = `aiSynthesizer_preset_${preset.id}`;
            rawNodes.push({
              id: replacementId,
              type: 'proseNode',
              position: { ...chatNodes[0].position },
              data: {
                nodeType: 'aiSynthesizer',
                title: 'Draft Synthesizer',
                fields: { ...NODE_REGISTRY.aiSynthesizer.defaultFields },
                status: 'idle',
              },
            });
          }

          rawNodes = rawNodes.filter((n) => !chatIds.has(n.id));
          const nextEdges: StudioEdge[] = [];
          const seenEdgeKeys = new Set<string>();
          const synthInputs = new Set(NODE_REGISTRY.aiSynthesizer.inputs.map((p) => p.id));
          const synthOutputs = new Set(NODE_REGISTRY.aiSynthesizer.outputs.map((p) => p.id));

          for (const e of rawEdges) {
            let src = e.source;
            let srcH = e.sourceHandle;
            let tgt = e.target;
            let tgtH = e.targetHandle;

            if (chatIds.has(src) && chatIds.has(tgt)) continue;
            if (chatIds.has(src)) {
              if (!replacementId || !synthOutputs.has(srcH)) continue;
              src = replacementId;
            }
            if (chatIds.has(tgt)) {
              if (!replacementId || !synthInputs.has(tgtH)) continue;
              tgt = replacementId;
            }
            const key = `${src}:${srcH}->${tgt}:${tgtH}`;
            if (seenEdgeKeys.has(key)) continue;
            seenEdgeKeys.add(key);
            nextEdges.push({
              ...e,
              id: `e_${src}_${srcH}_${tgt}_${tgtH}`,
              source: src,
              sourceHandle: srcH,
              target: tgt,
              targetHandle: tgtH,
            });
          }
          rawEdges = nextEdges;
        }
      }

      // Attach a fresh, wired Memory Bank node to every loaded preset (zero orphan nodes)
      if (!rawNodes.some((n) => n.data.nodeType === 'memoryBank')) {
        const memId = `memoryBank_preset_${preset.id}`;
        rawNodes.push({
          id: memId,
          type: 'proseNode',
          position: { x: 48, y: 60 },
          data: {
            nodeType: 'memoryBank',
            title: 'Memory Bank',
            fields: {
              ...NODE_REGISTRY.memoryBank.defaultFields,
              bankName: `${preset.name} Memory`,
            },
            status: 'idle',
          },
        });
        // Prefer feeding into any CANON-accepting execution/audit/drafter node
        const consumer =
          rawNodes.find((n) => n.data.nodeType === 'aiSynthesizer') ??
          rawNodes.find((n) => n.data.nodeType === 'chatArchitect') ??
          rawNodes.find((n) => n.data.nodeType === 'hostileAuditor') ??
          rawNodes.find((n) => n.data.nodeType === 'legalCrossRef') ??
          rawNodes.find((n) => n.data.nodeType === 'emailClient') ??
          rawNodes.find((n) => n.data.nodeType === 'whatIfSplitter') ??
          rawNodes.find(
            (n) =>
              n.id !== memId &&
              NODE_REGISTRY[n.data.nodeType].inputs.some((p) => p.id === 'in-canon')
          );
        if (consumer) {
          rawEdges.push({
            id: `e_${memId}_out-canon_${consumer.id}_in-canon`,
            source: memId,
            sourceHandle: 'out-canon',
            target: consumer.id,
            targetHandle: 'in-canon',
            data: { portType: 'CANON' },
          });
        } else {
          // Fallback: wire upstream prose/canon sources directly INTO the Memory Bank so it absorbs cleanly
          const sourceProse =
            rawNodes.find((n) => n.data.nodeType === 'importedDraft') ??
            rawNodes.find((n) => n.data.nodeType === 'slopGate') ??
            rawNodes.find((n) => n.data.nodeType === 'officeDoc') ??
            rawNodes.find((n) => n.data.nodeType === 'manuscriptStudio');
          if (sourceProse) {
            const outPort = NODE_REGISTRY[sourceProse.data.nodeType].outputs.find(
              (p) => p.type === 'PROSE' || p.type === 'CANON'
            );
            if (outPort) {
              rawEdges.push({
                id: `e_${sourceProse.id}_${outPort.id}_${memId}_in-${outPort.type === 'PROSE' ? 'prose' : 'canon'}`,
                source: sourceProse.id,
                sourceHandle: outPort.id,
                target: memId,
                targetHandle: outPort.type === 'PROSE' ? 'in-prose' : 'in-canon',
                data: { portType: outPort.type },
              });
            }
          } else {
            const canonSource = rawNodes.find(
              (n) => n.id !== memId && NODE_REGISTRY[n.data.nodeType].outputs.some((p) => p.type === 'CANON')
            );
            if (canonSource) {
              const p = NODE_REGISTRY[canonSource.data.nodeType].outputs.find((o) => o.type === 'CANON')!;
              rawEdges.push({
                id: `e_${canonSource.id}_${p.id}_${memId}_in-canon`,
                source: canonSource.id,
                sourceHandle: p.id,
                target: memId,
                targetHandle: 'in-canon',
                data: { portType: 'CANON' },
              });
            }
          }
        }
      }

      // Optional per-load override: attach & wire an AI Chat Architect node when user selects "With Chat"
      if (options?.includeChat === true && !rawNodes.some((n) => n.data.nodeType === 'chatArchitect')) {
        const chatId = `chatArchitect_preset_${preset.id}`;
        rawNodes.push({
          id: chatId,
          type: 'proseNode',
          position: { x: 48, y: 420 },
          data: {
            nodeType: 'chatArchitect',
            title: 'AI Chat Architect',
            fields: { ...NODE_REGISTRY.chatArchitect.defaultFields, showThinking: true },
            status: 'idle',
            chatMessages: [buildWelcomeChatMessage(chatId)],
          },
        });
        // Wire Memory Bank or first CANON source into Chat Architect
        const memNode =
          rawNodes.find((n) => n.data.nodeType === 'memoryBank') ??
          rawNodes.find((n) => n.id !== chatId && NODE_REGISTRY[n.data.nodeType].outputs.some((p) => p.type === 'CANON'));
        if (memNode) {
          const outCanon = NODE_REGISTRY[memNode.data.nodeType].outputs.find((p) => p.type === 'CANON');
          if (outCanon) {
            rawEdges.push({
              id: `e_${memNode.id}_${outCanon.id}_${chatId}_in-canon`,
              source: memNode.id,
              sourceHandle: outCanon.id,
              target: chatId,
              targetHandle: 'in-canon',
              data: { portType: 'CANON' },
            });
          }
        }
        // Wire Chat Architect output into Manuscript Studio or Synthesizer if present
        const sink =
          rawNodes.find((n) => n.data.nodeType === 'manuscriptStudio') ??
          rawNodes.find((n) => n.data.nodeType === 'slopGate') ??
          rawNodes.find((n) => n.data.nodeType === 'officeDoc');
        if (sink) {
          const inProse = NODE_REGISTRY[sink.data.nodeType].inputs.find((p) => p.type === 'PROSE');
          if (inProse) {
            rawEdges.push({
              id: `e_${chatId}_out-prose_${sink.id}_${inProse.id}`,
              source: chatId,
              sourceHandle: 'out-prose',
              target: sink.id,
              targetHandle: inProse.id,
              data: { portType: 'PROSE' },
            });
          }
        }
      }

      // If removing chatArchitect left any node orphaned, reconnect canon sources to Memory Bank
      if (options?.includeChat === false) {
        const wired = new Set<string>();
        for (const e of rawEdges) {
          wired.add(e.source);
          wired.add(e.target);
        }
        const memNode = rawNodes.find((n) => n.data.nodeType === 'memoryBank');
        if (memNode) {
          for (const n of rawNodes) {
            if (n.id === memNode.id || wired.has(n.id)) continue;
            const outC = NODE_REGISTRY[n.data.nodeType].outputs.find((p) => p.type === 'CANON' || p.type === 'PROSE');
            const inP = NODE_REGISTRY[n.data.nodeType].inputs.find((p) => p.type === 'CANON');
            if (outC) {
              rawEdges.push({
                id: `e_${n.id}_${outC.id}_${memNode.id}_${outC.type === 'PROSE' ? 'in-prose' : 'in-canon'}`,
                source: n.id,
                sourceHandle: outC.id,
                target: memNode.id,
                targetHandle: outC.type === 'PROSE' ? 'in-prose' : 'in-canon',
                data: { portType: outC.type },
              });
              wired.add(n.id);
              wired.add(memNode.id);
            } else if (inP) {
              rawEdges.push({
                id: `e_${memNode.id}_out-canon_${n.id}_${inP.id}`,
                source: memNode.id,
                sourceHandle: 'out-canon',
                target: n.id,
                targetHandle: inP.id,
                data: { portType: 'CANON' },
              });
              wired.add(n.id);
              wired.add(memNode.id);
            }
          }
        }
      }

      // Enforce non-overlapping clean column spacing for every preset
      s.nodes = layoutNodesNoOverlap(rawNodes, rawEdges);
      s.edges = rawEdges;
      s.activeModal = null;
    }),
  tidyLayout: () =>
    set((s) => {
      s.historyPast.push({
        nodes: JSON.parse(JSON.stringify(s.nodes)),
        edges: JSON.parse(JSON.stringify(s.edges)),
        projectTitle: s.projectTitle,
      });
      if (s.historyPast.length > 40) s.historyPast.shift();
      s.historyFuture = [];
      // Nodes the user pinned keep their exact coordinates. Tidy still routes everything
      // else around them, so a hand-placed layout survives a retidy instead of being
      // reflowed with the rest of the graph.
      const pinnedIds = new Set(
        s.nodes.filter((n) => n.data.layoutPinned).map((n) => n.id)
      );
      s.nodes = layoutNodesNoOverlap(s.nodes, s.edges, pinnedIds);
    }),
  clearGraph: () =>
    set((s) => {
      if (s.nodes.length > 0) {
        s.historyPast.push({
          nodes: JSON.parse(JSON.stringify(s.nodes)),
          edges: JSON.parse(JSON.stringify(s.edges)),
          projectTitle: s.projectTitle,
        });
        if (s.historyPast.length > 40) s.historyPast.shift();
        s.historyFuture = [];
      }
      s.nodes = [];
      s.edges = [];
      s.activePresetId = null;
      s.projectTitle = 'Untitled Graph';
      s.activeModal = null;
    }),
  undo: () =>
    set((s) => {
      const prev = s.historyPast.pop();
      if (!prev) return;
      s.historyFuture.push({
        nodes: JSON.parse(JSON.stringify(s.nodes)),
        edges: JSON.parse(JSON.stringify(s.edges)),
        projectTitle: s.projectTitle,
      });
      s.nodes = prev.nodes;
      s.edges = prev.edges;
      s.projectTitle = prev.projectTitle;
      s.toastMessage = 'Undid last graph change.';
    }),
  redo: () =>
    set((s) => {
      const next = s.historyFuture.pop();
      if (!next) return;
      s.historyPast.push({
        nodes: JSON.parse(JSON.stringify(s.nodes)),
        edges: JSON.parse(JSON.stringify(s.edges)),
        projectTitle: s.projectTitle,
      });
      s.nodes = next.nodes;
      s.edges = next.edges;
      s.projectTitle = next.projectTitle;
      s.toastMessage = 'Redid graph change.';
    }),
  extractStateDelta: async (sourceNodeId) => {
    const state = get();
    const sourceNode =
      (sourceNodeId ? state.nodes.find((n) => n.id === sourceNodeId) : undefined) ??
      state.nodes.find((n) => n.data.nodeType === 'manuscriptStudio') ??
      state.nodes.find((n) => n.data.nodeType === 'importedDraft') ??
      state.nodes.find((n) => n.data.nodeType === 'surgicalRewriter') ??
      state.nodes.find((n) => n.data.nodeType === 'aiSynthesizer');

    const prose =
      sourceNode?.data.output ||
      String(
        sourceNode?.data.fields.draftText ||
          sourceNode?.data.fields.manualDraft ||
          sourceNode?.data.fields.offlineManualDraft ||
          ''
      );

    if (!prose.trim()) {
      get().showToast('No prose available yet to extract a continuity delta.');
      return;
    }

    let timelineNode = state.nodes.find((n) => n.data.nodeType === 'timelineState');
    const prevFields = timelineNode?.data.fields ?? {};

    const modelCfg = resolveModelConfig(state.engineConfig);
    const delta = await extractContinuityDelta({
      prose,
      previousState: {
        sceneClock: String(prevFields.sceneClock || ''),
        conditions: String(prevFields.conditions || ''),
        inventory: String(prevFields.inventory || ''),
        secretsState: String(prevFields.secretsState || ''),
      },
      modelCfg,
      adapter: getPlatformAdapter(),
    });

    let targetId = timelineNode?.id;
    if (!targetId) {
      targetId = get().addNode('timelineState');
      get().updateNodeData(targetId, { title: 'Continuity State Delta (Updated)' });
    }

    get().updateNodeField(targetId, 'sceneClock', delta.sceneClock);
    get().updateNodeField(targetId, 'conditions', delta.conditions);
    get().updateNodeField(targetId, 'inventory', delta.inventory);
    get().updateNodeField(targetId, 'secretsState', delta.secretsState);
    get().updateNodeData(targetId, {
      status: 'done',
      metrics: { extractedVia: delta.mode },
    });
    get().showToast(`Extracted continuity delta into Timeline node (${delta.mode}).`);
  },
  addNode: (nodeType, position) => {
    const def = NODE_REGISTRY[nodeType];
    const id = `${nodeType}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const existing = get().nodes;
    let pos = position;
    if (!pos) {
      if (existing.length === 0) {
        // Give Chat Architect room on its left so its companion Memory Bank & spawned Context nodes fan cleanly to the left
        pos = nodeType === 'chatArchitect' ? { x: 540, y: 60 } : { x: 60, y: 60 };
      } else {
        const anchor = existing[existing.length - 1];
        pos = findNonOverlappingPosition(existing, anchor, 'right');
      }
    }
    set((s) => {
      s.historyPast.push({
        nodes: JSON.parse(JSON.stringify(s.nodes)),
        edges: JSON.parse(JSON.stringify(s.edges)),
        projectTitle: s.projectTitle,
      });
      if (s.historyPast.length > 40) s.historyPast.shift();
      s.historyFuture = [];
      const extraFields: Record<string, string | number | boolean> = {};
      if (nodeType === 'invoiceNode') {
        const prof = loadInvoiceProfile();
        extraFields.issuerName = prof.issuerName;
        extraFields.currency = prof.currency;
        extraFields.taxRatePct = prof.taxRatePct;
        extraFields.dueDate = prof.dueDate;
        extraFields.paymentNotes = prof.paymentNotes;
        extraFields.invoiceNumber = allocateNextInvoiceNumber();
      } else if (nodeType === 'workTracker') {
        extraFields.minutesWorked = 0;
        extraFields.pagesReviewed = 0;
        extraFields.shiftLimitMinutes = loadShiftLimitMinutes();
        extraFields.timerState = 'idle';
        extraFields.elapsedSeconds = 0;
        extraFields.encryptedSeal = '';
        extraFields.lockedAt = '';
        extraFields.lockedBy = '';
      } else if (nodeType === 'chatArchitect') {
        extraFields.showThinking = true;
      }
      const createdNode: StudioNode = {
        id,
        type: 'proseNode',
        position: pos!,
        data: {
          nodeType,
          title: def.label,
          fields: {
            ...def.defaultFields,
            ...extraFields,
          },
          status: 'idle',
          chatMessages:
            nodeType === 'chatArchitect'
              ? [buildWelcomeChatMessage(id)]
              : undefined,
        },
      };
      s.nodes.push(createdNode);

      // Every AI Chat Architect automatically spawns its own fresh, wired Memory Bank node
      if (nodeType === 'chatArchitect') {
        const memId = `memoryBank_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
        const memPos = findNonOverlappingPosition(s.nodes, createdNode, 'left');
        s.nodes.push({
          id: memId,
          type: 'proseNode',
          position: memPos,
          data: {
            nodeType: 'memoryBank',
            title: 'Chat Memory Bank',
            fields: {
              ...NODE_REGISTRY.memoryBank.defaultFields,
              bankName: 'Chat Session Memory',
            },
            status: 'idle',
          },
        });
        s.edges.push(
          {
            id: `e_${memId}_out-canon_${id}_in-canon`,
            source: memId,
            sourceHandle: 'out-canon',
            target: id,
            targetHandle: 'in-canon',
            data: { portType: 'CANON' },
          },
          {
            id: `e_${memId}_out-voice_${id}_in-voice`,
            source: memId,
            sourceHandle: 'out-voice',
            target: id,
            targetHandle: 'in-voice',
            data: { portType: 'VOICE' },
          }
        );
      }
    });
    return id;
  },
  duplicateNode: (nodeId) => {
    const orig = get().nodes.find((n) => n.id === nodeId);
    if (!orig) return null;
    const newId = `${orig.data.nodeType}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const pos = findNonOverlappingPosition(get().nodes, orig, 'right');
    set((s) => {
      s.nodes.push({
        id: newId,
        type: orig.type,
        position: pos,
        data: {
          ...JSON.parse(JSON.stringify(orig.data)),
          title: `${orig.data.title} (Copy)`,
          status: 'idle',
          cacheHash: undefined,
        },
      });
    });
    get().showToast(`Duplicated "${orig.data.title}".`);
    return newId;
  },
  saveAndDetachChapter: (nodeId) => {
    const state = get();
    const orig = state.nodes.find((n) => n.id === nodeId);
    if (!orig) return null;

    const currentTitle = String(orig.data.fields.title || orig.data.title || 'Chapter 1').trim();
    const savedText = String(orig.data.output || orig.data.fields.manualDraft || '').trim();

    // Auto-increment chapter / part number for the fresh Manuscript node
    let nextTitle = `${currentTitle} (Part 2)`;
    const numMatch = currentTitle.match(/^(.*?(?:chapter|ch\.?|part|act|section|scene)\s*)(\d+)(.*)$/i);
    if (numMatch) {
      nextTitle = `${numMatch[1]}${parseInt(numMatch[2], 10) + 1}${numMatch[3]}`;
    } else {
      const trailingNum = currentTitle.match(/^(.*?)(\d+)$/);
      if (trailingNum) {
        nextTitle = `${trailingNum[1]}${parseInt(trailingNum[2], 10) + 1}`;
      }
    }

    const incomingProseEdges = state.edges.filter((e) => e.target === nodeId && e.targetHandle === 'in-prose');
    const newId = `manuscriptStudio_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;

    // Save an instant snapshot before detaching
    state.saveSnapshot(`Archived: ${currentTitle}`);

    // If a project folder is linked, auto-save the archived chapter to disk as Markdown
    if (state.projectRoot && savedText) {
      const slug = currentTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'chapter';
      void getPlatformAdapter()
        .writeTextFile(state.projectRoot, `chapters/${slug}.md`, `# ${currentTitle}\n\n${savedText}\n`)
        .catch(() => {});
    }

    set((s) => {
      s.historyPast.push({
        nodes: JSON.parse(JSON.stringify(s.nodes)),
        edges: JSON.parse(JSON.stringify(s.edges)),
        projectTitle: s.projectTitle,
      });
      if (s.historyPast.length > 40) s.historyPast.shift();
      s.historyFuture = [];

      // 1. Freeze & pin the completed chapter so future runs never overwrite it
      const targetNode = s.nodes.find((n) => n.id === nodeId);
      if (targetNode) {
        targetNode.data.fields.manualDraft = savedText;
        targetNode.data.output = savedText;
        targetNode.data.pinned = true;
        targetNode.data.status = 'cached';
        if (!targetNode.data.title.includes('(Saved)')) {
          targetNode.data.title = `${targetNode.data.title} (Saved)`;
        }
      }

      // 2. Detach incoming prose wires from the archived chapter
      s.edges = s.edges.filter((e) => !(e.target === nodeId && e.targetHandle === 'in-prose'));

      // 3. Spawn a fresh Manuscript & Telemetry Studio node positioned cleanly below/beside
      const nextPos = findNonOverlappingPosition(s.nodes, orig, 'right');
      s.nodes.push({
        id: newId,
        type: 'proseNode',
        position: nextPos,
        data: {
          nodeType: 'manuscriptStudio',
          title: nextTitle,
          fields: {
            ...NODE_REGISTRY.manuscriptStudio.defaultFields,
            title: nextTitle,
            author: String(orig.data.fields.author || ''),
            manualDraft: '',
          },
          status: 'idle',
        },
      });

      // 4. Re-wire all upstream PROSE sources directly into the new chapter node
      for (const edge of incomingProseEdges) {
        s.edges.push({
          id: `e_${edge.source}_${edge.sourceHandle}_${newId}_in-prose`,
          source: edge.source,
          sourceHandle: edge.sourceHandle,
          target: newId,
          targetHandle: 'in-prose',
          data: { portType: 'PROSE' },
        });
      }
    });

    get().showToast(
      `Saved & pinned "${currentTitle}", detached wire, and spawned "${nextTitle}" ready to continue.`
    );
    return newId;
  },
  disconnectNodeWires: (nodeId) =>
    set((s) => {
      s.edges = s.edges.filter((e) => e.source !== nodeId && e.target !== nodeId);
      s.toastMessage = 'Disconnected all wires from node.';
    }),
  removeNode: (nodeId) =>
    set((s) => {
      s.historyPast.push({
        nodes: JSON.parse(JSON.stringify(s.nodes)),
        edges: JSON.parse(JSON.stringify(s.edges)),
        projectTitle: s.projectTitle,
      });
      if (s.historyPast.length > 40) s.historyPast.shift();
      s.historyFuture = [];
      s.nodes = s.nodes.filter((n) => n.id !== nodeId);
      s.edges = s.edges.filter((e) => e.source !== nodeId && e.target !== nodeId);
    }),
  updateNodeField: (nodeId, key, value) =>
    set((s) => {
      const node = s.nodes.find((n) => n.id === nodeId);
      if (node) {
        node.data.fields[key] = value;
        node.data.cacheHash = undefined;
        if (node.data.status === 'cached') node.data.status = 'idle';
      }
    }),
  updateNodeData: (nodeId, patch) =>
    set((s) => {
      const node = s.nodes.find((n) => n.id === nodeId);
      if (node) {
        Object.assign(node.data, patch);
      }
    }),
  togglePinNode: (nodeId) =>
    set((s) => {
      const node = s.nodes.find((n) => n.id === nodeId);
      if (node) node.data.pinned = !node.data.pinned;
    }),
  toggleLayoutPin: (nodeId) =>
    set((s) => {
      const node = s.nodes.find((n) => n.id === nodeId);
      if (node) node.data.layoutPinned = !node.data.layoutPinned;
      // Reassign so the canvas re-renders: mutating data in place does not change the
      // nodes array identity, and the card's pin badge would otherwise not update.
      s.nodes = s.nodes.map((n) => ({ ...n }));
    }),
  setNodes: (nodes) => set((s) => { s.nodes = nodes; }),
  setEdges: (edges) => set((s) => { s.edges = edges; }),
  connectEdge: ({ source, sourceHandle, target, targetHandle, portType }) =>
    set((s) => {
      const dup = s.edges.some(
        (e) =>
          e.source === source &&
          e.sourceHandle === sourceHandle &&
          e.target === target &&
          e.targetHandle === targetHandle
      );
      if (dup) return;
      s.historyPast.push({
        nodes: JSON.parse(JSON.stringify(s.nodes)),
        edges: JSON.parse(JSON.stringify(s.edges)),
        projectTitle: s.projectTitle,
      });
      if (s.historyPast.length > 40) s.historyPast.shift();
      s.historyFuture = [];
      s.edges.push({
        id: `e_${source}_${sourceHandle}_${target}_${targetHandle}`,
        source,
        sourceHandle,
        target,
        targetHandle,
        data: { portType },
      });
    }),
  removeEdge: (edgeId) =>
    set((s) => {
      s.historyPast.push({
        nodes: JSON.parse(JSON.stringify(s.nodes)),
        edges: JSON.parse(JSON.stringify(s.edges)),
        projectTitle: s.projectTitle,
      });
      if (s.historyPast.length > 40) s.historyPast.shift();
      s.historyFuture = [];
      s.edges = s.edges.filter((e) => e.id !== edgeId);
    }),
  runPipeline: async (startFromNodeId, forceRerun = false) => {
    if (get().isRunning) return;
    set((s) => { s.isRunning = true; });

    try {
      const state = get();
      await runDagPipeline({
        nodes: state.nodes,
        edges: state.edges,
        mode: state.mode,
        engineConfig: state.engineConfig,
        adapter: getPlatformAdapter(),
        projectRoot: state.projectRoot,
        startFromNodeId,
        forceRerun,
        callbacks: {
          onNodeStart: (nodeId) => {
            get().updateNodeData(nodeId, { status: 'running', errorMessage: undefined });
          },
          onNodeStream: (nodeId, acc) => {
            get().updateNodeData(nodeId, { output: acc });
          },
          onNodeComplete: (nodeId, patch) => {
            get().updateNodeData(nodeId, patch);
          },
          onNodeError: (nodeId, err) => {
            get().updateNodeData(nodeId, { status: 'error', errorMessage: err });
          },
        },
      });
      await get().autoAbsorbMemoryBanks();
      const doneMsg =
        get().engineConfig.provider === 'offline'
          ? 'Pipeline finished in Zero-AI Offline Mode.'
          : 'Pipeline execution complete.';
      get().showToast(doneMsg);
      playStudioSound('complete');
      sendDesktopNotification('Graphite Studio', doneMsg);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Pipeline error';
      get().showToast(errMsg);
      playStudioSound('alert');
      sendDesktopNotification('Graphite Studio Alert', errMsg);
    } finally {
      set((s) => { s.isRunning = false; });
    }
  },
});
