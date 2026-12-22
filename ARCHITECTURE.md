# ProseGraph Studio — Desktop-First Architecture (Tauri v2 + React Flow + TypeScript)

## What Is ALREADY Built in This Starter Package
To minimize token usage and prevent bugs, the entire backend, pure TypeScript core engine, node catalog, state store, all 26 pre-wired presets, and 5 Vitest test suites are **already implemented and validated**:

1. **Tauri v2 Rust Backend (`src-tauri/`)**:
   - `commands/project_fs.rs`: Local disk `read_text_file`, `write_text_file`, `list_project_files`.
   - `commands/ai_proxy.rs`: CORS-free streaming HTTP client supporting Ollama, OpenRouter, Google Gemini, and OpenAI-compatible servers.
   - `commands/webhook_bridge.rs`: CORS-free outbound HTTP bridge for ComfyUI (`127.0.0.1:8188`), Notion, WordPress, Discord/Slack, n8n, Zapier.
   - `commands/secrets.rs`: Local OS app-config secret storage (kept strictly outside exported graphs).
2. **Platform Adapter (`src/adapters/`)**:
   - `TauriAdapter` (active on Desktop) + `WebAdapter` (automatic fallback in browser / future web deploy).
3. **Pure TypeScript Core Engine (`src/engine/`)**:
   - `dagRunner.ts`: Topological sort, cycle detection, deterministic node-level caching, partial `runFromNode`, Zero-AI Offline mode, and live streaming callbacks.
   - `slopGate.ts`: 5-tier deterministic Zero-AI Structural Slop Gate (clichés, antithesis crutches, triplets, wrap-up endings, filter verbs, cadence flatness, em-dash overuse).
   - `voiceDnaAnalyzer.ts`: Local rhythm & declarative punch extractor.
   - `lockGuard.ts`: Protects `[[LOCK]]...[[/LOCK]]` human sentences during rewrites.
   - `diffEngine.ts`: Word-level LCS diff engine.
   - `exporters.ts`: Markdown, Plain Text, Fountain screenplay, and `.prosegraph.json` bundle exporters.
4. **20-Node Registry & 9 Beat Templates (`src/nodes/registry.ts`, `beatTemplates.ts`)**
5. **All 26 Pre-Wired Presets (`src/presets/**/*.json`)** spanning Core/Anti-Slop, Worldbuilding, Fiction, Scripts/Comics/D&D, and Non-Fiction/Academic.
6. **Zustand Store (`src/store/useStudioStore.ts`) & Academy Content (`src/studio/academyContent.ts`)**
7. **5 Automated Vitest Suites (`tests/*.test.ts`)**

## What Remains to Build (UI Layer Only)
Build the clean, modular React 19 + Tailwind CSS v4 + `@xyflow/react` frontend wired directly to `useStudioStore`:
1. `src/main.tsx` and `src/App.tsx`:
   - Loads `getDefaultPreset()` on startup (`01-anti-slop-showcase`).
   - Wrap-friendly, always-visible Top Navigation Bar (never hides primary buttons):
     - **Presets (26)**, **+ Nodes (20)**, **+ Custom**, **Apprentice / Architect** toggle, **Graph / Stack** view toggle, **Engine** status pill (shows Offline / Ollama / OpenRouter / Gemini), **Open Folder**, **Codex**, **Academy**, **Snapshots**, **Clear**, and **Queue Graph** run button.
   - Automatic responsive switch to `MobileStackView` under `768px` (or manual toggle).
2. `src/canvas/`:
   - `GraphWorkspace.tsx`: React Flow canvas with pan/zoom, dot background, Controls, MiniMap, typed color-coded wires (`isPortCompatible`), click-edge-to-delete, and drag-from-palette or click-to-add support.
   - `ProseNodeCard.tsx`: Renders any of the 20 node types from `NODE_REGISTRY` with typed color Handles, collapsible **Apprentice Craft Tip**, **Run From Here** play button, **Pin Cache** toggle, status badge (`IDLE / RUNNING / CACHED / DONE / BLOCKED / ERROR`), live streaming preview, per-node **Model Override** drawer in Architect mode, Beat Template auto-fill dropdown on `beatSheet`, **Open Zen Editor** on prose/manuscript nodes, and **View Diff** on `surgicalRewriter`.
   - `MobileStackView.tsx`: Clean touch-friendly linear pipeline view executing in topological order.
3. `src/studio/` Modals & Drawers:
   - `NodePaletteDrawer.tsx` (left collapsible sidebar grouped by Context / Craft / Execution / Output).
   - `PresetGalleryModal.tsx` (category tabs + search across all 26 presets).
   - `CustomGraphWizardModal.tsx` (3-step beginner starter builder: Zero-AI / Hybrid / Multi-Model AI).
   - `EngineSettingsModal.tsx` (switch between Offline Zero-AI, Ollama, OpenRouter, Gemini, OpenAI-compatible; stores API keys via `adapter.setSecret`).
   - `ZenEditorModal.tsx` (distraction-free Markdown editor with **Craft X-Ray** live highlighter powered by `runSlopGate`, **Lock Selected** button wrapping `[[LOCK]]...[[/LOCK]]`, **Read Aloud** via Web Speech API, 15-min Word Sprint Timer, and `.md`/`.txt`/`.fountain` download buttons).
   - `DiffViewerModal.tsx` (word-level green/red diff using `computeWordDiff`).
   - `CodexDrawer.tsx`, `AcademyDrawer.tsx` (renders `ACADEMY_LESSONS`), `SnapshotsModal.tsx`, and in-app `ClearConfirmModal.tsx` (no `window.confirm`).
