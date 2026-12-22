# ProseGraph Studio - Agent Bridge & Subscription Guide

ProseGraph Studio is designed to be driven seamlessly by both humans and external coding/writing agents (**Antigravity**, **Claude Code**, **OpenCode**, **Hermes Agent**).

## 1. Localhost Agent Bridge (`http://127.0.0.1:1429`)

When running the Desktop app (`npm run tauri dev`), ProseGraph automatically binds a localhost-only JSON bridge on `127.0.0.1:1429`.

### Endpoints
- `GET /health` - Verify the live Desktop app is running.
- `GET /state` - Read the full live canvas (`nodes`, `edges`, `metrics`, `outputs`, `engineConfig`, `userMemories`, `availablePresets`).
- `POST /action` - Execute live actions directly inside the open GUI:
  - `list_presets`
  - `load_preset` (`{ "presetId": "01-anti-slop-showcase" }`)
  - `clear_graph`
  - `tidy_layout`
  - `add_node` (`{ "nodeType": "chatArchitect", "title": "World Chat" }`)
  - `update_node` (`{ "nodeId": "world", "fields": { "worldName": "Sunken Mire" } }`)
  - `connect_edge` (`{ "source": "...", "sourceHandle": "...", "target": "...", "targetHandle": "...", "portType": "CANON" }`)
  - `set_engine` (`{ "provider": "ollama", "model": "qwen4", "effort": "high" }`)
  - `chat_send` (`{ "message": "I want to build a dark maritime world" }`)
  - `run_pipeline` (`{ "forceRerun": true }`)
  - `add_memory` (`{ "category": "style", "fact": "Prefers terse declarative prose" }`)

### Terminal CLI Wrapper
```bash
cd /mnt/q/Projects/prosegraph-studio
npm run cli -- health
npm run cli -- load 01-anti-slop-showcase
npm run cli -- engine ollama qwen4 high
npm run cli -- chat "Build a grounded salt-desert world"
npm run cli -- run
```

## 2. Subscription & Local LLM Engine Options
- **Offline Zero-AI**: Deterministic Voice DNA + 5-tier Slop Gate + Guided Chat Skills.
- **Local Ollama**: Auto-discovers installed models (`qwen4`, `huihui_ai/qwen3-abliterated:14b`, `gemma4:12b`, `hostile-review:latest`, `hermes3:8b`, etc.).
- **Subscription CLI Bridges (Desktop)**:
  - `hermes-cli` (`~/.local/bin/hermes -z`)
  - `claude-cli` (`claude -p`)
  - `codex-cli` (`codex exec`)
  - `opencode-cli` (`opencode run`)
- **Cloud API & Token Sign-Ins**: ChatGPT/OpenAI, Anthropic Claude, Google Gemini, GitHub Models (1-click import from `gh auth token`), OpenRouter, OpenAI-Compatible (`llama-server` / LM Studio / vLLM).

## 3. Hermes-Style User Memory Sync
Preferences learned inside any **AI Chat Architect** node or added in the **Codex -> Memory & Skills** tab persist locally and sync on Desktop with `~/.hermes/memories/USER.md`.
