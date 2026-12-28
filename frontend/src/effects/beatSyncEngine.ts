import { audioFftBandsWasm } from '@/lib/wasm';

/**
 * Audio-Reactive Beat-Sync Engine (GPU CSS Variables + Live Spectrum Visualizer).
 *
 * - Reads real FFT frequency bins from a Web Audio `AnalyserNode` (`fftSize = 256`, `smoothingTimeConstant = 0.78`)
 *   and feeds them into `audio_fft_bands_wasm` for fast Bass/Mid/Treble/Energy/Pulse analysis.
 * - Updates root GPU-friendly CSS variables (`--ml-beat-bass`, `--ml-beat-mid`, `--ml-beat-treble`,
 *   `--ml-beat-pulse`, `--ml-beat-hue`) and `data-beat-sync="on"` on `document.documentElement`.
 * - Runs `requestAnimationFrame` ONLY while `isPlaying && beatSyncEnabled && !document.hidden`,
 *   throttled smoothly by graphics tier with pre-allocated typed arrays (zero per-frame allocations / zero RAM leaks).
 */

export interface BeatSyncFrame {
  bass: number;
  mid: number;
  treble: number;
  pulse: number;
  hue: number;
  isBeat: boolean;
  timestamp: number;
}

export interface BeatAnalysisState {
  bassAvg: number;
  pulse: number;
  hue: number;
  lastBeatMs: number;
}

export type BeatSyncSubscriber = (bars: Float32Array, frame: BeatSyncFrame) => void;

interface SubscriberEntry {
  cb: BeatSyncSubscriber;
  barCount: number;
  buffer: Float32Array;
}

const ZERO_FRAME: BeatSyncFrame = {
  bass: 0,
  mid: 0,
  treble: 0,
  pulse: 0,
  hue: 0,
  isBeat: false,
  timestamp: 0,
};

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return n <= 0 ? 0 : n >= 1 ? 1 : n;
}

/**
 * Pure deterministic frequency band analyzer & beat peak detector.
 * Exported for unit testing and shared by the live `requestAnimationFrame` loop.
 */
export function analyzeFrequencyBins(
  bins: Uint8Array,
  sampleRate: number,
  fftSize: number,
  state: BeatAnalysisState,
  nowMs: number,
  intensityScale = 1,
): BeatSyncFrame {
  const count = bins.length;
  if (count === 0) {
    return { ...ZERO_FRAME, timestamp: nowMs };
  }

  const safeSr = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 48000;
  const safeFft = Number.isFinite(fftSize) && fftSize >= 32 ? fftSize : 256;
  const binHz = safeSr / safeFft;

  // Bass: 20–150Hz (at 48kHz / 256 FFT, bin width is 187.5Hz, so include bins 0..=max(2, idx150))
  const bassStart = 0;
  const bassEnd = Math.min(count - 1, Math.max(2, Math.round(150 / binHz)));
  // Mid: 150–2000Hz
  const midStart = Math.min(count - 1, bassEnd + 1);
  const midEnd = Math.min(count - 1, Math.max(midStart + 2, Math.round(2000 / binHz)));
  // Treble: 2000–12000Hz
  const trebleStart = Math.min(count - 1, midEnd + 1);
  const trebleEnd = Math.min(count - 1, Math.max(trebleStart + 2, Math.round(12000 / binHz)));

  const avgBand = (start: number, end: number): number => {
    if (start > end) return 0;
    let sum = 0;
    for (let i = start; i <= end; i += 1) {
      sum += bins[i];
    }
    return sum / ((end - start + 1) * 255);
  };

  const rawBass = clamp01(avgBand(bassStart, bassEnd) * 1.15);
  const rawMid = clamp01(avgBand(midStart, midEnd) * 1.25);
  const rawTreble = clamp01(avgBand(trebleStart, trebleEnd) * 1.45);

  // Rolling baseline for adaptive beat peak detection
  const prevAvg = state.bassAvg;
  state.bassAvg = prevAvg === 0 ? rawBass : prevAvg * 0.9 + rawBass * 0.1;

  const beatCooldownPassed = nowMs - state.lastBeatMs >= 140;
  const isBeat =
    beatCooldownPassed &&
    rawBass > 0.14 &&
    rawBass > Math.max(0.16, state.bassAvg * 1.2);

  if (isBeat) {
    state.lastBeatMs = nowMs;
    state.pulse = Math.min(1, Math.max(state.pulse, 0.55 + rawBass * 0.45));
    state.hue = (state.hue + 0.045 + rawBass * 0.03) % 1;
  } else {
    state.pulse = Math.max(rawBass * 0.42, state.pulse * 0.86);
    state.hue = (state.hue + 0.0018 + rawMid * 0.002) % 1;
  }

  const scale = clamp01(intensityScale);
  return {
    bass: clamp01(rawBass * scale),
    mid: clamp01(rawMid * scale),
    treble: clamp01(rawTreble * scale),
    pulse: clamp01(state.pulse * scale),
    hue: clamp01(state.hue),
    isBeat,
    timestamp: nowMs,
  };
}

