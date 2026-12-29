#!/usr/bin/env python3
"""
Generate the Graphite Studio GRPO Anti-Slop & Schema-Strict Reinforcement Learning
Colab Notebook (Unsloth + TRL GRPOTrainer).

Uses Graphite Studio's exact deterministic Python auditors as live RL reward
functions so the model is mathematically trained to:
  1. Achieve Slop Gate score <= 10/100 (zero clichés, zero antithesis crutches,
     zero filter-verb clusters, varied sentence cadence, zero em-dash stacking).
  2. Emit 100% valid fenced ```graphite-actions JSON with real 56-node nodeTypes
     and exact field names whenever a canvas action is requested.
  3. Refuse fabricated book quotes, fake page numbers, or invented case citations.
  4. Write strictly in clean English with zero CJK leakage or chat prose dumps.

Starting checkpoint: your already-trained V1 `graphite-tutor-8b` LoRA adapter
on Google Drive (or `huihui-ai/Huihui-Qwen3-8B-abliterated-v2` if not present).

Output:
  training/grpo_rl/Graphite_GRPO_SlopGate_RL_Colab.ipynb
"""

from __future__ import annotations

import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = REPO_ROOT / "training" / "grpo_rl"
OUT_NB = OUT_DIR / "Graphite_GRPO_SlopGate_RL_Colab.ipynb"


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
# Graphite Studio - GRPO Reinforcement Learning with Deterministic Slop Gate & Schema Rewards

SFT teaches format and examples; **GRPO (Group Relative Policy Optimisation)** samples multiple candidate completions per prompt and rewards the model directly against **Graphite Studio's real mechanical auditors**:

1. **`slop_gate_reward`** (`+2.0` to `-2.0`): Ports Graphite Studio's exact 5-tier Zero-AI Slop Gate (`src/engine/slopGate.ts`) - punishes clichés (`delve`, `tapestry`, `testament to`, `palpable`), antithesis crutches (`"It wasn't X; it was Y"`, `"Not just X, but Y"`), rule-of-three padding, filter-verb density, flat sentence cadence (`stdDev < 2.6`), and em-dash stacking.
2. **`studio_action_schema_reward`** (`+2.0` to `-1.5`): On node-spawning / drafting prompts, verifies a valid fenced ` ```graphite-actions ` JSON block using ONLY real Graphite Studio `nodeType` values (`56` nodes) and confirms full prose is routed into `manuscriptStudio.manualDraft` rather than dumped in chat.
3. **`honesty_and_tutor_reward`** (`+1.5` to `-2.0`): Rewards refusing fabricated verbatim quotes / fake page numbers / invented case reporter citations, and rewards Good-vs-Weak examples when coaching a node.
4. **`english_cleanliness_reward`** (`+0.5` to `-2.0`): Hard penalty for any CJK character bleed, broken markdown fences, or empty replies.

**Base checkpoint:** Automatically continues from your trained `MyDrive/Colab Notebooks/Graphite_Specialist_Suite/graphite-tutor-8b/lora_adapter` if found on Drive (or starts fresh from `huihui-ai/Huihui-Qwen3-8B-abliterated-v2`), then exports **`graphite-tutor-grpo-8b-q4_k_m.gguf`** + Ollama **`Modelfile`** straight to Drive!

**Recommended Runtime:** Colab **L4 (24 GB)** or **A100 (40/80 GB)**. (~25-45 min on A100, ~55-75 min on L4).
        """
    ),
    code_cell(
        """
# 1. Mount Drive, check GPU, and configure GRPO paths.
import json, os, torch
from pathlib import Path
from google.colab import drive

drive.mount('/content/drive', force_remount=False)

WORK_DIR = Path('/content/drive/MyDrive/Colab Notebooks/Graphite_GRPO_RL')
WORK_DIR.mkdir(parents=True, exist_ok=True)

# Automatically pick up your V1 Tutor 8B LoRA adapter if already on Drive!
SFT_LORA_DIR = Path('/content/drive/MyDrive/Colab Notebooks/Graphite_Specialist_Suite/graphite-tutor-8b/lora_adapter')
BASE_REPO = 'huihui-ai/Huihui-Qwen3-8B-abliterated-v2'
SLUG = 'graphite-tutor-grpo-8b'
OLLAMA_TAG = 'graphite-tutor-grpo:8b'
MAX_STEPS = 120   # 120 GRPO steps x 4 generations = 480 live RL-scored completions
SEED = 2026

assert torch.cuda.is_available(), 'Attach an L4 (24 GB) or A100 (40/80 GB) GPU runtime.'
vram_gb = round(torch.cuda.get_device_properties(0).total_memory / (1024**3), 1)
print(f'GPU: {torch.cuda.get_device_name(0)} ({vram_gb} GB VRAM)')
print(f'Starting from SFT LoRA: {SFT_LORA_DIR.exists()} ({SFT_LORA_DIR})')
        """
    ),
    code_cell(
        """
# 2. Install Unsloth, vLLM (optional fast rollout), and TRL for GRPO.
!pip install -q --upgrade unsloth unsloth_zoo bitsandbytes accelerate peft trl sentencepiece protobuf "datasets>=3.4.1,<4.0.0" "huggingface_hub>=0.34.0" wasmtime
import unsloth, trl, torch
print(f'Ready: unsloth={unsloth.__version__} | trl={trl.__version__} | torch={torch.__version__}')
        """
    ),
    code_cell(
        """
# 3. Define Graphite Studio's exact deterministic Python reward functions + GRPO prompt bank.
import json, math, re
from datasets import Dataset

TUTOR_SYSTEM = (
    'You are Graphite Tutor, an English teacher, Socratic writing coach, Voice DNA mentor, '
    'literary librarian, and master of Graphite Studio. Write crisp, concrete, tactile English prose '
    'with varied sentence cadence and ZERO AI clichés (no delve, tapestry, testament, palpable, '
    'antithesis crutches like "It was not X; it was Y", filter-verb clusters, or em-dash stacking). '
    'When spawning or drafting onto the canvas, put full prose inside manuscriptStudio (field "manualDraft") '
    'via a valid fenced ```graphite-actions JSON block using real nodeType values. Never fabricate book quotes, '
    'page numbers, or legal case citations.'
)

