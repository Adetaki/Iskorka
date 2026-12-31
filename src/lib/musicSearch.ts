import { Track } from '../types/track';
import { searchSoundCloud, searchYandexMusic, searchYtMusic } from './tauri';
import { MusicSource, useSourceStore } from '../store/useSourceStore';

export function isYouTubeTrack(track: Track): boolean {
  return track.source === 'youtube' || track.id.startsWith('yt_');
}

export function isYandexTrack(track: Track): boolean {
  return track.source === 'yandex' || track.id.startsWith('ym_');
}

export function isStreamableTrack(track: Track): boolean {
  return track.source === 'soundcloud' || isYouTubeTrack(track) || isYandexTrack(track);
}

export function interleaveManyTracks(lists: Track[][]): Track[] {
  const out: Track[] = [];
  const seen = new Set<string>();
  const max = Math.max(0, ...lists.map((list) => list.length));
  for (let i = 0; i < max; i++) {
    for (const list of lists) {
      const item = list[i];
      if (item && !seen.has(item.id)) {
        seen.add(item.id);
        out.push(item);
      }
    }
  }
  return out;
}

export function interleaveTracks(a: Track[], b: Track[]): Track[] {
  return interleaveManyTracks([a, b]);
}

function errorText(reason: unknown): string {
  if (reason instanceof Error) return reason.message;
  return String(reason);
}

function yandexToken(): string | undefined {
  const token = useSourceStore.getState().ymToken.trim();
  return token || undefined;
}

/**
 * Поиск треков с учётом выбранного источника:
 * SoundCloud, YouTube Music, Яндекс Музыка или все сразу (результаты чередуются).
 */
export async function searchMusic(query: string, source: MusicSource): Promise<Track[]> {
  const q = query.trim();
  if (!q) return [];

  if (source === 'soundcloud') return searchSoundCloud(q);
  if (source === 'youtube') return searchYtMusic(q);
  if (source === 'yandex') return searchYandexMusic(q, yandexToken());

  const [scRes, ytRes, ymRes] = await Promise.allSettled([
    searchSoundCloud(q),
    searchYtMusic(q),
    searchYandexMusic(q, yandexToken()),
  ]);
  const sc = scRes.status === 'fulfilled' ? scRes.value : [];
  const yt = ytRes.status === 'fulfilled' ? ytRes.value : [];
  const ym = ymRes.status === 'fulfilled' ? ymRes.value : [];

  if (scRes.status === 'rejected' && ytRes.status === 'rejected' && ymRes.status === 'rejected') {
    throw new Error(
      `${errorText(scRes.reason)}; ${errorText(ytRes.reason)}; ${errorText(ymRes.reason)}`
    );
  }
  return interleaveManyTracks([sc, yt, ym]);
}
