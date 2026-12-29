import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  isTextImportableRelPath,
  listMountedDirEntries,
  listMountedDirFiles,
  normalizeRelPath,
  readFromMountedDir,
  registerMountedDirectory,
  writeToMountedDir,
  type FsDirectoryHandleLike,
  type FsFileHandleLike,
  type FsHandleLike,
} from '@/adapters/webStorage';
import {
  buildGoogleWorkspaceAuthUrl,
  buildOpenRouterAuthUrl,
  sha256Base64Url,
} from '@/adapters/webOAuth';
import {
  consumeAnthropicSseStream,
  consumeGeminiSseStream,
  consumeOllamaNdjsonStream,
  consumeOpenAiSseStream,
} from '@/adapters/webStreamParsers';
import type { StreamChunk } from '@/adapters/types';

function makeStream(chunks: string[]): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const c of chunks) {
        controller.enqueue(enc.encode(c));
      }
      controller.close();
    },
  });
}

function makeFakeFsDir(name: string): FsDirectoryHandleLike {
  const dirs = new Map<string, FsDirectoryHandleLike>();
  const files = new Map<string, { content: string }>();

  const makeFileHandle = (fname: string, entry: { content: string }): FsFileHandleLike => ({
    kind: 'file',
    name: fname,
    async getFile() {
      return new File([entry.content], fname, { type: 'text/plain' });
    },
    async createWritable() {
      let buf = '';
      return {
        async write(data) {
          buf += typeof data === 'string' ? data : '';
        },
        async close() {
          entry.content = buf;
        },
      };
    },
  });

  return {
    kind: 'directory',
    name,
    async *entries(): AsyncIterableIterator<[string, FsHandleLike]> {
      for (const [k, d] of dirs.entries()) yield [k, d];
      for (const [k, f] of files.entries()) yield [k, makeFileHandle(k, f)];
    },
    async getDirectoryHandle(sub, opts) {
      let found = dirs.get(sub);
      if (!found) {
        if (!opts?.create) throw new Error(`Missing dir ${sub}`);
        found = makeFakeFsDir(sub);
        dirs.set(sub, found);
      }
      return found;
    },
    async getFileHandle(fname, opts) {
      let found = files.get(fname);
      if (!found) {
        if (!opts?.create) throw new Error(`Missing file ${fname}`);
        found = { content: '' };
        files.set(fname, found);
      }
      return makeFileHandle(fname, found);
    },
  };
}

