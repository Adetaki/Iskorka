import { create } from 'zustand';
import { Playlist, Track } from '../types/track';
import {
  addToPlaylistApi,
  createPlaylistApi,
  downloadSoundCloudTrack,
  downloadYandexTrack,
  downloadYouTubeTrack,
  getLibraryState,
  pickAndAddFolder,
  toggleFavoriteApi,
} from '../lib/tauri';
import { isStreamableTrack, isYandexTrack, isYouTubeTrack } from '../lib/musicSearch';
import { useSourceStore } from './useSourceStore';

const SAVED_TRACKS_META_KEY = 'iskorka_playlist_tracks_meta_v1';
const PLAYLIST_COVERS_KEY = 'iskorka_playlist_covers_v1';
const DELETED_PLAYLISTS_KEY = 'iskorka_deleted_playlists_v1';
const REMOVED_TRACKS_KEY = 'iskorka_playlist_removed_tracks_v1';
const FAVORITES_STORAGE_KEY = 'iskorka_favorites_v1';
const FAVORITES_INITIALIZED_KEY = 'iskorka_favorites_initialized_v1';
const PLAYLISTS_STORAGE_KEY = 'iskorka_playlists_v1';
const HIDDEN_LIBRARY_TRACKS_KEY = 'iskorka_hidden_library_tracks_v1';
const FOLDERS_STORAGE_KEY = 'iskorka_folders_v1';
const LOCAL_TRACKS_STORAGE_KEY = 'iskorka_local_tracks_v1';
const OFFLINE_TRACKS_STORAGE_KEY = 'iskorka_offline_tracks_v1';
const AUTO_DOWNLOAD_FAVORITES_KEY = 'iskorka_auto_download_favorites_v1';

