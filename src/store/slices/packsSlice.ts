// Slice: packs. Entries moved verbatim from useStudioStore.ts by scripts/split-store.py;
// the store composes these; behaviour and storage keys are unchanged.
import type { StudioState } from '../useStudioStore';
import { MARKETPLACE_CATALOG, loadInstalledPackageIds, saveInstalledPackageIds } from '@/engine/pluginRegistry';
import { WORKSPACE_PACKS_KEY, loadEnabledWorkspacePacks } from '../storeHelpers';

type Set = (recipe: (draft: StudioState) => void) => void;
type Get = () => StudioState;


export const createPacksSlice = (set: Set, get: Get): Partial<StudioState> => ({
  installedPackages: loadInstalledPackageIds(),
  enabledPacks: loadEnabledWorkspacePacks(),
  toggleWorkspacePack: (pack) =>
    set((s) => {
      if (pack === 'core') return; // Core writing tools always stay available
      const exists = s.enabledPacks.includes(pack);
      s.enabledPacks = exists
        ? s.enabledPacks.filter((p) => p !== pack)
        : [...s.enabledPacks, pack];
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(WORKSPACE_PACKS_KEY, JSON.stringify(s.enabledPacks));
        } catch {
          // ignore storage errors
        }
      }
    }),
  installMarketplacePackage: (pkgId) => {
    const pkg = MARKETPLACE_CATALOG.find((p) => p.id === pkgId);
    if (!pkg) return;
    set((s) => {
      if (!s.installedPackages.includes(pkgId)) {
        s.installedPackages.push(pkgId);
        saveInstalledPackageIds(s.installedPackages);
      }
    });
    if (pkg.themePayload) get().importThemePreset(pkg.themePayload);
    if (pkg.stylePayload) get().importStylePreset(pkg.stylePayload);
    get().showToast(`Installed "${pkg.name}".`);
  },
  uninstallMarketplacePackage: (pkgId) =>
    set((s) => {
      s.installedPackages = s.installedPackages.filter((id) => id !== pkgId);
      saveInstalledPackageIds(s.installedPackages);
      s.toastMessage = 'Removed marketplace package.';
    }),
});
