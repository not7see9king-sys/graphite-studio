import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { getPlatformAdapter } from '@/adapters';
import {
  APP_VERSION,
  BUILT_IN_RELEASE_NOTES,
  checkForStudioUpdate,
  GITHUB_RELEASES_URL,
  markCurrentVersionSeen,
  type AvailableUpdateInfo,
} from '@/engine/releaseNotes';
import { useStudioStore } from '@/store/useStudioStore';

export function UpdateModal() {
  const availableUpdate = useStudioStore((s) => s.availableUpdate);
  const setAvailableUpdate = useStudioStore((s) => s.setAvailableUpdate);
  const updateModalTab = useStudioStore((s) => s.updateModalTab);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const showToast = useStudioStore((s) => s.showToast);

  const [tab, setTab] = useState<'updates' | 'whatsnew'>(updateModalTab);
  const [checking, setChecking] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleClose = () => {
    markCurrentVersionSeen(APP_VERSION);
    setActiveModal(null);
  };

  const handleCheckNow = async () => {
    setChecking(true);
    setStatusMessage(null);
    try {
      const info: AvailableUpdateInfo = await checkForStudioUpdate(APP_VERSION);
      setAvailableUpdate(info);
      setStatusMessage(
        info.isUpdateAvailable
          ? `Update available: v${info.latestVersion} (${info.releaseName}).`
          : `You are up to date on Graphite Studio v${APP_VERSION}.`
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Unable to reach GitHub Releases right now.');
    } finally {
      setChecking(false);
    }
  };

  const handleInstallAndRestart = async () => {
    const adapter = getPlatformAdapter();
    if (!availableUpdate?.matchedAsset) {
      await adapter.openExternalUrl(availableUpdate?.releaseUrl || GITHUB_RELEASES_URL);
      showToast('Opened Graphite Studio Releases page.');
      return;
    }
    // Fail closed: an artifact with no published SHA-256 is never executed automatically.
    if (!availableUpdate.matchedAsset.sha256) {
      const message =
        'This release did not publish a SHA-256 digest, so the in-app installer will not run it. Download it manually from the Releases page.';
      setStatusMessage(message);
      showToast(message);
      await adapter.openExternalUrl(availableUpdate.releaseUrl || GITHUB_RELEASES_URL);
      return;
    }
    setInstalling(true);
    setProgress(5);
    setStatusMessage(`Downloading ${availableUpdate.matchedAsset.name}...`);
    try {
      const result = await adapter.installUpdateAndRestart(
        availableUpdate.matchedAsset.downloadUrl,
        availableUpdate.matchedAsset.name,
        availableUpdate.matchedAsset.sha256,
        (pct) => setProgress(pct)
      );
      setProgress(100);
      setStatusMessage(result.message);
      showToast(result.message);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Update installation failed.';
      setStatusMessage(msg);
      showToast(msg);
    } finally {
      setInstalling(false);
    }
  };

  const currentNotes = BUILT_IN_RELEASE_NOTES[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
      onClick={handleClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Graphite Studio Updates &amp; What&apos;s New
              </h2>
              <p className="text-xs text-slate-400">
                Installed version: <strong className="text-slate-200">v{APP_VERSION}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="Close updates modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 border-b border-slate-800 bg-slate-950/60 px-6 py-2.5 text-xs">
          <button
            type="button"
            onClick={() => setTab('updates')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium ${
              tab === 'updates'
                ? 'bg-sky-500 font-semibold text-slate-950'
                : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Download className="h-3.5 w-3.5" />
            Check for Updates
            {availableUpdate?.isUpdateAvailable && (
              <span className="rounded-full bg-emerald-400 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                New
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('whatsnew')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium ${
              tab === 'whatsnew'
                ? 'bg-emerald-500 font-semibold text-slate-950'
                : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            What&apos;s New in v{APP_VERSION}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'updates' ? (
            <div className="space-y-4 text-xs">
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-100">
                      {availableUpdate?.isUpdateAvailable
                        ? `New Release Available: v${availableUpdate.latestVersion}`
                        : `Graphite Studio v${APP_VERSION}`}
                    </div>
                    <p className="mt-0.5 text-slate-400">
                      {availableUpdate?.isUpdateAvailable
                        ? 'Download, install, and restart automatically. A What\'s New changelog pops up after restart.'
                        : 'Checks GitHub Releases automatically on launch or anytime you click Check Now.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={checking || installing}
                    onClick={() => void handleCheckNow()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                  >
                    {checking ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    Check Now
                  </button>
                </div>

                {statusMessage && (
                  <div className="mt-3 rounded-lg border border-sky-500/35 bg-sky-950/30 px-3 py-2 text-sky-100">
                    {statusMessage}
                  </div>
                )}

                {installing && (
                  <div className="mt-3 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-300">
                      <span>Downloading update package...</span>
                      <span className="font-mono">{progress}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full bg-emerald-400 transition-all duration-200"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                )}

                {availableUpdate?.isUpdateAvailable && (
                  <div className="mt-4 space-y-3 border-t border-slate-800 pt-4">
                    {availableUpdate.releaseNotes && (
                      <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
                        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                          Release Notes (v{availableUpdate.latestVersion})
                        </div>
                        <div className="max-h-40 overflow-y-auto whitespace-pre-wrap text-[11px] leading-relaxed text-slate-300">
                          {availableUpdate.releaseNotes}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={installing}
                        onClick={() => void handleInstallAndRestart()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                      >
                        {installing ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                        {availableUpdate.matchedAsset
                          ? `Update & Restart (${availableUpdate.matchedAsset.name})`
                          : 'Download Update from GitHub'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void getPlatformAdapter().openExternalUrl(availableUpdate.releaseUrl)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-slate-300 hover:bg-slate-700"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        View on GitHub
                      </button>
                    </div>
                  </div>
                )}

                {!availableUpdate?.isUpdateAvailable && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Automatic release notifications enabled
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void getPlatformAdapter().relaunchApp()}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                        title="Restart Graphite Studio cleanly (useful after changing GPU acceleration)"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Restart App
                      </button>
                      <button
                        type="button"
                        onClick={() => void getPlatformAdapter().openExternalUrl(GITHUB_RELEASES_URL)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
                      >
                        <ExternalLink className="h-3 w-3" />
                        All Releases
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/15 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-emerald-200">{currentNotes.title}</div>
                  <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] text-emerald-200">
                    v{currentNotes.version} · {currentNotes.date}
                  </span>
                </div>
                <div className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  New Capabilities
                </div>
                <ul className="mt-1.5 list-disc space-y-1.5 pl-4 leading-relaxed text-slate-200">
                  {currentNotes.highlights.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>

                <div className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  Fixes &amp; Polish
                </div>
                <ul className="mt-1.5 list-disc space-y-1.5 pl-4 leading-relaxed text-slate-300">
                  {currentNotes.fixes.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}