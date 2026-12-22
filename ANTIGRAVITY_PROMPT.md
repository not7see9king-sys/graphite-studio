# Antigravity Kickoff Prompt

Read `ARCHITECTURE.md` first. This repository already contains the complete Tauri v2 Rust backend (`src-tauri/`), PlatformAdapter (`src/adapters/`), pure TypeScript execution engine (`src/engine/`), 20-node registry (`src/nodes/registry.ts`), Zustand store (`src/store/useStudioStore.ts`), all 26 validated preset JSONs (`src/presets/`), Academy content (`src/studio/academyContent.ts`), and 5 Vitest test suites (`tests/`).

Do NOT rewrite the existing engine, Rust backend, or presets unless a build/test check reveals a specific bug. Focus your effort exclusively on completing the modular React UI layer and verifying the app end-to-end.

Execute in 3 tight steps, verifying after each step:

### Step 1 — Install & Verify Existing Core
1. Run `npm install`, `npm run typecheck`, and `npm test`.
2. Confirm all 5 test suites (including `presetsIntegrity.test.ts` validating all 26 presets) pass green before writing UI code.

### Step 2 — Build the Modular UI Layer
Implement the remaining UI files listed in `ARCHITECTURE.md` using React 19, Tailwind CSS v4, `@xyflow/react`, `lucide-react`, and `useStudioStore`:
- `src/main.tsx` & `src/App.tsx` (always-visible wrap-friendly toolbar, toast notifications, auto-loads `getDefaultPreset()` on startup)
- `src/canvas/ProseNodeCard.tsx`, `src/canvas/GraphWorkspace.tsx`, `src/canvas/MobileStackView.tsx`
- `src/studio/NodePaletteDrawer.tsx`, `src/studio/PresetGalleryModal.tsx`, `src/studio/CustomGraphWizardModal.tsx`, `src/studio/EngineSettingsModal.tsx`, `src/studio/ZenEditorModal.tsx`, `src/studio/DiffViewerModal.tsx`, `src/studio/CodexDrawer.tsx`, `src/studio/AcademyDrawer.tsx`, `src/studio/SnapshotsModal.tsx`

Strict UI constraints:
- Never hide core top-bar buttons (`Presets (26)`, `+ Nodes`, `+ Custom`, `Apprentice/Architect`, `Graph/Stack`, `Engine`, `Codex`, `Academy`, `Snapshots`, `Clear`, `Queue Graph`).
- Never use browser `alert()` or `confirm()` dialogs—use clean dark-mode React modals.
- Wire every node's input/output handles to exact port IDs from `NODE_REGISTRY` and enforce `isPortCompatible` on connection.
- Make sure Apprentice Mode shows plain-English Craft Tips on nodes and hides raw per-node model overrides, while Architect Mode exposes per-node provider/model/temperature overrides.

### Step 3 — Full Verification (Web + Desktop)
1. Run `npm run typecheck`, `npm test`, and `npm run build` — verify zero TypeScript, test, or Vite build errors.
2. Start the dev server (`npm run dev`), inspect the running app for zero console errors, verify loading multiple presets (including `Anti-Slop Showcase`, `D&D Campaign`, and `Comic Book Issue`), verify running **Queue Graph** in Zero-AI Offline mode updates the `Zero-AI Slop Gate` score and `Manuscript Studio`, and verify opening `Zen Focus Editor` + `Craft X-Ray`.
3. Verify the Rust Tauri backend compiles cleanly with `cargo check --manifest-path src-tauri/Cargo.toml` (and note any missing Linux system libs like `webkit2gtk` if applicable). Report exact pass/fail results for every check.
