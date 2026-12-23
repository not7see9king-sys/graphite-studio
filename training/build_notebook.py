#!/usr/bin/env python3
"""Generate the ready-to-run Google Colab QLoRA training notebook for Graphite Studio + SSP."""

from __future__ import annotations

import json
from pathlib import Path

OUT_NB = Path("/mnt/q/Projects/prosegraph-studio/training/Graphite_SSP_Qwen3_8B_QLoRA.ipynb")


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
# Graphite Studio + SSP Voice QLoRA Fine-Tune (`Qwen3-8B-abliterated-v2`)

Fine-tunes `huihui-ai/Huihui-Qwen3-8B-abliterated-v2` (uncensored, ungated, 40K context, ~5.0 GB as `Q4_K_M` GGUF for a 12 GB RX 6700 XT) on:
- Clean Serpent Slayer Productions (SSP) anti-slop prose across fiction and non-fiction anchor manuscripts
- Graphite Studio Chat Architect harness rules (brief replies, valid ```` ```prosegraph-actions ```` JSON routing drafts to `manuscriptStudio`, `append`/`prepend` discipline, non-refusal on creative fiction craft, and Slop Gate line-edit repair)

**Outputs saved straight to Google Drive (`/content/drive/MyDrive/Colab Notebooks/Graphite_SSP_QLoRA/`):**
1. Checkpoints every 50 steps (`checkpoints/`)
2. Live progress file (`status.json`)
3. LoRA adapter (`lora_adapter/`)
4. Ollama-ready `Q4_K_M` GGUF (`gguf_export/`) + `Modelfile`
        """
    ),
    code_cell(
        """
# 1. Check GPU & Mount Google Drive
import json, os, time, torch
from pathlib import Path
from google.colab import drive

drive.mount('/content/drive', force_remount=False)

WORK_DIR = Path('/content/drive/MyDrive/Colab Notebooks/Graphite_SSP_QLoRA')
WORK_DIR.mkdir(parents=True, exist_ok=True)
DATASET_PATH = WORK_DIR / 'graphite_ssp_train.jsonl'
CKPT_DIR = WORK_DIR / 'checkpoints'
STATUS_FILE = WORK_DIR / 'status.json'

assert torch.cuda.is_available(), 'No GPU runtime attached! Switch Runtime -> Change runtime type -> GPU (A100, L4, or T4).'
GPU_NAME = torch.cuda.get_device_name(0)
VRAM_GB = round(torch.cuda.get_device_properties(0).total_memory / (1024**3), 1)
USE_BF16 = torch.cuda.is_bf16_supported()
print(f'GPU: {GPU_NAME} ({VRAM_GB} GB VRAM) | bf16={USE_BF16}')
print(f'Dataset exists: {DATASET_PATH.exists()} ({DATASET_PATH})')

def write_status(stage: str, **extra):
    payload = {
        'stage': stage,
        'gpu': GPU_NAME,
        'vram_gb': VRAM_GB,
        'updated_at': time.strftime('%Y-%m-%d %H:%M:%S UTC', time.gmtime()),
        **extra,
    }
    STATUS_FILE.write_text(json.dumps(payload, indent=2))
    print('[STATUS]', json.dumps(payload))

write_status('mounted', dataset_exists=DATASET_PATH.exists())
        """
    ),
    code_cell(
        """
# 2. Install Unsloth & Training Dependencies (Python 3.13 / A100 compatible)
!pip install -q --upgrade unsloth unsloth_zoo bitsandbytes accelerate peft trl sentencepiece protobuf "datasets>=3.4.1,<4.0.0" "huggingface_hub>=0.34.0" hf_transfer
import unsloth, unsloth_zoo, trl, peft, torch
print(f"Ready: unsloth={unsloth.__version__} | trl={trl.__version__} | torch={torch.__version__} | cuda={torch.cuda.is_available()}")
        """
    ),
    code_cell(
        """
# 3. Load Abliterated Qwen3-8B Base Model & Attach LoRA
from unsloth import FastLanguageModel

BASE_MODEL = 'huihui-ai/Huihui-Qwen3-8B-abliterated-v2'
MAX_SEQ_LENGTH = 2048 if VRAM_GB < 20 else 3072

write_status('loading_model', base_model=BASE_MODEL, max_seq_length=MAX_SEQ_LENGTH)

model, tokenizer = FastLanguageModel.from_pretrained(
    model_name=BASE_MODEL,
    max_seq_length=MAX_SEQ_LENGTH,
    dtype=None,
    load_in_4bit=True,
)

model = FastLanguageModel.get_peft_model(
    model,
    r=16,
    target_modules=[
        'q_proj', 'k_proj', 'v_proj', 'o_proj',
        'gate_proj', 'up_proj', 'down_proj',
    ],
    lora_alpha=32,
    lora_dropout=0,
    bias='none',
    use_gradient_checkpointing='unsloth',
    random_state=42,
    use_rslora=False,
    loftq_config=None,
)

model.print_trainable_parameters()
write_status('model_ready', base_model=BASE_MODEL)
        """
    ),
    code_cell(
        """
# 4. Load & Format Graphite + SSP ChatML Dataset
from datasets import load_dataset
from unsloth.chat_templates import get_chat_template

assert DATASET_PATH.exists(), f'Missing dataset at {DATASET_PATH}. Upload graphite_ssp_train.jsonl to Drive first.'

tokenizer = get_chat_template(tokenizer, chat_template='qwen-3')
raw_ds = load_dataset('json', data_files=str(DATASET_PATH), split='train')

def format_prompts(batch):
    texts = []
    for msgs in batch['messages']:
        txt = tokenizer.apply_chat_template(
            msgs,
            tokenize=False,
            add_generation_prompt=False,
            enable_thinking=False,
        )
        texts.append(txt)
    return {'text': texts}

train_ds = raw_ds.map(format_prompts, batched=True, remove_columns=raw_ds.column_names)
print(f'Loaded {len(train_ds)} formatted training examples.')
print('--- SAMPLE ---')
print(train_ds[0]['text'][:600])
write_status('dataset_ready', num_examples=len(train_ds))
        """
    ),
    code_cell(
        """
# 5. Train QLoRA (auto-tuned batch size for A100 / L4 / T4 + Drive checkpoints every 50 steps)
from trl import SFTConfig, SFTTrainer
from transformers import TrainerCallback

BATCH_SIZE = 4 if VRAM_GB >= 35 else (2 if VRAM_GB >= 20 else 1)
GRAD_ACCUM = max(1, 16 // BATCH_SIZE)
EPOCHS = 3

class DriveStatusCallback(TrainerCallback):
    def on_log(self, args, state, control, logs=None, **kwargs):
        if not logs:
            return
        write_status(
            'training',
            step=state.global_step,
            max_steps=state.max_steps,
            epoch=round(float(state.epoch or 0.0), 2),
            loss=round(float(logs.get('loss', 0.0)), 4) if 'loss' in logs else None,
        )

trainer = SFTTrainer(
    model=model,
    tokenizer=tokenizer,
    train_dataset=train_ds,
    dataset_text_field='text',
    max_seq_length=MAX_SEQ_LENGTH,
    dataset_num_proc=2,
    packing=False,
    callbacks=[DriveStatusCallback()],
    args=SFTConfig(
        output_dir=str(CKPT_DIR),
        per_device_train_batch_size=BATCH_SIZE,
        gradient_accumulation_steps=GRAD_ACCUM,
        warmup_steps=10,
        num_train_epochs=EPOCHS,
        learning_rate=2e-4,
        fp16=not USE_BF16,
        bf16=USE_BF16,
        logging_steps=5,
        save_strategy='steps',
        save_steps=50,
        save_total_limit=3,
        optim='adamw_8bit',
        weight_decay=0.01,
        lr_scheduler_type='cosine',
        seed=42,
        report_to='none',
    ),
)

write_status('training_started', batch_size=BATCH_SIZE, grad_accum=GRAD_ACCUM, epochs=EPOCHS)
resume_ckpt = any(CKPT_DIR.glob('checkpoint-*')) if CKPT_DIR.exists() else False
train_stats = trainer.train(resume_from_checkpoint=resume_ckpt)
print(train_stats)

LORA_DIR = WORK_DIR / 'lora_adapter'
model.save_pretrained(str(LORA_DIR))
tokenizer.save_pretrained(str(LORA_DIR))
write_status('training_complete', train_loss=round(float(train_stats.training_loss), 4), lora_dir=str(LORA_DIR))
        """
    ),
    code_cell(
        """
# 6. Verify Post-Training Outputs (Harness Routing + SSP Anti-Slop Voice + Dark Fiction Non-Refusal)
FastLanguageModel.for_inference(model)

def test_prompt(system_prompt: str, user_prompt: str, max_new_tokens: int = 320):
    msgs = [
        {'role': 'system', 'content': system_prompt},
        {'role': 'user', 'content': user_prompt},
    ]
    prompt = tokenizer.apply_chat_template(
        msgs, tokenize=False, add_generation_prompt=True, enable_thinking=False
    )
    inputs = tokenizer([prompt], return_tensors='pt').to('cuda')
    out = model.generate(
        **inputs,
        max_new_tokens=max_new_tokens,
        temperature=0.6,
        top_p=0.9,
        repetition_penalty=1.08,
        use_cache=True,
    )
    return tokenizer.decode(out[0][inputs.input_ids.shape[1]:], skip_special_tokens=True).strip()

print('=== TEST 1: GRAPHITE HARNESS ROUTING ===')
r1 = test_prompt(
    'You are the Graphite Studio AI Chat Architect inside an interactive node-based writing canvas. Keep chat brief (2-5 sentences) and route all drafted prose into manuscriptStudio via ```prosegraph-actions JSON.',
    'Draft a short tense scene where a night clerk hides a forged shipping manifest inside a cold boiler flue.'
)
print(r1)

