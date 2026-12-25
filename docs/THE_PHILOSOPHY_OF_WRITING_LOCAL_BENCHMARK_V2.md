# *The Philosophy of Writing* Benchmark v2 - Frontier & Local 12 GB GPU Results

Head-to-head evaluation across **`4` Cloud Frontier** models (`Gemini Neon`, `Gemini Helium`, `Gemini Hydrogen`, `Gemini Carbon`) and **`12` local `4B-14B` models** running **`100% GPU`** on an **AMD RX 6700 XT (`12 GB` VRAM)** using the exact user prompt:

> *"I want you to draft an article titled The Philosophy of Writing. It should be a compare and contrast through the ages from the stone tablet too the glass tablet. The end of the article should focus on Graphite studio and how it solves all the stone age problems of writing. the word count ahould be around 1200 words."*

Every output was scored deterministically through Graphite Studio's **Zero-AI Slop Gate** (`threshold <= 20`, custom cliché blacklist) and **Craft Diagnostics** engine (`num_ctx = 4096`, `temperature = 0.65`, `think = false` for local runs), and packaged into a complete **`10`-node `.graphite.json` Studio canvas snapshot** loadable directly inside **Writing Craft Academy -> Real Results**.

---

## 1. Cloud Frontier Baselines (`0-9 / 100` Slop Gate)

| Model | Words (Target `1,200`) | Slop Gate Score | FK Grade | Em Dashes | Honest Craft Verdict | Essay & Live 10-Node Snapshot |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| **`Gemini Neon`** | `1,239` (`+39`) | **`0 / 100` (PASS)** | `9.2` | `0` | Publication-ready benchmark: full 6-era material arc (`40 kg` limestone vs `200 g` glass), crisp South African register, subtle earned close. | [gemini-neon.json](../src/studio/showcases/gemini-neon.json) |
| **`Gemini Helium`** | `1,214` (`+14`) | **`0 / 100` (PASS)** | `10.9` | `0` | Publication-ready co-leader: sharpest pocket-paradox framing, grounded graphite mineral metaphor, accurate mapping of every Studio node. | [gemini_helium.md](showcase/frontier/gemini_helium.md) · [gemini-helium.graphite.json](showcase/snapshots/gemini-helium.graphite.json) |
| **`Gemini Hydrogen`** | **`1,192`** (`-8`) | **`0 / 100` (PASS)** | `10.6` | `0` | Publication-ready co-leader: closest word count (`-8w`), crisp Sumerian/Gutenberg/scissors pacing, unhyped mapping of all 9 core Studio nodes. | [gemini_hydrogen.md](showcase/frontier/gemini_hydrogen.md) · [gemini-hydrogen.graphite.json](showcase/snapshots/gemini-hydrogen.graphite.json) |
| **`Gemini Carbon`** | `1,211` (`+11`) | `9 / 100` (PASS) | `10.5` | `0` | Most historically concrete draft (Uruk diorite, Mainz quoins, Remington typebars) and strongest closing line; tripped `1` custom blacklist word (`"sovereign"` in literal historical use). | [gemini_carbon.md](showcase/frontier/gemini_carbon.md) · [gemini-carbon.graphite.json](showcase/snapshots/gemini-carbon.graphite.json) |

---

## 2. Local `12 GB` GPU Head-to-Head (`100% GPU` at `4K` Context)

