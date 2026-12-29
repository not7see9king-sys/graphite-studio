// Slice: billing. Entries moved verbatim from useStudioStore.ts by scripts/split-store.py;
// the store composes these; behaviour and storage keys are unchanged.
import type { StudioState } from '../useStudioStore';
import { loadAccountSession, persistAccountSession } from '@/engine/accountBilling';

type Set = (recipe: (draft: StudioState) => void) => void;
type Get = () => StudioState;


export const createBillingSlice = (set: Set, get: Get): Partial<StudioState> => ({
  accountSession: loadAccountSession(),
  setAccountSession: (session) =>
    set((s) => {
      s.accountSession = session;
      persistAccountSession(session);
    }),
  signOutAccount: () =>
    set((s) => {
      s.accountSession = null;
      persistAccountSession(null);
    }),
});
