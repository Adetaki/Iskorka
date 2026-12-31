import { useEffect, useRef, useState } from 'react';
import { RotateCcw, SlidersHorizontal, X } from '../ui/onyx-icons';
import {
  EQ_FREQUENCIES,
  useEqualizerStore,
  type EqPresetId,
} from '../../store/useEqualizerStore';
import { equalizerEngine } from '../../store/player/equalizer';
import { useT } from '../../i18n';

interface EqualizerPanelProps {
  onClose: () => void;
}

const PRESET_IDS: Exclude<EqPresetId, 'custom'>[] = ['flat', 'bass', 'vocal', 'electronic'];

function formatHz(hz: number): string {
  return hz >= 1000 ? `${Math.round(hz / 1000)}k` : String(hz);
}

function formatGain(db: number): string {
  const rounded = Math.round(db * 2) / 2;
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)}`;
}

export function EqualizerPanel({ onClose }: EqualizerPanelProps) {
  const t = useT();
  const enabled = useEqualizerStore((s) => s.enabled);
  const preset = useEqualizerStore((s) => s.preset);
  const bands = useEqualizerStore((s) => s.bands);
  const preamp = useEqualizerStore((s) => s.preamp);
  const setEnabled = useEqualizerStore((s) => s.setEnabled);
  const selectPreset = useEqualizerStore((s) => s.selectPreset);
  const setBand = useEqualizerStore((s) => s.setBand);
  const setPreamp = useEqualizerStore((s) => s.setPreamp);
  const reset = useEqualizerStore((s) => s.reset);
  const apply = useEqualizerStore((s) => s.apply);
  const panelRef = useRef<HTMLDivElement>(null);
  const [engineReady, setEngineReady] = useState(false);

  useEffect(() => {
    apply();
  }, [apply]);

  // Пока эквалайзер включён, следим за фактическим состоянием аудио-графа:
  // он подключается после запуска воспроизведения (жест пользователя).
  useEffect(() => {
    if (!enabled) {
      setEngineReady(false);
      return;
    }
    const check = () => setEngineReady(equalizerEngine.isReady());
    check();
    const timer = window.setInterval(check, 600);
    return () => window.clearInterval(timer);
  }, [enabled]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div ref={panelRef} className="eq-panel" role="dialog" aria-label={t('eq.title')}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-purple-500/15 border border-purple-400/30 flex items-center justify-center text-purple-300 shrink-0">
            <SlidersHorizontal className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-widest text-purple-300/80">
              {t('player.equalizer')}
            </div>
            <h3 className="text-sm font-bold text-white truncate">{t('eq.title')}</h3>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label={t('eq.enable')}
            onClick={() => setEnabled(!enabled)}
            className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition ${
              enabled
                ? 'bg-purple-600 border-purple-400/50 text-white shadow-[0_0_16px_rgba(0,0,0,0.4)]'
                : 'bg-white/[0.04] border-white/10 text-zinc-400 hover:text-white'
            }`}
          >
            {enabled ? t('common.on') : t('common.off')}
          </button>
          <button
            type="button"
            onClick={onClose}
            title={t('common.close')}
            className="p-1.5 rounded-xl text-zinc-400 hover:text-white hover:bg-white/[0.08] transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 mt-3">
        {PRESET_IDS.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => selectPreset(id)}
            className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition ${
              preset === id
                ? 'bg-purple-500/25 border-purple-400/50 text-purple-100'
                : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:text-white'
            }`}
          >
            {t(`eq.${id}`)}
          </button>
        ))}
        {preset === 'custom' && (
          <span className="px-3 py-1 rounded-full text-[11px] font-semibold border bg-purple-500/25 border-purple-400/50 text-purple-100">
            {t('eq.custom')}
          </span>
        )}
      </div>

      {enabled && (
        <div
          className={`flex items-center gap-2 text-[11px] font-medium mt-2.5 ${
            engineReady ? 'text-emerald-300' : 'text-zinc-400'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              engineReady ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-500'
            }`}
            aria-hidden
          />
          {engineReady ? t('eq.active') : t('eq.waiting')}
        </div>
      )}

      <div className="flex items-center gap-3 mt-3 mb-1">
        <span className="w-11 text-right text-[10px] font-mono text-zinc-500 shrink-0">
          {t('eq.preamp')}
        </span>
        <input
          type="range"
          min={-12}
          max={12}
          step={0.5}
          value={preamp}
          onChange={(e) => setPreamp(Number(e.target.value))}
          aria-label={t('eq.preamp')}
          className="eq-slider flex-1"
        />
        <span className="w-14 text-right text-[10px] font-mono text-zinc-300 tabular-nums shrink-0">
          {formatGain(preamp)} <small className="text-zinc-500">{t('eq.db')}</small>
        </span>
      </div>

      <div className="space-y-1.5 mt-2">
        {EQ_FREQUENCIES.map((hz, idx) => (
          <div key={hz} className="flex items-center gap-3">
            <span className="w-11 text-right text-[10px] font-mono text-zinc-500 shrink-0">
              {formatHz(hz)} {t('eq.hz')}
            </span>
            <input
              type="range"
              min={-12}
              max={12}
              step={0.5}
              value={bands[idx] ?? 0}
              onChange={(e) => setBand(idx, Number(e.target.value))}
              aria-label={`${hz} ${t('eq.hz')}`}
              className="eq-slider flex-1"
            />
            <span className="w-14 text-right text-[10px] font-mono text-zinc-300 tabular-nums shrink-0">
              {formatGain(bands[idx] ?? 0)} <small className="text-zinc-500">{t('eq.db')}</small>
            </span>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-white/[0.07]">
        <p className="text-[10px] text-zinc-500 leading-snug">{t('eq.hint')}</p>
        <button
          type="button"
          onClick={reset}
          className="px-2.5 py-1 rounded-full bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-[11px] font-semibold text-zinc-300 flex items-center gap-1 transition shrink-0"
        >
          <RotateCcw className="w-3 h-3" />
          {t('common.reset')}
        </button>
      </div>
    </div>
  );
}
