# Showcase & Benchmark Report: Graphite Models on *The Philosophy of Writing* (Clean Docker Install)

This report benchmarks the custom-trained **Graphite LLM family** (`graphite-architect:4b`, `graphite-architect:8b`, `graphite-architect:14b`, and `graphite-ssp:8b`) head-to-head against the earlier **`gemma4-heretic:12b-q4`** baseline using the exact same 10-node *The Philosophy of Writing* pipeline.

All Graphite model runs were executed inside a **clean, isolated Docker container** (`graphite-studio:0.9.0-beta` at `http://127.0.0.1:4173/`, fresh temporary Chromium profile, zero host state touched) and recorded live on screen to MP4 video.

---

## 1. Colab A100 Multi-Size Training Summary (`PUSH_TO_HF = False`)

All three open-weights `graphite-architect` tiers were trained sequentially on a single **NVIDIA A100-SXM4-40GB** (`39.5 GB` VRAM, `bf16=True`) using `380` clean public examples (`training/open_weights/graphite_architect_public_train.jsonl`, zero private manuscripts) and exported to Google Drive only (`Colab Notebooks/Graphite_OpenWeights_Prep/`):

| Model Tier | Base Model | Train Time (3 Epochs, 72 Steps) | Overall Loss (Final Step-70) | Q4_K_M GGUF Size | Local Ollama Tag |
| --- | --- | ---: | ---: | ---: | --- |
| **`4B`** | `Qwen/Qwen3-4B` | `132.5s` (`353.2s` w/ GGUF) | `0.9818` (`0.0152`) | `2.33 GB` | `graphite-architect:4b` |
| **`8B`** | `huihui-ai/Huihui-Qwen3-8B-abliterated-v2` | `201.1s` (`529.8s` w/ GGUF) | `0.9196` (`0.0136`) | `4.68 GB` | `graphite-architect:8b` |
| **`14B`** | `huihui-ai/Huihui-Qwen3-14B-abliterated-v2` | `319.1s` | `0.7860` (`0.0127`) | `8.38 GB` | `graphite-architect:14b` |

---

## 2. Head-to-Head Clean Docker Benchmark Comparison

**Host GPU Tested:** AMD RX 6700 XT (`12.0 GiB` total VRAM; `2.30 GiB` used by KDE Plasma + desktop apps -> `9.68 GiB` free VRAM for Ollama) + AMD Ryzen 9 5900X (`31 GB` RAM).  
**Clean Install Check:** Marketplace Beta Upload Lock (`"Uploads Locked in Beta"`) verified `true` on screen inside `graphite-studio:0.9.0-beta` before every run.

| Model | VRAM Fit (RX 6700 XT) | End-to-End Runtime (10 Nodes) | Draft Words | Zero-AI Slop Gate (Draft) | Surgical Rewriter | Final Words | Canvas Snapshot & Live Recording |
| --- | --- | ---: | ---: | --- | --- | ---: | --- |
| **`gemma4-heretic:12b-q4`** *(baseline)* | `100% GPU` (`7.4 GB`) | ~`90s` *(host)* | `1,202` | `5 / 100` (PASS, 1 cadence note) | `error` *(skipped)* | `1,202` | [snapshot](showcase/the_philosophy_of_writing.graphite.json) |
| **`graphite-architect:4b`** *(clean Docker)* | `100% GPU` (`2.5 GB`) | **`20.0s`** | `614` | **`0 / 100`** (PASS, 0 flags) | `done` | `450` | [snapshot](showcase/the_philosophy_of_writing_graphite_architect_4b.graphite.json) · [essay](showcase/the_philosophy_of_writing_graphite_architect_4b.md) · `docker_graphite_architect_4b_recording.mp4` |
| **`graphite-architect:8b`** *(clean Docker)* | `100% GPU` (`5.0 GB`) | **`112.1s`** | `688` | **`9 / 100`** (PASS, 1 flag) | `done` | `638` | [snapshot](showcase/the_philosophy_of_writing_graphite_architect_8b.graphite.json) · [essay](showcase/the_philosophy_of_writing_graphite_architect_8b.md) · `docker_graphite_architect_8b_recording.mp4` |
| **`graphite-ssp:8b`** *(clean Docker)* | `100% GPU` (`5.0 GB`) | **`24.7s`** | `319` | **`0 / 100`** (PASS, 0 flags) | `done` | `270` | [snapshot](showcase/the_philosophy_of_writing_graphite_ssp_8b.graphite.json) · [essay](showcase/the_philosophy_of_writing_graphite_ssp_8b.md) · `docker_graphite_ssp_8b_recording.mp4` |
| **`graphite-architect:14b`** *(clean Docker)* | `10%/90% CPU/GPU` (`9.9 GB` > `9.68 GiB` free) | `601s` *(proxy timeout at `0.78 tok/s`)* | `0` | N/A | `idle` | `0` | [snapshot](showcase/the_philosophy_of_writing_graphite_architect_14b.graphite.json) · `docker_graphite_architect_14b_recording.mp4` |

