import "./App.css";
import "./styles/desktop-luxe.css";
import "./styles/newyear.css";
import "./styles/onyx-finish.css";
import { useEffect, useRef, useState } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { PageId } from "./types/track";
import { Topbar } from "./components/layout/Topbar";
import { Sidebar } from "./components/layout/Sidebar";
import { PlayerBar } from "./components/layout/PlayerBar";
import { RightQueuePanel } from "./components/layout/RightQueuePanel";
import { HomePage } from "./pages/HomePage";
import { LibraryPage } from "./pages/LibraryPage";
import { FavoritesPage } from "./pages/FavoritesPage";
import { PlaylistsPage } from "./pages/PlaylistsPage";
import { HistoryPage } from "./pages/HistoryPage";
import { EtherPage } from "./pages/EtherPage";
import { SettingsPage } from "./pages/SettingsPage";
import { ArtistPage } from "./pages/ArtistPage";
import { useArtistViewStore } from "./store/useArtistViewStore";
import { TwilightPeek } from "./components/ui/TwilightPeek";
import { NetworkNotice } from "./components/ui/NetworkNotice";
import { usePlayerStore } from "./store/usePlayerStore";
import { useLibraryStore } from "./store/useLibraryStore";
import { useThemeStore } from "./store/useThemeStore";
import { useEqualizerStore } from "./store/useEqualizerStore";
import { useHotkeys } from "./hooks/useHotkeys";
import { useCoverAccent } from "./hooks/useCoverAccent";
import { ProfilePage } from "./pages/ProfilePage";
import { CompactFullPlayer } from "./components/layout/CompactFullPlayer";
import { useUpdaterStore } from "./store/useUpdaterStore";
import { ContextMenuProvider } from "./components/ui/ContextMenu";
import { ToastHost } from "./components/ui/ToastHost";
import { NewYearDecor } from "./components/ui/NewYearDecor";
import { FinishAtmosphere } from "./components/ui/FinishAtmosphere";

