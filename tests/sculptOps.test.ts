import { describe, expect, it } from 'vitest';
import { WebAdapter } from '@/adapters/webAdapter';
import { runDagPipeline } from '@/engine/dagRunner';
import type { StudioNode } from '@/engine/types';

/**
 * Sculpt Ops (OxyBrush) node contract.
 *
 * The CLI itself is exercised in Rust against the real oak mesh. What matters here is the
 * reporting discipline: the measured cut is surfaced, and a request that fell short BLOCKS
 * instead of shipping an asset that is not the one asked for.
 */

const config = { provider: 'offline' as const };

const node = (fields: Record<string, string | number | boolean>): StudioNode => ({
  id: 's',
  type: 'proseNode',
  position: { x: 0, y: 0 },
  data: { nodeType: 'sculptOp', title: 'Sculpt Ops', fields },
});

const runWith = async (
  adapter: WebAdapter,
  fields: Record<string, string | number | boolean>
) => {
  const out = await runDagPipeline({
    nodes: [node(fields)],
    edges: [],
    mode: 'architect',
    engineConfig: config as never,
    adapter,
  });
  return out.get('s');
};

type Shape = {
  inputTriangles: number | null;
  outputTriangles: number | null;
  changed: boolean;
  effectiveReductionPct: number | null;
  shortfall: boolean;
  outputs?: string[];
};

class SculptAdapter extends WebAdapter {
  constructor(private readonly shape: Shape, private readonly failWith: string | null = null) {
    super();
  }
  async runSculptOp(request: { op: string; input: string }) {
    if (this.failWith) throw new Error(this.failWith);
    return {
      op: request.op,
      input: request.input,
      outputs: this.shape.outputs ?? [],
      inputTriangles: this.shape.inputTriangles,
      outputTriangles: this.shape.outputTriangles,
      changed: this.shape.changed,
      effectiveReductionPct: this.shape.effectiveReductionPct,
      shortfall: this.shape.shortfall,
      stdout: '',
      stderr: '',
      durationMs: 64,
      tool: 'oxybrush-cli @ /home/notseeking/.local/bin/oxybrush-cli',
    };
  }
}

const HONEST: Shape = {
  inputTriangles: 290522,
  outputTriangles: 145260,
  changed: true,
  effectiveReductionPct: 50.0,
  shortfall: false,
  outputs: ['/tmp/oak_rem_dec.obj'],
};

const LEAF_CARD: Shape = {
  inputTriangles: 11496,
  outputTriangles: 10968,
  changed: true,
  effectiveReductionPct: 4.59,
  shortfall: true,
  outputs: ['/tmp/oak-dec.obj'],
};

describe('sculpt ops node', () => {
  it('reports both triangle counts and the measured cut', async () => {
    const out = await runWith(new SculptAdapter(HONEST), {
      op: 'decimate',
      input: '/tmp/oak.obj',
      output: '/tmp/oak_dec.obj',
      keep: 50,
    });
    expect(out?.status).toBe('done');
    expect(out?.output).toContain('290522 -> 145260');
    expect(out?.output).toContain('50% removed');
    expect(out?.metrics?.cut).toBe('50%');
    expect(out?.metrics?.shortfall).toBe('no');
  });

  it('blocks when the cut fell short of the request', async () => {
    const out = await runWith(new SculptAdapter(LEAF_CARD), {
      op: 'decimate',
      input: '/tmp/oak.obj',
      output: '/tmp/oak_dec.obj',
      keep: 50,
    });
    expect(out?.status).toBe('blocked');
    expect(out?.output).toContain('fell well short');
    expect(out?.metrics?.shortfall).toBe('yes');
    expect(out?.metrics?.cut).toBe('4.6%');
  });

  it('warns when nothing changed at all', async () => {
    const out = await runWith(
      new SculptAdapter({
        inputTriangles: 500,
        outputTriangles: 500,
        changed: false,
        effectiveReductionPct: 0,
        shortfall: true,
      }),
      { op: 'remesh', input: '/tmp/x.obj', output: '/tmp/y.obj' }
    );
    expect(out?.output).toContain('achieved nothing');
  });

  it('lists LOD outputs', async () => {
    const out = await runWith(
      new SculptAdapter({
        inputTriangles: 11496,
        outputTriangles: null,
        changed: true,
        effectiveReductionPct: null,
        shortfall: false,
        outputs: ['/tmp/lod/oak_LOD0.glb', '/tmp/lod/oak_LOD1.glb', '/tmp/lod/oak_LOD2.glb'],
      }),
      { op: 'lod', input: '/tmp/oak.obj', output: '/tmp/lod/oak', levels: 3 }
    );
    expect(out?.metrics?.files).toBe(3);
    expect(out?.output).toContain('oak_LOD2.glb');
  });

  it('blocks a sculpt request with no mesh path', async () => {
    const out = await runWith(new SculptAdapter(HONEST), { op: 'info', input: '' });
    expect(out?.status).toBe('blocked');
    expect(out?.output).toContain('[NO INPUT]');
  });

  it('says plainly that the browser build cannot run mesh ops', async () => {
    const out = await runWith(new WebAdapter(), { op: 'info', input: '/tmp/oak.obj' });
    expect(out?.output).toContain('[NO SCULPT TOOL]');
    expect(out?.status).not.toBe('blocked');
  });

  it('blocks and surfaces the tool error', async () => {
    const out = await runWith(new SculptAdapter(HONEST, 'NO_SCULPT_TOOL: oxybrush-cli was not found.'), {
      op: 'decimate',
      input: '/tmp/oak.obj',
      keep: 50,
    });
    expect(out?.status).toBe('blocked');
    expect(out?.output).toContain('NO_SCULPT_TOOL');
  });
});
