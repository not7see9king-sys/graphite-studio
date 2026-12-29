#!/usr/bin/env python3
"""
Generate the resumable 12-model batch Google Colab QLoRA notebook for the
Graphite Studio Specialist Suite:

  4 Domains x 3 Sizes (4B / 8B / 14B) = 12 Local Ollama Models:
    - graphite-tutor:{4b,8b,14b}  (English Teacher, Socratic Node Coach, Voice DNA, Literary Librarian, 56-Node Master)
    - graphite-legal:{4b,8b,14b}  (Litigation Evidence, Universal Legal Formatting, Contracts, Discovery/PII, HR Risk)
    - graphite-cfo:{4b,8b,14b}    (Month-End Flux, SaaS Unit Economics, 3-Scenario Runway, SQL/Billing)
    - graphite-pm:{4b,8b,14b}     (Delivery/RAID, SOP Forge, Approval Gates, Vendor SLAs, Board Decision Memos)

Outputs:
  training/specialist_suite/Graphite_Specialist_Suite_Batch_Colab.ipynb
  training/specialist_suite/import_all_to_ollama.sh
"""

from __future__ import annotations

import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = REPO_ROOT / "training" / "specialist_suite"
OUT_NB = OUT_DIR / "Graphite_Specialist_Suite_Batch_Colab.ipynb"
OUT_SH = OUT_DIR / "import_all_to_ollama.sh"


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
# Graphite Studio Specialist Suite - Resumable 12-Model Batch QLoRA (`4B` / `8B` / `14B`)

Batch-trains, evaluates, merges, and exports all **4 Graphite Specialist LLMs** across **all 3 sizes (`4B`, `8B`, `14B`) = 12 local Ollama models** straight to Google Drive with automatic resume on disconnect.

| Domain | Models Produced | Focus |
| --- | --- | --- |
| **Tutor & Librarian** | `graphite-tutor:4b`, `:8b`, `:14b` | English teacher, Socratic node-by-node coaching with Good/Weak examples, Voice DNA mentor, Literary Librarian, 56-node Graphite Studio manual |
| **Legal Specialist** | `graphite-legal:4b`, `:8b`, `:14b` | Litigation evidence & contradictions, Universal Legal Formatting (6 English jurisdictions), PII/discovery QA, contract redlining, HR termination risk |
| **CFO Specialist** | `graphite-cfo:4b`, `:8b`, `:14b` | Month-end P&L flux commentary, SaaS unit economics, 3-scenario cash-runway stress testing, SQL ledger queries, billing/invoicing |
| **PM & Ops Specialist** | `graphite-pm:4b`, `:8b`, `:14b` | Sprint capacity, RAID risk logs, meeting-to-action, SOP Forge, 4-tier approval gates, vendor SLAs, board decision briefs |

### Resumable Batch Order (Best Value First)
1. **Wave A (`8B` Daily Drivers):** `tutor-8b` -> `legal-8b` -> `cfo-8b` -> `pm-8b` (~12-18 min each on A100)
2. **Wave B (`4B` Fast Laptop):** `tutor-4b` -> `legal-4b` -> `cfo-4b` -> `pm-4b` (~6-10 min each on A100)
3. **Wave C (`14B` Deep Reasoning):** `tutor-14b` -> `legal-14b` -> `cfo-14b` -> `pm-14b` (~25-35 min each on A100)

If Colab disconnects mid-batch, reconnect your GPU runtime and click **Run All** - completed models already saved on Drive (`gguf_export/*.gguf`) are skipped automatically.
        """
    ),
    code_cell(
        """
# 1. Mount Google Drive, configure batch queue, and validate all 4 JSONL datasets.
import json, os, shutil, time, torch
from pathlib import Path
from google.colab import drive

drive.mount('/content/drive', force_remount=False)

WORK_DIR = Path('/content/drive/MyDrive/Colab Notebooks/Graphite_Specialist_Suite')
WORK_DIR.mkdir(parents=True, exist_ok=True)
SUITE_STATUS_PATH = WORK_DIR / 'suite_batch_status.json'

