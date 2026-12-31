import { useEffect, useMemo, useRef, useState } from 'react';
import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  History,
  Home,
  Library,
  ListMusic,
  Loader2,
  Minus,
  Music,
  Play,
  Search,
  Settings,
  Snowflake,
  Square,
  UserRound,
  X,
} from '../ui/onyx-icons';
import { PageId, Track } from '../../types/track';
import { useLibraryStore } from '../../store/useLibraryStore';
import { usePlayerStore } from '../../store/usePlayerStore';
import { searchMusic } from '../../lib/musicSearch';
import { useSourceStore } from '../../store/useSourceStore';
import { useThemeStore } from '../../store/useThemeStore';
import { useT } from '../../i18n';

interface TopbarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  onBack?: () => void;
  onForward?: () => void;
  canBack?: boolean;
  canForward?: boolean;
}

interface NavTab {
  id: PageId;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
}

/* Короткая навигация в стиле референса: главное всегда под рукой. */
const NAV_TABS: NavTab[] = [
  { id: 'home', labelKey: 'nav.home', icon: Home },
  { id: 'history', labelKey: 'nav.history', icon: History },
  { id: 'library', labelKey: 'nav.library', icon: Library },
  { id: 'ether', labelKey: 'nav.search', icon: Search },
];

interface QuickCommand {
  id: string;
  label: string;
  hint: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  action: () => void;
}

