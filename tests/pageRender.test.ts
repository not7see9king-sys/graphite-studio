import { describe, expect, it } from 'vitest';
import { WebAdapter } from '@/adapters/webAdapter';
import { runDagPipeline } from '@/engine/dagRunner';
import type { StudioNode } from '@/engine/types';

/**
 * Page Render (Obscura) node contract.
 *
 * The real renderer is proven in Rust against live pages; these tests prove the node's
 * behaviour: what it reports per mode, that a private-host refusal blocks instead of
 * retrying, and that the browser build degrades to the plain fetcher rather than pretending.
 */

const config = { provider: 'offline' as const };

const node = (fields: Record<string, string | number | boolean>): StudioNode => ({
  id: 'p',
  type: 'proseNode',
  position: { x: 0, y: 0 },
  data: { nodeType: 'pageRender', title: 'Page Render', fields },
});

const runWith = async (adapter: WebAdapter, fields: Record<string, string | number | boolean>) => {
  const out = await runDagPipeline({
    nodes: [node(fields)],
    edges: [],
    mode: 'architect',
    engineConfig: config as never,
    adapter,
  });
  return out.get('p');
};

class RenderAdapter extends WebAdapter {
  constructor(private readonly behaviour: 'ok' | 'refuse' | 'boom', private readonly payload: {
    text?: string;
    imagePath?: string;
    imageBytes?: number;
  } = {}) {
    super();
  }
  async renderPage(request: { url: string; mode: string }) {
    if (this.behaviour === 'refuse') {
      throw new Error(
        'refused: http://127.0.0.1:1429/health points at a private or loopback host. The renderer is not allowed to reach your own machine.'
      );
    }
    if (this.behaviour === 'boom') throw new Error('could not start Obscura at /x: No such file');
    return {
      url: request.url,
      mode: request.mode,
      text: this.payload.text ?? 'Rendered body text.',
      imageBase64: null,
      imagePath: this.payload.imagePath ?? null,
      imageBytes: this.payload.imageBytes ?? 0,
      durationMs: 1234,
      renderer: 'obscura @ /home/notseeking/.local/bin/obscura',
      truncated: false,
    };
  }
}

describe('page render node', () => {
  it('returns rendered text and names the engine', async () => {
    const out = await runWith(new RenderAdapter('ok', { text: 'Statute 12 of 2005 ...' }), {
      url: 'https://example.org/s12',
      mode: 'text',
    });
    expect(out?.status).toBe('done');
    expect(out?.output).toContain('Statute 12 of 2005');
    expect(out?.metrics?.renderer).toBe('obscura');
    expect(out?.metrics?.ms).toBe(1234);
  });

  it('reports the PNG path for screenshot mode', async () => {
    const out = await runWith(
      new RenderAdapter('ok', { text: '', imagePath: '/tmp/graphite-page-1.png', imageBytes: 409600 }),
      { url: 'https://example.org/s12', mode: 'screenshot' }
    );
    expect(out?.output).toContain('/tmp/graphite-page-1.png');
    expect(out?.output).toContain('400 KB');
    expect(out?.metrics?.kb).toBe(400);
  });

  it('blocks when the URL is private rather than retrying', async () => {
    const out = await runWith(new RenderAdapter('refuse'), {
      url: 'http://127.0.0.1:1429/health',
      mode: 'text',
    });
    expect(out?.status).toBe('blocked');
    expect(out?.metrics?.refused).toBe('yes');
    expect(out?.output).toContain('private or loopback');
  });

  it('blocks on a missing renderer binary', async () => {
    const out = await runWith(new RenderAdapter('boom'), { url: 'https://example.org', mode: 'text' });
    expect(out?.status).toBe('blocked');
    expect(out?.output).toContain('could not start Obscura');
  });

  // Per-test budget: the fetch path starves under parallel suite load (passes at ~140 ms
  // in isolation). Fixed budget, not a retry loop, so CI is deterministic.
  it('falls back to the plain fetcher for text when no renderer exists', async () => {
    const out = await runWith(new WebAdapter(), { url: 'https://example.org', mode: 'text' });
    expect(out?.metrics?.mode).toBe('fallback-http');
    expect(out?.metrics?.renderer).toBe('reqwest');
  }, 15000);

  it('refuses to fake a render for modes the fallback cannot serve', async () => {
    const out = await runWith(new WebAdapter(), { url: 'https://example.org', mode: 'screenshot' });
    expect(out?.status).not.toBe('blocked');
    expect(out?.output).toContain('[NO RENDERER]');
    expect(out?.metrics?.mode).toBe('unavailable');
  });

  it('rejects a non-http URL before doing anything', async () => {
    const out = await runWith(new RenderAdapter('ok'), { url: 'file:///etc/passwd', mode: 'text' });
    expect(out?.status).toBe('blocked');
    expect(out?.metrics?.mode).toBe('invalid-url');
  });
});