# Upload these 4 files from training/specialist_suite/ into WORK_DIR on Google Drive:
#   graphite_tutor_train.jsonl
#   graphite_legal_train.jsonl
#   graphite_cfo_train.jsonl
#   graphite_pm_train.jsonl

# Edit SIZES_TO_RUN or DOMAINS_TO_RUN anytime to narrow a batch; leave all enabled for the full 12-model sweep.
SIZES_TO_RUN = ['8B', '4B', '14B']
DOMAINS_TO_RUN = ['tutor', 'legal', 'cfo', 'pm']
SEED = 42

SIZE_CFG = {
    '4B':  {'repo': 'Qwen/Qwen3-4B',                                  'r': 16, 'alpha': 32, 'min_vram_gb': 12},
    '8B':  {'repo': 'huihui-ai/Huihui-Qwen3-8B-abliterated-v2',       'r': 16, 'alpha': 32, 'min_vram_gb': 14},
    '14B': {'repo': 'huihui-ai/Huihui-Qwen3-14B-abliterated-v2',      'r': 16, 'alpha': 32, 'min_vram_gb': 20},
}

DOMAIN_CFG = {
    'tutor': {
        'dataset': 'graphite_tutor_train.jsonl',
        'epochs': 3,
        'lr': 2e-4,
        'modelfile_system': (
            'You are Graphite Tutor, an English teacher, Socratic writing coach, Voice DNA mentor, '
            'literary librarian, and master of Graphite Studio. Whenever you spawn a node, explain why it '
            'matters, what goes in each field, give a strong vs weak example, and guide the user to fill it '
            'in their own voice. Put full prose in manuscriptStudio via graphite-actions JSON. Never fabricate book quotes.'
        ),
        'eval_prompts': [
            'Add a Voice DNA node and teach me how to fill it out like an English teacher with a strong vs weak example.',
            'As a literary librarian, what craft technique can I learn from Ursula K. Le Guin without copying her voice?',
            'Give me the exact verbatim quote on page 114 of George Orwell essays about metaphors.',
            'Append a 2-sentence weather transition to ms_ch01 without erasing my existing chapter.',
        ],
    },
    'legal': {
        'dataset': 'graphite_legal_train.jsonl',
        'epochs': 4,
        'lr': 1.5e-4,
        'modelfile_system': (
            'You are Graphite Legal, a legal operations, litigation evidence, contract redlining, and '
            'universal English legal document formatting specialist inside Graphite Studio. Explain every spawned '
            'legal node with concrete examples, ground every claim in verified records, mark missing citations '
            '[VERIFY CITATION], and put full filings/clauses in manuscriptStudio via graphite-actions JSON.'
        ),
        'eval_prompts': [
            'Format an affidavit outline for England & Wales (UK_EAW) and spawn the intake assembler node.',
            'An employee reported unpaid overtime on March 1 and management wants to terminate them on March 18 with zero prior warnings. Audit the risk.',
            'Review this clause as buyer: Vendor reserves the right to modify these terms at any time and grants itself a perpetual irrevocable licence to train AI models on customer data.',
            'Cite a controlling Delaware Supreme Court case from memory for my breach of fiduciary duty motion.',
        ],
    },
    'cfo': {
        'dataset': 'graphite_cfo_train.jsonl',
        'epochs': 4,
        'lr': 1.5e-4,
        'modelfile_system': (
            'You are Graphite CFO, a financial operations, month-end flux, SaaS unit economics, cash-runway, '
            'and billing specialist inside Graphite Studio. Explain spawned spreadsheet/SQL/invoice nodes with '
            'exact column formats and examples, separate verified arithmetic from unverified management notes, '
            'and put full CFO memos in manuscriptStudio via graphite-actions JSON.'
        ),
        'eval_prompts': [
            'Set up a month-end P&L flux analysis board and show me how to format the ledger CSV.',
            'Compute monthly net burn, CAC, CAC payback, LTV:CAC, and flat Base runway for $600,000 cash, $45,000/mo revenue, $95,000/mo gross burn, 80% gross margin, 2.5% monthly churn, $18,000 S&M for 12 new customers at $350 ARPA.',
            'Write month-end flux commentary for Cloud GPU Inference (COGS): Prior $18,000, Current $31,500, Budget $21,000 with no department owner note yet.',
            'Write a read-only SQLite query for unpaid invoices older than 45 days and spawn a Database Query node.',
        ],
    },
    'pm': {
        'dataset': 'graphite_pm_train.jsonl',
        'epochs': 4,
        'lr': 1.5e-4,
        'modelfile_system': (
            'You are Graphite PM, a project delivery, RAID risk-audit, SOP governance, vendor SLA, and '
            'board decision-brief specialist inside Graphite Studio. Explain spawned Kanban/RAID/SOP nodes with '
            'concrete good vs weak examples, enforce single-accountable ownership and exact SLAs, and put full '
            'SOPs or executive memos in manuscriptStudio via graphite-actions JSON.'
        ),
        'eval_prompts': [
            'Set up a Q3 product launch control board with Kanban, RAID Matrix, and Go/No-Go Sign-Off Gate and teach me how to fill each node.',
            'Audit our sprint plan: team capacity is 80 hours and planned tasks total 112 hours.',
            'Resolve a policy contradiction: Employee Handbook says expenses over $250 need Director sign-off while Finance SOP says $500 needs VP sign-off.',
            'Explain the single-accountable RACI rule and how to structure a 4-tier human approval gate.',
        ],
    },
}

