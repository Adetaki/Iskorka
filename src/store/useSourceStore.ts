import { create } from 'zustand';

export type MusicSource = 'mixed' | 'soundcloud' | 'youtube' | 'yandex';

export const MUSIC_SOURCES: MusicSource[] = ['mixed', 'soundcloud', 'youtube', 'yandex'];

const STORAGE_KEY = 'iskorka_music_source_v1';
const YM_TOKEN_KEY = 'iskorka_ym_token_v1';

function loadSource(): MusicSource {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === 'soundcloud' || raw === 'youtube' || raw === 'yandex' || raw === 'mixed') {
      return raw;
    }
  } catch {
    // хранилище недоступно
  }
  return 'mixed';
}

function loadYmToken(): string {
  try {
    return localStorage.getItem(YM_TOKEN_KEY) ?? '';
  } catch {
    return '';
  }
}

interface SourceState {
  source: MusicSource;
  /** OAuth-токен Яндекс Музыки (необязателен: без него доступны превью). */
  ymToken: string;
  setSource: (source: MusicSource) => void;
  setYmToken: (token: string) => void;
}

export const useSourceStore = create<SourceState>((set) => ({
  source: loadSource(),
  ymToken: loadYmToken(),
  setSource: (source) => {
    try {
      localStorage.setItem(STORAGE_KEY, source);
    } catch {
      // игнорируем ошибки хранилища
    }
    set({ source });
  },
  setYmToken: (ymToken) => {
    try {
      localStorage.setItem(YM_TOKEN_KEY, ymToken);
    } catch {
      // игнорируем ошибки хранилища
    }
    set({ ymToken });
  },
}));