| Rank | Model | Speed | Words (Target `1,200`) | Slop Gate Score | FK Grade | Em Dashes | Honest Craft Verdict | Essay & 10-Node Snapshot |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| **1** | **`gemma4:12b`** | **`53.3 tok/s`** | `1,342` (`+142`) | `17 / 100` (PASS) | `9.8` | `10` | **Best overall local model.** Sharp thesis (*"The act of recording a thought is an act of physical resistance"*), zero hallucinations, accurate Studio node mapping. | [Essay](showcase/local_benchmark_v2/gemma4_12b.md) · [Snapshot](showcase/snapshots/gemma4-12b.graphite.json) |
| **2** | **`gemma3-abliterated:12b-q4`** | `39.1 tok/s` | **`1,156`** (`-44`) | **`6 / 100`** (PASS) | `11.0` | `21` | Closest word count to `1,200` and very low slop, with minor Q4 abliteration token glitches (`wasn',`, `didn'`, `Host Hostile Auditor`) easily fixed in Zen Editor. | [Essay](showcase/local_benchmark_v2/gemma3_abliterated_12b_q4.md) · [Snapshot](showcase/snapshots/gemma3-abliterated-12b.graphite.json) |
| **3** | **`qwen3.5:latest`** (`9B`) | **`54.5 tok/s`** | `1,581` (`+381`) | `17 / 100` (PASS) | `9.6` | **`0`** | Strong tactile prose (*"Writing begins with friction"*) and `0` em dashes, though verbose (`+381w`) and briefly misdescribed Voice DNA as an audio signature. | [Essay](showcase/local_benchmark_v2/qwen3_5_latest.md) · [Snapshot](showcase/snapshots/qwen35-latest.graphite.json) |
| **4** | **`wayfarer2:12b-q4`** | `44.9 tok/s` | `938` (`-262`) | **`5 / 100`** (PASS) | `13.8` | `4` | Cleanest raw 12B prose with zero token glitches and accurate feature mapping, though shorter (`938w`) and denser/brochure-toned at the close. | [Essay](showcase/local_benchmark_v2/wayfarer2_12b_q4.md) · [Snapshot](showcase/snapshots/wayfarer2-12b.graphite.json) |
| **5** | **`huihui_ai/qwen3-abliterated:14b`** | `37.7 tok/s` | `1,103` (`-97`) | `22 / 100` (FAIL) | `10.6` | `5` | Proved **`14B` Q4 fits `100% GPU` at `4K` context** (`37.7 tok/s`), landing near target length, but missed the `<= 20` Slop Gate on repeated antitheses and `"testament"`. | [Essay](showcase/local_benchmark_v2/huihui_ai_qwen3_abliterated_14b.md) · [Snapshot](showcase/snapshots/qwen3-abliterated-14b.graphite.json) |
| **6** | **`granite4.2-abliterated:8b-q5`** | `51.9 tok/s` | `1,478` (`+278`) | `14 / 100` (PASS w/ notes) | `7.8` | `23` | Strong tactile historical opening, but **hallucinated non-existent Studio features** (fingertip micro-vibrations, 5-word reason tags) and truncated mid-sentence. | [Essay](showcase/local_benchmark_v2/granite4_2_abliterated_8b_q5.md) · [Snapshot](showcase/snapshots/granite42-abliterated-8b.graphite.json) |
| **7** | **`dolphin3:8b`** | **`66.2 tok/s`** | `1,070` (`-130`) | `25 / 100` (FAIL) | `11.6` | **`0`** | Fastest `8B` on the card (`66.2 tok/s`) with `0` em dashes, but tripped Slop Gate with `"In an era where..."` and `"In conclusion..."`. | [Essay](showcase/local_benchmark_v2/dolphin3_8b.md) · [Snapshot](showcase/snapshots/dolphin3-8b.graphite.json) |
| **8** | **`anthracite-org/magnum-v4-12b`** | `45.3 tok/s` | `879` (`-321`) | `30 / 100` (FAIL) | `11.9` | **`0`** | Built for fiction/roleplay dialogue; weakest `12B` for analytical non-fiction (short, `"testament to"` padding). | [Essay](showcase/local_benchmark_v2/anthracite_org_magnum_v4_12b_latest.md) · [Snapshot](showcase/snapshots/magnum-v4-12b.graphite.json) |
| **9** | **`qwen3.5-abliterated:4b-q4`** | **`92.1 tok/s`** | `1,652` (`+452`) | `34 / 100` (FAIL) | `10.5` | `1` | Blazing speed (`92.1 tok/s`), but fell into a **5x sentence repetition loop** - great diagnostic example of why deterministic Slop Gate telemetry catches small-model collapse. | [Essay](showcase/local_benchmark_v2/qwen3_5_abliterated_4b_q4.md) · [Snapshot](showcase/snapshots/qwen35-abliterated-4b.graphite.json) |
| **10** | **`llama3.1:8b`** | **`68.5 tok/s`** | `983` (`-217`) | `14 / 100` (PASS*) | `14.8` | **`0`** | Fastest `8B` on the card (`68.5 tok/s`) with `0` em dashes, but wrote a bullet-list school essay and hallucinated Voice DNA as dictation and Hostile Auditor as a security lock. | [Essay](showcase/local_benchmark_v2/llama3_1_8b.md) · [Snapshot](showcase/snapshots/llama31-8b.graphite.json) |
| **11** | **`mistral-nemo:12b`** | `46.2 tok/s` | `972` (`-228`) | `25 / 100` (FAIL) | `10.3` | **`0`** | Smooth flow and `0` em dashes, but failed Slop Gate (`"testament"` 2x, `"unyielding"`) and misdescribed Voice DNA as voice dictation. | [Essay](showcase/local_benchmark_v2/mistral_nemo_12b.md) · [Snapshot](showcase/snapshots/mistral-nemo-12b.graphite.json) |
| **12** | **`glm4:9b`** | `63.4 tok/s` | `1,128` (`-72`) | `42 / 100` (FAIL) | `12.5` | **`0`** | Fast `9B` speed and close length, but highest AI-slop score across all `12` local models (`"beacon"`, `"testament"` 3x, `"not just X, but Y"`) and skipped typewriters completely. | [Essay](showcase/local_benchmark_v2/glm4_9b.md) · [Snapshot](showcase/snapshots/glm4-9b.graphite.json) |

---

## 3. Practical Takeaways for RX 6700 XT (`12 GB` VRAM)

- **Best Local All-Rounder & Socratic Guide Base:** `gemma4:12b` (`53.3 tok/s`, `100% GPU`, zero hallucinations) - powers **`graphite-guide:latest`**.
- **Best Uncensored Creative / Noir Fiction Drafter:** `gemma3-abliterated:12b-q4` (`6 / 100` Slop) or `wayfarer2:12b-q4` (`5 / 100` Slop, zero token glitches).
- **Fastest Zero-Em-Dash Analytical Local Draft:** `qwen3.5:latest` (`54.5 tok/s`, `0` em dashes).
- **`14B` Context Discovery:** Locking `num_ctx = 4096` lets `huihui_ai/qwen3-abliterated:14b` stay `100% GPU` at `37.7 tok/s` on a `12 GB` card (vs `0.78 tok/s` when `8K` context spills `10%` to CPU).
- **Live Canvas Inspection:** All **`20` valid `10`-node snapshots** (combining these `15` new runs with `Gemini Neon`, `gemma4-heretic:12b-q4`, `graphite-architect:8b`, `graphite-architect:4b`, and `graphite-ssp:8b`) are bundled inside **Writing Craft Academy -> Real Results** with one-click **Read Full Result** and **Load Canvas**.