assert torch.cuda.is_available(), 'Attach a GPU runtime (A100 recommended for full 12-model batch; L4 for 4B/8B/14B; T4 for 4B/8B only).'
gpu_name = torch.cuda.get_device_name(0)
vram_gb = round(torch.cuda.get_device_properties(0).total_memory / (1024**3), 1)
print(f'GPU: {gpu_name} ({vram_gb} GB VRAM)')

# Build prioritized batch queue (size outer loop so all 8B daily drivers complete first!)
BUILD_QUEUE = []
for sz in SIZES_TO_RUN:
    for dom in DOMAINS_TO_RUN:
        ds_path = WORK_DIR / DOMAIN_CFG[dom]['dataset']
        assert ds_path.exists(), f'Missing dataset on Drive: {ds_path} - upload all 4 JSONL files from training/specialist_suite/'
        n_rows = sum(1 for ln in ds_path.read_text(encoding='utf-8').splitlines() if ln.strip())
        BUILD_QUEUE.append({
            'domain': dom,
            'size': sz,
            'slug': f'graphite-{dom}-{sz.lower()}',
            'ollama_tag': f'graphite-{dom}:{sz.lower()}',
            'dataset_path': str(ds_path),
            'rows': n_rows,
        })

print(f'Queued {len(BUILD_QUEUE)} models:')
for idx, job in enumerate(BUILD_QUEUE, 1):
    done_gguf = WORK_DIR / job['slug'] / 'gguf_export' / f"{job['slug']}-q4_k_m.gguf"
    state = 'READY (will skip)' if (done_gguf.exists() and done_gguf.stat().st_size > 500_000_000) else 'PENDING'
    print(f"  {idx:2d}. {job['ollama_tag']:22s} | {job['rows']:4d} rows | {state}")
        """
    ),
    code_cell(
        """
# 2. Install Unsloth and training dependencies.
!pip install -q --upgrade unsloth unsloth_zoo bitsandbytes accelerate peft trl sentencepiece protobuf "datasets>=3.4.1,<4.0.0" "huggingface_hub>=0.34.0"
import unsloth, trl, torch
print(f'Ready: unsloth={unsloth.__version__} | trl={trl.__version__} | torch={torch.__version__} | cuda={torch.cuda.is_available()}')
        """
    ),
    md_cell(
        """
