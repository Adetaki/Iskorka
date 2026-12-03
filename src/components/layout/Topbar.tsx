import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Home,
  Library,
  Heart,
  ListMusic,
  History,
  Settings,
  Waves,
  Play,
  Loader2,
  Music,
  Compass,
  X,
} from 'lucide-react';
import { PageId, Track } from '../../types/track';
import { useLibraryStore } from '../../store/useLibraryStore';
import { usePlayerStore } from '../../store/usePlayerStore';
import { searchSoundCloud } from '../../lib/tauri';

interface TopbarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
}

const pageTitles: Record<PageId, string> = {
  home: 'Главная',
  library: 'Медиатека',
  favorites: 'Избранное',
  playlists: 'Плейлисты',
  history: 'История',
  ether: 'Поиск',
  settings: 'Настройки',
  profile: 'Профиль',
};

interface QuickCommand {
  id: string;
  label: string;
  hint: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  action: () => void;
}

export function Topbar({ activePage, onNavigate }: TopbarProps) {
  const { allAvailableTracks, playlists, deletedPlaylistIds } = useLibraryStore();
  const { playTrack, startMyWave } = usePlayerStore();

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [scResults, setScResults] = useState<Track[]>([]);
  const [scLoading, setScLoading] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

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
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setScResults([]);
      setScLoading(false);
      return;
    }

    let cancelled = false;
    setScLoading(true);
    const timer = window.setTimeout(() => {
      searchSoundCloud(trimmed)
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
  }, [query]);

  const commands: QuickCommand[] = useMemo(() => {
    const base: QuickCommand[] = [
      {
        id: 'cmd_wave',
        label: 'Запустить Искру',
        hint: 'Бесконечный поток под твой вкус',
        keywords: 'искра волна поток ai stream радио',
        icon: Waves,
        action: () => {
          startMyWave();
          setOpen(false);
        },
      },
      {
        id: 'nav_home',
        label: 'Главная',
        hint: 'Стартовый экран и быстрый доступ',
        keywords: 'главная home старт',
        icon: Home,
        action: () => {
          onNavigate('home');
          setOpen(false);
        },
      },
      {
        id: 'nav_ether',
        label: 'Поиск по SoundCloud',
        hint: 'Открыть страницу поиска треков',
        keywords: 'поиск soundcloud sc эфир треки',
        icon: Compass,
        action: () => {
          onNavigate('ether');
          setOpen(false);
        },
      },
      {
        id: 'nav_library',
        label: 'Медиатека',
        hint: 'Локальные папки и скачанные треки',
        keywords: 'медиатека библиотека папки оффлайн локальные',
        icon: Library,
        action: () => {
          onNavigate('library');
          setOpen(false);
        },
      },
      {
        id: 'nav_favorites',
        label: 'Избранное',
        hint: 'Лайкнутые и автоскачанные треки',
        keywords: 'избранное лайки сердечко любимые',
        icon: Heart,
        action: () => {
          onNavigate('favorites');
          setOpen(false);
        },
      },
      {
        id: 'nav_playlists',
        label: 'Плейлисты',
        hint: 'Управление подборками и обложками',
        keywords: 'плейлисты подборки альбомы',
        icon: ListMusic,
        action: () => {
          onNavigate('playlists');
          setOpen(false);
        },
      },
      {
        id: 'nav_history',
        label: 'История прослушивания',
        hint: 'Последние запущенные треки',
        keywords: 'история последние прослушанные недавние history',
        icon: History,
        action: () => {
          onNavigate('history');
          setOpen(false);
        },
      },
      {
        id: 'nav_settings',
        label: 'Настройки, темы и прокси',
        hint: 'Оформление, своя тема, SOCKS5/HTTP',
        keywords: 'настройки темы цвета прокси vpn socks5 оформление',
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
        label: `Плейлист: ${pl.name}`,
        hint: `${pl.track_ids.length} треков`,
        keywords: `плейлист ${pl.name.toLowerCase()}`,
        icon: ListMusic,
        action: () => {
          onNavigate('playlists');
          setOpen(false);
        },
      });
    }

    return base;
  }, [onNavigate, startMyWave, playlists, deletedPlaylistIds]);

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
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q)
      )
      .slice(0, 4);
  }, [allAvailableTracks, query]);

  const handlePlay = (track: Track, list: Track[]) => {
    playTrack(track, list);
    setOpen(false);
  };

  return (
    <header className="relative h-14 px-6 border-b border-white/[0.06] bg-[#08070d]/90 backdrop-blur-md flex items-center justify-between gap-4 shrink-0 z-30">
      <h1 className="text-xs font-bold tracking-wider uppercase text-zinc-300 shrink-0">
        {pageTitles[activePage]}
      </h1>

      <div ref={containerRef} className="relative w-full max-w-md mx-auto">
        <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="Поиск по SoundCloud, медиатеке и разделам..."
          className="w-full bg-[#12101c] border border-white/[0.08] rounded-full pl-9 pr-24 py-1.5 text-xs text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-purple-500/50 transition"
        />

        <div className="flex items-center gap-1.5 absolute right-2 top-1/2 -translate-y-1/2">
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setScResults([]);
                inputRef.current?.focus();
              }}
              className="p-1 rounded-full text-zinc-400 hover:text-white hover:bg-white/[0.06] transition shrink-0"
              title="Очистить"
            >
              <X className="w-3 h-3" />
            </button>
          )}

          <span className="text-[10px] font-mono text-zinc-500 bg-white/[0.04] border border-white/[0.07] px-2 py-0.5 rounded-full pointer-events-none shrink-0">
            Ctrl + K
          </span>
        </div>

        {open && (
          <div className="absolute left-0 right-0 mt-2 rounded-2xl bg-[#12101a] border border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.75)] overflow-hidden max-h-[70vh] overflow-y-auto z-50">
            {filteredCommands.length > 0 && (
              <div className="p-2">
                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  Разделы и действия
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
                          <div className="w-7 h-7 rounded-lg bg-purple-500/15 border border-purple-500/25 flex items-center justify-center text-purple-300 shrink-0">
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
                  В твоей библиотеке
                </div>
                <div className="space-y-0.5">
                  {localMatches.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => handlePlay(t, localMatches)}
                      className="w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-xl hover:bg-white/[0.05] text-left transition group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-center shrink-0 overflow-hidden">
                          {t.artwork_url ? (
                            <img src={t.artwork_url} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <Music className="w-3.5 h-3.5 text-zinc-500" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-zinc-100 truncate">
                            {t.title}
                          </div>
                          <div className="text-[10px] text-zinc-500 truncate">{t.artist}</div>
                        </div>
                      </div>
                      <Play className="w-3.5 h-3.5 text-purple-300 opacity-0 group-hover:opacity-100 transition shrink-0" />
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
                  {scLoading && <Loader2 className="w-3 h-3 animate-spin text-purple-400" />}
                </div>

                {!scLoading && scResults.length === 0 ? (
                  <div className="px-2.5 py-2 text-[11px] text-zinc-500">
                    Ничего не найдено в SoundCloud
                  </div>
                ) : (
                  <div className="space-y-0.5">
                    {scResults.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => handlePlay(t, scResults)}
                        className="w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-xl hover:bg-white/[0.05] text-left transition group"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-center shrink-0 overflow-hidden">
                            {t.artwork_url ? (
                              <img
                                src={t.artwork_url}
                                alt=""
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Music className="w-3.5 h-3.5 text-zinc-500" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-zinc-100 truncate">
                              {t.title}
                            </div>
                            <div className="text-[10px] text-zinc-500 truncate">{t.artist}</div>
                          </div>
                        </div>
                        <Play className="w-3.5 h-3.5 text-purple-300 opacity-0 group-hover:opacity-100 transition shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="w-20 hidden sm:block shrink-0" />
    </header>
  );
}