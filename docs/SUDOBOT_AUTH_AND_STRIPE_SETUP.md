# Setting Up Google Sign-In & Stripe Payments on `sudobot.work`

Graphite Studio ships with a ready-to-deploy Cloudflare Workers backend in `backend/sudobot-api/`. During the **v0.9.0-beta**, Google & Email Sign-In are active while paid plan checkouts stay locked until v1.0 launch.

---

## 1. Google Sign-In OAuth 2.0 Setup (`sudobot.work`)

1. Open [Google Cloud Console -> APIs & Services -> Credentials](https://console.cloud.google.com/apis/credentials).
2. Configure the **OAuth Consent Screen** (External):
   - App name: `Graphite Studio`
   - Authorised domain: `sudobot.work`
   - Scopes: `openid`, `email`, `profile`
3. Click **Create Credentials -> OAuth Client ID -> Web Application**:
   - Authorised JavaScript origins: `https://sudobot.work`
   - Authorised redirect URIs (matches `GOOGLE_REDIRECT_URI` in `backend/sudobot-api/wrangler.toml`):
     - `https://sudobot.work/api/auth/google/callback`
4. Copy `Client ID` and `Client Secret`.

---

## 2. Deploy `backend/sudobot-api` on Cloudflare Workers

From `backend/sudobot-api/`:

```bash
cd backend/sudobot-api
npm install
npx wrangler d1 create graphite-sudobot
# Paste the returned database_id into wrangler.toml, then apply schema.sql:
npx wrangler d1 execute graphite-sudobot --remote --file=schema.sql

# Set runtime secrets:
npx wrangler secret put JWT_SECRET
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET

# Deploy to sudobot.work/api/*
npx wrangler deploy
```

Bind a Worker Route in Cloudflare Dashboard -> **Workers Routes**:
- Route: `sudobot.work/api/*` -> Worker: `sudobot-graphite-api`

Once deployed:
- **Web users** clicking **Continue with Google** return to `https://sudobot.work/graphite/#auth_token=<jwt>`, which `App.tsx` verifies via `GET /api/auth/me` and clears from the URL bar automatically.
- **Desktop Tauri users** pass `?target=desktop`, returning cleanly to `http://127.0.0.1:1429/oauth/sudobot?auth_token=<jwt>` (or can paste a sign-in completion token in **Account & Sign-In**).

---

## 3. Stripe Billing Setup (Unlock When Ready for v1.0)

1. In [Stripe Dashboard -> Products](https://dashboard.stripe.com/products), create your paid plans (Test Mode first, then Live Mode) and copy each `price_...` ID:
   - `STRIPE_PRICE_PRO_LIFETIME`: One-time payment (`$49`)
   - `STRIPE_PRICE_BUSINESS_MONTHLY`: Monthly subscription (`$19/mo`)
   - `STRIPE_PRICE_ENTERPRISE_SEAT`: Per-seat monthly subscription (`$49/seat/mo`)
2. Add a Stripe Webhook in **Developers -> Webhooks**:
   - Endpoint URL (matches `backend/sudobot-api/src/index.ts`): `https://sudobot.work/api/billing/webhook`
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
5. **Flip from Beta to v1.0:** Re-enable checkout buttons in `src/studio/AccountBillingModal.tsx` and paid items in `src/studio/MarketplaceModal.tsx`, and flip `pkg-graphite-beta-exclusive` from `tier: 'free'` to `tier: 'paid'` (`$19 One-Time`).
