# Setting Up Google Sign-In & Stripe Payments on `sudobot.work`

Graphite Studio ships with a ready-to-deploy Cloudflare Workers backend in `backend/sudobot-api/`. During the **v0.9 Beta**, Google & Email Sign-In are active while paid plan checkouts stay locked until v1.0 launch.

---

## 1. Google Sign-In OAuth 2.0 Setup (`sudobot.work`)

1. Open [Google Cloud Console -> APIs & Services -> Credentials](https://console.cloud.google.com/apis/credentials).
2. Configure the **OAuth Consent Screen** (External):
   - App name: `Graphite Studio`
   - User support email & developer contact: your domain email
   - Authorised domain: `sudobot.work`
   - Scopes: `openid`, `email`, `profile`
3. Click **Create Credentials -> OAuth Client ID -> Web Application**:
   - Name: `Graphite Studio Web & Desktop Auth`
   - Authorised JavaScript origins: `https://sudobot.work`
   - Authorised redirect URIs:
     - `https://sudobot.work/api/auth/google/callback`
     - `http://127.0.0.1:1429/oauth/google` (optional for direct Desktop PKCE)
4. Copy `Client ID` and `Client Secret`.

---

## 2. Deploy `backend/sudobot-api` on Cloudflare Workers

From `backend/sudobot-api/`:

```bash
cd backend/sudobot-api
npm install
npx wrangler d1 create graphite-accounts
# Paste the returned database_id into wrangler.toml, then apply schema:
npx wrangler d1 execute graphite-accounts --remote --file=schema.sql

# Set runtime secrets:
npx wrangler secret put JWT_SECRET
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET

# Deploy to sudobot.work/api/*
npx wrangler deploy
```

Bind a Worker Route in Cloudflare Dashboard -> **Workers Routes**:
- Route: `sudobot.work/api/*` -> Worker: `sudobot-api`

Once deployed, users clicking **Continue with Google** inside Graphite Studio (`Studio -> Sign In / Account`) authenticate through `https://sudobot.work/api/auth/google` and return with a signed session token.

---

## 3. Stripe Billing Setup (Unlock When Ready for v1.0)

1. In [Stripe Dashboard -> Products](https://dashboard.stripe.com/products), create your paid plans (Test Mode first, then Live Mode):
   - **Graphite Pro (Lifetime):** One-time payment (e.g. `$49`) -> copy `price_...` ID
   - **Graphite Business:** Recurring monthly/yearly (e.g. `$19/mo`) -> copy `price_...` ID
   - **Graphite Enterprise:** Recurring monthly/yearly (e.g. `$49/seat/mo`) -> copy `price_...` ID
   - *(Optional after Beta)* **Graphite Theme & Style Pack:** One-time `$19` (free to claim during Beta!)
2. Add a Stripe Webhook in **Developers -> Webhooks**:
   - Endpoint URL: `https://sudobot.work/api/stripe/webhook`
   - Events to listen for:
     - `checkout.session.completed`
     - `customer.subscription.updated`
     - `customer.subscription.deleted`
     - `invoice.payment_failed`
   - Copy the **Webhook Signing Secret** (`whsec_...`).
3. Store Stripe secrets on your Cloudflare Worker:
   ```bash
   npx wrangler secret put STRIPE_SECRET_KEY
   npx wrangler secret put STRIPE_WEBHOOK_SECRET
   npx wrangler secret put STRIPE_PRICE_PRO
   npx wrangler secret put STRIPE_PRICE_BUSINESS
   npx wrangler secret put STRIPE_PRICE_ENTERPRISE
   ```
4. Enable **Stripe Customer Portal** under **Settings -> Billing -> Customer portal** so subscribers can cancel or update cards self-serve.
5. **Flip from Beta to v1.0 Commercial Release:**
   - Re-enable the Checkout buttons in `src/studio/AccountBillingModal.tsx` and paid items in `src/studio/MarketplaceModal.tsx`, and flip `pkg-graphite-beta-exclusive` from `tier: 'free'` to `tier: 'paid'` (`$19 One-Time`).
