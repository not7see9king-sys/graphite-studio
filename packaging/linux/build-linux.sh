#!/usr/bin/env bash
# Build Graphite Studio for Linux (.AppImage, .deb, .rpm)
# Prerequisites: Node.js 20+, Rust (rustup), webkit2gtk-4.1, gtk3, libayatana-appindicator, librsvg
set -euo pipefail

cd "$(dirname "$0")/../.."
npm ci
npm run typecheck
npm test
npm run tauri build -- --bundles appimage,deb,rpm

echo "Linux bundles created under src-tauri/target/release/bundle/"
