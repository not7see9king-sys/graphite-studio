// Slice: snapshots. Entries moved verbatim from useStudioStore.ts by scripts/split-store.py;
// the store composes these; behaviour and storage keys are unchanged.
import type { StudioState } from '../useStudioStore';
import { loadStoredSnapshots, persistSnapshots } from '../storeHelpers';
import type { GraphSnapshot } from '../useStudioStore';

type Set = (recipe: (draft: StudioState) => void) => void;
type Get = () => StudioState;


export const createSnapshotsSlice = (set: Set, get: Get): Partial<StudioState> => ({
  snapshots: loadStoredSnapshots(),
  saveSnapshot: (name) =>
    set((s) => {
      const snap: GraphSnapshot = {
        id: `snap_${Date.now().toString(36)}`,
        name: name.trim() || `Snapshot ${new Date().toLocaleTimeString()}`,
        createdAt: new Date().toISOString(),
        nodes: JSON.parse(JSON.stringify(s.nodes)),
        edges: JSON.parse(JSON.stringify(s.edges)),
      };
      s.snapshots.unshift(snap);
      persistSnapshots(s.snapshots);
    }),
  restoreSnapshot: (snapshotId) =>
    set((s) => {
      const found = s.snapshots.find((sn) => sn.id === snapshotId);
      if (!found) return;
      s.nodes = JSON.parse(JSON.stringify(found.nodes));
      s.edges = JSON.parse(JSON.stringify(found.edges));
      s.activeModal = null;
    }),
  deleteSnapshot: (snapshotId) =>
    set((s) => {
      s.snapshots = s.snapshots.filter((sn) => sn.id !== snapshotId);
      persistSnapshots(s.snapshots);
    }),
});
