// Slice: chat. Entries moved verbatim from useStudioStore.ts by scripts/split-store.py;
// the store composes these; behaviour and storage keys are unchanged.
import type { StudioState } from '../useStudioStore';
import { getPlatformAdapter } from '@/adapters';
import { runChatArchitectTurn } from '@/engine/chatArchitectEngine';
import { resolveModelConfig } from '@/engine/modelRouter';
import { ChatTurnMessage } from '@/engine/types';
import { countWords } from '@/engine/voiceDnaAnalyzer';

type Set = (recipe: (draft: StudioState) => void) => void;
type Get = () => StudioState;


export const createChatSlice = (set: Set, get: Get): Partial<StudioState> => ({
  chatBusyNodeIds: [],
  sendChatMessage: async (chatNodeId, userText) => {
    const trimmed = userText.trim();
    if (!trimmed) return;
    if (get().chatBusyNodeIds.includes(chatNodeId)) return;

    const userMsg: ChatTurnMessage = {
      id: `u_${Date.now().toString(36)}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };
    const streamingMsgId = `a_${Date.now().toString(36)}_s`;

    set((s) => {
      s.chatBusyNodeIds.push(chatNodeId);
      const node = s.nodes.find((n) => n.id === chatNodeId);
      if (node) {
        node.data.chatMessages = [...(node.data.chatMessages ?? []), userMsg];
        node.data.status = 'running';
        node.data.errorMessage = undefined;
      }
    });

    try {
      const state = get();
      const chatNode = state.nodes.find((n) => n.id === chatNodeId);
      if (!chatNode) return;

      const modelCfg = resolveModelConfig(state.engineConfig, chatNode.data.modelOverride);
      const history = chatNode.data.chatMessages ?? [];

      const result = await runChatArchitectTurn({
        chatNode,
        allNodes: state.nodes,
        allEdges: state.edges,
        userMessage: trimmed,
        history: history.slice(0, -1),
        modelCfg,
        adapter: getPlatformAdapter(),
        memories: state.userMemories,
        hermesUserMd: state.hermesUserMd,
        autoSpawnNodes: Boolean(chatNode.data.fields.autoSpawnNodes ?? true),
        learnMemory: Boolean(chatNode.data.fields.learnMemory ?? true),
        selectedSkill: String(chatNode.data.fields.activeSkill || 'auto'),
        onStream: (partial) => {
          set((s) => {
            const node = s.nodes.find((n) => n.id === chatNodeId);
            if (!node) return;
            const msgs = node.data.chatMessages ?? [];
            const idx = msgs.findIndex((m) => m.id === streamingMsgId);
            const existingDraft = idx >= 0 ? msgs[idx] : undefined;
            const draftMsg: ChatTurnMessage = {
              id: streamingMsgId,
              role: 'assistant',
              content: partial,
              thinking: existingDraft?.thinking,
              activityTrace: existingDraft?.activityTrace,
              timestamp: new Date().toISOString(),
            };
            if (idx >= 0) msgs[idx] = draftMsg;
            else msgs.push(draftMsg);
            node.data.chatMessages = msgs;
            node.data.output = partial;
          });
        },
        onThinking: (partialThinking) => {
          set((s) => {
            const node = s.nodes.find((n) => n.id === chatNodeId);
            if (!node) return;
            const msgs = node.data.chatMessages ?? [];
            const idx = msgs.findIndex((m) => m.id === streamingMsgId);
            const existingDraft = idx >= 0 ? msgs[idx] : undefined;
            const draftMsg: ChatTurnMessage = {
              id: streamingMsgId,
              role: 'assistant',
              content: existingDraft?.content ?? '',
              thinking: partialThinking,
              activityTrace: existingDraft?.activityTrace,
              timestamp: new Date().toISOString(),
            };
            if (idx >= 0) msgs[idx] = draftMsg;
            else msgs.push(draftMsg);
            node.data.chatMessages = msgs;
          });
        },
        onActivity: (trace) => {
          set((s) => {
            const node = s.nodes.find((n) => n.id === chatNodeId);
            if (!node) return;
            const msgs = node.data.chatMessages ?? [];
            const idx = msgs.findIndex((m) => m.id === streamingMsgId);
            const existingDraft = idx >= 0 ? msgs[idx] : undefined;
            const draftMsg: ChatTurnMessage = {
              id: streamingMsgId,
              role: 'assistant',
              content: existingDraft?.content ?? '',
              thinking: existingDraft?.thinking,
              activityTrace: trace,
              timestamp: new Date().toISOString(),
            };
            if (idx >= 0) msgs[idx] = draftMsg;
            else msgs.push(draftMsg);
            node.data.chatMessages = msgs;
          });
        },
      });

      const finalAssistantMsg: ChatTurnMessage = {
        id: streamingMsgId,
        role: 'assistant',
        content: result.reply,
        timestamp: new Date().toISOString(),
        modelUsed: result.modelUsed,
        effortUsed: modelCfg?.effort ?? state.engineConfig.effort,
        thinking: result.thinking || undefined,
        activityTrace: result.activityTrace.length > 0 ? result.activityTrace : undefined,
        actionsTaken: result.actionsTaken,
        nextSteps: result.nextSteps,
        choiceGroups: result.choiceGroups,
      };

      set((s) => {
        // Append spawned nodes & wires
        for (const sn of result.spawnedNodes) {
          if (!s.nodes.some((n) => n.id === sn.id)) s.nodes.push(sn);
        }
        for (const se of result.spawnedEdges) {
          if (!s.edges.some((e) => e.id === se.id)) s.edges.push(se);
        }
        // Apply field updates on existing connected nodes with smart non-destructive append/prepend guard
        for (const upd of result.nodeFieldUpdates) {
          const target = s.nodes.find((n) => n.id === upd.nodeId);
          if (!target) continue;

          for (const [k, rawVal] of Object.entries(upd.fields)) {
            const isLongTextField =
              (target.data.nodeType === 'manuscriptStudio' && k === 'manualDraft') ||
              (target.data.nodeType === 'researchFileLock' && k === 'content') ||
              (target.data.nodeType === 'beatSheet' && k === 'beats');

            if (isLongTextField && typeof rawVal === 'string') {
              const existing = String(target.data.fields[k] ?? '').trim();
              const incoming = rawVal;
              const incomingTrim = incoming.trim();
              if (existing.length > 80 && incomingTrim.length > 0) {
                const looksLikeAbstract = /^(?:#{1,3}\s*)?(?:\*\*)?(?:abstract|executive summary|summary|introduction)\b/i.test(incomingTrim);
                const containsExistingOpening = incomingTrim.includes(existing.slice(0, 36));
                const existingFirstLine = existing.split('\n')[0]?.trim().toLowerCase() || '';
                const incomingFirstLine = incomingTrim.split('\n')[0]?.trim().toLowerCase() || '';
                const sameHeader = existingFirstLine.length >= 6 && existingFirstLine === incomingFirstLine;
                // Detect full-draft revision (same title/opening OR substantial overlapping length) so revisions replace instead of duplicating
                const isFullReplacement =
                  upd.mode === 'replace' ||
                  (sameHeader && incomingTrim.length >= existing.length * 0.65) ||
                  (containsExistingOpening && incomingTrim.length >= existing.length * 0.75);

                if (isFullReplacement) {
                  target.data.fields[k] = incomingTrim;
                } else if (upd.mode === 'prepend' || (looksLikeAbstract && !existing.includes(incomingTrim.slice(0, 30)))) {
                  target.data.fields[k] = `${incomingTrim}\n\n${existing}`;
                } else if (!existing.includes(incomingTrim.slice(0, 36))) {
                  // Default to non-destructive append so section-by-section chat writing never wipes earlier work
                  target.data.fields[k] = `${existing}\n\n${incomingTrim}`;
                }
              } else {
                target.data.fields[k] = incomingTrim;
              }
            } else {
              target.data.fields[k] = rawVal;
            }
          }

          target.data.cacheHash = undefined;
          if (target.data.nodeType === 'manuscriptStudio' && typeof target.data.fields.manualDraft === 'string') {
            const draft = String(target.data.fields.manualDraft);
            const w = countWords(draft);
            target.data.output = draft;
            target.data.status = 'done';
            target.data.metrics = { words: w, readMins: Math.max(1, Math.ceil(w / 230)) };
          }
        }
        // Finalise chat node message & output
        const node = s.nodes.find((n) => n.id === chatNodeId);
        if (node) {
          const msgs = node.data.chatMessages ?? [];
          const idx = msgs.findIndex((m) => m.id === streamingMsgId);
          if (idx >= 0) msgs[idx] = finalAssistantMsg;
          else msgs.push(finalAssistantMsg);
          node.data.chatMessages = msgs;
          node.data.output = result.reply;
          node.data.status = 'done';
          node.data.metrics = {
            turns: msgs.length,
            model: result.modelUsed,
          };
        }
      });

      for (const mem of result.learnedMemories) {
        get().addMemory(mem.category, mem.fact, 'auto-learned');
      }

      // Auto-absorb into any connected Memory Bank with autoAbsorb enabled (zero-AI, instant)
      const latestEdges = get().edges;
      const linkedMemIds = get()
        .nodes.filter(
          (n) =>
            n.data.nodeType === 'memoryBank' &&
            latestEdges.some(
              (e) =>
                (e.source === n.id && e.target === chatNodeId) ||
                (e.target === n.id && e.source === chatNodeId)
            )
        )
        .map((n) => n.id);
      if (linkedMemIds.length > 0) {
        await get().autoAbsorbMemoryBanks(linkedMemIds);
      }

      if (result.spawnedNodes.length > 0) {
        get().showToast(`Chat Architect populated ${result.spawnedNodes.length} node(s) onto your canvas.`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      set((s) => {
        const node = s.nodes.find((n) => n.id === chatNodeId);
        if (node) {
          node.data.status = 'error';
          node.data.errorMessage = msg;
        }
      });
      get().showToast(`Chat error: ${msg}`);
    } finally {
      set((s) => {
        s.chatBusyNodeIds = s.chatBusyNodeIds.filter((id) => id !== chatNodeId);
      });
    }
  },
  relayChatToPeer: async (sourceChatId, targetChatId, rounds = 1) => {
    const clampedRounds = Math.max(1, Math.min(4, Math.floor(rounds)));
    let currentSourceId = sourceChatId;
    let currentTargetId = targetChatId;

    for (let step = 0; step < clampedRounds; step++) {
      const state = get();
      if (state.chatBusyNodeIds.includes(currentTargetId)) break;
      const src = state.nodes.find((n) => n.id === currentSourceId && n.data.nodeType === 'chatArchitect');
      const tgt = state.nodes.find((n) => n.id === currentTargetId && n.data.nodeType === 'chatArchitect');
      if (!src || !tgt) break;

      const lastAssistant = [...(src.data.chatMessages ?? [])]
        .reverse()
        .find((m) => m.role === 'assistant' && !m.id.startsWith('welcome_'));
      const payload = (lastAssistant?.content || src.data.output || '').trim();
      if (!payload) {
        if (step === 0) {
          get().showToast(`"${src.data.title}" needs at least one AI reply before relaying to "${tgt.data.title}".`);
        }
        break;
      }

      const relayPrompt =
        clampedRounds === 1
          ? `[Relayed from linked AI Chat "${src.data.title}"]\n\n${payload}\n\nRespond directly from your role, model perspective, and wired context.`
          : `[Live AI-to-AI Exchange - Turn ${step + 1} of ${clampedRounds} from "${src.data.title}"]\n\n${payload}\n\nRespond directly to "${src.data.title}" from your role. Challenge weak spots, add concrete specifics, and keep your reply crisp.`;

      await get().sendChatMessage(currentTargetId, relayPrompt);

      // Alternate speakers on multi-turn exchanges so both wired Chat windows actually converse
      const nextSource = currentTargetId;
      currentTargetId = currentSourceId;
      currentSourceId = nextSource;
    }
  },
});