/** Десктопная оболочка Iskorka: единое окно с сайдбаром, шапкой и плеером. */
export function App() {
  useHotkeys();
  useCoverAccent();

  const [activePage, setActivePage] = useState<PageId>("home");
  const [backStack, setBackStack] = useState<PageId[]>([]);
  const [forwardStack, setForwardStack] = useState<PageId[]>([]);
  const [noticeVariant, setNoticeVariant] = useState<"slow" | "bypass" | null>(null);
  const [rightPanelOpen, setRightPanelOpen] = useState(false);
  const [rightPanelTab, setRightPanelTab] = useState<"queue" | "lyrics">("queue");

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isLoadingStream = usePlayerStore((s) => s.isLoadingStream);
  const artistView = useArtistViewStore((s) => s.artist);
  const syncDom = useThemeStore((s) => s.syncDom);
  const artworkBackground = useThemeStore((s) => s.ui.artworkBackground);
  const holidayDecor = useThemeStore((s) => s.ui.holidayDecor);
  const autoCheck = useUpdaterStore((s) => s.autoCheck);
  const initVersion = useUpdaterStore((s) => s.initVersion);
  const checkForUpdates = useUpdaterStore((s) => s.checkForUpdates);

  // Актуальные значения для стрелок навигации в шапке.
  const activePageRef = useRef<PageId>(activePage);
  activePageRef.current = activePage;
  const backStackRef = useRef<PageId[]>([]);
  const forwardStackRef = useRef<PageId[]>([]);

  const navigateTo = (page: PageId) => {
    useArtistViewStore.getState().close();
    if (page === activePageRef.current) return;
    const nextBack = [...backStackRef.current, activePageRef.current].slice(-40);
    backStackRef.current = nextBack;
    forwardStackRef.current = [];
    setBackStack(nextBack);
    setForwardStack([]);
    activePageRef.current = page;
    setActivePage(page);
  };

  const goBack = () => {
    useArtistViewStore.getState().close();
    const stack = [...backStackRef.current];
    const prev = stack.pop();
    if (prev === undefined) return;
    backStackRef.current = stack;
    setBackStack(stack);
    const nextForward = [activePageRef.current, ...forwardStackRef.current].slice(0, 40);
    forwardStackRef.current = nextForward;
    setForwardStack(nextForward);
    activePageRef.current = prev;
    setActivePage(prev);
  };

  const goForward = () => {
    useArtistViewStore.getState().close();
    const [next, ...rest] = forwardStackRef.current;
    if (next === undefined) return;
    forwardStackRef.current = rest;
    setForwardStack(rest);
    const nextBack = [...backStackRef.current, activePageRef.current].slice(-40);
    backStackRef.current = nextBack;
    setBackStack(nextBack);
    activePageRef.current = next;
    setActivePage(next);
  };

  useEffect(() => {
    syncDom();
    useEqualizerStore.getState().apply();
  }, [syncDom]);

  const bootedRef = useRef(false);
  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;

    // В браузерном предпросмотре Tauri-бэкенда нет: данные берём из localStorage.
    if (isTauri()) {
      void useLibraryStore
        .getState()
        .initLibrary()
        .catch(() => {
          // бэкенд может быть недоступен
        });

      void initVersion();
      if (autoCheck) {
        void checkForUpdates(true);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!currentTrack || isPlaying || !isLoadingStream) {
      setNoticeVariant(null);
      return;
    }

    const slowTimer = window.setTimeout(() => {
      setNoticeVariant((prev) => (prev === "bypass" ? "bypass" : "slow"));
    }, 4500);

    const bypassTimer = window.setTimeout(() => {
      setNoticeVariant("bypass");
    }, 15000);

    return () => {
      window.clearTimeout(slowTimer);
      window.clearTimeout(bypassTimer);
    };
  }, [currentTrack?.id, isPlaying, isLoadingStream]);

  const handleOpenPanel = (tab: "queue" | "lyrics") => {
    if (rightPanelOpen && rightPanelTab === tab) {
      setRightPanelOpen(false);
      return;
    }
    setRightPanelTab(tab);
    setRightPanelOpen(true);
  };

  const pageContent = artistView ? (
    <ArtistPage />
  ) : (
    <>
      {activePage === "home" && <HomePage onNavigate={navigateTo} />}
      {activePage === "library" && <LibraryPage />}
      {activePage === "favorites" && <FavoritesPage />}
      {activePage === "playlists" && <PlaylistsPage />}
      {activePage === "history" && <HistoryPage />}
      {activePage === "ether" && <EtherPage />}
      {activePage === "settings" && <SettingsPage />}
      {activePage === "profile" && <ProfilePage />}
    </>
  );

  return (
    <ContextMenuProvider>
      <div
        onContextMenu={(e) => e.preventDefault()}
        className="app-root h-screen w-screen overflow-hidden text-[#f3f2f8] flex flex-col select-none"
      >
        <div className="app-shell flex flex-1 min-h-0 flex-col relative overflow-hidden">
          <div className="app-starfield" aria-hidden />

          {artworkBackground && currentTrack?.artwork_url && (
            <div
              key={currentTrack.artwork_url}
              aria-hidden
              className="app-artwork-ambient"
              style={{ backgroundImage: `url("${currentTrack.artwork_url}")` }}
            />
          )}

          <CompactFullPlayer />

          <div className="app-body relative z-10 flex flex-1 min-h-0 overflow-hidden">
            <Sidebar activePage={activePage} onNavigate={navigateTo} />

            <div className="app-main-col flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
              <Topbar
                activePage={activePage}
                onNavigate={navigateTo}
                onBack={goBack}
                onForward={goForward}
                canBack={backStack.length > 0}
                canForward={forwardStack.length > 0}
              />

              <div className="app-content-row flex-1 flex min-w-0 min-h-0 overflow-hidden">
                <main
                  key={artistView ? `artist-${artistView}` : activePage}
                  className="iskorka-page app-main flex-1 min-w-0 overflow-y-auto"
                >
                  <div className="desktop-content">{pageContent}</div>
                </main>

                {rightPanelOpen && (
                  <RightQueuePanel
                    defaultTab={rightPanelTab}
                    onClose={() => setRightPanelOpen(false)}
                  />
                )}
              </div>
            </div>
          </div>

          <PlayerBar
            rightPanelOpen={rightPanelOpen}
            rightPanelTab={rightPanelTab}
            onOpenPanel={handleOpenPanel}
          />

          <TwilightPeek />

          {holidayDecor && (
            <NewYearDecor showBaubles={activePage === 'home' && !rightPanelOpen} />
          )}

          <FinishAtmosphere />

          <NetworkNotice
            visible={noticeVariant !== null}
            variant={noticeVariant ?? "slow"}
            onDismiss={() => setNoticeVariant(null)}
          />

          <ToastHost />
        </div>
      </div>
    </ContextMenuProvider>
  );
}

export default App;
