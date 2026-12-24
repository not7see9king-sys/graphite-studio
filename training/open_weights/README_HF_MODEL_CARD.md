---
license: apache-2.0
tags:
  - graphite-studio
  - creative-writing
  - anti-slop
  - gguf
  - qwen3
  - ollama
language:
  - en
---

# Graphite Architect Open-Weights Family (`4B` / `8B` / `14B`)

Official free open-weights companion models fine-tuned for **[Graphite Studio](https://github.com/not7see9king-sys/graphite-studio)** - the open-core, local-first visual node studio for creative writers, researchers, legal teams, and tabletop Game Masters.

- **Source Code, Desktop Installers (Linux / Windows / macOS) & Docker Image:** [https://github.com/not7see9king-sys/graphite-studio](https://github.com/not7see9king-sys/graphite-studio)
- **Container Registry:** `ghcr.io/not7see9king-sys/graphite-studio:latest`

## Model Files (`Q4_K_M` GGUF + Ollama Modelfiles)

| File | Size | Best Hardware Fit | Clean Docker Benchmark (*The Philosophy of Writing*) |
| --- | ---: | --- | --- |
| `graphite-architect-4b-q4_k_m.gguf` (`Modelfile.4b`) | `2.33 GB` | Laptops & 4-6 GB GPUs | `20.0s` full 10-node run, `0 / 100` Slop Score (`450` words) |
| `graphite-architect-8b-q4_k_m.gguf` (`Modelfile.8b`) | `4.68 GB` | Daily driver on 8-12 GB GPUs | `112.1s` full 10-node run, `9 / 100` Slop Score (`638` words) |
| `graphite-architect-14b-q4_k_m.gguf` (`Modelfile.14b`) | `8.38 GB` | 16-24 GB GPUs (or headless 12 GB) | Lowest A100 training loss (`0.7860`, step-70 `0.0127`) |

## What These Models Are Trained For
1. **Strict Graphite Studio Harness Compliance:** Concise chat guidance + valid ```` ```prosegraph-actions ```` JSON blocks routing drafts directly into `Manuscript & Telemetry Studio` (`append` / `prepend` safe).
2. **Anti-Slop Craft Discipline:** Grounded, concrete English prose stripped of common AI clichés, antithesis crutches, and filler transitions.
3. **Unrestricted Creative Fiction Craft:** Handles mysteries, noir crime drama, legal disputes, and dark fantasy cleanly as narrative craft without unnecessary refusals.

## Quick Start with Ollama + Graphite Studio

```bash
# 1. Download your preferred size (8B recommended for 8-12 GB GPUs)
ollama create graphite-architect:8b -f Modelfile.8b

# 2. Launch Graphite Studio (Desktop or Docker):
#    https://github.com/not7see9king-sys/graphite-studio
#    Open Engine -> Ollama Local -> Refresh -> select graphite-architect:8b
```

## Licence
Released under **Apache 2.0** alongside [Graphite Studio](https://github.com/not7see9king-sys/graphite-studio).