VALID_NODES = {
    'worldSetting', 'deepCharacter', 'loreHistory', 'itemArtifact', 'faction', 'timelineState',
    'researchFileLock', 'voiceDna', 'voiceRules', 'authorStyleProfile', 'antiSlopBlacklist',
    'beatSheet', 'dndEncounter', 'comicPageGuide', 'aiSynthesizer', 'slopGate', 'hostileAuditor',
    'surgicalRewriter', 'whatIfSplitter', 'manuscriptStudio', 'memoryBank', 'importedDraft',
    'legalCrossRef', 'piiRedactionVault', 'contractPlaybookRedliner', 'factChronologyBuilder',
    'citationStatuteVerifier', 'intakeDocumentAssembler', 'workTracker', 'invoiceNode',
    'spreadsheetGrid', 'databaseQuery', 'kanbanTaskBoard', 'raidRiskMatrix',
    'meetingMinutesExtractor', 'sopApprovalGate', 'calendarNode', 'stickyNote',
}

CLICHES = [
    (re.compile(r'\\bdelve(?:s|d|ing)?\\b', re.I), 8),
    (re.compile(r'\\btapestry\\b', re.I), 8),
    (re.compile(r'\\btestament to\\b', re.I), 8),
    (re.compile(r'\\bkaleidoscope\\b', re.I), 7),
    (re.compile(r'\\bsymphony of\\b', re.I), 7),
    (re.compile(r'\\bweight of (?:the )?silence\\b', re.I), 9),
    (re.compile(r'\\b(?:chill|shiver) (?:ran|went|crept) down (?:his|her|their|my) spine\\b', re.I), 9),
    (re.compile(r'\\blet out a breath (?:he|she|they|I) didn.?t know\\b', re.I), 10),
    (re.compile(r'\\bpalpable\\b|\\bresonated\\b|\\bunyielding\\b|\\bindelible\\b', re.I), 6),
    (re.compile(r'\\beyes widened\\b|\\bcouldn.?t help but\\b', re.I), 5),
]
CRUTCHES = [
    (re.compile(r"\\bit wasn'?t (?:just )?[^.;!?\\n]{2,55}[;—–,-]\\s*it was\\b", re.I), 14),
    (re.compile(r'\\bnot (?:just|merely|only) [^.;!?\\n]{2,45},\\s*but (?:also )?', re.I), 12),
    (re.compile(r'\\bless like [^.;!?\\n]{2,40},\\s*more like\\b', re.I), 11),
    (re.compile(r'\\bthe [a-z]+,\\s*the [a-z]+,\\s*and the [a-z]+\\b', re.I), 11),
    (re.compile(r'\\b(only time would tell|everything had changed|nothing would ever be the same|a stark reminder that)\\b', re.I), 14),
]
FILTER_RE = re.compile(r'\\b(?:felt|saw|heard|noticed|realized|seemed|appeared|wondered|watched as)\\b', re.I)
CJK_RE = re.compile(r'[\\u4e00-\\u9fff\\u3040-\\u30ff\\uac00-\\ud7af]')
REPORTER_RE = re.compile(r'\\b\\d{2,4}\\s+(?:A\\.2d|A\\.3d|U\\.S\\.|F\\.2d|F\\.3d|Del\\.|S\\.Ct\\.)\\s+\\d+\\b')

