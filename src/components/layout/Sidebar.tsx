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
  Waves,
  Plus,
  User,
} from 'lucide-react';
import { PageId } from '../../types/track';
import { useLibraryStore } from '../../store/useLibraryStore';
import { usePlayerStore } from '../../store/usePlayerStore';
import { THEME_PRESETS, useThemeStore } from '../../store/useThemeStore';

interface SidebarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  rightPanelOpen?: boolean;
}

const navItems: { id: PageId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Главная', icon: Home },
  { id: 'ether', label: 'Поиск', icon: Search },
  { id: 'library', label: 'Медиатека', icon: Library },
  { id: 'favorites', label: 'Избранное', icon: Heart },
  { id: 'playlists', label: 'Плейлисты', icon: ListMusic },
  { id: 'history', label: 'История', icon: History },
  { id: 'profile', label: 'Профиль', icon: User },
];

const THEME_SUBTITLES: Record<string, string> = {
  iskorka: 'AUDIO ENGINE',
  crimson: 'CRIMSON PULSE',
  cyber: 'CYBER GRID',
  moss: 'MOSS SIGNAL',
  gold: 'GOLD FREQUENCY',
  frost: 'FROST WAVE',
  custom: 'CUSTOM ENGINE',
};

function SidebarCatBadge({ compact }: { compact: boolean }) {
  return (
    <div className="flex items-center justify-center py-0.5 select-none pointer-events-none shrink-0">
      <svg
        viewBox="0 0 180 54"
        className={`${compact ? 'w-9 h-7' : 'w-32 h-9'} text-purple-300/75 transition-all duration-200`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {!compact && (
          <>
            <path
              d="M24 14L25.6 18.4L30 20L25.6 21.6L24 26L22.4 21.6L18 20L22.4 18.4L24 14Z"
              fill="currentColor"
              fillOpacity="0.55"
            />
            <path
              d="M36 33L36.9 35.4L39.3 36.3L36.9 37.2L36 39.6L35.1 37.2L32.7 36.3L35.1 35.4L36 33Z"
              fill="currentColor"
              fillOpacity="0.4"
            />
          </>
        )}
        <path
          d="M64 21L61 9L73 15.5C78 13.8 84 13.5 90 13.5C96 13.5 102 13.8 107 15.5L119 9L116 21C121 25 123 30.5 122 36.5C120.5 44.5 111 48 90 48C69 48 59.5 44.5 58 36.5C57 30.5 59 25 64 21Z"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="77" cy="30" r="3.2" fill="currentColor" />
        <circle cx="103" cy="30" r="3.2" fill="currentColor" />
        <circle cx="76" cy="29" r="1" fill="#08070d" />
        <circle cx="102" cy="29" r="1" fill="#08070d" />
        <path d="M87.5 34.5H92.5L90 37.5L87.5 34.5Z" fill="currentColor" />
        <path
          d="M83.5 39.5C85.2 41.8 88.2 41.8 90 39.2C91.8 41.8 94.8 41.8 96.5 39.5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {!compact && (
          <>
            <path d="M53 29L63 31" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M52 35L62 35" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M127 29L117 31" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M128 35L118 35" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            <path
              d="M150 16L151.5 20.2L155.7 21.7L151.5 23.2L150 27.4L148.5 23.2L144.3 21.7L148.5 20.2L150 16Z"
              fill="currentColor"
              fillOpacity="0.55"
            />
            <path
              d="M140 35L140.8 37.2L143 38L140.8 38.8L140 41L139.2 38.8L137 38L139.2 37.2L140 35Z"
              fill="currentColor"
              fillOpacity="0.4"
            />
          </>
        )}
      </svg>
    </div>
  );
}

