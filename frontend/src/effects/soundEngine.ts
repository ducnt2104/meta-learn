import { SOUND_PACKS_CATALOG, getSoundPackById } from '../catalog';
import { getCachedPhase2ItemById, isPhase2ItemId } from '../catalog/phase2ExpansionLoader';
import type { SoundEventType, SoundPackConfig } from '../catalog/types';
import { getWasmSync } from '../lib/wasmRuntime';

type WebkitWindow = Window &
  typeof globalThis & {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let masterMuted = false;
let masterVolume = 0.45;
let activePackId: string = SOUND_PACKS_CATALOG[0]?.id ?? 'sound_phim_co_blue';
let unlockBound = false;

function getOrCreateContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as WebkitWindow;
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!audioCtx) audioCtx = new Ctor();
    if (audioCtx.state === 'suspended') void audioCtx.resume().catch(() => {});
    return audioCtx;
  } catch {
    return null;
  }
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
  try {
    const length = Math.max(1, Math.floor(ctx.sampleRate * 0.25));
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    buf.getChannelData(0).set(getWasmSync().audio_generate_noise_bed_f32('pink', length, ctx.sampleRate, 7n));
    noiseBuffer = buf;
    return buf;
  } catch {
    return null;
  }
}

export function ensureAudioUnlocked(): void {
  if (typeof window === 'undefined' || unlockBound) return;
  unlockBound = true;
  const unlock = () => {
    const ctx = getOrCreateContext();
    if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => {});
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('keydown', unlock, true);
    window.removeEventListener('touchstart', unlock, true);
  };
  window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
  window.addEventListener('keydown', unlock, { capture: true, passive: true });
  window.addEventListener('touchstart', unlock, { capture: true, passive: true });
}

export function setSoundMuted(muted: boolean): void {
  masterMuted = Boolean(muted);
}

export function isSoundMuted(): boolean {
  return masterMuted;
}

export function setSoundMasterVolume(volume: number): void {
  masterVolume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.45));
}

export function getSoundMasterVolume(): number {
  return masterVolume;
}

export function setActiveSoundPack(packId?: string | null): void {
  if (packId && (getSoundPackById(packId) || isPhase2ItemId(packId))) {
    activePackId = packId;
  } else if (SOUND_PACKS_CATALOG[0]) {
    activePackId = SOUND_PACKS_CATALOG[0].id;
  }
}

export function getActiveSoundPack(): string {
  return activePackId;
}

export function buildPhase2SoundRecipe(packId: string): SoundPackConfig {
  const base = SOUND_PACKS_CATALOG[0].config;
  const cached = getCachedPhase2ItemById(packId);
  const compiled = JSON.parse(
    getWasmSync().audio_phase2_sound_recipe_json(
      packId,
      cached?.wave || '',
      cached?.base_freq ?? 0
    )
  ) as Partial<SoundPackConfig>;
  return { ...base, ...compiled };
}

interface CompiledSfxTone {
  freq: number;
  end_freq?: number | null;
  wave: OscillatorType;
  offset_sec: number;
  attack_sec: number;
  decay_sec: number;
  gain: number;
  filter_freq: number;
  filter_q: number;
  filter_type?: BiquadFilterType;
}

interface CompiledSfxNoise {
  offset_sec: number;
  duration_sec: number;
  gain: number;
  center_freq: number;
  q: number;
}

interface CompiledSfxEvent {
  tones: CompiledSfxTone[];
  noises: CompiledSfxNoise[];
}

