# *The Philosophy of Writing* Benchmark - Apples-to-Apples Same-Prompt Suite (`17` Live Canvases)

Strict apples-to-apples evaluation across **`4` Cloud Frontier** models (`Gemini Neon`, `Gemini Helium`, `Gemini Hydrogen`, `Gemini Carbon`) and **`13` Local GPU** `4B-14B` models running **`100% Local GPU`** on an **AMD RX 6700 XT (`12 GB` VRAM)** using the exact same prompt:

> *"I want you to draft an article titled The Philosophy of Writing. It should be a compare and contrast through the ages from the stone tablet too the glass tablet. The end of the article should focus on Graphite studio and how it solves all the stone age problems of writing. the word count ahould be around 1200 words."*

Every output was scored deterministically through Graphite Studio's **Zero-AI Slop Gate** (`threshold <= 20`, custom cliché blacklist) and **Craft Diagnostics** engine (`num_ctx = 4096`, `temperature = 0.65`, `think = false` for all Local GPU runs), and packaged into a complete **`10`-node `.graphite.json` Studio canvas snapshot** loadable live inside **Writing Craft Academy -> Real Results**. *(No CPU-spilled runs or mismatched prompts are included.)*

---

## 1. Cloud Frontier Baselines (`4` Models)

| Model | Words (Target `1,200`) | Slop Gate (`<= 20`) | FK Grade | Em Dashes | Honest Craft Verdict | Essay & 10-Node Snapshot |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| **`Gemini Neon`** | `1,229` (`+29`) | **`0 / 100` (PASS)** | `10.0` | `0` | Publication-ready benchmark: concrete historical artefacts (Hammurabi basalt, printer's pie, Nabokov index cards), crisp South African register. | [Essay](showcase/frontier/gemini_neon.md) · [Snapshot](showcase/snapshots/gemini-neon.graphite.json) |
| **`Gemini Helium`** | `1,214` (`+14`) | **`0 / 100` (PASS)** | `10.9` | `0` | Publication-ready co-leader: sharpest pocket-paradox framing, grounded graphite mineral metaphor, accurate mapping of every Studio node. | [Essay](showcase/frontier/gemini_helium.md) · [Snapshot](showcase/snapshots/gemini-helium.graphite.json) |
| **`Gemini Hydrogen`** | **`1,192`** (`-8`) | **`0 / 100` (PASS)** | `10.6` | `0` | Publication-ready co-leader: closest word count (`-8w`), crisp Sumerian/Gutenberg/scissors pacing, unhyped mapping of all `9` core Studio nodes. | [Essay](showcase/frontier/gemini_hydrogen.md) · [Snapshot](showcase/snapshots/gemini-hydrogen.graphite.json) |
| **`Gemini Carbon`** | `1,211` (`+11`) | `9 / 100` (PASS) | `10.5` | `0` | Most historically concrete draft (Uruk diorite, Mainz quoins, Remington typebars) and strongest closing line; `1` literal historical blacklist hit (`"sovereign"`). | [Essay](showcase/frontier/gemini_carbon.md) · [Snapshot](showcase/snapshots/gemini-carbon.graphite.json) |

---

## 2. Local GPU `12 GB` Head-to-Head (`13` Models, `100% Local GPU` at `4K` Context)

| Rank | Model (`100% Local GPU`) | Speed | Words (Target `1,200`) | Slop Gate | FK Grade | Em Dashes | Honest Craft Verdict | Essay & 10-Node Snapshot |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| **1** | **`gemma4-heretic:12b-q4` (`Local GPU`)** | `38.6 tok/s` | `1,322` (`+122`) | **`0 / 100` (PASS)** | `9.6` | `7` | **Top Local GPU Slop Gate winner (`0` flags!).** Strong glass-vs-granite framing, zero hallucinations, accurate mapping of all core Studio nodes. | [Essay](showcase/local_benchmark_v2/gemma4_heretic_12b_q4.md) · [Snapshot](showcase/snapshots/gemma4-heretic-12b.graphite.json) |
| **2** | **`gemma4:12b` (`Local GPU`)** | **`53.3 tok/s`** | `1,342` (`+142`) | `17 / 100` (PASS) | `9.8` | `10` | **Fastest clean `12B` Local GPU all-rounder.** Sharp thesis (*"The act of recording a thought is an act of physical resistance"*), zero hallucinations. | [Essay](showcase/local_benchmark_v2/gemma4_12b.md) · [Snapshot](showcase/snapshots/gemma4-12b.graphite.json) |
| **3** | **`gemma3-abliterated:12b-q4` (`Local GPU`)** | `39.1 tok/s` | **`1,156`** (`-44`) | `6 / 100` (PASS) | `11.0` | `21` | Closest Local GPU word count (`-44w`) and very low slop, with minor Q4 abliteration token glitches (`wasn',`, `Host Hostile Auditor`). | [Essay](showcase/local_benchmark_v2/gemma3_abliterated_12b_q4.md) · [Snapshot](showcase/snapshots/gemma3-abliterated-12b.graphite.json) |
| **4** | **`qwen3.5:latest` (`Local GPU`)** | **`54.5 tok/s`** | `1,581` (`+381`) | `17 / 100` (PASS) | `9.6` | **`0`** | Strong tactile prose and `0` em dashes, though verbose (`+381w`) and briefly misdescribed Voice DNA as an audio signature. | [Essay](showcase/local_benchmark_v2/qwen3_5_latest.md) · [Snapshot](showcase/snapshots/qwen35-latest.graphite.json) |
| **5** | **`wayfarer2:12b-q4` (`Local GPU`)** | `44.9 tok/s` | `938` (`-262`) | `5 / 100` (PASS) | `13.8` | `4` | Cleanest raw 12B prose with zero token glitches and accurate feature mapping, though shorter (`938w`) and formal at the close. | [Essay](showcase/local_benchmark_v2/wayfarer2_12b_q4.md) · [Snapshot](showcase/snapshots/wayfarer2-12b.graphite.json) |
| **6** | **`huihui_ai/qwen3-abliterated:14b` (`Local GPU`)** | `37.7 tok/s` | `1,103` (`-97`) | `22 / 100` (FAIL) | `10.6` | `5` | Proved `14B` Q4 fits `100% Local GPU` at `4K` context (`37.7 tok/s`), landing near target length, but missed the `<= 20` gate on antitheses + `"testament"`. | [Essay](showcase/local_benchmark_v2/huihui_ai_qwen3_abliterated_14b.md) · [Snapshot](showcase/snapshots/qwen3-abliterated-14b.graphite.json) |
| **7** | **`granite4.2-abliterated:8b-q5` (`Local GPU`)** | `51.9 tok/s` | `1,478` (`+278`) | `14 / 100` (PASS*) | `7.8` | `23` | Strong tactile historical opening, but hallucinated non-existent Studio features and truncated mid-sentence. | [Essay](showcase/local_benchmark_v2/granite4_2_abliterated_8b_q5.md) · [Snapshot](showcase/snapshots/granite42-abliterated-8b.graphite.json) |
| **8** | **`llama3.1:8b` (`Local GPU`)** | **`68.5 tok/s`** | `983` (`-217`) | `14 / 100` (PASS*) | `14.8` | **`0`** | Fastest `8B` Local GPU (`68.5 tok/s`) with `0` em dashes, but wrote a bullet-list school essay and hallucinated Voice DNA as dictation and Hostile Auditor as a security lock. | [Essay](showcase/local_benchmark_v2/llama3_1_8b.md) · [Snapshot](showcase/snapshots/llama31-8b.graphite.json) |
| **9** | **`dolphin3:8b` (`Local GPU`)** | `66.2 tok/s` | `1,070` (`-130`) | `25 / 100` (FAIL) | `11.6` | **`0`** | Fast `8B` Local GPU (`66.2 tok/s`) with `0` em dashes, but tripped Slop Gate on `"In an era where..."` and `"In conclusion..."`. | [Essay](showcase/local_benchmark_v2/dolphin3_8b.md) · [Snapshot](showcase/snapshots/dolphin3-8b.graphite.json) |
| **10** | **`mistral-nemo:12b` (`Local GPU`)** | `46.2 tok/s` | `972` (`-228`) | `25 / 100` (FAIL) | `10.3` | **`0`** | Smooth flow and `0` em dashes, but failed Slop Gate (`"testament"` 2x, `"unyielding"`) and misdescribed Voice DNA as dictation. | [Essay](showcase/local_benchmark_v2/mistral_nemo_12b.md) · [Snapshot](showcase/snapshots/mistral-nemo-12b.graphite.json) |
| **11** | **`anthracite-org/magnum-v4-12b` (`Local GPU`)** | `45.3 tok/s` | `879` (`-321`) | `30 / 100` (FAIL) | `11.9` | **`0`** | Roleplay/fiction bias; weakest `12B` Local GPU for analytical non-fiction. | [Essay](showcase/local_benchmark_v2/anthracite_org_magnum_v4_12b_latest.md) · [Snapshot](showcase/snapshots/magnum-v4-12b.graphite.json) |
| **12** | **`qwen3.5-abliterated:4b-q4` (`Local GPU`)** | **`92.1 tok/s`** | `1,652` (`+452`) | `34 / 100` (FAIL) | `10.5` | `1` | Diagnostic run: blazing speed (`92.1 tok/s`), but fell into a **5x sentence repetition loop**. | [Essay](showcase/local_benchmark_v2/qwen3_5_abliterated_4b_q4.md) · [Snapshot](showcase/snapshots/qwen35-abliterated-4b.graphite.json) |
| **13** | **`glm4:9b` (`Local GPU`)** | `63.4 tok/s` | `1,128` (`-72`) | `42 / 100` (FAIL) | `12.5` | **`0`** | Fast `9B` Local GPU speed, but highest AI-slop score across all `13` Local GPU models (`"beacon"`, `"testament"` 3x, `"not just X, but Y"`) and skipped typewriters. | [Essay](showcase/local_benchmark_v2/glm4_9b.md) · [Snapshot](showcase/snapshots/glm4-9b.graphite.json) |

---

## 3. Practical Takeaways for RX 6700 XT (`12 GB` Local GPU)

- **Best Local GPU All-Rounders:** **`gemma4-heretic:12b-q4`** (`0 / 100` Slop Gate, zero hallucinations) and **`gemma4:12b`** (`53.3 tok/s`, zero hallucinations - powers **`graphite-guide:latest`**).
- **Best Fast `0`-Em-Dash Analytical Local Draft:** `qwen3.5:latest` (`54.5 tok/s`, `0` em dashes).
- **Hybrid Architect Mode Workflow:** Put a Cloud Frontier model (`Gemini Neon` / `Helium` / `Hydrogen` / `Carbon`) on **AI Chat Architect** or **Hostile Auditor** and run **`gemma4-heretic:12b-q4`** or **`gemma4:12b`** locally for drafting and Memory Bank absorption - all wired on one canvas!
- **Live Canvas Inspection:** All **`17` same-prompt `10`-node snapshots** are bundled inside **Writing Craft Academy -> Real Results** with one-click **Read Full Result** and **Load Canvas**.