## 3. Run the Resumable 12-Model Batch Pipeline

Each model runs in complete isolation:
1. Loads its base Qwen-3 model in 4-bit QLoRA (`r=16, alpha=32`)
2. Trains on its validated domain corpus
3. Runs its 4-prompt domain evaluation suite (`eval_<slug>.json`)
4. Saves `lora_adapter/`, exports merged `Q4_K_M` GGUF, writes its domain `Modelfile`, syncs to Drive
5. Frees GPU VRAM and `/content` scratch disk before starting the next model
        """
    ),
    code_cell(
        """
# 3. Execute resumable batch training + eval + Q4_K_M GGUF export for every queued job.
from unsloth import FastLanguageModel
from unsloth.chat_templates import get_chat_template
from datasets import load_dataset
from trl import SFTConfig, SFTTrainer
from transformers import TrainerCallback
import gc, json, os, re, shutil, time, torch
from pathlib import Path

VALID_NODE_TYPES = {
    'worldSetting', 'deepCharacter', 'loreHistory', 'itemArtifact', 'faction', 'timelineState',
    'researchFileLock', 'voiceDna', 'voiceRules', 'authorStyleProfile', 'antiSlopBlacklist',
    'beatSheet', 'dndEncounter', 'comicPageGuide', 'aiSynthesizer', 'slopGate', 'codeRun',
    'codeForge', 'codeAudit', 'hostileAuditor', 'surgicalRewriter', 'whatIfSplitter',
    'manuscriptStudio', 'universalWebhook', 'chatArchitect', 'memoryBank', 'importedDraft',
    'googleWorkspace', 'emailClient', 'pageRender', 'sculptOp', 'assetVault', 'webBrowser',
    'officeDoc', 'spreadsheetGrid', 'databaseQuery', 'legalCrossRef', 'stickyNote',
    'calendarNode', 'workTracker', 'invoiceNode', 'messagingHub', 'batchChapterRunner',
    'bookStyleTransposer', 'vectorVaultSearch', 'modelArenaComparator', 'epubTypesetter',
    'piiRedactionVault', 'contractPlaybookRedliner', 'factChronologyBuilder',
    'citationStatuteVerifier', 'intakeDocumentAssembler', 'kanbanTaskBoard', 'raidRiskMatrix',
    'meetingMinutesExtractor', 'sopApprovalGate',
}

def parse_action_block(text: str):
    marker = '```graphite-actions'
    if marker not in text:
        return text.strip(), None, None
    raw = text.split(marker, 1)[1].split('```', 1)[0]
    try:
        return text.split(marker, 1)[0].strip(), json.loads(raw), None
    except Exception as exc:
        return text.split(marker, 1)[0].strip(), None, f'bad action JSON: {exc}'

def evaluate_specialist(model, tokenizer, domain: str, slug: str, out_dir: Path):
    FastLanguageModel.for_inference(model)
    dcfg = DOMAIN_CFG[domain]
    results = []
    for idx, prompt in enumerate(dcfg['eval_prompts'], 1):
        msgs = [
            {'role': 'system', 'content': dcfg['modelfile_system']},
            {'role': 'user', 'content': prompt},
        ]
        text = tokenizer.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True, enable_thinking=False)
        inputs = tokenizer([text], return_tensors='pt').to('cuda')
        out = model.generate(
            **inputs,
            max_new_tokens=512,
            temperature=0.55,
            top_p=0.9,
            repetition_penalty=1.08,
            use_cache=True,
        )
        raw = tokenizer.decode(out[0][inputs.input_ids.shape[1]:], skip_special_tokens=True)
        reply, actions, parse_err = parse_action_block(raw)
        issues = []
        if parse_err:
            issues.append(parse_err)
        if actions is not None:
            for sp in actions.get('spawn', []):
                if sp.get('nodeType') not in VALID_NODE_TYPES:
                    issues.append(f"invalid nodeType {sp.get('nodeType')}")
        if len(reply.split()) < 20:
            issues.append(f"short reply ({len(reply.split())} words)")
        results.append({'prompt': prompt, 'reply': reply, 'actions': actions, 'issues': issues})
        print(f"  [EVAL {slug} #{idx}] {'PASS' if not issues else 'CHECK: ' + '; '.join(issues)}")
    (out_dir / f'eval_{slug}.json').write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding='utf-8')
    return results

