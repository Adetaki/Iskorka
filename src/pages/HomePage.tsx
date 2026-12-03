import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Shuffle,
  Heart,
  Waves,
  Sparkles,
  Music,
  Loader2,
  ImagePlus,
  ListMusic,
  History,
  Library,
  Moon,
} from 'lucide-react';
import { PageId, Track } from '../types/track';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { useProfileStore } from '../store/useProfileStore';
import { THEME_PRESETS, useThemeStore } from '../store/useThemeStore';
import twilightFallback from '../assets/twilight-peek.jpg';
import iskorkaLogo from '../assets/iskorka-logo.jpg';

function formatTime(sec: number) {
  if (!sec || isNaN(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function getTimeGreeting(date = new Date()): string {
  const hour = date.getHours();

  if (hour >= 5 && hour < 12) return 'Доброе утро,';
  if (hour >= 12 && hour < 17) return 'Добрый день,';
  if (hour >= 17 && hour < 23) return 'Добрый вечер,';
  return 'Доброй ночи,';
}

interface ForYouCardItem {
  id: string;
  title: string;
  subtitle: string;
  cover?: string | null;
  gradient?: string;
  glowColor?: string;
  waterIcon?: 'heart' | 'library' | 'moon' | 'playlist';
  onPlay: () => void;
  onOpen: () => void;
}

export function HomePage({ onNavigate }: { onNavigate: (p: PageId) => void }) {
  const {
    favorites,
    playlists,
    deletedPlaylistIds,
    playlistCovers,
    savedTracksMeta,
    allAvailableTracks,
    toggleFavorite,
  } = useLibraryStore();

  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    history,
    playTrack,
    togglePlay,
    startMyWave,
    isWaveLoading,
  } = usePlayerStore();

  const { profile, setBannerFromFile } = useProfileStore();
  const { activeTheme, customPalette } = useThemeStore();

  const bannerInputRef = useRef<HTMLInputElement | null>(null);

  const currentPalette =
    activeTheme === 'custom'
      ? customPalette
      : THEME_PRESETS.find((t) => t.id === activeTheme)?.palette ?? THEME_PRESETS[0].palette;

  const availableTracks = useMemo(() => allAvailableTracks(), [allAvailableTracks]);

  const activeWidgetTrack: Track | null =
    currentTrack ?? history[0]?.track ?? availableTracks[0] ?? null;
  const isWidgetTrackPlaying = Boolean(
    currentTrack && activeWidgetTrack?.id === currentTrack.id && isPlaying
  );
  const isWidgetFav = activeWidgetTrack ? favorites.includes(activeWidgetTrack.id) : false;

  const widgetProgress =
    currentTrack && activeWidgetTrack?.id === currentTrack.id && duration > 0
      ? Math.min(100, Math.max(0, (currentTime / duration) * 100))
      : 0;

  const handleShuffleStart = () => {
    const pool = availableTracks.length > 0 ? availableTracks : history.map((h) => h.track);
    if (pool.length === 0) {
      void startMyWave();
      return;
    }
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    void playTrack(shuffled[0], shuffled);
  };

  const handlePlayFavorites = () => {
    const map = new Map<string, Track>();
    for (const t of availableTracks) map.set(t.id, t);
    for (const [id, t] of Object.entries(savedTracksMeta)) map.set(id, t);

    const favTracks = favorites.map((id) => map.get(id)).filter((t): t is Track => Boolean(t));
    if (favTracks.length > 0) {
      void playTrack(favTracks[0], favTracks);
    } else {
      onNavigate('favorites');
    }
  };

  const visiblePlaylists = useMemo(
    () => playlists.filter((p) => !deletedPlaylistIds.includes(p.id)),
    [playlists, deletedPlaylistIds]
  );

  const forYouCards = useMemo<ForYouCardItem[]>(() => {
    const cards: ForYouCardItem[] = [
      {
        id: 'fav-mix',
        title: 'Твои любимые треки',
        subtitle: `Плейлист • ${favorites.length} треков`,
        gradient: 'linear-gradient(135deg, #3b0d2c 0%, #1d0c24 52%, #0f0a16 100%)',
        glowColor: 'rgba(244, 63, 94, 0.35)',
        waterIcon: 'heart',
        onPlay: handlePlayFavorites,
        onOpen: () => onNavigate('favorites'),
      },
      {
        id: 'iskra-wave',
        title: 'Искра',
        subtitle: 'Персональный микс',
        cover: currentTrack?.artwork_url || iskorkaLogo,
        onPlay: () => void startMyWave(),
        onOpen: () => void startMyWave(),
      },
    ];

    const playlistGradients = [
      {
        gradient: 'linear-gradient(135deg, #172347 0%, #12132b 55%, #0b0a14 100%)',
        glowColor: 'rgba(99, 102, 241, 0.34)',
      },
      {
        gradient: 'linear-gradient(135deg, #103236 0%, #0e1d26 55%, #0a0c14 100%)',
        glowColor: 'rgba(20, 184, 166, 0.32)',
      },
    ];

    visiblePlaylists.slice(0, 2).forEach((pl, idx) => {
      const plTracks = pl.track_ids
        .map((id) => savedTracksMeta[id] || availableTracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t));

      const customCover = playlistCovers[pl.id] || null;
      const style = playlistGradients[idx % playlistGradients.length];

      cards.push({
        id: pl.id,
        title: pl.name,
        subtitle: `Плейлист • ${pl.track_ids.length} треков`,
        cover: customCover,
        gradient: style.gradient,
        glowColor: style.glowColor,
        waterIcon: 'playlist',
        onPlay: () => {
          if (plTracks.length > 0) {
            void playTrack(plTracks[0], plTracks);
          } else {
            onNavigate('playlists');
          }
        },
        onOpen: () => onNavigate('playlists'),
      });
    });

    if (cards.length < 3) {
      cards.push({
        id: 'local-lib',
        title: 'Моя медиатека',
        subtitle: `Локально • ${availableTracks.length} треков`,
        gradient: 'linear-gradient(135deg, #17254a 0%, #11142c 55%, #0a0913 100%)',
        glowColor: 'rgba(59, 130, 246, 0.34)',
        waterIcon: 'library',
        onPlay: () => {
          if (availableTracks.length > 0) {
            void playTrack(availableTracks[0], availableTracks);
          } else {
            onNavigate('library');
          }
        },
        onOpen: () => onNavigate('library'),
      });
    }

    if (cards.length < 4) {
      cards.push({
        id: 'night-vibe',
        title: 'Ночной вайб',
        subtitle: 'Поток под настроение',
        gradient: 'linear-gradient(135deg, #271547 0%, #160e29 55%, #0b0913 100%)',
        glowColor: 'rgba(168, 85, 247, 0.36)',
        waterIcon: 'moon',
        onPlay: () => void startMyWave(),
        onOpen: () => onNavigate('ether'),
      });
    }

    return cards.slice(0, 4);
  }, [
    favorites,
    savedTracksMeta,
    availableTracks,
    currentTrack,
    visiblePlaylists,
    playlistCovers,
  ]);

  const [greeting, setGreeting] = useState(() => getTimeGreeting());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setGreeting(getTimeGreeting());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const recentTracks = useMemo(() => {
    const seen = new Set<string>();
    const list: Track[] = [];
    for (const entry of history) {
      if (!seen.has(entry.track.id)) {
        seen.add(entry.track.id);
        list.push(entry.track);
      }
      if (list.length >= 8) break;
    }
    if (list.length === 0) {
      return availableTracks.slice(0, 8);
    }
    return list;
  }, [history, availableTracks]);

  const bannerSrc = profile.bannerUrl || twilightFallback;

  const handleQuickBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await setBannerFromFile(file);
    e.target.value = '';
  };

  return (
    <div className="@container/home space-y-4">
      <input
        ref={bannerInputRef}
        type="file"
        accept="image/*"
        onChange={handleQuickBannerUpload}
        className="hidden"
      />

      {/* Компактный Hero-баннер с container-адаптивом */}
      <div className="relative rounded-3xl overflow-hidden border border-white/10 min-h-[168px] @[640px]/home:min-h-[190px] flex items-center justify-between gap-4 px-5 @[640px]/home:px-6 py-4 @[640px]/home:py-5 shadow-[0_16px_45px_rgba(0,0,0,0.45)] group">
        <img
          src={bannerSrc}
          alt="Фон главной"
          className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none transition-transform duration-700 group-hover:scale-[1.02]"
        />

        <div
          style={{
            background: `linear-gradient(95deg, rgba(10, 9, 17, 0.94) 0%, rgba(10, 9, 17, 0.8) 52%, rgba(10, 9, 17, 0.42) 100%)`,
          }}
          className="absolute inset-0 pointer-events-none"
        />
        <div
          style={{
            background: `radial-gradient(circle at 75% 35%, ${currentPalette.accent}38, transparent 62%)`,
          }}
          className="absolute inset-0 pointer-events-none"
        />

        <button
          type="button"
          onClick={() => bannerInputRef.current?.click()}
          title="Поставить свою фотку на фон"
          className="absolute top-3 right-3 z-20 opacity-0 group-hover:opacity-100 flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/15 text-[11px] font-medium text-zinc-200 transition"
        >
          <ImagePlus className="w-3.5 h-3.5 text-purple-300" />
          <span>Фон</span>
        </button>

        {/* Левая часть: Приветствие + кнопки */}
        <div className="relative z-10 flex-1 min-w-0 space-y-3 my-auto">
          <div className="space-y-1">
            <h1 className="text-xl @[420px]/home:text-2xl @[760px]/home:text-3xl font-extrabold tracking-tight text-white leading-tight flex flex-wrap items-baseline gap-x-2">
              <span>{greeting}</span>
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                title="Открыть профиль"
                style={{ color: currentPalette.accentSecondary }}
                className="hover:underline decoration-2 underline-offset-4 transition truncate max-w-full"
              >
                {profile.nickname}
              </button>
              <span style={{ color: currentPalette.accentSecondary }}>♡</span>
            </h1>

            <p className="text-xs @[640px]/home:text-sm text-zinc-300/90 font-medium line-clamp-1">
              {profile.bio || 'Слушай музыку. Наслаждайся моментом.'}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void startMyWave()}
              disabled={isWaveLoading}
              className="flex items-center gap-2 px-4 @[640px]/home:px-5 py-2 rounded-full bg-purple-600 hover:bg-purple-500 text-xs @[640px]/home:text-sm font-bold text-white shadow-[0_6px_22px_rgba(168,85,247,0.45)] hover:scale-[1.02] active:scale-[0.98] transition disabled:opacity-60"
            >
              {isWaveLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
              <span>Искра</span>
            </button>

            <button
              type="button"
              onClick={handleShuffleStart}
              title="Случайный микс из библиотеки"
              className="iskorka-glass w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 flex items-center justify-center text-white transition hover:scale-105 active:scale-95 shrink-0"
            >
              <Shuffle className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Правая карточка «Сейчас играет» показывается только когда хватает места в контейнере */}
        <div className="iskorka-glass hidden @[640px]/home:block relative z-10 w-[275px] @[880px]/home:w-[325px] rounded-2xl bg-[#12101a]/75 backdrop-blur-xl border border-white/15 p-3.5 space-y-2.5 shrink-0 shadow-[0_12px_30px_rgba(0,0,0,0.45)]">
          <div className="flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-1.5 text-zinc-200 font-semibold">
              <Waves
                style={{ color: currentPalette.accentSecondary }}
                className={`w-3.5 h-3.5 ${isWidgetTrackPlaying ? 'animate-pulse' : ''}`}
              />
              <span>{currentTrack ? 'Сейчас играет' : 'Готово к запуску'}</span>
            </div>
            {isWidgetTrackPlaying && (
              <span
                style={{ color: currentPalette.accentSecondary }}
                className="text-[10px] font-bold tracking-wider uppercase"
              >
                LIVE
              </span>
            )}
          </div>

          {activeWidgetTrack ? (
            <>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (currentTrack?.id === activeWidgetTrack.id) {
                      togglePlay();
                    } else {
                      void playTrack(activeWidgetTrack);
                    }
                  }}
                  className="relative w-12 h-12 rounded-xl overflow-hidden border border-white/15 shrink-0 group/cov"
                >
                  {activeWidgetTrack.artwork_url ? (
                    <img
                      src={activeWidgetTrack.artwork_url}
                      alt={activeWidgetTrack.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-white/[0.06] flex items-center justify-center">
                      <Music className="w-4 h-4 text-zinc-400" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/45 opacity-0 group-hover/cov:opacity-100 flex items-center justify-center text-white transition">
                    {isWidgetTrackPlaying ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </div>
                </button>

                <div className="min-w-0 flex-1">
                  <div className="text-xs @[880px]/home:text-sm font-bold text-white truncate">
                    {activeWidgetTrack.title}
                  </div>
                  <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                    {activeWidgetTrack.artist}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void toggleFavorite(activeWidgetTrack.id, activeWidgetTrack)}
                  title={isWidgetFav ? 'Убрать из избранного' : 'В избранное'}
                  className={`p-1 rounded-lg transition shrink-0 ${
                    isWidgetFav ? 'text-pink-400' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isWidgetFav ? 'fill-current' : ''}`} />
                </button>
              </div>

              <div className="space-y-1">
                <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    style={{
                      width: `${widgetProgress}%`,
                      background: `linear-gradient(90deg, ${currentPalette.accent}, ${currentPalette.accentSecondary})`,
                    }}
                    className="h-full rounded-full transition-[width] duration-150"
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400">
                  <span>
                    {currentTrack?.id === activeWidgetTrack.id ? formatTime(currentTime) : '0:00'}
                  </span>
                  <span>
                    {formatTime(
                      currentTrack?.id === activeWidgetTrack.id
                        ? duration || activeWidgetTrack.duration
                        : activeWidgetTrack.duration
                    )}
                  </span>
                </div>
              </div>
            </>
          ) : (
            <div className="py-2 text-center">
              <div className="text-xs text-zinc-400">Нажми «Искра», чтобы включить поток</div>
            </div>
          )}
        </div>
      </div>

      {/* Секция «Для тебя» с адаптацией под реальную ширину контейнера */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2">
          <Sparkles style={{ color: currentPalette.accentSecondary }} className="w-4 h-4" />
          <h2 className="text-sm @[640px]/home:text-base font-bold text-white tracking-tight">
            Для тебя
          </h2>
        </div>

        <div className="grid grid-cols-1 @[420px]/home:grid-cols-2 @[780px]/home:grid-cols-4 gap-3">
          {forYouCards.map((card) => (
            <div
              key={card.id}
              onClick={card.onOpen}
              style={!card.cover && card.gradient ? { background: card.gradient } : undefined}
              className="group relative h-24 rounded-3xl overflow-hidden border border-white/[0.08] bg-[#12101a] cursor-pointer shadow-md hover:border-purple-400/40 transition-all duration-300"
            >
              {card.cover ? (
                <>
                  <img
                    src={card.cover}
                    alt={card.title}
                    className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#09080e]/95 via-[#09080e]/45 to-transparent" />
                </>
              ) : (
                <>
                  {card.glowColor && (
                    <div
                      style={{
                        background: `radial-gradient(circle at 82% 22%, ${card.glowColor}, transparent 64%)`,
                      }}
                      className="absolute inset-0 pointer-events-none transition-opacity duration-300 group-hover:opacity-125"
                    />
                  )}
                  <div className="absolute top-2.5 right-3.5 text-white/[0.08] group-hover:text-white/[0.14] group-hover:scale-110 transition-all duration-300 pointer-events-none">
                    {card.waterIcon === 'heart' && <Heart className="w-11 h-11 fill-current" />}
                    {card.waterIcon === 'library' && <Library className="w-11 h-11" />}
                    {card.waterIcon === 'moon' && <Moon className="w-11 h-11 fill-current" />}
                    {card.waterIcon === 'playlist' && <ListMusic className="w-11 h-11" />}
                  </div>
                </>
              )}

              <div className="absolute inset-x-0 bottom-0 px-3.5 py-3 flex items-center justify-between gap-2 z-10">
                <div className="min-w-0">
                  <div className="text-[13px] font-bold text-white truncate">{card.title}</div>
                  <div className="text-[11px] text-zinc-300/75 truncate">{card.subtitle}</div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    card.onPlay();
                  }}
                  title={`Слушать: ${card.title}`}
                  className="w-8 h-8 rounded-full bg-purple-600 hover:bg-purple-500 text-white flex items-center justify-center shadow-[0_4px_14px_rgba(168,85,247,0.45)] shrink-0 transition transform group-hover:scale-105"
                >
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Секция «Недавно прослушанные» */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History style={{ color: currentPalette.accentSecondary }} className="w-4 h-4" />
            <h2 className="text-sm @[640px]/home:text-base font-bold text-white tracking-tight">
              Недавно прослушанные
            </h2>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="text-xs font-medium text-zinc-400 hover:text-white transition"
          >
            Смотреть всё →
          </button>
        </div>

        {recentTracks.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/10 bg-[#100e18]/60 px-5 py-4 flex flex-col @[520px]/home:flex-row items-start @[520px]/home:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-purple-500/15 flex items-center justify-center text-purple-300 shrink-0">
                <ListMusic className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs @[640px]/home:text-sm font-semibold text-white">
                  История пока пустая
                </div>
                <div className="text-[11px] text-zinc-400">
                  Включи любой трек или запусти «Искру» — здесь появятся недавние треки.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('ether')}
              className="px-3.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-white transition shrink-0"
            >
              Найти музыку
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 @[420px]/home:grid-cols-2 @[780px]/home:grid-cols-4 gap-2.5">
            {recentTracks.map((track) => {
              const isCurrent = currentTrack?.id === track.id;
              return (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => void playTrack(track, recentTracks)}
                  className={`group flex items-center gap-3 text-left rounded-2xl border p-2 transition-all duration-200 min-w-0 ${
                    isCurrent
                      ? 'bg-purple-500/15 border-purple-400/45'
                      : 'bg-[#100e18]/85 hover:bg-[#171324] border-white/[0.06] hover:border-purple-400/35'
                  }`}
                >
                  <div className="relative w-11 h-11 rounded-xl overflow-hidden bg-white/[0.04] shrink-0">
                    {track.artwork_url ? (
                      <img
                        src={track.artwork_url}
                        alt={track.title}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-zinc-500">
                        <Music className="w-4 h-4" />
                      </div>
                    )}

                    <div
                      className={`absolute inset-0 bg-black/45 flex items-center justify-center transition ${
                        isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      {isCurrent && isPlaying ? (
                        <Pause className="w-4 h-4 text-white fill-current" />
                      ) : (
                        <Play className="w-4 h-4 text-white fill-current ml-0.5" />
                      )}
                    </div>
                  </div>

                  <div className="min-w-0 flex-1 pr-1">
                    <div
                      className={`text-xs font-bold truncate ${
                        isCurrent ? 'text-purple-300' : 'text-zinc-100'
                      }`}
                    >
                      {track.title}
                    </div>
                    <div className="text-[11px] text-zinc-500 truncate mt-0.5">
                      {track.artist}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}