import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import {
  BookMarked,
  Bot,
  Calendar,
  ChevronDown,
  Clock,
  Cpu,
  CreditCard,
  Download,
  FolderKanban,
  FolderOpen,
  GraduationCap,
  History,
  LayoutGrid,
  List,
  Loader2,
  Menu,
  Palette,
  Play,
  Plus,
  Sparkles,
  Store,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import { getPlatformAdapter, isTauriRuntime, pickStudioFile } from '@/adapters';
import {
  completeWebGoogleWorkspaceOAuthCallback,
  completeWebOpenRouterOAuthCallback,
} from '@/adapters/webOAuth';
import { applyHostModeToDocument, resolveHostMode, type HostMode } from '@/engine/hostMode';
import { initAgentBridgeClient } from '@/adapters/agentBridgeClient';
import { GraphWorkspace } from '@/canvas/GraphWorkspace';
import { fetchAuthMe, getDefaultApiBaseUrl } from '@/engine/accountBilling';
import { layoutNodesNoOverlap } from '@/engine/layoutGraph';
import { PROVIDER_DEFAULTS } from '@/engine/modelRouter';
import {
  buildProjectBundle,
  loadAutosaveBundle,
  parseProjectBundle,
  recordRecentProject,
  writeAutosaveBundle,
} from '@/engine/projectFile';
import {
  APP_VERSION,
  checkForStudioUpdate,
  checkVersionJustUpdated,
} from '@/engine/releaseNotes';
import {
  loadNotificationSettings,
  playStudioSound,
  saveNotificationSettings,
} from '@/engine/soundEngine';
import { NODE_LIST } from '@/nodes/registry';
import { ALL_PRESETS, getDefaultPreset } from '@/presets';
import { useStudioStore } from '@/store/useStudioStore';
import { ClearConfirmModal } from '@/studio/ClearConfirmModal';
import {
  hasCompletedOnboardingTour,
  OnboardingTourModal,
} from '@/studio/OnboardingTourModal';
import { applyStyleToDocument, resolveEffectiveStyle } from '@/theme/styleEngine';
import { applyThemeToDocument, resolveEffectiveTheme } from '@/theme/themeEngine';

// Conditionally mounted chrome - lazy so the canvas boots without the modal/drawer bulk.
const AcademyDrawer = lazy(() => import('@/studio/AcademyDrawer').then((m) => ({ default: m.AcademyDrawer })));
const AccountBillingModal = lazy(() => import('@/studio/AccountBillingModal').then((m) => ({ default: m.AccountBillingModal })));
const CalendarModal = lazy(() => import('@/studio/CalendarModal').then((m) => ({ default: m.CalendarModal })));
const CodexDrawer = lazy(() => import('@/studio/CodexDrawer').then((m) => ({ default: m.CodexDrawer })));
const CommandPaletteModal = lazy(() => import('@/studio/CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal })));
const CustomGraphWizardModal = lazy(() => import('@/studio/CustomGraphWizardModal').then((m) => ({ default: m.CustomGraphWizardModal })));
const DiffViewerModal = lazy(() => import('@/studio/DiffViewerModal').then((m) => ({ default: m.DiffViewerModal })));
const DocumentImportModal = lazy(() => import('@/studio/DocumentImportModal').then((m) => ({ default: m.DocumentImportModal })));
const EngineSettingsModal = lazy(() => import('@/studio/EngineSettingsModal').then((m) => ({ default: m.EngineSettingsModal })));
const MarketplaceModal = lazy(() => import('@/studio/MarketplaceModal').then((m) => ({ default: m.MarketplaceModal })));
const MobileStackView = lazy(() => import('@/canvas/MobileStackView').then((m) => ({ default: m.MobileStackView })));
const NodePaletteDrawer = lazy(() => import('@/studio/NodePaletteDrawer').then((m) => ({ default: m.NodePaletteDrawer })));
const NoteFullscreenModal = lazy(() => import('@/studio/NoteFullscreenModal').then((m) => ({ default: m.NoteFullscreenModal })));
const PresetGalleryModal = lazy(() => import('@/studio/PresetGalleryModal').then((m) => ({ default: m.PresetGalleryModal })));
const SnapshotsModal = lazy(() => import('@/studio/SnapshotsModal').then((m) => ({ default: m.SnapshotsModal })));
const ThemeStudioModal = lazy(() => import('@/studio/ThemeStudioModal').then((m) => ({ default: m.ThemeStudioModal })));
const UpdateModal = lazy(() => import('@/studio/UpdateModal').then((m) => ({ default: m.UpdateModal })));
const ZenEditorModal = lazy(() => import('@/studio/ZenEditorModal').then((m) => ({ default: m.ZenEditorModal })));


export function App() {
  const projectTitle = useStudioStore((s) => s.projectTitle);
  const projectRoot = useStudioStore((s) => s.projectRoot);
  const nodes = useStudioStore((s) => s.nodes);
  const mode = useStudioStore((s) => s.mode);
  const viewLayout = useStudioStore((s) => s.viewLayout);
  const isRunning = useStudioStore((s) => s.isRunning);
  const activeModal = useStudioStore((s) => s.activeModal);
  const leftDrawerOpen = useStudioStore((s) => s.leftDrawerOpen);
  const rightDrawer = useStudioStore((s) => s.rightDrawer);
  const engineConfig = useStudioStore((s) => s.engineConfig);
  const themeState = useStudioStore((s) => s.themeState);
  const styleState = useStudioStore((s) => s.styleState);
  const accountSession = useStudioStore((s) => s.accountSession);
  const toastMessage = useStudioStore((s) => s.toastMessage);

  const loadPreset = useStudioStore((s) => s.loadPreset);
  const addNode = useStudioStore((s) => s.addNode);
  const tidyLayout = useStudioStore((s) => s.tidyLayout);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const setMode = useStudioStore((s) => s.setMode);
  const setViewLayout = useStudioStore((s) => s.setViewLayout);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const setActiveDrawer = useStudioStore((s) => s.setActiveDrawer);
  const setProjectRoot = useStudioStore((s) => s.setProjectRoot);
  const setProjectTitle = useStudioStore((s) => s.setProjectTitle);
  const setAccountSession = useStudioStore((s) => s.setAccountSession);
  const availableUpdate = useStudioStore((s) => s.availableUpdate);
  const setAvailableUpdate = useStudioStore((s) => s.setAvailableUpdate);
  const openUpdatesModal = useStudioStore((s) => s.openUpdatesModal);
  const scanProjectFolder = useStudioStore((s) => s.scanProjectFolder);
  const refreshLocalEnvironment = useStudioStore((s) => s.refreshLocalEnvironment);
  const showToast = useStudioStore((s) => s.showToast);
  const runPipeline = useStudioStore((s) => s.runPipeline);

  const initializedRef = useRef(false);
  const wasMobileRef = useRef<boolean>(typeof window !== 'undefined' ? window.innerWidth < 768 : false);
  const [studioMenuOpen, setStudioMenuOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(projectTitle);
  const [clockNow, setClockNow] = useState(() => new Date());
  const [soundEnabled, setSoundEnabled] = useState(() => loadNotificationSettings().soundEnabled);
  const [pwaInstallPrompt, setPwaInstallPrompt] = useState<{
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
  } | null>(null);
  const [swReady, setSwReady] = useState(false);
  const [isStandalonePwa, setIsStandalonePwa] = useState(false);
  const projectOpenInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || isTauriRuntime()) return;
    setIsStandalonePwa(
      window.matchMedia?.('(display-mode: standalone)').matches ||
        Boolean((navigator as unknown as { standalone?: boolean }).standalone)
    );
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.ready
        .then(() => setSwReady(true))
        .catch(() => {});
    }
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setPwaInstallPrompt(
        e as unknown as {
          prompt: () => Promise<void>;
          userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
        }
      );
    };
    const onInstalled = () => {
      setPwaInstallPrompt(null);
      setIsStandalonePwa(true);
      showToast('Graphite Studio installed as an app!');
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [showToast]);

  // Handle PWA launcher shortcuts (?shortcut=chat | ?shortcut=presets)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const shortcut = params.get('shortcut');
    if (!shortcut) return;
    params.delete('shortcut');
    const nextSearch = params.toString();
    window.history.replaceState(null, '', window.location.pathname + (nextSearch ? `?${nextSearch}` : '') + window.location.hash);
    if (shortcut === 'chat') {
      addNode('chatArchitect');
      showToast('Opened AI Chat Architect from shortcut.');
    } else if (shortcut === 'presets') {
      setActiveModal('presets');
    }
  }, [addNode, setActiveModal, showToast]);

  useEffect(() => {
    setTitleDraft(projectTitle);
  }, [projectTitle]);

  // Complete browser OAuth callbacks on load:
  // 1) `#auth_token=...` from sudobot.work Google Sign-In
  // 2) `?code=...` from OpenRouter OAuth 2.0 PKCE
  // 3) `#access_token=...&state=graphite_google_ws_...` from Google Workspace OAuth
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const adapter = getPlatformAdapter();
    const hash = window.location.hash || '';
    const search = window.location.search || '';

    const authMatch = hash.match(/(?:^#|&)auth_token=([^&]+)/);
    if (authMatch?.[1]) {
      const token = decodeURIComponent(authMatch[1]);
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      void fetchAuthMe(getDefaultApiBaseUrl(), token)
        .then((session) => {
          setAccountSession(session);
          showToast(`Signed in via Google as ${session.email} (${session.plan}).`);
        })
        .catch((err) => {
          showToast(err instanceof Error ? err.message : 'Unable to complete Google Sign-In.');
        });
      return;
    }

    if (search.includes('code=')) {
      void completeWebOpenRouterOAuthCallback(search, (k, v) => adapter.setSecret(k, v))
        .then((res) => {
          if (!res.handled) return;
          const nextParams = new URLSearchParams(window.location.search);
          nextParams.delete('code');
          const qs = nextParams.toString();
          window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : '') + window.location.hash);
          if (res.ok) {
            setActiveModal('engine');
          }
          if (res.message) showToast(res.message);
        })
        .catch((err) => {
          showToast(err instanceof Error ? err.message : 'OpenRouter OAuth callback failed.');
        });
    }

    if (hash.includes('graphite_google_ws_')) {
      void completeWebGoogleWorkspaceOAuthCallback(hash, (k, v) => adapter.setSecret(k, v))
        .then((res) => {
          if (!res.handled) return;
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
          if (res.ok) {
            setActiveModal('engine');
          }
          if (res.message) showToast(res.message);
        })
        .catch((err) => {
          showToast(err instanceof Error ? err.message : 'Google Workspace OAuth callback failed.');
        });
    }
  }, [setAccountSession, setActiveModal, showToast]);

  useEffect(() => {
    const timer = window.setInterval(() => setClockNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Apply persisted Graphite theme & studio style on startup and whenever updated
  useEffect(() => {
    applyThemeToDocument(resolveEffectiveTheme(themeState));
  }, [themeState]);

  useEffect(() => {
    applyStyleToDocument(resolveEffectiveStyle(styleState));
  }, [styleState]);

  // Auto-load default preset on startup, detect local Ollama/CLIs, and start Agent Bridge client
  useEffect(() => {
    const disposeBridge = initAgentBridgeClient();
    if (!initializedRef.current) {
      initializedRef.current = true;
      if (nodes.length === 0) {
        const autosaved = loadAutosaveBundle();
        if (autosaved && autosaved.nodes.length > 0) {
          useStudioStore.setState({
            projectTitle: autosaved.projectTitle,
            activePresetId: autosaved.activePresetId,
            nodes: autosaved.nodes,
            edges: autosaved.edges,
          });
        } else {
          loadPreset(getDefaultPreset());
        }
      }
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setViewLayout('stack');
        setActiveDrawer(null);
      }
      void refreshLocalEnvironment();

      // Automatic post-update "What's New" changelog pop-up & quiet background update check
      if (typeof window !== 'undefined') {
        const { justUpdated } = checkVersionJustUpdated(APP_VERSION);
        if (justUpdated) {
          openUpdatesModal('whatsnew');
        } else if (!hasCompletedOnboardingTour()) {
          setActiveModal('tour');
        }
        window.setTimeout(() => {
          void checkForStudioUpdate(APP_VERSION)
            .then((info) => {
              setAvailableUpdate(info);
              if (info.isUpdateAvailable) {
                showToast(`Graphite Studio v${info.latestVersion} is available! Click "Update" to install & restart.`);
              }
            })
            .catch(() => {});
        }, 3500);
      }
    }
    return () => disposeBridge();
  }, [loadPreset, nodes.length, openUpdatesModal, refreshLocalEnvironment, setActiveDrawer, setAvailableUpdate, setViewLayout, showToast]);

  // Instant debounced persistence + immediate flush on app close so the canvas ALWAYS reopens exactly as closed
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const flushNow = () => {
      const st = useStudioStore.getState();
      const bundle = buildProjectBundle({
        projectTitle: st.projectTitle,
        activePresetId: st.activePresetId,
        nodes: st.nodes,
        edges: st.edges,
        savedMemoryBanks: st.savedMemoryBanks,
      });
      writeAutosaveBundle(bundle);
      if (st.projectRoot && st.nodes.length > 0) {
        void getPlatformAdapter()
          .writeTextFile(st.projectRoot, '.graphite-autosave.json', JSON.stringify(bundle, null, 2))
          .catch(() => {});
      }
    };

    let debounceTimer: number | null = null;
    const unsub = useStudioStore.subscribe((state, prev) => {
      if (
        state.nodes !== prev.nodes ||
        state.edges !== prev.edges ||
        state.projectTitle !== prev.projectTitle ||
        state.savedMemoryBanks !== prev.savedMemoryBanks
      ) {
        if (debounceTimer !== null) window.clearTimeout(debounceTimer);
        debounceTimer = window.setTimeout(flushNow, 650);
      }
    });

    const intervalTimer = window.setInterval(flushNow, 30000);
    window.addEventListener('beforeunload', flushNow);
    window.addEventListener('pagehide', flushNow);
    return () => {
      unsub();
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      window.clearInterval(intervalTimer);
      window.removeEventListener('beforeunload', flushNow);
      window.removeEventListener('pagehide', flushNow);
    };
  }, []);

  const handleSaveProjectFile = async () => {
    const st = useStudioStore.getState();
    const bundle = buildProjectBundle({
      projectTitle: st.projectTitle,
      activePresetId: st.activePresetId,
      nodes: st.nodes,
      edges: st.edges,
      savedMemoryBanks: st.savedMemoryBanks,
    });
    const slug = (st.projectTitle || 'graphite-project').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const fileName = `${slug}.graphite.json`;
    const jsonPayload = JSON.stringify(bundle, null, 2);
    try {
      const savedPath = await getPlatformAdapter().saveFileAs(
        fileName,
        jsonPayload,
        st.projectRoot ?? undefined
      );
      if (!savedPath) return; // User cancelled native Save As picker
      writeAutosaveBundle(bundle);
      recordRecentProject({
        title: st.projectTitle,
        savedAt: bundle.savedAt,
        nodeCount: st.nodes.length,
        fileName: savedPath,
      });
      showToast(`Saved project to "${savedPath}" (secrets excluded).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save project file.');
    }
  };

  const handleOpenProjectFile = (file: File | undefined) => {
    if (!file) return;
    void file.text().then((raw) => {
      try {
        const bundle = parseProjectBundle(raw);
        useStudioStore.setState({
          projectTitle: bundle.projectTitle,
          activePresetId: bundle.activePresetId,
          nodes: layoutNodesNoOverlap(bundle.nodes, bundle.edges),
          edges: bundle.edges,
        });
        writeAutosaveBundle(bundle);
        showToast(`Opened project "${bundle.projectTitle}" (${bundle.nodes.length} nodes).`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Invalid .graphite.json file.');
      }
    });
  };

  // Switch automatically when crossing the 768px breakpoint while preserving manual toggle
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      const isMobile = window.innerWidth < 768;
      if (isMobile !== wasMobileRef.current) {
        wasMobileRef.current = isMobile;
        setViewLayout(isMobile ? 'stack' : 'graph');
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [setViewLayout]);

  // Auto-dismiss toast after 4.5s
  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => showToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toastMessage, showToast]);

  // Global keyboard shortcuts: Ctrl+K (Command Palette), Ctrl+Z (Undo), Ctrl+Shift+Z / Ctrl+Y (Redo)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const key = e.key.toLowerCase();

      if (key === 'k') {
        e.preventDefault();
        setActiveModal(useStudioStore.getState().activeModal === 'commandPalette' ? null : 'commandPalette');
        return;
      }

      // Skip graph undo/redo while actively typing inside an input/textarea
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [redo, setActiveModal, undo]);

  const handleOpenFolder = async () => {
    try {
      const folder = await getPlatformAdapter().openProjectFolder();
      if (folder) {
        setProjectRoot(folder);
        showToast(`Workspace folder linked: ${folder} - scanning locally (Zero-AI)...`);
        void scanProjectFolder(folder);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to open folder.');
    }
  };

  const engineLabel =
    engineConfig.provider === 'offline'
      ? 'Offline Zero-AI'
      : `${PROVIDER_DEFAULTS[engineConfig.provider].shortLabel} (${engineConfig.model})`;
  const engineDot = engineConfig.provider === 'offline' ? 'bg-emerald-400' : 'bg-sky-400';

  // Host mode, resolved once at startup: URL first, then whatever the OS session exported
  // (read through the shell), otherwise desktop. One binary serves both hosts; nothing else
  // forks between "the app" and "Graphite OS".
  const [hostMode, setHostMode] = useState<HostMode>('desktop');
  useEffect(() => {
    let cancelled = false;
    const applyMode = (mode: HostMode) => {
      if (cancelled) return;
      setHostMode(mode);
      applyHostModeToDocument(mode);
    };
    applyMode(resolveHostMode(window.location.search));
    if (isTauriRuntime()) {
      void import('@tauri-apps/api/core')
        .then(({ invoke }) => invoke<string>('host_mode'))
        .then((envMode) => applyMode(resolveHostMode(window.location.search, envMode)))
        .catch(() => {
          // Command absent (older shell): stay desktop rather than assume a kiosk.
        });
    }
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      {/* Responsive Wrap-Friendly Top Navigation Bar (never clips on shrunk windows) */}
      <header className={`${hostMode === 'shell' ? 'hidden ' : ''}z-40 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-b border-slate-800 bg-slate-900 px-2.5 py-1.5 shadow-sm`}>
        {/* Left: Brand + Inline-Editable Project Title + Core Creation */}
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <div className="mr-1 flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 hover:border-sky-500/40">
            <button
              type="button"
              onClick={() => setActiveModal('commandPalette')}
              title="Graphite Studio - Press Ctrl+K for Command Palette"
              className="flex items-center gap-1.5"
            >
              <span className="h-2.5 w-2.5 rounded-full bg-sky-400 shadow-[0_0_8px_#38bdf8]" />
              <span className="text-xs font-bold tracking-tight text-slate-100">Graphite</span>
            </button>
            <span className="h-3.5 w-px bg-slate-800" />
            {editingTitle ? (
              <input
                type="text"
                autoFocus
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={() => {
                  setProjectTitle(titleDraft);
                  setEditingTitle(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setProjectTitle(titleDraft);
                    setEditingTitle(false);
                  } else if (e.key === 'Escape') {
                    setTitleDraft(projectTitle);
                    setEditingTitle(false);
                  }
                }}
                aria-label="Rename project"
                className="w-36 rounded border border-sky-500/60 bg-slate-900 px-1.5 py-0.5 text-[11px] text-slate-100 focus:outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  setTitleDraft(projectTitle);
                  setEditingTitle(true);
                }}
                title="Click to rename project"
                className="max-w-[165px] truncate rounded px-1 text-left text-[11px] text-slate-300 hover:bg-slate-800 hover:text-slate-100"
              >
                {projectTitle}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setActiveModal('presets')}
            className="hidden shrink-0 items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/15 px-2.5 py-1 text-xs font-medium text-sky-200 hover:bg-sky-500/25 md:inline-flex"
          >
            <FolderKanban className="h-3.5 w-3.5" />
            Presets ({ALL_PRESETS.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveDrawer('nodes')}
            className={`hidden shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium md:inline-flex ${
              leftDrawerOpen
                ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            Nodes ({NODE_LIST.length})
          </button>

          <button
            type="button"
            onClick={() => {
              addNode('chatArchitect');
              showToast('Added AI Chat Architect + fresh Memory Bank.');
            }}
            className="hidden shrink-0 items-center gap-1 rounded-lg border border-sky-400/45 bg-sky-500/15 px-2.5 py-1 text-xs font-medium text-sky-200 hover:bg-sky-500/25 md:inline-flex"
            title="Add an interactive AI Chat Architect node"
          >
            <Bot className="h-3.5 w-3.5" />
            + Chat
          </button>

          {/* Compact Segmented View & Mode Pill */}
          <div className="hidden shrink-0 items-center overflow-hidden rounded-lg border border-slate-800 bg-slate-950 md:inline-flex">
            <button
              type="button"
              onClick={() => {
                const next = mode === 'apprentice' ? 'architect' : 'apprentice';
                setMode(next);
                showToast(
                  next === 'architect'
                    ? 'Architect Mode: per-node model overrides enabled.'
                    : 'Apprentice Mode: plain-English Craft Tips visible.'
                );
              }}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium ${
                mode === 'architect' ? 'bg-purple-500/20 text-purple-200' : 'bg-amber-500/15 text-amber-200'
              }`}
              title="Toggle Apprentice Craft Tips vs Architect Model Overrides"
            >
              <Sparkles className="h-3 w-3" />
              {mode === 'apprentice' ? 'Apprentice' : 'Architect'}
            </button>
            <button
              type="button"
              onClick={() => setViewLayout(viewLayout === 'graph' ? 'stack' : 'graph')}
              className="inline-flex items-center gap-1 border-l border-slate-800 px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-800"
              title="Switch Graph Canvas vs Stack View"
            >
              {viewLayout === 'graph' ? (
                <>
                  <LayoutGrid className="h-3 w-3 text-sky-400" />
                  Graph
                </>
              ) : (
                <>
                  <List className="h-3 w-3 text-emerald-400" />
                  Stack
                </>
              )}
            </button>
            {viewLayout === 'graph' && nodes.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  tidyLayout();
                  showToast('Arranged nodes cleanly with zero overlaps.');
                }}
                className="border-l border-slate-800 px-2 py-1 text-[11px] font-medium text-slate-300 hover:bg-slate-800"
                title="Re-layout all nodes without overlap"
              >
                Tidy
              </button>
            )}
          </div>
        </div>

        {/* Right: Engine + Codex + Compact Studio Menu + Queue Graph */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveModal('engine')}
            className="inline-flex max-w-[180px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs font-medium text-slate-200 hover:border-sky-500/50"
            title={`Engine: ${engineLabel} - Click to configure Local LLMs, Nous Portal, OAuth & Google Workspace`}
          >
            <span className={`h-2 w-2 shrink-0 rounded-full ${engineDot}`} />
            <Cpu className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="truncate">{engineLabel}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveDrawer('codex')}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium ${
              rightDrawer === 'codex'
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <BookMarked className="h-3.5 w-3.5" />
            Codex
          </button>

          {/* Compact Studio Dropdown Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setStudioMenuOpen((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                studioMenuOpen
                  ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                  : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
              title="Open Folder, Custom Wizard, Academy, Styles, Marketplace, Snapshots & Clear"
            >
              <Menu className="h-3.5 w-3.5" />
              Studio
              <ChevronDown className="h-3 w-3 opacity-70" />
            </button>

            {studioMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setStudioMenuOpen(false)} />
                <div className="absolute right-0 top-9 z-50 max-h-[80vh] w-60 overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 p-1.5 text-xs text-slate-100 shadow-2xl">
                  <button
                    type="button"
                    onClick={() => {
                      setStudioMenuOpen(false);
                      void handleSaveProjectFile();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5 text-sky-400" />
                    Save Project As (.graphite.json)
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setStudioMenuOpen(false);
                      void pickStudioFile(
                        { title: 'Open Graphite Project (.graphite.json)', extensions: ['json'] },
                        projectOpenInputRef.current,
                        (file) => handleOpenProjectFile(file)
                      );
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
                  >
                    <Upload className="h-3.5 w-3.5 text-emerald-400" />
                    Open Project (.graphite.json)
                  </button>

                  <div className="my-1 border-t border-slate-800" />

                  <button
                    type="button"
                    onClick={() => {
                      setStudioMenuOpen(false);
                      void handleOpenFolder();
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
                  >
                    <span className="inline-flex items-center gap-2">
                      <FolderOpen className="h-3.5 w-3.5 text-emerald-400" />
                      Open Folder (Zero-AI Scan)
                    </span>
                    {projectRoot && <span className="h-2 w-2 rounded-full bg-emerald-400" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setStudioMenuOpen(false);
                      setActiveModal('customWizard');
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
                  >
                    <Wand2 className="h-3.5 w-3.5 text-indigo-400" />
                    + Custom Graph Wizard
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setStudioMenuOpen(false);
                      setActiveModal('tour');
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-sky-400" />
                    Quick Tour (6-Step Guide)
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setStudioMenuOpen(false);
                      setActiveDrawer('academy');
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
                  >
                    <GraduationCap className="h-3.5 w-3.5 text-amber-400" />
                    Writing Craft Academy
                  </button>

                  <div className="my-1 border-t border-slate-800" />

                  <button
                    type="button"
                    onClick={() => {
                      setStudioMenuOpen(false);
                      setActiveModal('theme');
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
                  >
                    <Palette className="h-3.5 w-3.5 text-sky-400" />
                    Themes &amp; Studio Styles
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setStudioMenuOpen(false);
                      setActiveModal('account');
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
                  >
                    <span className="inline-flex items-center gap-2">
                      <CreditCard className="h-3.5 w-3.5 text-sky-400" />
                      {accountSession ? `Account (${accountSession.plan})` : 'Sign In / Beta Account'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setStudioMenuOpen(false);
                      setActiveModal('marketplace');
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
                  >
                    <Store className="h-3.5 w-3.5 text-amber-400" />
                    Marketplace &amp; Plugins
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setStudioMenuOpen(false);
                      setActiveModal('snapshots');
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
                  >
                    <History className="h-3.5 w-3.5 text-slate-400" />
                    Snapshots &amp; History
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setStudioMenuOpen(false);
                      openUpdatesModal('updates');
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                      Check for Updates &amp; What&apos;s New
                    </span>
                    {availableUpdate?.isUpdateAvailable && (
                      <span className="rounded bg-emerald-500 px-1.5 py-0.5 text-[9px] font-bold text-slate-950">
                        NEW
                      </span>
                    )}
                  </button>

                  {!isTauriRuntime() && (
                    <button
                      type="button"
                      onClick={() => {
                        setStudioMenuOpen(false);
                        if (pwaInstallPrompt) {
                          void pwaInstallPrompt
                            .prompt()
                            .then(() => pwaInstallPrompt.userChoice)
                            .then((choice) => {
                              if (choice.outcome === 'accepted') setPwaInstallPrompt(null);
                            });
                          return;
                        }
                        if (isStandalonePwa) {
                          showToast(
                            swReady
                              ? 'Graphite Studio is already installed as a PWA with the offline shell active.'
                              : 'Graphite Studio is running as an installed PWA.'
                          );
                          return;
                        }
                        const ua = navigator.userAgent;
                        const swNote = swReady ? 'Offline shell is active.' : 'Offline shell activates over HTTPS/localhost.';
                        if (/iPhone|iPad|iPod|Macintosh.*Safari/i.test(ua) && !/Chrome|Chromium|Edg/i.test(ua)) {
                          showToast(`Safari PWA Install: tap Share -> Add to Home Screen / Add to Dock. ${swNote}`);
                        } else if (/Firefox|Zen/i.test(ua)) {
                          showToast(
                            `Zen/Firefox does not support 1-click PWA install popups. Open this URL in Chrome, Edge, or Brave to install as a standalone app window. ${swNote}`
                          );
                        } else {
                          showToast(
                            `Use your browser address bar Install icon (or browser menu -> Install Graphite Studio). ${swNote}`
                          );
                        }
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left font-medium text-sky-300 hover:bg-sky-500/15"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Download className="h-3.5 w-3.5 text-sky-400" />
                        {isStandalonePwa ? 'App Installed (PWA)' : 'Install App (PWA)'}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                          swReady ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {swReady ? 'OFFLINE READY' : 'WEB'}
                      </span>
                    </button>
                  )}

                  <div className="my-1 border-t border-slate-800" />

                  <button
                    type="button"
                    onClick={() => {
                      setStudioMenuOpen(false);
                      setActiveModal('clearConfirm');
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-rose-300 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear Workspace
                  </button>
                </div>
              </>
            )}
          </div>

          {availableUpdate?.isUpdateAvailable && (
            <button
              type="button"
              onClick={() => openUpdatesModal('updates')}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30"
              title={`Update to Graphite Studio v${availableUpdate.latestVersion}`}
            >
              <Download className="h-3.5 w-3.5" />
              Update v{availableUpdate.latestVersion}
            </button>
          )}

          <button
            type="button"
            disabled={isRunning || nodes.length === 0}
            onClick={() => void runPipeline(undefined, false)}
            className="hidden items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1 text-xs font-semibold text-slate-950 shadow-sm hover:bg-sky-400 disabled:opacity-50 md:inline-flex"
          >
            {isRunning ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" />
            )}
            {isRunning ? 'Running...' : 'Queue Graph'}
          </button>

          {/* Quick Sound Toggle + Far-Right Live Clock -> Click Clock for Full Functional Calendar */}
          <button
            type="button"
            onClick={() => {
              const curr = loadNotificationSettings();
              const next = { ...curr, soundEnabled: !curr.soundEnabled };
              saveNotificationSettings(next);
              setSoundEnabled(next.soundEnabled);
              if (next.soundEnabled) playStudioSound('chime', true);
              showToast(next.soundEnabled ? 'Notification sounds enabled.' : 'Notification sounds muted.');
            }}
            title={soundEnabled ? 'Mute notification sounds' : 'Enable notification sounds'}
            className="hidden shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-950 p-1.5 text-slate-300 hover:border-sky-500/50 hover:text-sky-200 md:inline-flex"
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5 text-sky-400" /> : <VolumeX className="h-3.5 w-3.5 text-slate-500" />}
          </button>

          <button
            type="button"
            onClick={() => setActiveModal(activeModal === 'calendar' ? null : 'calendar')}
            title="Open Studio Calendar & Writing Schedule (offline + .ics / Google sync)"
            className={`hidden shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors md:inline-flex ${
              activeModal === 'calendar'
                ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                : 'border-slate-700 bg-slate-950 text-slate-200 hover:border-sky-500/50'
            }`}
          >
            <Clock className="h-3.5 w-3.5 text-sky-400" />
            <span className="font-mono text-[11px] tabular-nums">
              {clockNow.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
            <span className="hidden text-[11px] text-slate-400 lg:inline">
              · {clockNow.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}
            </span>
            <Calendar className="h-3 w-3 text-slate-400" />
          </button>
        </div>
      </header>

      {/* Workspace Body (Full-bleed canvas with independent floating drawers above) */}
      <main className="relative flex-1 overflow-hidden">
        <div className="relative h-full w-full overflow-hidden">
          {viewLayout === 'graph' ? (
            <ReactFlowProvider>
              <GraphWorkspace />
            </ReactFlowProvider>
          ) : (
            <MobileStackView />
          )}
        </div>

        <Suspense fallback={null}>
        {leftDrawerOpen && (
          <div className="pointer-events-auto absolute inset-y-0 left-0 z-30 max-w-[92vw] shadow-2xl">
            <NodePaletteDrawer />
          </div>
        )}

        {rightDrawer === 'codex' && (
          <div className="pointer-events-auto absolute inset-y-0 right-0 z-30 max-w-[92vw] shadow-2xl">
            <CodexDrawer />
          </div>
        )}

        {rightDrawer === 'academy' && (
          <div className="pointer-events-auto absolute inset-y-0 right-0 z-30 max-w-[92vw] shadow-2xl">
            <AcademyDrawer />
          </div>
        )}
        </Suspense>

        {/* Mobile Bottom Navigation Dock (Phones / Narrow Viewports < 768px) */}
        <nav
          aria-label="Mobile Studio Controls"
          className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around gap-1 border-t border-slate-800 bg-slate-950/95 px-2 pt-2 backdrop-blur md:hidden"
          style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            onClick={() => setActiveModal('presets')}
            className="flex min-h-[42px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-medium text-sky-200 hover:bg-slate-900"
          >
            <FolderKanban className="h-4 w-4 text-sky-400" />
            <span>Presets</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveDrawer('nodes')}
            className={`flex min-h-[42px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-medium ${
              leftDrawerOpen ? 'bg-sky-500/20 text-sky-200' : 'text-slate-200 hover:bg-slate-900'
            }`}
          >
            <Plus className="h-4 w-4" />
            <span>Nodes</span>
          </button>
          <button
            type="button"
            onClick={() => {
              addNode('chatArchitect');
              showToast('Added AI Chat Architect + fresh Memory Bank.');
            }}
            className="flex min-h-[42px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-medium text-sky-200 hover:bg-slate-900"
          >
            <Bot className="h-4 w-4 text-sky-400" />
            <span>+ Chat</span>
          </button>
          <button
            type="button"
            onClick={() => setViewLayout(viewLayout === 'graph' ? 'stack' : 'graph')}
            className="flex min-h-[42px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-medium text-slate-200 hover:bg-slate-900"
          >
            {viewLayout === 'graph' ? (
              <>
                <List className="h-4 w-4 text-emerald-400" />
                <span>Stack</span>
              </>
            ) : (
              <>
                <LayoutGrid className="h-4 w-4 text-sky-400" />
                <span>Graph</span>
              </>
            )}
          </button>
          <button
            type="button"
            disabled={isRunning || nodes.length === 0}
            onClick={() => void runPipeline(undefined, false)}
            className="flex min-h-[42px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg bg-sky-500 px-2 py-1 text-[10px] font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-40"
          >
            {isRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4 fill-current" />}
            <span>{isRunning ? 'Running' : 'Run'}</span>
          </button>
        </nav>

        {/* Toast Notification Banner (z-[100] so Zen Editor & modals never cover it) */}
        {toastMessage && (
          <div
            role="status"
            className="fixed bottom-16 right-3 z-[100] flex max-w-[calc(100vw-1.5rem)] items-center gap-3 rounded-xl border border-sky-500/40 bg-slate-900/95 px-4 py-2.5 text-xs font-medium text-slate-100 shadow-2xl md:bottom-4 md:right-4 md:max-w-md"
          >
            <span className="h-2 w-2 shrink-0 rounded-full bg-sky-400" />
            <span className="flex-1">{toastMessage}</span>
            <button
              type="button"
              onClick={() => showToast(null)}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </main>

      {/* In-App Dark-Mode Modals */}
      <Suspense fallback={null}>
      {activeModal === 'presets' && <PresetGalleryModal />}
      {activeModal === 'customWizard' && <CustomGraphWizardModal />}
      {activeModal === 'engine' && <EngineSettingsModal />}
      {activeModal === 'zen' && <ZenEditorModal />}
      {activeModal === 'diff' && <DiffViewerModal />}
      {activeModal === 'snapshots' && <SnapshotsModal />}
      {activeModal === 'clearConfirm' && <ClearConfirmModal />}
      {activeModal === 'commandPalette' && <CommandPaletteModal />}
      {activeModal === 'theme' && <ThemeStudioModal />}
      {activeModal === 'documentImport' && <DocumentImportModal />}
      {activeModal === 'marketplace' && <MarketplaceModal />}
      {activeModal === 'account' && <AccountBillingModal />}
      {activeModal === 'calendar' && <CalendarModal />}
      {activeModal === 'noteFullscreen' && <NoteFullscreenModal />}
      {activeModal === 'updates' && <UpdateModal />}
        </Suspense>
      {activeModal === 'tour' && <OnboardingTourModal />}
      <input
        ref={projectOpenInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          handleOpenProjectFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </div>
  );
}

export default App;
