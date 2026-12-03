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

export async function prepareSoundCloudStream(
  trackId: string,
  transcodingUrl: string
): Promise<string> {
  const localTempPath: string = await invoke('sc_prepare_stream', {
    trackId,
    transcodingUrl,
  });
  return convertFileSrc(localTempPath);
}

export async function downloadSoundCloudTrack(track: Track): Promise<Track> {
  return await invoke('sc_download_track', { track });
}

export function getPlayableLocalSrc(filePath: string): string {
  return convertFileSrc(filePath);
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