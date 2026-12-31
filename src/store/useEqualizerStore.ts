import { create } from 'zustand';
import {
  EQ_FREQUENCIES,
  EQ_PRESETS,
  EqPresetId,
  equalizerEngine,
  loadSavedEqState,
  saveEqState,
} from './player/equalizer';
import { getPlayerAudioElement } from './usePlayerStore';

interface EqualizerState {
  enabled: boolean;
  preset: EqPresetId;
  bands: number[];
  /** Предусиление в дБ: компенсирует просадку после буста полос. */
  preamp: number;
  ready: boolean;
  setEnabled: (enabled: boolean) => void;
  selectPreset: (preset: EqPresetId) => void;
  setBand: (index: number, gain: number) => void;
  setPreamp: (db: number) => void;
  reset: () => void;
  apply: () => void;
}

const initial = loadSavedEqState();

export const useEqualizerStore = create<EqualizerState>((set, get) => {
  const persistAndApply = () => {
    const { enabled, preset, bands, preamp } = get();
    saveEqState({ enabled, preset, bands, preamp });
    const ok = (() => {
      try {
        return equalizerEngine.applyBands(getPlayerAudioElement(), enabled, bands, preamp);
      } catch {
        return false;
      }
    })();
    if (ok !== get().ready) set({ ready: ok });
  };

  return {
    enabled: initial.enabled,
    preset: initial.preset,
    bands: [...initial.bands],
    preamp: initial.preamp,
    ready: false,

    setEnabled: (enabled) => {
      set({ enabled });
      persistAndApply();
    },

    selectPreset: (preset) => {
      const bands =
        preset === 'custom'
          ? [...get().bands]
          : [...(EQ_PRESETS[preset as Exclude<EqPresetId, 'custom'>] ?? EQ_PRESETS.flat)];
      set({
        preset,
        bands,
        enabled: preset === 'flat' ? get().enabled : true,
      });
      persistAndApply();
    },

    setBand: (index, gain) => {
      const clamped = Math.max(-12, Math.min(12, Math.round(gain * 2) / 2));
      const bands = get().bands.map((v, i) => (i === index ? clamped : v));
      set({ bands, preset: 'custom', enabled: true });
      persistAndApply();
    },

    setPreamp: (db) => {
      const clamped = Math.max(-12, Math.min(12, Math.round(db * 2) / 2));
      set({ preamp: clamped });
      persistAndApply();
    },

    reset: () => {
      set({ enabled: false, preset: 'flat', bands: [...EQ_PRESETS.flat], preamp: 0 });
      persistAndApply();
    },

    apply: () => {
      persistAndApply();
    },
  };
});

export { EQ_FREQUENCIES, EQ_PRESETS };
export type { EqPresetId };
