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
  RotateCw,
  Maximize2,
} from '../ui/onyx-icons';
import { getCurrentWindow, LogicalSize } from '@tauri-apps/api/window';
import { usePlayerStore } from '../../store/usePlayerStore';
import { useLibraryStore } from '../../store/useLibraryStore';
import { useT } from '../../i18n';

function formatTime(sec: number) {
  if (!sec || isNaN(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function CompactFullPlayer() {
  const t = useT();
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
    retryTrack,
  } = usePlayerStore();

  const { favorites, toggleFavorite } = useLibraryStore();

  useEffect(() => {
    const onResize = () => {
      setIsCompactWindow(window.innerWidth <= 760 || window.innerHeight <= 600);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (!isCompactWindow) return null;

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
    <div className="compact-player">
      {currentTrack?.artwork_url && (
        <img src={currentTrack.artwork_url} alt="" className="compact-player-bg" />
      )}
      <div className="compact-player-glow" />

      <div data-tauri-drag-region className="compact-player-top">
        <button
          type="button"
          onClick={() => void startMyWave(currentTrack || undefined)}
          className={`compact-player-pill ${waveMode ? 'is-active' : ''}`}
        >
          <Waves className="w-3.5 h-3.5" />
          <span>{t('nav.wave')}</span>
        </button>

        <button
          type="button"
          onClick={() => void handleExpandWindow()}
          title={t('compact.expandTitle')}
          className="compact-player-expand"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span>{t('compact.expand')}</span>
        </button>
      </div>

      <div className="compact-player-center">
        <div className="compact-player-art">
          {currentTrack?.artwork_url ? (
            <img
              src={currentTrack.artwork_url}
              alt={currentTrack.title}
              className={isUnavailable ? 'is-unavailable' : ''}
            />
          ) : (
            <Music className="w-12 h-12" />
          )}
        </div>

        <div className="compact-player-meta">
          <div className="compact-player-title-row">
            <h2 className="compact-player-title">
              {currentTrack ? currentTrack.title : t('player.nothingPlaying')}
            </h2>
            {currentTrack && (
              <button
                type="button"
                onClick={() => void toggleFavorite(currentTrack.id, currentTrack)}
                aria-label={isFav ? t('player.unfavorite') : t('player.favorite')}
                className={`compact-player-fav ${isFav ? 'is-active' : ''}`}
              >
                <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
              </button>
            )}
          </div>
          <p className="compact-player-artist">
            {currentTrack ? currentTrack.artist : t('player.startTrack')}
          </p>
        </div>
      </div>

      <div className="compact-player-controls">
        <div className="compact-player-progress-wrap">
          <div className="compact-player-bar">
            <div className="compact-player-bar-rail">
              <div className="compact-player-bar-fill" style={{ width: `${progressPct}%` }} />
            </div>
            <div className="compact-player-bar-thumb" style={{ left: `calc(${progressPct}% - 6px)` }} />
            <input
              type="range"
              min={0}
              max={duration || 100}
              value={currentTime}
              onChange={(e) => seek(Number(e.target.value))}
              disabled={!currentTrack || isUnavailable}
              className="compact-player-range"
              aria-label={t('player.position')}
            />
          </div>
          <div className="compact-player-times">
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        <div className="compact-player-transport">
          <button
            type="button"
            onClick={toggleShuffle}
            className={`compact-player-toggle ${shuffle ? 'is-active' : ''}`}
            aria-label={t('player.shuffle')}
          >
            <Shuffle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={prevTrack}
            className="compact-player-skip"
            aria-label={t('player.prev')}
          >
            <SkipBack className="w-5 h-5 fill-current" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (isUnavailable && currentTrack) {
                void retryTrack(currentTrack);
              } else {
                togglePlay();
              }
            }}
            disabled={!currentTrack || isLoadingStream}
            className="compact-player-play"
            aria-label={isPlaying ? t('player.pause') : t('player.play')}
          >
            {isLoadingStream ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : isUnavailable ? (
              <RotateCw className="w-5 h-5" />
            ) : isPlaying ? (
              <Pause className="w-5 h-5 fill-current" />
            ) : (
              <Play className="w-5 h-5 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={nextTrack}
            className="compact-player-skip"
            aria-label={t('player.next')}
          >
            <SkipForward className="w-5 h-5 fill-current" />
          </button>

          <button
            type="button"
            onClick={toggleRepeat}
            className={`compact-player-toggle ${repeat ? 'is-active' : ''}`}
            aria-label={t('player.repeat')}
          >
            <Repeat className="w-4 h-4" />
          </button>
        </div>

        <div className="compact-player-volume">
          <button
            type="button"
            onClick={() => setVolume(volume > 0 ? 0 : 0.8)}
            className="compact-player-volume-btn"
            aria-label={t('player.volume')}
          >
            {volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <div className="compact-player-bar compact-player-bar--volume">
            <div className="compact-player-bar-rail">
              <div className="compact-player-bar-fill" style={{ width: `${volumePct}%` }} />
            </div>
            <div
              className="compact-player-bar-thumb compact-player-bar-thumb--small"
              style={{ left: `calc(${volumePct}% - 5px)` }}
            />
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="compact-player-range"
              aria-label={t('player.volume')}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
