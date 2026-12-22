# Graphite Studio

Open-core, local-first visual node studio for creative writers, Dungeon Masters, researchers, legal teams, and small businesses. Built with React 19, TypeScript, Tailwind CSS v4, `@xyflow/react`, and Tauri v2 (Rust).

- **Web & Mobile PWA:** Hosted at `https://sudobot.work/graphite/`
- **Desktop:** Linux (`.AppImage`, `.deb`, `.rpm`, Arch/CachyOS `PKGBUILD`), Windows (`.msi`, `.exe`), macOS (`.dmg`)

## Highlights
- **30 Visual Nodes & 33 Pre-Wired Pipelines:** Creative writing, Anti-Slop auditing, Voice DNA, reusable auto-absorbing Memory Banks, interactive AI Chat Architects, Live D&D Dungeon Master table, Legal Contradiction Auditor, Spreadsheet/Ledger, SQLite, Word `.docx`, Web Browser (with YouTube/Spotify embeds + Pop-Out native browser), In-App Email Drafter, Google Workspace OAuth 2.0 PKCE, and Zero-AI ComfyUI / External App bridges.
- **100% Zero-AI Offline Mode + Local LLMs + Cloud OAuth:** Works offline with deterministic Slop Gate, Voice DNA, and Zero-AI Project Folder Learning, or connects to local Ollama / `llama-server`, Nous Portal OAuth, OpenRouter OAuth PKCE, GitHub Models, and CLI subscriptions (`hermes`, `claude`, `codex`, `opencode`).
- **Theme & Studio Style Engine:** 10 Colour Themes (5 Dark + 5 Light), 8 Procedural Colour Spectrums (Metallic, Pastel, Neon, Ink & Parchment, Monochrome, Jewel, Botanical, Cyber Glass), 10 Studio Styles, custom local system fonts, surface finishes, node under-glow, active border pulses, and glowing data-packet connectors.
- **Native Project Portability & Security:** `.graphite.json` single-file project bundles with 30-second autosave/crash recovery, OS-native keyring secret storage (`secret-tool` / macOS Keychain + `0600` fallback), automatic Google OAuth refresh, and a static threat scanner blocking malicious Marketplace plugins.

## Build from Source

### Prerequisites
- Node.js 20+ & npm
- Rust (`rustup`) for Desktop builds
- Linux system libraries:
  - **Arch / CachyOS / Manjaro:** `sudo pacman -S webkit2gtk-4.1 gtk3 libayatana-appindicator librsvg openssl`
  - **Ubuntu / Debian / Mint / Pop!_OS:** `sudo apt install libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf`
  - **Fedora / RHEL / openSUSE:** `sudo dnf install webkit2gtk4.1-devel gtk3-devel libayatana-appindicator-gtk3-devel librsvg2-devel`

### Run & Build Commands
```bash
npm install
npm run typecheck && npm test

# Web / Mobile PWA dev server
npm run dev

# Production Web / PWA bundle for https://sudobot.work/graphite/
npm run build:web

# Generic relative-path build (used by Tauri desktop)
npm run build

# Desktop Tauri v2 dev window
npm run tauri dev

# Build Linux packages (.AppImage, .deb, .rpm)
npm run tauri build -- --bundles appimage,deb,rpm

# Arch / CachyOS native package
cd packaging/arch && makepkg -si
```

## Extending Graphite Studio & Security
- **Node & Plugin Authoring Guide (Hard Way + AI Way + Creator Payouts):** [docs/PLUGIN_AND_NODE_GUIDE.md](docs/PLUGIN_AND_NODE_GUIDE.md)
- **Contributing:** [CONTRIBUTING.md](CONTRIBUTING.md)
- **Security & Marketplace Screening:** [SECURITY.md](SECURITY.md)
- **Deploying `sudobot.work/graphite` Auth & Stripe Billing:** [backend/sudobot-api/README.md](backend/sudobot-api/README.md)
