/**
 * Graphite Studio Backend API for sudobot.work (Cloudflare Workers + D1 + Stripe + Google OAuth)
 * Endpoints:
 *  - POST /api/auth/signup
 *  - POST /api/auth/login
 *  - GET  /api/auth/google
 *  - GET  /api/auth/google/callback
 *  - GET  /api/auth/me
 *  - POST /api/billing/checkout   (Stripe One-Time Pro & Business/Enterprise Subscriptions)
 *  - POST /api/billing/portal     (Stripe Customer Billing Portal)
 *  - POST /api/billing/webhook    (Stripe Webhook with HMAC-SHA256 verification)
 */

interface Env {
  DB: D1Database;
  APP_ORIGIN: string;
  GOOGLE_REDIRECT_URI: string;
  BETA_UPLOADS_DISABLED?: string;
  /** Optional PBKDF2 iteration override (min 100_000). Defaults to 600_000. */
  PBKDF2_ITERATIONS?: string;
  JWT_SECRET: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  STRIPE_SECRET_KEY: string;
  STRIPE_WEBHOOK_SECRET: string;
  STRIPE_PRICE_PRO_LIFETIME: string;
  STRIPE_PRICE_BUSINESS_MONTHLY: string;
  STRIPE_PRICE_ENTERPRISE_SEAT: string;
}

const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hmacSign(secret: string, data: string): Promise<string> {
  const safeSecret = (secret || '').trim();
  if (safeSecret.length < 16) {
    throw new Error('Server JWT_SECRET is missing or too short. Configure JWT_SECRET in Wrangler secrets.');
  }
  const key = await crypto.subtle.importKey('raw', enc.encode(safeSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data));
  return b64url(new Uint8Array(sig));
}

async function createJwt(payload: Record<string, unknown>, secret: string): Promise<string> {
  const header = b64url(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const body = b64url(enc.encode(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30 })));
  const sig = await hmacSign(secret, `${header}.${body}`);
  return `${header}.${body}.${sig}`;
}

async function verifyJwt(token: string, secret: string): Promise<Record<string, unknown> | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const expected = await hmacSign(secret, `${parts[0]}.${parts[1]}`);
  if (!constantTimeEqual(expected, parts[2])) return null;
  const json = atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'));
  const payload = JSON.parse(json) as { exp?: number };
  if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
  return payload;
}

const PBKDF2_DEFAULT_ITERATIONS = 600_000;
const PBKDF2_MIN_ITERATIONS = 100_000;
const LEGACY_PBKDF2_ITERATIONS = 100_000;

function pbkdf2Iterations(env: Env): number {
  const raw = Number(env.PBKDF2_ITERATIONS ?? '');
  if (Number.isFinite(raw) && raw >= PBKDF2_MIN_ITERATIONS) return Math.floor(raw);
  return PBKDF2_DEFAULT_ITERATIONS;
}

const toHex = (u: Uint8Array) => Array.from(u).map((b) => b.toString(16).padStart(2, '0')).join('');

function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const pairs = hex.match(/.{2}/g) ?? [];
  return new Uint8Array(pairs.map((h) => parseInt(h, 16)));
}

async function pbkdf2(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number
): Promise<Uint8Array> {
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return new Uint8Array(derived);
}

/** Stored format: pbkdf2$sha256$<iterations>$<saltHex>$<hashHex> */
async function hashPassword(password: string, iterations: number): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derived = await pbkdf2(password, salt, iterations);
  return `pbkdf2$sha256$${iterations}$${toHex(salt)}$${toHex(derived)}`;
}

/**
 * Verifies against the iteration-aware format and the legacy `<salt>:<hash>` (100k) format.
 * Reports needsUpgrade so the caller can silently re-hash a legacy credential on login.
 */
