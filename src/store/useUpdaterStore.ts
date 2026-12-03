import { create } from 'zustand';
import { check, Update } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';
import { getVersion } from '@tauri-apps/api/app';

const AUTO_CHECK_KEY = 'iskorka_auto_check_updates';

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'latest'
  | 'available'
  | 'downloading'
  | 'error';

interface UpdaterState {
  currentVersion: string;
  autoCheck: boolean;
  status: UpdateStatus;
  availableUpdate: Update | null;
  progress: number;
  errorText: string | null;
  initVersion: () => Promise<void>;
  setAutoCheck: (enabled: boolean) => void;
  checkForUpdates: (silent?: boolean) => Promise<void>;
  installUpdate: () => Promise<void>;
}

const getInitialAutoCheck = (): boolean => {
  try {
    const raw = localStorage.getItem(AUTO_CHECK_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
};

export const useUpdaterStore = create<UpdaterState>((set, get) => ({
  currentVersion: '1.1.2',
  autoCheck: getInitialAutoCheck(),
  status: 'idle',
  availableUpdate: null,
  progress: 0,
  errorText: null,

  initVersion: async () => {
    try {
      const ver = await getVersion();
      set({ currentVersion: ver });
    } catch {
      // fallback на дефолтную версию
    }
  },

  setAutoCheck: (enabled) => {
    try {
      localStorage.setItem(AUTO_CHECK_KEY, String(enabled));
    } catch {}
    set({ autoCheck: enabled });
  },

  checkForUpdates: async (silent = false) => {
    if (get().status === 'checking' || get().status === 'downloading') return;

    set({ status: 'checking', errorText: null });
    try {
      const update = await check();
      if (update) {
        set({
          status: 'available',
          availableUpdate: update,
        });
      } else {
        set({
          status: 'latest',
          availableUpdate: null,
        });
      }
    } catch (e: any) {
      if (silent) {
        set({ status: 'idle', errorText: null });
      } else {
        set({
          status: 'error',
          errorText: String(e?.message || e || 'Не удалось проверить обновления'),
        });
      }
    }
  },

  installUpdate: async () => {
    const update = get().availableUpdate;
    if (!update) return;

    set({ status: 'downloading', progress: 0, errorText: null });
    let downloaded = 0;
    let total = 0;

    try {
      await update.downloadAndInstall((event) => {
        switch (event.event) {
          case 'Started':
            total = event.data.contentLength ?? 0;
            break;
          case 'Progress':
            downloaded += event.data.chunkLength;
            if (total > 0) {
              set({ progress: Math.min(100, Math.round((downloaded / total) * 100)) });
            }
            break;
          case 'Finished':
            set({ progress: 100 });
            break;
        }
      });

      await relaunch();
    } catch (e: any) {
      set({
        status: 'error',
        errorText: String(e?.message || e || 'Ошибка при установке обновления'),
      });
    }
  },
}));