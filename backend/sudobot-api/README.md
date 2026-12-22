# Graphite Studio API (`sudobot.work`)

Cloudflare Workers + D1 backend powering Email Sign-Up/Sign-In, Google Sign-In, Stripe Checkout (One-Time Pro Lifetime + Business/Enterprise Subscriptions), Stripe Customer Portal, and Stripe Webhooks.

## Quick Deploy
1. Create the D1 database and apply schema:
   ```bash
   cd backend/sudobot-api
   npx wrangler d1 create graphite-sudobot
   # Copy database_id into wrangler.toml, then:
   npx wrangler d1 execute graphite-sudobot --remote --file=schema.sql
   ```
2. Set secrets in Cloudflare:
   ```bash
   npx wrangler secret put JWT_SECRET
   npx wrangler secret put GOOGLE_CLIENT_ID
   npx wrangler secret put GOOGLE_CLIENT_SECRET
   npx wrangler secret put STRIPE_SECRET_KEY
   npx wrangler secret put STRIPE_WEBHOOK_SECRET
   npx wrangler secret put STRIPE_PRICE_PRO_LIFETIME
   npx wrangler secret put STRIPE_PRICE_BUSINESS_MONTHLY
   npx wrangler secret put STRIPE_PRICE_ENTERPRISE_SEAT
   ```
3. Deploy Worker & bind custom domain `api.sudobot.work`:
   ```bash
   npx wrangler deploy
   ```
4. Deploy frontend Web/Mobile PWA (`dist/`) to Cloudflare Pages on `sudobot.work`:
   ```bash
   npm run build
   npx wrangler pages deploy dist --project-name graphite-studio
   ```
5. In Stripe Dashboard -> Developers -> Webhooks, add `https://api.sudobot.work/api/billing/webhook` subscribed to `checkout.session.completed` and `customer.subscription.deleted`.