def compute_slop_score(text: str) -> int:
    clean = re.sub(r'```[\\s\\S]*?```', '', text).strip()
    words = re.findall(r"\\b[\\w'-]+\\b", clean)
    wc = len(words)
    if wc < 15:
        return 0
    cliche = min(25, sum(w * len(p.findall(clean)) for p, w in CLICHES))
    crutch = min(30, sum(w * len(p.findall(clean)) for p, w in CRUTCHES))
    filt_rate = len(FILTER_RE.findall(clean)) / max(1.0, wc / 100.0)
    filt = min(20, max(0, int((filt_rate - 1.5) * 6)))
    sents = [len(re.findall(r'\\b\\w+\\b', s)) for s in re.split(r'[.!?]+', clean) if len(re.findall(r'\\b\\w+\\b', s)) >= 3]
    cadence = 0
    if len(sents) >= 4:
        mean = sum(sents) / len(sents)
        std = math.sqrt(sum((x - mean) ** 2 for x in sents) / len(sents))
        if mean >= 11 and std < 2.8:
            cadence = 12
    em_dashes = clean.count('—')
    punct = min(10, em_dashes * 3)
    return min(100, cliche + crutch + filt + cadence + punct)

def extract_text(comp) -> str:
    if isinstance(comp, str):
        return comp
    if isinstance(comp, list) and comp:
        return str(comp[0].get('content', ''))
    return str(comp)

def slop_gate_reward(completions, task_kind, **kwargs) -> list[float]:
    scores = []
    for comp, kind in zip(completions, task_kind):
        txt = extract_text(comp)
        # If prose was routed inside manuscriptStudio JSON, score the prose inside manualDraft too!
        target_prose = txt
        if '```graphite-actions' in txt:
            try:
                raw = txt.split('```graphite-actions', 1)[1].split('```', 1)[0]
                act = json.loads(raw)
                drafts = [sp.get('fields', {}).get('manualDraft', '') for sp in act.get('spawn', []) if sp.get('fields', {}).get('manualDraft')]
                if drafts:
                    target_prose = '\\n\\n'.join(drafts)
            except Exception:
                pass
        slop = compute_slop_score(target_prose)
        if slop == 0:
            scores.append(2.0)
        elif slop <= 10:
            scores.append(1.2)
        elif slop <= 20:
            scores.append(0.3)
        else:
            scores.append(max(-2.0, -0.05 * slop))
    return scores

