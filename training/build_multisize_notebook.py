#!/usr/bin/env python3
"""
Generate the multi-size (4B / 8B / 14B) open-weights Google Colab QLoRA notebook
and ready-to-publish Hugging Face model card (strictly NO auto-push to Hugging Face).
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

Preps the open-weights companion models for **Graphite Studio** using 100% clean public training data (zero private manuscripts).
Exports merged `Q4_K_M` GGUF + LoRA adapter + Ollama `Modelfile` to Google Drive ONLY (`PUSH_TO_HF = False` by default - nothing is uploaded to Hugging Face until you explicitly enable it).

| Size Tier | Base Model (Ungated) | Exported Q4_K_M Size | Target Hardware |
| --- | --- | ---: | --- |
| **`4B`** (`graphite-architect-4b`) | `Qwen/Qwen3-4B` (or abliterated variant) | ~2.6 GB | Laptops, 4-6 GB GPUs, fast local testing |
| **`8B`** (`graphite-architect-8b`) | `huihui-ai/Huihui-Qwen3-8B-abliterated-v2` | ~4.9 GB | Daily driver on 8-12 GB GPUs (RX 6700 XT / RTX 3060-4070) |
| **`14B`** (`graphite-architect-14b`) | `huihui-ai/Huihui-Qwen3-14B-abliterated` | ~8.8 GB | Heavy creative & long-form synthesis on 12-24 GB GPUs |
        """
    ),
    code_cell(
        """
# 1. Select Model Tier (4B, 8B, or 14B) & Mount Google Drive
MODEL_TIER = "8B"  # @param ["4B", "8B", "14B"]
PUSH_TO_HF = False  # Keep False until ready to publish to Hugging Face

TIER_MAP = {
    "4B":  {"repo": "Qwen/Qwen3-4B", "slug": "graphite-architect-4b", "r": 16, "alpha": 32},
    "8B":  {"repo": "huihui-ai/Huihui-Qwen3-8B-abliterated-v2", "slug": "graphite-architect-8b", "r": 16, "alpha": 32},
    "14B": {"repo": "huihui-ai/Huihui-Qwen3-14B-abliterated", "slug": "graphite-architect-14b", "r": 16, "alpha": 32},
}
CFG = TIER_MAP[MODEL_TIER]

import json, time, torch
from pathlib import Path
from google.colab import drive

drive.mount('/content/drive', force_remount=False)
WORK_DIR = Path('/content/drive/MyDrive/Colab Notebooks/Graphite_OpenWeights_Prep')
OUT_TIER_DIR = WORK_DIR / CFG['slug']
OUT_TIER_DIR.mkdir(parents=True, exist_ok=True)
DATASET_PATH = WORK_DIR / 'graphite_architect_public_train.jsonl'
STATUS_FILE = OUT_TIER_DIR / 'status.json'

assert torch.cuda.is_available(), 'Attach an A100 or L4 GPU runtime.'
GPU_NAME = torch.cuda.get_device_name(0)
VRAM_GB = round(torch.cuda.get_device_properties(0).total_memory / (1024**3), 1)
USE_BF16 = torch.cuda.is_bf16_supported()
print(f"Tier={MODEL_TIER} ({CFG['repo']}) | GPU={GPU_NAME} ({VRAM_GB} GB) | Dataset exists={DATASET_PATH.exists()}")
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
# 3. Load Base Model, Attach LoRA, Train, & Save LoRA + Checkpoints to Drive
from unsloth import FastLanguageModel
from unsloth.chat_templates import get_chat_template
from datasets import load_dataset
from trl import SFTConfig, SFTTrainer

MAX_SEQ_LENGTH = 2048 if (VRAM_GB < 24 or MODEL_TIER == "14B" and VRAM_GB < 35) else 3072
BATCH_SIZE = 4 if (VRAM_GB >= 35 and MODEL_TIER != "14B") else (2 if VRAM_GB >= 20 else 1)
GRAD_ACCUM = max(1, 16 // BATCH_SIZE)

model, tokenizer = FastLanguageModel.from_pretrained(
    model_name=CFG['repo'],
    max_seq_length=MAX_SEQ_LENGTH,
    dtype=None,
    load_in_4bit=True,
)
model = FastLanguageModel.get_peft_model(
    model,
    r=CFG['r'],
    target_modules=['q_proj', 'k_proj', 'v_proj', 'o_proj', 'gate_proj', 'up_proj', 'down_proj'],
    lora_alpha=CFG['alpha'],
    lora_dropout=0,
    bias='none',
    use_gradient_checkpointing='unsloth',
    random_state=42,
)

tokenizer = get_chat_template(tokenizer, chat_template='qwen-3')
raw_ds = load_dataset('json', data_files=str(DATASET_PATH), split='train')

def format_prompts(batch):
    return {
        'text': [
            tokenizer.apply_chat_template(msgs, tokenize=False, add_generation_prompt=False, enable_thinking=False)
            for msgs in batch['messages']
        ]
    }

train_ds = raw_ds.map(format_prompts, batched=True, remove_columns=raw_ds.column_names)
print(f"Training {CFG['slug']} on {len(train_ds)} public examples (batch={BATCH_SIZE}x{GRAD_ACCUM})...")

trainer = SFTTrainer(
    model=model,
    tokenizer=tokenizer,
    train_dataset=train_ds,
    dataset_text_field='text',
    max_seq_length=MAX_SEQ_LENGTH,
    dataset_num_proc=2,
    packing=False,
    args=SFTConfig(
        output_dir=str(OUT_TIER_DIR / 'checkpoints'),
        per_device_train_batch_size=BATCH_SIZE,
        gradient_accumulation_steps=GRAD_ACCUM,
        warmup_steps=10,
        num_train_epochs=3,
        learning_rate=2e-4,
        fp16=not USE_BF16,
        bf16=USE_BF16,
        logging_steps=5,
        save_strategy='steps',
        save_steps=50,
        save_total_limit=2,
        optim='adamw_8bit',
        weight_decay=0.01,
        lr_scheduler_type='cosine',
        seed=42,
        report_to='none',
    ),
)

stats = trainer.train()
model.save_pretrained(str(OUT_TIER_DIR / 'lora_adapter'))
tokenizer.save_pretrained(str(OUT_TIER_DIR / 'lora_adapter'))
STATUS_FILE.write_text(json.dumps({'tier': MODEL_TIER, 'slug': CFG['slug'], 'stage': 'trained', 'loss': round(float(stats.training_loss), 4)}, indent=2))
print("Training done:", stats)
        """
    ),
    code_cell(
        """
# 4. Export Merged Q4_K_M GGUF + Qwen3 ChatML Ollama Modelfile to Google Drive (NO HF push)
import shutil, os

GGUF_LOCAL = Path(f"/content/gguf_{CFG['slug']}")
GGUF_DRIVE = OUT_TIER_DIR / 'gguf_export'
GGUF_DRIVE.mkdir(parents=True, exist_ok=True)

model.save_pretrained_gguf(str(GGUF_LOCAL), tokenizer, quantization_method='q4_k_m')

gguf_candidates = sorted(
    set(
        list(GGUF_LOCAL.glob('*.gguf'))
        + list(Path(f'{GGUF_LOCAL}_gguf').glob('*.gguf'))
        + list(Path('/content').glob('*.gguf'))
    )
)
exported = []
for f in gguf_candidates:
    if 'q4_k_m' in f.name.lower() or len(gguf_candidates) == 1:
        dst = GGUF_DRIVE / f"{CFG['slug']}-q4_k_m.gguf"
        shutil.copy2(f, dst)
        exported.append(f"{dst.name} ({dst.stat().st_size / (1024**3):.2f} GB)")
        break

modelfile = f'''FROM ./{CFG['slug']}-q4_k_m.gguf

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
(GGUF_DRIVE / 'Modelfile').write_text(modelfile)
os.sync()
STATUS_FILE.write_text(json.dumps({'tier': MODEL_TIER, 'slug': CFG['slug'], 'stage': 'ready_on_drive', 'exported': exported, 'pushed_to_hf': False}, indent=2))
print("Prepped on Google Drive (not pushed to Hugging Face):", exported)
drive.flush_and_unmount()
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
