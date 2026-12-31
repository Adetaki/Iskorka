export type EqPresetId = 'flat' | 'bass' | 'vocal' | 'electronic' | 'custom';

// 10 полос, как в референсе: от суб-баса до «воздуха».
export const EQ_FREQUENCIES = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export const EQ_PRESETS: Record<Exclude<EqPresetId, 'custom'>, number[]> = {
  flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  bass: [7.5, 6.5, 5.0, 3.5, 1.5, 0, -0.5, -1, 0.5, 1],
  vocal: [-3, -2, -1, 1, 3, 4.5, 4, 3, 1.5, 0],
  electronic: [5.5, 4.5, 3, 1.5, 0, -1, 1, 2.5, 4.5, 5],
};

const EQ_STORAGE_KEY = 'iskorka_eq_state_v1';

export interface SavedEqState {
  enabled: boolean;
  preset: EqPresetId;
  bands: number[];
  /** Предусиление в дБ (-12..+12). */
  preamp: number;
}

function clampGain(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(-12, Math.min(12, n)) : 0;
}

/**
 * Старые сохранения содержали 5 полос. Раскладываем их по 10 полосам
 * линейной интерполяцией, чтобы эквалайзер не сбрасывался после обновления.
 */
function migrateBands(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [...EQ_PRESETS.flat];
  const values = raw.map(clampGain);
  if (values.length === EQ_FREQUENCIES.length) return values;
  if (values.length >= 2) {
    const result: number[] = [];
    for (let i = 0; i < EQ_FREQUENCIES.length; i++) {
      const pos = (i / (EQ_FREQUENCIES.length - 1)) * (values.length - 1);
      const lo = Math.floor(pos);
      const hi = Math.min(values.length - 1, lo + 1);
      const mix = pos - lo;
      result.push(values[lo] * (1 - mix) + values[hi] * mix);
    }
    return result.map((v) => Math.round(v * 2) / 2);
  }
  return [...EQ_PRESETS.flat];
}

export function loadSavedEqState(): SavedEqState {
  try {
    const raw = localStorage.getItem(EQ_STORAGE_KEY);
    if (!raw) {
      return { enabled: false, preset: 'flat', bands: [...EQ_PRESETS.flat], preamp: 0 };
    }
    const parsed = JSON.parse(raw);
    const bands = migrateBands(parsed?.bands);
    const preset = (parsed?.preset as EqPresetId) || 'custom';
    return {
      enabled: Boolean(parsed?.enabled) && bands.some((v: number) => v !== 0),
      preset,
      bands,
      preamp: clampGain(parsed?.preamp),
    };
  } catch {
    return { enabled: false, preset: 'flat', bands: [...EQ_PRESETS.flat], preamp: 0 };
  }
}

