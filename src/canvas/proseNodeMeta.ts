// Static presentation metadata + pure URL helper for prose node cards.
// Moved verbatim from ProseNodeCard.tsx (split pass, 2026-12-29).
import type { GraphNodeData, PortType } from '@/engine/types';

export const ACCENT_STYLES: Record<
  string,
  { border: string; headerBg: string; badge: string; dot: string; glow: string }
> = {
  emerald: {
    border: 'border-emerald-500/55 hover:border-emerald-400/80',
    headerBg: 'bg-gradient-to-r from-emerald-950/90 via-slate-900/90 to-emerald-950/65',
    badge: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/40',
    dot: 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.85)]',
    glow: 'shadow-[0_18px_44px_rgba(0,0,0,0.62),0_0_24px_rgba(16,185,129,0.12)]',
  },
  purple: {
    border: 'border-purple-500/55 hover:border-purple-400/80',
    headerBg: 'bg-gradient-to-r from-purple-950/90 via-slate-900/90 to-purple-950/65',
    badge: 'text-purple-300 bg-purple-500/15 border-purple-500/40',
    dot: 'bg-purple-400 shadow-[0_0_10px_rgba(192,132,252,0.85)]',
    glow: 'shadow-[0_18px_44px_rgba(0,0,0,0.62),0_0_24px_rgba(168,85,247,0.13)]',
  },
  rose: {
    border: 'border-rose-500/60 hover:border-rose-400/85',
    headerBg: 'bg-gradient-to-r from-rose-950/90 via-slate-900/90 to-rose-950/65',
    badge: 'text-rose-300 bg-rose-500/15 border-rose-500/45',
    dot: 'bg-rose-400 shadow-[0_0_10px_rgba(251,113,133,0.9)]',
    glow: 'shadow-[0_18px_44px_rgba(0,0,0,0.62),0_0_26px_rgba(244,63,94,0.15)]',
  },
  amber: {
    border: 'border-amber-500/60 hover:border-amber-400/85',
    headerBg: 'bg-gradient-to-r from-amber-950/90 via-slate-900/90 to-amber-950/65',
    badge: 'text-amber-300 bg-amber-500/15 border-amber-500/45',
    dot: 'bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.9)]',
    glow: 'shadow-[0_18px_44px_rgba(0,0,0,0.62),0_0_24px_rgba(245,158,11,0.13)]',
  },
  sky: {
    border: 'border-sky-500/55 hover:border-sky-400/85',
    headerBg: 'bg-gradient-to-r from-sky-950/90 via-slate-900/90 to-indigo-950/70',
    badge: 'text-sky-300 bg-sky-500/15 border-sky-500/40',
    dot: 'bg-sky-400 shadow-[0_0_10px_rgba(56,189,248,0.9)]',
    glow: 'shadow-[0_18px_44px_rgba(0,0,0,0.62),0_0_26px_rgba(56,189,248,0.14)]',
  },
  orange: {
    border: 'border-orange-500/60 hover:border-orange-400/85',
    headerBg: 'bg-gradient-to-r from-orange-950/90 via-slate-900/90 to-orange-950/65',
    badge: 'text-orange-300 bg-orange-500/15 border-orange-500/45',
    dot: 'bg-orange-400 shadow-[0_0_10px_rgba(251,146,60,0.9)]',
    glow: 'shadow-[0_18px_44px_rgba(0,0,0,0.62),0_0_24px_rgba(249,115,22,0.14)]',
  },
  slate: {
    border: 'border-slate-500/50 hover:border-slate-400/75',
    headerBg: 'bg-gradient-to-r from-slate-800/90 via-slate-900/95 to-slate-800/75',
    badge: 'text-slate-200 bg-slate-500/20 border-slate-500/45',
    dot: 'bg-slate-300 shadow-[0_0_8px_rgba(203,213,225,0.6)]',
    glow: 'shadow-[0_18px_44px_rgba(0,0,0,0.58)]',
  },
};

export function getPortHandleClass(portType: PortType): string {
  switch (portType) {
    case 'BEAT':
      return 'gr-handle-diamond';
    case 'CANON':
    case 'CODE':
      return 'gr-handle-hex';
    case 'NEGATIVE':
    case 'AUDIT':
      return 'gr-handle-spike';
    case 'PROSE':
    case 'VOICE':
      return 'gr-handle-socket';
    case 'PAYLOAD':
    case 'NOTE':
    default:
      return 'gr-handle-square';
  }
}

