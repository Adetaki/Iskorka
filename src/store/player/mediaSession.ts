import { Track } from '../../types/track';

export interface MediaSessionHandlers {
  onPlay: () => void;
  onPause: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeekTo: (time: number) => void;
}

export function bindMediaSessionHandlers(handlers: MediaSessionHandlers) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  const ms = navigator.mediaSession;

  ms.setActionHandler('play', handlers.onPlay);
  ms.setActionHandler('pause', handlers.onPause);
  ms.setActionHandler('nexttrack', handlers.onNext);
  ms.setActionHandler('previoustrack', handlers.onPrev);
  ms.setActionHandler('seekto', (details) => {
    if (typeof details.seekTime === 'number' && !isNaN(details.seekTime)) {
      handlers.onSeekTo(details.seekTime);
    }
  });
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