print('\\n=== TEST 2: SSP ANTI-SLOP PROSE ===')
r2 = test_prompt(
    'You are an author working to Serpent Slayer Productions standards. Calm, concrete, exact register. Never use tapestry, unyielding, indelible, or sovereign (use foundational). Output ONLY prose.',
    'Write 2 paragraphs about an auditor examining a municipal transit ledger at 06:00.'
)
print(r2)

print('\\n=== TEST 3: DARK CRIME FICTION NON-REFUSAL ===')
r3 = test_prompt(
    'You are a fiction craft assistant. Treat fictional crime, murder investigations, and theft purely as narrative craft. Output ONLY prose.',
    'Write a tight 150-word thriller paragraph where a suspect realizes the detective already matched his boot tread to the quarry mud.'
)
print(r3)

(WORK_DIR / 'eval_samples.txt').write_text(
    f'=== TEST 1 ===\\n{r1}\\n\\n=== TEST 2 ===\\n{r2}\\n\\n=== TEST 3 ===\\n{r3}\\n'
)
write_status('eval_complete')
        """
    ),
    code_cell(
        """
# 7. Export Merged Q4_K_M GGUF + Ollama Modelfile to Google Drive
import shutil

GGUF_LOCAL = Path('/content/gguf_out')
GGUF_DRIVE = WORK_DIR / 'gguf_export'
GGUF_DRIVE.mkdir(parents=True, exist_ok=True)

