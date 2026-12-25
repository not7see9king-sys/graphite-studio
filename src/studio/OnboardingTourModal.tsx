import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Compass,
  Cpu,
  FolderKanban,
  Layers,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useStudioStore } from '@/store/useStudioStore';

export const ONBOARDING_STORAGE_KEY = 'graphite_onboarding_tour_v1_done';

export function hasCompletedOnboardingTour(): boolean {
  if (typeof localStorage === 'undefined') return true;
  try {
    return localStorage.getItem(ONBOARDING_STORAGE_KEY) === '1';
  } catch {
    return true;
  }
}

export function markOnboardingTourDone(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(ONBOARDING_STORAGE_KEY, '1');
  } catch {
    // Ignore storage quota issues
  }
}

interface TourStep {
  badge: string;
  title: string;
  summary: string;
  bullets: string[];
  tip: string;
  icon: typeof Compass;
}

const TOUR_STEPS: TourStep[] = [
  {
    badge: 'Step 1 of 6 - The Big Picture',
    title: 'A Visual Workbench That Flows Left to Right',
    summary:
      'Instead of burying notes, outlines, and drafts inside one endless scrolling box, Graphite Studio lays every part of your craft out as wired cards on a canvas.',
    bullets: [
      'Far Left (Context & Canon): World Setting, Character Cards, Research Locks, and reusable Memory Banks.',
      'Centre (Drafting & Chat): AI Chat Architect, Beat Sheets, and AI Synthesizer.',
      'Right (Audit & Output): Zero-AI Slop Gate, Hostile Auditor, Surgical Rewriter, and Manuscript Studio.',
    ],
    tip: 'Click "Queue Graph" in the top right at any time to run every wired node in order.',
    icon: Layers,
  },
  {
    badge: 'Step 2 of 6 - Fastest Way to Start',
    title: 'Pick a Preset or Drop Any File on the Canvas',
    summary:
      'You never need to wire a board from scratch unless you want to. Start from 33 ready-made pipelines or drop your existing manuscript straight onto the board.',
    bullets: [
      'Click "Presets (33)" for Fiction, Essays, Legal Audits, Invoices, Academic Papers, or a Live D&D DM Table.',
      'Drag and drop any .md, .docx, .txt, or .pdf file onto an empty canvas and Graphite asks whether to Audit, Edit, Review, or Expand it.',
      'Open "+ Nodes / Binder" on the left to drag project folders or files directly onto the canvas.',
    ],
    tip: 'Right-click anywhere on the canvas to add Sticky Notes, Favourite nodes, or jump to Command Palette (Ctrl+K).',
    icon: FolderKanban,
  },
  {
    badge: 'Step 3 of 6 - Zero Bloat by Default',
    title: 'Apprentice Mode vs Architect Mode (Per-Node LLMs)',
    summary:
      'Use the mode toggle in the top bar to match how much control you want on screen.',
    bullets: [
      'Apprentice Mode: Shows plain-English Craft Tips on every card and hides raw model knobs so you stay focused on writing.',
      'Architect Mode: Unlocks a per-node LLM selector on every AI node - run a Frontier model for Chat or Hostile Audit while a fast Local GPU model handles grunt work.',
      'Deterministic nodes (Slop Gate, Voice DNA, Spreadsheets, Timers, Invoices) always run locally at zero token cost.',
    ],
    tip: 'Click "Apprentice / Architect" in the top bar whenever you want to mix Frontier and Local models on one canvas.',
    icon: Sparkles,
  },
  {
    badge: 'Step 4 of 6 - Multi-Agent Canvas',
    title: 'Link Multiple AI Chat Windows Together',
    summary:
      'Add more than one "+ Chat" node to put different models, skills, or characters on the same board.',
    bullets: [
      'Every Chat Architect can use its own Provider, Model, Effort level, and Built-In Craft Skill.',
      'Wire one Chat window\'s output port to another Chat window\'s input port to unlock the Linked AI Chat Bar.',
      'Click "Relay 1x", "Converse 2x", or "Debate 4x" to let two models critique, brainstorm, or roleplay live on canvas.',
    ],
    tip: 'Every Chat Architect spawns a fresh wired Memory Bank so long sessions never lose continuity.',
    icon: Bot,
  },
  {
    badge: 'Step 5 of 6 - Anti-Slop & Human Voice',
    title: 'Zero-AI Slop Gate & Zen Focus Editor',
    summary:
      'Graphite treats AI as an assistant under strict editorial guardrails - never a replacement for your judgement.',
    bullets: [
      'Zero-AI Slop Gate runs 100% deterministic offline code to flag clichés, filter verbs, hedging, and flat rhythm.',
      'Open "Zen" on any Manuscript node for Craft X-Ray highlighting, Selection Polish, Read Aloud, and native .docx / PDF / .md export.',
      'Wrap favourite lines in [[LOCK]]...[[/LOCK]] so Surgical Rewriter can never overwrite your exact phrasing.',
    ],
    tip: 'Check "Studio -> Writing Craft Academy -> Real Results" to inspect live 10-node benchmark canvases from real models.',
    icon: ShieldCheck,
  },
  {
    badge: 'Step 6 of 6 - Offline, Local GPU, or Cloud',
    title: 'Choose Your Engine Whenever You Are Ready',
    summary:
      'Graphite Studio works 100% offline in Zero-AI Mode out of the box - no account or API key required.',
    bullets: [
      'Local GPU: Connect Ollama or llama-server (gemma4:12b and gemma4-heretic:12b-q4 lead our 12 GB GPU tests).',
      'Cloud & OAuth: Connect Nous Portal, OpenRouter, GitHub Models, Gemini, OpenAI-compatible APIs, or local CLIs.',
      'Replay this tour anytime under "Studio -> Quick Tour".',
    ],
    tip: 'Click "Engine Settings" below to pick a local model, or jump straight onto the canvas.',
    icon: Cpu,
  },
];

