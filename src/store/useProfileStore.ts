import { create } from 'zustand';

export type AvatarShape = 'rounded' | 'circle';

export interface UserProfile {
  nickname: string;
  bio: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  /** Отдельный фон всей страницы профиля (может быть GIF). */
  backgroundUrl: string | null;
  avatarShape: AvatarShape;
  bannerHeight: number;
  bannerBlur: number;
  backgroundDim: number;
}

export interface ListeningStats {
  totalSecondsListened: number;
  tracksStarted: number;
  tracksCompleted: number;
  activeDays: string[]; // 'YYYY-MM-DD'
}

interface ProfileState {
  profile: UserProfile;
  stats: ListeningStats;

  updateProfile: (patch: Partial<UserProfile>) => void;
  setAvatarFromFile: (file: File) => Promise<void>;
  setBannerFromFile: (file: File) => Promise<void>;
  setBackgroundFromFile: (file: File) => Promise<void>;
  recordTrackStarted: () => void;
  recordTrackCompleted: () => void;
  addListeningSeconds: (seconds: number) => void;
  resetStats: () => void;
}

const PROFILE_STORAGE_KEY = 'iskorka_user_profile_v1';
const STATS_STORAGE_KEY = 'iskorka_listening_stats_v1';

const MAX_AVATAR_BYTES = 3 * 1024 * 1024;
const MAX_BANNER_BYTES = 6 * 1024 * 1024;
const MAX_BACKGROUND_BYTES = 8 * 1024 * 1024;

const DEFAULT_PROFILE: UserProfile = {
  nickname: 'Слушатель',
  bio: 'Слушаю музыку. Наслаждаюсь моментом.',
  avatarUrl: null,
  bannerUrl: null,
  backgroundUrl: null,
  avatarShape: 'rounded',
  bannerHeight: 224,
  bannerBlur: 0,
  backgroundDim: 0.55,
};

const DEFAULT_STATS: ListeningStats = {
  totalSecondsListened: 0,
  tracksStarted: 0,
  tracksCompleted: 0,
  activeDays: [],
};

function todayKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function loadProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE };
    const parsed = JSON.parse(raw);
    return {
      nickname:
        typeof parsed.nickname === 'string' && parsed.nickname.trim()
          ? parsed.nickname
          : DEFAULT_PROFILE.nickname,
      bio: typeof parsed.bio === 'string' ? parsed.bio : DEFAULT_PROFILE.bio,
      avatarUrl: typeof parsed.avatarUrl === 'string' ? parsed.avatarUrl : null,
      bannerUrl: typeof parsed.bannerUrl === 'string' ? parsed.bannerUrl : null,
      backgroundUrl:
        typeof parsed.backgroundUrl === 'string' ? parsed.backgroundUrl : null,
      avatarShape: parsed.avatarShape === 'circle' ? 'circle' : 'rounded',
      bannerHeight: clampNumber(parsed.bannerHeight, 140, 360, DEFAULT_PROFILE.bannerHeight),
      bannerBlur: clampNumber(parsed.bannerBlur, 0, 24, DEFAULT_PROFILE.bannerBlur),
      backgroundDim: clampNumber(parsed.backgroundDim, 0, 0.95, DEFAULT_PROFILE.backgroundDim),
    };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

function saveProfile(profile: UserProfile): boolean {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    return true;
  } catch {
    // переполнение квоты — сообщаем наверх, чтобы UI показал ошибку
    return false;
  }
}

function loadStats(): ListeningStats {
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return DEFAULT_STATS;
    const parsed = JSON.parse(raw);
    return {
      totalSecondsListened:
        typeof parsed.totalSecondsListened === 'number' && Number.isFinite(parsed.totalSecondsListened)
          ? Math.max(0, parsed.totalSecondsListened)
          : 0,
      tracksStarted:
        typeof parsed.tracksStarted === 'number' && Number.isFinite(parsed.tracksStarted)
          ? Math.max(0, Math.floor(parsed.tracksStarted))
          : 0,
      tracksCompleted:
        typeof parsed.tracksCompleted === 'number' && Number.isFinite(parsed.tracksCompleted)
          ? Math.max(0, Math.floor(parsed.tracksCompleted))
          : 0,
      activeDays: Array.isArray(parsed.activeDays)
        ? parsed.activeDays.filter((x: unknown): x is string => typeof x === 'string').slice(-365)
        : [],
    };
  } catch {
    return DEFAULT_STATS;
  }
}

