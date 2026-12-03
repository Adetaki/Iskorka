import { create } from 'zustand';
import Hls from 'hls.js';
import { Track } from '../types/track';
import {
  getPlayableLocalSrc,
  getWaveTracksApi,
  prepareSoundCloudStream,
  recordPlaySeed,
} from '../lib/tauri';
import { useLibraryStore } from './useLibraryStore';
import { loadSavedPlayerSession, savePlayerSession } from './player/sessionStorage';
import { bindMediaSessionHandlers, syncMediaSession } from './player/mediaSession';
import { useProfileStore } from './useProfileStore';

export interface HistoryEntry {
  track: Track;
  playedAt: number;
}

export type HistoryRetention = '1d' | '7d' | '30d' | 'forever';

interface PlayerState {
  currentTrack: Track | null;
  queue: Track[];
  playedIds: string[];
  skippedIds: string[];
  unavailableTracks: string[];
  history: HistoryEntry[];
  historyRetention: HistoryRetention;
  waveMode: boolean;
  isWaveLoading: boolean;
  isPlaying: boolean;
  isLoadingStream: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  shuffle: boolean;
  repeat: boolean;

  playTrack: (
    track: Track,
    queue?: Track[],
    enableWave?: boolean,
    initialSeekTime?: number
  ) => Promise<void>;
  startMyWave: (seedTrack?: Track) => Promise<void>;
  playNextInQueue: (track: Track) => void;
  addToQueue: (track: Track) => void;
  togglePlay: () => void;
  nextTrack: () => Promise<void>;
  prevTrack: () => void;
  seek: (time: number) => void;
  setVolume: (vol: number) => void;
  toggleShuffle: () => void;
  toggleRepeat: () => void;
  setHistoryRetention: (retention: HistoryRetention) => void;
  clearHistory: () => void;
}

const HISTORY_STORAGE_KEY = 'iskorka_play_history_v1';
const HISTORY_RETENTION_KEY = 'iskorka_history_retention_v1';
const MAX_HISTORY_ITEMS = 300;

const RETENTION_MS: Record<Exclude<HistoryRetention, 'forever'>, number> = {
  '1d': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
};

function loadHistoryRetention(): HistoryRetention {
  try {
    const raw = localStorage.getItem(HISTORY_RETENTION_KEY);
    if (raw === '1d' || raw === '7d' || raw === '30d' || raw === 'forever') {
      return raw;
    }
    return '7d';
  } catch {
    return '7d';
  }
}

function saveHistoryRetention(retention: HistoryRetention): void {
  try {
    localStorage.setItem(HISTORY_RETENTION_KEY, retention);
  } catch {
    // игнорируем ошибки хранилища
  }
}

function pruneHistoryEntries(
  entries: HistoryEntry[],
  retention: HistoryRetention,
  now = Date.now()
): HistoryEntry[] {
  const filteredByAge =
    retention === 'forever'
      ? entries
      : entries.filter((item) => now - item.playedAt <= RETENTION_MS[retention]);

  return filteredByAge.slice(0, MAX_HISTORY_ITEMS);
}

function loadPlayHistory(retention: HistoryRetention): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter(
      (item): item is HistoryEntry =>
        Boolean(item) &&
        typeof item === 'object' &&
        Boolean(item.track) &&
        typeof item.track.id === 'string' &&
        typeof item.playedAt === 'number' &&
        Number.isFinite(item.playedAt)
    );
    return pruneHistoryEntries(valid, retention);
  } catch {
    return [];
  }
}

function savePlayHistory(items: HistoryEntry[]): void {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // игнорируем ошибки хранилища
  }
}

const initialSession = loadSavedPlayerSession();
const initialRetention = loadHistoryRetention();
const initialHistory = loadPlayHistory(initialRetention);
savePlayHistory(initialHistory);

const audio = new Audio();
audio.volume = initialSession?.volume ?? 0.8;

let hlsInstance: Hls | null = null;
let playRequestId = 0;
let preloadTimer: number | null = null;
let consecutiveSkips = 0;
let lastAudioTickTime = 0;
let currentTrackCompletedTracked = false;
let pendingResumeSeekTime: number | null =
  initialSession && initialSession.currentTime > 2 ? initialSession.currentTime : null;

