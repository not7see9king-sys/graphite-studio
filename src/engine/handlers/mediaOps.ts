// AUTO-EXTRACTED from dagRunner.ts executeSingleNode (mediaOps). Branch bodies are byte-identical;
// the split moved them, it did not rewrite them. NodeHandlers are looked up by node type.
import type { NodeExecContext, NodeExecResult, NodeHandler } from './context';
import { PageRenderMode, SculptOp } from '@/adapters/types';

// one entry per node type; compound conditions map every type they matched
export const HANDLERS: Record<string, NodeHandler> = {
  assetVault: assetVaultHandler,
  sculptOp: sculptOpHandler,
  pageRender: pageRenderHandler,
};

async function assetVaultHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const incomingPaths = (incoming['in-payload'] ?? [])
      .join('\n')
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);
    const manual = String(f.manualPaths || '')
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);
    const files = incomingPaths.length ? incomingPaths : manual;
    const category = String(f.category || 'auto');
    const name = String(f.name || '').trim();

    if (files.length === 0) {
      return {
        primary: '[NOTHING TO FILE] Wire output paths in, or run Sculpt Ops first.',
        blocked: true,
        metrics: { mode: 'no-files' },
      };
    }

    if (!adapter.fileAsset) {
      return {
        primary:
          '[NO VAULT] This build cannot write to the asset vault (browser mode). Open the desktop app.',
        blocked: false,
        metrics: { mode: 'unavailable', files: files.length },
      };
    }

    try {
      const record = await adapter.fileAsset({
        files,
        category: category === 'auto' ? undefined : category,
        name: name || undefined,
        source: String(f.source || '') || undefined,
        licence: String(f.licence || '') || undefined,
        tags: String(f.tags || '') || undefined,
        note: String(f.note || '') || undefined,
      });

      if (record.duplicateOf) {
        return {
          primary: [
            `[DUPLICATE] These exact bytes are already filed at ${record.duplicateOf}.`,
            'Nothing was copied. File a different build if you meant a new asset.',
          ].join('\n'),
          secondary: record.files.map((x) => x.path).join('\n'),
          metrics: { mode: 'duplicate', folder: record.duplicateOf, files: record.files.length },
        };
      }

      const mb = record.bytesTotal / 1_048_576;
      const report = [
        `[FILED ${record.category}] ${record.folder}`,
        `${record.files.length} file(s), ${mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(record.bytesTotal / 1024)} KB`}`,
        record.licence ? `licence: ${record.licence}` : '',
        record.tags.length ? `tags: ${record.tags.join(', ')}` : '',
        'ledger: 00_INDEX/ASSETS.jsonl (appended), 00_INDEX/ASSETS.md (regenerated)',
        '',
        ...record.files.map((x) => `  ${x.sha256.slice(0, 12)}…  ${x.path}`),
      ]
        .filter(Boolean)
        .join('\n');

      return {
        primary: report,
        secondary: record.files.map((x) => x.path).join('\n'),
        metrics: {
          mode: 'filed',
          tier: record.category,
          folder: record.folder,
          files: record.files.length,
          kb: Math.round(record.bytesTotal / 1024),
        },
      };
    } catch (err) {
      return {
        primary: `[VAULT ERROR] ${err instanceof Error ? err.message : String(err)}`,
        blocked: true,
        metrics: { mode: 'error' },
      };
    }
}

async function sculptOpHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  const { node, edges, nodeMap, incoming, mode, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const op = String(f.op || 'info') as SculptOp;
    const input = String(f.input || '').trim();
    const output = String(f.output || '').trim();

    if (!input) {
      return {
        primary: '[NO INPUT] Sculpt Ops needs an absolute path to a mesh file.',
        blocked: true,
        metrics: { mode: 'no-input' },
      };
    }

    if (!adapter.runSculptOp) {
      return {
        primary:
          '[NO SCULPT TOOL] This build cannot run mesh operations (browser mode). Open the desktop app with OxyBrush installed.',
        blocked: false,
        metrics: { mode: 'unavailable', op },
      };
    }

    try {
      const result = await adapter.runSculptOp({
        op,
        input,
        output: output || undefined,
        resolution: Number(f.resolution) || undefined,
        keep: Number(f.keep) || undefined,
        triangles: Number(f.triangles) || undefined,
        levels: Number(f.levels) || undefined,
        format: String(f.format || '') || undefined,
      });

      const before = result.inputTriangles ?? '?';
      const after = result.outputTriangles ?? '?';
      const reduction =
        result.effectiveReductionPct === null ? null : Math.round(result.effectiveReductionPct * 10) / 10;

      const lines = [
        `[${result.op} | ${result.durationMs} ms | ${result.tool}]`,
        `triangles: ${before} -> ${after}${reduction === null ? '' : ` (${reduction}% removed)`}`,
        result.shortfall
          ? `WARNING: the cut fell well short of what was asked. Leaf cards and thin geometry resist collapsing - remesh first, then decimate.`
          : '',
        !result.changed && result.op !== 'info' && result.op !== 'convert'
          ? 'WARNING: triangle count did not change. The op ran and achieved nothing.'
          : '',
        result.outputs.length ? `outputs:\n${result.outputs.map((o) => `  ${o}`).join('\n')}` : '',
        result.stdout ? `--- stdout\n${result.stdout}` : '',
        result.stderr ? `--- stderr\n${result.stderr}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      return {
        primary: lines,
        secondary: result.outputs.join('\n'),
        // A shortfall is not a failure of the tool, but shipping it as if it were the
        // requested asset is the mistake worth blocking.
        blocked: result.shortfall,
        metrics: {
          op: result.op,
          ms: result.durationMs,
          inTris: before,
          outTris: after,
          cut: reduction === null ? '' : `${reduction}%`,
          changed: result.changed ? 'yes' : 'no',
          shortfall: result.shortfall ? 'yes' : 'no',
          files: result.outputs.length,
        },
      };
    } catch (err) {
      return {
        primary: `[SCULPT ERROR] ${err instanceof Error ? err.message : String(err)}`,
        blocked: true,
        metrics: { mode: 'error', op },
      };
    }
}