async function verifyPassword(
  password: string,
  stored: string,
  targetIterations: number
): Promise<{ ok: boolean; needsUpgrade: boolean }> {
  const parts = stored.split('$');
  if (parts[0] === 'pbkdf2' && parts.length === 5) {
    const iterations = Number(parts[2]);
    if (!Number.isFinite(iterations) || iterations < 1) return { ok: false, needsUpgrade: false };
    const actual = toHex(await pbkdf2(password, fromHex(parts[3]), iterations));
    return { ok: constantTimeEqual(actual, parts[4]), needsUpgrade: iterations < targetIterations };
  }
  const legacy = stored.split(':');
  if (legacy.length === 2 && legacy[0] && legacy[1]) {
    const actual = toHex(await pbkdf2(password, fromHex(legacy[0]), LEGACY_PBKDF2_ITERATIONS));
    return { ok: constantTimeEqual(actual, legacy[1]), needsUpgrade: true };
  }
  return { ok: false, needsUpgrade: false };
}

function jsonResp(
  data: unknown,
  status = 200,
  origin = '*',
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '600',
      Vary: 'Origin',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      ...extraHeaders,
    },
  });
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

const FALLBACK_ORIGIN = 'https://sudobot.work';

/**
 * Only first-party surfaces may read API responses: the sudobot.work web build,
 * Tauri's desktop webview origin, and loopback during local development.
 * Returns the caller's own origin when allowed, otherwise the canonical app origin
 * so the browser blocks the read instead of the API serving data to strangers.
 */
function resolveCorsOrigin(request: Request, env: Env): string {
  const fallback = env.APP_ORIGIN || FALLBACK_ORIGIN;
  const raw = request.headers.get('Origin');
  if (!raw) return fallback;
  let host: string;
  try {
    host = new URL(raw).hostname.toLowerCase();
  } catch {
    return fallback;
  }
  const isProdWeb = host === 'sudobot.work' || host.endsWith('.sudobot.work');
  const isDevWeb = host === '127.0.0.1' || host === 'localhost';
  const isDesktopWebview = host === 'tauri.localhost' || raw.startsWith('tauri://');
  return isProdWeb || isDevWeb || isDesktopWebview ? raw : fallback;
}

function clientIp(request: Request): string {
  return request.headers.get('CF-Connecting-IP') || 'unknown';
}

function escapeHtml(input: string): string {
  return input.replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string
  );
}

// --- AUTH THROTTLE (D1-backed; no Durable Object required) ---
const THROTTLE_WINDOW_SEC = 900;
const THROTTLE_MAX_FAILURES = 5;
const THROTTLE_LOCK_SEC = 900;
const THROTTLE_MAX_AGE_SEC = 86_400;

/** Returns seconds the caller must wait, or 0 when they may proceed. */
async function throttleWait(env: Env, key: string): Promise<number> {
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare(
    'SELECT failures, window_start, locked_until FROM auth_throttle WHERE key = ?'
  )
    .bind(key)
    .first<{ failures: number; window_start: number; locked_until: number | null }>();
  if (!row) return 0;
  if (row.locked_until && row.locked_until > now) return row.locked_until - now;
  if (now - row.window_start >= THROTTLE_WINDOW_SEC) return 0;
  if (row.failures >= THROTTLE_MAX_FAILURES) return THROTTLE_WINDOW_SEC - (now - row.window_start);
  return 0;
}

async function throttleFail(env: Env, key: string): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare('SELECT failures, window_start FROM auth_throttle WHERE key = ?')
    .bind(key)
    .first<{ failures: number; window_start: number }>();
  let failures = 1;
  let windowStart = now;
  if (row && now - row.window_start < THROTTLE_WINDOW_SEC) {
    failures = row.failures + 1;
    windowStart = row.window_start;
  }
  const lockedUntil = failures >= THROTTLE_MAX_FAILURES ? now + THROTTLE_LOCK_SEC : null;
  await env.DB.prepare(
    `INSERT INTO auth_throttle (key, failures, window_start, locked_until) VALUES (?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET
       failures = excluded.failures,
       window_start = excluded.window_start,
       locked_until = excluded.locked_until`
  )
    .bind(key, failures, windowStart, lockedUntil)
    .run();
  // Opportunistic prune keeps the table tiny without a cron trigger.
  await env.DB.prepare('DELETE FROM auth_throttle WHERE window_start < ?')
    .bind(now - THROTTLE_MAX_AGE_SEC)
    .run();
}

