#!/usr/bin/env bash
# Download (resumable) and run Qwen4-35B-A3B-abliterated (UD-IQ2_XS, 24.52 GB)
# on AMD RX 6700 XT (12 GB Vulkan VRAM) + 31 GB System RAM via llama-server.
#
# Memory layout:
#   - Attention, shared layers, 18 MoE layers & KV cache -> RX 6700 XT VRAM (-ngl 99 --n-cpu-moe 22 -fa on)
#   - Remaining 22 MoE layers & sparse mmap 11.5 GB Engram table -> Root SSD + System RAM
#   - Zero zram swap thrashing; OpenAI-compatible API on http://127.0.0.1:10100/v1

set -euo pipefail

MODEL_DIR="${QWEN4_MODEL_DIR:-/home/notseeking/models/qwen4/SC117-UD-IQ2_XS}"
SHARD1="${MODEL_DIR}/Qwen4-35B-A3B-abliterated-UD-IQ2_XS-00001-of-00002.gguf"
SHARD2="${MODEL_DIR}/Qwen4-35B-A3B-abliterated-UD-IQ2_XS-00002-of-00002.gguf"
BASE_URL="https://huggingface.co/SC117/Qwen4-35B-A3B-abliterated-UD-GGUF/resolve/main/UD-IQ2_XS"
PORT="${QWEN4_PORT:-10100}"
CTX="${QWEN4_CTX:-8192}"
THREADS="${QWEN4_THREADS:-12}"
N_CPU_MOE="${QWEN4_N_CPU_MOE:-22}"

mkdir -p "${MODEL_DIR}"

download_if_needed() {
  local fname="$1"
  local dest="${MODEL_DIR}/${fname}"
  echo "[qwen4] Ensuring ${fname}..."
  curl -fL -C - --retry 5 --retry-delay 3 -o "${dest}" "${BASE_URL}/${fname}"
}

if [[ "${1:-}" == "--download-only" ]]; then
  download_if_needed "Qwen4-35B-A3B-abliterated-UD-IQ2_XS-00001-of-00002.gguf"
  download_if_needed "Qwen4-35B-A3B-abliterated-UD-IQ2_XS-00002-of-00002.gguf"
  echo "[qwen4] Download complete:"
  ls -lh "${MODEL_DIR}"
  exit 0
fi

if [[ ! -f "${SHARD1}" || ! -f "${SHARD2}" ]]; then
  download_if_needed "Qwen4-35B-A3B-abliterated-UD-IQ2_XS-00001-of-00002.gguf"
  download_if_needed "Qwen4-35B-A3B-abliterated-UD-IQ2_XS-00002-of-00002.gguf"
fi

# Unload any idle Ollama models so RX 6700 XT has full 12 GB VRAM free
if command -v ollama >/dev/null 2>&1; then
  for m in $(ollama ps 2>/dev/null | awk 'NR>1 {print $1}'); do
    echo "[qwen4] Unloading Ollama model ${m} to free VRAM..."
    ollama stop "${m}" || true
  done
fi

echo "[qwen4] Starting llama-server (Vulkan RX 6700 XT + RAM MoE/Engram offload) on http://127.0.0.1:${PORT}/v1 ..."
exec llama-server \
  -m "${SHARD1}" \
  --alias "qwen4-35b-a3b-abliterated" \
  --host 127.0.0.1 \
  --port "${PORT}" \
  --ctx-size "${CTX}" \
  --parallel 1 \
  --threads "${THREADS}" \
  --load-mode mmap \
  -ngl 99 \
  --n-cpu-moe "${N_CPU_MOE}" \
  --flash-attn on \
  --jinja
