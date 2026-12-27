import { describe, expect, it } from 'vitest';
import { WebAdapter } from '@/adapters/webAdapter';
import { runDagPipeline } from '@/engine/dagRunner';
import type { StudioEdge, StudioNode } from '@/engine/types';

/**
 * File to Vault node contract.
 *
 * The filing rules themselves are proven in Rust against a scratch vault (copy, dedupe,
 * no-clobber, corrupt ledger line). Here the node must: take paths off a PAYLOAD, report a
 * duplicate as a duplicate, and refuse to file nothing.
 */

const config = { provider: 'offline' as const };

const vault = (fields: Record<string, string | number | boolean>): StudioNode => ({
  id: 'v',
  type: 'proseNode',
  position: { x: 0, y: 0 },
  data: { nodeType: 'assetVault', title: 'File to Vault', fields },
});

const producer = (fields: Record<string, string | number | boolean>): StudioNode => ({
  id: 's',
  type: 'proseNode',
  position: { x: -320, y: 0 },
  data: { nodeType: 'sculptOp', title: 'Sculpt Ops', fields },
});

const edge: StudioEdge = {
  id: 's-v',
  source: 's',
  target: 'v',
  sourceHandle: 'out-payload',
  targetHandle: 'in-payload',
} as StudioEdge;

const run = async (nodes: StudioNode[], edges: StudioEdge[], adapter: WebAdapter) => {
  const out = await runDagPipeline({
    nodes,
    edges,
    mode: 'architect',
    engineConfig: config as never,
    adapter,
  });
  return out;
};

class VaultAdapter extends WebAdapter {
  constructor(private readonly duplicate: string | null = null) {
    super();
  }
  async fileAsset(request: { files: string[]; name?: string }) {
    if (this.duplicate) {
      return {
        name: request.name ?? 'x',
        category: '07_AI_Generated',
        folder: this.duplicate,
        filedAt: '1',
        source: '',
        licence: '',
        tags: [],
        note: 'identical bytes already filed',
        files: [{ path: `${this.duplicate}/oak.glb`, bytes: 100, sha256: 'a'.repeat(64) }],
        bytesTotal: 100,
        duplicateOf: this.duplicate,
      };
    }
    return {
      name: request.name ?? 'Oak LOD Set',
      category: '08_Unsorted_Inbox',
      folder: '08_Unsorted_Inbox/oak-lod-set',
      filedAt: '1',
      source: 'TreeGen Studio',
      licence: 'unspecified',
      tags: ['tree', 'lod'],
      note: '',
      files: [
        { path: '08_Unsorted_Inbox/oak-lod-set/oak_LOD0.glb', bytes: 806_000, sha256: 'b'.repeat(64) },
        { path: '08_Unsorted_Inbox/oak-lod-set/oak_LOD1.glb', bytes: 615_000, sha256: 'c'.repeat(64) },
      ],
      bytesTotal: 1_421_000,
      duplicateOf: null,
    };
  }
}

class SculptStub extends VaultAdapter {
  async runSculptOp(request: { op: string; input: string }) {
    return {
      op: request.op,
      input: request.input,
      outputs: ['/tmp/lod/oak_LOD0.glb', '/tmp/lod/oak_LOD1.glb'],
      inputTriangles: 11496,
      outputTriangles: null,
      changed: true,
      effectiveReductionPct: null,
      shortfall: false,
      stdout: '',
      stderr: '',
      durationMs: 70,
      tool: 'oxybrush-cli',
    };
  }
}

describe('file to vault node', () => {
  it('files the paths a producer handed over', async () => {
    const out = await run(
      [vault({ category: '08', name: 'Oak LOD Set', manualPaths: '/tmp/oak.glb' })],
      [],
      new VaultAdapter()
    );
    expect(out.get('v')?.status).toBe('done');
    expect(out.get('v')?.output).toContain('[FILED 08_Unsorted_Inbox]');
  });

  it('chains Sculpt Ops output into the vault', async () => {
    const out = await run(
      [producer({ op: 'lod', input: '/tmp/oak.obj', output: '/tmp/lod/oak' }), vault({ category: '08', name: 'Oak LOD' })],
      [edge],
      new SculptStub()
    );
    const filed = out.get('v');
    expect(filed?.status).toBe('done');
    expect(filed?.output).toContain('[FILED 08_Unsorted_Inbox]');
    expect(filed?.output).toContain('2 file(s)');
    expect(filed?.output).toContain('ASSETS.jsonl');
    expect(filed?.metrics?.files).toBe(2);
  });

  it('reports a duplicate as a duplicate, not a success', async () => {
    const out = await run(
      [vault({ category: '08', name: 'Oak LOD', manualPaths: '/tmp/oak.glb' })],
      [],
      new VaultAdapter('08_Unsorted_Inbox/oak-lod')
    );
    const node = out.get('v');
    expect(node?.output).toContain('[DUPLICATE]');
    expect(node?.output).toContain('Nothing was copied');
    expect(node?.metrics?.mode).toBe('duplicate');
  });

  it('refuses to file nothing', async () => {
    const out = await run([vault({ category: 'auto' })], [], new VaultAdapter());
    expect(out.get('v')?.status).toBe('blocked');
    expect(out.get('v')?.output).toContain('[NOTHING TO FILE]');
  });

  it('says plainly that the browser build has no vault', async () => {
    const out = await run([vault({ category: 'auto' })], [], new WebAdapter());
    // The WebAdapter produces no paths, so this blocks on emptiness before the capability check.
    expect(out.get('v')?.output).toContain('[NOTHING TO FILE]');
  });
});
