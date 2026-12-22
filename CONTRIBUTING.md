# Contributing to Graphite Studio

Thank you for contributing to Graphite Studio.

## Local Setup
```bash
npm install
npm run typecheck && npm test
npm run dev          # Web / Mobile PWA
npm run tauri dev    # Native Desktop (requires Rust + OS WebView libraries)
```

## Pull Request Checklist
1. Keep changes modular and strictly typed (`npm run typecheck` must exit 0).
2. Add or update Vitest coverage in `tests/` (`npm test` must pass 100%, including zero overlaps and zero orphan nodes across all presets).
3. Never commit API keys, OAuth client secrets, `.env` files, or personal manuscripts.
4. For new nodes or plugins, follow [docs/PLUGIN_AND_NODE_GUIDE.md](docs/PLUGIN_AND_NODE_GUIDE.md) and ensure every node passes `scanPluginPackageForThreats`.