describe('Web-First streaming, File System Access Binder, and PWA assets', () => {
  it('streams Ollama NDJSON deltas and thinking tokens incrementally', async () => {
    const chunks: StreamChunk[] = [];
    const res = await consumeOllamaNdjsonStream(
      makeStream([
        '{"message":{"thinking":"Checking canon"},"done":false}\n{"message":{"content":"The "},"do',
        'ne":false}\n{"message":{"content":"harbour slept."},"done":true}\n',
      ]),
      (c) => chunks.push(c)
    );
    expect(res.text).toBe('The harbour slept.');
    expect(res.thinking).toBe('Checking canon');
    expect(chunks.some((c) => c.delta === 'The ')).toBe(true);
    expect(chunks.some((c) => c.done)).toBe(true);
  });

  it('streams OpenAI / OpenRouter / Nous SSE chunks including reasoning deltas', async () => {
    const chunks: StreamChunk[] = [];
    const res = await consumeOpenAiSseStream(
      makeStream([
        'data: {"choices":[{"delta":{"reasoning_content":"Plan beat 1"}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"Hello "}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"Graphite"}}]}\n\n',
        'data: [DONE]\n\n',
      ]),
      (c) => chunks.push(c)
    );
    expect(res.text).toBe('Hello Graphite');
    expect(res.thinking).toBe('Plan beat 1');
    expect(chunks.at(-1)?.done).toBe(true);
  });

  it('streams Anthropic and Gemini SSE chunks accurately', async () => {
    const antChunks: StreamChunk[] = [];
    const ant = await consumeAnthropicSseStream(
      makeStream([
        'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"thinking_delta","thinking":"Step 1"}}\n\n',
        'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Draft ready."}}\n\n',
      ]),
      (c) => antChunks.push(c)
    );
    expect(ant.text).toBe('Draft ready.');
    expect(ant.thinking).toBe('Step 1');

    const gemChunks: StreamChunk[] = [];
    const gem = await consumeGeminiSseStream(
      makeStream([
        'data: {"candidates":[{"content":{"parts":[{"text":"Reasoning...","thought":true}]}}]}\n\n',
        'data: {"candidates":[{"content":{"parts":[{"text":"Final "},{"text":"prose."}]}}]}\n\n',
      ]),
      (c) => gemChunks.push(c)
    );
    expect(gem.text).toBe('Final prose.');
    expect(gem.thinking).toBe('Reasoning...');
    expect(gemChunks.at(-1)?.done).toBe(true);
  });

  it('reads, writes, lists, and guards File System Access mounted folders', async () => {
    const root = makeFakeFsDir('NovelProject');
    const key = registerMountedDirectory(root);
    expect(key).toBe('fsa://NovelProject');

    await writeToMountedDir(root, 'chapters/ch01.md', '# Chapter One\nRain fell.');
    await writeToMountedDir(root, 'notes.txt', 'Keep pacing tight.');

    expect(await readFromMountedDir(root, 'chapters/ch01.md')).toBe('# Chapter One\nRain fell.');
    const files = await listMountedDirFiles(root);
    expect(files).toEqual(['chapters/ch01.md', 'notes.txt']);

    const topEntries = await listMountedDirEntries(root);
    expect(topEntries[0]).toMatchObject({ name: 'chapters', isDir: true });
    expect(topEntries[1]).toMatchObject({ name: 'notes.txt', isDir: false });

    expect(() => normalizeRelPath('../secret.txt')).toThrow(/Path traversal rejected/);
  });

  it('ships valid PWA manifest and safe offline service worker', () => {
    const manifest = JSON.parse(
      readFileSync(resolve(process.cwd(), 'public/manifest.webmanifest'), 'utf8')
    ) as { name: string; display: string; shortcuts?: unknown[]; icons?: Array<{ src: string; type: string }> };
    expect(manifest.name).toBe('Graphite Studio');
    expect(manifest.display).toBe('standalone');
    expect(Array.isArray(manifest.shortcuts) && manifest.shortcuts.length).toBeGreaterThanOrEqual(2);
    expect(manifest.icons?.some((i) => i.src === './pwa-192.png' && i.type === 'image/png')).toBe(true);
    expect(manifest.icons?.some((i) => i.src === './pwa-512.png' && i.type === 'image/png')).toBe(true);

    const sw = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf8');
    expect(sw).toContain('url.origin !== self.location.origin');
    expect(sw).toContain("url.pathname.startsWith('/api/')");
  });

  it('builds valid browser PKCE OpenRouter and Google Workspace OAuth URLs and filters folder imports', async () => {
    const or = await buildOpenRouterAuthUrl('https://sudobot.work/graphite/');
    expect(or.authUrl).toContain('https://openrouter.ai/auth?callback_url=https%3A%2F%2Fsudobot.work%2Fgraphite%2F');
    expect(or.authUrl).toContain('code_challenge_method=S256');
    expect(await sha256Base64Url(or.verifier)).toBe(or.challenge);

    const gw = buildGoogleWorkspaceAuthUrl('12345.apps.googleusercontent.com', 'https://sudobot.work/graphite/');
    expect(gw.authUrl).toContain('response_type=token');
    expect(gw.authUrl).toContain('redirect_uri=https%3A%2F%2Fsudobot.work%2Fgraphite%2F');
    expect(gw.state.startsWith('graphite_google_ws_')).toBe(true);

    expect(isTextImportableRelPath('chapters/ch01.md')).toBe(true);
    expect(isTextImportableRelPath('node_modules/pkg/index.js')).toBe(false);
    expect(isTextImportableRelPath('.git/config')).toBe(false);
    expect(isTextImportableRelPath('assets/video.mp4')).toBe(false);
  });
});
