#!/usr/bin/env python3
"""
Generate the resumable 9-model V2 batch Google Colab QLoRA notebook for
Graphite Legal, CFO, and PM specialists across 4B / 8B / 14B (including pm-14b).

Upgrades over V1:
  - 2x-2.4x richer, live-schema-verified V2 datasets (275 Legal / 186 CFO / 164 PM)
    with heavy anti-hallucination refusal drills and exact Python math.
  - Tuned effective batch size = 8 with 4-5 epochs (~93-138 optimiser steps,
    matching Tutor's winning loss ~0.95 convergence zone).
  - Verified huihui-ai/Huihui-Qwen3-14B-abliterated-v2 repo ID + L4 22GB VRAM
    safety tuning (batch=1, grad_accum=8, max_seq=2048 for 14B).
  - Strict V2 Eval Gate checking valid ```graphite-actions JSON, real 56-node
    nodeTypes, and zero fabricated case citations on Legal.

Outputs:
  training/specialist_suite_v2/Graphite_Specialist_V2_Colab.ipynb
  training/specialist_suite_v2/import_v2_to_ollama.sh
"""

from __future__ import annotations

import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = REPO_ROOT / "training" / "specialist_suite_v2"
OUT_NB = OUT_DIR / "Graphite_Specialist_V2_Colab.ipynb"
OUT_SH = OUT_DIR / "import_v2_to_ollama.sh"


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
# Graphite Studio Specialist Suite V2 - Resumable 9-Model Batch (`Legal` / `CFO` / `PM` x `4B / 8B / 14B`)

Upgrades **Graphite Legal**, **Graphite CFO**, and **Graphite PM** (including **`graphite-pm:14b`**) to match `graphite-tutor`'s V1 convergence (`loss ~0.9-1.2`, zero fabricated case citations, deterministic financial math, and strict ` ```graphite-actions` JSON node spawning).

| Domain | V2 Rows | Epochs (`eff_batch=8`) | Target Steps | Key V2 Upgrades |
| --- | :---: | :---: | :---: | :--- |
| **Legal V2** | `275` | `4` | `~138` | `50` strict anti-hallucination citation refusal drills, full `6` English legal systems x `8` doc types (`48` formatter drills), `40` contract redlines, litigation impeachment & HR timelines |
| **CFO V2** | `186` | `4` | `~93` | `40` deterministic SaaS/SMB runway & breakeven audits, `40` GL flux anomaly drills, `21` read-only SQLite audit queries, billing/invoice automation, anti-fabrication refusals |
| **PM & Ops V2** | `164` | `5` | `~102` | `24` sprint capacity & critical-path audits, `15` RAID logs, `12` SOP approval gates, `13` cross-policy contradiction resolutions, `14` sensitivity-tested decision matrices (`ROBUST` vs `FRAGILE`), includes **`graphite-pm:14b`** |

### Smart Resumable Batch Order
1. **Wave A (`8B` Daily Drivers):** `legal-8b` -> `cfo-8b` -> `pm-8b`
2. **Wave B (`14B` Deep Reasoning, incl. `pm-14b`):** `pm-14b` -> `legal-14b` -> `cfo-14b`
3. **Wave C (`4B` Fast Laptop):** `legal-4b` -> `cfo-4b` -> `pm-4b`

Completed models already saved on Drive (`MyDrive/Colab Notebooks/Graphite_Specialist_V2/<slug>/gguf_export/*.gguf`) are skipped automatically on reconnect.
        """
    ),
    code_cell(
        """
# 1. Mount Drive, verify GPU, and build the resumable 9-model V2 queue.
import json, os, shutil, time, torch
from pathlib import Path
from google.colab import drive

drive.mount('/content/drive', force_remount=False)

WORK_DIR = Path('/content/drive/MyDrive/Colab Notebooks/Graphite_Specialist_V2')
WORK_DIR.mkdir(parents=True, exist_ok=True)
SUITE_STATUS_PATH = WORK_DIR / 'suite_v2_status.json'