export function Sidebar({ activePage, onNavigate, rightPanelOpen = false }: SidebarProps) {
  const [clicks, setClicks] = useState(0);
  const [tapPulse, setTapPulse] = useState(false);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const query = rightPanelOpen ? '(max-width: 1260px)' : '(max-width: 960px)';
    const mql = window.matchMedia(query);

    setCompact(mql.matches);

    const onChange = (e: MediaQueryListEvent) => {
      setCompact(e.matches);
    };

    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [rightPanelOpen]);

  const {
    unlockTwilight,
    twilightUnlocked,
    playlists,
    deletedPlaylistIds,
    playlistCovers,
  } = useLibraryStore();
  const { startMyWave, waveMode, isWaveLoading, isPlaying } = usePlayerStore();
  const { activeTheme, customPalette } = useThemeStore();

  const currentPalette =
    activeTheme === 'custom'
      ? customPalette
      : THEME_PRESETS.find((t) => t.id === activeTheme)?.palette ?? THEME_PRESETS[0].palette;

  const visiblePlaylists = playlists.filter((p) => !deletedPlaylistIds.includes(p.id));

  useEffect(() => {
    if (!tapPulse) return;
    const t = window.setTimeout(() => setTapPulse(false), 300);
    return () => window.clearTimeout(t);
  }, [tapPulse]);

  const handleBrandClick = () => {
    const next = clicks + 1;
    setClicks(next);
    setTapPulse(true);
    if (next >= 5 && !twilightUnlocked) {
      unlockTwilight();
      setClicks(0);
    }
  };

  const liveGlow = isPlaying || waveMode;

  return (
    <aside
      style={{
        width: compact ? '72px' : '256px',
        minWidth: compact ? '72px' : '256px',
        maxWidth: compact ? '72px' : '256px',
      }}
      className={`${
        compact ? 'px-2' : 'px-4'
      } h-full overflow-hidden bg-[#08070d]/95 border-r border-white/[0.06] flex flex-col py-4 shrink-0 transition-[width,min-width,max-width,padding] duration-200`}
    >
      {/* Заголовок / логотип */}
      <button
        type="button"
        onClick={handleBrandClick}
        className={`flex flex-col ${
          compact ? 'items-center px-0' : 'items-start px-2'
        } mb-4 text-left group focus:outline-none shrink-0 transition-transform duration-200 ${
          tapPulse ? 'scale-[0.98]' : ''
        }`}
        title="iskorka"
      >
        {compact ? (
          <div
            style={{
              boxShadow: liveGlow ? `0 0 18px ${currentPalette.accent}45` : undefined,
            }}
            className="iskorka-glass relative w-10 h-10 rounded-2xl bg-white/[0.03] border border-white/10 flex items-center justify-center transition-all duration-300 group-hover:scale-105"
          >
            <svg
              viewBox="0 0 24 24"
              className="w-5 h-5"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <linearGradient id="iskorka-spark-grad" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor={currentPalette.accentSecondary} />
                  <stop offset="100%" stopColor={currentPalette.accent} />
                </linearGradient>
              </defs>
              <path
                d="M11.5 2.5C11.8 7.5 13.5 9.2 18.5 9.5C13.5 9.8 11.8 11.5 11.5 16.5C11.2 11.5 9.5 9.8 4.5 9.5C9.5 9.2 11.2 7.5 11.5 2.5Z"
                fill="url(#iskorka-spark-grad)"
              />
              <path
                d="M17.5 14.5C17.7 16.7 18.4 17.4 20.5 17.5C18.4 17.6 17.7 18.3 17.5 20.5C17.3 18.3 16.6 17.6 14.5 17.5C16.6 17.4 17.3 16.7 17.5 14.5Z"
                fill={currentPalette.accentSecondary}
                fillOpacity="0.85"
              />
            </svg>

            {liveGlow && (
              <span
                style={{
                  backgroundColor: currentPalette.accentSecondary,
                  boxShadow: `0 0 8px ${currentPalette.accentSecondary}`,
                }}
                className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#08070d] animate-pulse"
              />
            )}
          </div>
        ) : (
          <>
            <div className="relative flex items-center gap-2">
              <span className="text-xl font-extrabold tracking-tight text-white">
                iskorka
              </span>
              {liveGlow && (
                <span
                  style={{
                    backgroundColor: currentPalette.accentSecondary,
                    boxShadow: `0 0 10px ${currentPalette.accentSecondary}`,
                  }}
                  className="w-2 h-2 rounded-full animate-pulse shrink-0"
                />
              )}
            </div>
            <div
              style={{ color: currentPalette.accentSecondary }}
              className="text-[10px] font-bold tracking-[0.18em] opacity-85 transition-colors duration-300 truncate"
            >
              {THEME_SUBTITLES[activeTheme] ?? 'AUDIO ENGINE'}
            </div>
          </>
        )}
      </button>

      {/* Кнопка «Искра» */}
      <button
        type="button"
        onClick={() => startMyWave()}
        title="Искра (поток)"
        className={`iskorka-glass ${
          compact
            ? 'w-11 h-11 mx-auto justify-center px-0'
            : 'w-full justify-between px-3.5 py-2.5'
        } mb-4 rounded-2xl flex items-center border text-xs font-bold transition shrink-0 ${
          waveMode
            ? 'bg-gradient-to-r from-purple-600/30 to-fuchsia-600/20 border-purple-400/50 text-white shadow-[0_0_25px_rgba(168,85,247,0.25)]'
            : 'bg-white/[0.03] hover:bg-purple-600/15 border-white/10 hover:border-purple-500/40 text-zinc-200'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <Waves className={`w-4 h-4 text-purple-400 shrink-0 ${isWaveLoading ? 'animate-pulse' : ''}`} />
          {!compact && <span>Искра</span>}
        </div>
        {!compact && (
          <span
            style={{
              backgroundColor: `${currentPalette.accent}33`,
              color: currentPalette.accentSecondary,
              borderColor: `${currentPalette.accent}55`,
            }}
            className="px-2 py-0.5 rounded-full border text-[10px] font-bold tracking-wider"
          >
            {waveMode ? 'LIVE' : 'AI'}
          </span>
        )}
      </button>

      {!compact && (
        <div className="text-[10px] font-bold tracking-[0.2em] text-zinc-500 px-3 mb-1.5 shrink-0">
          НАВИГАЦИЯ
        </div>
      )}

      {/* Навигация */}
      <nav className="space-y-1 shrink-0">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              type="button"
              key={item.id}
              onClick={() => onNavigate(item.id)}
              title={item.label}
              className={`w-full flex items-center ${
                compact ? 'justify-center px-0' : 'gap-3 px-3'
              } py-2 rounded-xl text-sm font-medium transition ${
                active
                  ? 'bg-gradient-to-r from-purple-600/25 to-transparent text-white border-l-2 border-purple-400'
                  : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.03]'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-purple-400' : 'text-zinc-500'}`} />
              {!compact && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Плейлисты — скроллящаяся зона */}
      <div className="mt-3 pt-3 border-t border-white/[0.06] flex flex-col flex-1 min-h-0 overflow-hidden">
        <div
          className={`flex items-center ${
            compact ? 'justify-center px-0' : 'justify-between px-3'
          } mb-1.5 shrink-0`}
        >
          {!compact && (
            <span className="text-[10px] font-bold tracking-[0.18em] text-zinc-500">
              ПЛЕЙЛИСТЫ
            </span>
          )}
          <button
            type="button"
            onClick={() => onNavigate('playlists')}
            title="Плейлисты"
            className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] transition"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="space-y-1 overflow-y-auto pr-0.5 flex-1 min-h-0">
          {visiblePlaylists.length === 0 ? (
            <button
              type="button"
              onClick={() => onNavigate('playlists')}
              title="Создать первый плейлист"
              className={`w-full ${
                compact ? 'flex justify-center px-0' : 'text-left px-3'
              } py-2 rounded-xl text-xs text-zinc-500 hover:text-zinc-300 hover:bg-white/[0.02] transition`}
            >
              {compact ? <ListMusic className="w-4 h-4" /> : 'Создать первый плейлист...'}
            </button>
          ) : (
            visiblePlaylists.map((pl) => {
              const cover = playlistCovers[pl.id];
              return (
                <button
                  type="button"
                  key={pl.id}
                  onClick={() => onNavigate('playlists')}
                  title={`${pl.name} (${pl.track_ids.length} треков)`}
                  className={`w-full flex items-center ${
                    compact ? 'justify-center px-0' : 'gap-2.5 px-2.5'
                  } py-1.5 rounded-xl hover:bg-white/[0.04] transition text-left group`}
                >
                  {cover ? (
                    <img
                      src={cover}
                      alt={pl.name}
                      className="w-8 h-8 rounded-lg object-cover border border-white/10 shrink-0"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-lg bg-purple-500/15 border border-purple-500/25 flex items-center justify-center text-purple-300 shrink-0">
                      <ListMusic className="w-3.5 h-3.5" />
                    </div>
                  )}
                  {!compact && (
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-zinc-200 group-hover:text-white truncate">
                        {pl.name}
                      </div>
                      <div className="text-[10px] text-zinc-500 truncate">
                        {pl.track_ids.length} треков
                      </div>
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Нижняя панель: Настройки + котик + статус */}
      <div className="space-y-2 pt-3 mt-2 border-t border-white/[0.06] shrink-0">
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          title="Настройки"
          className={`w-full flex items-center ${
            compact ? 'justify-center px-0' : 'gap-3 px-3'
          } py-2 rounded-xl text-sm font-medium transition ${
            activePage === 'settings'
              ? 'bg-purple-600/20 text-purple-200'
              : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]'
          }`}
        >
          <Settings className="w-4 h-4 text-zinc-500 shrink-0" />
          {!compact && <span className="truncate">Настройки</span>}
        </button>

        <SidebarCatBadge compact={compact} />

        {compact ? (
          <div
            title="Iskorka — Ciadpi active"
            className="flex items-center justify-center py-1"
          >
            <div className="relative w-9 h-9 rounded-full bg-purple-600/20 border border-purple-500/40 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-purple-300" />
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#08070d] shadow-[0_0_8px_#34d399]" />
            </div>
          </div>
        ) : (
          <div
            title="Iskorka — Ciadpi active"
            className="flex items-center justify-between px-3 py-2 rounded-2xl bg-gradient-to-r from-white/[0.03] to-transparent border border-white/[0.06]"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-full bg-purple-600/20 border border-purple-500/40 flex items-center justify-center shrink-0">
                <Sparkles className="w-3.5 h-3.5 text-purple-300" />
              </div>
              <div>
                <div className="text-xs font-semibold text-zinc-100">Iskorka</div>
                <div className="text-[10px] text-emerald-400">Ciadpi active</div>
              </div>
            </div>
            <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399] shrink-0" />
          </div>
        )}
      </div>
    </aside>
  );
}