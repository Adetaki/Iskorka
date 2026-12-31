import { useEffect, useState } from 'react';
import {
  Home,
  Library,
  Heart,
  ListMusic,
  History,
  Search,
  Settings,
  Sparkles,
  UserRound,
  Play,
  Pause,
  Music,
  PanelLeftClose,
  PanelLeftOpen,
} from '../ui/onyx-icons';
import { PageId } from '../../types/track';
import { useLibraryStore } from '../../store/useLibraryStore';
import { usePlayerStore } from '../../store/usePlayerStore';
import { useThemeStore } from '../../store/useThemeStore';
import { getCiadpiStatus } from '../../lib/ciadpi';
import { useT } from '../../i18n';
import { BrandMark } from '../ui/BrandMark';

interface SidebarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
}

const navItems: { id: PageId; labelKey: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }[] = [
  { id: 'home', labelKey: 'nav.home', icon: Home },
  { id: 'ether', labelKey: 'nav.search', icon: Search },
  { id: 'library', labelKey: 'nav.library', icon: Library },
  { id: 'playlists', labelKey: 'nav.playlists', icon: ListMusic },
  { id: 'favorites', labelKey: 'nav.favorites', icon: Heart },
  { id: 'history', labelKey: 'nav.history', icon: History },
  { id: 'profile', labelKey: 'nav.profile', icon: UserRound },
  { id: 'settings', labelKey: 'nav.settings', icon: Settings },
];