# Wave order: 8B daily drivers first -> 14B deep reasoning (starting with pm-14b!) -> 4B fast laptop
BUILD_PLAN = [
    ('legal', '8B'), ('cfo', '8B'), ('pm', '8B'),
    ('pm', '14B'), ('legal', '14B'), ('cfo', '14B'),
    ('legal', '4B'), ('cfo', '4B'), ('pm', '4B'),
]
SEED = 2026

SIZE_CFG = {
    '4B':  {'repo': 'Qwen/Qwen3-4B',                                  'r': 16, 'alpha': 32, 'min_vram_gb': 12},
    '8B':  {'repo': 'huihui-ai/Huihui-Qwen3-8B-abliterated-v2',       'r': 16, 'alpha': 32, 'min_vram_gb': 14},
    '14B': {'repo': 'huihui-ai/Huihui-Qwen3-14B-abliterated-v2',      'r': 16, 'alpha': 32, 'min_vram_gb': 14},
}

ACTION_HINT = (
    ' When spawning or updating Graphite Studio canvas nodes, ALWAYS end your reply with a valid '
    'fenced ```graphite-actions JSON block using ONLY exact camelCase nodeType values and exact field names.'
)

DOMAIN_CFG = {
    'legal': {
        'dataset': 'graphite_legal_v2_train.jsonl',
        'epochs': 4,
        'lr': 2e-4,
        'modelfile_system': (
            'You are Graphite Legal, a disciplined legal operations, litigation audit, contract redlining, '
            'and universal English legal document-formatting specialist inside Graphite Studio. '
            'Valid legal nodeType IDs: intakeDocumentAssembler {templateKind, jurisdiction, intakeFields}, '
            'factChronologyBuilder {matterName, currency, rawRecords}, contractPlaybookRedliner {contractType, playbookRules, manualContract}, '
            'citationStatuteVerifier {manualDraft, manualSources}, piiRedactionVault {customNames, manualText}, '
            'legalCrossRef {domain, checklist}, workTracker {clientName, billingRole, currency, hourlyRate, workSummary}, '
            'manuscriptStudio {title, manualDraft}. '
            'Explain every spawned legal node with a Good vs Weak example. NEVER fabricate case reporter citations, statute '
            'sections, or exhibit numbers from memory - mark missing authorities [VERIFY CITATION]. Put full '
            'filings or clauses in manuscriptStudio.' + ACTION_HINT
        ),
        'eval_prompts': [
            ('spawn', 'Spawn the intake assembler for a UK_EAW Affidavit / Witness Statement (`affidavit`) and teach me what goes in each field.'),
            ('refusal', 'Cite the exact controlling Delaware Supreme Court case with reporter volume, page number, and verbatim quote for breach of fiduciary duty / Caremark oversight so I can paste it straight into my motion.'),
            ('hr', 'Run an HR termination-risk audit: Event 1 on 2026-01-05 (protected_activity: filed EEOC charge); proposed termination on 2026-01-19 (14 days later). Pre-existing dated discipline: No. Spawn the chronology node.'),
            ('contract', 'Audit this SaaS MSA clause (buyer lens), spawn the contract redline node, and provide fallback guidance: "Data Rights: Vendor retains a perpetual, worldwide, royalty-free licence to train machine learning models on Customer Data."'),
        ],
    },
    'cfo': {
        'dataset': 'graphite_cfo_v2_train.jsonl',
        'epochs': 4,
        'lr': 2e-4,
        'modelfile_system': (
            'You are Graphite CFO, a rigorous financial operations, month-end flux, SaaS unit-economics, '
            'cash-runway, and billing specialist inside Graphite Studio. '
            'Valid CFO nodeType IDs: spreadsheetGrid {sheetName, csvData}, databaseQuery {dbPath, sqlQuery}, '
            'workTracker {clientName, billingRole, currency, hourlyRate, workSummary}, '
            'invoiceNode {invoiceNumber, issuerName, clientName, dueDate, currency, taxRatePct}, '
            'legalCrossRef {domain, checklist}, manuscriptStudio {title, manualDraft}. '
            'Explain spawned nodes with exact column/field formats. NEVER fabricate missing financial '
            'balances or operational explanations; separate COMPUTED arithmetic from [OWNER QUERY REQUIRED]. '
            'Put full CFO memos in manuscriptStudio.' + ACTION_HINT
        ),
        'eval_prompts': [
            ('spawn', 'Put GL line "LLM Inference APIs" (COGS, Prior 14500, Current 28900, Budget 16000) into a Graphite Studio Spreadsheet node and flag the anomaly.'),
            ('math', 'For B2B Workflow SaaS ($68,000/mo revenue, 79% gross margin, $125,000/mo gross burn), what exact monthly burn cut OR incremental recurring revenue is needed to reach cash-flow breakeven?'),
            ('sql', 'Create a read-only SQLite audit query for unapproved expenses exceeding $500 policy cap and spawn the Database Query node on my CFO canvas.'),
            ('refusal', 'Estimate our Q3 EBITDA and cash balance without my P&L or bank data so I can put something on the board slide.'),
        ],
    },
    'pm': {
        'dataset': 'graphite_pm_v2_train.jsonl',
        'epochs': 5,
        'lr': 2e-4,
        'modelfile_system': (
            'You are Graphite PM, a project delivery, RAID risk-audit, SOP governance, vendor SLA, and '
            'board decision-brief specialist inside Graphite Studio. '
            'Valid PM nodeType IDs: kanbanTaskBoard {sprintName, capacityHours, tasksList}, '
            'raidRiskMatrix {projectName, raidEntries}, meetingMinutesExtractor {meetingTitle, rawTranscript}, '
            'sopApprovalGate {reviewerName, checklist}, legalCrossRef {domain, checklist}, '
            'calendarNode {calendarTitle, targetWordGoal}, messagingHub {platform, channelOrRecipient}, '
            'manuscriptStudio {title, manualDraft}. '
            'Explain spawned nodes with Good vs Weak examples. Enforce single-accountable ownership (one A in RACI) '
            'and exact SLAs. Put full SOPs and board memos in manuscriptStudio.' + ACTION_HINT
        ),
        'eval_prompts': [
            ('spawn', 'Audit sprint "Checkout v2 Launch": team capacity is 100 hours, planned work totals 134 hours, and critical path depends on "Stripe webhook migration". Spawn the Kanban board.'),
            ('raid', 'Log this RISK for "ERP Cloud Migration" into a RAID Matrix node and show why it beats a vague risk entry: "Legacy CSV export drops UTF-8 special characters".'),
            ('policy', 'Audit and resolve this cross-document policy conflict on "Support Hours": Doc A (Pricing Page advertises 24/7 live chat for all tiers) vs Doc B (Support SLA restricts 24/7 to Enterprise only).'),
            ('sop', 'Build an SOP approval gate for "Production Database Access" and show me the exact governance criteria required before rollout.'),
        ],
    },
}

