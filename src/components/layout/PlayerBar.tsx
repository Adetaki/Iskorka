import { useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat,
  Shuffle,
  Volume2,
  VolumeX,
  Music,
  Loader2,
  Waves,
  Download,
  Heart,
  Copy,
  Lock,
  Mic2,
  ListMusic,
} from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { useLibraryStore } from '../../store/useLibraryStore';
import { THEME_PRESETS, useThemeStore } from '../../store/useThemeStore';
import { ContextMenu, ContextMenuItem } from '../ui/ContextMenu';

interface PlayerBarProps {
  rightPanelOpen?: boolean;
  rightPanelTab?: 'queue' | 'lyrics';
  onOpenPanel?: (tab: 'queue' | 'lyrics') => void;
}

function formatTime(sec: number) {
  if (!sec || isNaN(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function PlayerBar({
  rightPanelOpen = false,
  rightPanelTab = 'queue',
  onOpenPanel,
}: PlayerBarProps) {
  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null);

  const {
    currentTrack,
    isPlaying,
    isLoadingStream,
    currentTime,
    duration,
    volume,
    shuffle,
    repeat,
    waveMode,
    togglePlay,
    nextTrack,
    prevTrack,
    seek,
    setVolume,
    toggleShuffle,
    toggleRepeat,
    startMyWave,
    unavailableTracks,
  } = usePlayerStore();

  const { favorites, toggleFavorite, downloadTrack } = useLibraryStore();
  const { activeTheme, customPalette } = useThemeStore();

  const currentPalette =
    activeTheme === 'custom'
      ? customPalette
      : THEME_PRESETS.find((t) => t.id === activeTheme)?.palette ?? THEME_PRESETS[0].palette;

  const isCurrentTrackUnavailable = currentTrack
    ? unavailableTracks.includes(currentTrack.id)
    : false;
  const isFav = currentTrack ? favorites.includes(currentTrack.id) : false;
  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  const volumePct = Math.min(100, Math.max(0, volume * 100));

  const playerContextItems: ContextMenuItem[] = currentTrack
    ? [
        {
          label: isCurrentTrackUnavailable
            ? 'Недоступно без VPN'
            : isPlaying
            ? 'Пауза'
            : 'Продолжить',
          icon: isCurrentTrackUnavailable ? (
            <Lock className="w-3.5 h-3.5" />
          ) : (
            <Play className="w-3.5 h-3.5" />
          ),
          onClick: togglePlay,
        },
        ...(onOpenPanel
          ? [
              {
                label: 'Текст трека',
                icon: <Mic2 className="w-3.5 h-3.5" />,
                onClick: () => onOpenPanel('lyrics'),
              },
              {
                label: 'Очередь воспроизведения',
                icon: <ListMusic className="w-3.5 h-3.5" />,
                onClick: () => onOpenPanel('queue'),
              },
            ]
          : []),
        {
          label: 'Запустить Искру отсюда',
          icon: <Waves className="w-3.5 h-3.5" />,
          onClick: () => startMyWave(currentTrack),
        },
        {
          label: isFav ? 'Убрать из избранного' : 'В избранное',
          icon: <Heart className="w-3.5 h-3.5" />,
          onClick: () => void toggleFavorite(currentTrack.id, currentTrack),
        },
        ...(currentTrack.source === 'soundcloud' && !isCurrentTrackUnavailable
          ? [
              {
                label: 'Скачать трек в оффлайн',
                icon: <Download className="w-3.5 h-3.5" />,
                onClick: () => void downloadTrack(currentTrack),
              },
            ]
          : []),
        {
          label: 'Скопировать название',
          icon: <Copy className="w-3.5 h-3.5" />,
          onClick: () =>
            navigator.clipboard.writeText(`${currentTrack.artist} - ${currentTrack.title}`),
          divider: true,
        },
      ]
    : [];

  return (
    <>
      <div className="fixed bottom-3 inset-x-3 z-30 pointer-events-none flex justify-center">
        <footer
          onContextMenu={(e) => {
            if (!currentTrack) return;
            e.preventDefault();
            setMenuPos({ x: e.clientX, y: e.clientY });
          }}
          style={{
            backgroundColor: `${currentPalette.playerBg}d9`,
            boxShadow: `0 20px 50px rgba(0, 0, 0, 0.72), 0 0 36px ${currentPalette.accent}22`,
          }}
          className="@container/player iskorka-glass pointer-events-auto relative w-full max-w-[1440px] h-[74px] rounded-3xl backdrop-blur-2xl border border-white/15 px-3.5 @[760px]/player:px-5 flex items-center justify-between gap-3 @[760px]/player:gap-4"
        >
          {/* Интерактивный верхний ползунок прогресса */}
          <div className="group/seek absolute -top-1.5 inset-x-6 h-4 flex items-center z-20">
            <div className="w-full h-[3px] group-hover/seek:h-[5px] bg-white/10 rounded-full overflow-hidden transition-all duration-150">
              <div
                style={{
                  width: `${progressPct}%`,
                  background: `linear-gradient(90deg, ${currentPalette.accent}, ${currentPalette.accentSecondary})`,
                }}
                className="h-full rounded-full"
              />
            </div>

            {currentTrack && (
              <div
                style={{
                  left: `calc(${progressPct}% - 6px)`,
                  boxShadow: `0 0 12px ${currentPalette.accentSecondary}`,
                }}
                className="w-3 h-3 rounded-full bg-white absolute pointer-events-none opacity-0 scale-75 group-hover/seek:opacity-100 group-hover/seek:scale-100 transition-all duration-150"
              />
            )}

            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.1}
              value={currentTime}
              onChange={(e) => seek(Number(e.target.value))}
              disabled={!currentTrack || isCurrentTrackUnavailable}
              aria-label="Позиция воспроизведения"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
            />
          </div>

          {/* Левая зона: обложка + название + лайк + таймкод */}
          <div className="flex items-center gap-2.5 @[760px]/player:gap-3 flex-1 min-w-0 max-w-[440px]">
            {currentTrack?.artwork_url ? (
              <img
                src={currentTrack.artwork_url}
                alt={currentTrack.title}
                className={`w-11 h-11 @[760px]/player:w-12 @[760px]/player:h-12 rounded-2xl object-cover border border-white/15 shadow-lg shrink-0 ${
                  isCurrentTrackUnavailable ? 'opacity-50 grayscale' : ''
                }`}
              />
            ) : (
              <div className="w-11 h-11 @[760px]/player:w-12 @[760px]/player:h-12 rounded-2xl bg-white/[0.05] border border-white/10 flex items-center justify-center shrink-0">
                <Music className="w-5 h-5 text-zinc-500" />
              </div>
            )}

            <div className="min-w-0 flex-1 @[880px]/player:flex-initial @[880px]/player:max-w-[200px]">
              <div className="text-xs @[760px]/player:text-sm font-bold text-white truncate flex items-center gap-1.5">
                <span className="truncate">
                  {currentTrack ? currentTrack.title : 'Ничего не играет'}
                </span>
                {isCurrentTrackUnavailable && (
                  <span className="text-[10px] bg-red-500/20 text-red-400 px-1.5 py-0.5 rounded-md border border-red-500/30 font-semibold whitespace-nowrap flex items-center gap-1 shrink-0">
                    <Lock className="w-2.5 h-2.5" />
                    VPN
                  </span>
                )}
              </div>
              <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                {currentTrack ? currentTrack.artist : 'Запусти трек или Искру'}
              </div>
            </div>

            {currentTrack && (
              <button
                type="button"
                onClick={() => void toggleFavorite(currentTrack.id, currentTrack)}
                title={isFav ? 'Убрать из избранного' : 'В избранное'}
                className={`p-1.5 rounded-xl transition shrink-0 ${
                  isFav ? 'text-pink-400' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
              </button>
            )}

            {currentTrack && (
              <div className="hidden @[860px]/player:flex items-center gap-1.5 text-[11px] font-mono text-zinc-400 shrink-0 pl-1">
                <span className="text-zinc-200">{formatTime(currentTime)}</span>
                <span className="text-zinc-600">/</span>
                <span>{formatTime(duration)}</span>
              </div>
            )}
          </div>

          {/* Центральная зона: кнопки управления */}
          <div className="flex items-center justify-center gap-2.5 @[640px]/player:gap-4 shrink-0">
            <button
              type="button"
              onClick={toggleShuffle}
              title="Перемешать"
              className={`hidden @[540px]/player:inline-flex p-1.5 rounded-xl transition ${
                shuffle ? 'text-purple-300 bg-purple-500/15' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Shuffle className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={prevTrack}
              title="Предыдущий трек"
              className="p-1.5 text-zinc-200 hover:text-white transition hover:scale-105 active:scale-95"
            >
              <SkipBack className="w-4 h-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={togglePlay}
              disabled={!currentTrack || isLoadingStream || isCurrentTrackUnavailable}
              style={{
                boxShadow: `0 0 24px ${currentPalette.accent}66`,
              }}
              className="w-10 h-10 @[760px]/player:w-11 @[760px]/player:h-11 rounded-full bg-purple-600 hover:bg-purple-500 text-white flex items-center justify-center border border-white/25 hover:scale-105 active:scale-95 transition disabled:opacity-40 disabled:hover:scale-100 disabled:cursor-not-allowed shrink-0"
            >
              {isLoadingStream ? (
                <Loader2 className="w-5 h-5 animate-spin text-white" />
              ) : isCurrentTrackUnavailable ? (
                <Lock className="w-4 h-4 text-white" />
              ) : isPlaying ? (
                <Pause className="w-5 h-5 fill-current" />
              ) : (
                <Play className="w-5 h-5 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={nextTrack}
              title="Следующий трек"
              className="p-1.5 text-zinc-200 hover:text-white transition hover:scale-105 active:scale-95"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={toggleRepeat}
              title="Повтор"
              className={`hidden @[540px]/player:inline-flex p-1.5 rounded-xl transition ${
                repeat ? 'text-purple-300 bg-purple-500/15' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Repeat className="w-4 h-4" />
            </button>
          </div>

          {/* Правая зона: громкость + Искра + Текст + Очередь */}
          <div className="flex items-center justify-end gap-2 @[760px]/player:gap-2.5 flex-1 min-w-0 max-w-[340px]">
            <div className="hidden @[760px]/player:flex items-center gap-2 mr-1 shrink-0">
              <button
                type="button"
                onClick={() => setVolume(volume > 0 ? 0 : 0.8)}
                title="Громкость"
                className="text-zinc-400 hover:text-white transition shrink-0"
              >
                {volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <div className="relative w-16 @[960px]/player:w-20 h-4 flex items-center group">
                <div className="w-full h-1.5 rounded-full bg-white/12 overflow-hidden">
                  <div
                    style={{
                      width: `${volumePct}%`,
                      background: `linear-gradient(90deg, ${currentPalette.accent}, ${currentPalette.accentSecondary})`,
                    }}
                    className="h-full rounded-full"
                  />
                </div>
                <div
                  style={{ left: `calc(${volumePct}% - 5px)` }}
                  className="w-2.5 h-2.5 rounded-full bg-white absolute pointer-events-none transition-transform group-hover:scale-125"
                />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  aria-label="Громкость"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => startMyWave(currentTrack || undefined)}
              title="Искра"
              className={`p-2 rounded-2xl border transition shrink-0 ${
                waveMode
                  ? 'border-purple-500/50 bg-purple-500/20 text-purple-300'
                  : 'border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              <Waves className="w-4 h-4" />
            </button>

            {onOpenPanel && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenPanel('lyrics')}
                  disabled={!currentTrack}
                  title="Текст трека"
                  className={`p-2 rounded-2xl border transition shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
                    rightPanelOpen && rightPanelTab === 'lyrics' && currentTrack
                      ? 'border-purple-500/50 bg-purple-500/20 text-purple-300'
                      : 'border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-white hover:bg-white/[0.08]'
                  }`}
                >
                  <Mic2 className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onOpenPanel('queue')}
                  title="Очередь"
                  className={`p-2 rounded-2xl border transition shrink-0 ${
                    rightPanelOpen && rightPanelTab === 'queue'
                      ? 'border-purple-500/50 bg-purple-500/20 text-purple-300'
                      : 'border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-white hover:bg-white/[0.08]'
                  }`}
                >
                  <ListMusic className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </footer>
      </div>

      {menuPos && playerContextItems.length > 0 && (
        <ContextMenu
          x={menuPos.x}
          y={menuPos.y}
          items={playerContextItems}
          onClose={() => setMenuPos(null)}
        />
      )}
    </>
  );
}