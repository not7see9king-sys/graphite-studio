#!/usr/bin/env bash
# Build Graphite Studio for macOS (.dmg for Apple Silicon and/or Intel)
# Prerequisites: Node.js 20+, Rust (rustup), Xcode Command Line Tools
set -euo pipefail

cd "$(dirname "$0")/../.."
npm ci
npm run typecheck
npm test

TARGET="${1:-$(uname -m)}"
if [[ "$TARGET" == "arm64" || "$TARGET" == "aarch64" ]]; then
  rustup target add aarch64-apple-darwin
  npm run tauri build -- --target aarch64-apple-darwin --bundles dmg
elif [[ "$TARGET" == "x86_64" ]]; then
  rustup target add x86_64-apple-darwin
  npm run tauri build -- --target x86_64-apple-darwin --bundles dmg
elif [[ "$TARGET" == "universal" ]]; then
  rustup target add aarch64-apple-darwin x86_64-apple-darwin
  npm run tauri build -- --target universal-apple-darwin --bundles dmg
else
  npm run tauri build -- --bundles dmg
fi

echo "macOS .dmg bundle created under src-tauri/target/*/release/bundle/dmg/"
