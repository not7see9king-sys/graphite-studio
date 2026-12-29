// Browser-native OAuth helpers for Web-First Graphite Studio:
// 1) OpenRouter OAuth 2.0 PKCE (pure client-side SHA-256 PKCE -> POST /api/v1/auth/keys, CORS-enabled).
// 2) Google Workspace OAuth 2.0 browser flow (returns #access_token=...&state=graphite_google_workspace).

const OPENROUTER_VERIFIER_KEY = 'graphite_openrouter_pkce_verifier_v1';
const GOOGLE_WORKSPACE_STATE_KEY = 'graphite_google_ws_state_v1';

export function base64UrlEncode(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function generatePkceVerifier(lengthBytes = 48): string {
  const bytes = new Uint8Array(lengthBytes);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

export async function sha256Base64Url(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return base64UrlEncode(new Uint8Array(digest));
}

export function getWebCallbackUrl(): string {
  if (typeof window === 'undefined') return 'https://sudobot.work/graphite/';
  return `${window.location.origin}${window.location.pathname}`;
}

export async function buildOpenRouterAuthUrl(callbackUrl = getWebCallbackUrl()): Promise<{
  authUrl: string;
  verifier: string;
  challenge: string;
}> {
  const verifier = generatePkceVerifier();
  const challenge = await sha256Base64Url(verifier);
  const authUrl =
    `https://openrouter.ai/auth?callback_url=${encodeURIComponent(callbackUrl)}` +
    `&code_challenge=${encodeURIComponent(challenge)}&code_challenge_method=S256`;
  return { authUrl, verifier, challenge };
}

export async function startWebOpenRouterOAuth(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const { authUrl, verifier } = await buildOpenRouterAuthUrl();
  sessionStorage.setItem(OPENROUTER_VERIFIER_KEY, verifier);
  window.location.assign(authUrl);
  return false; // Page is navigating; callback completes on return
}

export async function completeWebOpenRouterOAuthCallback(
  search: string,
  saveSecret: (key: string, value: string) => Promise<void>
): Promise<{ handled: boolean; ok: boolean; message?: string }> {
  if (typeof window === 'undefined') return { handled: false, ok: false };
  const params = new URLSearchParams(search);
  const code = params.get('code');
  const verifier = sessionStorage.getItem(OPENROUTER_VERIFIER_KEY);
  if (!code || !verifier) return { handled: false, ok: false };

  sessionStorage.removeItem(OPENROUTER_VERIFIER_KEY);

  const res = await fetch('https://openrouter.ai/api/v1/auth/keys', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code,
      code_verifier: verifier,
      code_challenge_method: 'S256',
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    return { handled: true, ok: false, message: `OpenRouter OAuth exchange failed (HTTP ${res.status}): ${body}` };
  }
  const data = (await res.json()) as { key?: string };
  const key = (data.key ?? '').trim();
  if (!key) {
    return { handled: true, ok: false, message: 'OpenRouter OAuth response did not include an API key.' };
  }
  await saveSecret('openrouter_api_key', key);
  return { handled: true, ok: true, message: 'Signed in with OpenRouter via OAuth PKCE.' };
}

export function buildGoogleWorkspaceAuthUrl(clientId: string, callbackUrl = getWebCallbackUrl()): {
  authUrl: string;
  state: string;
} {
  const cid = clientId.trim();
  if (!cid) {
    throw new Error('Enter your Google Cloud Web OAuth Client ID first.');
  }
  const state = `graphite_google_ws_${generatePkceVerifier(12)}`;
  const scope = [
    'https://www.googleapis.com/auth/drive.readonly',
    'https://www.googleapis.com/auth/documents.readonly',
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/calendar.events',
  ].join(' ');
  const authUrl =
    `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(cid)}` +
    `&redirect_uri=${encodeURIComponent(callbackUrl)}` +
    `&response_type=token&include_granted_scopes=true&prompt=consent` +
    `&scope=${encodeURIComponent(scope)}&state=${encodeURIComponent(state)}`;
  return { authUrl, state };
}

export async function startWebGoogleWorkspaceOAuth(clientId: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const { authUrl, state } = buildGoogleWorkspaceAuthUrl(clientId);
  sessionStorage.setItem(GOOGLE_WORKSPACE_STATE_KEY, state);
  window.location.assign(authUrl);
  return false; // Page is navigating; callback completes on return
}

export async function completeWebGoogleWorkspaceOAuthCallback(
  hash: string,
  saveSecret: (key: string, value: string) => Promise<void>
): Promise<{ handled: boolean; ok: boolean; message?: string }> {
  if (typeof window === 'undefined') return { handled: false, ok: false };
  const cleanHash = hash.replace(/^#/, '');
  if (!cleanHash) return { handled: false, ok: false };
  const params = new URLSearchParams(cleanHash);
  const state = params.get('state') ?? '';
  const expectedState = sessionStorage.getItem(GOOGLE_WORKSPACE_STATE_KEY);
  if (!state.startsWith('graphite_google_ws_')) return { handled: false, ok: false };

  sessionStorage.removeItem(GOOGLE_WORKSPACE_STATE_KEY);

  if (expectedState && state !== expectedState) {
    return { handled: true, ok: false, message: 'Google Workspace OAuth state mismatch - please retry.' };
  }
  const error = params.get('error');
  if (error) {
    return { handled: true, ok: false, message: `Google Workspace OAuth cancelled: ${error}` };
  }
  const accessToken = (params.get('access_token') ?? '').trim();
  if (!accessToken) {
    return { handled: true, ok: false, message: 'Google Workspace OAuth did not return an access token.' };
  }
  await saveSecret('google_access_token', accessToken);
  return { handled: true, ok: true, message: 'Connected Google Workspace (Drive, Docs, Gmail, Calendar).' };
}
