import { create } from 'zustand';

export type ToastTone = 'default' | 'success' | 'info' | 'warning';
export type ToastIconName = 'check' | 'queue' | 'heart' | 'download' | 'info' | 'sparkles' | 'timer';

export interface ToastItem {
  id: number;
  message: string;
  description?: string;
  tone: ToastTone;
  icon?: ToastIconName;
}

interface ToastState {
  toasts: ToastItem[];
  pushToast: (
    message: string,
    options?: { description?: string; tone?: ToastTone; icon?: ToastIconName; duration?: number }
  ) => number;
  dismissToast: (id: number) => void;
}

let nextToastId = 1;
const timers = new Map<number, number>();

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  pushToast: (message, options) => {
    const id = nextToastId++;
    const tone = options?.tone ?? 'default';
    const toast: ToastItem = {
      id,
      message,
      description: options?.description,
      tone,
      icon: options?.icon,
    };
    // Держим на экране не больше трёх уведомлений, чтобы не засорять угол.
    set((state) => ({ toasts: [...state.toasts.slice(-2), toast] }));
    const duration = options?.duration ?? 2600;
    const timer = window.setTimeout(() => {
      timers.delete(id);
      set((state) => ({ toasts: state.toasts.filter((item) => item.id !== id) }));
    }, duration);
    timers.set(id, timer);
    return id;
  },
  dismissToast: (id) => {
    const timer = timers.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timers.delete(id);
    }
    set((state) => ({ toasts: state.toasts.filter((item) => item.id !== id) }));
  },
}));

export function pushToast(
  message: string,
  options?: { description?: string; tone?: ToastTone; icon?: ToastIconName; duration?: number }
): number {
  return useToastStore.getState().pushToast(message, options);
}