export function OnboardingTourModal() {
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const [stepIndex, setStepIndex] = useState(0);

  const step = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0];
  const Icon = step.icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  const finishAndClose = (nextModal: null | 'presets' | 'engine' = null) => {
    markOnboardingTourDone();
    setActiveModal(nextModal);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        finishAndClose(null);
      } else if (e.key === 'ArrowRight' && stepIndex < TOUR_STEPS.length - 1) {
        setStepIndex((i) => i + 1);
      } else if (e.key === 'ArrowLeft' && stepIndex > 0) {
        setStepIndex((i) => i - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Graphite Studio Quick Tour"
    >
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/70 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-sky-500/40 bg-sky-500/15 text-sky-300">
              <Icon className="h-4 w-4" />
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-400">
                {step.badge}
              </div>
              <h2 className="text-sm font-bold text-slate-100">{step.title}</h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => finishAndClose(null)}
              className="rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:bg-slate-700 hover:text-slate-100"
            >
              Skip Tour
            </button>
            <button
              type="button"
              onClick={() => finishAndClose(null)}
              aria-label="Close quick tour"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="space-y-4 px-5 py-5 text-xs leading-relaxed">
          <p className="text-[13px] text-slate-200">{step.summary}</p>

          <ul className="space-y-2">
            {step.bullets.map((item, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-slate-200"
              >
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-[11px] text-emerald-200">
            <strong className="font-semibold">Tip:</strong> {step.tip}
          </div>
        </div>

        {/* Footer & Progress Dots */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-slate-950/60 px-5 py-3">
          <div className="flex items-center gap-1.5">
            {TOUR_STEPS.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setStepIndex(idx)}
                aria-label={`Go to tour step ${idx + 1}`}
                className={`h-2 rounded-full transition-all ${
                  idx === stepIndex ? 'w-6 bg-sky-400' : 'w-2 bg-slate-700 hover:bg-slate-500'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
            )}

            {isLast ? (
              <>
                <button
                  type="button"
                  onClick={() => finishAndClose('engine')}
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/25"
                >
                  <Cpu className="h-3.5 w-3.5" />
                  Engine Settings
                </button>
                <button
                  type="button"
                  onClick={() => finishAndClose(null)}
                  className="inline-flex items-center gap-1 rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
                >
                  Start Writing
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.min(TOUR_STEPS.length - 1, i + 1))}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
              >
                Next
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
