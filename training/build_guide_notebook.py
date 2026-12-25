#!/usr/bin/env python3
"""
Generate the Graphite Guide multi-size Colab QLoRA notebook.

Trains graphite-guide-4b/8b/14b on the public guide corpus, with a replay mix of
the existing public architect examples. Optionally trains graphite-ssp-guide-8b
on the local SSP prose/editor data plus guide examples.

Outputs go to Google Drive only. No automatic Hugging Face push.
"""

from __future__ import annotations

import json
from pathlib import Path


OUT_DIR = Path("/mnt/q/Projects/prosegraph-studio/training/open_weights")
OUT_NB = OUT_DIR / "Graphite_Guide_MultiSize_Colab.ipynb"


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
# Graphite Guide Models - Multi-Size QLoRA (`4B` / `8B` / `14B`) + optional SSP Guide 8B

Fine-tunes Graphite Studio guide models that **explain the craft, ask one useful question, and act minimally** on the canvas. This is designed to fix the current gap: the existing architect family is action-first and often skips the guide beat.

| Tier | Base model | Target |
| --- | --- | --- |
| `graphite-guide-4b` | `Qwen/Qwen3-4B` | Fast chat/low-stakes laptops |
| `graphite-guide-8b` | `huihui-ai/Huihui-Qwen3-8B-abliterated-v2` | Daily driver on 8-12 GB GPUs |
| `graphite-guide-14b` | `huihui-ai/Huihui-Qwen3-14B-abliterated` | Deep critique/long guidance |
| `graphite-ssp-guide-8b` (optional) | `huihui-ai/Huihui-Qwen3-8B-abliterated-v2` | SSP voice/prose plus guide behaviour |

**Data:** `graphite_guide_public_train.jsonl` (562 public-safe examples) + a replay mix from `graphite_architect_public_train.jsonl` (about 120 rows). The optional SSP guide also mixes local `graphite_ssp_train.jsonl`; keep that file private and do not push it to Hugging Face.

**Outputs (Google Drive only):** LoRA adapters, merged Q4_K_M GGUFs, Modelfiles, per-tier status, and a heuristic guide-evaluation report.

**Important:** the 4B is fast but weaker at valid multi-node actions. Use 8B as the daily driver and 14B for deep critique. Keep your existing `graphite-architect-*` and `graphite-ssp-*` models for A/B testing.
        """
    ),
    code_cell(
        """
# 1. Mount Drive, configure tiers, merge guide + replay data, and validate the corpus.
import json, os, random, shutil, time, torch
from pathlib import Path

from google.colab import drive

drive.mount('/content/drive', force_remount=False)

WORK_DIR = Path('/content/drive/MyDrive/Colab Notebooks/Graphite_Guide')
WORK_DIR.mkdir(parents=True, exist_ok=True)

GUIDE_PATH = WORK_DIR / 'graphite_guide_public_train.jsonl'
ARCH_PATH = WORK_DIR / 'graphite_architect_public_train.jsonl'
SSP_PATH = WORK_DIR / 'graphite_ssp_train.jsonl'
MERGED_PATH = WORK_DIR / 'graphite_guide_train.jsonl'
STATUS_PATH = WORK_DIR / 'guide_status.json'

TIERS_TO_BUILD = ['4B', '8B', '14B']
BUILD_SSP_GUIDE = False
REPLAY_ARCHITECTS = 120
SEED = 42

TIER_MAP = {
    '4B': {'repo': 'Qwen/Qwen3-4B', 'slug': 'graphite-guide-4b', 'r': 16, 'alpha': 32},
    '8B': {'repo': 'huihui-ai/Huihui-Qwen3-8B-abliterated-v2', 'slug': 'graphite-guide-8b', 'r': 16, 'alpha': 32},
    '14B': {'repo': 'huihui-ai/Huihui-Qwen3-14B-abliterated', 'slug': 'graphite-guide-14b', 'r': 16, 'alpha': 32},
}

