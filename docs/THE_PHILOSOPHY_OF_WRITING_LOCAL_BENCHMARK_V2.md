# Local 12 GB GPU Benchmark v2: *The Philosophy of Writing*

Head-to-head local evaluation of `6` diverse `8B-12B` models running **`100% GPU`** on an **AMD RX 6700 XT (`12 GB` VRAM)** using the exact user prompt:

> *"I want you to draft an article titled The Philosophy of Writing. It should be a compare and contrast through the ages from the stone tablet too the glass tablet. The end of the article should focus on Graphite studio and how it solves all the stone age problems of writing. the word count ahould be around 1200 words."*

Every output was scored deterministically through Graphite Studio's real **Zero-AI Slop Gate** (`threshold <= 20`, custom cliché blacklist) and **Craft Diagnostics** engine (`num_ctx = 4096`, `temperature = 0.65`, `think = false`).

---

## 1. Head-to-Head Results Table (`100% GPU` Verified)

| Rank | Model | GPU Fit | Speed | Words (Target `1,200`) | Slop Gate Score | FK Grade | Em Dashes | Honest Craft Verdict | Saved Essay |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| **1** | **`gemma4:12b`** | `100% GPU` | **`53.3 tok/s`** | `1,342` (`+142`) | `17 / 100` (PASS, `2` flags) | `9.8` | `10` | **Best overall local model.** Sharp thesis (*"The act of recording a thought is an act of physical resistance"*), zero hallucinations, accurately maps Graphite Studio's real nodes onto historical writing tools. | [gemma4_12b.md](showcase/local_benchmark_v2/gemma4_12b.md) |
| **2** | **`gemma3-abliterated:12b-q4`** | `100% GPU` | `39.1 tok/s` | **`1,156`** (`-44`) | **`6 / 100`** (PASS, `2` flags) | `11.0` | `21` | Closest word count to `1,200` and very low slop, but had minor Q4 abliteration token glitches (`wasn',`, `didn'`, `Host Hostile Auditor`) needing a quick Zen Editor pass. | [gemma3_abliterated_12b_q4.md](showcase/local_benchmark_v2/gemma3_abliterated_12b_q4.md) |
| **3** | **`wayfarer2:12b-q4`** | `100% GPU` | `44.9 tok/s` | `938` (`-262`) | **`5 / 100`** (PASS, `1` flag) | `13.8` | `4` | Cleanest prose without glitches and accurate Graphite Studio feature coverage, though shorter (`938w`) and slightly formal/brochure-toned at the close. | [wayfarer2_12b_q4.md](showcase/local_benchmark_v2/wayfarer2_12b_q4.md) |
| **4** | **`granite4.2-abliterated:8b-q5`** | `100% GPU` | `51.9 tok/s` | `1,478` (`+278`) | **`5 / 100`** (PASS, `1` flag) | `7.8` | `23` | Strong tactile historical opening (*"Writing began not with thought, but with touch"*), but **hallucinated non-existent Graphite Studio features** (fingertip micro-vibrations, 5-word reason tags) and truncated mid-sentence at the token cap. | [granite4_2_abliterated_8b_q5.md](showcase/local_benchmark_v2/granite4_2_abliterated_8b_q5.md) |
| **5** | **`dolphin3:8b`** | `100% GPU` | **`66.2 tok/s`** | `1,070` (`-130`) | `25 / 100` (BORDERLINE, `7` flags) | `11.6` | `0` | Fastest model on the card (`66.2 tok/s`) with `0` em dashes, but fell into textbook AI clichés (`"In an era where..."`, `"In conclusion..."`). | [dolphin3_8b.md](showcase/local_benchmark_v2/dolphin3_8b.md) |
| **6** | **`anthracite-org/magnum-v4-12b`** | `100% GPU` | `45.3 tok/s` | `879` (`-321`) | `30 / 100` (FAIL, `7` flags) | `11.9` | `0` | Good for roleplay/creative dialogue, weakest on analytical non-fiction (failed Slop Gate with `"testament to"` and repeated generic transitions). | [anthracite_org_magnum_v4_12b_latest.md](showcase/local_benchmark_v2/anthracite_org_magnum_v4_12b_latest.md) |

## 2. Practical Takeaways for RX 6700 XT (`12 GB` VRAM)

- **Best Local All-Rounder & Socratic Guide Base:** `gemma4:12b` (`53.3 tok/s`, `100% GPU`, zero hallucinations, accurate instruction adherence) - used to build **`graphite-guide:latest`** right now!
- **Best Uncensored Creative / Noir Fiction Drafter:** `gemma3-abliterated:12b-q4` or `wayfarer2:12b-q4` (run through Graphite's Zen Editor `Clean Format` + `Em-Dash -> Hyphen` pass).
- **Best Ultra-Fast Draft / Brainstorming Speed:** `dolphin3:8b` (`66.2 tok/s`), paired with Graphite's **Zero-AI Slop Gate** to strip its `"In conclusion"` / `"In an era where"` habits.
