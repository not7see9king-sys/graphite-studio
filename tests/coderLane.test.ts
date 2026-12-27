import { describe, expect, it } from 'vitest';
import { WebAdapter } from '@/adapters/webAdapter';
import { runDagPipeline } from '@/engine/dagRunner';
import type { StudioEdge, StudioNode } from '@/engine/types';

/**
 * The coder lane end to end through the runner: forge writes, audit judges.
 * Offline forge produces a scaffold, so this also proves the zero-AI path is not a dead end.
 */

const config = { provider: 'offline' as const };

const run = async (nodes: StudioNode[], edges: StudioEdge[]) => {
  const result = await runDagPipeline({
    nodes,
    edges,
    mode: 'architect',
    engineConfig: config as never,
    adapter: new WebAdapter(),
  });
  return result;
};

const forge = (id: string, fields: Record<string, string | number | boolean>): StudioNode => ({
  id,
  type: 'proseNode',
  position: { x: 0, y: 0 },
  data: { nodeType: 'codeForge', title: 'Code Forge', fields },
});

const audit = (id: string, fields: Record<string, string | number | boolean>): StudioNode => ({
  id,
  type: 'proseNode',
  position: { x: 400, y: 0 },
  data: { nodeType: 'codeAudit', title: 'Code Auditor', fields },
});

const wire = (from: string, to: string): StudioEdge => ({
  id: `${from}-${to}`,
  source: from,
  target: to,
  sourceHandle: 'out-code',
  targetHandle: 'in-code',
} as StudioEdge);

describe('coder lane', () => {
  it('forges an offline scaffold and audits it clean', async () => {
    const out = await run(
      [forge('f', { language: 'typescript', task: 'Parse a ledger CSV into rows.' }), audit('a', { language: 'typescript' })],
      [wire('f', 'a')]
    );
    const scaffold = out.get('f')?.output ?? '';
    expect(scaffold).toContain('ZERO-AI SCAFFOLD');
    expect(scaffold).toContain('Parse a ledger CSV into rows.');
    expect(scaffold).toContain('export function run');

    const gate = out.get('a');
    expect(gate?.status).toBe('done');
    expect(gate?.metrics?.errors).toBe(0);
    expect(gate?.metrics?.language).toBe('typescript');
  });

  it('blocks when the forged code carries a secret', async () => {
    const out = await run(
      [
        forge('f', {
          language: 'typescript',
          task: 'connect',
          offlineScaffold: 'const apiKey = "sk-live-should-not-be-here";',
        }),
        audit('a', { language: 'typescript' }),
      ],
      [wire('f', 'a')]
    );
    const gate = out.get('a');
    expect(gate?.status).toBe('blocked');
    expect(gate?.metrics?.errors).toBe(1);
    expect(gate?.output).toContain('secret-literal');
  });

  it('audits pasted code with no forge in front of it', async () => {
    const out = await run(
      [audit('a', { language: 'python', manualCode: 'subprocess.run(cmd, shell=True)' })],
      []
    );
    expect(out.get('a')?.status).toBe('blocked');
    expect(out.get('a')?.metrics?.errors).toBe(1);
  });

  it('carries the code through the out-code port to the next node', async () => {
    // forge -> audit -> audit: the second auditor only has something to measure if the first
    // one passed the code through rather than swallowing it.
    const out = await run(
      [
        forge('f', { language: 'typescript', task: 'thing' }),
        audit('a', { language: 'typescript' }),
        audit('b', { language: 'typescript' }),
      ],
      [wire('f', 'a'), wire('a', 'b')]
    );
    expect(out.get('b')?.metrics?.lines).toBeGreaterThan(0);
    expect(out.get('b')?.status).toBe('done');
  });
});

// --- Code Run (container sandbox) ---------------------------------------------------------
// The sandbox itself is exercised in Rust tests and by a real docker probe; here we prove the
// node's contract: it reports exit codes honestly, blocks on failure, and refuses politely
// when the build has no sandbox at all.

class FakeSandboxAdapter extends WebAdapter {
  constructor(
    private readonly result: {
      stdout: string;
      stderr: string;
      exitCode: number;
      timedOut: boolean;
    }
  ) {
    super();
  }
  async runCode(request: { language: string; code: string }) {
    return {
      ...this.result,
      durationMs: 42,
      image: request.language === 'python' ? 'python:3.12-alpine' : 'node:22-alpine',
      language: request.language,
    };
  }
}

const runNode = (id: string, fields: Record<string, string | number | boolean>): StudioNode => ({
  id,
  type: 'proseNode',
  position: { x: 0, y: 0 },
  data: { nodeType: 'codeRun', title: 'Code Run', fields },
});

const runWith = async (adapter: WebAdapter | FakeSandboxAdapter, nodes: StudioNode[]) =>
  runDagPipeline({
    nodes,
    edges: [],
    mode: 'architect',
    engineConfig: config as never,
    adapter,
  });

describe('code run node', () => {
  it('passes stdout through and does not block on exit 0', async () => {
    const out = await runWith(
      new FakeSandboxAdapter({ stdout: 'sum 4\n', stderr: '', exitCode: 0, timedOut: false }),
      [runNode('r', { language: 'javascript', manualCode: 'console.log(2+2)' })]
    );
    const node = out.get('r');
    expect(node?.status).toBe('done');
    expect(node?.output).toContain('sum 4');
    expect(node?.output).toContain('exit 0');
    expect(node?.metrics?.image).toBe('node:22-alpine');
  });

  it('blocks on a non-zero exit and shows stderr', async () => {
    const out = await runWith(
      new FakeSandboxAdapter({
        stdout: '',
        stderr: 'TypeError: x is not a function',
        exitCode: 1,
        timedOut: false,
      }),
      [runNode('r', { language: 'javascript', manualCode: 'x()' })]
    );
    expect(out.get('r')?.status).toBe('blocked');
    expect(out.get('r')?.output).toContain('TypeError');
  });

  it('blocks on timeout', async () => {
    const out = await runWith(
      new FakeSandboxAdapter({ stdout: '', stderr: 'killed', exitCode: 124, timedOut: true }),
      [runNode('r', { language: 'python', manualCode: 'while True: pass', timeoutMs: 1000 })]
    );
    expect(out.get('r')?.status).toBe('blocked');
    expect(out.get('r')?.metrics?.timedOut).toBe(true);
  });

  it('refuses plainly when the build has no sandbox', async () => {
    const out = await runWith(new WebAdapter(), [
      runNode('r', { language: 'javascript', manualCode: 'console.log(1)' }),
    ]);
    const node = out.get('r');
    expect(node?.output).toContain('[NO SANDBOX]');
    expect(node?.metrics?.mode).toBe('unavailable');
    expect(node?.status).not.toBe('blocked'); // nothing failed; the capability is absent
  });

  it('blocks an empty code box instead of running a blank container', async () => {
    const out = await runWith(
      new FakeSandboxAdapter({ stdout: '', stderr: '', exitCode: 0, timedOut: false }),
      [runNode('r', { language: 'javascript', manualCode: '' })]
    );
    expect(out.get('r')?.status).toBe('blocked');
    expect(out.get('r')?.output).toContain('[NO CODE]');
  });
});
