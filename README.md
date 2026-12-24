# Graphite Studio (`v0.9.0-beta`)

Open-core, local-first visual node studio for creative writers, Dungeon Masters, researchers, legal teams, and small businesses. Built with React 19, TypeScript, Tailwind CSS v4, `@xyflow/react`, and Tauri v2 (Rust).

- **Desktop Installers (GitHub Releases):**
  - **Linux:** `.AppImage`, `.deb`, `.rpm`, and Arch / CachyOS `PKGBUILD` ([packaging/arch](packaging/arch))
  - **Windows:** `.msi` and `.exe` (NSIS installer)
  - **macOS:** `.dmg` (Apple Silicon `aarch64` & Intel `x86_64`)
- **Docker Container (GHCR + Local Compose):**
  - Image: `ghcr.io/not7see9king-sys/graphite-studio:0.9.0-beta` (and `:latest`)
  - Local clean build: `docker compose up -d --build` -> `http://127.0.0.1:4173/`

## Highlights
- **35 Visual Nodes, 33 Pre-Wired Pipelines & 12 Built-In Skills:** Creative writing, Anti-Slop auditing, Voice DNA, reusable auto-absorbing Memory Banks, interactive AI Chat Architects, Live D&D Dungeon Master table, Legal Contradiction Auditor, Work & Billable Timer (with shift cap + AES-256 user lock), Invoice Generator, Spreadsheet/Ledger, SQLite, Word `.docx`, Web Browser, In-App Email Drafter, Multi-Platform Messaging Hub, Google Workspace OAuth 2.0, Sticky Notes, Calendar, and Zero-AI ComfyUI / External App bridges.
- **100% Zero-AI Offline Mode + Local LLMs + Cloud OAuth:** Works completely offline with deterministic Slop Gate, Voice DNA, Zero-AI Craft Diagnostics, and Zero-AI Project Folder Learning, or connects to local Ollama / `llama-server`, Nous Portal OAuth, OpenRouter OAuth PKCE, GitHub Models, and CLI subscriptions (`hermes`, `claude`, `codex`, `opencode`).
- **Zen Focus Editor:** Distraction-free writing desk with live Craft X-Ray, `[[LOCK]]...[[/LOCK]]` human sentence guards, Selection Polish (Tighten, Strip Filters, Show Don't Tell, Check vs Canon), Zero-AI Craft Diagnostics & Format Normaliser, native OS Save As exports (`.md`, `.txt`, `.fountain`, `.docx`, Print/PDF), 15-minute Word Sprint Timer, and native OS Read Aloud.
- **Writing Craft Academy & Live Benchmarks:** Includes 8 anti-slop craft lessons, a complete 35-Node Beginner's Guide with Stone-Age desk equivalents, and a **Real Results** tab comparing *The Philosophy of Writing* across `6` models with a live full-essay reader and `5` one-click 10-node canvas snapshots.
- **Beta Edition Vault & GPU Performance Controls:** 50 Colour Themes (10 Core + 9 Beta Vault Suites + 31 Atelier), 15 multi-layer SVG Ribbon Connector architectures, 10 pointer-tracked Reactive Surface modes, PC System Font Scanner + Curated Foundry fonts, plus live Canvas Render Mode (`Smooth`, `Ultra-Fast`, `High Visuals`) and Desktop WebView GPU Acceleration settings.
- **Beta Release Posture:** Full open-core desktop studio is free during `v0.9.0-beta`. Paid plans, commercial Marketplace packs, and community package uploads are locked as `Available at V1.0 Launch`.

## Quick Start with Docker

```bash
# Pull from GitHub Container Registry (after release workflow runs)
docker pull ghcr.io/not7see9king-sys/graphite-studio:latest
docker run -d -p 4173:80 --name graphite-studio ghcr.io/not7see9king-sys/graphite-studio:latest

# Or build locally from source with Docker Compose
docker compose up -d --build
# Open http://127.0.0.1:4173/
```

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

## Documentation, Showcases & Security
- **Writing with Graphite for Dummies (35-Node Guide):** [docs/WRITING_WITH_GRAPHITE_FOR_DUMMIES.md](docs/WRITING_WITH_GRAPHITE_FOR_DUMMIES.md)
- **The Philosophy of Writing (Gemini Neon Showcase):** [docs/THE_PHILOSOPHY_OF_WRITING_GEMINI_NEON_SHOWCASE.md](docs/THE_PHILOSOPHY_OF_WRITING_GEMINI_NEON_SHOWCASE.md)
- **The Philosophy of Writing (Local Graphite LLM Benchmark Report):** [docs/THE_PHILOSOPHY_OF_WRITING_GRAPHITE_REPORT.md](docs/THE_PHILOSOPHY_OF_WRITING_GRAPHITE_REPORT.md)
- **Node & Plugin Authoring Guide (Hard Way + AI Way + Creator Payouts):** [docs/PLUGIN_AND_NODE_GUIDE.md](docs/PLUGIN_AND_NODE_GUIDE.md)
- **Contributing:** [CONTRIBUTING.md](CONTRIBUTING.md)
- **Security & Marketplace Screening:** [SECURITY.md](SECURITY.md)
