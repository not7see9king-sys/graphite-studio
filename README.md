# Graphite Studio (`v0.9.0-beta`)

**ComfyUI for words, research, legal audits, and multi-model AI workflows - 100% local-first, zero-AI capable, and built on React 19 + Tauri v2 (Rust).**

Stop cramming world bibles, research exhibits, outlines, voice rules, and drafts into one flat text box or stateless chat window. Graphite Studio turns writing, editing, tabletop campaign prep, and document cross-referencing into a **visual, wired node workbench** where every constraint, source file, and editorial pass stays inspectable on one canvas.

- **Works 100% Offline (Zero-AI Mode):** Deterministic Zero-AI Slop Gate, Voice DNA cadence telemetry, Zero-AI Project Folder Learning, Legal Contradiction Cross-Ref, Spreadsheets, SQLite, Calendar, Billable Timer, Invoices, and Zen Focus Editor work with zero API keys and zero cloud calls.
- **Mix Frontier + Local GPU Models on One Board (Architect Mode):** Put a Cloud Frontier model (**Kimi** / Moonshot, ChatGPT, Claude, Gemini, OpenRouter) on **AI Chat Architect** or **Hostile Auditor** while a fast Local GPU model (`Ollama` / `llama-server`) handles drafting, rewrites, or Memory Bank absorption - or switch to **Apprentice Mode** to hide every technical knob.
- **Link Multiple AI Chat Windows Together:** Drop two or more **AI Chat Architect** nodes on the canvas, wire them together, and click **Relay 1x**, **Converse 2x**, or **Debate 4x** to watch different models, skills, or characters converse live.

---

## Live Web App (PWA) & Downloads

