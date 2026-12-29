import { useState } from 'react';
import {
  Check,
  CreditCard,
  ExternalLink,
  Globe,
  LogIn,
  LogOut,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { getPlatformAdapter } from '@/adapters';
import {
  createStripePortalUrl,
  fetchAuthMe,
  getDefaultApiBaseUrl,
  PLAN_CATALOG,
  saveApiBaseUrl,
  signInOrSignUpEmail,
  type PlanTier,
} from '@/engine/accountBilling';
import { useStudioStore } from '@/store/useStudioStore';

export function AccountBillingModal() {
  const accountSession = useStudioStore((s) => s.accountSession);
  const setAccountSession = useStudioStore((s) => s.setAccountSession);
  const signOutAccount = useStudioStore((s) => s.signOutAccount);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const showToast = useStudioStore((s) => s.showToast);

  const [tab, setTab] = useState<'plans' | 'account'>(accountSession ? 'plans' : 'account');
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [apiBaseUrl, setApiBaseUrl] = useState(accountSession?.apiBaseUrl || getDefaultApiBaseUrl());
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [manualToken, setManualToken] = useState('');
  const [showTokenBox, setShowTokenBox] = useState(false);
  const [busy, setBusy] = useState(false);

  const adapter = getPlatformAdapter();
  const currentPlan: PlanTier = accountSession?.plan ?? 'free';

  const handleEmailAuth = async () => {
    if (!email.trim() || !password.trim()) {
      showToast('Enter both email and password.');
      return;
    }
    setBusy(true);
    saveApiBaseUrl(apiBaseUrl);
    try {
      const session = await signInOrSignUpEmail({
        mode: authMode,
        email,
        password,
        name,
        apiBaseUrl,
      });
      setAccountSession(session);
      showToast(`Signed in as ${session.email} (${session.plan}).`);
      setTab('plans');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to reach sudobot.work auth server.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    saveApiBaseUrl(apiBaseUrl);
    const isDesktop = adapter.target === 'desktop';
    const base = apiBaseUrl.replace(/\/$/, '');
    const url = isDesktop
      ? `${base}/api/auth/google?target=desktop`
      : `${base}/api/auth/google?redirect=${encodeURIComponent(window.location.origin + window.location.pathname)}`;
    if (isDesktop) {
      await adapter.openExternalUrl(url);
      showToast(
        'Opened Google Sign-In in your browser - Desktop will receive the session automatically via local callback.'
      );
    } else {
      window.location.assign(url);
    }
  };

  const handleCompleteWithToken = async () => {
    const cleaned = manualToken.trim().replace(/^#?auth_token=/, '');
    if (!cleaned) {
      showToast('Paste the sign-in completion token first.');
      return;
    }
    setBusy(true);
    saveApiBaseUrl(apiBaseUrl);
    try {
      const session = await fetchAuthMe(apiBaseUrl, cleaned);
      setAccountSession(session);
      setManualToken('');
      setShowTokenBox(false);
      showToast(`Signed in as ${session.email} (${session.plan}).`);
      setTab('plans');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to verify sign-in token.');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenBillingPortal = async () => {
    if (!accountSession?.token) {
      showToast('Sign in first to manage your Stripe billing portal.');
      return;
    }
    setBusy(true);
    try {
      const url = await createStripePortalUrl(apiBaseUrl, accountSession.token);
      await adapter.openExternalUrl(url);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to open Stripe Billing Portal.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <CreditCard className="h-5 w-5 text-sky-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Graphite Beta Account &amp; Plans (`sudobot.work`)
              </h2>
              <p className="text-xs text-slate-400">
                {accountSession
                  ? `Signed in as ${accountSession.email} - Active Plan: ${accountSession.plan}`
                  : 'Google & Email Sign-In active for Beta. Paid plan checkout unlocks at v1.0 launch.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="Close account modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/60 px-6 py-2.5 text-xs">
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setTab('account')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium ${
                tab === 'account' ? 'bg-sky-500 text-slate-950 font-semibold' : 'border border-slate-800 bg-slate-900 text-slate-300'
              }`}
            >
              <User className="h-3.5 w-3.5" />
              Account &amp; Sign-In
            </button>
            <button
              type="button"
              onClick={() => setTab('plans')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium ${
                tab === 'plans' ? 'bg-sky-500 text-slate-950 font-semibold' : 'border border-slate-800 bg-slate-900 text-slate-300'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Plans (Available at V1.0 Launch)
            </button>
          </div>

          {accountSession && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleOpenBillingPortal()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
              >
                <ExternalLink className="h-3 w-3" />
                Stripe Portal
              </button>
              <button
                type="button"
                onClick={() => {
                  signOutAccount();
                  showToast('Signed out of Graphite account.');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 text-[11px] text-rose-300 hover:bg-rose-500/20"
              >
                <LogOut className="h-3 w-3" />
                Sign Out
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'account' ? (
            <div className="mx-auto max-w-md space-y-4">
              {accountSession ? (
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-5 text-xs">
                  <div className="flex items-center gap-2 text-sm font-semibold text-emerald-200">
                    <ShieldCheck className="h-4 w-4" />
                    Signed In ({accountSession.provider})
                  </div>
                  <div className="mt-2 space-y-1 text-slate-200">
                    <div>Name: {accountSession.name}</div>
                    <div>Email: {accountSession.email}</div>
                    <div>Plan: {accountSession.plan}</div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/75 p-5">
                  <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-800 bg-slate-900 p-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setAuthMode('login')}
                      className={`rounded-md py-1.5 font-medium ${
                        authMode === 'login' ? 'bg-sky-500 text-slate-950' : 'text-slate-300'
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => setAuthMode('signup')}
                      className={`rounded-md py-1.5 font-medium ${
                        authMode === 'signup' ? 'bg-sky-500 text-slate-950' : 'text-slate-300'
                      }`}
                    >
                      Create Account
                    </button>
                  </div>

                  {/* Google Sign-In */}
                  <button
                    type="button"
                    onClick={() => void handleGoogleSignIn()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 py-2.5 text-xs font-semibold text-slate-100 hover:border-sky-500/50 hover:bg-slate-800"
                  >
                    <Globe className="h-4 w-4 text-sky-400" />
                    Continue with Google
                  </button>

                  {adapter.target === 'desktop' && (
                    <div className="space-y-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setShowTokenBox((v) => !v)}
                        className="text-[11px] text-sky-400 hover:text-sky-300"
                      >
                        {showTokenBox ? 'Hide manual token completion' : 'Browser did not redirect back? Paste sign-in token'}
                      </button>
                      {showTokenBox && (
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={manualToken}
                            onChange={(e) => setManualToken(e.target.value)}
                            placeholder="Paste token from browser..."
                            className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-[11px] text-slate-100"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleCompleteWithToken()}
                            className="rounded-lg bg-emerald-500 px-2.5 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                          >
                            Verify
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center gap-2 text-[10px] uppercase text-slate-500">
                    <div className="h-px flex-1 bg-slate-800" />
                    or with email
                    <div className="h-px flex-1 bg-slate-800" />
                  </div>

                  {authMode === 'signup' && (
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-300">Display Name</label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your name or studio"
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100"
                      />
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-[11px] text-slate-300">Email</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@domain.com"
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] text-slate-300">Password</label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleEmailAuth();
                      }}
                      placeholder="••••••••"
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleEmailAuth()}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-500 py-2.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                  >
                    {authMode === 'login' ? <LogIn className="h-4 w-4" /> : <Mail className="h-4 w-4" />}
                    {busy ? 'Connecting...' : authMode === 'login' ? 'Sign In with Email' : 'Create Graphite Account'}
                  </button>
                </div>
              )}

              {/* API Endpoint Configuration */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-[11px]">
                <label className="mb-1 block font-medium text-slate-300">Backend API Endpoint (`sudobot.work`)</label>
                <input
                  type="text"
                  value={apiBaseUrl}
                  onChange={(e) => {
                    setApiBaseUrl(e.target.value);
                    saveApiBaseUrl(e.target.value);
                  }}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-[11px] text-slate-200"
                />
                <p className="mt-1 text-[10px] text-slate-500">
                  Deploy `backend/sudobot-api` to Cloudflare Workers with your Stripe &amp; Google OAuth secrets.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-4">
              {PLAN_CATALOG.map((plan) => {
                const isActive = currentPlan === plan.id;
                return (
                  <div
                    key={plan.id}
                    className={`flex flex-col justify-between rounded-xl border p-4 ${
                      isActive
                        ? 'border-emerald-400/70 bg-emerald-500/10'
                        : plan.id === 'business'
                        ? 'border-sky-400/60 bg-sky-500/10'
                        : 'border-slate-800 bg-slate-950/75'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-slate-300">
                          {plan.badge}
                        </span>
                        {isActive && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300">
                            Active
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2.5 text-sm font-bold text-slate-100">{plan.name}</h3>
                      <div className="mt-1.5 flex items-baseline gap-1.5">
                        {plan.id === 'free' ? (
                          <span className="text-xl font-extrabold text-emerald-300">Free Forever</span>
                        ) : (
                          <span className="rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-200">
                            Available at V1.0 Launch
                          </span>
                        )}
                      </div>
                      <p className="mt-2 text-[11px] leading-relaxed text-slate-300">{plan.tagline}</p>

                      <ul className="mt-3 space-y-1.5 text-[11px] text-slate-300">
                        {plan.highlights.map((h) => (
                          <li key={h} className="flex items-start gap-1.5">
                            <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-400" />
                            <span>{h}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-4 border-t border-slate-800 pt-3">
                      {plan.id === 'free' ? (
                        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 py-1.5 text-center text-xs font-semibold text-emerald-200">
                          Included Free (Active in Beta)
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled
                          title="Available at V1.0 Launch"
                          className="flex w-full cursor-not-allowed items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 py-2 text-xs font-semibold text-slate-400"
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          {isActive ? 'Current Plan' : 'Available at V1.0 Launch'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