const MAX_CONSECUTIVE_SKIPS = 5;
const preloadingIds = new Set<string>();

function clearPreloadTimer() {
  if (preloadTimer !== null) {
    window.clearTimeout(preloadTimer);
    preloadTimer = null;
  }
}

function destroyHls() {
  if (hlsInstance) {
    hlsInstance.destroy();
    hlsInstance = null;
  }
}

function normalizeText(value?: string | null): string {
  return (value || '').trim().toLowerCase();
}

function buildAffinityMap(
  history: HistoryEntry[],
  key: (t: Track) => string,
  sampleSize = 50
): Map<string, number> {
  const affinity = new Map<string, number>();
  const recent = history.slice(0, sampleSize);
  const n = recent.length;
  if (!n) return affinity;

  recent.forEach((entry, i) => {
    const k = key(entry.track);
    if (!k) return;
    const weight = 1 - i / n;
    affinity.set(k, (affinity.get(k) || 0) + weight);
  });
  return affinity;
}

function scoreCacheCandidate(
  candidate: Track,
  anchor: Track | null,
  offlineIds: Set<string>,
  favoriteIds: Set<string>,
  artistAffinity: Map<string, number>,
  genreAffinity: Map<string, number>,
  recentArtists: string[]
): number {
  let score = 0;

  const candArtist = normalizeText(candidate.artist);
  const candGenre = normalizeText(candidate.genre);
  const anchorArtist = normalizeText(anchor?.artist);
  const anchorGenre = normalizeText(anchor?.genre);

  if (candArtist && anchorArtist && candArtist === anchorArtist) {
    score += 40;
  }
  if (candGenre && anchorGenre && candGenre === anchorGenre) {
    score += 22;
  }

  score += (artistAffinity.get(candArtist) || 0) * 18;
  score += (genreAffinity.get(candGenre) || 0) * 9;

  if (offlineIds.has(candidate.id) || Boolean(candidate.file_path)) {
    score += 18;
  }

  if (favoriteIds.has(candidate.id)) {
    score += 14;
  }

  const repeats = recentArtists.filter((a) => a === candArtist).length;
  score -= repeats * 22;

  score += Math.random() * 10;
  return score;
}

function weightedSampleWithoutReplacement<T>(
  items: { item: T; weight: number }[],
  count: number
): T[] {
  const pool = items.map((i) => ({ item: i.item, weight: Math.max(i.weight, 0.001) }));
  const result: T[] = [];

  while (pool.length && result.length < count) {
    const total = pool.reduce((sum, i) => sum + i.weight, 0);
    let r = Math.random() * total;
    let idx = pool.length - 1;
    for (let i = 0; i < pool.length; i++) {
      r -= pool[i].weight;
      if (r <= 0) {
        idx = i;
        break;
      }
    }
    result.push(pool.splice(idx, 1)[0].item);
  }
  return result;
}

