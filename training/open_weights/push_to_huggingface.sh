#!/usr/bin/env bash
# Push Graphite Architect Open-Weights Family (4B / 8B / 14B GGUFs + Modelfiles + Model Card)
# to Hugging Face, linking back to https://github.com/not7see9king-sys/graphite-studio
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
HF_BIN="${HF_BIN:-$(command -v hf || echo "$HOME/.local/bin/hf")}"

if [[ ! -x "$HF_BIN" ]]; then
  echo "Error: Hugging Face CLI ('hf') not found. Install with: pipx install huggingface_hub"
  exit 1
fi

WHOAMI="$("$HF_BIN" auth whoami 2>/dev/null | head -n 1 | awk '{print $1}' || true)"
if [[ -z "$WHOAMI" ]]; then
  echo "Not logged in to Hugging Face. Run: $HF_BIN auth login"
  exit 1
fi

REPO_ID="${1:-$WHOAMI/graphite-architect-gguf}"
echo "Target Hugging Face repo: https://huggingface.co/$REPO_ID"

"$HF_BIN" repo create "$REPO_ID" --repo-type model --exist-ok

cp "$SCRIPT_DIR/README_HF_MODEL_CARD.md" "$SCRIPT_DIR/gguf_local/README.md"
"$HF_BIN" upload "$REPO_ID" "$SCRIPT_DIR/gguf_local" . --repo-type model \
  --commit-message "Publish Graphite Architect 4B/8B/14B GGUF family for Graphite Studio (https://github.com/not7see9king-sys/graphite-studio)"

echo "Done! Published at: https://huggingface.co/$REPO_ID"
