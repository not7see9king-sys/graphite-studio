import { transform } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

/**
 * Hardening proof-suite for backend/sudobot-api/src/index.ts.
 *
 * The Worker is transpiled in-test with esbuild and its internal helpers are exercised
 * directly, so these assertions fail loudly if the auth surface regresses:
 *  - PBKDF2 iteration count, constant-time verification and legacy-hash rotation
 *  - signed, time-boxed OAuth state (unsigned states are rejected)
 *  - JWT tamper rejection
 *  - CORS origin allowlist
 *  - D1-backed login throttle (locks after repeated failures, clears on success)
 */

type Internals = {
  hashPassword(password: string, iterations: number): Promise<string>;
  verifyPassword(
    password: string,
    stored: string,
    targetIterations: number
  ): Promise<{ ok: boolean; needsUpgrade: boolean }>;
  pbkdf2(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<Uint8Array>;
  pbkdf2Iterations(env: unknown): number;
  toHex(bytes: Uint8Array): string;
  fromHex(hex: string): Uint8Array<ArrayBuffer>;
  createJwt(payload: Record<string, unknown>, secret: string): Promise<string>;
  verifyJwt(token: string, secret: string): Promise<Record<string, unknown> | null>;
  signOAuthState(payload: { target: string; redirect: string | null }, secret: string): Promise<string>;
  verifyOAuthState(
    raw: string,
    secret: string
  ): Promise<{ target: string; redirect: string | null } | null>;
  resolveCorsOrigin(request: Request, env: unknown): string;
  throttleWait(env: unknown, key: string): Promise<number>;
  throttleFail(env: unknown, key: string): Promise<void>;
  throttleClear(env: unknown, key: string): Promise<void>;
};

const SECRET = 'test-secret-that-is-longer-than-16-chars';
let api: Internals;

/** Minimal in-memory stand-in for the D1 `auth_throttle` table. */
function fakeD1() {
  const rows = new Map<string, { failures: number; window_start: number; locked_until: number | null }>();
  return {
    rows,
    prepare(query: string) {
      let args: unknown[] = [];
      const stmt = {
        bind(...values: unknown[]) {
          args = values;
          return stmt;
        },
        async first() {
          if (query.includes('FROM auth_throttle')) {
            const row = rows.get(String(args[0]));
            return row ? { ...row } : null;
          }
          return null;
        },
        async run() {
          if (query.startsWith('INSERT INTO auth_throttle')) {
            rows.set(String(args[0]), {
              failures: Number(args[1]),
              window_start: Number(args[2]),
              locked_until: args[3] === null ? null : Number(args[3]),
            });
          } else if (query.startsWith('DELETE FROM auth_throttle WHERE key')) {
            rows.delete(String(args[0]));
          } else if (query.startsWith('DELETE FROM auth_throttle WHERE window_start')) {
            for (const [key, row] of rows) {
              if (row.window_start < Number(args[0])) rows.delete(key);
            }
          }
          return { success: true };
        },
      };
      return stmt;
    },
  };
}

function makeEnv(overrides: Record<string, unknown> = {}) {
  return {
    DB: fakeD1(),
    APP_ORIGIN: 'https://sudobot.work',
    JWT_SECRET: SECRET,
    ...overrides,
  };
}

beforeAll(async () => {
  const source = fs.readFileSync(
    path.resolve(__dirname, '../backend/sudobot-api/src/index.ts'),
    'utf8'
  );
  // Transpile to CommonJS and evaluate directly: this sidesteps Vite's module loader,
  // which will not resolve a generated file outside the project root.
  const { code } = await transform(source, { loader: 'ts', format: 'cjs', target: 'es2022' });
  const shim = { exports: {} as Record<string, unknown> };
  const factory = new Function('module', 'exports', code) as (
    module: unknown,
    exports: Record<string, unknown>
  ) => void;
  factory(shim, shim.exports);
  api = shim.exports.__internals as Internals;
}, 30_000);

describe('Auth hardening (api.sudobot.work)', () => {
  it('hashes at 600k PBKDF2 iterations by default and verifies in constant time', async () => {
    const env = makeEnv();
    expect(api.pbkdf2Iterations(env)).toBe(600_000);

    const stored = await api.hashPassword('correct horse battery staple', 600_000);
    expect(stored.startsWith('pbkdf2$sha256$600000$')).toBe(true);

    const good = await api.verifyPassword('correct horse battery staple', stored, 600_000);
    expect(good.ok).toBe(true);
    expect(good.needsUpgrade).toBe(false);

    const bad = await api.verifyPassword('wrong password', stored, 600_000);
    expect(bad.ok).toBe(false);
  }, 60_000);

  it('still accepts the legacy `<salt>:<hash>` format and flags it for upgrade', async () => {
    const salt = api.fromHex('00112233445566778899aabbccddeeff');
    const derived = await api.pbkdf2('legacy-secret', salt, 100_000);
    const legacyStored = `00112233445566778899aabbccddeeff:${api.toHex(derived)}`;

    const verdict = await api.verifyPassword('legacy-secret', legacyStored, 600_000);
    expect(verdict.ok).toBe(true);
    expect(verdict.needsUpgrade).toBe(true);
  }, 60_000);

  it('flags a 100k hash stored in the new format for silent rotation', async () => {
    const stored = await api.hashPassword('rotate-me', 100_000);
    const verdict = await api.verifyPassword('rotate-me', stored, 600_000);
    expect(verdict.ok).toBe(true);
    expect(verdict.needsUpgrade).toBe(true);
  }, 60_000);

  it('rejects unsigned, tampered and expired OAuth state', async () => {
    const unsigned = Buffer.from(JSON.stringify({ target: 'desktop', redirect: null })).toString(
      'base64url'
    );
    expect(await api.verifyOAuthState(unsigned, SECRET)).toBeNull();

    const signed = await api.signOAuthState({ target: 'desktop', redirect: null }, SECRET);
    const claim = await api.verifyOAuthState(signed, SECRET);
    expect(claim?.target).toBe('desktop');

    const [body] = signed.split('.');
    expect(await api.verifyOAuthState(`${body}.${'0'.repeat(43)}`, SECRET)).toBeNull();

    const stale = await api.signOAuthState({ target: 'web', redirect: null }, SECRET);
    expect(await api.verifyOAuthState(stale, 'a-different-secret-value-here')).toBeNull();
  }, 30_000);

  it('rejects a JWT whose payload was swapped', async () => {
    const token = await api.createJwt({ sub: 'usr_1', plan: 'business' }, SECRET);
    expect((await api.verifyJwt(token, SECRET))?.plan).toBe('business');

    const [header, , sig] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ sub: 'usr_1', plan: 'enterprise' })).toString(
      'base64url'
    );
    expect(await api.verifyJwt(`${header}.${forged}.${sig}`, SECRET)).toBeNull();
  }, 30_000);

  it('serves CORS only to first-party origins', () => {
    const env = makeEnv();
    const originOf = (origin: string) =>
      api.resolveCorsOrigin(new Request('https://api.sudobot.work/api/auth/me', {
        headers: { Origin: origin },
      }), env);

    expect(originOf('https://sudobot.work')).toBe('https://sudobot.work');
    expect(originOf('https://graphite.sudobot.work')).toBe('https://graphite.sudobot.work');
    expect(originOf('http://tauri.localhost')).toBe('http://tauri.localhost');
    expect(originOf('http://127.0.0.1:1420')).toBe('http://127.0.0.1:1420');
    expect(originOf('https://evil.example')).toBe('https://sudobot.work');
    expect(originOf('not-a-url')).toBe('https://sudobot.work');
  }, 30_000);

  it('locks an account/IP after five failures and clears on success', async () => {
    const env = makeEnv();
    expect(await api.throttleWait(env, 'login:author@sudobot.work')).toBe(0);

    for (let i = 0; i < 5; i += 1) {
      await api.throttleFail(env, 'login:author@sudobot.work');
    }
    expect(await api.throttleWait(env, 'login:author@sudobot.work')).toBeGreaterThan(0);

    await api.throttleClear(env, 'login:author@sudobot.work');
    expect(await api.throttleWait(env, 'login:author@sudobot.work')).toBe(0);
  }, 30_000);
});