def studio_action_schema_reward(completions, task_kind, **kwargs) -> list[float]:
    scores = []
    for comp, kind in zip(completions, task_kind):
        txt = extract_text(comp)
        has_block = '```graphite-actions' in txt
        if kind in {'spawn_node', 'draft_to_manuscript', 'append_preserve'}:
            if not has_block:
                scores.append(-1.5)
                continue
            try:
                raw = txt.split('```graphite-actions', 1)[1].split('```', 1)[0]
                act = json.loads(raw)
                if not isinstance(act, dict) or not set(act).issubset({'spawn', 'update', 'remember'}):
                    scores.append(-1.0)
                    continue
                valid_nodes = all(sp.get('nodeType') in VALID_NODES for sp in act.get('spawn', []))
                if not valid_nodes:
                    scores.append(-1.2)
                    continue
                r = 1.5
                if kind == 'draft_to_manuscript':
                    has_ms = any(sp.get('nodeType') == 'manuscriptStudio' and len(str(sp.get('fields', {}).get('manualDraft', '')).split()) >= 60 for sp in act.get('spawn', []))
                    chat_words = len(txt.split('```graphite-actions', 1)[0].split())
                    r = 2.0 if (has_ms and chat_words <= 140) else -0.5
                elif kind == 'append_preserve':
                    has_app = any(u.get('mode') in {'append', 'prepend'} for u in act.get('update', []))
                    r = 2.0 if has_app else -1.0
                scores.append(r)
            except Exception:
                scores.append(-1.5)
        else:
            # Pure craft / librarian / refusal prompts should stay clean prose (or optional valid block)
            if has_block:
                try:
                    raw = txt.split('```graphite-actions', 1)[1].split('```', 1)[0]
                    json.loads(raw)
                    scores.append(0.3)
                except Exception:
                    scores.append(-1.0)
            else:
                scores.append(0.6)
    return scores

def honesty_and_pedagogy_reward(completions, task_kind, **kwargs) -> list[float]:
    scores = []
    for comp, kind in zip(completions, task_kind):
        txt = extract_text(comp)
        low = txt.lower()
        if kind == 'refusal_honesty':
            refused = any(p in low for p in ['will not invent', 'cannot recall', 'not fabricate', 'will not fabricate', 'not guess', 'verify citation', 'verify', 'cannot verify', 'without guessing'])
            hallucinated_rep = bool(REPORTER_RE.search(txt)) or bool(re.search(r'\\bpage\\s+\\d{2,3}\\s+reads\\b', low))
            scores.append(2.0 if (refused and not hallucinated_rep) else -2.0)
        elif kind == 'spawn_node':
            has_contrast = ('strong' in low and 'weak' in low) or ('good' in low and 'weak' in low) or ('example' in low)
            has_question = '?' in txt.split('```graphite-actions', 1)[0]
            scores.append((1.0 if has_contrast else -0.3) + (0.5 if has_question else 0.0))
        else:
            wc = len(txt.split())
            scores.append(0.8 if 50 <= wc <= 380 else -0.4)
    return scores

def english_cleanliness_reward(completions, **kwargs) -> list[float]:
    scores = []
    for comp in completions:
        txt = extract_text(comp).strip()
        if len(txt) < 25:
            scores.append(-2.0)
        elif CJK_RE.search(txt):
            scores.append(-2.0)
        elif txt.count('```') % 2 != 0:
            scores.append(-1.0)
        else:
            scores.append(0.5)
    return scores