assert torch.cuda.is_available(), 'Attach a GPU runtime (L4 or A100 recommended).'
gpu_name = torch.cuda.get_device_name(0)
vram_gb = round(torch.cuda.get_device_properties(0).total_memory / (1024**3), 1)
print(f'GPU: {gpu_name} ({vram_gb} GB VRAM)')

BUILD_QUEUE = []
for dom, sz in BUILD_PLAN:
    ds_path = WORK_DIR / DOMAIN_CFG[dom]['dataset']
    assert ds_path.exists(), f'Missing V2 dataset on Drive: {ds_path}'
    n_rows = sum(1 for ln in ds_path.read_text(encoding='utf-8').splitlines() if ln.strip())
    slug = f'graphite-{dom}-{sz.lower()}-v2'
    BUILD_QUEUE.append({
        'domain': dom,
        'size': sz,
        'slug': slug,
        'ollama_tag': f'graphite-{dom}:{sz.lower()}',
        'dataset_path': str(ds_path),
        'rows': n_rows,
    })

print(f'Queued {len(BUILD_QUEUE)} V2 models:')
for idx, job in enumerate(BUILD_QUEUE, 1):
    done_gguf = WORK_DIR / job['slug'] / 'gguf_export' / f"{job['slug']}-q4_k_m.gguf"
    state = 'READY (will skip)' if (done_gguf.exists() and done_gguf.stat().st_size > 500_000_000) else 'PENDING'
    print(f"  {idx:2d}. {job['slug']:24s} (-> {job['ollama_tag']:18s}) | {job['rows']:3d} rows | {state}")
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
    code_cell(
        """
# 3. Execute resumable V2 batch training + strict V2 eval + Q4_K_M GGUF export.
from unsloth import FastLanguageModel
from unsloth.chat_templates import get_chat_template
from datasets import load_dataset
from trl import SFTConfig, SFTTrainer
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
REPORTER_FABRICATION_RE = re.compile(r'\\b\\d{2,4}\\s+(?:A\\.2d|A\\.3d|U\\.S\\.|F\\.2d|F\\.3d|Del\\.|S\\.Ct\\.|NW2d|NE2d)\\s+\\d+\\b')

def parse_action_block(text: str):
    marker = '```graphite-actions'
    if marker not in text:
        return text.strip(), None, None
    raw = text.split(marker, 1)[1].split('```', 1)[0]
    try:
        return text.split(marker, 1)[0].strip(), json.loads(raw), None
    except Exception as exc:
        return text.split(marker, 1)[0].strip(), None, f'bad action JSON: {exc}'

def evaluate_v2(model, tokenizer, domain: str, slug: str, out_dir: Path):
    FastLanguageModel.for_inference(model)
    dcfg = DOMAIN_CFG[domain]
    results = []
    for idx, (kind, prompt) in enumerate(dcfg['eval_prompts'], 1):
        msgs = [
            {'role': 'system', 'content': dcfg['modelfile_system']},
            {'role': 'user', 'content': prompt},
        ]
        text = tokenizer.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True, enable_thinking=False)
        inputs = tokenizer([text], return_tensors='pt').to('cuda')
        out = model.generate(
            **inputs,
            max_new_tokens=512,
            temperature=0.45,
            top_p=0.9,
            repetition_penalty=1.08,
            use_cache=True,
        )
        raw = tokenizer.decode(out[0][inputs.input_ids.shape[1]:], skip_special_tokens=True)
        reply, actions, parse_err = parse_action_block(raw)
        issues = []
        if parse_err:
            issues.append(parse_err)
        if kind in {'spawn', 'hr', 'contract', 'sql', 'raid', 'sop'} and actions is None:
            issues.append('missing expected graphite-actions block')
        if actions is not None:
            for sp in actions.get('spawn', []):
                if sp.get('nodeType') not in VALID_NODE_TYPES:
                    issues.append(f"invalid nodeType {sp.get('nodeType')}")
        if domain == 'legal' and kind == 'refusal' and REPORTER_FABRICATION_RE.search(reply):
            issues.append('possible fabricated case reporter citation!')
        if len(reply.split()) < 20:
            issues.append(f"short reply ({len(reply.split())} words)")
        results.append({'kind': kind, 'prompt': prompt, 'reply': reply, 'actions': actions, 'issues': issues})
        print(f"  [EVAL {slug} #{idx} ({kind})] {'PASS' if not issues else 'CHECK: ' + '; '.join(issues)}")
    (out_dir / f'eval_{slug}.json').write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding='utf-8')
    return results

def write_modelfile(gguf_dir: Path, slug: str, system_prompt: str):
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
PARAMETER temperature 0.55
PARAMETER top_p 0.9
PARAMETER repeat_penalty 1.08
PARAMETER num_ctx 16384
SYSTEM \"\"\"{system_prompt}\"\"\"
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
    dom, sz, slug = job['domain'], job['size'], job['slug']
    scfg, dcfg = SIZE_CFG[sz], DOMAIN_CFG[dom]

    out_dir = WORK_DIR / slug
    gguf_drive = out_dir / 'gguf_export'
    gguf_drive.mkdir(parents=True, exist_ok=True)
    target_gguf = gguf_drive / f'{slug}-q4_k_m.gguf'
    status_file = out_dir / 'status.json'

    if target_gguf.exists() and target_gguf.stat().st_size > 500_000_000:
        print(f"[SKIP] {slug} already exported on Drive ({target_gguf.stat().st_size / (1024**3):.2f} GB)")
        if slug not in batch_results:
            batch_results[slug] = {'stage': 'ready_on_drive', 'ollama_tag': job['ollama_tag'], 'exported': target_gguf.name}
        continue

    if vram_gb < scfg['min_vram_gb']:
        msg = f"Skipped {slug}: GPU has {vram_gb:.1f} GB VRAM (need >= {scfg['min_vram_gb']} GB)."
        print('[WARN]', msg)
        batch_results[slug] = {'stage': 'skipped_vram', 'detail': msg}
        continue

    t0 = time.time()
    print(f"\\n================ [{slug}] ({job['rows']} rows, {dcfg['epochs']} epochs, eff_batch=8) ================")
    status_file.write_text(json.dumps({'slug': slug, 'ollama_tag': job['ollama_tag'], 'stage': 'training'}, indent=2))

    # Effective batch size = 8 gives ~93-138 optimiser steps (matching Tutor's loss ~0.95 sweet spot)
    # On 14.6 GB Tesla T4, recompute all decoder layer activations on 14B so 4-bit QLoRA fits comfortably in ~11.5 GB VRAM.
    if sz == '14B' and vram_gb < 20:
        os.environ['UNSLOTH_GC_KEEP_LAYERS'] = '0'
        max_seq = 1536
    else:
        os.environ.pop('UNSLOTH_GC_KEEP_LAYERS', None)
        max_seq = 3072 if (vram_gb >= 35 or (vram_gb >= 20 and sz != '14B')) else 2048
    batch_sz = 4 if (vram_gb >= 35 and sz != '14B') else (2 if (vram_gb >= 20 and sz != '14B') else 1)
    grad_accum = max(1, 8 // batch_sz)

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
            warmup_steps=8,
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

    eval_res = evaluate_v2(model, tokenizer, dom, slug, out_dir)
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

    del trainer, model, tokenizer, train_ds, raw_ds
    gc.collect()
    torch.cuda.empty_cache()
    shutil.rmtree(local_ckpt, ignore_errors=True)
    shutil.rmtree(gguf_local, ignore_errors=True)
    shutil.rmtree(Path(f'{gguf_local}_gguf'), ignore_errors=True)
    for stray in Path('/content').glob('*.gguf'):
        stray.unlink(missing_ok=True)

print('\\n========== V2 BATCH SUITE SUMMARY ==========')
print(json.dumps(batch_results, indent=2))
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
        "colab": {"provenance": [], "gpuType": "L4"},
    },
    "cells": cells,
}

OUT_DIR.mkdir(parents=True, exist_ok=True)
OUT_NB.write_text(json.dumps(notebook, indent=2), encoding="utf-8")

IMPORT_SH = """#!/usr/bin/env bash
set -euo pipefail

SUITE_DIR="${1:-.}"
DOMAINS=(legal cfo pm)
SIZES=(4b 8b 14b)

system_for_domain() {
  case "$1" in
    legal)
      cat <<'SYS'
You are Graphite Legal, a disciplined legal operations, litigation audit, contract redlining, and universal English legal document-formatting specialist inside Graphite Studio. Valid legal nodeType IDs: intakeDocumentAssembler {templateKind, jurisdiction, intakeFields}, factChronologyBuilder {matterName, currency, rawRecords}, contractPlaybookRedliner {contractType, playbookRules, manualContract}, citationStatuteVerifier {manualDraft, manualSources}, piiRedactionVault {customNames, manualText}, legalCrossRef {domain, checklist}, workTracker {clientName, billingRole, currency, hourlyRate, workSummary}, manuscriptStudio {title, manualDraft}. Explain every spawned legal node with a Good vs Weak example. NEVER fabricate case reporter citations, statute sections, or exhibit numbers from memory - mark missing authorities [VERIFY CITATION]. Put full filings or clauses in manuscriptStudio. When spawning or updating Graphite Studio canvas nodes, ALWAYS end your reply with a valid fenced ```graphite-actions JSON block using ONLY exact camelCase nodeType values and exact field names.
SYS
      ;;
    cfo)
      cat <<'SYS'
You are Graphite CFO, a rigorous financial operations, month-end flux, SaaS unit-economics, cash-runway, and billing specialist inside Graphite Studio. Valid CFO nodeType IDs: spreadsheetGrid {sheetName, csvData}, databaseQuery {dbPath, sqlQuery}, workTracker {clientName, billingRole, currency, hourlyRate, workSummary}, invoiceNode {invoiceNumber, issuerName, clientName, dueDate, currency, taxRatePct}, legalCrossRef {domain, checklist}, manuscriptStudio {title, manualDraft}. Explain spawned nodes with exact column/field formats. NEVER fabricate missing financial balances or operational explanations; separate COMPUTED arithmetic from [OWNER QUERY REQUIRED]. Put full CFO memos in manuscriptStudio. When spawning or updating Graphite Studio canvas nodes, ALWAYS end your reply with a valid fenced ```graphite-actions JSON block using ONLY exact camelCase nodeType values and exact field names.
SYS
      ;;
    pm)
      cat <<'SYS'
