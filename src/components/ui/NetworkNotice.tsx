import { useEffect } from 'react';
import { ShieldAlert, WifiOff, X } from './onyx-icons';
import { useT } from '../../i18n';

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
  const t = useT();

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
    <div className="network-notice-layer">
      <div key={variant} className="iskorka-glass network-notice">
        <div className="network-notice-icon">
          {isBypass ? <ShieldAlert className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
        </div>

        <div className="min-w-0 flex-1">
          <div className="network-notice-title">
            {isBypass ? t('notice.bypassTitle') : t('notice.slowTitle')}
          </div>
          <div className="network-notice-text">
            {isBypass ? t('notice.bypassText') : t('notice.slowText')}
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          title={t('notice.hide')}
          className="network-notice-close"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
