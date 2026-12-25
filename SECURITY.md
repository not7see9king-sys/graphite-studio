# Security Policy

## Secret Handling
- Desktop API keys and OAuth tokens are stored in the OS native keyring where one is reachable: `secret-tool` (Secret Service) on Linux, `security` (Keychain) on macOS.
- **Windows has no keyring path in this build.** Credentials fall back to `secrets.json` in the per-user app-config directory (`%APPDATA%\studio.graphite.desktop\`), which is ACL-protected by the user profile but stored in plaintext at rest.
- The Unix fallback file is written with owner-only permissions (`0600`). Keys are removed from the fallback file whenever the OS keyring accepted the write.
- The browser build has no OS secrets store: provider keys entered there live in `localStorage` and are readable by anything that can run script on the origin. Use the desktop build for BYO cloud keys.
- Exported `.graphite.json` project files strictly exclude all secrets and credentials.

## Auto-Update Integrity
- Updates are downloaded only from `https://github.com/not7see9king-sys/graphite-studio/releases/download/`. GitHub's shared CDN hosts (`objects.githubusercontent.com`, `release-assets.githubusercontent.com`) serve assets for every repository on the platform and are **not** allowlist entries.
- Every artifact's SHA-256 is verified against the digest published with the release before the file is chmod'd, renamed, or handed to an OS installer. A missing or mismatched digest aborts the install and deletes the download. There is no "continue anyway" path.
- Release builds publish `SHA256SUMS.txt` alongside the installers (`publish-checksums` job) as the fallback for assets where the GitHub API reports no per-asset digest.

## Plugin & Marketplace Security
- Imported and submitted packages pass `scanPluginPackageForThreats` in `src/engine/pluginSandbox.ts`: a static scan for executable JavaScript, inline `<script>` tags, shell commands, secret access, and raw exfiltration vectors.
- The scan is a heuristic filter, not a sandbox. The actual guarantee is architectural: custom nodes are **declarative** — prompt/text templates rendered by `renderSandboxedTemplate`, which performs string substitution only. No package content is ever `eval`'d or executed.

## API Hardening (`api.sudobot.work`)
- Passwords: PBKDF2-HMAC-SHA256 at 600,000 iterations (override with the `PBKDF2_ITERATIONS` secret, minimum 100,000). Legacy 100,000-iteration hashes are verified and silently re-hashed on the next successful login.
- All credential and signature comparisons are constant-time.
- Login and signup failures are throttled in D1 (`auth_throttle`): five failures per email or IP in a 15-minute window locks that key for 15 minutes.
- OAuth `state` is HMAC-signed and time-boxed to 15 minutes; unsigned or replayed states are rejected.
- CORS answers only first-party origins (`sudobot.work`, its subdomains, the Tauri webview origin, and loopback). Unknown origins receive the canonical app origin so the browser blocks the read.
- Server errors return a generic message; internal error text is logged server-side only.

## Container Deployment
- `docker-compose.yml` publishes the container on `127.0.0.1:4173` only. The `/ollama/` reverse proxy is unauthenticated by design — never publish this container on `0.0.0.0`.

## Reporting a Vulnerability
Please report security issues privately via GitHub Security Advisories or `security@sudobot.work`. Do not open public issues for active vulnerabilities.
