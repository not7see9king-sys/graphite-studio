// Slice: theme. Entries moved verbatim from useStudioStore.ts by scripts/split-store.py;
// the store composes these; behaviour and storage keys are unchanged.
import type { StudioState } from '../useStudioStore';
import { BUILT_IN_STYLES, StudioStylePreset, applyStyleToDocument, loadStyleState, resolveEffectiveStyle, saveStyleState } from '@/theme/styleEngine';
import { BUILT_IN_THEMES, ThemePreset, applyThemeToDocument, loadThemeState, resolveEffectiveTheme, saveThemeState } from '@/theme/themeEngine';

type Set = (recipe: (draft: StudioState) => void) => void;
type Get = () => StudioState;


export const createThemeSlice = (set: Set, get: Get): Partial<StudioState> => ({
  themeState: loadThemeState(),
  styleState: loadStyleState(),
  selectTheme: (themeId) =>
    set((s) => {
      s.themeState.activeThemeId = themeId;
      saveThemeState(s.themeState);
      applyThemeToDocument(resolveEffectiveTheme(s.themeState));
    }),
  tuneActiveTheme: (patch) =>
    set((s) => {
      const id = s.themeState.activeThemeId;
      const all = [...BUILT_IN_THEMES, ...s.themeState.customPresets];
      const base = all.find((t) => t.id === id) ?? BUILT_IN_THEMES[0];
      if (!base.builtIn) {
        const custom = s.themeState.customPresets.find((c) => c.id === id);
        if (custom) {
          custom.tokens = { ...custom.tokens, ...patch };
        }
      } else {
        const prev = s.themeState.overrides[id] ?? { ...base.tokens };
        s.themeState.overrides[id] = { ...prev, ...patch };
      }
      saveThemeState(s.themeState);
      applyThemeToDocument(resolveEffectiveTheme(s.themeState));
    }),
  resetThemePreset: (themeId) =>
    set((s) => {
      delete s.themeState.overrides[themeId];
      saveThemeState(s.themeState);
      applyThemeToDocument(resolveEffectiveTheme(s.themeState));
    }),
  createCustomTheme: (name, mode, tokens) => {
    const id = `custom_${Date.now().toString(36)}`;
    const preset: ThemePreset = {
      id,
      name: name.trim() || 'Custom Theme',
      mode,
      builtIn: false,
      description: `Custom ${mode} preset`,
      tokens: { ...tokens },
    };
    set((s) => {
      s.themeState.customPresets.push(preset);
      s.themeState.activeThemeId = id;
      saveThemeState(s.themeState);
      applyThemeToDocument(resolveEffectiveTheme(s.themeState));
    });
    return id;
  },
  deleteCustomTheme: (themeId) =>
    set((s) => {
      s.themeState.customPresets = s.themeState.customPresets.filter((c) => c.id !== themeId);
      delete s.themeState.overrides[themeId];
      if (s.themeState.activeThemeId === themeId) {
        s.themeState.activeThemeId = BUILT_IN_THEMES[0].id;
      }
      saveThemeState(s.themeState);
      applyThemeToDocument(resolveEffectiveTheme(s.themeState));
    }),
  importThemePreset: (preset) =>
    set((s) => {
      const clean: ThemePreset = { ...preset, builtIn: false };
      s.themeState.customPresets = [
        ...s.themeState.customPresets.filter((c) => c.id !== clean.id),
        clean,
      ];
      s.themeState.activeThemeId = clean.id;
      saveThemeState(s.themeState);
      applyThemeToDocument(resolveEffectiveTheme(s.themeState));
    }),
  selectStyle: (styleId) =>
    set((s) => {
      s.styleState.activeStyleId = styleId;
      saveStyleState(s.styleState);
      applyStyleToDocument(resolveEffectiveStyle(s.styleState));
    }),
  tuneActiveStyle: (patch) =>
    set((s) => {
      const id = s.styleState.activeStyleId;
      const all = [...BUILT_IN_STYLES, ...s.styleState.customStyles];
      const base = all.find((st) => st.id === id) ?? BUILT_IN_STYLES[0];
      if (!base.builtIn) {
        const custom = s.styleState.customStyles.find((c) => c.id === id);
        if (custom) custom.tokens = { ...custom.tokens, ...patch };
      } else {
        const prev = s.styleState.overrides[id] ?? { ...base.tokens };
        s.styleState.overrides[id] = { ...prev, ...patch };
      }
      saveStyleState(s.styleState);
      applyStyleToDocument(resolveEffectiveStyle(s.styleState));
    }),
  resetStylePreset: (styleId) =>
    set((s) => {
      delete s.styleState.overrides[styleId];
      saveStyleState(s.styleState);
      applyStyleToDocument(resolveEffectiveStyle(s.styleState));
    }),
  createCustomStyle: (name, recommendedMode, tokens) => {
    const id = `custom_style_${Date.now().toString(36)}`;
    const preset: StudioStylePreset = {
      id,
      name: name.trim() || 'Custom Style',
      recommendedMode,
      builtIn: false,
      description: `Custom ${recommendedMode} studio style`,
      tokens: { ...tokens },
    };
    set((s) => {
      s.styleState.customStyles.push(preset);
      s.styleState.activeStyleId = id;
      saveStyleState(s.styleState);
      applyStyleToDocument(resolveEffectiveStyle(s.styleState));
    });
    return id;
  },
  deleteCustomStyle: (styleId) =>
    set((s) => {
      s.styleState.customStyles = s.styleState.customStyles.filter((c) => c.id !== styleId);
      delete s.styleState.overrides[styleId];
      if (s.styleState.activeStyleId === styleId) {
        s.styleState.activeStyleId = BUILT_IN_STYLES[0].id;
      }
      saveStyleState(s.styleState);
      applyStyleToDocument(resolveEffectiveStyle(s.styleState));
    }),
  importStylePreset: (preset) =>
    set((s) => {
      const clean: StudioStylePreset = { ...preset, builtIn: false };
      s.styleState.customStyles = [
        ...s.styleState.customStyles.filter((c) => c.id !== clean.id),
        clean,
      ];
      s.styleState.activeStyleId = clean.id;
      saveStyleState(s.styleState);
      applyStyleToDocument(resolveEffectiveStyle(s.styleState));
    }),
});
