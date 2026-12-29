// Shared types for the node handlers, plus the four context helpers that moved out of
// dagRunner.ts with them (dagRunner re-exports them; nothing else imports them cross-file).
import type { PlatformAdapter } from '@/adapters/types';
import type { StudioEdge, StudioMode, StudioNode, VoiceDnaMetrics } from '../types';
import { isArtifactForm } from '../writingStandards';
import type { ArtifactForm } from '../writingStandards';
import type { resolveModelConfig } from '../modelRouter';


export interface NodeExecContext {
  node: StudioNode;
  edges: StudioEdge[];
  nodeMap: Map<string, StudioNode>;
  incoming: Record<string, string[]>;
  mode: StudioMode;
  modelCfg: ReturnType<typeof resolveModelConfig>;
  adapter: PlatformAdapter;
  projectRoot?: string | null;
  upstreamVoiceMetrics: VoiceDnaMetrics | null;
  signal?: AbortSignal;
  onStream: (accumulated: string) => void;
}

export interface NodeExecResult {
  primary: string;
  secondary?: string;
  byHandle?: Record<string, string>;
  metrics?: Record<string, string | number | boolean>;
  voiceMetrics?: VoiceDnaMetrics;
  blocked?: boolean;
}

export type NodeHandler = (ctx: NodeExecContext) => Promise<NodeExecResult>;

export function collectCanvasCanonContext(nodeMap: Map<string, StudioNode>): string {
  const parts: string[] = [];
  for (const n of nodeMap.values()) {
    const t = n.data.nodeType;
    if (t === 'researchFileLock' || t === 'timelineState' || t === 'beatSheet' || t === 'worldSetting' || t === 'memoryBank') {
      const raw = n.data.output || Object.values(n.data.fields ?? {}).join('\n');
      if (raw) parts.push(String(raw));
    }
  }
  return parts.join('\n\n');
}

export function resolveContextBudget(provider: string): {
  canonMaxChars: number;
  auditCanonMaxChars: number;
  auditProseMaxChars: number;
} {
  if (provider === 'ollama' || provider === 'magnitude' || provider === 'openai-compatible') {
    return {
      canonMaxChars: 9000,
      auditCanonMaxChars: 4000,
      auditProseMaxChars: 14000,
    };
  }
  return {
    canonMaxChars: 48000,
    auditCanonMaxChars: 32000,
    auditProseMaxChars: 64000,
  };
}

export function isNonfictionForm(form: ArtifactForm | null): boolean {
  return form !== null && NONFICTION_FORMS.has(form);
}

export function resolvePipelineForm(
  nodeId: string,
  edges: StudioEdge[],
  nodeMap: Map<string, StudioNode>
): ArtifactForm | null {
  for (const e of edges) {
    if (e.source === nodeId || e.target === nodeId) {
      const otherId = e.source === nodeId ? e.target : e.source;
      const other = nodeMap.get(otherId);
      if (other?.data.nodeType === 'slopGate') {
        const form = String(other.data.fields.form ?? '').trim();
        if (isArtifactForm(form)) return form;
      }
    }
  }
  for (const candidate of nodeMap.values()) {
    if (candidate.data.nodeType === 'slopGate') {
      const form = String(candidate.data.fields.form ?? '').trim();
      if (isArtifactForm(form)) return form;
    }
  }
  return null;
}

export function stripCodeFence(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```[a-zA-Z0-9+#-]*\n([\s\S]*?)\n?```$/);
  return fenced ? fenced[1] : trimmed;
}

export function offlineScaffold(language: string, task: string, constraints: string): string {
  const safeTask = task || 'Describe the task in the What to Build field.';
  const comment = language === 'python' || language === 'bash' ? '#' : '//';
  const header = [
    `${comment} ZERO-AI SCAFFOLD - bodies are yours to write`,
    ...safeTask.split('\n').map((l) => `${comment} ${l}`),
  ];
  if (constraints) {
    header.push(`${comment}`, ...constraints.split('\n').map((l) => `${comment} ${l}`));
  }

  const body: string[] = [];
  switch (language) {
    case 'python':
      body.push(
        'def run(payload: dict) -> dict:',
        '    """Implement the task above. Raise on failure; never return a silent None."""',
        '    raise NotImplementedError("run() not implemented")'
      );
      break;
    case 'bash':
      body.push('set -euo pipefail', '', 'main() {', '  :', '}', '', 'main "$@"');
      break;
    case 'sql':
      body.push('-- implement the query above', 'SELECT 1;');
      break;
    case 'rust':
      body.push(
        '#[derive(Debug)]',
        'pub struct Payload {}',
        '',
        'pub fn run(payload: Payload) -> Result<(), Box<dyn std::error::Error>> {',
        '    todo!()',
        '}'
      );
      break;
    case 'go':
      body.push(
        'package main',
        '',
        'func Run(payload map[string]any) error {',
        '\treturn nil',
        '}'
      );
      break;
    default:
      body.push(
        'export interface Payload {',
        '  [key: string]: unknown;',
        '}',
        '',
        'export function run(payload: Payload): Payload {',
        '  throw new Error("run() not implemented");',
        '}'
      );
  }

  return [...header, '', ...body].join('\n');
}

const NONFICTION_FORMS = new Set<ArtifactForm>([
  'nonfiction-chapter',
  'essay',
  'op-ed',
  'longform-article',
  'blog-post',
  'newsletter',
]);