async function pageRenderHandler(ctx: NodeExecContext): Promise<NodeExecResult> {
  // mode is deliberately NOT destructured: this branch shadows it with the page-render mode.
  const { node, edges, nodeMap, incoming, modelCfg, adapter, projectRoot, upstreamVoiceMetrics, signal, onStream } = ctx;
  const f = node.data.fields;
    const url = String(f.url || '').trim();
    const mode = String(f.mode || 'text') as PageRenderMode;
    const expr = String(f.expr || '').trim();
    const waitMs = Number(f.waitMs || 0);

    if (!/^https?:\/\//i.test(url)) {
      return {
        primary: '[NO URL] Page Render needs an http:// or https:// address.',
        blocked: true,
        metrics: { mode: 'invalid-url' },
      };
    }

    if (!adapter.renderPage) {
      // No Obscura. The plain fetcher still covers static HTML; say which engine answered so
      // nobody mistakes a reqwest strip for a rendered page.
      if (mode === 'text' && adapter.fetchWebPage) {
        try {
          const text = await adapter.fetchWebPage(url);
          return {
            primary: text,
            blocked: false,
            metrics: { mode: 'fallback-http', chars: text.length, renderer: 'reqwest' },
          };
        } catch (err) {
          return {
            primary: `[FETCH ERROR] ${err instanceof Error ? err.message : String(err)}`,
            blocked: true,
            metrics: { mode: 'fallback-http' },
          };
        }
      }
      return {
        primary:
          '[NO RENDERER] This build has no Obscura renderer, and this mode needs one. Install Obscura (or set GRAPHITE_OBSCURA) and use the desktop app.',
        blocked: false,
        metrics: { mode: 'unavailable' },
      };
    }

    try {
      const result = await adapter.renderPage({ url, mode, expr: expr || undefined, waitMs: waitMs || undefined });
      const text = result.text ?? '';
      const report = [
        `[${result.mode} | ${result.durationMs} ms | ${result.renderer}]`,
        result.imagePath ? `PNG: ${result.imagePath} (${Math.round(result.imageBytes / 1024)} KB)` : '',
        result.truncated ? '(truncated at 200k characters)' : '',
      ]
        .filter(Boolean)
        .join('\n');

      return {
        primary: text || report,
        secondary: text,
        metrics: {
          mode: result.mode,
          ms: result.durationMs,
          chars: text.length,
          kb: Math.round(result.imageBytes / 1024),
          imgPath: result.imagePath ?? '',
          renderer: 'obscura',
        },
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      // A failed render is a failed render: downstream nodes must not consume an empty page
      // as if it were the page. `refused` distinguishes policy (SSRF guard) from capability
      // (no binary, no network) so the writer knows which one to fix.
      const refused = /private or loopback/i.test(message);
      return {
        primary: `[RENDER ERROR] ${message}`,
        blocked: true,
        metrics: { mode: 'error', refused: refused ? 'yes' : 'no' },
      };
    }
}