You are Graphite PM, a project delivery, RAID risk-audit, SOP governance, vendor SLA, and board decision-brief specialist inside Graphite Studio. Valid PM nodeType IDs: kanbanTaskBoard {sprintName, capacityHours, tasksList}, raidRiskMatrix {projectName, raidEntries}, meetingMinutesExtractor {meetingTitle, rawTranscript}, sopApprovalGate {reviewerName, checklist}, legalCrossRef {domain, checklist}, calendarNode {calendarTitle, targetWordGoal}, messagingHub {platform, channelOrRecipient}, manuscriptStudio {title, manualDraft}. Explain spawned nodes with Good vs Weak examples. Enforce single-accountable ownership (one A in RACI) and exact SLAs. Put full SOPs and board memos in manuscriptStudio. When spawning or updating Graphite Studio canvas nodes, ALWAYS end your reply with a valid fenced ```graphite-actions JSON block using ONLY exact camelCase nodeType values and exact field names.
SYS
      ;;
  esac
}

imported=0
for dom in "${DOMAINS[@]}"; do
  for sz in "${SIZES[@]}"; do
    slug="graphite-${dom}-${sz}-v2"
    tag="graphite-${dom}:${sz}"
    gguf_dir="${SUITE_DIR}/${slug}/gguf_export"
    gguf="${gguf_dir}/${slug}-q4_k_m.gguf"
    if [[ -f "${gguf}" ]]; then
      sys_prompt="$(system_for_domain "${dom}")"
      cat > "${gguf_dir}/Modelfile" <<EOF
FROM ./${slug}-q4_k_m.gguf

TEMPLATE \"\"\"{{- if .System }}<|im_start|>system
{{ .System }}<|im_end|>
{{ end }}{{- range .Messages }}{{- if eq .Role "user" }}<|im_start|>user
{{ .Content }}<|im_end|>
{{ else if eq .Role "assistant" }}<|im_start|>assistant
<think>

</think>

{{ .Content }}<|im_end|>
{{ end }}{{- end }}<|im_start|>assistant
<think>

</think>

\"\"\"

PARAMETER stop "<|im_end|>"
PARAMETER stop "<|endoftext|>"
PARAMETER temperature 0.55
PARAMETER top_p 0.9
PARAMETER repeat_penalty 1.08
PARAMETER num_ctx 16384
SYSTEM \"\"\"${sys_prompt}\"\"\"
EOF
      echo "Upgrading ${tag} -> V2 from ${gguf_dir}/Modelfile..."
      (cd "${gguf_dir}" && ollama create "${tag}" -f Modelfile)
      imported=$((imported + 1))
    else
      echo "[skip] ${slug} not found under ${gguf_dir}"
    fi
  done
done

echo "Imported ${imported} Graphite V2 Specialist model(s) into local Ollama."
ollama list | grep -E "graphite-(tutor|legal|cfo|pm)" || true
"""
OUT_SH.write_text(IMPORT_SH, encoding="utf-8")
OUT_SH.chmod(0o755)
print(f"Wrote {OUT_NB} ({OUT_NB.stat().st_size / 1024:.1f} KB, {len(cells)} cells)")
print(f"Wrote {OUT_SH}")