function formatTime(sec: number) {
  if (!sec || isNaN(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function Sidebar({ activePage, onNavigate }: SidebarProps) {
  const t = useT();
  const [clicks, setClicks] = useState(0);
  const [tapPulse, setTapPulse] = useState(false);
  // Реальный статус встроенного обхода CIADPI (в веб-превью команды нет — скрываем индикатор).
  const [ciadpiState, setCiadpiState] = useState<'loading' | 'on' | 'off' | 'unavailable'>('loading');

  const { unlockTwilight, twilightUnlocked } = useLibraryStore();
  const { currentTrack, isPlaying, currentTime, duration, togglePlay } = usePlayerStore();
  const compactPref = useThemeStore((s) => s.ui.compactSidebar);
  const setUiPref = useThemeStore((s) => s.setUiPref);
  // Сайдбар сворачивается только по явному выбору пользователя:
  // авто-сворачивание по ширине окна прятало подписи даже на обычных экранах.
  const compact = compactPref;

  useEffect(() => {
    if (!tapPulse) return;
    const timer = window.setTimeout(() => setTapPulse(false), 300);
    return () => window.clearTimeout(timer);
  }, [tapPulse]);

  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try {
        const status = await getCiadpiStatus();
        if (alive) setCiadpiState(status?.running ? 'on' : 'off');
      } catch {
        if (alive) setCiadpiState('unavailable');
      }
    };
    void poll();
    const id = window.setInterval(() => void poll(), 5000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);

  const handleBrandClick = () => {
    const next = clicks + 1;
    setClicks(next);
    setTapPulse(true);
    if (next >= 5 && !twilightUnlocked) {
      unlockTwilight();
      setClicks(0);
    }
  };

  const progressPct =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <aside
      className={`app-sidebar onyx-sidebar ${compact ? 'app-sidebar--compact' : ''} h-full overflow-hidden flex flex-col shrink-0`}
    >
      {/* Логотип: ониксовая плитка + HUD-подпись */}
      <button
        type="button"
        onClick={handleBrandClick}
        title="Iskorka"
        className={`app-brand onyx-brand ${compact ? 'justify-center px-0' : ''} ${
          tapPulse ? 'scale-[0.98]' : ''
        } text-left focus:outline-none shrink-0 transition-transform duration-200`}
      >
        <span className="onyx-brand-mark">
          <BrandMark
            className={`${compact ? 'w-7 h-7' : 'w-[25px] h-[25px]'} shrink-0`}
            detailed={!compact}
          />
        </span>
        {!compact && (
          <span className="brand-copy min-w-0">
            <span className="app-brand-name">{t('app.brand')}</span>
            <span className="brand-kicker">AUDIO OS / 01</span>
          </span>
        )}
      </button>

      {!compact && (
        <div className="side-hud-rule" aria-hidden>
          <span>INDEX / NAV</span>
          <span className="hud-dots" />
          <span>08</span>
        </div>
      )}

      {/* Навигация: кастомные onyx-иконки в тёмных плитках */}
      <nav className="side-nav flex-1 min-h-0 overflow-y-auto space-y-1 pr-0.5">
        {navItems.map((item, idx) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              type="button"
              key={item.id}
              onClick={() => onNavigate(item.id)}
              title={t(item.labelKey)}
              aria-current={active ? 'page' : undefined}
              className={`app-nav-item onyx-nav-item ${compact ? 'justify-center px-0' : ''} ${
                active ? 'app-nav-item--active' : ''
              }`}
            >
              <span className="nav-glyph">
                <Icon
                  className="w-[17px] h-[17px] shrink-0"
                  strokeWidth={active ? 1.6 : 1.3}
                />
              </span>
              {!compact && (
                <span className="nav-copy min-w-0 flex-1">
                  <span className="nav-label truncate">{t(item.labelKey)}</span>
                  <span className="nav-index">{String(idx + 1).padStart(2, '0')}</span>
                </span>
              )}
              {active && <span className="nav-active-dot" aria-hidden />}
            </button>
          );
        })}
      </nav>

      {/* Сейчас играет + статус */}
      <div className={`side-bottom pt-3 mt-2 shrink-0 ${compact ? 'space-y-2' : 'space-y-2.5'}`}>
        {compact ? (
          currentTrack ? (
            <button
              type="button"
              onClick={togglePlay}
              title={`${currentTrack.title} — ${currentTrack.artist}`}
              className="app-now-card onyx-now-card !p-1.5 w-full flex items-center justify-center"
            >
              {currentTrack.artwork_url ? (
                <img
                  src={currentTrack.artwork_url}
                  alt=""
                  className="w-10 h-10 rounded-[12px] object-cover"
                />
              ) : (
                <span className="w-10 h-10 rounded-[12px] bg-white/[0.05] flex items-center justify-center text-[var(--iskorka-muted)]">
                  <Music className="w-4 h-4" />
                </span>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('ether')}
              title={t('home.findMusic')}
              className="app-now-card onyx-now-card !p-2 w-full flex items-center justify-center text-[var(--iskorka-muted)]"
            >
              <Music className="w-4 h-4" />
            </button>
          )
        ) : (
          <div className="app-now-card onyx-now-card">
            <div className="now-hud-head">
              <span className="hud-label">{t('home.nowPlaying')}</span>
              <span className="now-eq" aria-hidden>
                <i />
                <i />
                <i />
                <i />
              </span>
              <span className="now-hud-code">NP·01</span>
            </div>
            <div className="flex items-center gap-2.5 min-w-0">
              {currentTrack?.artwork_url ? (
                <img
                  src={currentTrack.artwork_url}
                  alt=""
                  className="w-[44px] h-[44px] rounded-[12px] object-cover border border-white/[0.1] shrink-0 now-art"
                />
              ) : (
                <span className="w-[44px] h-[44px] rounded-[12px] bg-white/[0.05] border border-white/[0.08] flex items-center justify-center text-[var(--iskorka-muted)] shrink-0">
                  <Music className="w-[17px] h-[17px]" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-semibold text-[var(--iskorka-text)] truncate leading-tight">
                  {currentTrack ? currentTrack.title : t('home.ready')}
                </div>
                <div className="text-[11px] text-[var(--iskorka-muted)] truncate mt-0.5">
                  {currentTrack ? currentTrack.artist : t('player.startTrack')}
                </div>
                {currentTrack && (
                  <div className="now-progress mt-2">
                    <div
                      className="now-progress-fill"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                )}
              </div>
              {currentTrack && (
                <button
                  type="button"
                  onClick={togglePlay}
                  title={isPlaying ? t('player.pause') : t('player.play')}
                  className="now-play-btn w-7 h-7 rounded-full flex items-center justify-center shrink-0"
                >
                  {isPlaying ? (
                    <Pause className="w-3 h-3 fill-current" />
                  ) : (
                    <Play className="w-3 h-3 fill-current ml-0.5" />
                  )}
                </button>
              )}
            </div>
            {currentTrack && (
              <div className="mt-2 flex items-center justify-between text-[9px] font-mono tracking-[0.12em] text-[var(--iskorka-muted)] tabular-nums">
                <span>{formatTime(currentTime)}</span>
                <span>{formatTime(duration)}</span>
              </div>
            )}
          </div>
        )}

        <div
          className={`side-status flex items-center ${
            compact ? 'flex-col gap-1.5' : 'gap-2'
          }`}
        >
          {ciadpiState !== 'unavailable' && (
            <span
              title={
                ciadpiState === 'on'
                  ? 'CIADPI — встроенный обход активен'
                  : ciadpiState === 'off'
                    ? 'CIADPI — обход остановлен'
                    : 'CIADPI — проверка статуса…'
              }
              className={`side-status-pill ciadpi-pill ciadpi-pill--${ciadpiState} flex items-center gap-2 min-w-0`}
            >
              <span className="relative flex items-center justify-center shrink-0">
                <Sparkles className="w-3 h-3 text-[var(--iskorka-accent-2)]" />
              </span>
              {!compact && (
                <>
                  <span className="truncate font-mono text-[9.5px] tracking-[0.14em] uppercase">
                    {ciadpiState === 'on'
                      ? 'CIADPI / ACTIVE'
                      : ciadpiState === 'off'
                        ? 'CIADPI / OFF'
                        : 'CIADPI / ···'}
                  </span>
                  <span
                    className={`ml-auto status-led shrink-0 ${ciadpiState === 'off' ? 'status-led--off' : ''}`}
                  />
                </>
              )}
            </span>
          )}
          <button
            type="button"
            onClick={() => setUiPref('compactSidebar', !compactPref)}
            title={compact ? t('sidebar.expand') : t('sidebar.collapse')}
            aria-label={compact ? t('sidebar.expand') : t('sidebar.collapse')}
            className={`side-collapse-btn w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
              compact ? '' : 'ml-auto'
            }`}
          >
            {compact ? (
              <PanelLeftOpen className="w-[14px] h-[14px]" />
            ) : (
              <PanelLeftClose className="w-[14px] h-[14px]" />
            )}
          </button>
        </div>
      </div>
    </aside>
  );
}