function scheduleCompiledSfx(ctx: AudioContext, compiled: CompiledSfxEvent): void {
  const now = ctx.currentTime + 0.004;
  for (const t of compiled.tones) {
    const start = now + Math.max(0, t.offset_sec);
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    osc.type = t.wave || 'sine';
    osc.frequency.setValueAtTime(Math.max(40, t.freq), start);
    if (typeof t.end_freq === 'number' && t.end_freq > 0 && t.end_freq !== t.freq) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(40, t.end_freq),
        start + Math.max(0.015, t.decay_sec * 0.85),
      );
    }
    filter.type = t.filter_type ?? 'lowpass';
    filter.frequency.setValueAtTime(Math.min(18000, Math.max(120, t.filter_freq)), start);
    filter.Q.setValueAtTime(Math.max(0.4, Math.min(12, t.filter_q)), start);
    const safeGain = Math.max(0.0005, Math.min(0.6, t.gain));
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.linearRampToValueAtTime(safeGain, start + Math.max(0.002, t.attack_sec));
    amp.gain.exponentialRampToValueAtTime(
      0.0001,
      start + Math.max(0.02, t.attack_sec + t.decay_sec),
    );
    osc.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + t.attack_sec + t.decay_sec + 0.03);
  }

  if (compiled.noises.length === 0) return;
  const buf = getNoiseBuffer(ctx);
  if (!buf) return;
  for (const n of compiled.noises) {
    if (n.gain <= 0.001) continue;
    const start = now + Math.max(0, n.offset_sec);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(Math.min(14000, Math.max(200, n.center_freq)), start);
    filter.Q.setValueAtTime(n.q || 2, start);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.linearRampToValueAtTime(Math.min(0.4, n.gain), start + 0.003);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + Math.max(0.015, n.duration_sec));
    src.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    src.start(start);
    src.stop(start + n.duration_sec + 0.02);
  }
}

export type SfxEventName =
  | SoundEventType
  | 'correct'
  | 'wrong'
  | 'quest'
  | 'gift'
  | 'levelup';

export function playSound(event: SoundEventType, packId?: string, volume?: number): void {
  playSfx(event, { packId, volume });
}

export function playSfx(
  event: SfxEventName,
  opts?: { packId?: string; volume?: number },
): void {
  if (masterMuted) return;
  const effectiveVolume = Math.max(
    0,
    Math.min(1, (opts?.volume !== undefined ? opts.volume : 1) * masterVolume),
  );
  if (effectiveVolume <= 0.002) return;
  const ctx = getOrCreateContext();
  if (!ctx) return;
  try {
    const compiled = JSON.parse(
      getWasmSync().audio_compile_sfx_event_json(opts?.packId ?? activePackId, event, effectiveVolume),
    ) as CompiledSfxEvent;
    scheduleCompiledSfx(ctx, compiled);
  } catch {
    // Ignore restricted headless audio errors
  }
}

export function previewSoundPack(packId: string, volume = 0.9): void {
  if (typeof window !== 'undefined' && packId && !getSoundPackById(packId) && isPhase2ItemId(packId)) {
    const recipe = buildPhase2SoundRecipe(packId);
    previewCustomSynthVoice(recipe.wave, recipe.baseFreq, volume);
    return;
  }
  const prevMuted = masterMuted;
  masterMuted = false;
  try {
    playSound('click', packId, volume);
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        if (!prevMuted) playSound('coin', packId, volume * 0.9);
      }, 150);
    }
  } finally {
    masterMuted = prevMuted;
  }
}

export function previewCustomSynthVoice(
  wave: OscillatorType = 'sine',
  baseFreq = 523.25,
  volumeOverride?: number,
): void {
  const ctx = getOrCreateContext();
  if (!ctx) return;
  const vol = Math.max(0.05, Math.min(0.65, volumeOverride ?? masterVolume));
  const tones: CompiledSfxTone[] = [1, 1.25, 1.5, 2].map((ratio, idx) => ({
    freq: Math.max(120, Math.min(1800, baseFreq * ratio)),
    wave,
    offset_sec: idx * 0.055,
    attack_sec: 0.008,
    decay_sec: 0.22,
    gain: vol * (0.28 - idx * 0.04),
    filter_freq: 3200,
    filter_q: 1.6,
  }));
  scheduleCompiledSfx(ctx, { tones, noises: [] });
}
