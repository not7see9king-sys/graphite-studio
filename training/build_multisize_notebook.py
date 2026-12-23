#!/usr/bin/env python3
"""
Generate the multi-size (4B / 8B / 14B) open-weights Google Colab QLoRA notebook
and ready-to-publish Hugging Face model card (strictly NO auto-push to Hugging Face).
Trains and exports all selected tiers sequentially in a single A100 session, skipping
any tier whose GGUF already exists on Google Drive so restarts are resumable.
"""

from __future__ import annotations

import json
from pathlib import Path

OUT_DIR = Path("/mnt/q/Projects/prosegraph-studio/training/open_weights")
OUT_NB = OUT_DIR / "Graphite_Architect_MultiSize_Colab.ipynb"
OUT_CARD = OUT_DIR / "README_HF_MODEL_CARD.md"


def md_cell(text: str) -> dict:
    return {
        "cell_type": "markdown",
        "metadata": {},
        "source": [line + "\n" for line in text.strip("\n").splitlines()],
    }


def code_cell(code: str) -> dict:
    return {
        "cell_type": "code",
        "execution_count": None,
        "metadata": {},
        "outputs": [],
        "source": [line + "\n" for line in code.strip("\n").splitlines()],
    }


cells = [
    md_cell(
        """
# Graphite Architect Open-Weights Family - Multi-Size QLoRA Builder (`4B` / `8B` / `14B`)

Preps and trains the open-weights companion models for **Graphite Studio** using 100% clean public training data (zero private manuscripts).
Exports merged `Q4_K_M` GGUF + LoRA adapter + Ollama `Modelfile` to Google Drive ONLY (`PUSH_TO_HF = False` - nothing is uploaded to Hugging Face).

| Size Tier | Base Model (Ungated) | Exported Q4_K_M Size | Target Hardware |
| --- | --- | ---: | --- |
| **`4B`** (`graphite-architect-4b`) | `Qwen/Qwen3-4B` | ~2.6 GB | Laptops, 4-6 GB GPUs, fast local testing |
| **`8B`** (`graphite-architect-8b`) | `huihui-ai/Huihui-Qwen3-8B-abliterated-v2` | ~4.9 GB | Daily driver on 8-12 GB GPUs (RX 6700 XT / RTX 3060-4070) |
| **`14B`** (`graphite-architect-14b`) | `huihui-ai/Huihui-Qwen3-14B-abliterated-v2` | ~8.8 GB | Heavy creative & long-form synthesis on 12-24 GB GPUs |
        """
    ),
    code_cell(
        """
# 1. Configure Tiers (All 3: 4B, 8B, 14B) & Mount Google Drive
TIERS_TO_BUILD = ["4B", "8B", "14B"]
PUSH_TO_HF = False  # Strictly False - local Drive export only

TIER_MAP = {
    "4B":  {"repo": "Qwen/Qwen3-4B", "slug": "graphite-architect-4b", "r": 16, "alpha": 32},
    "8B":  {"repo": "huihui-ai/Huihui-Qwen3-8B-abliterated-v2", "slug": "graphite-architect-8b", "r": 16, "alpha": 32},
    "14B": {"repo": "huihui-ai/Huihui-Qwen3-14B-abliterated-v2", "slug": "graphite-architect-14b", "r": 16, "alpha": 32},
}

import gc, json, os, shutil, time, torch
from pathlib import Path
from google.colab import drive

drive.mount('/content/drive', force_remount=False)
WORK_DIR = Path('/content/drive/MyDrive/Colab Notebooks/Graphite_OpenWeights_Prep')
DATASET_PATH = WORK_DIR / 'graphite_architect_public_train.jsonl'
MASTER_STATUS = WORK_DIR / 'multisize_status.json'

assert torch.cuda.is_available(), 'Attach an A100 or L4 GPU runtime.'
assert DATASET_PATH.exists(), f'Dataset missing at {DATASET_PATH}'
GPU_NAME = torch.cuda.get_device_name(0)
VRAM_GB = round(torch.cuda.get_device_properties(0).total_memory / (1024**3), 1)
USE_BF16 = torch.cuda.is_bf16_supported()
print(f"Tiers={TIERS_TO_BUILD} | GPU={GPU_NAME} ({VRAM_GB} GB) | bf16={USE_BF16} | Dataset={DATASET_PATH.stat().st_size // 1024} KB")
        """
    ),
    code_cell(
        """
# 2. Install Unsloth (Python 3.13 / A100 compatible)
!pip install -q --upgrade unsloth unsloth_zoo bitsandbytes accelerate peft trl sentencepiece protobuf "datasets>=3.4.1,<4.0.0" "huggingface_hub>=0.34.0" hf_transfer
import unsloth, trl, torch
print(f"Ready: unsloth={unsloth.__version__} | trl={trl.__version__} | cuda={torch.cuda.is_available()}")
        """
    ),
    code_cell(
        """
# 3. Train & Export Each Tier (4B -> 8B -> 14B) Sequentially to Google Drive (Zero HF Push)
from unsloth import FastLanguageModel
from unsloth.chat_templates import get_chat_template
from datasets import load_dataset
from trl import SFTConfig, SFTTrainer

raw_ds = load_dataset('json', data_files=str(DATASET_PATH), split='train')
results = {}

def write_modelfile(gguf_dir: Path, slug: str):
    modelfile = f'''FROM ./{slug}-q4_k_m.gguf

TEMPLATE \"\"\"{{{{- if .System }}}}<|im_start|>system
{{{{ .System }}}}<|im_end|>
{{{{ end }}}}{{{{- range .Messages }}}}{{{{- if eq .Role "user" }}}}<|im_start|>user
{{{{ .Content }}}}<|im_end|>
{{{{ else if eq .Role "assistant" }}}}<|im_start|>assistant
<think>

</think>

{{{{ .Content }}}}<|im_end|>
{{{{ end }}}}{{{{- end }}}}<|im_start|>assistant
<think>

</think>

\"\"\"

PARAMETER stop "<|im_end|>"
PARAMETER stop "<|endoftext|>"
PARAMETER temperature 0.65
PARAMETER top_p 0.9
PARAMETER repeat_penalty 1.08
PARAMETER num_ctx 16384
'''
    (gguf_dir / 'Modelfile').write_text(modelfile)

for tier in TIERS_TO_BUILD:
    cfg = TIER_MAP[tier]
    slug = cfg['slug']
    out_tier_dir = WORK_DIR / slug
    gguf_drive = out_tier_dir / 'gguf_export'
    gguf_drive.mkdir(parents=True, exist_ok=True)
    target_gguf = gguf_drive / f"{slug}-q4_k_m.gguf"
    status_file = out_tier_dir / 'status.json'

    if target_gguf.exists() and target_gguf.stat().st_size > 500_000_000:
        print(f"[SKIP] {slug} GGUF already on Drive ({target_gguf.stat().st_size / (1024**3):.2f} GB)")
        results[tier] = {"stage": "already_ready", "gguf": target_gguf.name}
        continue

    t0 = time.time()
    print(f"\\n========== BUILDING {tier}: {slug} ({cfg['repo']}) ==========")
    status_file.write_text(json.dumps({"tier": tier, "slug": slug, "stage": "training"}, indent=2))
    MASTER_STATUS.write_text(json.dumps({"current": tier, "results": results}, indent=2))

    max_seq = 2048 if (VRAM_GB < 24 or (tier == "14B" and VRAM_GB < 35)) else 3072
    batch_sz = 4 if (VRAM_GB >= 35 and tier != "14B") else (2 if VRAM_GB >= 20 else 1)
    grad_accum = max(1, 16 // batch_sz)

    model, tokenizer = FastLanguageModel.from_pretrained(
        model_name=cfg['repo'],
        max_seq_length=max_seq,
        dtype=None,
        load_in_4bit=True,
    )
    model = FastLanguageModel.get_peft_model(
        model,
        r=cfg['r'],
        target_modules=['q_proj', 'k_proj', 'v_proj', 'o_proj', 'gate_proj', 'up_proj', 'down_proj'],
        lora_alpha=cfg['alpha'],
        lora_dropout=0,
        bias='none',
        use_gradient_checkpointing='unsloth',
        random_state=42,
    )

    tokenizer = get_chat_template(tokenizer, chat_template='qwen-3')

    def format_prompts(batch):
        return {
            'text': [
                tokenizer.apply_chat_template(msgs, tokenize=False, add_generation_prompt=False, enable_thinking=False)
                for msgs in batch['messages']
            ]
        }

    train_ds = raw_ds.map(format_prompts, batched=True, remove_columns=raw_ds.column_names)
    print(f"Training {slug} on {len(train_ds)} public examples (batch={batch_sz}x{grad_accum}, seq={max_seq})...")

    local_ckpt = Path(f"/content/ckpt_{slug}")
    if local_ckpt.exists():
        shutil.rmtree(local_ckpt, ignore_errors=True)

    trainer = SFTTrainer(
        model=model,
        tokenizer=tokenizer,
        train_dataset=train_ds,
        dataset_text_field='text',
        max_seq_length=max_seq,
        dataset_num_proc=2,
        packing=False,
        args=SFTConfig(
            output_dir=str(local_ckpt),
            per_device_train_batch_size=batch_sz,
            gradient_accumulation_steps=grad_accum,
            warmup_steps=8,
            num_train_epochs=3,
            learning_rate=2e-4,
            fp16=not USE_BF16,
            bf16=USE_BF16,
            logging_steps=10,
            save_strategy='no',
            optim='adamw_8bit',
            weight_decay=0.01,
            lr_scheduler_type='cosine',
            seed=42,
            report_to='none',
        ),
    )

    stats = trainer.train()
    model.save_pretrained(str(out_tier_dir / 'lora_adapter'))
    tokenizer.save_pretrained(str(out_tier_dir / 'lora_adapter'))
    loss_val = round(float(stats.training_loss), 4)
    print(f"[{slug}] Training finished in {round(time.time() - t0, 1)}s | loss={loss_val}")

    # Export Q4_K_M GGUF locally then copy to Google Drive
    gguf_local = Path(f"/content/gguf_{slug}")
    if gguf_local.exists():
        shutil.rmtree(gguf_local, ignore_errors=True)
    # Remove stray root GGUFs from previous tier before exporting
    for stray in Path('/content').glob('*.gguf'):
        stray.unlink(missing_ok=True)

    model.save_pretrained_gguf(str(gguf_local), tokenizer, quantization_method='q4_k_m')
    gguf_candidates = sorted(
        set(
            list(gguf_local.glob('*.gguf'))
            + list(Path(f'{gguf_local}_gguf').glob('*.gguf'))
            + list(Path('/content').glob('*.gguf'))
        )
    )
    exported = []
    for f in gguf_candidates:
        if 'q4_k_m' in f.name.lower() or len(gguf_candidates) == 1:
            shutil.copy2(f, target_gguf)
            exported.append(f"{target_gguf.name} ({target_gguf.stat().st_size / (1024**3):.2f} GB)")
            break

    write_modelfile(gguf_drive, slug)
    os.sync()

    elapsed = round(time.time() - t0, 1)
    tier_info = {
        "tier": tier,
        "slug": slug,
        "stage": "ready_on_drive",
        "loss": loss_val,
        "elapsed_sec": elapsed,
        "exported": exported,
        "pushed_to_hf": False,
    }
    status_file.write_text(json.dumps(tier_info, indent=2))
    results[tier] = tier_info
    MASTER_STATUS.write_text(json.dumps({"current": "idle", "results": results}, indent=2))
    print(f"[DONE] {slug}: {exported} in {elapsed}s")

    # Free VRAM & local disk before next tier
    del trainer, model, tokenizer, train_ds
    gc.collect()
    torch.cuda.empty_cache()
    shutil.rmtree(local_ckpt, ignore_errors=True)
    shutil.rmtree(gguf_local, ignore_errors=True)
    shutil.rmtree(Path(f'{gguf_local}_gguf'), ignore_errors=True)
    for stray in Path('/content').glob('*.gguf'):
        stray.unlink(missing_ok=True)

MASTER_STATUS.write_text(json.dumps({"current": "all_done", "results": results}, indent=2))
print("\\nALL TIERS COMPLETE:", json.dumps(results, indent=2))
        """
    ),
]

OUT_DIR.mkdir(parents=True, exist_ok=True)
OUT_NB.write_text(
    json.dumps(
        {
            "nbformat": 4,
            "nbformat_minor": 5,
            "metadata": {
                "kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
                "language_info": {"name": "python", "version": "3.11.0"},
                "accelerator": "GPU",
                "colab": {"provenance": [], "gpuType": "A100"},
            },
            "cells": cells,
        },
        indent=2,
    ),
    encoding="utf-8",
)

card = """---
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
"""
OUT_CARD.write_text(card, encoding="utf-8")
print(f"Wrote {OUT_NB} and {OUT_CARD}")
