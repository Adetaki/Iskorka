export type EqPresetId = 'flat' | 'bass' | 'vocal' | 'electronic' | 'custom';

export const EQ_FREQUENCIES = [60, 230, 910, 3600, 14000] as const;

export const EQ_PRESETS: Record<Exclude<EqPresetId, 'custom'>, number[]> = {
  flat: [0, 0, 0, 0, 0],
  bass: [6.5, 4.0, 0, -1.0, 0.5],
  vocal: [-2.0, 1.0, 4.5, 3.5, 1.0],
  electronic: [5.5, 2.5, -1.0, 2.5, 5.0],
};

const EQ_STORAGE_KEY = 'iskorka_eq_state_v1';

export interface SavedEqState {
  enabled: boolean;
  preset: EqPresetId;
  bands: number[];
}

export function loadSavedEqState(): SavedEqState {
  try {
    const raw = localStorage.getItem(EQ_STORAGE_KEY);
    if (!raw) {
      return { enabled: false, preset: 'flat', bands: [...EQ_PRESETS.flat] };
    }
    const parsed = JSON.parse(raw);
    const bands =
      Array.isArray(parsed?.bands) && parsed.bands.length === EQ_FREQUENCIES.length
        ? parsed.bands.map((v: unknown) => {
            const n = Number(v);
            return Number.isFinite(n) ? Math.max(-12, Math.min(12, n)) : 0;
          })
        : [...EQ_PRESETS.flat];

    return {
      enabled: Boolean(parsed?.enabled),
      preset: (parsed?.preset as EqPresetId) || 'custom',
      bands,
    };
  } catch {
    return { enabled: false, preset: 'flat', bands: [...EQ_PRESETS.flat] };
  }
}

export function saveEqState(state: SavedEqState): void {
  try {
    localStorage.setItem(EQ_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // игнорируем ошибки хранилища
  }
}

class AudioEqualizerEngine {
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private filters: BiquadFilterNode[] = [];
  private analyser: AnalyserNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;
  private boundAudioEl: HTMLAudioElement | null = null;
  private graphReady = false;
  private graphFailed = false;

  private ensureContext(): AudioContext | null {
    if (this.graphFailed) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        this.graphFailed = true;
        return null;
      }
      this.ctx = new AudioCtx();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  ensureConnected(audioEl: HTMLAudioElement): boolean {
    if (this.graphFailed) return false;

    const ctx = this.ensureContext();
    if (!ctx) return false;

    if (this.graphReady && this.boundAudioEl === audioEl) {
      return true;
    }

    if (this.boundAudioEl && this.boundAudioEl !== audioEl) {
      return false;
    }

    try {
      this.sourceNode = ctx.createMediaElementSource(audioEl);
      this.filters = EQ_FREQUENCIES.map((hz) => {
        const filter = ctx.createBiquadFilter();
        filter.type = 'peaking';
        filter.frequency.value = hz;
        filter.Q.value = 1.2;
        filter.gain.value = 0;
        return filter;
      });

      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.smoothingTimeConstant = 0.78;
      this.freqData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

      let prevNode: AudioNode = this.sourceNode;
      for (const filter of this.filters) {
        prevNode.connect(filter);
        prevNode = filter;
      }

      prevNode.connect(this.analyser);
      this.analyser.connect(ctx.destination);

      this.boundAudioEl = audioEl;
      this.graphReady = true;
      return true;
    } catch {
      this.graphFailed = true;
      this.graphReady = false;
      this.filters = [];
      this.analyser = null;
      this.freqData = null;
      return false;
    }
  }

  applyBands(audioEl: HTMLAudioElement, enabled: boolean, bands: number[]): void {
    const connected = this.ensureConnected(audioEl);
    if (!connected || !this.ctx || this.filters.length === 0) return;

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    const now = this.ctx.currentTime;
    this.filters.forEach((filter, idx) => {
      const targetGain = enabled ? Math.max(-12, Math.min(12, bands[idx] ?? 0)) : 0;
      filter.gain.setTargetAtTime(targetGain, now, 0.025);
    });
  }

  sampleSpectrum(barCount = 16): number[] | null {
    if (!this.graphReady || !this.analyser || !this.freqData) return null;
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    this.analyser.getByteFrequencyData(this.freqData);
    const len = this.freqData.length;
    if (len === 0) return null;

    const result: number[] = [];
    const usableBins = Math.max(1, Math.floor(len * 0.75));
    for (let i = 0; i < barCount; i++) {
      const start = Math.floor((i / barCount) * usableBins);
      const end = Math.max(start + 1, Math.floor(((i + 1) / barCount) * usableBins));
      let sum = 0;
      for (let j = start; j < end; j++) {
        sum += this.freqData[j];
      }
      const avg = sum / (end - start) / 255;
      result.push(Math.max(0.12, Math.min(0.98, 0.12 + avg * 0.86)));
    }
    return result;
  }
}

export const equalizerEngine = new AudioEqualizerEngine();