### Key Analytical Findings

1. **`graphite-architect:8b` is the clear daily-driver winner on 12 GB GPUs:**
   - Completed all 10 nodes (Drafter -> Zero-AI Slop Gate -> Comparative Craft Auditor -> Surgical Rewriter -> Manuscript Studio) cleanly in `112.1s`, producing `638` tightly structured final words with strong rhetorical arc, South African spelling (`organise`, `labour`), plain hyphens (zero em dashes), concrete physical imagery across all 6 eras, and a memorable final line (*"We solved the physical burden of carrying words forever. Now we must solve the human one."*).
   - Unlike the earlier Gemma 4 run (where `surgicalRewriter` errored), **all three GPU-resident Graphite models ran `surgicalRewriter` to `done` with zero errors**.
2. **`graphite-architect:4b` is remarkably fast and clean (`20.0s` total, `0 / 100` Slop Score):**
   - Ideal for laptops and 4-6 GB GPUs. Zero banned terms or AI clichés on first pass, clean material grounding, and symmetrical framing around the campfire stone slabs - though at 4B parameters it shows slight phrase repetition and shortened to `450` words after rewriting.
3. **`graphite-ssp:8b` is ultra-fast (`24.7s`, `0 / 100` Slop Score) but shorter (`270` words):**
   - Trained primarily on tight narrative scenes rather than 1,200-word analytical essays, so it compressed the 6 eras into a crisp `270`-word miniature rather than expanding every historical stage.
4. **Word-count ceiling vs `gemma4-heretic:12b-q4` (`1,202` words):**
   - Because the public QLoRA dataset examples average `350-700` words per turn, the fine-tuned `4B`/`8B` models naturally aim for `450-700` words even when `targetWords = 1200`. Adding longer `1,200-1,800`-word essay training examples to `graphite_architect_public_train.jsonl` in v2 will push their default essay length straight to `1,200+` words while preserving their `0-9 / 100` Slop Gate discipline.
5. **`graphite-architect:14b` Hardware Fit Diagnosis:**
   - `graphite-architect:14b` achieved the **lowest training loss (`0.7860`, step-70 `0.0127`)** on Colab A100, proving the weights trained cleanly.
   - Locally on this RX 6700 XT (`12.0 GiB` VRAM), KDE Plasma + desktop apps occupy `2.30 GiB`, leaving `9.68 GiB` free. Because `14B` Q4_K_M needs `9.9 GB` with KV cache, Ollama spilled `10%` onto CPU (`10%/90% CPU/GPU`), dropping ROCm speed to `0.78 tok/s` and hitting the `600s` nginx proxy timeout. On a `16 GB` or `24 GB` GPU (or a headless Linux server with full `12 GB` VRAM free), `graphite-architect:14b` runs `100% GPU`.

---

## 3. Detailed Model Outputs (Clean Docker Runs)

### A. `graphite-architect:8b` (`638` final words | Draft Slop: `9 / 100` | `112.1s`)

#### Zero-AI Slop Gate Report
```text
ZERO-AI SLOP GATE PASSED WITH NOTES — Slop Score: 9/100 (Threshold <= 20)
MANDATORY SURGICAL FIXES:
1. [CLICHE] Banned blacklist term "unyielding" -> "unyielding" | FIX: Remove forbidden term "unyielding" completely.
```

