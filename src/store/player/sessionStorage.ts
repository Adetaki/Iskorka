import { Track } from '../../types/track';

const SESSION_STORAGE_KEY = 'iskorka_player_session_v1';
const MAX_SAVED_QUEUE = 100;

export interface SavedPlayerSession {
  savedAt: number;
  currentTrack: Track | null;
  queue: Track[];
  currentTime: number;
  volume: number;
  shuffle: boolean;
  repeat: boolean;
  waveMode: boolean;
  playbackRate: number;
}

export function loadSavedPlayerSession(): SavedPlayerSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<SavedPlayerSession>;
    if (!parsed || typeof parsed !== 'object') return null;

    const queue = Array.isArray(parsed.queue)
      ? parsed.queue.filter((t): t is Track => Boolean(t && typeof t.id === 'string'))
      : [];

    const currentTrack =
      parsed.currentTrack && typeof parsed.currentTrack.id === 'string'
        ? parsed.currentTrack
        : null;

    if (!currentTrack && queue.length === 0) return null;

    return {
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
      currentTrack: currentTrack ?? queue[0] ?? null,
      queue,
      currentTime:
        typeof parsed.currentTime === 'number' &&
        isFinite(parsed.currentTime) &&
        parsed.currentTime >= 0
          ? parsed.currentTime
          : 0,
      volume:
        typeof parsed.volume === 'number' &&
        isFinite(parsed.volume) &&
        parsed.volume >= 0 &&
        parsed.volume <= 1
          ? parsed.volume
          : 0.8,
      shuffle: Boolean(parsed.shuffle),
      repeat: Boolean(parsed.repeat),
      waveMode: Boolean(parsed.waveMode),
      playbackRate:
        typeof parsed.playbackRate === 'number' &&
        isFinite(parsed.playbackRate) &&
        parsed.playbackRate >= 0.5 &&
        parsed.playbackRate <= 2
          ? parsed.playbackRate
          : 1,
    };
  } catch {
    return null;
  }
}

export function savePlayerSession(state: {
  currentTrack: Track | null;
  queue: Track[];
  currentTime: number;
  volume: number;
  shuffle: boolean;
  repeat: boolean;
  waveMode: boolean;
  playbackRate: number;
}) {
  try {
    if (!state.currentTrack && state.queue.length === 0) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      return;
    }

    let trimmedQueue = state.queue;
    if (trimmedQueue.length > MAX_SAVED_QUEUE && state.currentTrack) {
      const idx = trimmedQueue.findIndex((t) => t.id === state.currentTrack?.id);
      const start = Math.max(0, (idx === -1 ? 0 : idx) - 20);
      trimmedQueue = trimmedQueue.slice(start, start + MAX_SAVED_QUEUE);
    } else if (trimmedQueue.length > MAX_SAVED_QUEUE) {
      trimmedQueue = trimmedQueue.slice(0, MAX_SAVED_QUEUE);
    }

    const payload: SavedPlayerSession = {
      savedAt: Date.now(),
      currentTrack: state.currentTrack,
      queue: trimmedQueue,
      currentTime: isFinite(state.currentTime) ? Math.max(0, state.currentTime) : 0,
      volume: isFinite(state.volume) ? Math.min(1, Math.max(0, state.volume)) : 0.8,
      shuffle: state.shuffle,
      repeat: state.repeat,
      waveMode: state.waveMode,
      playbackRate:
        isFinite(state.playbackRate) && state.playbackRate >= 0.5 && state.playbackRate <= 2
          ? state.playbackRate
          : 1,
    };

    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // игнорируем ошибки переполнения или недоступности хранилища
  }
}