async function throttleClear(env: Env, key: string): Promise<void> {
  await env.DB.prepare('DELETE FROM auth_throttle WHERE key = ?').bind(key).run();
}

function throttleResponse(waitSeconds: number, origin: string): Response {
  const minutes = Math.max(1, Math.ceil(waitSeconds / 60));
  return jsonResp(
    { error: `Too many failed attempts. Try again in ${minutes} minute(s).` },
    429,
    origin,
    { 'Retry-After': String(Math.max(1, waitSeconds)) }
  );
}

/** OAuth state is HMAC-signed and time-boxed so it cannot be forged or replayed. */
async function signOAuthState(
  payload: { target: string; redirect: string | null },
  secret: string
): Promise<string> {
  const body = b64url(
    enc.encode(JSON.stringify({ ...payload, iat: Math.floor(Date.now() / 1000) }))
  );
  const sig = await hmacSign(secret, `state.${body}`);
  return `${body}.${sig}`;
}

async function verifyOAuthState(
  raw: string,
  secret: string
): Promise<{ target: string; redirect: string | null } | null> {
  const [body, sig] = raw.split('.');
  if (!body || !sig) return null;
  const expected = await hmacSign(secret, `state.${body}`);
  if (!constantTimeEqual(expected, sig)) return null;
  try {
    const json = atob(body.replace(/-/g, '+').replace(/_/g, '/'));
    const parsed = JSON.parse(json) as { target?: string; redirect?: string | null; iat?: number };
    const age = Math.floor(Date.now() / 1000) - Number(parsed.iat ?? 0);
    if (!Number.isFinite(age) || age > THROTTLE_WINDOW_SEC || age < -60) return null;
    return {
      target: parsed.target === 'desktop' ? 'desktop' : 'web',
      redirect: isAllowedWebRedirect(parsed.redirect ?? null),
    };
  } catch {
    return null;
  }
}

async function verifyStripeWebhook(rawBody: string, sigHeader: string, secret: string): Promise<boolean> {
  const parts = Object.fromEntries(sigHeader.split(',').map((kv) => kv.split('=')));
  if (!parts.t || !parts.v1) return false;
  const ts = Number(parts.t);
  const nowSec = Math.floor(Date.now() / 1000);
  // Reject webhooks older/newer than 5 minutes (replay attack protection)
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > 300) return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, enc.encode(`${parts.t}.${rawBody}`));
  const hex = Array.from(new Uint8Array(mac)).map((b) => b.toString(16).padStart(2, '0')).join('');
  return constantTimeEqual(hex, parts.v1);
}

