import { Track } from '../../types/track';

export interface MediaSessionHandlers {
  onPlay: () => void;
  onPause: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeekTo: (time: number) => void;
  onSeekBackward?: () => void;
  onSeekForward?: () => void;
  onStop?: () => void;
}

function setHandler(
  ms: MediaSession,
  action: MediaSessionAction,
  handler: MediaSessionActionHandler | null
) {
  try {
    ms.setActionHandler(action, handler);
  } catch {
    // не все действия поддерживаются платформой
  }
}

export function bindMediaSessionHandlers(handlers: MediaSessionHandlers) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  const ms = navigator.mediaSession;

  setHandler(ms, 'play', handlers.onPlay);
  setHandler(ms, 'pause', handlers.onPause);
  setHandler(ms, 'nexttrack', handlers.onNext);
  setHandler(ms, 'previoustrack', handlers.onPrev);
  setHandler(ms, 'stop', handlers.onStop ?? null);
  setHandler(ms, 'seekbackward', handlers.onSeekBackward ?? null);
  setHandler(ms, 'seekforward', handlers.onSeekForward ?? null);
  setHandler(ms, 'seekto', (details) => {
    if (typeof details.seekTime === 'number' && !isNaN(details.seekTime)) {
      handlers.onSeekTo(details.seekTime);
    }
  });
}

/** Обновляет позицию в системной медиа-сессии (прогресс в шторке/на экране блокировки). */
export function syncMediaSessionPosition(
  position: number,
  duration: number,
  playbackRate = 1
) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  const ms = navigator.mediaSession;
  if (typeof ms.setPositionState !== 'function') return;
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(position)) return;
  const clamped = Math.max(0, Math.min(position, duration));
  try {
    ms.setPositionState({
      duration,
      position: clamped,
      playbackRate:
        Number.isFinite(playbackRate) && playbackRate > 0 ? playbackRate : 1,
    });
  } catch {
    // некорректное состояние позиции игнорируем
  }
}

export function syncMediaSession(track: Track | null, playing: boolean) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  const ms = navigator.mediaSession;

  if (!track) {
    ms.metadata = null;
    ms.playbackState = 'none';
    return;
  }

  const cover = track.artwork_url || (track as Track & { cover_url?: string }).cover_url;
  const artwork: MediaImage[] = cover
    ? [{ src: cover, sizes: '512x512', type: 'image/jpeg' }]
    : [];

  ms.metadata = new MediaMetadata({
    title: track.title || 'Неизвестный трек',
    artist: track.artist || 'Неизвестный исполнитель',
    album: track.album || 'iskorka',
    artwork,
  });
  ms.playbackState = playing ? 'playing' : 'paused';
}
