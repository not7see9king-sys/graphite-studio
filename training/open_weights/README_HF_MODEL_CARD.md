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

Official free open-weights companion models fine-tuned for **[Graphite Studio](https://sudobot.work/graphite)** - the local-first, visual node-based writing, research, and editorial workbench.

## Model Sizes
- **`graphite-architect-4b`** (~2.6 GB `Q4_K_M`): Ultra-fast drafting and node routing on laptops and 4-6 GB GPUs.
- **`graphite-architect-8b`** (~4.9 GB `Q4_K_M`): Daily driver for 8-12 GB GPUs (~50+ tok/s with 16K context).
- **`graphite-architect-14b`** (~8.8 GB `Q4_K_M`): Deep comparative essay, worldbuilding, and long-form craft on 12-24 GB GPUs.

## What It Is Trained For
1. **Strict Graphite Studio Harness Compliance:** Brief chat guidance + valid ```` ```prosegraph-actions ```` JSON routing long drafts directly into `Manuscript & Telemetry Studio` (`append`/`prepend` safe).
2. **Anti-Slop Craft Discipline:** Calm, concrete, tactile English prose free of common AI clichés and filler transitions.
3. **Creative Fiction Craft Without Refusals:** Handles crime mysteries, legal disputes, noir drama, and dark fantasy cleanly as narrative craft.

## Quick Start with Ollama + Graphite Studio
```bash
ollama create graphite-architect:8b -f Modelfile
```
Then open **Graphite Studio -> Engine -> Ollama Local**, click **Refresh**, and select `graphite-architect:8b`.
