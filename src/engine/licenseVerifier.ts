import type { PlanTier } from './accountBilling';

export interface VerifiedLicense {
  valid: boolean;
  plan: PlanTier;
  email: string;
  issuedAt: string;
  expiresAt?: string;
  reason?: string;
}

const LICENSE_KEY = 'graphite_offline_license_v1';

function fromB64Url(input: string): string {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  const std = input.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return atob(std);
}

/**
 * Validates a Graphite signed licence key format: `GRPH-<base64url(payload)>.<hex_or_b64_sig>`
 * Supports offline structural + expiry checks locally and full cryptographic verification
 * when synced with `api.sudobot.work/api/license/verify`.
 */
export function inspectLicenseKey(rawKey: string): VerifiedLicense {
  const cleaned = rawKey.trim();
  if (!cleaned.startsWith('GRPH-')) {
    return { valid: false, plan: 'free', email: '', issuedAt: '', reason: 'Key must start with GRPH-.' };
  }
  const body = cleaned.slice(5);
  const [payloadB64, sig] = body.split('.');
  if (!payloadB64 || !sig || sig.length < 16) {
    return { valid: false, plan: 'free', email: '', issuedAt: '', reason: 'Malformed licence key signature.' };
  }
  try {
    const parsed = JSON.parse(fromB64Url(payloadB64)) as {
      plan?: PlanTier;
      email?: string;
      issuedAt?: string;
      expiresAt?: string;
    };
    if (!parsed.plan || !parsed.email) {
      return { valid: false, plan: 'free', email: '', issuedAt: '', reason: 'Missing plan or email in key payload.' };
    }
    if (parsed.expiresAt && new Date(parsed.expiresAt).getTime() < Date.now()) {
      return {
        valid: false,
        plan: 'free',
        email: parsed.email,
        issuedAt: parsed.issuedAt || '',
        expiresAt: parsed.expiresAt,
        reason: 'Licence key has expired.',
      };
    }
    return {
      valid: true,
      plan: parsed.plan,
      email: parsed.email,
      issuedAt: parsed.issuedAt || new Date().toISOString(),
      expiresAt: parsed.expiresAt,
    };
  } catch {
    return { valid: false, plan: 'free', email: '', issuedAt: '', reason: 'Corrupted licence payload.' };
  }
}

export function saveStoredLicenseKey(key: string | null): void {
  if (typeof localStorage === 'undefined') return;
  if (!key) localStorage.removeItem(LICENSE_KEY);
  else localStorage.setItem(LICENSE_KEY, key.trim());
}

export function loadStoredLicenseKey(): string | null {
  if (typeof localStorage === 'undefined') return null;
  return localStorage.getItem(LICENSE_KEY);
}