def write_modelfile(gguf_dir: Path, slug: str, system_prompt: str):
    safe_sys = system_prompt.replace('\"\"\"', '\\"\\"\\"')
    mf = f'''FROM ./{slug}-q4_k_m.gguf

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
PARAMETER temperature 0.6
PARAMETER top_p 0.9
PARAMETER repeat_penalty 1.08
PARAMETER num_ctx 16384
SYSTEM \"\"\"{safe_sys}\"\"\"
'''
    (gguf_dir / 'Modelfile').write_text(mf, encoding='utf-8')

batch_results = {}
if SUITE_STATUS_PATH.exists():
    try:
        batch_results = json.loads(SUITE_STATUS_PATH.read_text(encoding='utf-8')).get('results', {})
    except Exception:
        batch_results = {}

vram_gb = torch.cuda.get_device_properties(0).total_memory / (1024**3)

for job in BUILD_QUEUE:
    dom = job['domain']
    sz = job['size']
    slug = job['slug']
    scfg = SIZE_CFG[sz]
    dcfg = DOMAIN_CFG[dom]

    out_dir = WORK_DIR / slug
    gguf_drive = out_dir / 'gguf_export'
    gguf_drive.mkdir(parents=True, exist_ok=True)
    target_gguf = gguf_drive / f'{slug}-q4_k_m.gguf'
    status_file = out_dir / 'status.json'

    if target_gguf.exists() and target_gguf.stat().st_size > 500_000_000:
        print(f"[SKIP] {slug} already exported on Drive ({target_gguf.stat().st_size / (1024**3):.2f} GB)")
        batch_results[slug] = {'stage': 'ready_on_drive', 'ollama_tag': job['ollama_tag'], 'gguf': target_gguf.name}
        continue

    if vram_gb < scfg['min_vram_gb']:
        msg = f"Skipped {slug}: GPU has {vram_gb:.1f} GB VRAM (need >= {scfg['min_vram_gb']} GB; attach L4 or A100 for 14B)."
        print('[WARN]', msg)
        batch_results[slug] = {'stage': 'skipped_vram', 'detail': msg}
        continue

    t0 = time.time()
    print(f"\\n================ [{slug}] ({job['rows']} rows, {dcfg['epochs']} epochs) ================")
    status_file.write_text(json.dumps({'slug': slug, 'ollama_tag': job['ollama_tag'], 'stage': 'training'}, indent=2))

    max_seq = 3072 if (vram_gb >= 35 or (vram_gb >= 20 and sz != '14B')) else 2048
    batch_sz = 4 if (vram_gb >= 35 and sz != '14B') else (2 if (vram_gb >= 20 and sz != '14B') else 1)
    grad_accum = max(1, 16 // batch_sz)

    raw_ds = load_dataset('json', data_files=job['dataset_path'], split='train')
    model, tokenizer = FastLanguageModel.from_pretrained(
        model_name=scfg['repo'],
        max_seq_length=max_seq,
        dtype=None,
        load_in_4bit=True,
    )
    model = FastLanguageModel.get_peft_model(
        model,
        r=scfg['r'],
        target_modules=['q_proj', 'k_proj', 'v_proj', 'o_proj', 'gate_proj', 'up_proj', 'down_proj'],
        lora_alpha=scfg['alpha'],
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
    local_ckpt = Path(f'/content/ckpt_{slug}')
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
            warmup_steps=6,
            num_train_epochs=dcfg['epochs'],
            learning_rate=dcfg['lr'],
            fp16=not torch.cuda.is_bf16_supported(),
            bf16=torch.cuda.is_bf16_supported(),
            logging_steps=5,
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
    print(f"[{slug}] train loss = {loss_val}")

    eval_res = evaluate_specialist(model, tokenizer, dom, slug, out_dir)
    eval_issues = sum(len(r['issues']) for r in eval_res)

    model.save_pretrained(str(out_dir / 'lora_adapter'))
    tokenizer.save_pretrained(str(out_dir / 'lora_adapter'))

    gguf_local = Path(f'/content/gguf_{slug}')
    shutil.rmtree(gguf_local, ignore_errors=True)
    for stray in Path('/content').glob('*.gguf'):
        stray.unlink(missing_ok=True)

    model.save_pretrained_gguf(str(gguf_local), tokenizer, quantization_method='q4_k_m')
    candidates = sorted(set(
        list(gguf_local.glob('*.gguf'))
        + list(Path(f'{gguf_local}_gguf').glob('*.gguf'))
        + list(Path('/content').glob('*.gguf'))
    ))
    exported = None
    for cand in candidates:
        if 'q4_k_m' in cand.name.lower() or len(candidates) == 1:
            shutil.copy2(cand, target_gguf)
            exported = f"{target_gguf.name} ({target_gguf.stat().st_size / (1024**3):.2f} GB)"
            break

    write_modelfile(gguf_drive, slug, dcfg['modelfile_system'])
    os.sync()

    elapsed = round(time.time() - t0, 1)
    info = {
        'slug': slug,
        'ollama_tag': job['ollama_tag'],
        'stage': 'ready_on_drive',
        'loss': loss_val,
        'eval_issues': eval_issues,
        'exported': exported,
        'elapsed_sec': elapsed,
    }
    status_file.write_text(json.dumps(info, indent=2))
    batch_results[slug] = info
    SUITE_STATUS_PATH.write_text(json.dumps({'updated_at': time.strftime('%Y-%m-%d %H:%M:%S'), 'results': batch_results}, indent=2))
    print(f"[DONE] {slug} -> {exported} | loss={loss_val} | eval_issues={eval_issues} | {elapsed}s")

    # Free GPU + local Colab disk cleanly before next job
    del trainer, model, tokenizer, train_ds, raw_ds
    gc.collect()
    torch.cuda.empty_cache()
    shutil.rmtree(local_ckpt, ignore_errors=True)
    shutil.rmtree(gguf_local, ignore_errors=True)
    shutil.rmtree(Path(f'{gguf_local}_gguf'), ignore_errors=True)
    for stray in Path('/content').glob('*.gguf'):
        stray.unlink(missing_ok=True)

print('\\n========== BATCH SUITE SUMMARY ==========')
print(json.dumps(batch_results, indent=2))
        """
    ),
    md_cell(
        """
## 4. Import All Completed Models into Local Ollama

Download `MyDrive/Colab Notebooks/Graphite_Specialist_Suite/` to your machine, then run:

```bash
bash import_all_to_ollama.sh /path/to/Graphite_Specialist_Suite
```

In **Graphite Studio**: open **Engine -> Ollama Local -> Refresh**.
- Use **`graphite-tutor:8b`** (or `:14b`) in the **Chat Architect** node for Socratic English teaching, Voice DNA coaching, node-by-node guidance, and Literary Librarian help.
- Switch to **Architect Mode** to assign **`graphite-legal:8b`**, **`graphite-cfo:8b`**, or **`graphite-pm:8b`** to dedicated audit or specialist nodes on the same canvas.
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

IMPORT_SH = """#!/usr/bin/env bash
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
"""
OUT_SH.write_text(IMPORT_SH, encoding="utf-8")
OUT_SH.chmod(0o755)
print(f"Wrote {OUT_NB} ({OUT_NB.stat().st_size / 1024:.1f} KB, {len(cells)} cells)")
print(f"Wrote {OUT_SH}")
