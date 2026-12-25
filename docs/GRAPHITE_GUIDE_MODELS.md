# Graphite Guide Models

This folder adds a guide-first fine-tune family for Graphite Studio. The existing `graphite-architect-*` and `graphite-ssp-*` models are left in place so you can A/B test.

## What is new

The current architect data is action-first: many replies announce a node and stop. The new guide corpus teaches a senior-editor pattern:

1. **Guide first:** name the craft point and the recommended next move in 1-3 sentences.
2. **Act minimally:** spawn/update the smallest useful nodes; use `append`/`prepend` so existing manuscript text is preserved.
3. **Route prose:** full essays/chapters/scenes go into `manuscriptStudio.manualDraft`, not the chat bubble.
4. **Critique specifically:** name the structural or line-level problem, explain the craft reason, then route the audit/fix.
5. **One useful question:** ask only when the direction is ambiguous; otherwise act and ask what to refine next.

The public-safe corpus is:

- `training/open_weights/graphite_guide_public_train.jsonl` — 562 examples: 512 guide/action/preserve/critique rows, 30 prose rows, 20 line-edit rows.
- `training/build_guide_dataset.py` — regenerates it from 64 guide/action seeds plus prose and editor seeds.
- `training/open_weights/Graphite_Guide_MultiSize_Colab.ipynb` — trains/exports `graphite-guide-4b`, `graphite-guide-8b`, and `graphite-guide-14b`, with an optional `graphite-ssp-guide-8b`.

The Colab notebook merges the guide corpus with a 120-row replay from `graphite_architect_public_train.jsonl` to reduce forgetting. The optional SSP guide mixes local `graphite_ssp_train.jsonl` with 180 guide rows. Keep the SSP file private.

## Colab

1. Open `training/open_weights/Graphite_Guide_MultiSize_Colab.ipynb` in Google Colab.
2. Attach a GPU runtime (A100/L4/T4; the notebook auto-tunes batch size and sequence length).
3. Upload `graphite_guide_public_train.jsonl` and, for the optional SSP guide, `graphite_ssp_train.jsonl` to:
   `/content/drive/MyDrive/Colab Notebooks/Graphite_Guide/`
4. Run cells 1-4. Cell 1 validates the JSONL, merges replay data, and writes `graphite_guide_train.jsonl`.
5. Each tier writes:
   - `lora_adapter/`
   - `gguf_export/<slug>-q4_k_m.gguf`
   - `gguf_export/Modelfile`
   - `status.json`
   - `guide_eval_<slug>.json`
6. The optional SSP guide writes `graphite-ssp-guide-8b` to the same folder.

The notebook's evaluation is heuristic, not a human judge. It checks chat length, question count, action JSON validity, known node types, update modes, and whether a drafting request produced a full-prose dump in the chat. Treat `CHECK` rows as prompts for manual review, not automatic failures.

## Import into Ollama

After downloading a tier's `gguf_export` folder:

```bash
ollama create graphite-guide:8b -f Modelfile
ollama create graphite-guide:14b -f Modelfile
ollama create graphite-ssp-guide:8b -f Modelfile
```

The 4B follows the same pattern with `graphite-guide:4b`.

## Use in Graphite Studio

Open **Engine -> Ollama Local -> Refresh**, then select the model in the Chat Architect node's model bar or the global engine settings.

- `graphite-guide:8b` — daily driver for Chat Architect, planning, critique, and node wiring.
- `graphite-guide:14b` — deep critique/long guidance when the 8B is too shallow.
- `graphite-guide:4b` — fast low-stakes chat; multi-node actions are less reliable.
- `graphite-ssp-guide:8b` — drafting/line editing with SSP voice plus guide behaviour.

The app adds a `GUIDE MODE` system-prompt block when the selected model name contains `guide`, reinforcing the same behaviour. The old model names still work without that block.

## A/B test

Run the same three prompts with the old and new models:

1. **Guide-only:** "Explain the Three-Clue Rule for a D&D session."
2. **Act and preserve:** "Append a closing paragraph to ms_essay_01 without erasing it."
3. **Critique:** "Why does this chapter feel generic? [paste a flat paragraph]"

Check:

- Does the reply explain the craft before/while acting?
- Is there one useful question, not a list?
- Is the action JSON valid and are the node fields concrete?
- Does it preserve existing text with `append`/`prepend`?
- Does it avoid dumping full prose in chat?
- Does the final manuscript quality hold?

Promote a new model only if it wins those checks and the prose quality does not regress. Keep the old GGUF/Modelfile so you can roll back.