function buildSmartCacheQueue(
  anchor: Track | null,
  currentQueue: Track[],
  playedIds: string[],
  skippedIds: string[],
  unavailableTracks: string[],
  history: HistoryEntry[],
  limit = 12
): Track[] {
  const lib = useLibraryStore.getState();
  const pool = lib.allAvailableTracks();
  if (!pool.length) return [];

  const offlineIds = new Set(lib.offlineTracks.map((t) => t.id));
  const favoriteIds = new Set(lib.favorites);
  const artistAffinity = buildAffinityMap(history, (t) => normalizeText(t.artist));
  const genreAffinity = buildAffinityMap(history, (t) => normalizeText(t.genre));

  const recentArtists = [
    ...currentQueue.slice(-6).map((t) => normalizeText(t.artist)),
    ...history.slice(0, 6).map((h) => normalizeText(h.track.artist)),
  ];

  const blockedIds = new Set<string>([
    ...currentQueue.map((t) => t.id),
    ...playedIds,
    ...skippedIds,
    ...unavailableTracks,
  ]);
  if (anchor) {
    blockedIds.add(anchor.id);
  }

  const candidates = pool.filter((t) => !blockedIds.has(t.id));
  if (!candidates.length) return [];

  const scored = candidates.map((track) => ({
    item: track,
    weight: Math.max(
      scoreCacheCandidate(
        track,
        anchor,
        offlineIds,
        favoriteIds,
        artistAffinity,
        genreAffinity,
        recentArtists
      ),
      0.001
    ),
  }));

  const sorted = scored.sort((a, b) => b.weight - a.weight);
  const topWeight = sorted[0]?.weight ?? 0;
  const minWeight = topWeight * 0.35;
  const relevantOnly = sorted.filter((s) => s.weight >= minWeight);

  const shortlistSource = relevantOnly.length >= limit ? relevantOnly : sorted;
  const shortlist = shortlistSource.slice(0, limit * 3);
  const picked = weightedSampleWithoutReplacement(shortlist, limit);

  const maxPerArtist = Math.max(2, Math.ceil(limit / 4));
  const artistCounts = new Map<string, number>();
  const diversified: Track[] = [];
  const leftover: Track[] = [];

  for (const track of picked) {
    const artist = normalizeText(track.artist);
    const count = artistCounts.get(artist) || 0;
    if (count < maxPerArtist) {
      diversified.push(track);
      artistCounts.set(artist, count + 1);
    } else {
      leftover.push(track);
    }
  }

  return [...diversified, ...leftover].slice(0, limit);
}