- **Live Web App & Mobile PWA (Instant Launch, Zero Install):** **[https://sudobot.work/graphite/](https://sudobot.work/graphite/)**
  - Crisp 120 FPS vector zoom in Chrome, Edge, Zen, Firefox, and Safari, installable as a standalone desktop/mobile PWA with offline Service Worker caching, live SSE/NDJSON streaming, IndexedDB + File System Access API local folder Binder, and offline TinyASR WASM dictation.
- **Desktop Installers (GitHub Releases):**
  - **Linux:** `.AppImage`, `.deb`, `.rpm`, and Arch / CachyOS `PKGBUILD` ([packaging/arch](packaging/arch))
  - **Windows:** `.msi` and `.exe` (NSIS installer)
  - **macOS:** `.dmg` (Apple Silicon `aarch64` & Intel `x86_64`)
- **Docker Container (GHCR + Local Compose):**
  - Image: `ghcr.io/not7see9king-sys/graphite-studio:0.9.0-beta` (and `:latest`)
  - Local clean build: `docker compose up -d --build` -> `http://127.0.0.1:4173/`

```bash
# Run instantly with Docker (bound to loopback: the /ollama proxy is unauthenticated)
docker pull ghcr.io/not7see9king-sys/graphite-studio:latest
docker run -d -p 127.0.0.1:4173:80 --name graphite-studio ghcr.io/not7see9king-sys/graphite-studio:latest

# Or build locally from source with Docker Compose
docker compose up -d --build
# Open http://127.0.0.1:4173/
```

---

## What Makes Graphite Studio Different

- **56 Visual Nodes, 68 Pre-Wired Pipelines, 4 Workspace Packs & 12 Built-In Skills:** Toggle between **Core**, **Pro Creator** (Batch Manuscript Runner, Local Vector Vault, Model A/B Arena, KDP EPUB 3 Typesetter), **Legal Practice** (Zero-AI PII & Privilege Redactor, Contract Playbook Redliner, Litigation & Medical Chronology, Fail-Closed Citation/Exhibit Pinpoint Gate, Intake & Pleading Assembler, Contradiction Cross-Ref), and **Project Management & Ops** (Kanban Sprint Board, RAID Risk Matrix, Meeting Minutes -> Action Items, Fail-Closed SOP Approval Gate, Encrypted Billable Timer, Invoice Generator) covering **12 business verticals**, wired with typed sculpted connectors (jagged crimson audit/negative rails, braided gold beats, crystal emerald canon rails, sapphire/amethyst prose/voice ribbons) and distinct geometric ports.
- **VoiceStudio Local TTS Read Aloud & Native OS Notifications:** Connects directly to local VoiceStudio (`http://127.0.0.1:3900/v1/audio/speech`) with custom cloned profile selection and lookahead chunking (auto-fallback to OS speech), plus native OS desktop notifications (`notify-send` / `osascript` / Windows Toast).
- **Skippable 6-Step Quick Tour:** First-time users get an instant guided tour of the canvas, modes, multi-chat linking, and Zen Editor (with a 1-click **Skip Tour** button and replay under **Studio -> Quick Tour**).
- **Zen Focus Editor:** Distraction-free desk with live Craft X-Ray, `[[LOCK]]...[[/LOCK]]` human sentence guards, Selection Polish (Tighten, Strip Filters, Show Don't Tell, Check vs Canon), Zero-AI Craft Diagnostics & Format Normaliser, native OS Save As exports (`.md`, `.txt`, `.fountain`, `.docx`, Print/PDF), 15-minute Word Sprint Timer, and native OS Read Aloud.
- **Writing Craft Academy & 17 Live Benchmark Canvases:** 8 anti-slop craft lessons, a complete 35-Node Beginner's Guide with Stone-Age desk equivalents, and a **Real Results** tab comparing *The Philosophy of Writing* across **`4` Cloud Frontier + `13` Local GPU models** on the exact same prompt - every single one loadable as a live `10`-node canvas.
- **Beta Edition Vault & GPU Performance Controls:** 51 Colour Themes (10 Core + 10 Beta Vault Suites + 31 Atelier, including the Serpent Court signature suite), 15 multi-layer SVG Ribbon Connector architectures, 10 pointer-tracked Reactive Surface modes, PC System Font Scanner, plus live Canvas Render Mode (`Smooth`, `Ultra-Fast`, `High Visuals`) and Desktop WebView GPU Acceleration settings.
- **Beta Release Posture:** Full open-core desktop studio is free during `v0.9.0-beta`. Paid plans, commercial Marketplace packs, and community package uploads remain locked as `Available at V1.0 Launch`.

---

## Build from Source

### Prerequisites
- Node.js 20+ & npm
- Rust (`rustup`) for Desktop builds
- Linux system libraries:
  - **Arch / CachyOS / Manjaro:** `sudo pacman -S webkit2gtk-4.1 gtk3 libayatana-appindicator librsvg openssl` *(optional for Read Aloud: `sudo pacman -S espeak-ng`)*
  - **Ubuntu / Debian / Mint / Pop!_OS:** `sudo apt install libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf` *(optional for Read Aloud: `sudo apt install espeak-ng`)*
  - **Fedora / RHEL / openSUSE:** `sudo dnf install webkit2gtk4.1-devel gtk3-devel libayatana-appindicator-gtk3-devel librsvg2-devel`
- Windows: MSVC Build Tools + WebView2 (pre-installed on Windows 10/11)
- macOS: Xcode Command Line Tools (`xcode-select --install`)

### Run & Build Commands
```bash
npm install
npm run typecheck && npm test

# Local dev server (browser)
npm run dev

# Production frontend bundle
npm run build

# Desktop Tauri v2 dev window
npm run tauri dev

# Build Desktop installers for your current OS:
# Linux (.AppImage, .deb, .rpm)
npm run tauri build -- --bundles appimage,deb,rpm

# Windows (.msi, .exe)
npm run tauri build -- --bundles msi,nsis

# macOS (.dmg)
npm run tauri build -- --bundles dmg

# Arch / CachyOS native package
cd packaging/arch && makepkg -si
```

---

## Documentation, Benchmarks & Security
- **Apples-to-Apples 17-Model Benchmark (`4` Frontier + `13` Local GPU):** [docs/THE_PHILOSOPHY_OF_WRITING_LOCAL_BENCHMARK_V2.md](docs/THE_PHILOSOPHY_OF_WRITING_LOCAL_BENCHMARK_V2.md)
- **Writing with Graphite for Dummies (35-Node Guide):** [docs/WRITING_WITH_GRAPHITE_FOR_DUMMIES.md](docs/WRITING_WITH_GRAPHITE_FOR_DUMMIES.md)
- **Node & Plugin Authoring Guide (Hard Way + AI Way + Creator Payouts):** [docs/PLUGIN_AND_NODE_GUIDE.md](docs/PLUGIN_AND_NODE_GUIDE.md)
- **External AI Agent Bridge (`hermes`, `claude`, `codex`, `opencode`):** [AGENT_BRIDGE.md](AGENT_BRIDGE.md)
- **Contributing:** [CONTRIBUTING.md](CONTRIBUTING.md)
- **Security & Marketplace Screening:** [SECURITY.md](SECURITY.md)