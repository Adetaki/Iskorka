import { invoke, convertFileSrc } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
import { AppData, Playlist, Track } from '../types/track';

export async function getLibraryState(): Promise<[AppData, Track[]]> {
  return await invoke('get_library_state');
}

export async function pickAndAddFolder(): Promise<[AppData, Track[]] | null> {
  const selected = await open({
    directory: true,
    multiple: false,
    title: 'Выбери папку с музыкой',
  });
  if (!selected || typeof selected !== 'string') return null;
  return await invoke('add_local_folder', { folderPath: selected });
}

export async function toggleFavoriteApi(trackId: string): Promise<string[]> {
  return await invoke('toggle_favorite', { trackId });
}

export async function recordPlaySeed(seed: string): Promise<void> {
  return await invoke('record_play_seed', { seed });
}

export async function createPlaylistApi(name: string): Promise<Playlist[]> {
  return await invoke('create_playlist', { name });
}

export async function addToPlaylistApi(
  playlistId: string,
  trackId: string
): Promise<Playlist[]> {
  return await invoke('add_to_playlist', { playlistId, trackId });
}

export async function searchSoundCloud(query: string): Promise<Track[]> {
  return await invoke('sc_search', { query });
}

export async function getWaveTracksApi(
  seedTrackId: string | null,
  fallbackQuery: string | null,
  excludeIds: string[]
): Promise<Track[]> {
  return await invoke('sc_get_wave', {
    seedTrackId,
    fallbackQuery,
    excludeIds,
  });
}

export async function searchYtMusic(query: string): Promise<Track[]> {
  return await invoke('yt_search', { query });
}

export async function prepareSoundCloudStream(
  trackId: string,
  transcodingUrl: string,
  force = false
): Promise<string> {
  const localTempPath: string = await invoke('sc_prepare_stream', {
    trackId,
    transcodingUrl,
    force,
  });
  return convertFileSrc(localTempPath);
}

export async function downloadSoundCloudTrack(track: Track): Promise<Track> {
  return await invoke('sc_download_track', { track });
}

export async function prepareYouTubeStream(
  trackId: string,
  videoId: string,
  duration?: number
): Promise<string> {
  const localTempPath: string = await invoke('yt_prepare_stream', {
    trackId,
    videoId,
    duration: duration && duration > 0 ? Math.round(duration) : null,
  });
  return convertFileSrc(localTempPath);
}

export async function downloadYouTubeTrack(track: Track): Promise<Track> {
  return await invoke('yt_download_track', { track });
}

export async function searchYandexMusic(query: string, token?: string): Promise<Track[]> {
  return await invoke('ym_search', { query, token: token ?? null });
}

export async function prepareYandexStream(
  yandexId: string,
  token?: string,
  duration?: number
): Promise<string> {
  const localTempPath: string = await invoke('ym_prepare_stream', {
    yandexId,
    token: token ?? null,
    duration: duration && duration > 0 ? Math.round(duration) : null,
  });
  return convertFileSrc(localTempPath);
}

export async function downloadYandexTrack(track: Track, token?: string): Promise<Track> {
  return await invoke('ym_download_track', { track, token: token ?? null });
}

export function getPlayableLocalSrc(filePath: string): string {
  return convertFileSrc(filePath);
}

/**
 * Разрешает webview читать выбранный пользователем файл через asset-протокол.
 * Вызывать перед convertFileSrc для файлов вне каталогов приложения.
 */
export async function allowAssetPath(filePath: string): Promise<void> {
  await invoke('allow_asset_path', { path: filePath });
}

/**
 * Читает выбранную картинку через asset-протокол, уменьшает её на canvas
 * и возвращает data URL. Так обложка плейлиста сохраняется в localStorage
 * и не зависит от того, доступен ли исходный файл после перезапуска.
 */
export async function pickImageAsDataUrl(filePath: string, maxSize = 640): Promise<string> {
  await allowAssetPath(filePath);
  const url = convertFileSrc(filePath);

  const img = new Image();
  img.decoding = 'async';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Не удалось прочитать изображение'));
    img.src = url;
  });

  const scale = Math.min(1, maxSize / Math.max(img.width || 1, img.height || 1));
  const width = Math.max(1, Math.round((img.width || maxSize) * scale));
  const height = Math.max(1, Math.round((img.height || maxSize) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas недоступен');
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/webp', 0.86);
}

export interface CacheBreakdown {
  stream_cache_mb: number;
  lyrics_cache_mb: number;
  other_cache_mb: number;
  downloads_mb: number;
  total_mb: number;
  stream_cache_files: number;
}

export async function getCacheBreakdown(): Promise<CacheBreakdown> {
  return await invoke('get_cache_breakdown');
}

export async function clearStreamCache(): Promise<void> {
  return await invoke('clear_stream_cache');
}

export async function clearLyricsCache(): Promise<void> {
  return await invoke('clear_lyrics_cache');
}

export async function trimStreamCache(limitMb: number): Promise<number> {
  return await invoke('trim_stream_cache', { limitMb });
}

export interface EndpointDiagnostic {
  name: string;
  url: string;
  ok: boolean;
  status: number | null;
  latency_ms: number | null;
  error: string | null;
}

export interface NetworkDiagnostics {
  proxy: string;
  reachable: boolean;
  results: EndpointDiagnostic[];
}

export async function runNetworkDiagnostics(): Promise<NetworkDiagnostics> {
  return await invoke('sc_network_diagnostics');
}

export async function refreshSoundCloudClientId(): Promise<string> {
  return await invoke('sc_refresh_client_id');
}

export async function fetchTrackLyrics(
  trackId: string,
  artist: string,
  title: string,
  duration?: number
): Promise<string> {
  return await invoke<string>('get_track_lyrics', {
    trackId,
    artist,
    title,
    duration: duration && duration > 0 ? duration : null,
  });
}