export const APP_VERSION = '0.9.0-beta';
export const GITHUB_REPO = 'not7see9king-sys/graphite-studio';
export const GITHUB_RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases`;
const LAST_SEEN_VERSION_KEY = 'graphite_last_seen_version_v1';

export interface ReleaseNotesEntry {
  version: string;
  date: string;
  title: string;
  highlights: string[];
  fixes: string[];
}

export const BUILT_IN_RELEASE_NOTES: ReleaseNotesEntry[] = [
  {
    version: '0.9.0-beta',
    date: '2026-12-24',
    title: 'Graphite Studio Beta Edition Vault, Live Academy Benchmarks & Self-Updater',
    highlights: [
      'Beta Edition Vault: 9 curated complete suites, 50 colour themes, 15 multi-layer SVG ribbon connectors, and 10 pointer-tracked reactive surface modes.',
      'Writing Craft Academy Real Results: read all 6 Philosophy of Writing benchmark runs live and load any of the 5 completed 10-node canvas snapshots in one click.',
      'In-App Self-Updater & What\'s New Changelog: automatic background release notifications, one-click download/install/restart, and post-update release notes pop-up.',
      'Graphics & GPU Acceleration Settings: instant Smooth / Ultra-Fast / High Visuals render modes plus persisted Desktop WebView Hardware GPU toggle.',
      '5 New Built-In Skills (12 total): Legal Discovery, Academic Research, Screenplay Director, Copywriting Strategist, and Memoir Biographer, plus Zero-AI Craft Diagnostics in Zen Editor.',
    ],
    fixes: [
      'Zen Focus Editor .md, .txt, .fountain, and .docx exports now open your native OS Save As picker so you choose where files are saved.',
      'Fixed Read Aloud on Desktop via native OS speech engines (espeak-ng/spd-say on Linux, say on macOS, System.Speech on Windows) and fixed hidden toasts behind Zen Editor.',
      'Fixed Selection Polish buttons so clicking never drops your highlighted text and automatically targets the current paragraph if nothing is highlighted.',
      'Hardened api.sudobot.work Google Sign-In & email auth backend with strong JWT signing and clean error handling.',
    ],
  },
];

export interface AvailableUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  isUpdateAvailable: boolean;
  releaseName: string;
  releaseUrl: string;
  publishedAt: string;
  releaseNotes: string;
  matchedAsset: {
    name: string;
    downloadUrl: string;
    sizeBytes: number;
    /** Published SHA-256 digest (`sha256:<hex>` normalised to hex). Required to install. */
    sha256: string | null;
  } | null;
}

function parseSemverParts(raw: string): { major: number; minor: number; patch: number; pre: string } {
  const cleaned = raw.trim().replace(/^v/i, '');
  const [core, pre = ''] = cleaned.split('-', 2);
  const [maj = 0, min = 0, pat = 0] = core.split('.').map((n) => Number(n) || 0);
  return { major: maj, minor: min, patch: pat, pre: pre.toLowerCase() };
}

/**
 * Returns true if `remote` is strictly newer than `current`.
 * Example: 0.9.1-beta > 0.9.0-beta, 0.9.0 > 0.9.0-beta, 1.0.0 > 0.9.0-beta.
 */
export function isNewerVersion(remote: string, current: string): boolean {
  const r = parseSemverParts(remote);
  const c = parseSemverParts(current);
  if (r.major !== c.major) return r.major > c.major;
  if (r.minor !== c.minor) return r.minor > c.minor;
  if (r.patch !== c.patch) return r.patch > c.patch;
  if (!r.pre && c.pre) return true; // stable release beats prerelease of same number
  if (r.pre && !c.pre) return false;
  return r.pre > c.pre;
}

function detectClientOs(): 'linux' | 'windows' | 'macos' {
  if (typeof navigator === 'undefined') return 'linux';
  const ua = `${navigator.userAgent} ${navigator.platform || ''}`.toLowerCase();
  if (ua.includes('win')) return 'windows';
  if (ua.includes('mac') || ua.includes('darwin')) return 'macos';
  return 'linux';
}

interface GithubReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
  /** GitHub publishes `sha256:<hex>` per asset; older assets may omit it. */
  digest?: string | null;
}

interface GithubReleasePayload {
  tag_name?: string;
  name?: string;
  html_url?: string;
  published_at?: string;
  body?: string;
  draft?: boolean;
  assets?: GithubReleaseAsset[];
}

/** Accepts `sha256:<hex>`, `sha256=<hex>` or bare hex; returns lowercase hex or null. */
export function normaliseDigest(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const body = raw.trim().replace(/^sha256[:=]/i, '').trim().toLowerCase();
  return /^[0-9a-f]{64}$/.test(body) ? body : null;
}

function pickBestAssetForOs(
  assets: GithubReleaseAsset[],
  os: 'linux' | 'windows' | 'macos'
): GithubReleaseAsset | null {
  if (!assets.length) return null;
  const pick = (pred: (name: string) => boolean) => assets.find((a) => pred(a.name.toLowerCase()));
  let chosen: GithubReleaseAsset | undefined;

  if (os === 'linux') {
    chosen =
      pick((n) => n.endsWith('.appimage')) ??
      pick((n) => n.endsWith('.deb')) ??
      pick((n) => n.endsWith('.rpm'));
  } else if (os === 'windows') {
    chosen = pick((n) => n.endsWith('.exe')) ?? pick((n) => n.endsWith('.msi'));
  } else {
    chosen = pick((n) => n.endsWith('.dmg'));
  }
  return chosen ?? null;
}

/** Parses a `sha256sum`-style manifest (hex, two spaces, filename) for one asset. */
export function parseSha256Sums(manifest: string, assetName: string): string | null {
  for (const rawLine of manifest.split('\n')) {
    const match = rawLine.trim().match(/^([0-9a-fA-F]{64})\s+\*?(.+)$/);
    if (!match) continue;
    if (match[2].trim() === assetName) return normaliseDigest(match[1]);
  }
  return null;
}

/**
 * Resolves the digest for the chosen asset, preferring GitHub's own per-asset `digest`.
 * Falls back to a published `SHA256SUMS`/`SHA256SUMS.txt` release asset so older
 * releases can still be installed without weakening the fail-closed check.
 */
async function resolvePublishedDigest(
  assets: GithubReleaseAsset[],
  chosen: GithubReleaseAsset
): Promise<string | null> {
  const direct = normaliseDigest(chosen.digest);
  if (direct) return direct;
  const sums = assets.find((a) => /^sha256sums(\.txt)?$/i.test(a.name));
  if (!sums) return null;
  try {
    const res = await fetch(sums.browser_download_url, { headers: { Accept: 'text/plain' } });
    if (!res.ok) return null;
    return parseSha256Sums(await res.text(), chosen.name);
  } catch {
    return null;
  }
}

export async function checkForStudioUpdate(currentVersion = APP_VERSION): Promise<AvailableUpdateInfo> {
  const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=6`, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) {
    throw new Error(`GitHub Releases check returned HTTP ${res.status}.`);
  }
  const list = (await res.json()) as GithubReleasePayload[];
  const latest = Array.isArray(list) ? list.find((r) => !r.draft && r.tag_name) : undefined;

  if (!latest || !latest.tag_name) {
    return {
      currentVersion,
      latestVersion: currentVersion,
      isUpdateAvailable: false,
      releaseName: `Graphite Studio v${currentVersion}`,
      releaseUrl: GITHUB_RELEASES_URL,
      publishedAt: BUILT_IN_RELEASE_NOTES[0].date,
      releaseNotes: BUILT_IN_RELEASE_NOTES[0].highlights.map((h) => `- ${h}`).join('\n'),
      matchedAsset: null,
    };
  }

  const latestVersion = latest.tag_name.replace(/^v/i, '');
  const os = detectClientOs();
  const assets = latest.assets ?? [];
  const chosen = pickBestAssetForOs(assets, os);
  return {
    currentVersion,
    latestVersion,
    isUpdateAvailable: isNewerVersion(latestVersion, currentVersion),
    releaseName: latest.name || `Graphite Studio v${latestVersion}`,
    releaseUrl: latest.html_url || GITHUB_RELEASES_URL,
    publishedAt: latest.published_at || '',
    releaseNotes: latest.body || '',
    matchedAsset: chosen
      ? {
          name: chosen.name,
          downloadUrl: chosen.browser_download_url,
          sizeBytes: chosen.size,
          sha256: await resolvePublishedDigest(assets, chosen),
        }
      : null,
  };
}

/**
 * Detects whether the user just launched a newer version after updating.
 * Returns true only when a previous version was stored and differs from `currentVersion`.
 */
export function checkVersionJustUpdated(currentVersion = APP_VERSION): {
  justUpdated: boolean;
  previousVersion: string | null;
} {
  if (typeof localStorage === 'undefined') return { justUpdated: false, previousVersion: null };
  const prev = localStorage.getItem(LAST_SEEN_VERSION_KEY);
  if (!prev) {
    localStorage.setItem(LAST_SEEN_VERSION_KEY, currentVersion);
    return { justUpdated: false, previousVersion: null };
  }
  if (prev !== currentVersion) {
    return { justUpdated: true, previousVersion: prev };
  }
  return { justUpdated: false, previousVersion: prev };
}

export function markCurrentVersionSeen(currentVersion = APP_VERSION): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(LAST_SEEN_VERSION_KEY, currentVersion);
  }
}