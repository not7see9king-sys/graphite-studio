export type PlanTier = 'free' | 'pro-lifetime' | 'business' | 'enterprise';

export interface AccountSession {
  email: string;
  name: string;
  provider: 'email' | 'google';
  plan: PlanTier;
  token: string;
  apiBaseUrl: string;
}

export interface PlanDefinition {
  id: PlanTier;
  name: string;
  price: string;
  billingCycle: 'Free' | 'One-Time Payment' | 'Monthly / Annual Subscription';
  stripeMode: 'none' | 'payment' | 'subscription';
  badge: string;
  tagline: string;
  highlights: string[];
}

export const PLAN_CATALOG: PlanDefinition[] = [
  {
    id: 'free',
    name: 'Open-Source Core',
    price: 'Free',
    billingCycle: 'Free',
    stripeMode: 'none',
    badge: 'MIT / Open Core',
    tagline: 'Full creative writing & local AI canvas forever.',
    highlights: [
      'Unlimited canvas nodes, local Ollama/llama-server & BYO API keys',
      'Writing Standards Gate, Voice DNA, Zen Editor (.md/.docx/.pdf/.fountain)',
      'Reusable Memory Banks, Zero-AI Folder Learning & D&D Live DM Table',
      'Built-in Themes, Reactive Styles, Ribbons & free community packages',
    ],
  },
  {
    id: 'pro-lifetime',
    name: 'Pro Creator (No Business Nodes)',
    price: 'Available at V1.0 Launch',
    billingCycle: 'One-Time Payment',
    stripeMode: 'payment',
    badge: 'V1.0 Edition',
    tagline: 'Built for novelists, screenwriters, researchers, TTRPG GMs, and solo creators.',
    highlights: [
      'Offline Batch Manuscript Runner (audit/rewrite 50 chapters overnight)',
      'Local Vector Vault Search (cross-book embeddings via nomic-embed-text)',
      'Model A/B Benchmarking, EPUB / Print-Ready Typesetting & Creator Themes/Styles',
      'Marketplace Creator Publishing (share your own Themes, Styles & Node Packs)',
    ],
  },
  {
    id: 'business',
    name: 'Personal Business & Practice',
    price: 'Available at V1.0 Launch',
    billingCycle: 'Monthly / Annual Subscription',
    stripeMode: 'subscription',
    badge: 'V1.0 Edition',
    tagline: 'For solo attorneys, accountants, consultants, agencies, HR, real estate & finance ops.',
    highlights: [
      'Legal Discovery & Contradiction Suite (Bates stamping, Track Changes .docx)',
      'Finance, Payroll & Tax Reconciliation (.xlsx formulas, SQLite/CSV ledgers)',
      'Full Google Workspace (Drive/Docs/Gmail threads) + In-App Email & Web Sync',
      'Encrypted Cloud Sync on sudobot.work (Desktop + Web + Mobile PWA)',
    ],
  },
  {
    id: 'enterprise',
    name: 'Enterprise & Teams',
    price: 'Available at V1.0 Launch',
    billingCycle: 'Monthly / Annual Subscription',
    stripeMode: 'subscription',
    badge: 'V1.0 Edition',
    tagline: 'For law firms, financial institutions, healthcare admin, and publishing houses.',
    highlights: [
      'SSO/SAML, Role-Based Access, Shared Team Memory Banks & Story/Case Codexes',
      'Cryptographically Signed Execution Audit Trails (model, prompt & source hashes)',
      'Private On-Prem LLM Gateway & Zero-Retention Compliance Routing',
      'Custom ERP / CRM / SharePoint / QuickBooks / Xero Connectors + SLA Support',
    ],
  },
];

const ACCOUNT_KEY = 'graphite_account_session_v1';
const API_URL_KEY = 'graphite_api_base_url_v1';

export function getDefaultApiBaseUrl(): string {
  if (typeof localStorage !== 'undefined') {
    const saved = localStorage.getItem(API_URL_KEY);
    if (saved && saved.trim()) return saved.trim().replace(/\/$/, '');
  }
  const envUrl = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL;
  return (envUrl || 'https://api.sudobot.work').replace(/\/$/, '');
}

export function saveApiBaseUrl(url: string): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(API_URL_KEY, url.trim().replace(/\/$/, ''));
}

export function loadAccountSession(): AccountSession | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(ACCOUNT_KEY);
    return raw ? (JSON.parse(raw) as AccountSession) : null;
  } catch {
    return null;
  }
}

export function persistAccountSession(session: AccountSession | null): void {
  if (typeof localStorage === 'undefined') return;
  if (!session) localStorage.removeItem(ACCOUNT_KEY);
  else localStorage.setItem(ACCOUNT_KEY, JSON.stringify(session));
}

export async function signInOrSignUpEmail(params: {
  mode: 'login' | 'signup';
  email: string;
  password: string;
  name?: string;
  apiBaseUrl: string;
}): Promise<AccountSession> {
  const endpoint = `${params.apiBaseUrl.replace(/\/$/, '')}/api/auth/${params.mode}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: params.email.trim(),
      password: params.password,
      name: params.name?.trim() || params.email.split('@')[0],
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    token?: string;
    user?: { email: string; name: string; plan?: PlanTier };
  };
  if (!res.ok || !data.token || !data.user) {
    throw new Error(data.error || `Authentication failed (HTTP ${res.status}).`);
  }
  return {
    email: data.user.email,
    name: data.user.name,
    provider: 'email',
    plan: data.user.plan ?? 'free',
    token: data.token,
    apiBaseUrl: params.apiBaseUrl,
  };
}

export async function fetchAuthMe(apiBaseUrl: string, token: string): Promise<AccountSession> {
  const cleanBase = apiBaseUrl.replace(/\/$/, '');
  const res = await fetch(`${cleanBase}/api/auth/me`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token.trim()}`,
    },
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    user?: { email: string; name?: string; plan?: PlanTier; provider?: 'email' | 'google' };
  };
  if (!res.ok || !data.user?.email) {
    throw new Error(data.error || `Session verification failed (HTTP ${res.status}).`);
  }
  return {
    email: data.user.email,
    name: data.user.name || data.user.email.split('@')[0],
    provider: data.user.provider ?? 'google',
    plan: data.user.plan ?? 'free',
    token: token.trim(),
    apiBaseUrl: cleanBase,
  };
}

export async function createStripeCheckoutUrl(params: {
  apiBaseUrl: string;
  token?: string;
  planId?: PlanTier;
  packageId?: string;
}): Promise<string> {
  const res = await fetch(`${params.apiBaseUrl.replace(/\/$/, '')}/api/billing/checkout`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(params.token ? { Authorization: `Bearer ${params.token}` } : {}),
    },
    body: JSON.stringify({
      planId: params.planId,
      packageId: params.packageId,
      successUrl: 'https://sudobot.work/graphite/?checkout=success',
      cancelUrl: 'https://sudobot.work/graphite/?checkout=cancelled',
    }),
  });
  const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !data.url) {
    throw new Error(data.error || `Stripe checkout failed (HTTP ${res.status}).`);
  }
  return data.url;
}

export async function createStripePortalUrl(apiBaseUrl: string, token: string): Promise<string> {
  const res = await fetch(`${apiBaseUrl.replace(/\/$/, '')}/api/billing/portal`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ returnUrl: 'https://sudobot.work/graphite/' }),
  });
  const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !data.url) {
    throw new Error(data.error || `Stripe portal failed (HTTP ${res.status}).`);
  }
  return data.url;
}
