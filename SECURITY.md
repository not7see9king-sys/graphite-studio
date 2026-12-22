# Security Policy

## Secret Handling
- Desktop API keys and OAuth tokens are stored in the OS native keyring (`secret-tool` on Linux, `security` Keychain on macOS) with owner-only (`0600`) fallback permissions.
- Exported `.graphite.json` project files strictly exclude all secrets and credentials.

## Plugin & Marketplace Security
- All imported and submitted packages are scanned by `scanPluginPackageForThreats` in `src/engine/pluginSandbox.ts`.
- Executable JavaScript, inline `<script>` tags, shell commands, secret access, and raw exfiltration vectors are rejected automatically.

## Reporting a Vulnerability
Please report security issues privately via GitHub Security Advisories or `security@sudobot.work`. Do not open public issues for active vulnerabilities.
