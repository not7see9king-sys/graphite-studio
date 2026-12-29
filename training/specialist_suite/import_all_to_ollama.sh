#!/usr/bin/env bash
set -euo pipefail

SUITE_DIR="${1:-.}"
DOMAINS=(tutor legal cfo pm)
SIZES=(4b 8b 14b)

imported=0
for dom in "${DOMAINS[@]}"; do
  for sz in "${SIZES[@]}"; do
    slug="graphite-${dom}-${sz}"
    tag="graphite-${dom}:${sz}"
    modelfile="${SUITE_DIR}/${slug}/gguf_export/Modelfile"
    gguf="${SUITE_DIR}/${slug}/gguf_export/${slug}-q4_k_m.gguf"
    if [[ -f "${modelfile}" && -f "${gguf}" ]]; then
      echo "Importing ${tag} from ${modelfile}..."
      (cd "${SUITE_DIR}/${slug}/gguf_export" && ollama create "${tag}" -f Modelfile)
      imported=$((imported + 1))
    else
      echo "[skip] ${tag} not found under ${SUITE_DIR}/${slug}/gguf_export"
    fi
  done
done

echo "Imported ${imported} Graphite Specialist model(s) into local Ollama."
ollama list | grep -E "graphite-(tutor|legal|cfo|pm)" || true
