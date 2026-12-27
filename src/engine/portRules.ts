import type { PortType } from './types';

export const PORT_COLORS: Record<PortType, { hex: string; tailwind: string; label: string }> = {
  CANON: { hex: '#10b981', tailwind: 'text-emerald-400 border-emerald-500/40 bg-emerald-500/15', label: 'Canon' },
  VOICE: { hex: '#a855f7', tailwind: 'text-purple-400 border-purple-500/40 bg-purple-500/15', label: 'Voice' },
  NEGATIVE: { hex: '#f43f5e', tailwind: 'text-rose-400 border-rose-500/40 bg-rose-500/15', label: 'Negative' },
  BEAT: { hex: '#f59e0b', tailwind: 'text-amber-400 border-amber-500/40 bg-amber-500/15', label: 'Beat' },
  PROSE: { hex: '#38bdf8', tailwind: 'text-sky-400 border-sky-500/40 bg-sky-500/15', label: 'Prose' },
  CODE: { hex: '#2dd4bf', tailwind: 'text-teal-300 border-teal-500/40 bg-teal-500/15', label: 'Code' },
  AUDIT: { hex: '#fb923c', tailwind: 'text-orange-400 border-orange-500/40 bg-orange-500/15', label: 'Audit' },
  PAYLOAD: { hex: '#94a3b8', tailwind: 'text-slate-300 border-slate-500/40 bg-slate-500/15', label: 'Payload' },
  NOTE: { hex: '#eab308', tailwind: 'text-yellow-300 border-yellow-500/40 bg-yellow-500/15', label: 'Note' },
};

export function isPortCompatible(sourceType: PortType, targetType: PortType): boolean {
  if (sourceType === targetType) return true;
  // Sticky Notes can attach visually to ANY node without affecting downstream AI or DAG execution
  if (sourceType === 'NOTE' || targetType === 'NOTE') return true;
  // PAYLOAD inputs accept PROSE, AUDIT, CANON, or BEAT for flexible Zero-AI ComfyUI & external app dispatch
  if (
    targetType === 'PAYLOAD' &&
    (sourceType === 'PROSE' || sourceType === 'AUDIT' || sourceType === 'CANON' || sourceType === 'BEAT')
  ) {
    return true;
  }
  return false;
}