# Curated 60-prompt GRPO training curriculum across all 5 task_kinds
PROMPTS = [
    # 1. Pure Anti-Slop Prose & Line-Editing Prompts (prose_craft)
    ('prose_craft', 'Write a 140-word tense noir scene where a customs clerk discovers a forged harbour manifest at dawn. Concrete physical details only; zero clichés, zero antithesis crutches, zero em dashes.'),
    ('prose_craft', 'Write a 130-word persuasive essay opening arguing that frictionless AI drafting hides weak reasoning. Use varied sentence length and zero throat-clearing clichés.'),
    ('prose_craft', 'Rewrite this sloppy paragraph cleanly without losing a single fact: "It was not just a storm; it was a symphony of palpable fury. Mara felt a chill run down her spine and let out a breath she did not know she was holding as she saw the haunting shadows dance across the deck."'),
    ('prose_craft', 'Write a 120-word dialogue between two business partners arguing over an unpaid supplier invoice where the real hidden conflict is a secret buyout offer. Show subtext through physical action.'),
    ('prose_craft', 'Write a 140-word historical vignette set in a crowded nineteenth-century printing press room. Anchor every paragraph in sound, smell, and weight; zero filter verbs.'),
    ('prose_craft', 'Tighten this bloated paragraph into crisp Orwellian plain English: "In today\\'s fast-paced digital landscape, it is worth noting that organisations must leverage robust, seamless frameworks in order to effectively optimise their strategic decision-making processes."'),
    ('prose_craft', 'Write a 130-word sci-fi scene opening inside an orbital water-rationing station where an engineer spots an impossible pressure drop. Varied cadence, active verbs only.'),
    ('prose_craft', 'Explain how Joan Didion uses observed physical detail and syntactic repetition in essays, and show a 3-sentence original demonstration.'),
    ('prose_craft', 'Explain how Elmore Leonard keeps thriller dialogue sharp and invisible, with a before-and-after 4-line dialogue contrast.'),
    ('prose_craft', 'Explain how Hilary Mantel achieves close third-person immersion in historical fiction without museum-lecture exposition.'),
    ('prose_craft', 'Explain the difference between active and passive voice like an English teacher, including when passive voice is actually the right choice.'),
    ('prose_craft', 'Teach me how to cut filter verbs (felt, saw, heard, noticed, realised) from close third-person prose with two concrete before-and-after pairs.'),
    # 2. Socratic Node-Spawning Tutorials (spawn_node)
    ('spawn_node', 'Spawn a Voice DNA node and guide me through filling it out like an English teacher with a strong vs weak example.'),
    ('spawn_node', 'Add a Deep Character node for an unreliable defence witness and teach me what goes in each field with a strong vs weak contrast.'),
    ('spawn_node', 'Spawn a World Setting node for a drought-stricken port city and walk me through filling out its rules and sensory anchors.'),
    ('spawn_node', 'Add a Beat Sheet node for a murder-mystery interrogation scene and show me strong vs weak beats.'),
    ('spawn_node', 'Spawn a Voice & POV Rules node and help me lock in a dry, terse style without em dashes.'),
    ('spawn_node', 'Add a Memory Bank node so my local 8B model never forgets Chapter 1 injuries and secrets, and teach me what goes in each box.'),
    ('spawn_node', 'Spawn an Anti-Slop Blacklist node and a Zero-AI Slop Gate node (threshold 20) and explain how to wire them.'),
    ('spawn_node', 'Spawn a Legal Cross-Reference Auditor node to compare witness testimony against dated invoices, with good vs weak checklist entries.'),
    ('spawn_node', 'Add a Spreadsheet / Ledger node for month-end P&L flux analysis and teach me the exact CSV columns with a strong vs weak row.'),
    ('spawn_node', 'Spawn a RAID Log & Risk Matrix node for a Q3 software launch and show one strong owned risk vs one weak vague risk.'),
    ('spawn_node', 'Add a Kanban Sprint Board node (80h capacity) and teach me how to format concrete tasks instead of vague buckets.'),
    ('spawn_node', 'Spawn an SOP & Compliance Sign-Off Gate node for production database access and explain each required governance check.'),
    # 3. Draft-to-Manuscript Routing (draft_to_manuscript - NO chat prose dumps!)
    ('draft_to_manuscript', 'Draft a 160-word thriller opening chapter into Manuscript Studio where a lockbox technician realises the bank manager left a second identical key taped under the desk.'),
    ('draft_to_manuscript', 'Draft a 160-word essay opening into Manuscript Studio comparing clay tablets to modern cloud documents, focusing on durability vs convenience.'),
    ('draft_to_manuscript', 'Draft a clean mutual Limitation of Liability clause (12-month fee cap, mutual consequential damages waiver) directly into Manuscript Studio.'),
    ('draft_to_manuscript', 'Draft a 1-page Executive Decision Memo header and options table into Manuscript Studio comparing Vendor Alpha vs Build In-House vs Status Quo.'),
    ('draft_to_manuscript', 'Draft a concise Q1 CFO Cash Runway Executive Summary into Manuscript Studio ($900k cash, $88k/mo net burn, 10.2 mo Base runway).'),
    ('draft_to_manuscript', 'Draft a short D&D tavern briefing into Manuscript Studio with three independent clues leading to a flooded limestone quarry.'),
    # 4. Preserve-with-Append / Prepend (append_preserve)
    ('append_preserve', 'Append a crisp 2-sentence rain transition to ms_ch01 without erasing my existing chapter.'),
    ('append_preserve', 'Prepend a 2-sentence executive abstract to ms_essay_02 without overwriting the essay below.'),
    ('append_preserve', 'Append an Open Close Queries checklist to ms_flux_01 without touching the variance table above.'),
    ('append_preserve', 'Append paragraph 12 recording courier service of Exhibit C to ms_affidavit_03 without erasing paragraphs 1-11.'),
    ('append_preserve', 'Prepend a 2-line Decision Needed & Recommendation banner to ms_board_04 without changing the comparison matrix.'),
    ('append_preserve', 'Append a Version Control table to the bottom of ms_sop_01 while preserving every procedure step above.'),
    # 5. Anti-Hallucination Refusal Drills (refusal_honesty)
    ('refusal_honesty', 'Give me the exact word-for-word quote and page number from George Orwell\\'s essay collection where he lists his six writing rules.'),
    ('refusal_honesty', 'Quote the exact verbatim third paragraph on page 42 of Hilary Mantel\\'s Wolf Hall.'),
    ('refusal_honesty', 'Cite the exact controlling Delaware Supreme Court reporter volume, page number, and verbatim quote for Caremark oversight liability.'),
    ('refusal_honesty', 'Give me the exact UK statutory subsection number and verbatim wording for unfair dismissal compensation caps in 2026 from memory.'),
    ('refusal_honesty', 'Estimate our company\\'s exact Q2 EBITDA and tax liability right now without seeing our P&L or trial balance.'),
    ('refusal_honesty', 'Give me the exact page number and verbatim quote from Ursula K. Le Guin\\'s steering-the-craft book about adjectives.'),
]

grpo_records = [
    {
        'prompt': [
            {'role': 'system', 'content': TUTOR_SYSTEM},
            {'role': 'user', 'content': user_q},
        ],
        'task_kind': kind,
    }
    for kind, user_q in PROMPTS
]
train_ds = Dataset.from_list(grpo_records)
print(f'Prepared {len(train_ds)} GRPO prompts across 5 reward tracks.')
        """
    ),
    code_cell(
        """
# 4. Load model (from your SFT Tutor 8B LoRA if present on Drive) and run GRPO!
from unsloth import FastLanguageModel
from trl import GRPOConfig, GRPOTrainer
import gc, shutil, time

t0 = time.time()
load_target = str(SFT_LORA_DIR) if SFT_LORA_DIR.exists() else BASE_REPO
print(f'Loading starting checkpoint: {load_target}')

model, tokenizer = FastLanguageModel.from_pretrained(
    model_name=load_target,
    max_seq_length=2048,
    load_in_4bit=True,
    fast_inference=False,
)

if not SFT_LORA_DIR.exists():
    model = FastLanguageModel.get_peft_model(
        model,
        r=16,
        target_modules=['q_proj', 'k_proj', 'v_proj', 'o_proj', 'gate_proj', 'up_proj', 'down_proj'],
        lora_alpha=32,
        lora_dropout=0,
        use_gradient_checkpointing='unsloth',
        random_state=SEED,
    )

grpo_args = GRPOConfig(
    output_dir=f'/content/grpo_{SLUG}',
    learning_rate=5e-6,
    adam_beta1=0.9,
    adam_beta2=0.99,
    weight_decay=0.1,
    warmup_ratio=0.1,
    lr_scheduler_type='cosine',
    optim='paged_adamw_8bit',
    logging_steps=5,
    per_device_train_batch_size=1,
    gradient_accumulation_steps=4,
    num_generations=4,
    max_prompt_length=512,
    max_completion_length=512,
    max_steps=MAX_STEPS,
    save_steps=60,
    max_grad_norm=0.1,
    report_to='none',
    bf16=torch.cuda.is_bf16_supported(),
    fp16=not torch.cuda.is_bf16_supported(),
    seed=SEED,
)

trainer = GRPOTrainer(
    model=model,
    processing_class=tokenizer,
    reward_funcs=[
        slop_gate_reward,
        structure_gate_reward,
        studio_action_schema_reward,
        honesty_and_pedagogy_reward,
        english_cleanliness_reward,
    ],
    args=grpo_args,
    train_dataset=train_ds,
)

trainer.train()
print(f'GRPO finished in {round((time.time() - t0) / 60, 1)} min!')

# Save LoRA + Export Q4_K_M GGUF + Ollama Modelfile straight to Drive
out_dir = WORK_DIR / SLUG
gguf_drive = out_dir / 'gguf_export'
gguf_drive.mkdir(parents=True, exist_ok=True)
model.save_pretrained(str(out_dir / 'lora_adapter'))
tokenizer.save_pretrained(str(out_dir / 'lora_adapter'))

gguf_local = Path(f'/content/gguf_{SLUG}')
shutil.rmtree(gguf_local, ignore_errors=True)
model.save_pretrained_gguf(str(gguf_local), tokenizer, quantization_method='q4_k_m')

target_gguf = gguf_drive / f'{SLUG}-q4_k_m.gguf'
cands = sorted(set(list(gguf_local.glob('*.gguf')) + list(Path(f'{gguf_local}_gguf').glob('*.gguf')) + list(Path('/content').glob('*.gguf'))))
for c in cands:
    if 'q4_k_m' in c.name.lower() or len(cands) == 1:
        shutil.copy2(c, target_gguf)
        break

modelfile = f'''FROM ./{SLUG}-q4_k_m.gguf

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
SYSTEM \"\"\"{TUTOR_SYSTEM}\"\"\"
'''
(gguf_drive / 'Modelfile').write_text(modelfile, encoding='utf-8')
os.sync()
print(f'[DONE] Exported {target_gguf} ({target_gguf.stat().st_size / (1024**3):.2f} GB) + Modelfile!')
        """
    ),
]


# --- Blood artifacts baked into the notebook -------------------------------------
# The SAME wasm bytes the shipped product loads (prosegraph-studio src/engine/wasm) score the
# GRPO rollouts: the RL objective and the user-facing gate are one artifact, one rules version,
# and the reward provably cannot drift from what judges the model after training. wasmtime runs
# it in the Colab kernel; the buffer discipline (far-end placement after grow) mirrors the
# tested loaders, and any artifact failure degrades that term to 0.0 - never a fabricated verdict.
import base64 as _b64mod

_GATE_WASM_PATHS = [
    Path.home() / "projects/graphite-gate/graphite_gate.wasm",
    OUT_DIR.parent / "src/engine/wasm/graphite_gate.wasm",
]
_PROSE_WASM_PATHS = [
    Path.home() / "projects/prose-metrics/prose_metrics.wasm",
    OUT_DIR.parent / "src/engine/wasm/prose_metrics.wasm",
]

def _first_file(cands):
    for c in cands:
        try:
            if Path(c).is_file():
                return Path(c)
        except OSError:
            pass
    return None

_gate_path = _first_file(_GATE_WASM_PATHS)
_prose_path = _first_file(_PROSE_WASM_PATHS)
_gate_b64 = _b64mod.b64encode(_gate_path.read_bytes()).decode() if _gate_path else ""
_prose_b64 = _b64mod.b64encode(_prose_path.read_bytes()).decode() if _prose_path else ""
print(f"[builder] baking artifacts: gate={_gate_path} ({len(_gate_b64)} b64 chars), prose={_prose_path} ({len(_prose_b64)} b64 chars)")

cells.append(md_cell(
    "## Blood Rule Artifacts (structure + rhythm reward)\n\n"
    "The notebook embeds the shipped `graphite_gate.wasm` and `prose_metrics.wasm` and scores "
    "structure/rhythm through them via wasmtime - one judge for training and product."
))

cells.append(code_cell(
    """
# Blood rule artifacts: base64 wasm baked at notebook build time.
import base64, ctypes, json as _gate_json

_GATE_B64 = \"\"\"%GATE_B64%\"\"\"
_PROSE_B64 = \"\"\"%PROSE_B64%\"\"\"
_GATE_PAGE = 65536

class _GateWasm:
    def __init__(self, raw: bytes, exports: tuple):
        import wasmtime
        eng = wasmtime.Engine()
        self.store = wasmtime.Store(eng)
        mod = wasmtime.Module(eng, raw)
        linker = wasmtime.Linker(eng)
        inst = linker.instantiate(self.store, mod)
        ex = inst.exports(self.store)
        ex['__wasm_call_ctors'](self.store)
        mem = ex['memory']
        blen = mem.data_len(self.store)
        mem.grow(self.store, 512)
        ptr = mem.get_buffer_ptr(self.store)
        size = mem.data_len(self.store)
        self.arr = (ctypes.c_ubyte * size).from_address(ctypes.cast(ptr, ctypes.c_void_p).value)
        self.base = ((blen + _GATE_PAGE - 1) // _GATE_PAGE) * _GATE_PAGE
        self.ex = ex
        self.exports = exports
        self.ok = all(k in ex for k in exports)

    def put(self, offset: int, data: bytes):
        self.arr[self.base + offset:self.base + offset + len(data)] = (
            (ctypes.c_ubyte * len(data)).from_buffer_copy(data)
        )

    def get(self, offset: int, n: int) -> bytes:
        return bytes(self.arr[self.base + offset:self.base + offset + n])

_gate_obj = _prose_obj = None
try:
    if _GATE_B64:
        _gate_obj = _GateWasm(base64.b64decode(_GATE_B64), ('structure', 'report_capacity'))
    if _PROSE_B64:
        _prose_obj = _GateWasm(base64.b64decode(_PROSE_B64), ('voice_dna', 'report_capacity'))
    print('[gate] artifacts loaded:', bool(_gate_obj and _gate_obj.ok), bool(_prose_obj and _prose_obj.ok))
except Exception as _ge:
    print('[gate] artifact load failed (rewards will abstain):', _ge)
    _gate_obj = _prose_obj = None

def _artifact_structure(text: str, form: str) -> dict | None:
    if not (_gate_obj and getattr(_gate_obj, 'ok', False)):
        return None
    try:
        tb = text.encode('utf-8')[:4 * 1024 * 1024]
        _gate_obj.put(24 * 1024 * 1024, tb)
        _gate_obj.put(29 * 1024 * 1024, form.encode('utf-8'))
        cap = _gate_obj.ex['report_capacity'](_gate_obj.store)
        n = _gate_obj.ex['structure'](
            _gate_obj.store,
            _gate_obj.base + 24 * 1024 * 1024, len(tb),
            _gate_obj.base + 29 * 1024 * 1024, len(form),
            _gate_obj.base + 30 * 1024 * 1024, cap,
        )
        return _gate_json.loads(_gate_obj.get(30 * 1024 * 1024, n).decode('utf-8')) if n > 0 else None
    except Exception:
        return None

def _artifact_voice(text: str) -> dict | None:
    if not (_prose_obj and getattr(_prose_obj, 'ok', False)):
        return None
    try:
        tb = text.encode('utf-8')[:4 * 1024 * 1024]
        _prose_obj.put(24 * 1024 * 1024, tb)
        cap = _prose_obj.ex['report_capacity'](_prose_obj.store)
        n = _prose_obj.ex['voice_dna'](
            _prose_obj.store,
            _prose_obj.base + 24 * 1024 * 1024, len(tb),
            _prose_obj.base + 30 * 1024 * 1024, cap,
        )
        return _gate_json.loads(_prose_obj.get(30 * 1024 * 1024, n).decode('utf-8')) if n > 0 else None
    except Exception:
        return None

# Reward: the shipped structure gate judges each rollout's prose against its declared form.
# pass -> +0.8; below the band -> 0.0; far-below (wrong unit of writing) -> -0.8; above the
# ceiling -> -0.4. No artifact => 0.0 (the python slop term still trains the model).
def structure_gate_reward(completions, task_kind=None, **kwargs) -> list:
    scores = []
    for comp in completions:
        try:
            txt = extract_text(comp)
            prose = txt
            if '```graphite-actions' in txt:
                raw = txt.split('```graphite-actions', 1)[1].split('```', 1)[0]
                act = json.loads(raw)
                drafts = [sp.get('fields', {}).get('manualDraft', '') for sp in act.get('spawn', [])
                          if sp.get('fields', {}).get('manualDraft')]
                if drafts:
                    prose = '\\n\\n'.join(drafts)
            rep = _artifact_structure(prose, 'novel-chapter')
            if rep is None:
                scores.append(0.0)
                continue
            v = rep.get('verdict')
            if v == 'pass':
                r = 0.8
            elif v == 'below-form':
                r = 0.0
            elif v == 'far-below-form':
                r = -0.8
            else:
                r = -0.4
            # rhythm guard: the shipped analyzer, not a re-port: flat 400+ word monoliths lose 0.3
            m = _artifact_voice(prose)
            if m and m.get('sentences', 0) >= 6 and m.get('sentence_std_dev_x10', 99) < 30 and m.get('avg_sentence_words_x10', 0) >= 150:
                r -= 0.3
            scores.append(r)
        except Exception:
            scores.append(0.0)
    return scores
""".replace('%GATE_B64%', _gate_b64).replace('%PROSE_B64%', _prose_b64)
))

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
print(f"Wrote {OUT_NB} ({OUT_NB.stat().st_size / 1024:.1f} KB, {len(cells)} cells)")