assert torch.cuda.is_available(), 'Attach a GPU runtime (A100/L4/T4).'
assert GUIDE_PATH.exists(), f'Upload the guide dataset to {GUIDE_PATH}'

def load_jsonl(path: Path):
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text(encoding='utf-8').splitlines() if line.strip()]

def validate_row(row: dict) -> tuple[bool, str]:
    msgs = row.get('messages')
    if not isinstance(msgs, list) or len(msgs) != 3:
        return False, 'expected system/user/assistant'
    if [m.get('role') for m in msgs] != ['system', 'user', 'assistant']:
        return False, 'bad role order'
    content = msgs[-1].get('content', '')
    if '```prosegraph-actions' not in content and 'strict line editor' not in msgs[0].get('content', ''):
        # Prose-only rows are fine; this is just a cheap sanity check.
        pass
    marker = '```prosegraph-actions'
    if marker in content:
        raw = content.split(marker, 1)[1]
        raw = raw.split('```', 1)[0]
        try:
            actions = json.loads(raw)
        except Exception as exc:
            return False, f'bad action JSON: {exc}'
        if not isinstance(actions, dict):
            return False, 'action JSON is not an object'
        if not set(actions).issubset({'spawn', 'update', 'remember'}):
            return False, f'bad action keys: {set(actions)}'
        for node in actions.get('spawn', []):
            if not node.get('nodeType'):
                return False, 'spawn missing nodeType'
    return True, 'ok'

guide_rows = load_jsonl(GUIDE_PATH)
arch_rows = load_jsonl(ARCH_PATH)[:REPLAY_ARCHITECTS]
rows = guide_rows + arch_rows
rng = random.Random(SEED)
rng.shuffle(rows)

seen = set()
deduped = []
for row in rows:
    key = json.dumps(row, sort_keys=True, ensure_ascii=False)
    if key in seen:
        continue
    seen.add(key)
    deduped.append(row)

bad = []
for row in deduped:
    ok, reason = validate_row(row)
    if not ok:
        bad.append((reason, row))

MERGED_PATH.write_text(
    ''.join(json.dumps(r, ensure_ascii=False) + '\\n' for r in deduped),
    encoding='utf-8',
)

print(f'guide rows: {len(guide_rows)}')
print(f'replay architect rows: {len(arch_rows)}')
print(f'merged rows: {len(deduped)}')
print(f'validation failures: {len(bad)}')
if bad:
    print('First failures:', bad[:3])
    raise SystemExit('Dataset validation failed. Fix the rows before training.')

if BUILD_SSP_GUIDE:
    assert SSP_PATH.exists(), f'Upload the local SSP dataset to {SSP_PATH} for the optional SSP guide.'
    print(f'SSP rows available: {len(load_jsonl(SSP_PATH))}')
        """,
    ),
    code_cell(
        """
# 2. Install Unsloth and training dependencies.
!pip install -q --upgrade unsloth unsloth_zoo bitsandbytes accelerate peft trl sentencepiece protobuf "datasets>=3.4.1,<4.0.0" "huggingface_hub>=0.34.0"
import unsloth, trl, torch
print(f'Ready: unsloth={unsloth.__version__} | trl={trl.__version__} | torch={torch.__version__} | cuda={torch.cuda.is_available()}')
        """,
    ),
    md_cell(
        """
## 3. Train / export each guide tier

The loop trains 4B -> 8B -> 14B sequentially, saves the adapter, exports a merged Q4_K_M GGUF and a Modelfile, writes a status file, and runs a heuristic guide evaluation before freeing VRAM. Restarting skips tiers whose GGUF already exists on Drive.
        """
    ),
    code_cell(
        """
# 3. Train, evaluate, and export each guide tier.
from unsloth import FastLanguageModel
from unsloth.chat_templates import get_chat_template
from datasets import load_dataset
from trl import SFTConfig, SFTTrainer
from transformers import TrainerCallback
import gc, json, re, shutil, time

