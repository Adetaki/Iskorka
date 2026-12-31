export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  source: 'local' | 'offline' | 'soundcloud' | 'youtube' | 'yandex';
  file_path: string | null;
  stream_url: string | null;
  artwork_url: string | null;
  genre?: string | null;
}

export interface Playlist {
  id: string;
  name: string;
  track_ids: string[];
}

export interface AppData {
  folders: string[];
  offline_tracks: Track[];
  favorites: string[];
  playlists: Playlist[];
  history_seeds: string[];
}

export type PageId =
  | 'home'
  | 'ether'
  | 'library'
  | 'favorites'
  | 'playlists'
  | 'history'
  | 'profile'
  | 'settings';