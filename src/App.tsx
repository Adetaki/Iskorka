import "./App.css";
import { useEffect, useState } from "react";
import { PageId } from "./types/track";
import { Titlebar } from "./components/layout/Titlebar";
import { Sidebar } from "./components/layout/Sidebar";
import { Topbar } from "./components/layout/Topbar";
import { PlayerBar } from "./components/layout/PlayerBar";
import { RightQueuePanel } from "./components/layout/RightQueuePanel";
import { HomePage } from "./pages/HomePage";
import { LibraryPage } from "./pages/LibraryPage";
import { FavoritesPage } from "./pages/FavoritesPage";
import { PlaylistsPage } from "./pages/PlaylistsPage";
import { HistoryPage } from "./pages/HistoryPage";
import { EtherPage } from "./pages/EtherPage";
import { SettingsPage } from "./pages/SettingsPage";
import { TwilightPeek } from "./components/ui/TwilightPeek";
import { NetworkNotice } from "./components/ui/NetworkNotice";
import { ZapretOnboardingModal } from "./components/onboarding/ZapretOnboardingModal";
import { usePlayerStore } from "./store/usePlayerStore";
import { useThemeStore } from "./store/useThemeStore";
import { useHotkeys } from "./hooks/useHotkeys";
import { ProfilePage } from "./pages/ProfilePage";
import { CompactFullPlayer } from "./components/layout/CompactFullPlayer";
import { useUpdaterStore } from "./store/useUpdaterStore";

export function App() {
  useHotkeys();

  const [activePage, setActivePage] = useState<PageId>("home");
  const [noticeVariant, setNoticeVariant] = useState<"slow" | "bypass" | null>(null);
  const [rightPanelOpen, setRightPanelOpen] = useState(false);
  const [rightPanelTab, setRightPanelTab] = useState<"queue" | "lyrics">("queue");

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const syncDom = useThemeStore((s) => s.syncDom);
  const autoCheck = useUpdaterStore((s) => s.autoCheck);
  const initVersion = useUpdaterStore((s) => s.initVersion);
  const checkForUpdates = useUpdaterStore((s) => s.checkForUpdates);

  useEffect(() => {
    syncDom();
  }, [syncDom]);

  useEffect(() => {
    if (!currentTrack || isPlaying) {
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
  }, [currentTrack?.id, isPlaying]);

  useEffect(() => {
    initVersion();
    if (autoCheck) {
      void checkForUpdates(true);
    }
  }, []);

  const handleOpenPanel = (tab: "queue" | "lyrics") => {
    if (rightPanelOpen && rightPanelTab === tab) {
      setRightPanelOpen(false);
      return;
    }
    setRightPanelTab(tab);
    setRightPanelOpen(true);
  };

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="h-screen w-screen overflow-hidden bg-[#08070d] text-[#f3f2f8] flex flex-col select-none"
    >
      <Titlebar />

      <CompactFullPlayer />

      <div className="flex flex-1 min-h-0 overflow-hidden">
        <Sidebar
          activePage={activePage}
          onNavigate={setActivePage}
          rightPanelOpen={rightPanelOpen}
        />

        <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#0a0911] overflow-hidden">
          <Topbar activePage={activePage} onNavigate={setActivePage} />

          <div className="flex-1 flex min-w-0 min-h-0 overflow-hidden">
            <main className="flex-1 min-w-0 overflow-y-auto px-6 pt-5 pb-24">
              {activePage === "home" && <HomePage onNavigate={setActivePage} />}
              {activePage === "library" && <LibraryPage />}
              {activePage === "favorites" && <FavoritesPage />}
              {activePage === "playlists" && <PlaylistsPage />}
              {activePage === "history" && <HistoryPage />}
              {activePage === "ether" && <EtherPage />}
              {activePage === "settings" && <SettingsPage />}
              {activePage === "profile" && <ProfilePage />}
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

      <ZapretOnboardingModal />

      <NetworkNotice
        visible={noticeVariant !== null}
        variant={noticeVariant ?? "slow"}
        onDismiss={() => setNoticeVariant(null)}
      />
    </div>
  );
}

export default App;