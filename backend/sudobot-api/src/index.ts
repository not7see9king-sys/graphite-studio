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
  if (expected !== parts[2]) return null;
  const json = atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'));
  const payload = JSON.parse(json) as { exp?: number };
  if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
  return payload;
}

async function hashPassword(password: string, saltHex?: string): Promise<string> {
  const salt = saltHex
    ? new Uint8Array(saltHex.match(/.{2}/g)!.map((h) => parseInt(h, 16)))
    : crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const derived = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, keyMaterial, 256);
  const toHex = (u: Uint8Array) => Array.from(u).map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${toHex(salt)}:${toHex(new Uint8Array(derived))}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [saltHex] = stored.split(':');
  if (!saltHex) return false;
  return (await hashPassword(password, saltHex)) === stored;
}

function jsonResp(data: unknown, status = 200, origin = '*'): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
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
    const origin = request.headers.get('Origin') || env.APP_ORIGIN || '*';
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
      const { email, password, name } = (await request.json()) as { email?: string; password?: string; name?: string };
      if (!email || !password || password.length < 8) {
        return jsonResp({ error: 'Valid email and password (min 8 chars) required.' }, 400, origin);
      }
      const id = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      const pwHash = await hashPassword(password);
      try {
        await env.DB.prepare('INSERT INTO users (id, email, name, password_hash) VALUES (?, ?, ?, ?)')
          .bind(id, email.toLowerCase().trim(), name || email.split('@')[0], pwHash)
          .run();
      } catch {
        return jsonResp({ error: 'An account with that email already exists.' }, 409, origin);
      }
      const token = await createJwt({ sub: id, email: email.toLowerCase().trim(), plan: 'free' }, env.JWT_SECRET);
      return jsonResp({ token, user: { id, email: email.toLowerCase().trim(), name: name || email.split('@')[0], plan: 'free' } }, 201, origin);
    }

    // --- EMAIL SIGN IN ---
    if (request.method === 'POST' && url.pathname === '/api/auth/login') {
      const { email, password } = (await request.json()) as { email?: string; password?: string };
      if (!email || !password) return jsonResp({ error: 'Email and password required.' }, 400, origin);
      const row = await env.DB.prepare('SELECT id, email, name, password_hash, plan FROM users WHERE email = ?')
        .bind(email.toLowerCase().trim())
        .first<{ id: string; email: string; name: string; password_hash: string | null; plan: string }>();
      if (!row || !row.password_hash || !(await verifyPassword(password, row.password_hash))) {
        return jsonResp({ error: 'Invalid email or password.' }, 401, origin);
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
      const statePayload = JSON.stringify({ target, redirect: customRedirect });
      const state = b64url(enc.encode(statePayload));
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
      const rawState = url.searchParams.get('state') || 'web';
      let target = 'web';
      let customRedirect: string | null = null;
      if (rawState === 'desktop' || rawState === 'web') {
        target = rawState;
      } else {
        try {
          const decoded = atob(rawState.replace(/-/g, '+').replace(/_/g, '/'));
          const parsed = JSON.parse(decoded) as { target?: string; redirect?: string | null };
          target = parsed.target === 'desktop' ? 'desktop' : 'web';
          customRedirect = isAllowedWebRedirect(parsed.redirect ?? null);
        } catch {
          target = 'web';
        }
      }
      if (!code) return jsonResp({ error: 'Missing Google OAuth code.' }, 400, origin);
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
      if (target === 'desktop') {
        return Response.redirect(`http://127.0.0.1:1429/oauth/sudobot?auth_token=${encodeURIComponent(jwt)}`, 302);
      }
      if (customRedirect) {
        const cleanBase = customRedirect.split('#')[0];
        return Response.redirect(`${cleanBase}#auth_token=${encodeURIComponent(jwt)}`, 302);
      }
      // Fallback self-contained completion page if no return_to web URL was supplied
      const html = `<!doctype html><html><body style="font-family:system-ui,sans-serif;background:#0b1120;color:#e2e8f0;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:16px"><div style="max-width:480px;width:100%;padding:24px;border:1px solid #1e293b;border-radius:16px;background:#0f172a"><h2 style="margin:0 0 8px;color:#38bdf8">Signed in as ${row.email}</h2><p style="margin:0 0 12px;color:#94a3b8;font-size:13px">Copy this session token and paste it into Graphite Studio -&gt; Account -&gt; Complete with Token:</p><textarea readonly onclick="this.select()" style="width:100%;height:88px;background:#020617;color:#e2e8f0;border:1px solid #334155;border-radius:8px;padding:8px;font-family:monospace;font-size:11px">${jwt}</textarea></div></body></html>`;
      return new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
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
      const msg = err instanceof Error ? err.message : 'Unexpected server error.';
      return jsonResp({ error: msg }, 500, origin);
    }
  },
};