function loadAutoDownloadFavorites(): boolean {
  try {
    const raw = localStorage.getItem(AUTO_DOWNLOAD_FAVORITES_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // игнорируем ошибки квоты
  }
}

function loadFavoritesFromStorage(): string[] {
  const raw = loadJson<unknown>(FAVORITES_STORAGE_KEY, []);
  if (!Array.isArray(raw)) return [];
  return Array.from(new Set(raw.filter((id): id is string => typeof id === 'string' && id.length > 0)));
}

function saveFavoritesToStorage(ids: string[]) {
  const unique = Array.from(new Set(ids));
  saveJson(FAVORITES_STORAGE_KEY, unique);
  try {
    localStorage.setItem(FAVORITES_INITIALIZED_KEY, '1');
  } catch {
    // игнорируем ошибки хранилища
  }
}

function hasFavoritesBeenInitialized(): boolean {
  try {
    return localStorage.getItem(FAVORITES_INITIALIZED_KEY) === '1';
  } catch {
    return false;
  }
}

function saveTrackMeta(track: Track) {
  const current = loadJson<Record<string, Track>>(SAVED_TRACKS_META_KEY, {});
  current[track.id] = track;
  saveJson(SAVED_TRACKS_META_KEY, current);
}

function mergePlaylists(backendList: Playlist[], cachedList: Playlist[]): Playlist[] {
  const map = new Map<string, Playlist>();
  for (const p of cachedList) {
    map.set(p.id, { ...p, track_ids: [...(p.track_ids || [])] });
  }
  for (const p of backendList) {
    const existing = map.get(p.id);
    if (existing) {
      const mergedIds = Array.from(new Set([...existing.track_ids, ...(p.track_ids || [])]));
      map.set(p.id, { ...existing, ...p, track_ids: mergedIds });
    } else {
      map.set(p.id, { ...p, track_ids: [...(p.track_ids || [])] });
    }
  }
  return Array.from(map.values());
}

function mergeTracksById(primary: Track[], secondary: Track[]): Track[] {
  const map = new Map<string, Track>();
  for (const t of secondary) {
    map.set(t.id, t);
  }
  for (const t of primary) {
    map.set(t.id, { ...map.get(t.id), ...t });
  }
  return Array.from(map.values());
}

interface LibraryState {
  folders: string[];
  localTracks: Track[];
  offlineTracks: Track[];
  favorites: string[];
  playlists: Playlist[];
  savedTracksMeta: Record<string, Track>;
  playlistCovers: Record<string, string>;
  deletedPlaylistIds: string[];
  removedTrackIdsByPlaylist: Record<string, string[]>;
  hiddenLibraryTrackIds: string[];
  downloadingIds: string[];
  autoDownloadFavorites: boolean;
  twilightUnlocked: boolean;
  twilightVisible: boolean;
  searchQuery: string;

  initLibrary: () => Promise<void>;
  addFolder: () => Promise<void>;
  toggleFavorite: (trackId: string, trackObj?: Track) => Promise<void>;
  createPlaylist: (name: string) => Promise<void>;
  addToPlaylist: (playlistId: string, trackId: string, trackObj?: Track) => Promise<void>;
  setPlaylistCover: (playlistId: string, coverSrc: string | null) => void;
  deletePlaylist: (playlistId: string) => void;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  removeTracksFromLibrary: (trackIds: string[]) => void;
  rememberTrackMeta: (track: Track) => void;
  downloadTrack: (track: Track) => Promise<Track | null>;
  setAutoDownloadFavorites: (enabled: boolean) => void;
  unlockTwilight: () => void;
  setTwilightVisible: (val: boolean) => void;
  setSearchQuery: (q: string) => void;
  allAvailableTracks: () => Track[];
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  folders: loadJson<string[]>(FOLDERS_STORAGE_KEY, []),
  localTracks: loadJson<Track[]>(LOCAL_TRACKS_STORAGE_KEY, []),
  offlineTracks: loadJson<Track[]>(OFFLINE_TRACKS_STORAGE_KEY, []),
  favorites: loadFavoritesFromStorage(),
  playlists: loadJson<Playlist[]>(PLAYLISTS_STORAGE_KEY, []),
  savedTracksMeta: loadJson<Record<string, Track>>(SAVED_TRACKS_META_KEY, {}),
  playlistCovers: loadJson<Record<string, string>>(PLAYLIST_COVERS_KEY, {}),
  deletedPlaylistIds: loadJson<string[]>(DELETED_PLAYLISTS_KEY, []),
  removedTrackIdsByPlaylist: loadJson<Record<string, string[]>>(REMOVED_TRACKS_KEY, {}),
  hiddenLibraryTrackIds: loadJson<string[]>(HIDDEN_LIBRARY_TRACKS_KEY, []),
  downloadingIds: [],
  autoDownloadFavorites: loadAutoDownloadFavorites(),
  twilightUnlocked: false,
  twilightVisible: false,
  searchQuery: '',

  initLibrary: async () => {
    const cachedFolders = loadJson<string[]>(FOLDERS_STORAGE_KEY, []);
    const cachedLocalTracks = loadJson<Track[]>(LOCAL_TRACKS_STORAGE_KEY, []);
    const cachedOfflineTracks = loadJson<Track[]>(OFFLINE_TRACKS_STORAGE_KEY, []);
    const cachedFavs = loadFavoritesFromStorage();
    const favsAlreadyInitialized = hasFavoritesBeenInitialized();
    const cachedPlaylists = loadJson<Playlist[]>(PLAYLISTS_STORAGE_KEY, []);
    const cachedHidden = loadJson<string[]>(HIDDEN_LIBRARY_TRACKS_KEY, []);

    try {
      const [data, localTracksFromBackend] = await getLibraryState();

      const backendFolders = Array.isArray(data.folders) ? data.folders : [];
      const mergedFolders =
        backendFolders.length > 0 ? backendFolders : cachedFolders;

      const backendOffline = Array.isArray(data.offline_tracks) ? data.offline_tracks : [];
      const mergedOffline =
        backendOffline.length > 0 ? backendOffline : cachedOfflineTracks;

      const backendLocal = Array.isArray(localTracksFromBackend) ? localTracksFromBackend : [];
      const mergedLocal =
        backendLocal.length > 0 ? backendLocal : cachedLocalTracks;

      const nextMeta = { ...get().savedTracksMeta };
      for (const t of mergeTracksById(mergedOffline, mergedLocal)) {
        nextMeta[t.id] = t;
      }

      const backendFavs = Array.isArray(data.favorites) ? data.favorites : [];
      const resolvedFavs = favsAlreadyInitialized
        ? Array.from(new Set([...cachedFavs, ...backendFavs]))
        : Array.from(new Set([...backendFavs, ...cachedFavs]));

      const backendPlaylists = Array.isArray(data.playlists) ? data.playlists : [];
      const mergedPlaylists = mergePlaylists(backendPlaylists, cachedPlaylists);

      saveJson(FOLDERS_STORAGE_KEY, mergedFolders);
      saveJson(LOCAL_TRACKS_STORAGE_KEY, mergedLocal);
      saveJson(OFFLINE_TRACKS_STORAGE_KEY, mergedOffline);
      saveJson(SAVED_TRACKS_META_KEY, nextMeta);
      saveFavoritesToStorage(resolvedFavs);
      saveJson(PLAYLISTS_STORAGE_KEY, mergedPlaylists);

      set({
        folders: mergedFolders,
        offlineTracks: mergedOffline,
        favorites: resolvedFavs,
        playlists: mergedPlaylists,
        localTracks: mergedLocal,
        savedTracksMeta: nextMeta,
        hiddenLibraryTrackIds: cachedHidden,
      });
    } catch (e) {
      console.error('Ошибка инициализации библиотеки:', e);
      saveFavoritesToStorage(cachedFavs);
      set({
        folders: cachedFolders,
        localTracks: cachedLocalTracks,
        offlineTracks: cachedOfflineTracks,
        favorites: cachedFavs,
        playlists: cachedPlaylists,
        hiddenLibraryTrackIds: cachedHidden,
      });
    }
  },

  addFolder: async () => {
    const res = await pickAndAddFolder();
    if (!res) return;
    const [data, localTracks] = res;
    const mergedFolders =
      Array.isArray(data.folders) && data.folders.length > 0 ? data.folders : get().folders;
    const mergedOffline =
      Array.isArray(data.offline_tracks) && data.offline_tracks.length > 0
        ? data.offline_tracks
        : get().offlineTracks;
    const mergedLocal =
      Array.isArray(localTracks) && localTracks.length > 0 ? localTracks : get().localTracks;
    const mergedFavs = Array.from(new Set([...get().favorites, ...(data.favorites || [])]));
    const mergedPlaylists = mergePlaylists(data.playlists || [], get().playlists);

    saveJson(FOLDERS_STORAGE_KEY, mergedFolders);
    saveJson(LOCAL_TRACKS_STORAGE_KEY, mergedLocal);
    saveJson(OFFLINE_TRACKS_STORAGE_KEY, mergedOffline);
    saveFavoritesToStorage(mergedFavs);
    saveJson(PLAYLISTS_STORAGE_KEY, mergedPlaylists);

    set({
      folders: mergedFolders,
      offlineTracks: mergedOffline,
      favorites: mergedFavs,
      playlists: mergedPlaylists,
      localTracks: mergedLocal,
    });
  },

  toggleFavorite: async (trackId: string, trackObj?: Track) => {
    const candidateTrack =
      trackObj ??
      get().savedTracksMeta[trackId] ??
      get()
        .allAvailableTracks()
        .find((t) => t.id === trackId);

    if (candidateTrack) {
      saveTrackMeta(candidateTrack);
      set((s) => ({
        savedTracksMeta: { ...s.savedTracksMeta, [trackId]: candidateTrack },
      }));
    }

    const prevFavs = get().favorites;
    const isRemoving = prevFavs.includes(trackId);
    const nextLocalFavs = isRemoving
      ? prevFavs.filter((id) => id !== trackId)
      : Array.from(new Set([...prevFavs, trackId]));

    saveFavoritesToStorage(nextLocalFavs);
    set({ favorites: nextLocalFavs });

    try {
      const updated = await toggleFavoriteApi(trackId);
      if (Array.isArray(updated)) {
        const finalFavs = isRemoving
          ? updated.filter((id) => id !== trackId)
          : Array.from(new Set([...nextLocalFavs, ...updated]));
        saveFavoritesToStorage(finalFavs);
        set({ favorites: finalFavs });
      }

      const isNowFavorite = get().favorites.includes(trackId);
      if (!isNowFavorite || !candidateTrack) return;

      const alreadyOffline =
        candidateTrack.source === 'offline' ||
        candidateTrack.source === 'local' ||
        get().offlineTracks.some((t) => t.id === trackId);
      const alreadyDownloading = get().downloadingIds.includes(trackId);

      if (
        get().autoDownloadFavorites &&
        isStreamableTrack(candidateTrack) &&
        !alreadyOffline &&
        !alreadyDownloading
      ) {
        void get().downloadTrack(candidateTrack);
      }
    } catch (e) {
      console.error('Ошибка обновления избранного:', e);
    }
  },

  createPlaylist: async (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;

    const fallbackPlaylist: Playlist = {
      id: `local_${Date.now()}`,
      name: trimmed,
      track_ids: [],
    };

    try {
      const updated = await createPlaylistApi(trimmed);
      const nextPlaylists =
        Array.isArray(updated) && updated.length > 0
          ? mergePlaylists(updated, get().playlists)
          : [...get().playlists, fallbackPlaylist];
      saveJson(PLAYLISTS_STORAGE_KEY, nextPlaylists);
      saveJson(DELETED_PLAYLISTS_KEY, []);
      set({ playlists: nextPlaylists, deletedPlaylistIds: [] });
    } catch (e) {
      console.error('Ошибка создания плейлиста:', e);
      const nextPlaylists = [...get().playlists, fallbackPlaylist];
      saveJson(PLAYLISTS_STORAGE_KEY, nextPlaylists);
      saveJson(DELETED_PLAYLISTS_KEY, []);
      set({ playlists: nextPlaylists, deletedPlaylistIds: [] });
    }
  },

  rememberTrackMeta: (track: Track) => {
    saveTrackMeta(track);
    set((s) => ({
      savedTracksMeta: { ...s.savedTracksMeta, [track.id]: track },
    }));
  },

  addToPlaylist: async (playlistId: string, trackId: string, trackObj?: Track) => {
    if (trackObj) {
      saveTrackMeta(trackObj);
      set((s) => ({
        savedTracksMeta: { ...s.savedTracksMeta, [trackId]: trackObj },
      }));
    } else {
      const found = get()
        .allAvailableTracks()
        .find((t) => t.id === trackId);
      if (found) {
        saveTrackMeta(found);
        set((s) => ({
          savedTracksMeta: { ...s.savedTracksMeta, [trackId]: found },
        }));
      }
    }

    const nextRemoved = { ...get().removedTrackIdsByPlaylist };
    if (nextRemoved[playlistId]) {
      nextRemoved[playlistId] = nextRemoved[playlistId].filter((id) => id !== trackId);
      saveJson(REMOVED_TRACKS_KEY, nextRemoved);
    }

    const optimisticPlaylists = get().playlists.map((pl) =>
      pl.id === playlistId && !pl.track_ids.includes(trackId)
        ? { ...pl, track_ids: [...pl.track_ids, trackId] }
        : pl
    );
    saveJson(PLAYLISTS_STORAGE_KEY, optimisticPlaylists);
    set({ playlists: optimisticPlaylists, removedTrackIdsByPlaylist: nextRemoved });

    try {
      const updated = await addToPlaylistApi(playlistId, trackId);
      if (Array.isArray(updated) && updated.length > 0) {
        const merged = mergePlaylists(updated, optimisticPlaylists);
        saveJson(PLAYLISTS_STORAGE_KEY, merged);
        set({ playlists: merged });
      }
    } catch (e) {
      console.error('Ошибка добавления трека в плейлист:', e);
    }
  },

  setPlaylistCover: (playlistId: string, coverSrc: string | null) => {
    const next = { ...get().playlistCovers };
    if (coverSrc) {
      next[playlistId] = coverSrc;
    } else {
      delete next[playlistId];
    }
    saveJson(PLAYLIST_COVERS_KEY, next);
    set({ playlistCovers: next });
  },

  deletePlaylist: (playlistId: string) => {
    const nextDeleted = Array.from(new Set([...get().deletedPlaylistIds, playlistId]));
    const nextCovers = { ...get().playlistCovers };
    delete nextCovers[playlistId];
    const nextPlaylists = get().playlists.filter((p) => p.id !== playlistId);
    saveJson(DELETED_PLAYLISTS_KEY, nextDeleted);
    saveJson(PLAYLIST_COVERS_KEY, nextCovers);
    saveJson(PLAYLISTS_STORAGE_KEY, nextPlaylists);
    set({
      deletedPlaylistIds: nextDeleted,
      playlistCovers: nextCovers,
      playlists: nextPlaylists,
    });
  },

  removeTrackFromPlaylist: (playlistId: string, trackId: string) => {
    const currentList = get().removedTrackIdsByPlaylist[playlistId] ?? [];
    const next = {
      ...get().removedTrackIdsByPlaylist,
      [playlistId]: Array.from(new Set([...currentList, trackId])),
    };
    const nextPlaylists = get().playlists.map((pl) =>
      pl.id === playlistId
        ? { ...pl, track_ids: pl.track_ids.filter((id) => id !== trackId) }
        : pl
    );
    saveJson(REMOVED_TRACKS_KEY, next);
    saveJson(PLAYLISTS_STORAGE_KEY, nextPlaylists);
    set({ removedTrackIdsByPlaylist: next, playlists: nextPlaylists });
  },

  removeTracksFromLibrary: (trackIds: string[]) => {
    if (!trackIds.length) return;
    const idSet = new Set(trackIds);
    const nextHidden = Array.from(new Set([...get().hiddenLibraryTrackIds, ...trackIds]));
    const nextOffline = get().offlineTracks.filter((t) => !idSet.has(t.id));
    const nextLocal = get().localTracks.filter((t) => !idSet.has(t.id));
    saveJson(HIDDEN_LIBRARY_TRACKS_KEY, nextHidden);
    saveJson(OFFLINE_TRACKS_STORAGE_KEY, nextOffline);
    saveJson(LOCAL_TRACKS_STORAGE_KEY, nextLocal);
    set({
      hiddenLibraryTrackIds: nextHidden,
      offlineTracks: nextOffline,
      localTracks: nextLocal,
    });
  },

  downloadTrack: async (track: Track) => {
    if (get().downloadingIds.includes(track.id)) return null;
    set((s) => ({ downloadingIds: [...s.downloadingIds, track.id] }));
    try {
      const saved = isYouTubeTrack(track)
        ? await downloadYouTubeTrack(track)
        : isYandexTrack(track)
          ? await downloadYandexTrack(track, useSourceStore.getState().ymToken || undefined)
          : await downloadSoundCloudTrack(track);
      const nextOffline = [...get().offlineTracks.filter((t: Track) => t.id !== saved.id), saved];
      saveTrackMeta(saved);
      saveJson(OFFLINE_TRACKS_STORAGE_KEY, nextOffline);
      set((s) => ({
        offlineTracks: nextOffline,
        savedTracksMeta: { ...s.savedTracksMeta, [saved.id]: saved },
        downloadingIds: s.downloadingIds.filter((id) => id !== track.id),
      }));
      return saved;
    } catch (e) {
      console.error('Ошибка скачивания:', e);
      set((s) => ({ downloadingIds: s.downloadingIds.filter((id) => id !== track.id) }));
      return null;
    }
  },

  setAutoDownloadFavorites: (enabled) => {
    try {
      localStorage.setItem(AUTO_DOWNLOAD_FAVORITES_KEY, String(enabled));
    } catch {
      // игнорируем ошибки хранилища
    }
    set({ autoDownloadFavorites: enabled });
  },

  unlockTwilight: () => set({ twilightUnlocked: true, twilightVisible: true }),
  setTwilightVisible: (val) => set({ twilightVisible: val }),
  setSearchQuery: (q) => set({ searchQuery: q }),

  allAvailableTracks: () => {
    const { offlineTracks, localTracks, hiddenLibraryTrackIds } = get();
    const hiddenSet = new Set(hiddenLibraryTrackIds);
    return [...offlineTracks, ...localTracks].filter((t) => !hiddenSet.has(t.id));
  },
}));