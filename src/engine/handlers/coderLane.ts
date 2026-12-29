// AUTO-EXTRACTED from dagRunner.ts executeSingleNode (coderLane). Branch bodies are byte-identical;
// the split moved them, it did not rewrite them. NodeHandlers are looked up by node type.
import type { NodeExecContext, NodeExecResult, NodeHandler } from './context';
import { offlineScaffold, stripCodeFence } from './context';
import { CodeLanguage, reviewCode } from '../codeReview';
import { CodeRunRequest } from '@/adapters/types';

// one entry per node type; compound conditions map every type they matched
export const HANDLERS: Record<string, NodeHandler> = {
  codeRun: codeRunHandler,
  codeAudit: codeAuditHandler,
  codeForge: codeForgeHandler,
};

async function codeRunHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const code = (incoming['in-code'] ?? []).join('\n\n') || String(f.manualCode || '');
    const language = String(f.language || 'javascript') as CodeRunRequest['language'];

    // The browser build has no sandbox. Say so plainly - a node that silently pretends to
    // run code is worse than one that refuses.
    if (!adapter.runCode) {
      return {
        primary:
          '[NO SANDBOX] This build cannot execute code (browser mode). Open the desktop app to run it in the container.',
        secondary: code,
        blocked: false,
        metrics: { mode: 'unavailable', language },
      };
    }

    if (!code.trim()) {
      return { primary: '[NO CODE] Nothing wired in and the paste box is empty.', blocked: true, metrics: { mode: 'empty' } };
    }

    try {
      const result = await adapter.runCode({ language, code, timeoutMs: Number(f.timeoutMs || 10000) });
      const blocked = result.timedOut || result.exitCode !== 0;
      const body = [
        `[exit ${result.exitCode}${result.timedOut ? ' TIMEOUT' : ''} | ${result.durationMs} ms | ${result.image}]`,
        result.stdout.trim() ? `--- stdout\n${result.stdout.trimEnd()}` : '--- stdout\n(empty)',
        result.stderr.trim() ? `--- stderr\n${result.stderr.trimEnd()}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      return {
        primary: body,
        secondary: code,
        blocked,
        metrics: {
          exit: result.exitCode,
          ms: result.durationMs,
          timedOut: result.timedOut,
          image: result.image,
          language,
          mode: 'sandbox',
        },
      };
    } catch (err) {
      // Docker missing, group permissions, image not pulled: report the cause, do not swallow.
      return {
        primary: `[SANDBOX ERROR] ${err instanceof Error ? err.message : String(err)}`,
        secondary: code,
        blocked: true,
        metrics: { mode: 'error', language },
      };
    }
}

async function codeAuditHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const code = (incoming['in-code'] ?? []).join('\n\n') || String(f.manualCode || '');
    const language = String(f.language || 'typescript') as CodeLanguage;
    const report = reviewCode(code, {
      language,
      blockOnWarnings: String(f.blockOnWarnings) === 'yes',
    });
    return {
      primary: report.summary,
      secondary: code,
      blocked: report.blocked,
      metrics: {
        language: report.language,
        lines: report.codeLines,
        comments: report.commentLines,
        errors: report.errors,
        warnings: report.warnings,
        notes: report.notes,
        score: report.score,
      },
    };
}

async function codeForgeHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const spec = (incoming['in-spec'] ?? []).join('\n\n');
    const repo = (incoming['in-canon'] ?? []).join('\n\n');
    const existing = (incoming['in-code'] ?? []).join('\n\n');
    const language = String(f.language || 'typescript');
    const task = String(f.task || '').trim() || spec;
    const constraints = String(f.constraints || '').trim();

    if (!modelCfg) {
      // Offline hands back a scaffold rather than an apology: the contract and the shape of
      // the answer, with the bodies left to the human. Cheaper than waiting for a model.
      const scaffold = String(f.offlineScaffold || '').trim() || offlineScaffold(language, task, constraints);
      return {
        primary: scaffold,
        metrics: { language, lines: scaffold.split('\n').length, mode: 'offline' },
      };
    }

    const systemPrompt = [
      `You are a senior engineer writing production code inside Graphite Studio.`,
      `Output ONLY code in ${language}. No prose before or after, no markdown fence, no explanation.`,
      `Rules: no hard-coded secrets (read from env); never use eval or shell strings built from variables;`,
      `handle errors explicitly instead of swallowing them; no TODOs or placeholder bodies left behind;`,
      `keep lines under 160 characters. Prefer the standard library over new dependencies.`,
      constraints ? `\nPROJECT CONSTRAINTS:\n${constraints}` : '',
    ].filter(Boolean).join('\n');

    const userPrompt = [
      repo ? `REPO CONTEXT:\n${repo.slice(0, 8000)}` : '',
      existing ? `EXISTING CODE TO EXTEND OR FIX:\n${existing.slice(0, 12000)}` : '',
      `TASK:\n${task}`,
      `Write the ${language} implementation. Include tests when the task implies behaviour that can be tested.`,
    ].filter(Boolean).join('\n\n');

    let acc = '';
    const text = await adapter.streamCompletion(
      { ...modelCfg, systemPrompt, userPrompt },
      (chunk) => {
        if (chunk.delta) {
          acc += chunk.delta;
          onStream(acc);
        }
      },
      signal
    );
    const code = stripCodeFence(text);
    if (!code.trim()) {
      throw new Error(`Model ${modelCfg.model} returned empty code. Lower Effort or check the model.`);
    }
    return {
      primary: code,
      metrics: {
        language,
        lines: code.split('\n').length,
        model: modelCfg.model,
        mode: 'model',
      },
    };
}