/**
 * Logarithmically maps FFT bins into `out.length` balanced spectrum bars (0..1).
 */
export function fillSpectrumBars(bins: Uint8Array, out: Float32Array): Float32Array {
  const barCount = out.length;
  const binCount = bins.length;
  if (barCount === 0) return out;
  if (binCount === 0) {
    out.fill(0);
    return out;
  }
  const usableMax = Math.max(barCount, Math.min(binCount, Math.floor(binCount * 0.72)));
  for (let i = 0; i < barCount; i += 1) {
    const t0 = i / barCount;
    const t1 = (i + 1) / barCount;
    const start = Math.floor(Math.pow(t0, 1.35) * usableMax);
    const end = Math.max(start + 1, Math.floor(Math.pow(t1, 1.35) * usableMax));
    let peak = 0;
    let sum = 0;
    let n = 0;
    for (let b = start; b < Math.min(binCount, end); b += 1) {
      const v = bins[b] / 255;
      sum += v;
      if (v > peak) peak = v;
      n += 1;
    }
    const blended = n > 0 ? peak * 0.65 + (sum / n) * 0.35 : 0;
    // Smooth gently with prior bar height for pleasing organic falloff
    const prev = out[i];
    out[i] = blended >= prev ? blended : prev * 0.78 + blended * 0.22;
  }
  return out;
}

function readGraphicsTierFromDom(): number {
  if (typeof document === 'undefined') return 3;
  const raw = document.documentElement.dataset.graphicsTier;
  const parsed = raw ? Number(raw) : 3;
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 5 ? parsed : 3;
}

function minFrameIntervalMsForTier(tier: number): number {
  if (tier <= 1) return 66; // ~15 FPS
  if (tier === 2) return 42; // ~24 FPS
  if (tier === 3) return 33; // ~30 FPS
  if (tier === 4) return 22; // ~45 FPS
  return 16; // 60 FPS
}

function intensityScaleForTier(tier: number): number {
  if (tier <= 1) return 0.45;
  if (tier === 2) return 0.7;
  return 1.0;
}

