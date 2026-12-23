# Setting Up `api.sudobot.work` for Google Sign-In & Stripe Payments

Graphite Studio ships with a ready-to-deploy Cloudflare Workers backend in `backend/sudobot-api/`. During **v0.9.0-beta**:
- **Google Sign-Up / Sign-In** and **Email Sign-Up / Sign-In** are active on `https://api.sudobot.work`.
- **All uploads and community publishing** are blocked at both the UI and API layers (`BETA_UPLOADS_DISABLED = "true"` returns HTTP `403`).
- **Paid Stripe plan checkouts** remain locked until v1.0 launch.

---

## 1. Google Cloud Console OAuth 2.0 Setup (`api.sudobot.work`)

1. Open [Google Cloud Console -> APIs & Services -> Credentials](https://console.cloud.google.com/apis/credentials).
2. Configure **OAuth Consent Screen** (External):
   - App name: `Graphite Studio`
   - Authorised domain: `sudobot.work`
   - Scopes: `openid`, `email`, `profile`
3. Click **Create Credentials -> OAuth Client ID -> Web Application**:
   - **Authorised JavaScript origins:**
     - `https://sudobot.work`
     - `https://api.sudobot.work`
   - **Authorised redirect URIs** (must match `GOOGLE_REDIRECT_URI` in `backend/sudobot-api/wrangler.toml`):
     - `https://api.sudobot.work/api/auth/google/callback`
4. Copy the generated **Client ID** and **Client Secret**.

---

## 2. Deploy `api.sudobot.work` on Cloudflare Workers + D1

1. Make sure `sudobot.work` is active on your Cloudflare account. The `routes` entry in `backend/sudobot-api/wrangler.toml` (`api.sudobot.work`, `custom_domain = true`) automatically creates the DNS record and TLS certificate for `api.sudobot.work` when you deploy.
2. Run these commands from `backend/sudobot-api/`:

```bash
cd backend/sudobot-api
npm install
npx wrangler login

# 1. Create the D1 database (copy the printed database_id into wrangler.toml)
npx wrangler d1 create graphite-sudobot

# 2. Apply the users table schema to remote D1
npx wrangler d1 execute graphite-sudobot --remote --file=schema.sql

# 3. Store runtime secrets (generate JWT_SECRET with: openssl rand -hex 32)
npx wrangler secret put JWT_SECRET
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET

# 4. Deploy live to https://api.sudobot.work
npx wrangler deploy
```

3. Verify the live endpoint:
   ```bash
   curl https://api.sudobot.work/
   # -> {"ok":true,"service":"Graphite Studio API (sudobot.work/graphite)"}
   ```
4. How Sign-In completes automatically:
   - **Desktop Tauri users** click **Continue with Google** -> app opens `https://api.sudobot.work/api/auth/google?target=desktop` -> redirects back to `http://127.0.0.1:1429/oauth/sudobot?auth_token=<jwt>` -> Graphite verifies `/api/auth/me` and stores the session automatically (or paste token fallback).
   - **Web users** return to `https://sudobot.work/graphite/#auth_token=<jwt>`, which `App.tsx` verifies via `GET /api/auth/me` and scrubs from the URL bar.

---

## 3. Beta Upload Lock (Active by Default)

`backend/sudobot-api/wrangler.toml` ships with `BETA_UPLOADS_DISABLED = "true"`. While enabled, `api.sudobot.work` rejects all `PUT` requests, `multipart/form-data` payloads, `/api/upload*`, `/api/files*`, `/api/marketplace/publish*`, and `/api/creators/onboard` with HTTP `403`. In `src/studio/MarketplaceModal.tsx`, the Marketplace package upload button is disabled during Beta.

---

## 4. Stripe Billing Setup (Unlock at v1.0)

1. In [Stripe Dashboard -> Products](https://dashboard.stripe.com/products), create your paid plans (Test Mode first, then Live Mode) and copy each `price_...` ID:
   - `STRIPE_PRICE_PRO_LIFETIME`: One-time payment (`$49`)
   - `STRIPE_PRICE_BUSINESS_MONTHLY`: Monthly subscription (`$19/mo`)
   - `STRIPE_PRICE_ENTERPRISE_SEAT`: Per-seat monthly subscription (`$49/seat/mo`)
2. Add a Stripe Webhook in **Developers -> Webhooks**:
   - Endpoint URL: `https://api.sudobot.work/api/billing/webhook`
   - Events: `checkout.session.completed`, `customer.subscription.deleted`
   - Copy the **Webhook Signing Secret** (`whsec_...`).
3. Store Stripe secrets on your Cloudflare Worker:
   ```bash
   npx wrangler secret put STRIPE_SECRET_KEY
   npx wrangler secret put STRIPE_WEBHOOK_SECRET
   npx wrangler secret put STRIPE_PRICE_PRO_LIFETIME
   npx wrangler secret put STRIPE_PRICE_BUSINESS_MONTHLY
   npx wrangler secret put STRIPE_PRICE_ENTERPRISE_SEAT
   ```
4. Enable **Stripe Customer Portal** under **Settings -> Billing -> Customer portal**.
5. **Flip from Beta to v1.0:** Set `BETA_UPLOADS_DISABLED = "false"` in `wrangler.toml`, re-enable checkout buttons in `src/studio/AccountBillingModal.tsx` and Marketplace publishing in `src/studio/MarketplaceModal.tsx`, and flip `pkg-graphite-beta-exclusive` from `tier: 'free'` to `tier: 'paid'` (`$19 One-Time`).
