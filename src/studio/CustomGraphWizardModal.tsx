import { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Cpu, ShieldCheck, Sparkles, Wand2, X } from 'lucide-react';
import { PROVIDER_DEFAULTS } from '@/engine/modelRouter';
import type { NodeTypeId, PortType, StudioEdge, StudioNode } from '@/engine/types';
import { BEAT_TEMPLATES } from '@/nodes/beatTemplates';
import { NODE_REGISTRY } from '@/nodes/registry';
import { useStudioStore } from '@/store/useStudioStore';

type StarterTier = 'zero-ai' | 'hybrid' | 'multi-model';
type FormatKind = 'fiction' | 'worldbuilding' | 'dnd' | 'comic' | 'nonfiction';

export function CustomGraphWizardModal() {
  const setNodes = useStudioStore((s) => s.setNodes);
  const setEdges = useStudioStore((s) => s.setEdges);
  const setMode = useStudioStore((s) => s.setMode);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const showToast = useStudioStore((s) => s.showToast);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [tier, setTier] = useState<StarterTier>('zero-ai');
  const [format, setFormat] = useState<FormatKind>('fiction');
  const [title, setTitle] = useState('Custom Writing Pipeline');
  const [beatTemplateId, setBeatTemplateId] = useState(BEAT_TEMPLATES[0].id);

  // Optional craft add-ons
  const [includeVoiceDna, setIncludeVoiceDna] = useState(true);
  const [includeBlacklist, setIncludeBlacklist] = useState(true);
  const [includeCharacter, setIncludeCharacter] = useState(true);
  const [includeTimeline, setIncludeTimeline] = useState(false);
  const [includeWebhook, setIncludeWebhook] = useState(false);

  const buildGraph = () => {
    const nodes: StudioNode[] = [];
    const edges: StudioEdge[] = [];

    const makeNode = (
      id: string,
      nodeType: NodeTypeId,
      nodeTitle: string,
      x: number,
      y: number,
      fieldOverrides: Record<string, string | number | boolean> = {},
      architectAuditOverride = false
    ): StudioNode => {
      const def = NODE_REGISTRY[nodeType];
      const n: StudioNode = {
        id,
        type: 'proseNode',
        position: { x, y },
        data: {
          nodeType,
          title: nodeTitle,
          fields: { ...def.defaultFields, ...fieldOverrides },
          status: 'idle',
        },
      };
      if (architectAuditOverride) {
        n.data.modelOverride = {
          enabled: true,
          provider: 'gemini',
          baseUrl: PROVIDER_DEFAULTS.gemini.baseUrl,
          model: PROVIDER_DEFAULTS.gemini.defaultModel,
          temperature: 0.25,
          apiKeyRef: PROVIDER_DEFAULTS.gemini.apiKeyRef,
        };
      }
      nodes.push(n);
      return n;
    };

    const wire = (
      source: string,
      sourceHandle: string,
      target: string,
      targetHandle: string,
      portType: PortType
    ) => {
      edges.push({
        id: `e_${source}_${sourceHandle}_${target}_${targetHandle}`,
        source,
        sourceHandle,
        target,
        targetHandle,
        data: { portType },
      });
    };

    const selectedTemplate = BEAT_TEMPLATES.find((b) => b.id === beatTemplateId) ?? BEAT_TEMPLATES[0];

    // Column 1: Context & Craft Inputs
    let leftY = 40;
    const canonIds: string[] = [];
    const voiceIds: string[] = [];
    const negativeIds: string[] = [];
    const beatIds: string[] = [];

    if (format === 'fiction' || format === 'worldbuilding' || format === 'dnd') {
      makeNode('world', 'worldSetting', 'World Setting', 40, leftY);
      canonIds.push('world');
      leftY += 300;
    } else if (format === 'nonfiction') {
      makeNode('research', 'researchFileLock', 'Primary Sources & Notes', 40, leftY);
      canonIds.push('research');
      leftY += 300;
    }

    if (includeCharacter && format !== 'nonfiction') {
      makeNode('char', 'deepCharacter', 'Lead Character', 40, leftY);
      canonIds.push('char');
      leftY += 300;
    }

    if (includeTimeline) {
      makeNode('timeline', 'timelineState', 'Continuity & State Delta', 40, leftY);
      canonIds.push('timeline');
      leftY += 300;
    }

    if (includeVoiceDna) {
      makeNode('voice', 'voiceDna', 'Voice DNA Anchor', 40, leftY, {
        sample: 'Dusk emptied the canal bed. Rust flaked off under her palms. The gear did not turn.',
      });
      voiceIds.push('voice');
      leftY += 300;
    }

    if (includeBlacklist) {
      makeNode('blacklist', 'antiSlopBlacklist', 'Anti-Slop Blacklist', 40, leftY);
      negativeIds.push('blacklist');
      leftY += 260;
    }

    if (format === 'dnd') {
      makeNode('dnd', 'dndEncounter', 'Three-Clue Encounter', 40, leftY);
      beatIds.push('dnd');
    } else if (format === 'comic') {
      makeNode('comic', 'comicPageGuide', 'Comic Page & Panel Guide', 40, leftY);
      beatIds.push('comic');
    } else {
      makeNode('beats', 'beatSheet', `${selectedTemplate.name}`, 40, leftY, {
        templateName: selectedTemplate.name,
        beats: selectedTemplate.beats,
      });
      beatIds.push('beats');
    }

    // Execution pipeline based on starter tier
    if (tier === 'zero-ai') {
      makeNode('synth', 'aiSynthesizer', 'Offline Drafting Desk', 460, 260, {
        offlineManualDraft:
          'Write your scene here or click Open Zen Editor. Run Queue Graph to test it through the Zero-AI Slop Gate.',
      });
      for (const id of canonIds) wire(id, 'out-canon', 'synth', 'in-canon', 'CANON');
      for (const id of voiceIds) wire(id, 'out-voice', 'synth', 'in-voice', 'VOICE');
      for (const id of negativeIds) wire(id, 'out-negative', 'synth', 'in-negative', 'NEGATIVE');
      for (const id of beatIds) wire(id, 'out-beat', 'synth', 'in-beat', 'BEAT');

      makeNode('gate', 'slopGate', 'Zero-AI Slop Gate', 860, 260, { threshold: 25 });
      wire('synth', 'out-prose', 'gate', 'in-prose', 'PROSE');
      for (const id of negativeIds) wire(id, 'out-negative', 'gate', 'in-negative', 'NEGATIVE');
      if (voiceIds[0]) wire(voiceIds[0], 'out-voice', 'gate', 'in-voice', 'VOICE');

      makeNode('ms', 'manuscriptStudio', title || 'Manuscript Studio', 1260, 260, { title });
      wire('gate', 'out-prose', 'ms', 'in-prose', 'PROSE');

      if (includeWebhook) {
        makeNode('hook', 'universalWebhook', 'Webhook Output Bridge', 1640, 260);
        wire('ms', 'out-payload', 'hook', 'in-payload', 'PAYLOAD');
      }
      setMode('apprentice');
    } else if (tier === 'hybrid') {
      makeNode('synth', 'aiSynthesizer', 'Draft Synthesizer', 460, 260);
      for (const id of canonIds) wire(id, 'out-canon', 'synth', 'in-canon', 'CANON');
      for (const id of voiceIds) wire(id, 'out-voice', 'synth', 'in-voice', 'VOICE');
      for (const id of negativeIds) wire(id, 'out-negative', 'synth', 'in-negative', 'NEGATIVE');
      for (const id of beatIds) wire(id, 'out-beat', 'synth', 'in-beat', 'BEAT');

      makeNode('gate', 'slopGate', 'Zero-AI Slop Gate', 860, 260, { threshold: 25 });
      wire('synth', 'out-prose', 'gate', 'in-prose', 'PROSE');
      for (const id of negativeIds) wire(id, 'out-negative', 'gate', 'in-negative', 'NEGATIVE');
      if (voiceIds[0]) wire(voiceIds[0], 'out-voice', 'gate', 'in-voice', 'VOICE');

      makeNode('rewrite', 'surgicalRewriter', 'Surgical Rewriter', 1260, 260);
      wire('synth', 'out-prose', 'rewrite', 'in-prose', 'PROSE');
      wire('gate', 'out-audit', 'rewrite', 'in-audit', 'AUDIT');
      for (const id of voiceIds) wire(id, 'out-voice', 'rewrite', 'in-voice', 'VOICE');

      makeNode('ms', 'manuscriptStudio', title || 'Manuscript Studio', 1660, 260, { title });
      wire('rewrite', 'out-prose', 'ms', 'in-prose', 'PROSE');

      if (includeWebhook) {
        makeNode('hook', 'universalWebhook', 'Webhook Output Bridge', 2040, 260);
        wire('ms', 'out-payload', 'hook', 'in-payload', 'PAYLOAD');
      }
      setMode('apprentice');
    } else {
      // Multi-Model AI Architect Pipeline: Drafter -> Slop Gate + Separate-Model Hostile Auditor -> Surgical Rewriter -> Manuscript
      makeNode('synth', 'aiSynthesizer', 'Primary Drafter (Model A)', 460, 260);
      for (const id of canonIds) wire(id, 'out-canon', 'synth', 'in-canon', 'CANON');
      for (const id of voiceIds) wire(id, 'out-voice', 'synth', 'in-voice', 'VOICE');
      for (const id of negativeIds) wire(id, 'out-negative', 'synth', 'in-negative', 'NEGATIVE');
      for (const id of beatIds) wire(id, 'out-beat', 'synth', 'in-beat', 'BEAT');

      makeNode('gate', 'slopGate', 'Zero-AI Slop Gate', 860, 120, { threshold: 20 });
      wire('synth', 'out-prose', 'gate', 'in-prose', 'PROSE');
      for (const id of negativeIds) wire(id, 'out-negative', 'gate', 'in-negative', 'NEGATIVE');
      if (voiceIds[0]) wire(voiceIds[0], 'out-voice', 'gate', 'in-voice', 'VOICE');

      makeNode('auditor', 'hostileAuditor', 'Hostile Auditor (Model B)', 860, 440, {}, true);
      wire('synth', 'out-prose', 'auditor', 'in-prose', 'PROSE');
      for (const id of canonIds) wire(id, 'out-canon', 'auditor', 'in-canon', 'CANON');
      for (const id of voiceIds) wire(id, 'out-voice', 'auditor', 'in-voice', 'VOICE');

      makeNode('rewrite', 'surgicalRewriter', 'Surgical Rewriter', 1280, 260);
      wire('synth', 'out-prose', 'rewrite', 'in-prose', 'PROSE');
      wire('gate', 'out-audit', 'rewrite', 'in-audit', 'AUDIT');
      wire('auditor', 'out-audit', 'rewrite', 'in-audit', 'AUDIT');
      for (const id of voiceIds) wire(id, 'out-voice', 'rewrite', 'in-voice', 'VOICE');

      makeNode('ms', 'manuscriptStudio', title || 'Manuscript Studio', 1680, 260, { title });
      wire('rewrite', 'out-prose', 'ms', 'in-prose', 'PROSE');

      if (includeWebhook) {
        makeNode('hook', 'universalWebhook', 'Webhook Output Bridge', 2060, 260);
        wire('ms', 'out-payload', 'hook', 'in-payload', 'PAYLOAD');
      }
      setMode('architect');
    }

    useStudioStore.setState({ projectTitle: title || 'Custom Graph', activePresetId: null });
    setNodes(nodes);
    setEdges(edges);
    setActiveModal(null);
    showToast(`Built custom ${tier} graph (${nodes.length} nodes, ${edges.length} wires).`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Wand2 className="h-5 w-5 text-indigo-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-100">Custom Graph Starter Wizard</h2>
              <p className="text-xs text-slate-400">Step {step} of 3 - Generate a clean, pre-wired pipeline</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="Close wizard"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Stepper Bar */}
        <div className="grid grid-cols-3 border-b border-slate-800 bg-slate-950/60 text-center text-xs font-medium">
          {[
            { num: 1, label: '1. Engine Tier' },
            { num: 2, label: '2. Format & Craft' },
            { num: 3, label: '3. Name & Build' },
          ].map((s) => (
            <div
              key={s.num}
              className={`py-2.5 ${
                step === s.num
                  ? 'border-b-2 border-indigo-400 text-indigo-300'
                  : step > s.num
                  ? 'text-emerald-400'
                  : 'text-slate-500'
              }`}
            >
              {s.label}
            </div>
          ))}
        </div>

        {/* Body */}
        <div className="space-y-4 p-6">
          {step === 1 && (
            <div className="space-y-3">
              <p className="text-xs text-slate-400">Choose how much automation your pipeline should use:</p>

              {[
                {
                  id: 'zero-ai' as const,
                  title: 'Zero-AI Manual Studio',
                  badge: '100% Local Offline',
                  icon: ShieldCheck,
                  desc: 'Human drafting desk wired into the deterministic Zero-AI Slop Gate and Manuscript Studio. No AI keys required.',
                },
                {
                  id: 'hybrid' as const,
                  title: 'Hybrid Craft Assist',
                  badge: 'Balanced',
                  icon: Sparkles,
                  desc: 'Canon + Voice DNA + Beats feed a single Drafter, checked by the Zero-AI Slop Gate and refined by a Surgical Rewriter.',
                },
                {
                  id: 'multi-model' as const,
                  title: 'Multi-Model AI Pipeline (Architect)',
                  badge: 'Anti-Slop Pro',
                  icon: Cpu,
                  desc: 'Draft with Model A, audit with BOTH Zero-AI Slop Gate and a separate-model Hostile Auditor (Model B), then surgically rewrite.',
                },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = tier === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTier(opt.id)}
                    className={`flex w-full items-start gap-3.5 rounded-xl border p-4 text-left transition-colors ${
                      active
                        ? 'border-indigo-400 bg-indigo-500/15'
                        : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                    }`}
                  >
                    <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${active ? 'text-indigo-300' : 'text-slate-400'}`} />
                    <div className="flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-100">{opt.title}</span>
                        <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-300">
                          {opt.badge}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">{opt.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Primary Format
                </label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {[
                    { id: 'fiction' as const, label: 'Fiction Scene' },
                    { id: 'worldbuilding' as const, label: 'Worldbuilding' },
                    { id: 'dnd' as const, label: 'D&D / TTRPG' },
                    { id: 'comic' as const, label: 'Comic Issue' },
                    { id: 'nonfiction' as const, label: 'Non-Fiction / Essay' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setFormat(item.id)}
                      className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                        format === item.id
                          ? 'border-sky-400 bg-sky-500/15 text-sky-200'
                          : 'border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Craft &amp; Guardrail Nodes
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[
                    { label: 'Voice DNA (Few-Shot Rhythm Anchor)', checked: includeVoiceDna, set: setIncludeVoiceDna },
                    { label: 'Anti-Slop Blacklist Guardrail', checked: includeBlacklist, set: setIncludeBlacklist },
                    { label: 'Deep Character Sheet', checked: includeCharacter, set: setIncludeCharacter },
                    { label: 'Timeline & Continuity State', checked: includeTimeline, set: setIncludeTimeline },
                    { label: 'Universal Webhook Bridge (ComfyUI/Discord)', checked: includeWebhook, set: setIncludeWebhook },
                  ].map((mod) => (
                    <label
                      key={mod.label}
                      className="flex items-center gap-2.5 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2.5 text-xs text-slate-200"
                    >
                      <input
                        type="checkbox"
                        checked={mod.checked}
                        onChange={(e) => mod.set(e.target.checked)}
                        className="rounded border-slate-700 bg-slate-900 text-sky-500"
                      />
                      <span>{mod.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">Pipeline Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </div>

              {format !== 'dnd' && format !== 'comic' && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Starting Beat Structure
                  </label>
                  <select
                    value={beatTemplateId}
                    onChange={(e) => setBeatTemplateId(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100"
                  >
                    {BEAT_TEMPLATES.map((t) => (
                      <option key={t.id} value={t.id}>
                        [{t.category}] {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 text-xs text-slate-300">
                <div className="mb-2 flex items-center gap-1.5 font-semibold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  Ready to Wire
                </div>
                <ul className="space-y-1 text-slate-400">
                  <li>- Engine Tier: <span className="text-slate-200">{tier}</span></li>
                  <li>- Format: <span className="text-slate-200">{format}</span></li>
                  <li>- Mode: <span className="text-slate-200">{tier === 'multi-model' ? 'Architect (Dual-Model Override Enabled)' : 'Apprentice'}</span></li>
                  <li>- Guardrails: {[includeVoiceDna && 'Voice DNA', includeBlacklist && 'Blacklist', 'Zero-AI Slop Gate'].filter(Boolean).join(', ')}</li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/60 px-6 py-3.5">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : s))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-40"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s < 3 ? ((s + 1) as 1 | 2 | 3) : s))}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-400"
            >
              Next
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={buildGraph}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
            >
              <Wand2 className="h-3.5 w-3.5" />
              Build Graph
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
