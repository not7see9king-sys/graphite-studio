#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STAGE_DIR="$ROOT_DIR/backend/graphite-web/public/graphite"

echo "[1/3] Building Graphite Studio Web PWA for /graphite/..."
cd "$ROOT_DIR"
VITE_BASE_PATH=/graphite/ npm run build

echo "[2/3] Staging static assets (excluding >25 MiB local TinyASR weight; browser fetches & caches on demand)..."
rm -rf "$ROOT_DIR/backend/graphite-web/public"
mkdir -p "$STAGE_DIR"
cp -a "$ROOT_DIR/dist/." "$STAGE_DIR/"
rm -f "$STAGE_DIR/tinyasr/en-ru-uk.tzf.gz"

echo "[3/3] Deploying to Cloudflare Workers route sudobot.work/graphite/*..."
cd "$ROOT_DIR/backend/graphite-web"
npx wrangler deploy "$@"