export function Topbar({
  activePage,
  onNavigate,
  onBack,
  onForward,
  canBack = false,
  canForward = false,
}: TopbarProps) {
  const t = useT();
  const { allAvailableTracks, playlists, deletedPlaylistIds, setSearchQuery } = useLibraryStore();
  const { playTrack, startMyWave } = usePlayerStore();
  const musicSource = useSourceStore((s) => s.source);
  const holidayDecor = useThemeStore((s) => s.ui.holidayDecor);
  const setUiPref = useThemeStore((s) => s.setUiPref);

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [scResults, setScResults] = useState<Track[]>([]);
  const [scLoading, setScLoading] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const appWindow = useMemo(() => {
    if (!isTauri()) return null;
    try {
      return getCurrentWindow();
    } catch {
      return null;
    }
  }, []);
  const showWindowControls = Boolean(appWindow);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  useEffect(() => {
    setSearchQuery(query);
  }, [query, setSearchQuery]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setScResults([]);
      setScLoading(false);
      return;
    }

    let cancelled = false;
    setScLoading(true);
    const timer = window.setTimeout(() => {
      searchMusic(trimmed, musicSource)
        .then((tracks) => {
          if (!cancelled) {
            setScResults(tracks.slice(0, 6));
            setScLoading(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setScResults([]);
            setScLoading(false);
          }
        });
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, musicSource]);

  const commands: QuickCommand[] = useMemo(() => {
    const base: QuickCommand[] = [
      {
        id: 'cmd_wave',
        label: t('topbar.cmdWave'),
        hint: t('topbar.cmdWaveHint'),
        keywords: 'искра волна поток spark wave stream радио',
        icon: Play,
        action: () => {
          startMyWave();
          setOpen(false);
        },
      },
      ...NAV_TABS.map((tab) => ({
        id: `nav_${tab.id}`,
        label: t(tab.labelKey),
        hint: t('topbar.cmdSearchHint'),
        keywords: `${tab.id} ${t(tab.labelKey).toLowerCase()}`,
        icon: tab.icon,
        action: () => {
          onNavigate(tab.id);
          setOpen(false);
        },
      })),
      {
        id: 'nav_favorites',
        label: t('nav.favorites'),
        hint: t('topbar.cmdFavoritesHint'),
        keywords: 'избранное favorites лайки',
        icon: Heart,
        action: () => {
          onNavigate('favorites');
          setOpen(false);
        },
      },
      {
        id: 'nav_playlists',
        label: t('nav.playlists'),
        hint: t('topbar.cmdPlaylistsHint'),
        keywords: 'плейлисты playlists подборки',
        icon: ListMusic,
        action: () => {
          onNavigate('playlists');
          setOpen(false);
        },
      },
      {
        id: 'nav_profile',
        label: t('nav.profile'),
        hint: t('profile.localProfile'),
        keywords: 'профиль profile',
        icon: UserRound,
        action: () => {
          onNavigate('profile');
          setOpen(false);
        },
      },
      {
        id: 'nav_settings',
        label: t('nav.settings'),
        hint: t('topbar.cmdSettingsHint'),
        keywords: 'настройки settings темы цвета',
        icon: Settings,
        action: () => {
          onNavigate('settings');
          setOpen(false);
        },
      },
    ];

    const visiblePlaylists = playlists.filter((p) => !deletedPlaylistIds.includes(p.id));
    for (const pl of visiblePlaylists) {
      base.push({
        id: `pl_${pl.id}`,
        label: `${t('topbar.playlist')}: ${pl.name}`,
        hint: `${pl.track_ids.length} ${t('topbar.playlistHint')}`,
        keywords: `${t('topbar.playlist').toLowerCase()} ${pl.name.toLowerCase()}`,
        icon: ListMusic,
        action: () => {
          onNavigate('playlists');
          setOpen(false);
        },
      });
    }

    return base;
  }, [onNavigate, startMyWave, playlists, deletedPlaylistIds, t]);

  const filteredCommands = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands.slice(0, 6);
    return commands
      .filter(
        (c) =>
          c.label.toLowerCase().includes(q) ||
          c.hint.toLowerCase().includes(q) ||
          c.keywords.includes(q)
      )
      .slice(0, 5);
  }, [commands, query]);

  const localMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return allAvailableTracks()
      .filter(
        (tr) =>
          tr.title.toLowerCase().includes(q) ||
          tr.artist.toLowerCase().includes(q) ||
          tr.album.toLowerCase().includes(q)
      )
      .slice(0, 4);
  }, [allAvailableTracks, query]);

  const handlePlay = (track: Track, list: Track[]) => {
    playTrack(track, list);
    setOpen(false);
  };

  return (
    <header
      data-tauri-drag-region
      className="app-topbar onyx-topbar relative h-[64px] px-5 flex items-center gap-3 shrink-0 z-30 select-none"
    >
      {/* История / вперёд */}
      <div className="topbar-nav-cluster flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onBack}
          disabled={!canBack}
          title={t('common.back')}
          className="app-icon-btn onyx-icon-btn disabled:opacity-35 disabled:cursor-default"
        >
          <ChevronLeft className="w-[17px] h-[17px]" />
        </button>
        <button
          type="button"
          onClick={onForward}
          disabled={!canForward}
          title={t('common.forward')}
          className="app-icon-btn onyx-icon-btn disabled:opacity-35 disabled:cursor-default"
        >
          <ChevronRight className="w-[17px] h-[17px]" />
        </button>
      </div>

      <div className="topbar-page-hud hidden md:flex items-center gap-2.5 shrink-0" aria-hidden>
        <span className="hud-dot" />
        <span className="hud-label hud-label--dim">DSK / 01</span>
        <span className="topbar-page-name">{t(`nav.${activePage === 'ether' ? 'search' : activePage}`)}</span>
      </div>

      {/* Глобальный поиск: рефрактивная капсула */}
      <div ref={containerRef} className="topbar-search relative flex-1 max-w-[620px] mx-auto min-w-0">
        <span className="topbar-search-icon absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none">
          <Search className="w-[17px] h-[17px]" strokeWidth={1.4} />
        </span>
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder={t('topbar.placeholder')}
          className="app-search-input onyx-search-input w-full h-10 rounded-full pl-11 pr-16 text-[13px]"
        />
        {!query && (
          <span className="topbar-kbd absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
            ⌘ K
          </span>
        )}
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setScResults([]);
              inputRef.current?.focus();
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-full text-[var(--iskorka-muted)] hover:text-white hover:bg-white/[0.06] transition shrink-0"
            title={t('topbar.clear')}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}

        {open && (
          <div className="app-search-pop onyx-pop absolute left-0 right-0 mt-2 rounded-2xl border border-white/[0.08] shadow-[0_24px_60px_rgba(0,0,0,0.65)] overflow-hidden max-h-[70vh] overflow-y-auto z-50">
            {filteredCommands.length > 0 && (
              <div className="p-2">
                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  {t('topbar.sections')}
                </div>
                <div className="space-y-0.5">
                  {filteredCommands.map((cmd) => {
                    const Icon = cmd.icon;
                    return (
                      <button
                        key={cmd.id}
                        onClick={cmd.action}
                        className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/[0.05] text-left transition"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-[var(--iskorka-accent)]/15 border border-[var(--iskorka-accent)]/25 flex items-center justify-center text-[var(--iskorka-accent-2)] shrink-0">
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-zinc-100 truncate">
                              {cmd.label}
                            </div>
                            <div className="text-[10px] text-zinc-500 truncate">{cmd.hint}</div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {localMatches.length > 0 && (
              <div className="p-2 border-t border-white/[0.06]">
                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  {t('topbar.inLibrary')}
                </div>
                <div className="space-y-0.5">
                  {localMatches.map((tr) => (
                    <button
                      key={tr.id}
                      onClick={() => handlePlay(tr, localMatches)}
                      className="w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-xl hover:bg-white/[0.05] text-left transition group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-center shrink-0 overflow-hidden">
                          {tr.artwork_url ? (
                            <img src={tr.artwork_url} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <Music className="w-3.5 h-3.5 text-zinc-500" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-zinc-100 truncate">
                            {tr.title}
                          </div>
                          <div className="text-[10px] text-zinc-500 truncate">{tr.artist}</div>
                        </div>
                      </div>
                      <Play className="w-3.5 h-3.5 text-[var(--iskorka-accent-2)] opacity-0 group-hover:opacity-100 transition shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {query.trim().length >= 2 && (
              <div className="p-2 border-t border-white/[0.06]">
                <div className="flex items-center justify-between px-2.5 py-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                    SoundCloud
                  </span>
                  {scLoading && <Loader2 className="w-3 h-3 animate-spin text-[var(--iskorka-accent-2)]" />}
                </div>

                {!scLoading && scResults.length === 0 ? (
                  <div className="px-2.5 py-2 text-[11px] text-zinc-500">
                    {t('topbar.nothingFound')}
                  </div>
                ) : (
                  <div className="space-y-0.5">
                    {scResults.map((tr) => (
                      <button
                        key={tr.id}
                        onClick={() => handlePlay(tr, scResults)}
                        className="w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-xl hover:bg-white/[0.05] text-left transition group"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-center shrink-0 overflow-hidden">
                            {tr.artwork_url ? (
                              <img src={tr.artwork_url} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <Music className="w-3.5 h-3.5 text-zinc-500" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-zinc-100 truncate">
                              {tr.title}
                            </div>
                            <div className="text-[10px] text-zinc-500 truncate">{tr.artist}</div>
                          </div>
                        </div>
                        <Play className="w-3.5 h-3.5 text-[var(--iskorka-accent-2)] opacity-0 group-hover:opacity-100 transition shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Правый блок: управление окном */}
      <div className="flex items-center justify-end gap-2 shrink-0 min-w-[76px]">
        <button
          type="button"
          onClick={() => setUiPref('holidayDecor', !holidayDecor)}
          className={`onyx-icon-btn holiday-toggle ${holidayDecor ? 'is-active' : ''}`}
          aria-pressed={holidayDecor}
          title={t(holidayDecor ? 'holiday.toggleOff' : 'holiday.toggleOn')}
        >
          <Snowflake className="w-[17px] h-[17px]" />
        </button>
        <div className="topbar-sys-chip hidden xl:flex items-center gap-2" aria-hidden>
          <span className="sys-led" />
          <span className="hud-label hud-label--dim">SYS · ONLINE</span>
        </div>
        {showWindowControls && appWindow && (
          <>
            <button
              onClick={() => void appWindow.minimize()}
              title="Minimize"
              className="app-win-btn"
            >
              <Minus className="w-4 h-4" strokeWidth={1.8} />
            </button>
            <button
              onClick={() => void appWindow.toggleMaximize()}
              title="Maximize"
              className="app-win-btn"
            >
              <Square className="w-[15px] h-[15px]" strokeWidth={1.7} />
            </button>
            <button
              onClick={() => void appWindow.close()}
              title="Close"
              className="app-win-btn app-win-btn--close"
            >
              <X className="w-4 h-4" strokeWidth={1.8} />
            </button>
          </>
        )}
      </div>
    </header>
  );
}