export class BeatSyncEngine {
  private analyser: AnalyserNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(128));
  private tempBars = new Map<number, Float32Array>();
  private subscribers = new Set<SubscriberEntry>();
  private rafId: number | null = null;
  private isPlaying = false;
  private beatSyncEnabled = true;
  private overrideGraphicsTier: number | null = null;
  private lastTickMs = 0;
  private visibilityBound = false;
  private latestFrame: BeatSyncFrame = { ...ZERO_FRAME };
  private analysisState: BeatAnalysisState = {
    bassAvg: 0,
    pulse: 0,
    hue: 0.58,
    lastBeatMs: 0,
  };

  private readonly handleVisibilityChange = (): void => {
    this.syncLoopState();
  };

  public attachAnalyser(analyser: AnalyserNode | null): void {
    this.analyser = analyser;
    if (analyser) {
      try {
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.78;
      } catch {
        // ignore if analyser is read-only in a mocked environment
      }
      const len = Math.max(32, analyser.frequencyBinCount || 128);
      if (this.freqBins.length !== len) {
        this.freqBins = new Uint8Array(new ArrayBuffer(len));
      }
    }
    this.syncLoopState();
  }

  public setState(isPlaying: boolean, beatSyncEnabled: boolean): void {
    this.isPlaying = Boolean(isPlaying);
    this.beatSyncEnabled = Boolean(beatSyncEnabled);
    this.bindVisibilityListener();
    this.syncLoopState();
  }

  public setGraphicsTier(tier: number | null): void {
    this.overrideGraphicsTier =
      typeof tier === 'number' && Number.isFinite(tier) ? Math.max(1, Math.min(5, tier)) : null;
  }

  public isRunning(): boolean {
    return this.rafId !== null;
  }

  public getLatestFrame(): BeatSyncFrame {
    return this.latestFrame;
  }

  /**
   * Returns current normalized spectrum bars (0..1) for any requested bar count.
   */
  public getSpectrumBars(count = 16): Float32Array {
    const safeCount = Math.max(4, Math.min(64, Math.floor(count)));
    let buf = this.tempBars.get(safeCount);
    if (!buf) {
      buf = new Float32Array(safeCount);
      this.tempBars.set(safeCount, buf);
    }
    if (!this.isPlaying || !this.analyser) {
      buf.fill(0);
      return buf;
    }
    return fillSpectrumBars(this.freqBins, buf);
  }

  /**
   * Subscribes a visualizer component to live spectrum bars & beat frame updates.
   * Note: visualizer subscribers also receive smooth frames while `isPlaying` is true,
   * even if the user disabled background pulsing (`beatSyncEnabled = false`), while root CSS
   * beat-sync vars ONLY pulse when `beatSyncEnabled` is true!
   */
  public subscribe(cb: BeatSyncSubscriber, barCount = 16): () => void {
    const safeCount = Math.max(4, Math.min(64, Math.floor(barCount)));
    const entry: SubscriberEntry = {
      cb,
      barCount: safeCount,
      buffer: new Float32Array(safeCount),
    };
    this.subscribers.add(entry);
    this.bindVisibilityListener();
    this.syncLoopState();

    return () => {
      this.subscribers.delete(entry);
      this.syncLoopState();
    };
  }

  public dispose(): void {
    this.stopLoop();
    this.resetRootCssVars();
    this.subscribers.clear();
    this.tempBars.clear();
    this.analyser = null;
    if (this.visibilityBound && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      this.visibilityBound = false;
    }
  }

  private bindVisibilityListener(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.visibilityBound = true;
  }

  private shouldRunLoop(): boolean {
    if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') return false;
    if (!this.isPlaying) return false;
    if (typeof document !== 'undefined' && document.hidden) return false;
    return this.beatSyncEnabled || this.subscribers.size > 0;
  }

  private syncLoopState(): void {
    if (!this.isPlaying || !this.beatSyncEnabled || (typeof document !== 'undefined' && document.hidden)) {
      this.resetRootCssVars();
    }
    if (this.shouldRunLoop()) {
      if (this.rafId === null) {
        this.lastTickMs = 0;
        this.rafId = requestAnimationFrame(this.tick);
      }
    } else {
      this.stopLoop();
      this.latestFrame = { ...ZERO_FRAME };
      if (this.subscribers.size > 0) {
        for (const sub of this.subscribers) {
          sub.buffer.fill(0);
          sub.cb(sub.buffer, this.latestFrame);
        }
      }
    }
  }

  private stopLoop(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
  }

  private readonly tick = (nowMs: number): void => {
    if (!this.shouldRunLoop()) {
      this.rafId = null;
      this.resetRootCssVars();
      return;
    }

    const tier = this.overrideGraphicsTier ?? readGraphicsTierFromDom();
    const minInterval = minFrameIntervalMsForTier(tier);
    if (this.lastTickMs !== 0 && nowMs - this.lastTickMs < minInterval) {
      this.rafId = requestAnimationFrame(this.tick);
      return;
    }
    this.lastTickMs = nowMs;

    if (this.analyser) {
      try {
        this.analyser.getByteFrequencyData(this.freqBins);
      } catch {
        this.freqBins.fill(0);
      }
    } else {
      this.freqBins.fill(0);
    }

    const sampleRate = this.analyser?.context?.sampleRate ?? 48000;
    const fftSize = this.analyser?.fftSize ?? 256;
    const wasmBands = audioFftBandsWasm(this.freqBins);
    const frame = analyzeFrequencyBins(
      this.freqBins,
      sampleRate,
      fftSize,
      this.analysisState,
      nowMs,
      intensityScaleForTier(tier),
    );
    // Blend WASM FFT pulse energy for crisper reactive beat hits
    const tierScale = intensityScaleForTier(tier);
    if (wasmBands.pulse > frame.pulse) {
      frame.pulse = Math.min(1, wasmBands.pulse * tierScale);
    }
    this.latestFrame = frame;

    if (this.beatSyncEnabled) {
      this.applyRootCssVars(frame);
    } else {
      this.resetRootCssVars();
    }

    for (const sub of this.subscribers) {
      fillSpectrumBars(this.freqBins, sub.buffer);
      sub.cb(sub.buffer, frame);
    }

    this.rafId = requestAnimationFrame(this.tick);
  };

  private applyRootCssVars(frame: BeatSyncFrame): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (root.getAttribute('data-beat-sync') !== 'on') {
      root.setAttribute('data-beat-sync', 'on');
    }
    const style = root.style;
    style.setProperty('--ml-beat-bass', frame.bass.toFixed(3));
    style.setProperty('--ml-beat-mid', frame.mid.toFixed(3));
    style.setProperty('--ml-beat-treble', frame.treble.toFixed(3));
    style.setProperty('--ml-beat-pulse', frame.pulse.toFixed(3));
    style.setProperty('--ml-beat-hue', frame.hue.toFixed(3));
  }

  private resetRootCssVars(): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (root.getAttribute('data-beat-sync') === 'on') {
      root.setAttribute('data-beat-sync', 'off');
    }
    const style = root.style;
    style.setProperty('--ml-beat-bass', '0');
    style.setProperty('--ml-beat-mid', '0');
    style.setProperty('--ml-beat-treble', '0');
    style.setProperty('--ml-beat-pulse', '0');
    style.setProperty('--ml-beat-hue', '0');
  }
}

export const beatSyncEngine = new BeatSyncEngine();