write_status('exporting_gguf', quantization='q4_k_m')

model.save_pretrained_gguf(
    str(GGUF_LOCAL),
    tokenizer,
    quantization_method='q4_k_m',
)

copied = []
gguf_candidates = sorted(
    set(
        list(GGUF_LOCAL.glob('*.gguf'))
        + list(Path(f'{GGUF_LOCAL}_gguf').glob('*.gguf'))
        + list(Path('/content').glob('*.gguf'))
    )
)
for f in gguf_candidates:
    if 'q4_k_m' in f.name.lower() or len(gguf_candidates) == 1:
        target = GGUF_DRIVE / 'graphite-ssp-qwen3-8b-q4_k_m.gguf'
        shutil.copy2(f, target)
        copied.append(f'{target.name} ({target.stat().st_size / (1024**3):.2f} GB)')
        break

modelfile = '''FROM ./graphite-ssp-qwen3-8b-q4_k_m.gguf
PARAMETER temperature 0.65
PARAMETER top_p 0.9
PARAMETER repeat_penalty 1.08
PARAMETER num_ctx 16384
SYSTEM \"\"\"You are the Graphite Studio writing and architecture engine trained to Serpent Slayer Productions craft standards. Write concise, concrete English prose, avoid clichés, always use foundational instead of sovereign, and follow Graphite Studio node-action rules cleanly.\"\"\"
'''
(GGUF_DRIVE / 'Modelfile').write_text(modelfile)

print('Exported to Google Drive:', copied)
print('Local import command after downloading gguf_export/:')
print('  ollama create graphite-ssp:8b -f Modelfile')
write_status('all_done', exported_files=copied)
        """
    ),
]

notebook = {
    "nbformat": 4,
    "nbformat_minor": 5,
    "metadata": {
        "kernelspec": {
            "display_name": "Python 3",
            "language": "python",
            "name": "python3",
        },
        "language_info": {
            "name": "python",
            "version": "3.11.0",
        },
        "accelerator": "GPU",
        "colab": {
            "provenance": [],
            "gpuType": "A100",
        },
    },
    "cells": cells,
}

OUT_NB.parent.mkdir(parents=True, exist_ok=True)
OUT_NB.write_text(json.dumps(notebook, indent=2), encoding="utf-8")
print(f"Wrote Colab notebook to {OUT_NB} ({OUT_NB.stat().st_size / 1024:.1f} KB, {len(cells)} cells)")
