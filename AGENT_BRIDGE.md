# Graphite Studio - Agent Bridge & Subscription Guide

Graphite Studio is designed to be driven seamlessly by both humans and external coding/writing agents (**Antigravity**, **Claude Code**, **OpenCode**, **Hermes Agent**).

## 1. Authenticated Localhost Agent Bridge (`http://127.0.0.1:1429`)

When running the Desktop app (`npm run tauri dev`), Graphite Studio binds a localhost-only JSON bridge on `127.0.0.1:1429`.

### Security & Bearer Token Authentication
- At app startup, Graphite Studio generates a random 32-byte hex Bearer token and writes it with `0600` permissions to:
  - **Linux:** `~/.config/studio.graphite.desktop/bridge_token`
  - **macOS:** `~/Library/Application Support/studio.graphite.desktop/bridge_token`
  - **Windows:** `%APPDATA%\studio.graphite.desktop\bridge_token`
- `/state` and `/action` enforce `Authorization: Bearer <token>` with constant-time comparison and emit **no** `Access-Control-Allow-Origin: *` header.
- `/health` and `/oauth/*` remain public for liveness checks and OAuth loopback callbacks.

### Example Request
```bash
TOKEN=$(cat ~/.config/studio.graphite.desktop/bridge_token)
curl -H "Authorization: Bearer $TOKEN" http://127.0.0.1:1429/state
```

### Endpoints
- `GET /health` - Verify the live Desktop app is running (public).
- `GET /state` - Read the full live canvas (`nodes`, `edges`, `metrics`, `outputs`, `engineConfig`, `userMemories`) — requires Bearer token.
- `POST /action` - Execute live actions directly inside the open GUI — requires Bearer token:
  - `list_presets`
  - `load_preset` (`{ "presetId": "01-anti-slop-showcase" }`)
  - `clear_graph`, `tidy_layout`
  - `add_node`, `update_node`, `remove_node`, `connect_edge`
  - `set_engine` (`{ "provider": "ollama", "model": "gemma4-heretic:12b-q4", "effort": "high" }`)
  - `chat_send`, `run_pipeline`, `add_memory`

## 2. Subscription & Local LLM Engine Options
- **Offline Zero-AI:** Deterministic Voice DNA + 5-tier Slop Gate + Guided Chat Skills.
- **Local Ollama / Magnitude:** Auto-discovers installed models (`graphite-guide:8b`, `graphite-ssp-guide:8b`, `graphite-ssp:8b`, `gemma4-heretic:12b-q4`, `Qwen4-35B-A3B`, etc.).
- **Subscription CLI Bridges (Desktop):** `hermes-cli`, `claude-cli`, `codex-cli`, `opencode-cli`.
- **Cloud API & OAuth Sign-Ins:** Nous Portal, OpenRouter PKCE, ChatGPT/OpenAI, Anthropic Claude, Google Gemini, GitHub Models (`gh auth token`).

## 3. Hermes-Style User Memory Sync
Preferences learned inside **AI Chat Architect** or **Codex -> Memory & Skills** persist locally and sync on Desktop with `~/.hermes/memories/USER.md`.
