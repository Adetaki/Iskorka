import { useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat,
  Repeat1,
  Shuffle,
  Volume2,
  VolumeX,
  Music,
  Loader2,
  Waves,
  Download,
  Heart,
  Copy,
  RotateCw,
  Mic2,
  ListMusic,
  Gauge,
  Timer,
  SlidersHorizontal,
  MoreHorizontal,
  ListPlus,
  ListEnd,
} from '../ui/onyx-icons';
import { usePlayerStore } from '../../store/usePlayerStore';
import { isStreamableTrack } from '../../lib/musicSearch';
import { useLibraryStore } from '../../store/useLibraryStore';
import { useThemeStore } from '../../store/useThemeStore';
import { ContextMenuItem, useContextMenu } from '../ui/ContextMenu';
import { useT } from '../../i18n';
import { useArtistViewStore } from '../../store/useArtistViewStore';
import { Spectrum } from '../player/Spectrum';
import { EqualizerPanel } from '../player/EqualizerPanel';
import { pushToast } from '../../store/useToastStore';

interface PlayerBarProps {
  rightPanelOpen?: boolean;
  rightPanelTab?: 'queue' | 'lyrics';
  onOpenPanel?: (tab: 'queue' | 'lyrics') => void;
}

const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 2];
const SLEEP_MINUTES = [15, 30, 45, 60, 90];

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
  const [eqOpen, setEqOpen] = useState(false);
  const t = useT();
  const { openMenu } = useContextMenu();

  const {
    currentTrack,
    isPlaying,
    isLoadingStream,
    currentTime,
    duration,
    volume,
    shuffle,
    repeat,
    playbackRate,
    bufferedPercent,
    sleepTimerEndsAt,
    togglePlay,
    nextTrack,
    prevTrack,
    seek,
    setVolume,
    setPlaybackRate,
    setSleepTimer,
    toggleShuffle,
    toggleRepeat,
    startMyWave,
    playNextInQueue,
    addToQueue,
    unavailableTracks,
    retryTrack,
  } = usePlayerStore();

  const { favorites, toggleFavorite, downloadTrack } = useLibraryStore();
  const ui = useThemeStore((s) => s.ui);

  const isCurrentTrackUnavailable = currentTrack
    ? unavailableTracks.includes(currentTrack.id)
    : false;
  const isFav = currentTrack ? favorites.includes(currentTrack.id) : false;
  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  const bufferedPct = Math.min(100, Math.max(0, bufferedPercent));
  const volumePct = Math.min(100, Math.max(0, volume * 100));
  const sleepRemaining = sleepTimerEndsAt
    ? Math.max(1, Math.ceil((sleepTimerEndsAt - Date.now()) / 60_000))
    : null;

  const showQueueButton = ui.showQueueButton && Boolean(onOpenPanel);
  const showLyricsButton = ui.showLyricsButton && Boolean(onOpenPanel);

  const handleToggleFavorite = () => {
    if (!currentTrack) return;
    const nextFav = !isFav;
    void toggleFavorite(currentTrack.id, currentTrack);
    pushToast(nextFav ? t('toast.favAdded') : t('toast.favRemoved'), {
      description: currentTrack.title,
      tone: nextFav ? 'success' : 'default',
      icon: 'heart',
    });
  };

  const handleDownload = () => {
    if (!currentTrack) return;
    void downloadTrack(currentTrack);
    pushToast(t('toast.downloadStarted'), {
      description: currentTrack.title,
      tone: 'info',
      icon: 'download',
    });
  };

  const handleCopy = () => {
    if (!currentTrack) return;
    void navigator.clipboard.writeText(`${currentTrack.artist} - ${currentTrack.title}`);
    pushToast(t('toast.copied'), {
      description: `${currentTrack.artist} — ${currentTrack.title}`,
      icon: 'info',
    });
  };

  const handleSetRate = (rate: number) => {
    setPlaybackRate(rate);
    pushToast(`${t('player.speed')}: ${rate}×`, { tone: 'info', icon: 'info' });
  };

  const handleSetSleep = (minutes: number | null) => {
    setSleepTimer(minutes);
    pushToast(
      minutes === null
        ? t('toast.sleepOff')
        : `${t('toast.sleepSet')}: ${minutes} ${t('sleep.minutesShort')}`,
      { tone: 'info', icon: 'timer' }
    );
  };

  const handleOpenMenu = (anchor: HTMLElement) => {
    const rateItems: ContextMenuItem[] = PLAYBACK_RATES.map((rate) => ({
      label: `${rate}×`,
      icon: <Gauge className="w-4 h-4" />,
      checked: playbackRate === rate,
      onClick: () => handleSetRate(rate),
    }));

    const sleepItems: ContextMenuItem[] = [
      ...SLEEP_MINUTES.map((minutes) => ({
        label: `${minutes} ${t('sleep.minutesShort')}`,
        icon: <Timer className="w-4 h-4" />,
        onClick: () => handleSetSleep(minutes),
      })),
      ...(sleepTimerEndsAt
        ? [
            {
              label: t('sleep.off'),
              icon: <Timer className="w-4 h-4" />,
              onClick: () => handleSetSleep(null),
              divider: true,
            } as ContextMenuItem,
          ]
        : []),
    ];

    const trackItems: ContextMenuItem[] = currentTrack
      ? [
          {
            section: t('menu.trackSection'),
            label: isCurrentTrackUnavailable
              ? t('player.retry')
              : isPlaying
                ? t('player.pause')
                : t('player.play'),
            icon: isCurrentTrackUnavailable ? (
              <RotateCw className="w-4 h-4" />
            ) : isPlaying ? (
              <Pause className="w-4 h-4" />
            ) : (
              <Play className="w-4 h-4" />
            ),
            onClick: isCurrentTrackUnavailable
              ? () => {
                  if (currentTrack) void retryTrack(currentTrack);
                }
              : togglePlay,
          },
          {
            label: t('track.playNext'),
            icon: <ListEnd className="w-4 h-4" />,
            disabled: isCurrentTrackUnavailable,
            onClick: () => {
              playNextInQueue(currentTrack);
              pushToast(t('toast.queuedNext'), {
                description: currentTrack.title,
                tone: 'success',
                icon: 'queue',
              });
            },
          },
          {
            label: t('track.addQueue'),
            icon: <ListPlus className="w-4 h-4" />,
            disabled: isCurrentTrackUnavailable,
            onClick: () => {
              addToQueue(currentTrack);
              pushToast(t('toast.queued'), {
                description: currentTrack.title,
                tone: 'success',
                icon: 'queue',
              });
            },
          },
          ...(onOpenPanel
            ? [
                {
                  label: t('player.lyrics'),
                  icon: <Mic2 className="w-4 h-4" />,
                  onClick: () => onOpenPanel('lyrics'),
                } as ContextMenuItem,
                {
                  label: t('player.queueTitle'),
                  icon: <ListMusic className="w-4 h-4" />,
                  onClick: () => onOpenPanel('queue'),
                } as ContextMenuItem,
              ]
            : []),
          {
            label: t('player.fromHere'),
            icon: <Waves className="w-4 h-4" />,
            onClick: () => {
              startMyWave(currentTrack);
              pushToast(t('toast.waveStarted'), {
                description: currentTrack.title,
                tone: 'info',
                icon: 'sparkles',
              });
            },
          },
          {
            section: t('menu.librarySection'),
            label: isFav ? t('player.unfavorite') : t('player.favorite'),
            icon: <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />,
            checked: isFav,
            onClick: handleToggleFavorite,
          },
          ...(isStreamableTrack(currentTrack) && !isCurrentTrackUnavailable
            ? [
                {
                  label: t('player.download'),
                  icon: <Download className="w-4 h-4" />,
                  onClick: handleDownload,
                } as ContextMenuItem,
              ]
            : []),
          {
            label: t('player.copyTitle'),
            icon: <Copy className="w-4 h-4" />,
            onClick: handleCopy,
          },
        ]
      : [];

    const items: ContextMenuItem[] = [
      ...trackItems,
      {
        section: t('player.tools'),
        label: t('player.speed'),
        icon: <Gauge className="w-4 h-4" />,
        hint: `${playbackRate}×`,
        submenu: rateItems,
      },
      {
        label: t('player.sleepTimer'),
        icon: <Timer className="w-4 h-4" />,
        hint: sleepRemaining !== null ? `${sleepRemaining} ${t('sleep.minutesShort')}` : undefined,
        submenu: sleepItems,
      },
      {
        label: t('player.equalizer'),
        icon: <SlidersHorizontal className="w-4 h-4" />,
        onClick: () => setEqOpen(true),
      },
      ...(!currentTrack
        ? [
            {
              label: t('player.wave'),
              icon: <Waves className="w-4 h-4" />,
              onClick: () => startMyWave(),
            } as ContextMenuItem,
          ]
        : []),
    ];

    openMenu({
      items,
      anchor,
      heading: currentTrack ? currentTrack.title : t('player.tools'),
      subheading: currentTrack?.artist,
    });
  };

  return (
    <div className="relative z-30 shrink-0 w-full">
      <footer className="iskorka-player onyx-player relative w-full min-h-[86px] px-5 flex items-center gap-4">
        <div className="player-hud-rail" aria-hidden>
          <span>PLAYBACK</span>
          <span className="hud-dots" />
          <span>CH·01</span>
        </div>
        <div className="player-edge-light" aria-hidden />
        {/* Левая зона: обложка, трек, лайк */}
        <div className="player-zone player-zone-left">
          <div className="player-art-wrap">
            {currentTrack?.artwork_url ? (
              <img
                src={currentTrack.artwork_url}
                alt={currentTrack.title}
                className={`player-art ${isCurrentTrackUnavailable ? 'opacity-50 grayscale' : ''}`}
              />
            ) : (
              <div className="player-art player-art--empty">
                <Music className="w-5 h-5" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="player-title">
              <span className="truncate">
                {currentTrack ? currentTrack.title : t('player.nothingPlaying')}
              </span>
              {currentTrack && isCurrentTrackUnavailable && (
                <button
                  type="button"
                  onClick={() => void retryTrack(currentTrack)}
                  title={t('player.retry')}
                  className="player-retry-badge"
                >
                  <RotateCw className="w-2.5 h-2.5" />
                  {t('player.retry')}
                </button>
              )}
            </div>
            <div className="player-artist">
              {currentTrack ? (
                <button
                  type="button"
                  onClick={() => useArtistViewStore.getState().open(currentTrack.artist)}
                  title={currentTrack.artist}
                  className="truncate hover:text-[var(--iskorka-accent-2)] transition text-left"
                >
                  {currentTrack.artist}
                </button>
              ) : (
                t('player.startTrack')
              )}
            </div>
          </div>

          {currentTrack && (
            <button
              type="button"
              onClick={handleToggleFavorite}
              title={isFav ? t('player.unfavorite') : t('player.favorite')}
              aria-label={isFav ? t('player.unfavorite') : t('player.favorite')}
              className={`player-icon-btn ${isFav ? 'is-fav' : ''}`}
            >
              <Heart className={`w-[17px] h-[17px] ${isFav ? 'fill-current' : ''}`} />
            </button>
          )}
        </div>

        {/* Центр: управление + прогресс */}
        <div className="player-zone player-zone-center">
          <div className="player-controls">
            <button
              type="button"
              onClick={toggleShuffle}
              title={t('player.shuffle')}
              aria-label={t('player.shuffle')}
              aria-pressed={shuffle}
              className={`player-icon-btn ${shuffle ? 'is-active' : ''}`}
            >
              <Shuffle className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={prevTrack}
              title={t('player.prev')}
              aria-label={t('player.prev')}
              className="player-skip-btn"
            >
              <SkipBack className="w-[19px] h-[19px] fill-current" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (isCurrentTrackUnavailable && currentTrack) {
                  void retryTrack(currentTrack);
                } else {
                  togglePlay();
                }
              }}
              disabled={!currentTrack || isLoadingStream}
              title={isCurrentTrackUnavailable ? t('player.retry') : isPlaying ? t('player.pause') : t('player.play')}
              aria-label={isPlaying ? t('player.pause') : t('player.play')}
              className="app-play-btn"
            >
              {isLoadingStream ? (
                <Loader2 className="w-5 h-5 animate-spin text-white" />
              ) : isCurrentTrackUnavailable ? (
                <RotateCw className="w-4 h-4 text-white" />
              ) : isPlaying ? (
                <Pause className="w-5 h-5 fill-current" />
              ) : (
                <Play className="w-5 h-5 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={nextTrack}
              title={t('player.next')}
              aria-label={t('player.next')}
              className="player-skip-btn"
            >
              <SkipForward className="w-[19px] h-[19px] fill-current" />
            </button>

            <button
              type="button"
              onClick={toggleRepeat}
              title={t('player.repeat')}
              aria-label={t('player.repeat')}
              aria-pressed={repeat}
              className={`player-icon-btn ${repeat ? 'is-active' : ''}`}
            >
              {repeat ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
            </button>
          </div>

          <div className="player-progress-row">
            <span className="player-time tabular-nums">{formatTime(currentTime)}</span>

            <div className="player-seek group/seek">
              <div className="player-seek-track">
                <div style={{ width: `${bufferedPct}%` }} className="player-seek-buffered" />
                <div style={{ width: `${progressPct}%` }} className="player-progress-fill" />
              </div>

              {currentTrack && (
                <div style={{ left: `calc(${progressPct}% - 5px)` }} className="player-seek-thumb" />
              )}

              <input
                type="range"
                min={0}
                max={duration || 100}
                step={0.1}
                value={currentTime}
                onChange={(e) => seek(Number(e.target.value))}
                disabled={!currentTrack || isCurrentTrackUnavailable}
                aria-label={t('player.position')}
                className="player-range-input"
              />
            </div>

            <span className="player-time tabular-nums">{formatTime(duration)}</span>
          </div>
        </div>

        {/* Правая зона: спектр, скорость, текст, очередь, громкость, меню */}
        <div className="player-zone player-zone-right">
          {ui.showSpectrum && (
            <div className="player-spectrum hidden xl:flex">
              <Spectrum bars={16} />
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              const idx = PLAYBACK_RATES.indexOf(playbackRate);
              handleSetRate(PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length]);
            }}
            title={`${t('player.speed')}: ${playbackRate}×`}
            className="player-pill-btn tabular-nums"
          >
            {playbackRate}×
          </button>

          {showLyricsButton && onOpenPanel && (
            <button
              type="button"
              onClick={() => onOpenPanel('lyrics')}
              disabled={!currentTrack}
              title={t('player.lyrics')}
              aria-label={t('player.lyrics')}
              className={`player-icon-btn hidden lg:inline-flex ${
                rightPanelOpen && rightPanelTab === 'lyrics' && currentTrack ? 'is-active' : ''
              }`}
            >
              <Mic2 className="w-[17px] h-[17px]" />
            </button>
          )}

          {showQueueButton && onOpenPanel && (
            <button
              type="button"
              onClick={() => onOpenPanel('queue')}
              title={t('player.queue')}
              aria-label={t('player.queue')}
              className={`player-icon-btn hidden lg:inline-flex ${
                rightPanelOpen && rightPanelTab === 'queue' ? 'is-active' : ''
              }`}
            >
              <ListMusic className="w-[17px] h-[17px]" />
            </button>
          )}

          <div className="player-volume hidden md:flex">
            <button
              type="button"
              onClick={() => setVolume(volume > 0 ? 0 : 0.8)}
              title={t('player.volume')}
              aria-label={t('player.volume')}
              className="player-icon-btn"
            >
              {volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <div className="player-volume-slider group/vol">
              <div className="player-volume-track">
                <div style={{ width: `${volumePct}%` }} className="player-volume-fill" />
              </div>
              <div style={{ left: `calc(${volumePct}% - 5px)` }} className="player-volume-thumb" />
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                aria-label={t('player.volume')}
                className="player-range-input"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => handleOpenMenu(e.currentTarget)}
            title={t('player.tools')}
            aria-label={t('player.tools')}
            aria-haspopup="menu"
            className="player-icon-btn player-more-btn"
          >
            <MoreHorizontal className="w-[19px] h-[19px]" />
          </button>
        </div>

        {eqOpen && <EqualizerPanel onClose={() => setEqOpen(false)} />}
      </footer>
    </div>
  );
}