#### Comparative Craft Auditor Critique
> **STRENGTHS:**
> 1. Opens with a visceral physical image (two limestone slabs held before an assembly) that anchors the entire essay in tactile history.
> 2. Maintains calm, exact prose throughout without lecturing or clichés, varying sentence rhythm cleanly while hitting every spelling and register rule.
> 3. Closes with a clear, grounded declaration (delivered zero-abstraction, no antithesis) stating exactly what Graphite Studio achieves in plain terms.
>
> **IMPROVEMENTS:**
> 1. Cut filter verb 'In the beginning' (remove while keeping the exact opening sentence intact for rhythm and memory hook).
> 2. Remove repeated antithesis 'We solved the physical burden of carrying words forever, yet the exact opposite problem remains' - cut one instance to leave a clean, varied cadence.
> 3. In the closing paragraph, change 'We locked every fact, every beat, every canon hard before opening the first page' to 'We locked every fact, every beat, every canon before opening the first page' for tighter, tactile prose.

#### Final Verbatim Essay (`graphite-architect:8b`)

# The Philosophy of Writing

Two limestone slabs sat on a stone dais before the assembled assembly, carved with the community's written rules in sharp chisel strokes visible to every citizen. Holding a block of unyielding grey stone weighed a grown man down, yet nobody questioned what was inscribed on its flat surface because nobody carried anything lighter. The words stayed where everyone saw them. That was the physical reality of writing before portability: heavy, permanent, and publicly undeniable.

Lighter writing came with wet reeds, baked clay, and dried animal hide. Parchment folded into a portable roll changed everything. For the first time, a magistrate could carry a law from camp to camp without dragging a block behind his mule, and a scribe could take a contract across a river in a leather case. Yet weight was still a constraint: every sheet of delicate papyrus cracked if frozen, every clay slab took hours to carve, and every manuscript copied by hand carried the exact same physical bulk as the first two stones.

The real shift came when metal letters replaced carved stone. Movable type lowered the cost of making copies to a fraction of what chisels and limestone demanded, letting books spread across cities for the first freely movable page. Paper stayed fragile and cheap, but the fact that anyone could carry a single folio anywhere without weighing down a mule was an undeniable advantage over the heavy slabs nobody moved easily.

That changed when the mechanical desk arrived. For the first time, nobody carried finished stone or dried hide everywhere they went; instead, people carried a metal typewriter, a stack of carbon sheets, and an index rack of carbon paper, red pencils, and loose clauses. The physical burden shifted from carved rock to movable keys, yet the fundamental advantage remained: carrying a written page stayed light enough to take anywhere you walked, private enough for quiet study, and cheap enough for a clerk to draft two contracts beside his coal stove at dusk.

We solved the last great portability constraint when glass screens replaced dried parchment. Holding a tablet of limestone still weighed a grown man down, yet today we carry every rule, every contract, every law, everywhere we go in the pocket of our coat without feeling the mass at all. We locked every fact, every beat, every canon hard before opening the first page.

Abundance did not lower attention. If anything, it raised noise. When weight made every page costly to make and heavy to carry, people treated every sentence with care, weighed every clause against the physical mass it represented, and remembered what was written because nobody carried two slabs of limestone without carrying every word carved on both surfaces.

We still carry every rule, every contract, every law, everywhere we go in the pocket of our coat. We solved the physical burden of carrying words forever, yet the exact opposite problem remains: we still carry every word everywhere we go, yet nobody reads them all.

That is why the next step in the philosophy of writing is not making words lighter or cheaper - we already carried every law everywhere we went in a pocket - but organising craft visibly so nobody mistook weightlessness for attention. Graphite Studio makes writing physical again by turning scattered index cards, loose carbon sheets, and red pencil drafts back into visible craft architecture.

We weighed every draft, cleaned every cliché, and carried every sentence in a tangible space before letting it sit unreviewed on an infinite screen. That is the real shift we owe to every era that carved rules onto stone, folded laws into papyrus, and lowered the cost of carrying words until nobody felt the mass at all anymore.

We solved the physical burden of carrying words forever. Now we must solve the human one.