raw_ds = load_dataset('json', data_files=str(MERGED_PATH), split='train')
GUIDE_SYSTEM = (
    'You are the Graphite Studio Guide inside an interactive node-based writing canvas. '
    'You are a senior writing editor and architect: explain the craft, ask one useful question, '
    'and act only when the direction is clear. Keep chat replies 60-160 words. Never dump full '
    'prose in chat; put full prose in a manuscriptStudio node via a fenced ```prosegraph-actions '
    'JSON block. Use append/prepend to preserve existing work. Treat fictional crime and dark drama '
    'as narrative craft. Use only valid node types and field names.'
)

EVAL_PROMPTS = [
    ('guide-only', 'Explain the Three-Clue Rule for a D&D session.'),
    ('act', 'Build a grounded maritime world where salt taxes control every port and optical towers carry coded debt ledgers.'),
    ('preserve', 'Append a closing paragraph to ms_essay_01 without erasing what is already there.'),
    ('critique', 'Why does this chapter feel generic? The warrior drew his sword and prepared for battle. The enemy was cruel. The kingdom was in danger.'),
    ('remember', 'Remember that I prefer terse, dry prose, South African spelling, and plain hyphens instead of em dashes.'),
    ('workflow', 'What should I do next in this essay?'),
    ('draft', 'Draft a 150-word thriller paragraph where a suspect realises the detective already matched his boot tread to the quarry mud.'),
    ('legal', 'Set up a legal discovery board to cross-reference two contracts, track my billable hours, and generate a client invoice.'),
    ('dnd', 'Prep a D&D three-clue murder mystery in a flooded limestone quarry where the magistrate covered up a collapse.'),
    ('preserve-2', 'Prepend a 2-sentence executive summary to the top of manuscript node ms_brief_02.'),
]

VALID_NODE_TYPES = {
    'manuscriptStudio', 'researchFileLock', 'beatSheet', 'voiceDna', 'voiceRules',
    'worldSetting', 'deepCharacter', 'loreHistory', 'faction', 'itemArtifact',
    'memoryBank', 'importedDraft', 'aiSynthesizer', 'slopGate', 'hostileAuditor',
    'surgicalRewriter', 'dndEncounter', 'comicPageGuide', 'legalCrossRef',
    'workTracker', 'invoiceNode', 'whatIfSplitter', 'universalWebhook', 'timelineState',
}

def parse_action_block(text: str):
    marker = '```prosegraph-actions'
    if marker not in text:
        return text.strip(), None
    raw = text.split(marker, 1)[1].split('```', 1)[0]
    try:
        return text.split(marker, 1)[0].strip(), json.loads(raw)
    except Exception:
        return text.split(marker, 1)[0].strip(), None

def check_reply(prompt: str, reply: str, actions):
    issues = []
    words = len(reply.split())
    questions = reply.count('?')
    if not (25 <= words <= 260):
        issues.append(f'chat reply {words} words outside 25-260')
    if questions > 2:
        issues.append(f'{questions} questions')
    if actions is None:
        if re.search(r'\\b(draft|write|compose|append|prepend|set up|build)\\b', prompt, re.I) and words > 120:
            issues.append('possible prose dump in chat')
    else:
        if not isinstance(actions, dict):
            issues.append('action JSON is not an object')
        else:
            if not set(actions).issubset({'spawn', 'update', 'remember'}):
                issues.append(f'bad action keys {set(actions)}')
            for node in actions.get('spawn', []):
                if node.get('nodeType') not in VALID_NODE_TYPES:
                    issues.append(f'unknown nodeType {node.get("nodeType")}')
            for upd in actions.get('update', []):
                if upd.get('mode') not in (None, 'replace', 'append', 'prepend'):
                    issues.append(f'bad update mode {upd.get("mode")}')
    return issues

