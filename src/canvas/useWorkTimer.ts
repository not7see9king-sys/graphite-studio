// Work/billable timer for workTracker nodes: state derived from node fields (so off-screen
// cards stay synced), lock-and-seal, and the 1-second ticking effect.
// Moved verbatim from ProseNodeCard.tsx (split pass, 2026-12-29).
import { useCallback, useEffect } from 'react';
import { encryptWorkRecordToUser, formatTimerClock } from '@/engine/billingEngine';
import { useStudioStore } from '@/store/useStudioStore';
import type { FlowNodeData } from './ProseNodeCard';

export function useWorkTimer(opts: {
  id: string;
  data: FlowNodeData;
  accountSession: { email?: string } | null;
  updateNodeField: (id: string, key: string, value: string | number | boolean) => void;
  showToast: (msg: string | null) => void;
}) {
  const { id, data, accountSession, updateNodeField, showToast } = opts;
    // Work & Billable Timer state (stored on node fields so off-screen monitor & persistence stay synced)
    const timerState = String(data.fields.timerState || 'idle') as 'idle' | 'running' | 'paused' | 'locked';
    const elapsedSeconds = Math.max(0, Number(data.fields.elapsedSeconds || 0));
    const shiftLimitMinutes = Math.max(15, Number(data.fields.shiftLimitMinutes || 480));
    const shiftLimitSeconds = shiftLimitMinutes * 60;
    const isTimerRunning = data.nodeType === 'workTracker' && timerState === 'running';
    const isTimerLocked = data.nodeType === 'workTracker' && timerState === 'locked';
  
    const stopAndLockWorkTimer = useCallback(
      async (finalSeconds: number, hitShiftCap = false) => {
        const cappedSeconds = Math.min(finalSeconds, shiftLimitSeconds);
        const billedMins = Math.min(shiftLimitMinutes, Math.max(1, Math.round(cappedSeconds / 60)));
        const lockedAt = new Date().toISOString();
        const lockedBy = accountSession?.email || 'local-user@graphite.studio';
        const { sealedCiphertext, digestHex } = await encryptWorkRecordToUser(
          {
            version: 1,
            lockedBy,
            lockedAt,
            clientName: String(data.fields.clientName || data.title || 'Client Matter'),
            secondsWorked: cappedSeconds,
            minutesWorked: billedMins,
            pagesReviewed: Math.max(0, Number(data.fields.pagesReviewed || 0)),
            shiftLimitMinutes,
            workSummary: String(data.fields.workSummary || ''),
          },
          lockedBy
        );
        updateNodeField(id, 'timerState', 'locked');
        updateNodeField(id, 'elapsedSeconds', cappedSeconds);
        updateNodeField(id, 'minutesWorked', billedMins);
        updateNodeField(id, 'encryptedSeal', `${digestHex.slice(0, 16)}::${sealedCiphertext}`);
        updateNodeField(id, 'lockedAt', lockedAt);
        updateNodeField(id, 'lockedBy', lockedBy);
        showToast(
          hitShiftCap
            ? `Shift limit (${shiftLimitMinutes}m) reached. Timer permanently locked & encrypted to ${lockedBy}.`
            : `Timer stopped & permanently locked (${formatTimerClock(cappedSeconds)} -> ${billedMins}m). Encrypted to ${lockedBy}.`
        );
      },
      [
        accountSession?.email,
        data.fields.clientName,
        data.fields.pagesReviewed,
        data.fields.workSummary,
        data.title,
        id,
        shiftLimitMinutes,
        shiftLimitSeconds,
        showToast,
        updateNodeField,
      ]
    );
  
    // 1-second ticking live clock while Work Timer is running; enforces shift ceiling automatically
    useEffect(() => {
      if (!isTimerRunning) return;
      const handle = window.setInterval(() => {
        const stNode = useStudioStore.getState().nodes.find((n) => n.id === id);
        if (!stNode || stNode.data.fields.timerState !== 'running') return;
        const curSec = Math.max(0, Number(stNode.data.fields.elapsedSeconds || 0));
        const limitMin = Math.max(15, Number(stNode.data.fields.shiftLimitMinutes || 480));
        const nextSec = curSec + 1;
        if (nextSec >= limitMin * 60) {
          void stopAndLockWorkTimer(limitMin * 60, true);
        } else {
          updateNodeField(id, 'elapsedSeconds', nextSec);
          if (nextSec % 60 === 0) {
            updateNodeField(id, 'minutesWorked', Math.floor(nextSec / 60));
          }
        }
      }, 1000);
      return () => window.clearInterval(handle);
    }, [id, isTimerRunning, stopAndLockWorkTimer, updateNodeField]);
  return { timerState, elapsedSeconds, shiftLimitMinutes, isTimerRunning, isTimerLocked, stopAndLockWorkTimer };
}