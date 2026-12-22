# Graphite Studio - Node, Plugin, Theme & Style Authoring Guide

Graphite supports two ways to build Nodes, Plugins, Themes, and Studio Styles: **The Hard Way (Manual SDK)** for full engineering control, and **The AI Way** for generating valid, security-checked packages in under 60 seconds.

---

## Track 1: The Hard Way (Manual SDK)

### A. Creating a Portable Theme or Studio Style Package (`.json`)
1. Open `Studio -> Themes & Studio Styles`, use the Spectrum Generator or Style/Connector Tuner, and click **Save**.
2. Open `Studio -> Marketplace & Plugins -> Create & Share` and click **Export Active Theme Package** or **Export Active Style Package**.
3. The resulting `.json` schema looks like:
   ```json
   {
     "format": "graphite-marketplace-package",
     "version": 1,
     "kind": "style",
     "payload": {
       "id": "my-metallic-pulse",
       "name": "Metallic Pulse",
       "recommendedMode": "dark",
       "builtIn": false,
       "description": "Brushed titanium cards with active border pulse and plasma packets.",
       "tokens": {
         "fontFamily": "geometric",
         "customFontName": "IBM Plex Sans",
         "surfaceFinish": "metallic",
         "fontScale": 1,
         "cardRadiusPx": 12,
         "buttonShape": "rounded",
         "borderWidthPx": 1.5,
         "cardShadow": "neon",
         "nodeUnderGlow": 70,
         "activeBorderPulse": true,
         "wireWidthPx": 2.6,
         "wireIdlePattern": "glow",
         "wireActivePattern": "packets",
         "wireIdleGlow": 50,
         "wireActiveGlow": 100,
         "packetSpeed": "fast",
         "compactDensity": false
       }
     }
   }
   ```

### B. Creating a Sandboxed Declarative Custom Node Plugin (`.json`)
Every community node must be declarative (zero arbitrary `eval`, zero raw DOM/secret access) and declare its exact capability scope:
```json
{
  "id": "clause-risk-scorer",
  "label": "Contract Liability Scorer",
  "author": "Your Name",
  "version": "1.0.0",
  "category": "execution",
  "accent": "orange",
  "description": "Scores uncapped indemnity and auto-renewal clauses.",
  "capabilities": ["read-inputs", "llm-prompt"],
  "inputs": [{ "id": "in-prose", "label": "Contract", "type": "PROSE" }],
  "outputs": [{ "id": "out-audit", "label": "Risk Report", "type": "AUDIT" }],
  "fields": [
    { "key": "jurisdiction", "label": "Jurisdiction", "kind": "text", "defaultValue": "Delaware / US" }
  ],
  "mode": "llm-prompt",
  "template": "Audit this contract under {{FIELD:jurisdiction}} law for uncapped indemnity, IP assignment traps, and auto-renewal windows:\n\n{{INPUT}}"
}
```

### C. Creating a First-Class Built-In TypeScript Node (Core PR)
1. Add the `NodeTypeId` union member in `src/engine/types.ts` and `src/presets/schema.ts`.
2. Register the node definition (inputs, outputs, typed ports, fields, craftTip) in `src/nodes/registry.ts`.
3. Implement its execution handler in `src/engine/dagRunner.ts` (support deterministic Zero-AI fallback whenever possible).
4. Add unit tests in `tests/` and run `npm run typecheck && npm test`.

---

## Track 2: The AI Way (60-Second Generator Prompt)

Paste the following prompt into **Antigravity**, **Claude Code**, **Hermes Agent**, or **ChatGPT** along with a one-sentence description of what you want:

```text
Generate a valid Graphite Studio package JSON for: [DESCRIBE YOUR NODE, THEME, OR STYLE HERE].

Rules:
1. Follow the exact schema in docs/PLUGIN_AND_NODE_GUIDE.md (DeclarativeCustomNodeSpec, ThemePreset, or StudioStylePreset).
2. Use ONLY valid Graphite port types: CANON, VOICE, NEGATIVE, BEAT, PROSE, AUDIT, PAYLOAD.
3. NEVER include executable JS, eval(), <script>, fetch(), localStorage, document.cookie, or shell commands (Graphite's static security scanner rejects them automatically).
4. Include a concise, concrete craftTip with zero filler prose.
5. Output ONLY valid JSON ready to import via Studio -> Marketplace -> Import .json Package.
```

---

## Security Review & Marketplace Payouts

### Mandatory Malicious-Activity Screening
Every uploaded or imported package MUST pass two gates before appearing on the public Marketplace:
1. **Automated Static Security Gate (`scanPluginPackageForThreats`):** Blocks `eval`/`Function`, `<script>`/event-handler XSS, `localStorage`/`document.cookie`/secret-file theft, shell commands (`child_process`, `curl | sh`), prototype pollution (`__proto__`), and raw network exfiltration.
2. **Sandbox & Capability Enforcement:** Community nodes run strictly as declarative prompt/template pipelines (or capability-scoped WASM in v1.1) and never receive direct access to OS secrets, the filesystem outside the active project, or arbitrary shell execution. Paid/featured code plugins require manual human review before publication.

### How Creators List a Product & Get Paid (`sudobot.work/graphite`)
1. Build and locally test your Theme, Style, Preset Pack, or Custom Node JSON.
2. Sign in at `https://sudobot.work/graphite` (or `Studio -> Sign In / Upgrade`).
3. Complete 2-minute **Stripe Connect Express** payout onboarding (`POST /api/creators/onboard`) to link your bank account.
4. Submit your package, set a Free or One-Time price (e.g. \$5-\$29), pass the automated security scan, and publish.
5. Stripe Checkout collects payment from buyers and routes your creator share directly to your connected bank account via Stripe Connect Transfers.