function isAllowedWebRedirect(candidate: string | null): string | null {
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    if (
      (parsed.protocol === 'http:' && (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost')) ||
      (parsed.protocol === 'https:' && (parsed.hostname === 'sudobot.work' || parsed.hostname.endsWith('.sudobot.work')))
    ) {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = resolveCorsOrigin(request, env);
    const ip = clientIp(request);
    try {

    if (request.method === 'OPTIONS') {
      return jsonResp({ ok: true }, 200, origin);
    }

    // --- BETA UPLOAD RESTRICTION GUARD ---
    const betaUploadsLocked = env.BETA_UPLOADS_DISABLED !== 'false';
    const contentType = (request.headers.get('Content-Type') || '').toLowerCase();
    const isUploadRoute =
      url.pathname.startsWith('/api/upload') ||
      url.pathname.startsWith('/api/files') ||
      url.pathname.startsWith('/api/marketplace/publish') ||
      url.pathname.startsWith('/api/creators/onboard') ||
      request.method === 'PUT' ||
      contentType.includes('multipart/form-data');
    if (betaUploadsLocked && isUploadRoute) {
      return jsonResp(
        {
          error:
            'Uploads and community package publishing are disabled during Graphite Studio v0.9.0-beta and will unlock at v1.0.',
        },
        403,
        origin
      );
    }

    // --- EMAIL SIGN UP ---
    if (request.method === 'POST' && url.pathname === '/api/auth/signup') {
      const signupKey = `signup-ip:${ip}`;
      const signupWait = await throttleWait(env, signupKey);
      if (signupWait > 0) return throttleResponse(signupWait, origin);

      const { email, password, name } = (await request.json()) as { email?: string; password?: string; name?: string };
      const cleanEmail = (email || '').toLowerCase().trim();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || !password || password.length < 8) {
        await throttleFail(env, signupKey);
        return jsonResp({ error: 'Valid email and password (min 8 chars) required.' }, 400, origin);
      }
      const id = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      const pwHash = await hashPassword(password, pbkdf2Iterations(env));
      try {
        await env.DB.prepare('INSERT INTO users (id, email, name, password_hash) VALUES (?, ?, ?, ?)')
          .bind(id, cleanEmail, name || cleanEmail.split('@')[0], pwHash)
          .run();
      } catch {
        return jsonResp({ error: 'An account with that email already exists.' }, 409, origin);
      }
      const token = await createJwt({ sub: id, email: cleanEmail, plan: 'free' }, env.JWT_SECRET);
      return jsonResp(
        { token, user: { id, email: cleanEmail, name: name || cleanEmail.split('@')[0], plan: 'free' } },
        201,
        origin
      );
    }

    // --- EMAIL SIGN IN ---
    if (request.method === 'POST' && url.pathname === '/api/auth/login') {
      const { email, password } = (await request.json()) as { email?: string; password?: string };
      if (!email || !password) return jsonResp({ error: 'Email and password required.' }, 400, origin);

      const cleanEmail = email.toLowerCase().trim();
      const emailKey = `login:${cleanEmail}`;
      const ipKey = `login-ip:${ip}`;
      const [emailWait, ipWait] = await Promise.all([
        throttleWait(env, emailKey),
        throttleWait(env, ipKey),
      ]);
      const wait = Math.max(emailWait, ipWait);
      if (wait > 0) return throttleResponse(wait, origin);

      const row = await env.DB.prepare('SELECT id, email, name, password_hash, plan FROM users WHERE email = ?')
        .bind(cleanEmail)
        .first<{ id: string; email: string; name: string; password_hash: string | null; plan: string }>();

      const targetIterations = pbkdf2Iterations(env);
      const verdict = row?.password_hash
        ? await verifyPassword(password, row.password_hash, targetIterations)
        : { ok: false, needsUpgrade: false };

      if (!row || !row.password_hash || !verdict.ok) {
        await Promise.all([throttleFail(env, emailKey), throttleFail(env, ipKey)]);
        return jsonResp({ error: 'Invalid email or password.' }, 401, origin);
      }

      await Promise.all([throttleClear(env, emailKey), throttleClear(env, ipKey)]);

      if (verdict.needsUpgrade) {
        const upgraded = await hashPassword(password, targetIterations);
        await env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = datetime(\'now\') WHERE id = ?')
          .bind(upgraded, row.id)
          .run();
      }

      const token = await createJwt({ sub: row.id, email: row.email, plan: row.plan }, env.JWT_SECRET);
      return jsonResp({ token, user: { id: row.id, email: row.email, name: row.name, plan: row.plan } }, 200, origin);
    }

    // --- CURRENT AUTHENTICATED USER ---
    if (request.method === 'GET' && url.pathname === '/api/auth/me') {
      const authHeader = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
      const claims = authHeader ? await verifyJwt(authHeader, env.JWT_SECRET) : null;
      if (!claims?.sub) {
        return jsonResp({ error: 'Invalid or expired session token.' }, 401, origin);
      }
      const row = await env.DB.prepare('SELECT id, email, name, plan, google_sub FROM users WHERE id = ?')
        .bind(String(claims.sub))
        .first<{ id: string; email: string; name: string; plan: string; google_sub: string | null }>();
      if (!row) {
        return jsonResp({ error: 'User not found.' }, 404, origin);
      }
      return jsonResp(
        {
          user: {
            id: row.id,
            email: row.email,
            name: row.name,
            plan: row.plan,
            provider: row.google_sub ? 'google' : 'email',
          },
        },
        200,
        origin
      );
    }

    // --- GOOGLE OAUTH REDIRECT (Supports Desktop Loopback & Local/Web Redirects) ---
    if (request.method === 'GET' && url.pathname === '/api/auth/google') {
      const target = url.searchParams.get('target') === 'desktop' ? 'desktop' : 'web';
      const customRedirect = isAllowedWebRedirect(url.searchParams.get('redirect'));
      const state = await signOAuthState({ target, redirect: customRedirect }, env.JWT_SECRET);
      const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      authUrl.searchParams.set('client_id', env.GOOGLE_CLIENT_ID);
      authUrl.searchParams.set('redirect_uri', env.GOOGLE_REDIRECT_URI);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('scope', 'openid email profile');
      authUrl.searchParams.set('prompt', 'select_account');
      authUrl.searchParams.set('state', state);
      return Response.redirect(authUrl.toString(), 302);
    }

    if (request.method === 'GET' && url.pathname === '/api/auth/google/callback') {
      const code = url.searchParams.get('code');
      const rawState = url.searchParams.get('state') || '';
      if (!code) return jsonResp({ error: 'Missing Google OAuth code.' }, 400, origin);
      const stateClaim = await verifyOAuthState(rawState, env.JWT_SECRET);
      if (!stateClaim) {
        return jsonResp(
          { error: 'Invalid or expired OAuth state. Start the sign-in flow again.' },
          400,
          origin
        );
      }
      const target = stateClaim.target;
      const customRedirect = stateClaim.redirect;
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: env.GOOGLE_CLIENT_ID,
          client_secret: env.GOOGLE_CLIENT_SECRET,
          redirect_uri: env.GOOGLE_REDIRECT_URI,
          grant_type: 'authorization_code',
        }),
      });
      const tokData = (await tokenRes.json()) as { access_token?: string; error_description?: string; error?: string };
      if (!tokData.access_token) {
        return jsonResp(
          { error: tokData.error_description || tokData.error || 'Google token exchange failed.' },
          400,
          origin
        );
      }
      const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokData.access_token}` },
      });
      const profile = (await userRes.json()) as { sub?: string; email?: string; name?: string };
      if (!profile.email || !profile.sub) {
        return jsonResp({ error: 'Google account did not return an email address.' }, 400, origin);
      }
      const cleanEmail = profile.email.toLowerCase().trim();
      const displayName = (profile.name || cleanEmail.split('@')[0]).trim();
      let row = await env.DB.prepare('SELECT id, email, name, plan, google_sub FROM users WHERE email = ? OR google_sub = ?')
        .bind(cleanEmail, profile.sub)
        .first<{ id: string; email: string; name: string; plan: string; google_sub: string | null }>();
      if (!row) {
        const id = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
        await env.DB.prepare('INSERT INTO users (id, email, name, google_sub) VALUES (?, ?, ?, ?)')
          .bind(id, cleanEmail, displayName, profile.sub)
          .run();
        row = { id, email: cleanEmail, name: displayName, plan: 'free', google_sub: profile.sub };
      } else if (!row.google_sub) {
        await env.DB.prepare("UPDATE users SET google_sub = ?, updated_at = datetime('now') WHERE id = ?")
          .bind(profile.sub, row.id)
          .run();
      }
      const jwt = await createJwt({ sub: row.id, email: row.email, plan: row.plan }, env.JWT_SECRET);
      // RFC 8252 loopback redirect: the token is delivered to the local desktop bridge
      // in the query string because the bridge reads raw requests, not fragments.
      // Constrained to 127.0.0.1 with no caching and no referrer leak.
      if (target === 'desktop') {
        return new Response(null, {
          status: 302,
          headers: {
            Location: `http://127.0.0.1:1429/oauth/sudobot?auth_token=${encodeURIComponent(jwt)}`,
            'Cache-Control': 'no-store',
            'Referrer-Policy': 'no-referrer',
          },
        });
      }
      // Web returns keep the token in the fragment so it never reaches a server log.
      if (customRedirect) {
        const cleanBase = customRedirect.split('#')[0];
        return new Response(null, {
          status: 302,
          headers: {
            Location: `${cleanBase}#auth_token=${encodeURIComponent(jwt)}`,
            'Cache-Control': 'no-store',
            'Referrer-Policy': 'no-referrer',
          },
        });
      }
      // Fallback self-contained completion page if no return_to web URL was supplied
      const html = `<!doctype html><html><body style="font-family:system-ui,sans-serif;background:#0b1120;color:#e2e8f0;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:16px"><div style="max-width:480px;width:100%;padding:24px;border:1px solid #1e293b;border-radius:16px;background:#0f172a"><h2 style="margin:0 0 8px;color:#38bdf8">Signed in as ${escapeHtml(row.email)}</h2><p style="margin:0 0 12px;color:#94a3b8;font-size:13px">Copy this session token and paste it into Graphite Studio -&gt; Account -&gt; Complete with Token:</p><textarea readonly onclick="this.select()" style="width:100%;height:88px;background:#020617;color:#e2e8f0;border:1px solid #334155;border-radius:8px;padding:8px;font-family:monospace;font-size:11px">${escapeHtml(jwt)}</textarea></div></body></html>`;
      return new Response(html, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'Referrer-Policy': 'no-referrer',
        },
      });
    }

    // --- STRIPE CHECKOUT (PRO ONE-TIME + BUSINESS/ENTERPRISE SUBSCRIPTIONS) ---
    if (request.method === 'POST' && url.pathname === '/api/billing/checkout') {
      const { planId, successUrl, cancelUrl } = (await request.json()) as {
        planId?: string;
        successUrl?: string;
        cancelUrl?: string;
      };
      const authHeader = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
      const claims = authHeader ? await verifyJwt(authHeader, env.JWT_SECRET) : null;

      const priceMap: Record<string, { price: string; mode: 'payment' | 'subscription' }> = {
        'pro-lifetime': { price: env.STRIPE_PRICE_PRO_LIFETIME, mode: 'payment' },
        business: { price: env.STRIPE_PRICE_BUSINESS_MONTHLY, mode: 'subscription' },
        enterprise: { price: env.STRIPE_PRICE_ENTERPRISE_SEAT, mode: 'subscription' },
      };
      const chosen = planId ? priceMap[planId] : null;
      if (!chosen || !chosen.price) {
        return jsonResp({ error: `Unconfigured Stripe price for plan "${planId}".` }, 400, origin);
      }

      const body = new URLSearchParams({
        mode: chosen.mode,
        'line_items[0][price]': chosen.price,
        'line_items[0][quantity]': '1',
        success_url: successUrl || `${env.APP_ORIGIN}/?checkout=success`,
        cancel_url: cancelUrl || `${env.APP_ORIGIN}/?checkout=cancelled`,
        'metadata[plan_id]': planId || '',
      });
      if (claims?.sub) body.set('client_reference_id', String(claims.sub));
      if (claims?.email) body.set('customer_email', String(claims.email));

      const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
      });
      const session = (await stripeRes.json()) as { url?: string; error?: { message?: string } };
      if (!stripeRes.ok || !session.url) {
        return jsonResp({ error: session.error?.message || 'Stripe Checkout error.' }, 400, origin);
      }
      return jsonResp({ url: session.url }, 200, origin);
    }

    // --- STRIPE WEBHOOK (Updates User Plan in D1 Automatically) ---
    if (request.method === 'POST' && url.pathname === '/api/billing/webhook') {
      const rawBody = await request.text();
      const sig = request.headers.get('Stripe-Signature') || '';
      if (!(await verifyStripeWebhook(rawBody, sig, env.STRIPE_WEBHOOK_SECRET))) {
        return jsonResp({ error: 'Invalid Stripe webhook signature.' }, 400, origin);
      }
      const evt = JSON.parse(rawBody) as {
        type: string;
        data: { object: { client_reference_id?: string; customer?: string; metadata?: { plan_id?: string } } };
      };
      if (evt.type === 'checkout.session.completed') {
        const obj = evt.data.object;
        const userId = obj.client_reference_id;
        const planId = obj.metadata?.plan_id || 'pro-lifetime';
        if (userId) {
          await env.DB.prepare("UPDATE users SET plan = ?, stripe_customer_id = ?, updated_at = datetime('now') WHERE id = ?")
            .bind(planId, obj.customer || null, userId)
            .run();
        }
      } else if (evt.type === 'customer.subscription.deleted') {
        const customerId = evt.data.object.customer;
        if (customerId) {
          await env.DB.prepare("UPDATE users SET plan = 'free', updated_at = datetime('now') WHERE stripe_customer_id = ?")
            .bind(customerId)
            .run();
        }
      }
      return jsonResp({ received: true }, 200, origin);
    }

    // --- STRIPE CUSTOMER PORTAL ---
    if (request.method === 'POST' && url.pathname === '/api/billing/portal') {
      const authHeader = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
      const claims = authHeader ? await verifyJwt(authHeader, env.JWT_SECRET) : null;
      if (!claims?.sub) return jsonResp({ error: 'Sign in required.' }, 401, origin);

      const user = await env.DB.prepare('SELECT stripe_customer_id FROM users WHERE id = ?')
        .bind(String(claims.sub))
        .first<{ stripe_customer_id: string | null }>();
      if (!user?.stripe_customer_id) {
        return jsonResp({ error: 'No Stripe customer record yet.' }, 404, origin);
      }

      const portalRes = await fetch('https://api.stripe.com/v1/billing_portal/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          customer: user.stripe_customer_id,
          return_url: `${env.APP_ORIGIN}/`,
        }),
      });
      const portal = (await portalRes.json()) as { url?: string };
      return jsonResp({ url: portal.url }, 200, origin);
    }

    // --- CREATOR PAYOUT ONBOARDING (Stripe Connect Express) ---
    if (request.method === 'POST' && url.pathname === '/api/creators/onboard') {
      const authHeader = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
      const claims = authHeader ? await verifyJwt(authHeader, env.JWT_SECRET) : null;
      if (!claims?.sub || !claims?.email) return jsonResp({ error: 'Sign in required.' }, 401, origin);

      const acctRes = await fetch('https://api.stripe.com/v1/accounts', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          type: 'express',
          email: String(claims.email),
          'capabilities[transfers][requested]': 'true',
        }),
      });
      const acct = (await acctRes.json()) as { id?: string; error?: { message?: string } };
      if (!acctRes.ok || !acct.id) {
        return jsonResp({ error: acct.error?.message || 'Stripe Connect onboarding error.' }, 400, origin);
      }

      const linkRes = await fetch('https://api.stripe.com/v1/account_links', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          account: acct.id,
          refresh_url: `${env.APP_ORIGIN}/graphite/?creator=refresh`,
          return_url: `${env.APP_ORIGIN}/graphite/?creator=connected`,
          type: 'account_onboarding',
        }),
      });
      const link = (await linkRes.json()) as { url?: string };
      return jsonResp({ accountId: acct.id, onboardingUrl: link.url }, 200, origin);
    }

    return jsonResp({ ok: true, service: 'Graphite Studio API (sudobot.work/graphite)' }, 200, origin);
    } catch (err) {
      // Log server-side; never return internal error text to the client.
      console.error('[graphite-api] unhandled', err instanceof Error ? err.stack : err);
      return jsonResp({ error: 'Unexpected server error. Please try again.' }, 500, origin);
    }
  },
};

// Exported for tests/authHardening.test.ts so the auth and CORS logic can be exercised
// directly. This adds no HTTP surface to the Worker.
export const __internals = {
  hashPassword,
  verifyPassword,
  pbkdf2,
  pbkdf2Iterations,
  toHex,
  fromHex,
  createJwt,
  verifyJwt,
  signOAuthState,
  verifyOAuthState,
  resolveCorsOrigin,
  throttleWait,
  throttleFail,
  throttleClear,
};
