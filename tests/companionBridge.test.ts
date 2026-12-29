import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error ESM script module without declaration file
import { buildCliCommandSpec, createCompanionBridgeServer, isAllowedOrigin } from '../scripts/graphite-bridge.mjs';

describe('Graphite Studio Local Companion Bridge (graphite-bridge)', () => {
  const testToken = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  let baseUrl = '';
  let closeServer: () => Promise<void> = async () => {};

  beforeAll(async () => {
    const { server } = createCompanionBridgeServer({ token: testToken });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
    closeServer = () => new Promise<void>((resolve) => server.close(() => resolve()));
  });

  afterAll(async () => {
    await closeServer();
  });

  it('enforces strict origin allowlist and Private Network Access headers', async () => {
    expect(isAllowedOrigin('https://sudobot.work')).toBe(true);
    expect(isAllowedOrigin('http://localhost:1420')).toBe(true);
    expect(isAllowedOrigin('http://127.0.0.1:4173')).toBe(true);
    expect(isAllowedOrigin('https://evil.example')).toBe(false);

    const allowed = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'https://sudobot.work' },
    });
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get('access-control-allow-origin')).toBe('https://sudobot.work');
    expect(allowed.headers.get('access-control-allow-private-network')).toBe('true');

    const blocked = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'https://evil.example' },
    });
    expect(blocked.status).toBe(200);
    expect(blocked.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('rejects unauthenticated /env requests and serves environment with valid Bearer token', async () => {
    const noAuth = await fetch(`${baseUrl}/env`);
    expect(noAuth.status).toBe(401);

    const badAuth = await fetch(`${baseUrl}/env`, {
      headers: { Authorization: 'Bearer wrong-token' },
    });
    expect(badAuth.status).toBe(401);

    const ok = await fetch(`${baseUrl}/env`, {
      headers: { Authorization: `Bearer ${testToken}` },
    });
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as {
      cliAvailable: Record<string, boolean>;
      ollamaModels: string[];
      nousAuthenticated: boolean;
    };
    expect(typeof body.cliAvailable.hermes).toBe('boolean');
    expect(typeof body.cliAvailable.claude).toBe('boolean');
    expect(typeof body.cliAvailable.codex).toBe('boolean');
    expect(typeof body.cliAvailable.opencode).toBe('boolean');
    expect(Array.isArray(body.ollamaModels)).toBe(true);
  });

  it('builds safe argv arrays for all 4 CLI bridges and Nous Portal via Hermes OAuth', () => {
    const hermes = buildCliCommandSpec({
      provider: 'hermes-cli',
      model: 'hermes-default',
      effort: 'high',
      systemPrompt: 'Sys',
      userPrompt: 'Hi',
    });
    expect(hermes.binName).toBe('hermes');
    expect(hermes.args).toContain('--oneshot');
    expect(hermes.args).toContain('high');

    const nous = buildCliCommandSpec({
      provider: 'nous-portal',
      model: 'Hermes-4-70B',
      effort: 'medium',
      systemPrompt: 'Sys',
      userPrompt: 'Hi',
    });
    expect(nous.binName).toBe('hermes');
    expect(nous.args).toContain('--provider');
    expect(nous.args).toContain('nous');
    expect(nous.args).toContain('Hermes-4-70B');

    const claude = buildCliCommandSpec({
      provider: 'claude-cli',
      model: 'claude-sonnet-4-5',
      systemPrompt: 'Sys',
      userPrompt: 'Hi',
    });
    expect(claude.binName).toBe('claude');
    expect(claude.args).toContain('--model');

    const codex = buildCliCommandSpec({
      provider: 'codex-cli',
      model: 'default',
      systemPrompt: 'Sys',
      userPrompt: 'Hi',
    });
    expect(codex.binName).toBe('codex');
    expect(codex.args[0]).toBe('exec');

    const opencode = buildCliCommandSpec({
      provider: 'opencode-cli',
      model: 'default',
      systemPrompt: 'Sys',
      userPrompt: 'Hi',
    });
    expect(opencode.binName).toBe('opencode');
    expect(opencode.args[0]).toBe('run');
  });
});