export function saveEqState(state: SavedEqState): void {
  try {
    localStorage.setItem(EQ_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // игнорируем ошибки хранилища
  }
}

interface PendingApply {
  audioEl: HTMLAudioElement;
  bands: number[];
  preamp: number;
}

class AudioEqualizerEngine {
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private preampNode: GainNode | null = null;
  private preampDb = 0;
  private filters: BiquadFilterNode[] = [];
  private analyser: AnalyserNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;
  private boundAudioEl: HTMLAudioElement | null = null;
  private graphReady = false;
  private graphFailed = false;
  private chainConnected = false;
  private resumeHooked = false;
  private pending: PendingApply | null = null;

  /**
   * Создаёт (при необходимости) AudioContext и пытается его разбудить.
   * Пока контекст заблокирован автоплеем, звук НЕ заводится в WebAudio-граф:
   * иначе MediaElementSource перенаправил бы вывод в suspended-контекст
   * и трек играл бы в тишину.
   */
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
      void this.ctx
        .resume()
        .then(() => {
          if (this.ctx?.state === 'running' && this.pending) {
            const { audioEl, bands, preamp } = this.pending;
            this.pending = null;
            this.applyBands(audioEl, true, bands, preamp);
          }
        })
        .catch(() => {});
    }
    return this.ctx;
  }

  /** После жеста play контекст можно разбудить, и эквалайзер подключится сам. */
  private hookResume(audioEl: HTMLAudioElement): void {
    if (this.resumeHooked) return;
    this.resumeHooked = true;
    audioEl.addEventListener('play', () => {
      const ctx = this.ctx;
      if (!ctx) return;
      const retry = () => {
        if (!this.pending || this.ctx?.state !== 'running') return;
        const { audioEl: el, bands, preamp } = this.pending;
        this.pending = null;
        this.applyBands(el, true, bands, preamp);
      };
      if (ctx.state === 'suspended') {
        void ctx.resume().then(retry).catch(() => {});
      } else {
        retry();
      }
    });
  }

  private ensureConnected(audioEl: HTMLAudioElement): boolean {
    if (this.graphFailed) return false;

    const ctx = this.ensureContext();
    if (!ctx) return false;

    // Контекст ещё под автоплей-блокировкой: график не создаём.
    if (ctx.state !== 'running' && !this.graphReady) {
      this.pending = {
        audioEl,
        bands: this.pending?.bands ?? [],
        preamp: this.pending?.preamp ?? 0,
      };
      this.hookResume(audioEl);
      return false;
    }

    if (this.graphReady && this.boundAudioEl === audioEl) {
      return true;
    }

    if (this.boundAudioEl && this.boundAudioEl !== audioEl) {
      return false;
    }

    try {
      this.sourceNode = ctx.createMediaElementSource(audioEl);
      this.preampNode = ctx.createGain();
      this.preampNode.gain.value = Math.pow(10, this.preampDb / 20);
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

      this.boundAudioEl = audioEl;
      this.graphReady = true;
      toPromiseSafe(ctx.resume());
      this.connectFilterChain();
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

  /**
   * (Пер)соединяет source → фильтры → анализатор → destination.
   * Только когда граф уже собран; повторные вызовы не пересобирают цепочку.
   */
  private connectFilterChain(): void {
    if (
      !this.ctx ||
      !this.sourceNode ||
      !this.preampNode ||
      !this.analyser ||
      this.filters.length === 0
    ) {
      return;
    }
    if (this.chainConnected) return;

    this.sourceNode.disconnect();
    this.preampNode.disconnect();
    this.filters.forEach((f) => f.disconnect());
    this.analyser.disconnect();

    let prevNode: AudioNode = this.sourceNode;
    prevNode.connect(this.preampNode);
    prevNode = this.preampNode;
    for (const filter of this.filters) {
      prevNode.connect(filter);
      prevNode = filter;
    }
    prevNode.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
    this.chainConnected = true;
  }

  /** Отключает цепочку фильтров: звук снова идёт напрямую из аудиоэлемента. */
  detach(audioEl: HTMLAudioElement): boolean {
    if (!this.graphReady || !this.boundAudioEl || this.boundAudioEl !== audioEl) return false;
    if (!this.ctx || !this.sourceNode) return false;
    this.preampNode?.disconnect();
    this.filters.forEach((f) => f.disconnect());
    this.sourceNode.disconnect();
    this.analyser?.disconnect();
    this.sourceNode.connect(this.ctx.destination);
    this.chainConnected = false;
    return true;
  }

  /** Применяет полосы и предусиление. Возвращает true, если цепочка реально активна. */
  applyBands(
    audioEl: HTMLAudioElement,
    enabled: boolean,
    bands: number[],
    preampDb = 0
  ): boolean {
    if (!enabled) {
      this.pending = null;
      this.detach(audioEl);
      return false;
    }

    this.preampDb = Math.max(-12, Math.min(12, Number.isFinite(preampDb) ? preampDb : 0));
    this.hookResume(audioEl);

    const connected = this.ensureConnected(audioEl);
    if (!connected || !this.ctx || this.filters.length === 0) {
      if (this.pending) {
        this.pending.bands = bands;
        this.pending.preamp = this.preampDb;
      }
      return false;
    }

    this.connectFilterChain();

    const now = this.ctx.currentTime;
    this.preampNode?.gain.setTargetAtTime(
      Math.pow(10, this.preampDb / 20),
      now,
      0.025
    );
    this.filters.forEach((filter, idx) => {
      const targetGain = Math.max(-12, Math.min(12, bands[idx] ?? 0));
      filter.gain.setTargetAtTime(targetGain, now, 0.025);
    });
    return this.chainConnected;
  }

  isReady(): boolean {
    return this.graphReady && this.chainConnected && this.ctx?.state === 'running';
  }

  sampleSpectrum(barCount = 16): number[] | null {
    if (!this.graphReady || !this.chainConnected || !this.analyser || !this.freqData) {
      return null;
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

function toPromiseSafe(value: Promise<void>): void {
  void value.catch(() => {});
}

export const equalizerEngine = new AudioEqualizerEngine();
