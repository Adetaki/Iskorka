import { useEffect } from 'react';
import { ShieldAlert, WifiOff, X } from 'lucide-react';
import { THEME_PRESETS, useThemeStore } from '../../store/useThemeStore';

export type NetworkNoticeVariant = 'slow' | 'bypass';

interface NetworkNoticeProps {
  visible: boolean;
  variant?: NetworkNoticeVariant;
  onDismiss: () => void;
}

export function NetworkNotice({
  visible,
  variant = 'slow',
  onDismiss,
}: NetworkNoticeProps) {
  const activeTheme = useThemeStore((s) => s.activeTheme);
  const customPalette = useThemeStore((s) => s.customPalette);

  const palette =
    activeTheme === 'custom'
      ? customPalette
      : THEME_PRESETS.find((t) => t.id === activeTheme)?.palette ?? THEME_PRESETS[0].palette;

  useEffect(() => {
    if (!visible) return;
    const timeoutMs = variant === 'bypass' ? 10000 : 6000;
    const timer = window.setTimeout(() => {
      onDismiss();
    }, timeoutMs);
    return () => window.clearTimeout(timer);
  }, [visible, variant, onDismiss]);

  if (!visible) return null;

  const isBypass = variant === 'bypass';

  return (
    <div className="fixed top-12 inset-x-0 z-50 flex justify-center px-4 pointer-events-none">
      <div
        key={variant}
        style={{
          backgroundColor: `${palette.surface}e6`,
          boxShadow: `0 14px 36px rgba(0, 0, 0, 0.55), 0 0 24px ${palette.accent}24`,
        }}
        className="iskorka-glass pointer-events-auto flex items-center gap-3 max-w-md w-full px-4 py-2.5 rounded-2xl backdrop-blur-xl border border-white/15"
      >
        <div
          style={{
            backgroundColor: `${palette.accent}22`,
            color: palette.accentSecondary,
            borderColor: `${palette.accent}45`,
          }}
          className="w-8 h-8 rounded-xl border flex items-center justify-center shrink-0"
        >
          {isBypass ? <ShieldAlert className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
        </div>

        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold text-white leading-tight">
            {isBypass ? 'Загрузка затянулась (15+ сек)' : 'SoundCloud задерживается с ответом'}
          </div>
          <div className="text-[11px] text-zinc-400 leading-snug mt-0.5">
            {isBypass
              ? 'Проверь обход блокировок (Zapret) или прокси в настройках — возможно, соединение режется.'
              : 'Трек грузится дольше обычного? Возможно трек ещё качается'}
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          title="Скрыть"
          className="p-1.5 rounded-xl text-zinc-400 hover:text-white hover:bg-white/[0.08] transition shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}