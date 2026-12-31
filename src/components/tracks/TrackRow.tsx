import {
  Play,
  Pause,
  Heart,
  Download,
  Check,
  Loader2,
  Music,
  ListPlus,
  ListMusic,
  ListEnd,
  Waves,
  Copy,
  Lock,
  RotateCw,
  MoreHorizontal,
} from '../ui/onyx-icons';
import { Track } from '../../types/track';
import { isStreamableTrack } from '../../lib/musicSearch';
import { usePlayerStore } from '../../store/usePlayerStore';
import { useLibraryStore } from '../../store/useLibraryStore';
import { ContextMenuItem, useContextMenu } from '../ui/ContextMenu';
import { useT } from '../../i18n';
import { useThemeStore } from '../../store/useThemeStore';
import { useArtistViewStore } from '../../store/useArtistViewStore';
import { pushToast } from '../../store/useToastStore';

interface TrackRowProps {
  track: Track;
  queue: Track[];
  /** Дополнительная подпись справа (например, время прослушивания). */
  rightLabel?: string;
}

function formatDuration(sec: number) {
  if (!sec) return '--:--';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function TrackRow({ track, queue, rightLabel }: TrackRowProps) {
  const t = useT();
  const showTrackNumbers = useThemeStore((s) => s.ui.showTrackNumbers);
  const showTrackAlbum = useThemeStore((s) => s.ui.showTrackAlbum);
  const { openMenu } = useContextMenu();

  const queueIndex = queue.findIndex((q) => q.id === track.id);
  const trackNumber = queueIndex >= 0 ? queueIndex + 1 : null;

  const {
    currentTrack,
    isPlaying,
    playTrack,
    togglePlay,
    playNextInQueue,
    addToQueue,
    startMyWave,
    unavailableTracks,
    retryTrack,
  } = usePlayerStore();

  const {
    favorites,
    toggleFavorite,
    offlineTracks,
    downloadingIds,
    downloadTrack,
    playlists,
    addToPlaylist,
  } = useLibraryStore();

  const isCurrent = currentTrack?.id === track.id;
  const isFav = favorites.includes(track.id);
  const isOfflineSaved =
    track.source === 'offline' ||
    track.source === 'local' ||
    offlineTracks.some((t) => t.id === track.id);
  const isDownloading = downloadingIds.includes(track.id);
  const isUnavailable = unavailableTracks.includes(track.id);

  const handlePlay = () => {
    if (isUnavailable) {
      void retryTrack(track, queue);
      return;
    }
    if (isCurrent) {
      togglePlay();
    } else {
      playTrack(track, queue);
    }
  };

  const handleToggleFavorite = () => {
    const nextFav = !isFav;
    void toggleFavorite(track.id, track);
    pushToast(nextFav ? t('toast.favAdded') : t('toast.favRemoved'), {
      description: track.title,
      tone: nextFav ? 'success' : 'default',
      icon: 'heart',
    });
  };

  const handleDownload = () => {
    if (isOfflineSaved || isDownloading || isUnavailable) return;
    void downloadTrack(track);
    pushToast(t('toast.downloadStarted'), {
      description: track.title,
      tone: 'info',
      icon: 'download',
    });
  };

  const handleCopy = () => {
    void navigator.clipboard.writeText(`${track.artist} - ${track.title}`);
    pushToast(t('toast.copied'), { description: `${track.artist} — ${track.title}`, icon: 'info' });
  };

  const handleOpenMenu = (anchor: HTMLElement) => {
    const playlistItems: ContextMenuItem[] =
      playlists.length > 0
        ? playlists.map((pl) => ({
            label: pl.name,
            icon: <ListMusic className="w-4 h-4" />,
            hint: String(pl.track_ids.length),
            onClick: () => {
              void addToPlaylist(pl.id, track.id, track);
              pushToast(t('toast.addedToPlaylist', { name: pl.name }), {
                description: track.title,
                tone: 'success',
                icon: 'check',
              });
            },
          }))
        : [{ label: t('track.noPlaylists'), icon: <ListMusic className="w-4 h-4" />, disabled: true }];

    const items: ContextMenuItem[] = [
      {
        section: t('menu.trackSection'),
        label: isUnavailable
          ? t('player.retry')
          : isCurrent && isPlaying
            ? t('player.pause')
            : t('track.playNow'),
        icon: isUnavailable ? (
          <RotateCw className="w-4 h-4" />
        ) : isCurrent && isPlaying ? (
          <Pause className="w-4 h-4" />
        ) : (
          <Play className="w-4 h-4" />
        ),
        onClick: handlePlay,
      },
      {
        label: t('track.playNext'),
        icon: <ListEnd className="w-4 h-4" />,
        disabled: isUnavailable,
        onClick: () => {
          playNextInQueue(track);
          pushToast(t('toast.queuedNext'), {
            description: track.title,
            tone: 'success',
            icon: 'queue',
          });
        },
      },
      {
        label: t('track.addQueue'),
        icon: <ListPlus className="w-4 h-4" />,
        disabled: isUnavailable,
        onClick: () => {
          addToQueue(track);
          pushToast(t('toast.queued'), {
            description: track.title,
            tone: 'success',
            icon: 'queue',
          });
        },
      },
      {
        label: t('track.waveBy'),
        icon: <Waves className="w-4 h-4" />,
        onClick: () => {
          startMyWave(track);
          pushToast(t('toast.waveStarted'), { description: track.title, tone: 'info', icon: 'sparkles' });
        },
      },
      {
        section: t('menu.librarySection'),
        label: isFav ? t('player.unfavorite') : t('player.favorite'),
        icon: <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />,
        checked: isFav,
        onClick: handleToggleFavorite,
      },
      ...(isStreamableTrack(track) && !isOfflineSaved
        ? [
            {
              label: isDownloading ? t('track.downloading') : t('track.downloadOffline'),
              icon: isDownloading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              ),
              disabled: isDownloading || isUnavailable,
              onClick: handleDownload,
            } as ContextMenuItem,
          ]
        : []),
      {
        label: t('track.addToPlaylist'),
        icon: <ListPlus className="w-4 h-4" />,
        hint: playlists.length > 0 ? String(playlists.length) : undefined,
        submenu: playlistItems,
      },
      {
        divider: true,
        label: t('player.copyTitle'),
        icon: <Copy className="w-4 h-4" />,
        onClick: handleCopy,
      },
    ];

    openMenu({
      items,
      anchor,
      heading: track.title,
      subheading: track.artist,
    });
  };

  return (
    <div
      onDoubleClick={handlePlay}
      className={`track-row group ${isCurrent ? 'is-current' : ''} ${
        isUnavailable ? 'is-unavailable' : ''
      }`}
    >
      <div className="track-row-main">
        {showTrackNumbers && trackNumber !== null && (
          <span className="track-row-number tabular-nums">
            {isCurrent && isPlaying ? (
              <span className="track-eq" aria-hidden>
                <i />
                <i />
                <i />
              </span>
            ) : (
              trackNumber
            )}
          </span>
        )}

        <button
          type="button"
          onClick={handlePlay}
          title={isUnavailable ? t('player.retry') : t('track.playNow')}
          aria-label={isUnavailable ? t('player.retry') : t('track.playNow')}
          className="track-row-art shrink-0"
        >
          {track.artwork_url ? (
            <img
              src={track.artwork_url}
              alt=""
              loading="lazy"
              className={`w-full h-full object-cover ${isUnavailable ? 'grayscale' : ''}`}
            />
          ) : (
            <Music className="w-4 h-4 text-[var(--iskorka-muted)]" />
          )}
          <span className="track-row-art-overlay">
            {isUnavailable ? (
              <Lock className="w-4 h-4 text-rose-300" />
            ) : isCurrent && isPlaying ? (
              <Pause className="w-4 h-4 text-white fill-current" />
            ) : (
              <Play className="w-4 h-4 text-white fill-current ml-0.5" />
            )}
          </span>
        </button>

        <div className="min-w-0 flex-1">
          <div className={`track-row-title ${isCurrent ? 'is-current' : ''}`}>
            <span className="truncate">{track.title}</span>
            {isUnavailable && (
              <span className="track-badge is-danger">
                <Lock className="w-2.5 h-2.5" />
                {t('track.unavailable')}
              </span>
            )}
          </div>
          <div className="track-row-meta">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                useArtistViewStore.getState().open(track.artist);
              }}
              className="track-row-artist truncate"
              title={track.artist}
            >
              {track.artist}
            </button>
            {showTrackAlbum && track.album && (
              <span className="track-row-album truncate">· {track.album}</span>
            )}
            <span className="track-badge">
              {track.source === 'offline'
                ? t('track.offline')
                : track.source === 'local'
                  ? t('track.local')
                  : track.source === 'youtube'
                    ? 'YouTube Music'
                    : track.source === 'yandex'
                      ? 'Яндекс Музыка'
                      : t('track.stream')}
            </span>
          </div>
        </div>
      </div>

      <div className="track-row-actions">
        {isStreamableTrack(track) && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleDownload();
            }}
            disabled={isOfflineSaved || isDownloading || isUnavailable}
            title={
              isUnavailable
                ? t('track.unavailable')
                : isOfflineSaved
                  ? t('track.savedOffline')
                  : t('track.downloadOfflineHint')
            }
            aria-label={t('track.downloadOffline')}
            className={`track-row-icon-btn ${isOfflineSaved ? 'is-saved' : ''}`}
          >
            {isDownloading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isOfflineSaved ? (
              <Check className="w-4 h-4" />
            ) : (
              <Download className="w-4 h-4" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleToggleFavorite();
          }}
          title={isFav ? t('player.unfavorite') : t('player.favorite')}
          aria-label={isFav ? t('player.unfavorite') : t('player.favorite')}
          className={`track-row-icon-btn ${isFav ? 'is-fav' : ''}`}
        >
          <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
        </button>

        {rightLabel && <span className="track-row-extra truncate">{rightLabel}</span>}

        <span className="track-row-duration tabular-nums">{formatDuration(track.duration)}</span>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleOpenMenu(e.currentTarget);
          }}
          title={t('playlists.more')}
          aria-label={t('playlists.more')}
          aria-haspopup="menu"
          className="track-row-icon-btn is-more"
        >
          <MoreHorizontal className="w-[18px] h-[18px]" />
        </button>
      </div>
    </div>
  );
}