export const usePlayerStore = create<PlayerState>((set, get) => {
  const persistNow = () => {
    const s = get();
    savePlayerSession({
      currentTrack: s.currentTrack,
      queue: s.queue,
      currentTime: s.currentTime,
      volume: s.volume,
      shuffle: s.shuffle,
      repeat: s.repeat,
      waveMode: s.waveMode,
    });
  };

  if (initialSession?.currentTrack) {
    syncMediaSession(initialSession.currentTrack, false);
  }

  bindMediaSessionHandlers({
    onPlay: () => {
      if (audio.paused && get().currentTrack) {
        get().togglePlay();
      }
    },
    onPause: () => {
      if (!audio.paused) {
        audio.pause();
        set({ isPlaying: false });
        syncMediaSession(get().currentTrack, false);
        persistNow();
      }
    },
    onNext: () => {
      void get().nextTrack();
    },
    onPrev: () => {
      get().prevTrack();
    },
    onSeekTo: (time) => {
      get().seek(time);
    },
  });

  window.setInterval(() => {
    if (get().isPlaying && get().currentTrack) {
      persistNow();
    }
  }, 5000);

  audio.addEventListener('play', () => {
    lastAudioTickTime = audio.currentTime || 0;
    set({ isPlaying: true, isLoadingStream: false });
    syncMediaSession(get().currentTrack, true);
  });
  audio.addEventListener('pause', () => {
    set({ isPlaying: false });
    syncMediaSession(get().currentTrack, false);
    persistNow();
  });
  audio.addEventListener('timeupdate', () => {
    const nowTime = audio.currentTime;
    const delta = nowTime - lastAudioTickTime;
    if (!audio.paused && delta > 0 && delta < 2.5) {
      useProfileStore.getState().addListeningSeconds(delta);
    }
    lastAudioTickTime = nowTime;

    const dur = audio.duration || get().duration;
    if (!currentTrackCompletedTracked && dur > 10 && nowTime / dur >= 0.85) {
      currentTrackCompletedTracked = true;
      useProfileStore.getState().recordTrackCompleted();
    }

    set({ currentTime: nowTime });
  });
  audio.addEventListener('loadedmetadata', () => {
    if (!isNaN(audio.duration) && isFinite(audio.duration)) {
      set({ duration: audio.duration });
    }
  });
  audio.addEventListener('ended', () => {
    if (!currentTrackCompletedTracked) {
      currentTrackCompletedTracked = true;
      useProfileStore.getState().recordTrackCompleted();
    }
    const { repeat, nextTrack } = get();
    if (repeat) {
      currentTrackCompletedTracked = false;
      lastAudioTickTime = 0;
      audio.currentTime = 0;
      audio.play().catch(() => { });
    } else {
      nextTrack();
    }
  });

  const preloadNextTrack = () => {
    clearPreloadTimer();
    const expectedReqId = playRequestId;

    preloadTimer = window.setTimeout(() => {
      preloadTimer = null;
      if (expectedReqId !== playRequestId) return;

      const { queue, currentTrack, shuffle, unavailableTracks, isLoadingStream } = get();
      if (isLoadingStream || !currentTrack || queue.length <= 1 || shuffle) return;

      const idx = queue.findIndex((t) => t.id === currentTrack.id);
      if (idx === -1 || idx + 1 >= queue.length) return;

      const next = queue[idx + 1];
      if (
        !next ||
        next.file_path ||
        !next.stream_url ||
        unavailableTracks.includes(next.id) ||
        preloadingIds.has(next.id)
      ) {
        return;
      }

      preloadingIds.add(next.id);
      prepareSoundCloudStream(next.id, next.stream_url)
        .catch(() => { })
        .finally(() => {
          preloadingIds.delete(next.id);
        });
    }, 600);
  };

  const buildWaveParams = (seedTrack?: Track | null, includeCurrentQueueInExclude = true) => {
    const { currentTrack, playedIds, skippedIds, unavailableTracks, queue, history } = get();
    const anchor =
      seedTrack ??
      currentTrack ??
      history.find((h) => h.track.source === 'soundcloud')?.track ??
      history[0]?.track ??
      null;

    const seedId = anchor?.source === 'soundcloud' ? anchor.id : null;
    const fallback = anchor ? `${anchor.artist} ${anchor.genre || ''}`.trim() : null;

    const excludeIds = Array.from(
      new Set([
        ...playedIds,
        ...skippedIds,
        ...unavailableTracks,
        ...(includeCurrentQueueInExclude ? queue.map((t) => t.id) : []),
        ...(anchor ? [anchor.id] : []),
      ])
    );

    return { seedId, fallback, excludeIds };
  };

  const refillSmartCacheQueueIfNeeded = (anchor: Track | null) => {
    const { waveMode, queue, playedIds, skippedIds, unavailableTracks, history } = get();
    if (waveMode) return;

    const currentIndex = anchor ? queue.findIndex((t) => t.id === anchor.id) : -1;
    const remaining = currentIndex === -1 ? queue.length : queue.length - (currentIndex + 1);

    if (remaining <= 2) {
      const smartAdditions = buildSmartCacheQueue(
        anchor,
        queue,
        playedIds,
        skippedIds,
        unavailableTracks,
        history,
        12
      );
      if (smartAdditions.length > 0) {
        set((s) => ({ queue: [...s.queue, ...smartAdditions] }));
        persistNow();
      }
    }
  };

  const refillWaveIfNeeded = async (force = false) => {
    const { waveMode, isWaveLoading, queue, currentTrack } = get();
    if (!waveMode || isWaveLoading) return;

    const currentIndex = currentTrack ? queue.findIndex((t) => t.id === currentTrack.id) : -1;
    const remaining = currentIndex === -1 ? queue.length : queue.length - (currentIndex + 1);

    if (force || remaining <= 2) {
      const reqIdAtStart = playRequestId;
      set({ isWaveLoading: true });
      try {
        const { seedId, fallback, excludeIds } = buildWaveParams(currentTrack, true);
        const more = await getWaveTracksApi(seedId, fallback, excludeIds);
        if (reqIdAtStart !== playRequestId) return;

        if (more.length > 0) {
          const existingIds = new Set(get().queue.map((t) => t.id));
          const uniqueMore = more.filter((t) => !existingIds.has(t.id));
          if (uniqueMore.length > 0) {
            set((s) => ({ queue: [...s.queue, ...uniqueMore] }));
            persistNow();
            preloadNextTrack();
          }
        }
      } catch (e) {
        console.error('Ошибка подгрузки волны:', e);
      } finally {
        if (get().isWaveLoading) {
          set({ isWaveLoading: false });
        }
      }
    }
  };

  return {
    currentTrack: initialSession?.currentTrack ?? null,
    queue: initialSession?.queue ?? [],
    playedIds: [],
    skippedIds: [],
    unavailableTracks: [],
    history: initialHistory,
    historyRetention: initialRetention,
    waveMode: initialSession?.waveMode ?? false,
    isWaveLoading: false,
    isPlaying: false,
    isLoadingStream: false,
    currentTime: initialSession?.currentTime ?? 0,
    duration: initialSession?.currentTrack?.duration ?? 0,
    volume: initialSession?.volume ?? 0.8,
    shuffle: initialSession?.shuffle ?? false,
    repeat: initialSession?.repeat ?? false,

    playTrack: async (track, newQueue, enableWave, initialSeekTime) => {
      clearPreloadTimer();
      pendingResumeSeekTime = null;

      if (newQueue) {
        const ensuredQueue = newQueue.some((t) => t.id === track.id)
          ? newQueue
          : [track, ...newQueue];
        set({ queue: ensuredQueue });
      } else if (!get().queue.some((t) => t.id === track.id)) {
        set({ queue: [track] });
      }

      if (typeof enableWave === 'boolean') {
        set({ waveMode: enableWave });
      }

      if (get().unavailableTracks.includes(track.id)) {
        set({ currentTrack: track, isPlaying: false, isLoadingStream: false });
        syncMediaSession(track, false);
        persistNow();
        if (consecutiveSkips < MAX_CONSECUTIVE_SKIPS) {
          consecutiveSkips++;
          window.setTimeout(() => {
            if (get().currentTrack?.id === track.id) {
              get().nextTrack();
            }
          }, 250);
        }
        return;
      }

      const currentReqId = ++playRequestId;
      const startOffset =
        typeof initialSeekTime === 'number' && isFinite(initialSeekTime) && initialSeekTime > 0
          ? initialSeekTime
          : 0;

      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      destroyHls();

      set((s) => {
        const now = Date.now();
        const pruned = pruneHistoryEntries(s.history, s.historyRetention, now);
        const prevTop = pruned[0];
        const nextHistory =
          prevTop && prevTop.track.id === track.id
            ? [{ track, playedAt: now }, ...pruned.slice(1)]
            : [{ track, playedAt: now }, ...pruned].slice(0, MAX_HISTORY_ITEMS);
        savePlayHistory(nextHistory);

        return {
          currentTrack: track,
          isLoadingStream: true,
          isPlaying: false,
          currentTime: startOffset,
          duration: track.duration || 0,
          playedIds: s.playedIds.includes(track.id) ? s.playedIds : [...s.playedIds, track.id],
          history: nextHistory,
        };
      });
      syncMediaSession(track, false);
      persistNow();

      recordPlaySeed(track.id).catch(() => { });

      try {
        let src = '';
        if (track.file_path) {
          src = getPlayableLocalSrc(track.file_path);
        } else if (track.stream_url) {
          src = await prepareSoundCloudStream(track.id, track.stream_url);
        }

        if (currentReqId !== playRequestId) return;

        if (!src) throw new Error('UNAVAILABLE_PLAYBACK');

        if (src.includes('.m3u8') && Hls.isSupported()) {
          hlsInstance = new Hls();
          hlsInstance.loadSource(src);
          hlsInstance.attachMedia(audio);
          await new Promise<void>((resolve, reject) => {
            const instance = hlsInstance;
            if (!instance) return reject(new Error('HLS уничтожен'));
            instance.on(Hls.Events.MANIFEST_PARSED, () => resolve());
            instance.on(Hls.Events.ERROR, (_event, data) => {
              if (data.fatal) reject(new Error(data.details || 'Ошибка HLS'));
            });
          });
        } else {
          audio.src = src;
        }

        if (currentReqId !== playRequestId) return;

        if (startOffset > 0) {
          audio.currentTime = startOffset;
        }

        await audio.play();
        if (currentReqId !== playRequestId) {
          audio.pause();
          return;
        }

        consecutiveSkips = 0;
        currentTrackCompletedTracked = false;
        lastAudioTickTime = startOffset;
        useProfileStore.getState().recordTrackStarted();
        set({ isPlaying: true, isLoadingStream: false });
        syncMediaSession(track, true);
        persistNow();

        refillSmartCacheQueueIfNeeded(track);
        await refillWaveIfNeeded();
        if (currentReqId === playRequestId) {
          preloadNextTrack();
        }
      } catch (e: any) {
        if (currentReqId !== playRequestId || e?.name === 'AbortError') return;
        console.error('Ошибка воспроизведения:', e);

        const updatedUnavailable = Array.from(new Set([...get().unavailableTracks, track.id]));
        set({
          unavailableTracks: updatedUnavailable,
          isPlaying: false,
          isLoadingStream: false,
        });
        syncMediaSession(track, false);

        const { queue, waveMode } = get();
        const hasMoreAvailable =
          waveMode || queue.some((t) => t.id !== track.id && !updatedUnavailable.includes(t.id));

        if (hasMoreAvailable && consecutiveSkips < MAX_CONSECUTIVE_SKIPS) {
          consecutiveSkips++;
          window.setTimeout(() => {
            if (currentReqId === playRequestId) {
              get().nextTrack();
            }
          }, 350);
        } else {
          consecutiveSkips = 0;
        }
      }
    },

    startMyWave: async (seedTrack) => {
      clearPreloadTimer();
      consecutiveSkips = 0;
      const reqId = ++playRequestId;
      const state = get();
      const activeCurrent = state.currentTrack;
      const isActivelyPlaying = Boolean(activeCurrent && (!audio.paused || state.isPlaying));
      const keepCurrentPlaying = isActivelyPlaying;

      // Якорь для волны: если нажали «Искра отсюда» на конкретном треке — берём его,
      // иначе текущий играющий трек.
      const anchor = seedTrack ?? activeCurrent;

      if (keepCurrentPlaying && activeCurrent) {
        const base: Track[] =
          seedTrack && seedTrack.id !== activeCurrent.id
            ? [activeCurrent, seedTrack]
            : [activeCurrent];
        set({ queue: base, waveMode: true, isWaveLoading: true });
      } else {
        set({ waveMode: true, isWaveLoading: true });
      }

      if (!keepCurrentPlaying) {
        audio.pause();
        destroyHls();
        set({ isPlaying: false });
      }
      syncMediaSession(get().currentTrack, keepCurrentPlaying);
      persistNow();

      try {
        const { seedId, fallback, excludeIds } = buildWaveParams(anchor, false);
        const tracks = await getWaveTracksApi(seedId, fallback, excludeIds);
        if (reqId !== playRequestId) return;

        set({ isWaveLoading: false });

        if (tracks.length === 0) return;

        if (keepCurrentPlaying && activeCurrent) {
          const pinnedIds = new Set<string>([
            activeCurrent.id,
            ...(seedTrack ? [seedTrack.id] : []),
          ]);
          const uniqueMore = tracks.filter((t) => !pinnedIds.has(t.id));

          const base: Track[] = [activeCurrent];
          if (seedTrack && seedTrack.id !== activeCurrent.id) {
            base.push(seedTrack);
          }
          const mergedQueue = [...base, ...uniqueMore];

          set({
            queue: mergedQueue,
            waveMode: true,
          });
          persistNow();
          preloadNextTrack();
        } else {
          await get().playTrack(tracks[0], tracks, true);
        }
      } catch (e) {
        if (reqId !== playRequestId) return;
        console.error('Ошибка запуска Моей волны:', e);
        set({ isWaveLoading: false });
      }
    },

    playNextInQueue: (track) => {
      const { queue, currentTrack } = get();
      if (!currentTrack) {
        get().playTrack(track, [track]);
        return;
      }
      const filtered = queue.filter((t) => t.id !== track.id);
      const idx = filtered.findIndex((t) => t.id === currentTrack.id);
      const updated = [...filtered];
      updated.splice(idx + 1, 0, track);
      set({ queue: updated });
      persistNow();
      preloadNextTrack();
    },

    addToQueue: (track) => {
      const { queue, currentTrack } = get();
      if (!currentTrack) {
        get().playTrack(track, [track]);
        return;
      }
      if (!queue.some((t) => t.id === track.id)) {
        set({ queue: [...queue, track] });
        persistNow();
        preloadNextTrack();
      }
    },

    togglePlay: () => {
      const { currentTrack, unavailableTracks, isLoadingStream } = get();
      if (!currentTrack || isLoadingStream) return;
      if (unavailableTracks.includes(currentTrack.id)) return;

      consecutiveSkips = 0;

      if (!audio.currentSrc && !hlsInstance) {
        const resumeAt = pendingResumeSeekTime ?? 0;
        pendingResumeSeekTime = null;
        void get().playTrack(currentTrack, undefined, undefined, resumeAt);
        return;
      }

      if (!audio.paused) {
        audio.pause();
        set({ isPlaying: false });
        syncMediaSession(currentTrack, false);
        persistNow();
      } else {
        audio.play().catch(() => { });
        set({ isPlaying: true });
        syncMediaSession(currentTrack, true);
      }
    },

    nextTrack: async () => {
      clearPreloadTimer();
      pendingResumeSeekTime = null;
      const {
        queue,
        currentTrack,
        isLoadingStream,
        currentTime,
        shuffle,
        playTrack,
        waveMode,
        startMyWave,
        unavailableTracks,
      } = get();
      if (!currentTrack) return;

      const wasSkippedEarly = isLoadingStream || currentTime < 5;
      playRequestId++;
      audio.pause();
      destroyHls();
      set({ isLoadingStream: false, isPlaying: false });
      syncMediaSession(currentTrack, false);

      if (wasSkippedEarly) {
        set((s) => ({
          skippedIds: s.skippedIds.includes(currentTrack.id)
            ? s.skippedIds
            : [...s.skippedIds, currentTrack.id],
        }));
      }

      if (queue.length === 0) {
        if (waveMode) await startMyWave(currentTrack);
        return;
      }

      const idx = queue.findIndex((t) => t.id === currentTrack.id);

      if (shuffle && queue.length > 1) {
        const candidates = queue.filter(
          (t, i) => i !== idx && !unavailableTracks.includes(t.id)
        );
        if (candidates.length > 0) {
          const next = candidates[Math.floor(Math.random() * candidates.length)];
          await playTrack(next);
          return;
        }
      }

      for (let i = idx + 1; i < queue.length; i++) {
        if (!unavailableTracks.includes(queue[i].id)) {
          await playTrack(queue[i]);
          refillSmartCacheQueueIfNeeded(queue[i]);
          await refillWaveIfNeeded();
          return;
        }
      }

      if (waveMode) {
        await startMyWave(currentTrack);
      } else {
        const firstAvailable = queue.find((t) => !unavailableTracks.includes(t.id));
        if (firstAvailable && firstAvailable.id !== currentTrack.id) {
          await playTrack(firstAvailable);
        }
      }
    },

    prevTrack: () => {
      clearPreloadTimer();
      pendingResumeSeekTime = null;
      consecutiveSkips = 0;
      const { queue, currentTrack, currentTime, playTrack } = get();
      if (!currentTrack) return;
      if (currentTime > 3) {
        if (audio.currentSrc || hlsInstance) {
          audio.currentTime = 0;
        }
        set({ currentTime: 0 });
        persistNow();
        return;
      }
      const idx = queue.findIndex((t) => t.id === currentTrack.id);
      if (idx > 0) {
        playTrack(queue[idx - 1]);
      }
    },

    seek: (time) => {
      if (pendingResumeSeekTime !== null) {
        pendingResumeSeekTime = time;
      }
      if (audio.currentSrc || hlsInstance) {
        audio.currentTime = time;
      }
      set({ currentTime: time });
      persistNow();
    },

    setVolume: (vol) => {
      audio.volume = vol;
      set({ volume: vol });
      persistNow();
    },

    toggleShuffle: () => {
      set((s) => ({ shuffle: !s.shuffle }));
      persistNow();
    },

    toggleRepeat: () => {
      set((s) => ({ repeat: !s.repeat }));
      persistNow();
    },

    setHistoryRetention: (retention) => {
      saveHistoryRetention(retention);
      const nextHistory = pruneHistoryEntries(get().history, retention);
      savePlayHistory(nextHistory);
      set({ historyRetention: retention, history: nextHistory });
    },

    clearHistory: () => {
      savePlayHistory([]);
      set({ history: [] });
    },
  };
});