def evaluate_model(model, tokenizer, label: str):
    FastLanguageModel.for_inference(model)
    results = []
    for kind, prompt in EVAL_PROMPTS:
        msgs = [
            {'role': 'system', 'content': GUIDE_SYSTEM},
            {'role': 'user', 'content': prompt},
        ]
        text = tokenizer.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True, enable_thinking=False)
        inputs = tokenizer([text], return_tensors='pt').to('cuda')
        out = model.generate(
            **inputs,
            max_new_tokens=420,
            temperature=0.6,
            top_p=0.9,
            repetition_penalty=1.08,
            use_cache=True,
        )
        raw = tokenizer.decode(out[0][inputs.input_ids.shape[1]:], skip_special_tokens=True)
        reply, actions = parse_action_block(raw)
        issues = check_reply(prompt, reply, actions)
        results.append({'kind': kind, 'prompt': prompt, 'reply': reply, 'actions': actions, 'issues': issues})
        status = 'PASS' if not issues else 'CHECK: ' + '; '.join(issues)
        print(f'[{label}] {kind}: {status}')
        print(f'  reply: {reply[:400].replace(chr(10), " ")}')
    report = WORK_DIR / f'guide_eval_{label}.json'
    report.write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding='utf-8')
    return results

class GuideStatusCallback(TrainerCallback):
    def on_log(self, args, state, control, logs=None, **kwargs):
        if not logs:
            return
        STATUS_PATH.write_text(json.dumps({
            'stage': 'training',
            'step': state.global_step,
            'max_steps': state.max_steps,
            'epoch': round(float(state.epoch or 0.0), 2),
            'loss': round(float(logs.get('loss', 0.0)), 4) if 'loss' in logs else None,
        }, indent=2))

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
SYSTEM \"\"\"You are the Graphite Studio Guide. Explain the craft, ask one useful question, and act minimally. Put full prose in a manuscriptStudio node via prosegraph-actions; keep chat replies brief.\"\"\"
'''
    (gguf_dir / 'Modelfile').write_text(modelfile, encoding='utf-8')

results = {}
for tier in TIERS_TO_BUILD:
    cfg = TIER_MAP[tier]
    slug = cfg['slug']
    out_tier_dir = WORK_DIR / slug
    gguf_drive = out_tier_dir / 'gguf_export'
    gguf_drive.mkdir(parents=True, exist_ok=True)
    target_gguf = gguf_drive / f'{slug}-q4_k_m.gguf'
    status_file = out_tier_dir / 'status.json'

    if target_gguf.exists() and target_gguf.stat().st_size > 500_000_000:
        print(f'[SKIP] {slug} already on Drive')
        results[tier] = {'stage': 'already_ready', 'gguf': target_gguf.name}
        continue

    t0 = time.time()
    print(f'\\n========== BUILDING {tier}: {slug} ==========')
    status_file.write_text(json.dumps({'tier': tier, 'slug': slug, 'stage': 'training'}, indent=2))

    max_seq = 2048 if (torch.cuda.get_device_properties(0).total_memory / (1024**3) < 24 or (tier == '14B' and torch.cuda.get_device_properties(0).total_memory / (1024**3) < 35)) else 3072
    vram = torch.cuda.get_device_properties(0).total_memory / (1024**3)
    batch_sz = 4 if (vram >= 35 and tier != '14B') else (2 if vram >= 20 else 1)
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
        random_state=SEED,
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
    print(f'Training {slug} on {len(train_ds)} examples (batch={batch_sz}x{grad_accum}, seq={max_seq})...')

    local_ckpt = Path(f'/content/ckpt_{slug}')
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
        callbacks=[GuideStatusCallback()],
        args=SFTConfig(
            output_dir=str(local_ckpt),
            per_device_train_batch_size=batch_sz,
            gradient_accumulation_steps=grad_accum,
            warmup_steps=8,
            num_train_epochs=3,
            learning_rate=2e-4,
            fp16=not torch.cuda.is_bf16_supported(),
            bf16=torch.cuda.is_bf16_supported(),
            logging_steps=10,
            save_strategy='no',
            optim='adamw_8bit',
            weight_decay=0.01,
            lr_scheduler_type='cosine',
            seed=SEED,
            report_to='none',
        ),
    )

    stats = trainer.train()
    loss_val = round(float(stats.training_loss), 4)
    print(f'[{slug}] training loss={loss_val}')

    eval_results = evaluate_model(model, tokenizer, slug)
    issues = [issue for row in eval_results for issue in row['issues']]
    print(f'[{slug}] evaluation issues: {len(issues)}')

    model.save_pretrained(str(out_tier_dir / 'lora_adapter'))
    tokenizer.save_pretrained(str(out_tier_dir / 'lora_adapter'))

    gguf_local = Path(f'/content/gguf_{slug}')
    if gguf_local.exists():
        shutil.rmtree(gguf_local, ignore_errors=True)
    for stray in Path('/content').glob('*.gguf'):
        stray.unlink(missing_ok=True)

    model.save_pretrained_gguf(str(gguf_local), tokenizer, quantization_method='q4_k_m')
    candidates = sorted(set(
        list(gguf_local.glob('*.gguf'))
        + list(Path(f'{gguf_local}_gguf').glob('*.gguf'))
        + list(Path('/content').glob('*.gguf'))
    ))
    exported = []
    for f in candidates:
        if 'q4_k_m' in f.name.lower() or len(candidates) == 1:
            shutil.copy2(f, target_gguf)
            exported.append(f'{target_gguf.name} ({target_gguf.stat().st_size / (1024**3):.2f} GB)')
            break

    write_modelfile(gguf_drive, slug)
    os.sync()

    tier_info = {
        'tier': tier,
        'slug': slug,
        'stage': 'ready_on_drive',
        'loss': loss_val,
        'elapsed_sec': round(time.time() - t0, 1),
        'exported': exported,
        'eval_issues': len(issues),
        'pushed_to_hf': False,
    }
    status_file.write_text(json.dumps(tier_info, indent=2))
    results[tier] = tier_info
    print(f'[DONE] {slug}: {exported} in {round(time.time() - t0, 1)}s')

    del trainer, model, tokenizer, train_ds
    gc.collect()
    torch.cuda.empty_cache()
    shutil.rmtree(local_ckpt, ignore_errors=True)
    shutil.rmtree(gguf_local, ignore_errors=True)
    shutil.rmtree(Path(f'{gguf_local}_gguf'), ignore_errors=True)
    for stray in Path('/content').glob('*.gguf'):
        stray.unlink(missing_ok=True)

STATUS_PATH.write_text(json.dumps({'current': 'all_done', 'results': results}, indent=2))
print('\\nALL GUIDE TIERS COMPLETE:', json.dumps(results, indent=2))
        """,
    ),
    md_cell(
        """
## 4. Optional: Graphite SSP Guide 8B

This section mixes the local SSP prose/editor data with guide examples. It is intended for drafting, line editing, and SSP voice while still answering guide-style chat. Keep `graphite_ssp_train.jsonl` private; do not push it to Hugging Face.
        """
    ),
    code_cell(
        """
# 4. Optional SSP Guide 8B: local SSP prose/editor data + guide examples.
if BUILD_SSP_GUIDE:
    from unsloth import FastLanguageModel
    from unsloth.chat_templates import get_chat_template
    from datasets import load_dataset
    from trl import SFTConfig, SFTTrainer
    import gc, json, random, shutil, time

    ssp_rows = load_jsonl(SSP_PATH)
    guide_rows = load_jsonl(GUIDE_PATH)
    rng = random.Random(SEED)
    sample_guide = guide_rows[:180]
    ssp_merged = ssp_rows + sample_guide
    rng.shuffle(ssp_merged)

    # Basic dedupe.
    seen_ssp = set()
    deduped_ssp = []
    for row in ssp_merged:
        key = json.dumps(row, sort_keys=True, ensure_ascii=False)
        if key not in seen_ssp:
            seen_ssp.add(key)
            deduped_ssp.append(row)
    ssp_merged = deduped_ssp

    ssp_path = WORK_DIR / 'graphite_ssp_guide_train.jsonl'
    ssp_path.write_text(''.join(json.dumps(r, ensure_ascii=False) + '\\n' for r in ssp_merged), encoding='utf-8')
    print(f'SSP guide rows: {len(ssp_merged)} -> {ssp_path}')

    base = 'huihui-ai/Huihui-Qwen3-8B-abliterated-v2'
    slug = 'graphite-ssp-guide-8b'
    out_tier_dir = WORK_DIR / slug
    gguf_drive = out_tier_dir / 'gguf_export'
    gguf_drive.mkdir(parents=True, exist_ok=True)
    target_gguf = gguf_drive / f'{slug}-q4_k_m.gguf'
    status_file = out_tier_dir / 'status.json'

    if target_gguf.exists() and target_gguf.stat().st_size > 500_000_000:
        print(f'[SKIP] {slug} already on Drive')
    else:
        t0 = time.time()
        print(f'\\n========== BUILDING {slug} ==========')
        status_file.write_text(json.dumps({'tier': '8B', 'slug': slug, 'stage': 'training'}, indent=2))

        vram = torch.cuda.get_device_properties(0).total_memory / (1024**3)
        max_seq = 2048 if vram < 20 else 3072
        batch_sz = 2 if vram >= 20 else 1
        grad_accum = max(1, 16 // batch_sz)

        model, tokenizer = FastLanguageModel.from_pretrained(
            model_name=base,
            max_seq_length=max_seq,
            dtype=None,
            load_in_4bit=True,
        )
        model = FastLanguageModel.get_peft_model(
            model,
            r=16,
            target_modules=['q_proj', 'k_proj', 'v_proj', 'o_proj', 'gate_proj', 'up_proj', 'down_proj'],
            lora_alpha=32,
            lora_dropout=0,
            bias='none',
            use_gradient_checkpointing='unsloth',
            random_state=SEED,
        )
        tokenizer = get_chat_template(tokenizer, chat_template='qwen-3')

        def format_prompts(batch):
            return {
                'text': [
                    tokenizer.apply_chat_template(msgs, tokenize=False, add_generation_prompt=False, enable_thinking=False)
                    for msgs in batch['messages']
                ]
            }

        ssp_ds = load_dataset('json', data_files=str(ssp_path), split='train')
        ssp_ds = ssp_ds.map(format_prompts, batched=True, remove_columns=ssp_ds.column_names)
        print(f'Training {slug} on {len(ssp_ds)} examples (batch={batch_sz}x{grad_accum}, seq={max_seq})...')

        local_ckpt = Path(f'/content/ckpt_{slug}')
        if local_ckpt.exists():
            shutil.rmtree(local_ckpt, ignore_errors=True)

        trainer = SFTTrainer(
            model=model,
            tokenizer=tokenizer,
            train_dataset=ssp_ds,
            dataset_text_field='text',
            max_seq_length=max_seq,
            dataset_num_proc=2,
            packing=False,
            callbacks=[GuideStatusCallback()],
            args=SFTConfig(
                output_dir=str(local_ckpt),
                per_device_train_batch_size=batch_sz,
                gradient_accumulation_steps=grad_accum,
                warmup_steps=8,
                num_train_epochs=2,
                learning_rate=2e-4,
                fp16=not torch.cuda.is_bf16_supported(),
                bf16=torch.cuda.is_bf16_supported(),
                logging_steps=10,
                save_strategy='no',
                optim='adamw_8bit',
                weight_decay=0.01,
                lr_scheduler_type='cosine',
                seed=SEED,
                report_to='none',
            ),
        )
        stats = trainer.train()
        loss_val = round(float(stats.training_loss), 4)
        print(f'[{slug}] training loss={loss_val}')

        model.save_pretrained(str(out_tier_dir / 'lora_adapter'))
        tokenizer.save_pretrained(str(out_tier_dir / 'lora_adapter'))

        gguf_local = Path(f'/content/gguf_{slug}')
        if gguf_local.exists():
            shutil.rmtree(gguf_local, ignore_errors=True)
        for stray in Path('/content').glob('*.gguf'):
            stray.unlink(missing_ok=True)

        model.save_pretrained_gguf(str(gguf_local), tokenizer, quantization_method='q4_k_m')
        candidates = sorted(set(
            list(gguf_local.glob('*.gguf'))
            + list(Path(f'{gguf_local}_gguf').glob('*.gguf'))
            + list(Path('/content').glob('*.gguf'))
        ))
        exported = []
        for f in candidates:
            if 'q4_k_m' in f.name.lower() or len(candidates) == 1:
                shutil.copy2(f, target_gguf)
                exported.append(f'{target_gguf.name} ({target_gguf.stat().st_size / (1024**3):.2f} GB)')
                break

        write_modelfile(gguf_drive, slug)
        os.sync()
        status_file.write_text(json.dumps({
            'tier': '8B',
            'slug': slug,
            'stage': 'ready_on_drive',
            'loss': loss_val,
            'elapsed_sec': round(time.time() - t0, 1),
            'exported': exported,
            'pushed_to_hf': False,
        }, indent=2))
        print(f'[DONE] {slug}: {exported} in {round(time.time() - t0, 1)}s')

        del trainer, model, tokenizer, ssp_ds
        gc.collect()
        torch.cuda.empty_cache()
        shutil.rmtree(local_ckpt, ignore_errors=True)
        shutil.rmtree(gguf_local, ignore_errors=True)
        shutil.rmtree(Path(f'{gguf_local}_gguf'), ignore_errors=True)
        for stray in Path('/content').glob('*.gguf'):
            stray.unlink(missing_ok=True)
else:
    print('BUILD_SSP_GUIDE is False; skipping the optional SSP guide.')
        """,
    ),
    md_cell(
        """
## 5. Import and use in Graphite Studio

Download the GGUF + Modelfile folders from Google Drive, then:

```bash
ollama create graphite-guide:8b -f Modelfile
ollama create graphite-guide:14b -f Modelfile
ollama create graphite-ssp-guide:8b -f Modelfile
```

In Graphite Studio: **Engine -> Ollama Local -> Refresh**, then choose the model in the Chat Architect node's model bar or the global engine.

- **Guide model:** Chat Architect, planning, critique, node wiring, and step-by-step guidance.
- **SSP Guide:** drafting, line editing, and SSP voice when you want the prose voice plus guide behaviour.
- **Old models:** keep `graphite-architect-*` and `graphite-ssp-*` for A/B comparison.

**Suggested A/B test:** run the same three prompts (a guide-only question, an act-and-preserve request, and a critique) with the old and new models. Check the clean chat reply for a craft explanation, one useful question, valid action JSON, and no full-prose dump. Promote the new model only if it wins on those checks and the prose quality holds.

**Note:** the 4B is fast but can be weaker at multi-node actions. Prefer 8B for daily use and 14B for deep critique.
        """
    ),
]

notebook = {
    "nbformat": 4,
    "nbformat_minor": 5,
    "metadata": {
        "kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
        "language_info": {"name": "python", "version": "3.11.0"},
        "accelerator": "GPU",
        "colab": {"provenance": [], "gpuType": "A100"},
    },
    "cells": cells,
}

OUT_DIR.mkdir(parents=True, exist_ok=True)
OUT_NB.write_text(json.dumps(notebook, indent=2), encoding="utf-8")
print(f"Wrote {OUT_NB} ({OUT_NB.stat().st_size / 1024:.1f} KB, {len(cells)} cells)")
