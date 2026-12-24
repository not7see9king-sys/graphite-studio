# Build Graphite Studio for Windows (.msi + .exe NSIS installer)
# Prerequisites: Node.js 20+, Rust (rustup), Visual Studio C++ Build Tools, WebView2 (built into Windows 10/11)
$ErrorActionPreference = "Stop"

Set-Location (Join-Path $PSScriptRoot "..\..")
npm ci
npm run typecheck
npm test
npm run tauri build -- --bundles msi,nsis

Write-Host "Windows installers created under src-tauri\target\release\bundle\msi\ and ...\nsis\"
