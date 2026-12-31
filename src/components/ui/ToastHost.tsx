import { Check, Download, Heart, Info, ListPlus, Sparkles, Timer, X } from './onyx-icons';
import { useToastStore, type ToastIconName } from '../../store/useToastStore';

const ICONS: Record<ToastIconName, React.ComponentType<{ className?: string }>> = {
  check: Check,
  queue: ListPlus,
  heart: Heart,
  download: Download,
  info: Info,
  sparkles: Sparkles,
  timer: Timer,
};

export function ToastHost() {
  const toasts = useToastStore((s) => s.toasts);
  const dismissToast = useToastStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div className="iskorka-toast-host" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => {
        const Icon = ICONS[toast.icon ?? 'sparkles'] ?? Sparkles;
        return (
          <div key={toast.id} className={`iskorka-toast is-${toast.tone}`} role="status">
            <span className="iskorka-toast-icon">
              <Icon className="w-4 h-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="iskorka-toast-message">{toast.message}</div>
              {toast.description && (
                <div className="iskorka-toast-description">{toast.description}</div>
              )}
            </div>
            <button
              type="button"
              className="iskorka-toast-close"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
