import { create } from 'zustand';

export interface UserProfile {
  nickname: string;
  bio: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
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
  recordTrackStarted: () => void;
  recordTrackCompleted: () => void;
  addListeningSeconds: (seconds: number) => void;
  resetStats: () => void;
}

const PROFILE_STORAGE_KEY = 'iskorka_user_profile_v1';
const STATS_STORAGE_KEY = 'iskorka_listening_stats_v1';

const DEFAULT_PROFILE: UserProfile = {
  nickname: 'Слушатель',
  bio: 'Слушаю музыку. Наслаждаюсь моментом.',
  avatarUrl: null,
  bannerUrl: null,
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

function loadProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    const parsed = JSON.parse(raw);
    return {
      nickname: typeof parsed.nickname === 'string' && parsed.nickname.trim() ? parsed.nickname : DEFAULT_PROFILE.nickname,
      bio: typeof parsed.bio === 'string' ? parsed.bio : DEFAULT_PROFILE.bio,
      avatarUrl: typeof parsed.avatarUrl === 'string' ? parsed.avatarUrl : null,
      bannerUrl: typeof parsed.bannerUrl === 'string' ? parsed.bannerUrl : null,
    };
  } catch {
    return DEFAULT_PROFILE;
  }
}

function saveProfile(profile: UserProfile): void {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // игнорируем переполнение квоты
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

async function compressImageFile(file: File, maxWidth: number, maxHeight: number, quality = 0.84): Promise<string> {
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
    saveProfile(next);
    set({ profile: next });
  },

  setAvatarFromFile: async (file) => {
    const compressed = await compressImageFile(file, 320, 320, 0.86);
    get().updateProfile({ avatarUrl: compressed });
  },

  setBannerFromFile: async (file) => {
    const compressed = await compressImageFile(file, 1440, 560, 0.84);
    get().updateProfile({ bannerUrl: compressed });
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