export function getPortSigil(portType: PortType | string | undefined): string {
  switch (portType) {
    case 'BEAT':
      return '◆';
    case 'CANON':
    case 'CODE':
      return '⬡';
    case 'NEGATIVE':
    case 'AUDIT':
      return '▲';
    case 'PROSE':
    case 'VOICE':
      return '●';
    case 'NOTE':
      return '✦';
    case 'PAYLOAD':
    default:
      return '▪';
  }
}

export const STATUS_BADGE: Record<
  NonNullable<GraphNodeData['status']>,
  { label: string; cls: string }
> = {
  idle: { label: 'IDLE', cls: 'bg-slate-800 text-slate-400 border-slate-700' },
  running: { label: 'RUNNING', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
  cached: { label: 'CACHED', cls: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40' },
  done: { label: 'DONE', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
  blocked: { label: 'BLOCKED', cls: 'bg-orange-500/20 text-orange-300 border-orange-500/40' },
  error: { label: 'ERROR', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
};

export const PROSE_ZEN_NODES = new Set([
  'manuscriptStudio',
  'importedDraft',
  'officeDoc',
  'emailClient',
  'aiSynthesizer',
  'surgicalRewriter',
  'slopGate',
]);

export const WEBHOOK_PRESET_TEMPLATES: Record<string, { url: string; method: string; bodyTemplate: string }> = {
  'ComfyUI Local (127.0.0.1:8188)': {
    url: 'http://127.0.0.1:8188/prompt',
    method: 'POST',
    bodyTemplate:
      '{"prompt":{"3":{"class_type":"KSampler","inputs":{"seed":42,"steps":25,"cfg":7,"sampler_name":"euler","scheduler":"normal","denoise":1,"model":["4",0],"positive":["6",0],"negative":["7",0],"latent_image":["5",0]}},"4":{"class_type":"CheckpointLoaderSimple","inputs":{"ckpt_name":"sd_xl_base_1.0.safetensors"}},"5":{"class_type":"EmptyLatentImage","inputs":{"width":1024,"height":1024,"batch_size":1}},"6":{"class_type":"CLIPTextEncode","inputs":{"text":"{{INPUT}}","clip":["4",1]}},"7":{"class_type":"CLIPTextEncode","inputs":{"text":"blurry, watermark, lowres","clip":["4",1]}},"8":{"class_type":"VAEDecode","inputs":{"samples":["3",0],"vae":["4",2]}},"9":{"class_type":"SaveImage","inputs":{"filename_prefix":"Graphite","images":["8",0]}}}}',
  },
  'Automatic1111 / Forge (127.0.0.1:7860)': {
    url: 'http://127.0.0.1:7860/sdapi/v1/txt2img',
    method: 'POST',
    bodyTemplate: '{"prompt":"{{INPUT}}","negative_prompt":"blurry, watermark, lowres","steps":25,"width":1024,"height":1024}',
  },
  'Discord / Slack Webhook': {
    url: 'https://discord.com/api/webhooks/YOUR_ID/YOUR_TOKEN',
    method: 'POST',
    bodyTemplate: '{"content":"{{INPUT}}"}',
  },
  'n8n / Zapier / Make': {
    url: 'http://127.0.0.1:5678/webhook/graphite',
    method: 'POST',
    bodyTemplate: '{"source":"graphite","payload":"{{INPUT}}"}',
  },
  'Home Assistant / Local REST': {
    url: 'http://127.0.0.1:8123/api/services/notify/persistent_notification',
    method: 'POST',
    bodyTemplate: '{"title":"Graphite Studio","message":"{{INPUT}}"}',
  },
};

export function toEmbeddableUrl(raw: string): { embedUrl: string; kind: 'youtube' | 'spotify' | 'web' } {
  const url = raw.trim();
  const ytMatch = url.match(
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/
  );
  if (ytMatch) {
    return { embedUrl: `https://www.youtube.com/embed/${ytMatch[1]}`, kind: 'youtube' };
  }
  const spMatch = url.match(/open\.spotify\.com\/(track|album|playlist|episode|show)\/([A-Za-z0-9]+)/);
  if (spMatch) {
    return { embedUrl: `https://open.spotify.com/embed/${spMatch[1]}/${spMatch[2]}`, kind: 'spotify' };
  }
  return { embedUrl: url, kind: 'web' };
}

