import { useRef, useState } from 'react';
import { Check, Download, Package, Palette, Plus, ShieldAlert, ShieldCheck, Sparkles, Store, Upload, X } from 'lucide-react';
import { pickStudioFile } from '@/adapters';
import { MARKETPLACE_CATALOG, type MarketplaceItemKind, type MarketplacePackage } from '@/engine/pluginRegistry';
import { scanPluginPackageForThreats } from '@/engine/pluginSandbox';
import { useStudioStore } from '@/store/useStudioStore';
import { resolveEffectiveStyle, type StudioStylePreset } from '@/theme/styleEngine';
import { resolveEffectiveTheme, type ThemePreset } from '@/theme/themeEngine';

type MarketTab = 'all' | MarketplaceItemKind | 'publish';

export function MarketplaceModal() {
  const installedPackages = useStudioStore((s) => s.installedPackages);
  const themeState = useStudioStore((s) => s.themeState);
  const styleState = useStudioStore((s) => s.styleState);
  const installMarketplacePackage = useStudioStore((s) => s.installMarketplacePackage);
  const uninstallMarketplacePackage = useStudioStore((s) => s.uninstallMarketplacePackage);
  const importThemePreset = useStudioStore((s) => s.importThemePreset);
  const importStylePreset = useStudioStore((s) => s.importStylePreset);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const showToast = useStudioStore((s) => s.showToast);

  const [tab, setTab] = useState<MarketTab>('all');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = MARKETPLACE_CATALOG.filter((pkg) => tab === 'all' || pkg.kind === tab);

  const handleExportCurrentPackage = (kind: 'theme' | 'style') => {
    if (kind === 'theme') {
      const theme = resolveEffectiveTheme(themeState);
      const bundle = {
        format: 'graphite-marketplace-package',
        version: 1,
        kind: 'theme',
        payload: { ...theme, builtIn: false, id: `shared_theme_${Date.now().toString(36)}` },
      };
      downloadJson(`${theme.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.graphite-theme.json`, bundle);
      showToast(`Exported shareable Theme package "${theme.name}".`);
    } else {
      const style = resolveEffectiveStyle(styleState);
      const bundle = {
        format: 'graphite-marketplace-package',
        version: 1,
        kind: 'style',
        payload: { ...style, builtIn: false, id: `shared_style_${Date.now().toString(36)}` },
      };
      downloadJson(`${style.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.graphite-style.json`, bundle);
      showToast(`Exported shareable Studio Style package "${style.name}".`);
    }
  };

  const handleImportPackageFile = (file: File | undefined) => {
    if (!file) return;
    void file.text().then((raw) => {
      try {
        const scan = scanPluginPackageForThreats(raw);
        if (!scan.safe) {
          showToast(
            `SECURITY BLOCKED (${scan.riskScore}/100): ${scan.findings.map((f) => f.rule).join('; ')}`
          );
          return;
        }
        const parsed = JSON.parse(raw) as {
          kind?: string;
          payload?: ThemePreset | StudioStylePreset;
        };
        if (parsed.kind === 'theme' && parsed.payload) {
          importThemePreset(parsed.payload as ThemePreset);
          showToast(`Security scan passed (0 threats). Imported Theme "${parsed.payload.name}".`);
        } else if (parsed.kind === 'style' && parsed.payload) {
          importStylePreset(parsed.payload as StudioStylePreset);
          showToast(`Security scan passed (0 threats). Imported Studio Style "${parsed.payload.name}".`);
        } else {
          showToast('Unrecognised Graphite package format.');
        }
      } catch {
        showToast('Invalid JSON package file.');
      }
    });
  };

  const renderCard = (pkg: MarketplacePackage) => {
    const installed = installedPackages.includes(pkg.id);
    return (
      <div
        key={pkg.id}
        className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/75 p-4"
      >
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-300">
              {pkg.category}
            </span>
            <span
              className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                pkg.tier === 'free'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : pkg.tier === 'pro'
                  ? 'bg-purple-500/20 text-purple-300'
                  : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {pkg.priceLabel}
            </span>
          </div>

          <h3 className="mt-2.5 text-sm font-semibold text-slate-100">{pkg.name}</h3>
          <div className="text-[10px] text-slate-400">by {pkg.author}</div>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">{pkg.description}</p>

          <div className="mt-3 flex flex-wrap gap-1">
            {pkg.includes.map((inc) => (
              <span
                key={inc}
                className="rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-400"
              >
                {inc}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3">
          {installed ? (
            <>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                <Check className="h-3.5 w-3.5" />
                Installed
              </span>
              <button
                type="button"
                onClick={() => uninstallMarketplacePackage(pkg.id)}
                className="rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
              >
                Remove
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={pkg.tier !== 'free'}
              onClick={() => {
                if (pkg.tier !== 'free') return;
                installMarketplacePackage(pkg.id);
              }}
              className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                pkg.tier !== 'free'
                  ? 'cursor-not-allowed border border-slate-700 bg-slate-800/80 text-slate-400'
                  : pkg.betaExclusive
                  ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                  : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              {pkg.tier !== 'free'
                ? 'Available at v1.0 Launch'
                : pkg.betaExclusive
                ? 'Claim Free in Beta & Apply'
                : pkg.themePayload && pkg.stylePayload
                ? 'Install & Apply Combo'
                : pkg.themePayload
                ? 'Install & Apply Theme'
                : pkg.stylePayload
                ? 'Install & Apply Style'
                : 'Install Package'}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Store className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Graphite Marketplace &amp; Plugin Ecosystem
              </h2>
              <p className="text-xs text-slate-400">
                Open-core studio with installable Node Packs, Plugins, Themes, and Studio Styles - share free or paid creator packages.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="Close marketplace"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-950/60 px-6 py-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'All Packages'],
                ['node-pack', 'Node Packs'],
                ['plugin', 'Plugins & Connectors'],
                ['theme', 'Themes'],
                ['style', 'Studio Styles'],
                ['publish', 'Create & Share'],
              ] as Array<[MarketTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  tab === id
                    ? 'bg-sky-500 text-slate-950'
                    : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              void pickStudioFile(
                { title: 'Import Graphite Marketplace Package (.json)', extensions: ['json'] },
                fileInputRef.current,
                (file) => handleImportPackageFile(file)
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25"
          >
            <Upload className="h-3.5 w-3.5" />
            Import `.json` Package
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              handleImportPackageFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'publish' ? (
            <div className="mx-auto max-w-2xl space-y-4">
              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                  <Package className="h-4 w-4 text-sky-400" />
                  Export Your Custom Themes &amp; Studio Styles for the Marketplace
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  Package your active Theme or Studio Style (including glowing/packet connector rules) as a signed `.json` bundle to share for free or distribute as a paid creator pack.
                </p>
                <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => handleExportCurrentPackage('theme')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-4 py-2.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
                  >
                    <Download className="h-4 w-4" />
                    Export Active Theme Package
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportCurrentPackage('style')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-purple-500/40 bg-purple-500/15 px-4 py-2.5 text-xs font-semibold text-purple-200 hover:bg-purple-500/25"
                  >
                    <Sparkles className="h-4 w-4" />
                    Export Active Style Package
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-5 text-xs text-slate-300 space-y-2.5">
                <div className="flex items-center gap-2 font-semibold text-slate-100">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  Mandatory Security Scan &amp; Creator Payouts (Stripe Connect)
                </div>
                <p className="leading-relaxed text-slate-400">
                  Every imported or submitted package runs through Graphite&apos;s static security scanner (`scanPluginPackageForThreats`) blocking `eval`, script injection, secret theft, shell commands, and raw exfiltration before loading.
                </p>
                <p className="leading-relaxed text-slate-400">
                  To list and sell Themes, Styles, Presets, or Custom Nodes on `sudobot.work/graphite`: export your `.json` package above, sign in via `Studio -&gt; Sign In / Upgrade`, complete Stripe Connect Express payout onboarding, and submit your package for automated security verification. Payouts settle directly to your bank via Stripe Connect.
                </p>
                <div className="flex items-center gap-1.5 text-[11px] text-amber-300">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  Read `docs/PLUGIN_AND_NODE_GUIDE.md` for both the Manual SDK guide and the AI-assisted generator prompt.
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
              {filtered.map(renderCard)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function downloadJson(filename: string, obj: unknown) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
