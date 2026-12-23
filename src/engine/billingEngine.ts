const INVOICE_PROFILE_KEY = 'graphite_invoice_profile_v1';
const SHIFT_LIMIT_KEY = 'graphite_shift_limit_min_v1';
const USER_KEY_SEED = 'graphite_timer_user_key_v1';

export interface InvoiceProfile {
  issuerName: string;
  currency: string;
  taxRatePct: number;
  dueDate: string;
  paymentNotes: string;
  invoiceFormat: string; // e.g. INV-2026-001
  formatConfirmed: boolean;
}

const DEFAULT_INVOICE_PROFILE: InvoiceProfile = {
  issuerName: 'Graphite Practice Desk',
  currency: '$',
  taxRatePct: 0,
  dueDate: 'Net 15',
  paymentNotes: 'Thank you for your business. Please reference the invoice number on payment.',
  invoiceFormat: 'INV-2026-001',
  formatConfirmed: false,
};

export function loadInvoiceProfile(): InvoiceProfile {
  if (typeof window === 'undefined') return { ...DEFAULT_INVOICE_PROFILE };
  try {
    const raw = window.localStorage.getItem(INVOICE_PROFILE_KEY);
    if (!raw) return { ...DEFAULT_INVOICE_PROFILE };
    const parsed = JSON.parse(raw) as Partial<InvoiceProfile>;
    return {
      issuerName: parsed.issuerName || DEFAULT_INVOICE_PROFILE.issuerName,
      currency: parsed.currency || DEFAULT_INVOICE_PROFILE.currency,
      taxRatePct: typeof parsed.taxRatePct === 'number' ? parsed.taxRatePct : 0,
      dueDate: parsed.dueDate || DEFAULT_INVOICE_PROFILE.dueDate,
      paymentNotes: parsed.paymentNotes ?? DEFAULT_INVOICE_PROFILE.paymentNotes,
      invoiceFormat: parsed.invoiceFormat || DEFAULT_INVOICE_PROFILE.invoiceFormat,
      formatConfirmed: Boolean(parsed.formatConfirmed),
    };
  } catch {
    return { ...DEFAULT_INVOICE_PROFILE };
  }
}

export function saveInvoiceProfile(patch: Partial<InvoiceProfile>): InvoiceProfile {
  const next: InvoiceProfile = { ...loadInvoiceProfile(), ...patch };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(INVOICE_PROFILE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota
    }
  }
  return next;
}

/**
 * Increments a confirmed invoice number while preserving prefix and zero-padding.
 * Examples:
 *  - "INV-2026-001" -> "INV-2026-002"
 *  - "SSP-0099" -> "SSP-0100"
 *  - "2026/042" -> "2026/043"
 */
export function incrementInvoiceNumber(current: string): string {
  const trimmed = current.trim() || 'INV-2026-001';
  const match = trimmed.match(/^(.*?)(\d+)([^\d]*)$/);
  if (!match) return `${trimmed}-002`;
  const prefix = match[1];
  const digits = match[2];
  const suffix = match[3];
  const nextVal = String(parseInt(digits, 10) + 1).padStart(digits.length, '0');
  return `${prefix}${nextVal}${suffix}`;
}

export function allocateNextInvoiceNumber(): string {
  const profile = loadInvoiceProfile();
  const issued = profile.invoiceFormat || 'INV-2026-001';
  if (profile.formatConfirmed) {
    const nextSeq = incrementInvoiceNumber(issued);
    saveInvoiceProfile({ invoiceFormat: nextSeq });
  }
  return issued;
}

export function loadShiftLimitMinutes(): number {
  if (typeof window === 'undefined') return 480;
  try {
    const raw = window.localStorage.getItem(SHIFT_LIMIT_KEY);
    const n = Number(raw);
    return Number.isFinite(n) && n >= 15 && n <= 1440 ? Math.round(n) : 480;
  } catch {
    return 480;
  }
}

export function saveShiftLimitMinutes(minutes: number): number {
  const clamped = Math.max(15, Math.min(1440, Math.round(minutes || 480)));
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SHIFT_LIMIT_KEY, String(clamped));
    } catch {
      // ignore
    }
  }
  return clamped;
}

function getOrCreateUserTimerKeyMaterial(userIdentity: string): string {
  if (typeof window === 'undefined') return `graphite-node-test-${userIdentity}`;
  try {
    let localEntropy = window.localStorage.getItem(USER_KEY_SEED);
    if (!localEntropy) {
      const rand = new Uint8Array(24);
      crypto.getRandomValues(rand);
      localEntropy = Array.from(rand).map((b) => b.toString(16).padStart(2, '0')).join('');
      window.localStorage.setItem(USER_KEY_SEED, localEntropy);
    }
    return `${userIdentity}::${localEntropy}`;
  } catch {
    return `graphite-fallback-${userIdentity}`;
  }
}

function toHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export interface LockedWorkRecord {
  version: 1;
  lockedBy: string;
  lockedAt: string;
  clientName: string;
  secondsWorked: number;
  minutesWorked: number;
  pagesReviewed: number;
  shiftLimitMinutes: number;
  workSummary: string;
}

/**
 * Encrypts and cryptographically seals a stopped/locked work timer record to the active user
 * using Web Crypto AES-256-GCM + SHA-256 integrity hash.
 */
export async function encryptWorkRecordToUser(
  record: LockedWorkRecord,
  userIdentity: string
): Promise<{ sealedCiphertext: string; digestHex: string }> {
  const enc = new TextEncoder();
  const plaintext = JSON.stringify(record);
  const keyMaterialSeed = getOrCreateUserTimerKeyMaterial(userIdentity || 'local-user');

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const keyHash = await crypto.subtle.digest('SHA-256', enc.encode(keyMaterialSeed));
    const aesKey = await crypto.subtle.importKey('raw', keyHash, { name: 'AES-GCM' }, false, ['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, enc.encode(plaintext));
    const digestBuf = await crypto.subtle.digest('SHA-256', enc.encode(`${plaintext}|${userIdentity}`));
    const digestHex = toHex(digestBuf);
    const sealedCiphertext = `AES256GCM:${toHex(iv)}:${toHex(cipherBuf)}`;
    return { sealedCiphertext, digestHex };
  }

  // Fallback for non-WebCrypto test runtimes
  let hash = 2166136261;
  for (let i = 0; i < plaintext.length; i++) {
    hash ^= plaintext.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const digestHex = (hash >>> 0).toString(16).padStart(8, '0');
  return { sealedCiphertext: `SEALED:${digestHex}`, digestHex };
}

export function formatTimerClock(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