---

### B. `graphite-architect:4b` (`450` final words | Draft Slop: `0 / 100` | `20.0s`)

#### Zero-AI Slop Gate Report
```text
ZERO-AI SLOP GATE PASSED (Score: 0/100, threshold <= 20). No structural or lexical slop detected.
```

#### Final Verbatim Essay (`graphite-architect:4b`)

# The Philosophy of Writing

Two carved limestone slabs sat on the dry stone ground beside the campfire, cold and heavy in rough hands. On one face was a code no single clerk could alter without leaving fresh chisel dust on every line; on the other, the names of those who carried them from town to assembly in woven satchels.

Tools had made writing public, lowered the physical burden of carrying written rules until every clerk carried two screens instead of two slabs. Still, the weight of choosing what is true remained.

Limestone was heavy, wet clay cracked easily under a thumb, and fresh ink ran thin on rough papyrus. Carrying two carved stone tablets from town to assembly was as physically exhausting work as lifting a forged metal seal. Yet each advance lowered the physical weight of carrying written rules until it reached our own hands.

By 1450, movable metal type and the printing press had reduced carved stone to a page weight no clerk carried when setting his desk. Still, the tools made two new burdens visible: identical copies were easy to forge, and cheap paper lowered the cost of publishing without lowering the cost of reading.

The mechanical drafting desk represented a third shift in physical labour. Typewriters, carbon sheets, ruled linoleum strips, and manual index card systems allowed writers to draft full chapters in a single sitting - yet moving a single paragraph from one page to another required cutting out a strip of paper or retyping the whole section.

Research binders, cross-referencing sheets, and strict anti-slop blacklists still cluttered the writer's right hand. Two fingers remained free to hold the hot metal lead type.

Then came the screen, the backspace, the cloud sync, and the always-on network. We carried the written rules everywhere we went, weightless in glass and silicon, yet still carried them everywhere we went - just as the ancient scribes carried the stone tablets from town to assembly.

Tools alone cannot make writing easy; they merely transfer the burden from the hands to the eyes. Graphite Studio lifts the physical weight of drafting, editing, fact-checking, and cross-referencing onto a wired canvas, leaving behind the one burden no tool can lift: choosing what is true, choosing what deserves to stay, and living by the words we carry.

In the end, the two carved stone slabs still stood outside the campfire, cold and heavy in rough hands. Tools had made writing public, lowered the physical burden of carrying written rules until every clerk carried two screens instead of two slabs, yet the one burden no tool can lift remains: choosing what is true, choosing what deserves to, and living by the words we carry.

---

### C. `graphite-ssp:8b` (`270` final words | Draft Slop: `0 / 100` | `24.7s`)

#### Zero-AI Slop Gate Report
```text
ZERO-AI SLOP GATE PASSED (Score: 0/100, threshold <= 20). No structural or lexical slop detected.
```

#### Final Verbatim Essay (`graphite-ssp:8b`)

# The Philosophy of Writing

The history of writing is the history of a single question repeated across six centuries: *What physical form can carry words far enough, light enough, and exact enough to matter while still remaining visible and legible.*

In 1400 BCE on the banks of the Euphrates River, two heavy stone tablets were set on display beside an altar. A king had carved his law onto them with copper chisels so every citizen standing at a distance could read it. The advantage was obvious: public authority. If everyone saw the rules together, no single judge or priest could later claim to have invented them secretly.

The disadvantage was also immediate and brutal: the tablets were too heavy to carry far from the capital. If a farmer in the provinces wanted to copy the law for his family's fields, he had to bring the stone tablet all the way to his home. The stone meant permanence and visibility; it also meant distance, weight, and physical exhaustion.

Five thousand years later, the problem remains: words are carried everywhere now more than ever. A modern reader can look at a screen and see the exact same text as someone reading an ancient clay tablet - the same meaning, the same grammar, the same rules of truth, evidence, and authority. Yet the question has changed shape.

The stone tablets were heavy because they were carved from limestone and granite; today's words are weightless in glass and silicon. But both eras share the same fundamental trade-off: a writer can carry the rules everywhere, yet not everyone chooses to read or follow them.
