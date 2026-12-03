import { useEffect, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat,
  Shuffle,
  Volume2,
  VolumeX,
  Heart,
  Waves,
  Music,
  Loader2,
  Lock,
  Maximize2,
} from 'lucide-react';
import { getCurrentWindow, LogicalSize } from '@tauri-apps/api/window';
import { usePlayerStore } from '../../store/usePlayerStore';
import { useLibraryStore } from '../../store/useLibraryStore';
import { THEME_PRESETS, useThemeStore } from '../../store/useThemeStore';

function formatTime(sec: number) {
  if (!sec || isNaN(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function CompactFullPlayer() {
  const [isCompactWindow, setIsCompactWindow] = useState(
    () => window.innerWidth <= 760 || window.innerHeight <= 600
  );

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

  const { favorites, toggleFavorite } = useLibraryStore();
  const { activeTheme, customPalette } = useThemeStore();

  useEffect(() => {
    const onResize = () => {
      setIsCompactWindow(window.innerWidth <= 760 || window.innerHeight <= 600);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (!isCompactWindow) return null;

  const palette =
    activeTheme === 'custom'
      ? customPalette
      : THEME_PRESETS.find((t) => t.id === activeTheme)?.palette ?? THEME_PRESETS[0].palette;

  const isUnavailable = currentTrack ? unavailableTracks.includes(currentTrack.id) : false;
  const isFav = currentTrack ? favorites.includes(currentTrack.id) : false;
  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  const volumePct = Math.min(100, Math.max(0, volume * 100));

  const handleExpandWindow = async () => {
    try {
      const win = getCurrentWindow();
      await win.setSize(new LogicalSize(1200, 780));
      await win.center();
    } catch (e) {
      console.error('Не удалось развернуть окно:', e);
    }
  };

  return (
    <div className="fixed inset-x-0 top-9 bottom-0 z-40 bg-[#09080f] flex flex-col justify-between p-5 overflow-hidden select-none">
      {/* Заблюренный фон от обложки трека */}
      {currentTrack?.artwork_url && (
        <img
          src={currentTrack.artwork_url}
          alt=""
          className="absolute inset-0 w-full h-full object-cover scale-110 blur-3xl opacity-30 pointer-events-none"
        />
      )}
      <div
        style={{
          background: `radial-gradient(circle at 50% 25%, ${palette.accent}33, rgba(9, 8, 15, 0.92) 72%)`,
        }}
        className="absolute inset-0 pointer-events-none"
      />

      {/* Верхняя панель мини-плеера */}
      <div className="relative z-10 flex items-center justify-between">
        <button
          type="button"
          onClick={() => void startMyWave(currentTrack || undefined)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition ${
            waveMode
              ? 'border-purple-400/50 bg-purple-500/20 text-purple-200'
              : 'border-white/10 bg-white/[0.05] text-zinc-300 hover:text-white'
          }`}
        >
          <Waves className="w-3.5 h-3.5" />
          <span>Искра</span>
        </button>

        <button
          type="button"
          onClick={() => void handleExpandWindow()}
          title="Развернуть в полный режим"
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] font-medium text-zinc-300 hover:text-white transition"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span>Полный режим</span>
        </button>
      </div>

      {/* Центр: крупная обложка + название + лайк */}
      <div className="relative z-10 flex flex-col items-center text-center my-auto gap-3.5 px-2 min-h-0">
        <div className="w-36 h-36 sm:w-44 sm:h-44 max-h-[34vh] aspect-square rounded-3xl overflow-hidden border border-white/15 shadow-[0_18px_45px_rgba(0,0,0,0.65)] bg-white/[0.04] shrink">
          {currentTrack?.artwork_url ? (
            <img
              src={currentTrack.artwork_url}
              alt={currentTrack.title}
              className={`w-full h-full object-cover ${isUnavailable ? 'opacity-50 grayscale' : ''}`}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-zinc-500">
              <Music className="w-12 h-12" />
            </div>
          )}
        </div>

        <div className="w-full max-w-xs space-y-1">
          <div className="flex items-center justify-center gap-2">
            <h2 className="text-base sm:text-lg font-extrabold text-white truncate">
              {currentTrack ? currentTrack.title : 'Ничего не играет'}
            </h2>
            {currentTrack && (
              <button
                type="button"
                onClick={() => void toggleFavorite(currentTrack.id, currentTrack)}
                className={`p-1 rounded-lg transition shrink-0 ${
                  isFav ? 'text-pink-400' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
              </button>
            )}
          </div>
          <p className="text-xs text-zinc-400 truncate">
            {currentTrack ? currentTrack.artist : 'Запусти трек или «Искру»'}
          </p>
        </div>
      </div>

      {/* Низ: прогресс-бар + крупные кнопки + громкость */}
      <div className="relative z-10 w-full max-w-sm mx-auto space-y-3">
        <div className="space-y-1">
          <div className="relative w-full h-4 flex items-center group">
            <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div
                style={{
                  width: `${progressPct}%`,
                  background: `linear-gradient(90deg, ${palette.accent}, ${palette.accentSecondary})`,
                }}
                className="h-full rounded-full"
              />
            </div>
            <div
              style={{
                left: `calc(${progressPct}% - 6px)`,
                boxShadow: `0 0 10px ${palette.accentSecondary}`,
              }}
              className="w-3 h-3 rounded-full bg-white absolute pointer-events-none"
            />
            <input
              type="range"
              min={0}
              max={duration || 100}
              value={currentTime}
              onChange={(e) => seek(Number(e.target.value))}
              disabled={!currentTrack || isUnavailable}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </div>
          <div className="flex justify-between text-[11px] font-mono text-zinc-400">
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        <div className="flex items-center justify-center gap-5">
          <button
            type="button"
            onClick={toggleShuffle}
            className={`p-2 rounded-xl transition ${
              shuffle ? 'text-purple-300 bg-purple-500/15' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Shuffle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={prevTrack}
            className="p-2 text-zinc-200 hover:text-white transition active:scale-95"
          >
            <SkipBack className="w-5 h-5 fill-current" />
          </button>

          <button
            type="button"
            onClick={togglePlay}
            disabled={!currentTrack || isLoadingStream || isUnavailable}
            style={{ boxShadow: `0 0 28px ${palette.accent}77` }}
            className="w-12 h-12 rounded-full bg-purple-600 hover:bg-purple-500 text-white flex items-center justify-center border border-white/25 transition hover:scale-105 active:scale-95 disabled:opacity-40"
          >
            {isLoadingStream ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : isUnavailable ? (
              <Lock className="w-5 h-5" />
            ) : isPlaying ? (
              <Pause className="w-5 h-5 fill-current" />
            ) : (
              <Play className="w-5 h-5 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={nextTrack}
            className="p-2 text-zinc-200 hover:text-white transition active:scale-95"
          >
            <SkipForward className="w-5 h-5 fill-current" />
          </button>

          <button
            type="button"
            onClick={toggleRepeat}
            className={`p-2 rounded-xl transition ${
              repeat ? 'text-purple-300 bg-purple-500/15' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Repeat className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-center gap-2.5 pt-0.5">
          <button
            type="button"
            onClick={() => setVolume(volume > 0 ? 0 : 0.8)}
            className="text-zinc-400 hover:text-white transition"
          >
            {volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <div className="relative w-32 h-4 flex items-center">
            <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div
                style={{
                  width: `${volumePct}%`,
                  background: `linear-gradient(90deg, ${palette.accent}, ${palette.accentSecondary})`,
                }}
                className="h-full rounded-full"
              />
            </div>
            <div
              style={{ left: `calc(${volumePct}% - 5px)` }}
              className="w-2.5 h-2.5 rounded-full bg-white absolute pointer-events-none"
            />
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>
  );
}