function saveStats(stats: ListeningStats): void {
  try {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // игнорируем ошибки хранилища
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Ошибка чтения файла'));
    reader.readAsDataURL(file);
  });
}

async function compressImageFile(
  file: File,
  maxWidth: number,
  maxHeight: number,
  quality = 0.84
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        const ratio = Math.min(1, maxWidth / width, maxHeight / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/webp', quality);
        resolve(dataUrl.startsWith('data:image/webp') ? dataUrl : canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Не удалось загрузить изображение'));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error('Ошибка чтения файла'));
    reader.readAsDataURL(file);
  });
}

function isAnimatedImage(file: File): boolean {
  const type = (file.type || '').toLowerCase();
  return type === 'image/gif' || type === 'image/apng';
}

/**
 * Анимированные картинки (GIF/APNG) нельзя прогонять через canvas — теряется
 * анимация. Поэтому сохраняем их как есть, но ограничиваем размер файла,
 * чтобы не выбить квоту localStorage.
 */
async function prepareImageFile(
  file: File,
  maxWidth: number,
  maxHeight: number,
  quality: number,
  maxBytes: number
): Promise<string> {
  if (isAnimatedImage(file)) {
    if (file.size > maxBytes) {
      throw new Error(
        `Файл слишком большой (${(file.size / 1024 / 1024).toFixed(1)} МБ). Максимум — ${(maxBytes / 1024 / 1024).toFixed(0)} МБ.`
      );
    }
    return readFileAsDataUrl(file);
  }
  return compressImageFile(file, maxWidth, maxHeight, quality);
}

let lastStatsPersistTs = 0;

export const useProfileStore = create<ProfileState>((set, get) => ({
  profile: loadProfile(),
  stats: loadStats(),

  updateProfile: (patch) => {
    const next: UserProfile = {
      ...get().profile,
      ...patch,
    };
    if (!next.nickname.trim()) {
      next.nickname = DEFAULT_PROFILE.nickname;
    }
    next.bannerHeight = clampNumber(next.bannerHeight, 140, 360, DEFAULT_PROFILE.bannerHeight);
    next.bannerBlur = clampNumber(next.bannerBlur, 0, 24, DEFAULT_PROFILE.bannerBlur);
    next.backgroundDim = clampNumber(next.backgroundDim, 0, 0.95, DEFAULT_PROFILE.backgroundDim);

    if (!saveProfile(next)) {
      // не удалось сохранить (обычно переполнение квоты) — откатываемся,
      // чтобы интерфейс не показывал картинку, которая исчезнет после перезапуска
      throw new Error('Недостаточно места для сохранения изображения. Попробуй файл поменьше.');
    }
    set({ profile: next });
  },

  setAvatarFromFile: async (file) => {
    const data = await prepareImageFile(file, 360, 360, 0.86, MAX_AVATAR_BYTES);
    get().updateProfile({ avatarUrl: data });
  },

  setBannerFromFile: async (file) => {
    const data = await prepareImageFile(file, 1600, 640, 0.84, MAX_BANNER_BYTES);
    get().updateProfile({ bannerUrl: data });
  },

  setBackgroundFromFile: async (file) => {
    const data = await prepareImageFile(file, 1920, 1080, 0.8, MAX_BACKGROUND_BYTES);
    get().updateProfile({ backgroundUrl: data });
  },

  recordTrackStarted: () => {
    const today = todayKey();
    const prev = get().stats;
    const nextDays = prev.activeDays.includes(today)
      ? prev.activeDays
      : [...prev.activeDays, today].slice(-365);

    const next: ListeningStats = {
      ...prev,
      tracksStarted: prev.tracksStarted + 1,
      activeDays: nextDays,
    };
    saveStats(next);
    set({ stats: next });
  },

  recordTrackCompleted: () => {
    const prev = get().stats;
    const next: ListeningStats = {
      ...prev,
      tracksCompleted: prev.tracksCompleted + 1,
    };
    saveStats(next);
    set({ stats: next });
  },

  addListeningSeconds: (seconds) => {
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 10) return;
    const prev = get().stats;
    const next: ListeningStats = {
      ...prev,
      totalSecondsListened: prev.totalSecondsListened + seconds,
    };
    set({ stats: next });

    const now = Date.now();
    if (now - lastStatsPersistTs >= 5000) {
      lastStatsPersistTs = now;
      saveStats(next);
    }
  },

  resetStats: () => {
    saveStats(DEFAULT_STATS);
    set({ stats: DEFAULT_STATS });
  },
}));
