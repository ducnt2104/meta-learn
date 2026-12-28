import { SOUND_PACKS_CATALOG, getSoundPackById } from '../catalog';
import { getCachedPhase2ItemById, isPhase2ItemId } from '../catalog/phase2ExpansionLoader';
import type { SoundEventType, SoundPackConfig } from '../catalog/types';
import { getWasmSync, isWasmMainReady } from '../lib/wasmRuntime';

type WebkitWindow = Window &
  typeof globalThis & {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };

export interface SfxPackMeta {
  id: string;
  name: string;
  description: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';
  price: number;
  wave: OscillatorType;
  baseFreq: number;
  accentColor: string;
  filterFreq: number;
}

export const SFX_PACKS_CATALOG_8: SfxPackMeta[] = [
  {
    id: 'sound_phim_co_blue',
    name: 'Phím Cơ Clicky Blue',
    description: 'Âm bấm sắc nét, gọn gàng tạo cảm giác gõ phím cơ chân thực.',
    rarity: 'common',
    price: 0,
    wave: 'triangle',
    baseFreq: 660,
    accentColor: '#3B82F6',
    filterFreq: 3800,
  },
  {
    id: 'sound_thuy_tinh_pha_le',
    name: 'Thủy Tinh Pha Lê',
    description: 'Tiếng chạm pha lê trong trẻo, nhẹ nhàng không gây chói tai.',
    rarity: 'common',
    price: 0,
    wave: 'sine',
    baseFreq: 880,
    accentColor: '#38BDF8',
    filterFreq: 4800,
  },
  {
    id: 'sound_giot_nuoc_tinh_khiet',
    name: 'Giọt Nước Tinh Khiết',
    description: 'Âm thanh giọt nước rơi dịu êm giúp đầu óc thư thái khi luyện đề.',
    rarity: 'rare',
    price: 160,
    wave: 'sine',
    baseFreq: 520,
    accentColor: '#06B6D4',
    filterFreq: 2600,
  },
  {
    id: 'sound_piano_hoc_thuat',
    name: 'Piano Học Thuật',
    description: 'Nốt dương cầm ấm áp vang lên theo từng bước tương tác học tập.',
    rarity: 'rare',
    price: 220,
    wave: 'triangle',
    baseFreq: 523.25,
    accentColor: '#8B5CF6',
    filterFreq: 3200,
  },
  {
    id: 'sound_chuong_gio_nhat',
    name: 'Chuông Gió Nhật Bản',
    description: 'Tiếng chuông gió thanh thoát như khu vườn Zen mùa xuân.',
    rarity: 'epic',
    price: 320,
    wave: 'sine',
    baseFreq: 1046.5,
    accentColor: '#F472B6',
    filterFreq: 5200,
  },
  {
    id: 'sound_arcade_8bit',
    name: 'Retro 8-Bit Arcade',
    description: 'Âm sắc hoài cổ vui nhộn tăng hào hứng mỗi khi nhận thưởng Xu.',
    rarity: 'epic',
    price: 340,
    wave: 'square',
    baseFreq: 440,
    accentColor: '#10B981',
    filterFreq: 2400,
  },
  {
    id: 'sound_scifi_holo',
    name: 'Tương Lai Holo Sci-Fi',
    description: 'Hiệu ứng âm thanh giao diện tương lai sắc sảo, hiện đại.',
    rarity: 'legendary',
    price: 520,
    wave: 'sawtooth',
    baseFreq: 587.33,
    accentColor: '#0EA5E9',
    filterFreq: 3600,
  },
  {
    id: 'sound_vu_tru_thien_ha',
    name: 'Vũ Trụ Thiên Hà VIP',
    description: 'Hợp âm kim cương lấp lánh hòa quyện ngân vang sang trọng bậc nhất.',
    rarity: 'mythic',
    price: 850,
    wave: 'sine',
    baseFreq: 783.99,
    accentColor: '#F59E0B',
    filterFreq: 5600,
  },
];

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let masterMuted = false;
let masterVolume = 0.45;
let activePackId: string = SOUND_PACKS_CATALOG[0]?.id ?? 'sound_phim_co_blue';
let unlockBound = false;
let lastHoverTs = 0;

function getOrCreateContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as WebkitWindow;
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!audioCtx || audioCtx.state === 'closed') audioCtx = new Ctor();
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
    const ch = buf.getChannelData(0);
    if (isWasmMainReady()) {
      try {
        ch.set(getWasmSync().audio_generate_noise_bed_f32('pink', length, ctx.sampleRate, 7n));
        noiseBuffer = buf;
        return buf;
      } catch {
        // fall through
      }
    }
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.08 * white) / 1.08;
      ch[i] = last * 2.5;
    }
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
    try {
      const ctx = getOrCreateContext();
      if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => {});
    } catch {
      // zero console errors on autoplay block
    }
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
  if (
    packId &&
    (getSoundPackById(packId) ||
      SFX_PACKS_CATALOG_8.some((p) => p.id === packId) ||
      isPhase2ItemId(packId))
  ) {
    activePackId = packId;
  } else if (SOUND_PACKS_CATALOG[0]) {
    activePackId = SOUND_PACKS_CATALOG[0].id;
  }
}

export function getActiveSoundPack(): string {
  return activePackId;
}

export function buildPhase2SoundRecipe(packId: string): SoundPackConfig {
  const base: SoundPackConfig = SOUND_PACKS_CATALOG[0]?.config ?? {
    wave: 'triangle',
    subWave: 'sine',
    baseFreq: 523.25,
    harmonicRatio: 1.5,
    attackMs: 5,
    decayMs: 140,
    filterFreq: 3200,
    filterQ: 1.4,
    noiseMix: 0.08,
    chordIntervals: [1, 1.25, 1.5],
    clickFreq: 680,
    coinFreqs: [880, 1174.66, 1567.98],
    style: 'crystal',
  };
  const cached = getCachedPhase2ItemById(packId);
  if (isWasmMainReady()) {
    try {
      const compiled = JSON.parse(
        getWasmSync().audio_phase2_sound_recipe_json(
          packId,
          cached?.wave || '',
          cached?.base_freq ?? 0,
        ),
      ) as Partial<SoundPackConfig>;
      return { ...base, ...compiled };
    } catch {
      // fall through
    }
  }
  const sfx8 = SFX_PACKS_CATALOG_8.find((p) => p.id === packId);
  return {
    ...base,
    wave: sfx8?.wave ?? cached?.wave ?? base.wave,
    baseFreq: sfx8?.baseFreq ?? cached?.base_freq ?? base.baseFreq,
    filterFreq: sfx8?.filterFreq ?? base.filterFreq,
  };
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

export type SfxEventName =
  | SoundEventType
  | 'correct'
  | 'wrong'
  | 'quest'
  | 'gift'
  | 'levelup'
  | 'hover'
  | 'tab_switch'
  | 'purchase'
  | 'equip'
  | 'unlock_epic'
  | 'unlock_s_ss_sss'
  | 'answer_correct'
  | 'answer_wrong'
  | 'exam_complete'
  | 'message_received'
  | 'level_up'
  | 'gift_open'
  | 'purchase_mlc'
  | 'purchase_mld'
  | 'upgrade_t2'
  | 'upgrade_t3'
  | 'upgrade_t4'
  | 'upgrade_t5'
  | 'upgrade_t6'
  | 'upgrade_t7'
  | 'chest_shake'
  | 'chest_unlock'
  | 'chest_reveal'
  | 'gacha_summon'
  | 'boss_hit'
  | 'answer_select'
  | 'exam_5min_warning'
  | 'exam_submit'
  | 'high_score_top1'
  | 'achievement_unlock'
  | 'pomodoro_start'
  | 'pomodoro_end';

function compileFallbackSfx(
  packId: string,
  event: SfxEventName,
  vol: number,
): CompiledSfxEvent {
  const sfxPack = SFX_PACKS_CATALOG_8.find((p) => p.id === packId) ?? SFX_PACKS_CATALOG_8[0];
  const wave = sfxPack.wave;
  const f0 = sfxPack.baseFreq;
  const filt = sfxPack.filterFreq;
  const g = Math.max(0.01, Math.min(0.48, vol * 0.36));

  switch (event) {
    case 'hover':
      return {
        tones: [
          {
            freq: f0 * 1.45,
            end_freq: f0 * 1.6,
            wave: 'sine',
            offset_sec: 0,
            attack_sec: 0.003,
            decay_sec: 0.032,
            gain: g * 0.24,
            filter_freq: filt,
            filter_q: 1.0,
          },
        ],
        noises: [],
      };
    case 'tab_switch':
      return {
        tones: [
          {
            freq: f0 * 0.9,
            end_freq: f0 * 1.15,
            wave,
            offset_sec: 0,
            attack_sec: 0.004,
            decay_sec: 0.065,
            gain: g * 0.45,
            filter_freq: filt,
            filter_q: 1.4,
          },
        ],
        noises: [{ offset_sec: 0, duration_sec: 0.025, gain: g * 0.14, center_freq: 2200, q: 2.2 }],
      };
    case 'answer_select':
      return {
        tones: [
          {
            freq: f0 * 1.05,
            end_freq: f0 * 1.25,
            wave,
            offset_sec: 0,
            attack_sec: 0.003,
            decay_sec: 0.075,
            gain: g * 0.55,
            filter_freq: filt,
            filter_q: 1.3,
          },
        ],
        noises: [{ offset_sec: 0, duration_sec: 0.02, gain: g * 0.16, center_freq: 2800, q: 2.4 }],
      };
    case 'equip':
      return {
        tones: [
          { freq: 440, end_freq: 554.37, wave: 'triangle', offset_sec: 0, attack_sec: 0.004, decay_sec: 0.09, gain: g * 0.62, filter_freq: 3600, filter_q: 1.5 },
          { freq: 880, wave: 'sine', offset_sec: 0.065, attack_sec: 0.004, decay_sec: 0.18, gain: g * 0.72, filter_freq: 5200, filter_q: 1.2 },
        ],
        noises: [{ offset_sec: 0, duration_sec: 0.028, gain: g * 0.18, center_freq: 3400, q: 2.0 }],
      };
    case 'purchase':
    case 'purchase_mlc':
      return {
        tones: [
          { freq: 783.99, wave: 'triangle', offset_sec: 0, attack_sec: 0.005, decay_sec: 0.12, gain: g * 0.72, filter_freq: 4200, filter_q: 1.2 },
          { freq: 1046.5, wave: 'sine', offset_sec: 0.075, attack_sec: 0.005, decay_sec: 0.22, gain: g * 0.78, filter_freq: 4800, filter_q: 1.2 },
          { freq: 1318.5, wave: 'sine', offset_sec: 0.15, attack_sec: 0.005, decay_sec: 0.3, gain: g * 0.68, filter_freq: 5400, filter_q: 1.1 },
        ],
        noises: [],
      };
    case 'purchase_mld':
      return {
        tones: [
          { freq: 659.25, wave: 'sine', offset_sec: 0, attack_sec: 0.006, decay_sec: 0.18, gain: g * 0.65, filter_freq: 5200, filter_q: 1.4 },
          { freq: 987.77, wave: 'sine', offset_sec: 0.06, attack_sec: 0.006, decay_sec: 0.24, gain: g * 0.72, filter_freq: 5600, filter_q: 1.4 },
          { freq: 1318.51, wave: 'triangle', offset_sec: 0.12, attack_sec: 0.006, decay_sec: 0.32, gain: g * 0.75, filter_freq: 6200, filter_q: 1.4 },
          { freq: 1975.53, wave: 'sine', offset_sec: 0.2, attack_sec: 0.008, decay_sec: 0.45, gain: g * 0.6, filter_freq: 7200, filter_q: 1.2 },
        ],
        noises: [],
      };
    case 'unlock_epic':
      return {
        tones: [
          { freq: 392, end_freq: 523.25, wave: 'triangle', offset_sec: 0, attack_sec: 0.01, decay_sec: 0.18, gain: g * 0.62, filter_freq: 3800, filter_q: 1.5 },
          { freq: 659.25, wave: 'triangle', offset_sec: 0.09, attack_sec: 0.008, decay_sec: 0.28, gain: g * 0.72, filter_freq: 4800, filter_q: 1.3 },
          { freq: 783.99, wave: 'sine', offset_sec: 0.18, attack_sec: 0.008, decay_sec: 0.38, gain: g * 0.78, filter_freq: 5600, filter_q: 1.2 },
          { freq: 1046.5, wave: 'sine', offset_sec: 0.26, attack_sec: 0.01, decay_sec: 0.52, gain: g * 0.74, filter_freq: 6600, filter_q: 1.1 },
        ],
        noises: [{ offset_sec: 0.16, duration_sec: 0.14, gain: g * 0.2, center_freq: 4800, q: 1.4 }],
      };
    case 'unlock_s_ss_sss':
      // Epic shimmering multi-octave harmonic fanfare for S / SS / SSS / LIMITED unlocks!
      return {
        tones: [
          // Deep resonant sub impact
          { freq: 130.81, end_freq: 65.41, wave: 'sine', offset_sec: 0, attack_sec: 0.012, decay_sec: 0.55, gain: g * 0.68, filter_freq: 600, filter_q: 1.0 },
          // Shimmering ascending crystal harp arpeggio
          { freq: 523.25, wave: 'triangle', offset_sec: 0.04, attack_sec: 0.006, decay_sec: 0.24, gain: g * 0.58, filter_freq: 4600, filter_q: 1.4 },
          { freq: 659.25, wave: 'triangle', offset_sec: 0.1, attack_sec: 0.006, decay_sec: 0.26, gain: g * 0.64, filter_freq: 5200, filter_q: 1.4 },
          { freq: 783.99, wave: 'sine', offset_sec: 0.16, attack_sec: 0.006, decay_sec: 0.3, gain: g * 0.7, filter_freq: 5800, filter_q: 1.3 },
          { freq: 987.77, wave: 'sine', offset_sec: 0.22, attack_sec: 0.006, decay_sec: 0.34, gain: g * 0.74, filter_freq: 6400, filter_q: 1.3 },
          // Grand radiant major-9th diamond fanfare burst + high sparkle octave
          { freq: 1046.5, wave: 'sine', offset_sec: 0.3, attack_sec: 0.01, decay_sec: 0.78, gain: g * 0.88, filter_freq: 7600, filter_q: 1.1 },
          { freq: 1318.51, wave: 'triangle', offset_sec: 0.32, attack_sec: 0.01, decay_sec: 0.76, gain: g * 0.74, filter_freq: 7800, filter_q: 1.1 },
          { freq: 1567.98, wave: 'sine', offset_sec: 0.34, attack_sec: 0.01, decay_sec: 0.82, gain: g * 0.72, filter_freq: 8200, filter_q: 1.1 },
          { freq: 2093.0, wave: 'sine', offset_sec: 0.4, attack_sec: 0.012, decay_sec: 0.9, gain: g * 0.62, filter_freq: 9200, filter_q: 1.0 },
          { freq: 2637.02, wave: 'sine', offset_sec: 0.48, attack_sec: 0.015, decay_sec: 0.85, gain: g * 0.46, filter_freq: 10400, filter_q: 1.0 },
        ],
        noises: [
          { offset_sec: 0.02, duration_sec: 0.24, gain: g * 0.18, center_freq: 4200, q: 1.6 },
          { offset_sec: 0.3, duration_sec: 0.32, gain: g * 0.28, center_freq: 6400, q: 1.2 },
        ],
      };
    case 'answer_correct':
      return {
        tones: [
          { freq: 587.33, wave: 'sine', offset_sec: 0, attack_sec: 0.005, decay_sec: 0.13, gain: g * 0.68, filter_freq: 4400, filter_q: 1.1 },
          { freq: 880, wave: 'sine', offset_sec: 0.075, attack_sec: 0.005, decay_sec: 0.28, gain: g * 0.78, filter_freq: 5600, filter_q: 1.1 },
        ],
        noises: [],
      };
    case 'answer_wrong':
    case 'error':
    case 'wrong':
      return {
        tones: [
          { freq: 275, end_freq: 196, wave: 'triangle', offset_sec: 0, attack_sec: 0.006, decay_sec: 0.16, gain: g * 0.56, filter_freq: 1300, filter_q: 1.3 },
          { freq: 205, end_freq: 164.81, wave: 'sine', offset_sec: 0.09, attack_sec: 0.006, decay_sec: 0.2, gain: g * 0.48, filter_freq: 1000, filter_q: 1.2 },
        ],
        noises: [],
      };
    case 'message_received':
      return {
        tones: [
          { freq: 783.99, end_freq: 987.77, wave: 'sine', offset_sec: 0, attack_sec: 0.004, decay_sec: 0.085, gain: g * 0.52, filter_freq: 4200, filter_q: 1.2 },
          { freq: 1174.66, wave: 'sine', offset_sec: 0.07, attack_sec: 0.004, decay_sec: 0.15, gain: g * 0.58, filter_freq: 5200, filter_q: 1.1 },
        ],
        noises: [],
      };
    case 'gift_open':
      return {
        tones: [
          { freq: 440, end_freq: 880, wave: 'triangle', offset_sec: 0, attack_sec: 0.01, decay_sec: 0.18, gain: g * 0.55, filter_freq: 3800, filter_q: 1.6 },
          { freq: 659.25, wave: 'sine', offset_sec: 0.14, attack_sec: 0.006, decay_sec: 0.24, gain: g * 0.72, filter_freq: 5200, filter_q: 1.2 },
          { freq: 987.77, wave: 'sine', offset_sec: 0.22, attack_sec: 0.006, decay_sec: 0.34, gain: g * 0.78, filter_freq: 6200, filter_q: 1.2 },
          { freq: 1318.51, wave: 'sine', offset_sec: 0.3, attack_sec: 0.008, decay_sec: 0.52, gain: g * 0.82, filter_freq: 7400, filter_q: 1.1 },
          { freq: 1760, wave: 'sine', offset_sec: 0.38, attack_sec: 0.008, decay_sec: 0.55, gain: g * 0.56, filter_freq: 8600, filter_q: 1.0 },
        ],
        noises: [{ offset_sec: 0.12, duration_sec: 0.18, gain: g * 0.22, center_freq: 5400, q: 1.5 }],
      };
    case 'level_up':
    case 'levelup':
      return {
        tones: [
          { freq: 523.25, wave: 'triangle', offset_sec: 0, attack_sec: 0.006, decay_sec: 0.14, gain: g * 0.66, filter_freq: 4200, filter_q: 1.2 },
          { freq: 659.25, wave: 'triangle', offset_sec: 0.085, attack_sec: 0.006, decay_sec: 0.16, gain: g * 0.7, filter_freq: 4800, filter_q: 1.2 },
          { freq: 783.99, wave: 'sine', offset_sec: 0.17, attack_sec: 0.006, decay_sec: 0.2, gain: g * 0.76, filter_freq: 5400, filter_q: 1.2 },
          { freq: 1046.5, wave: 'sine', offset_sec: 0.26, attack_sec: 0.008, decay_sec: 0.45, gain: g * 0.84, filter_freq: 6600, filter_q: 1.1 },
          { freq: 1567.98, wave: 'sine', offset_sec: 0.34, attack_sec: 0.01, decay_sec: 0.55, gain: g * 0.62, filter_freq: 7800, filter_q: 1.1 },
        ],
        noises: [{ offset_sec: 0.24, duration_sec: 0.16, gain: g * 0.18, center_freq: 5600, q: 1.4 }],
      };
    case 'exam_complete':
    case 'exam_submit':
      return {
        tones: [
          { freq: 523.25, wave: 'triangle', offset_sec: 0, attack_sec: 0.008, decay_sec: 0.16, gain: g * 0.68, filter_freq: 3800, filter_q: 1.2 },
          { freq: 659.25, wave: 'triangle', offset_sec: 0.09, attack_sec: 0.008, decay_sec: 0.2, gain: g * 0.72, filter_freq: 4400, filter_q: 1.2 },
          { freq: 783.99, wave: 'sine', offset_sec: 0.18, attack_sec: 0.008, decay_sec: 0.26, gain: g * 0.78, filter_freq: 5000, filter_q: 1.1 },
          { freq: 1046.5, wave: 'sine', offset_sec: 0.28, attack_sec: 0.01, decay_sec: 0.48, gain: g * 0.8, filter_freq: 6200, filter_q: 1.1 },
        ],
        noises: [],
      };
    case 'upgrade_t2':
      return {
        tones: [
          { freq: 440, end_freq: 587.33, wave: 'triangle', offset_sec: 0, attack_sec: 0.01, decay_sec: 0.16, gain: g * 0.65, filter_freq: 3600, filter_q: 1.6 },
          { freq: 659.25, wave: 'sine', offset_sec: 0.12, attack_sec: 0.008, decay_sec: 0.28, gain: g * 0.75, filter_freq: 4600, filter_q: 1.3 },
          { freq: 880, wave: 'sine', offset_sec: 0.22, attack_sec: 0.008, decay_sec: 0.36, gain: g * 0.7, filter_freq: 5200, filter_q: 1.2 },
        ],
        noises: [],
      };
    case 'upgrade_t3':
      return {
        tones: [
          { freq: 392, end_freq: 587.33, wave: 'sawtooth', offset_sec: 0, attack_sec: 0.015, decay_sec: 0.2, gain: g * 0.48, filter_freq: 2800, filter_q: 2.0 },
          { freq: 587.33, end_freq: 880, wave: 'triangle', offset_sec: 0.14, attack_sec: 0.01, decay_sec: 0.22, gain: g * 0.68, filter_freq: 4200, filter_q: 1.6 },
          { freq: 1046.5, wave: 'sine', offset_sec: 0.28, attack_sec: 0.006, decay_sec: 0.4, gain: g * 0.82, filter_freq: 5800, filter_q: 1.2 },
          { freq: 1318.5, wave: 'sine', offset_sec: 0.34, attack_sec: 0.006, decay_sec: 0.48, gain: g * 0.72, filter_freq: 6400, filter_q: 1.2 },
        ],
        noises: [{ offset_sec: 0.26, duration_sec: 0.14, gain: g * 0.22, center_freq: 4400, q: 1.5 }],
      };
    case 'upgrade_t4':
      return {
        tones: [
          { freq: 261.63, end_freq: 523.25, wave: 'sawtooth', offset_sec: 0, attack_sec: 0.02, decay_sec: 0.26, gain: g * 0.45, filter_freq: 2600, filter_q: 2.4 },
          { freq: 392, end_freq: 783.99, wave: 'triangle', offset_sec: 0.14, attack_sec: 0.02, decay_sec: 0.26, gain: g * 0.58, filter_freq: 3800, filter_q: 2.0 },
          { freq: 523.25, end_freq: 1046.5, wave: 'triangle', offset_sec: 0.28, attack_sec: 0.015, decay_sec: 0.24, gain: g * 0.7, filter_freq: 4800, filter_q: 1.8 },
          { freq: 1046.5, wave: 'sine', offset_sec: 0.44, attack_sec: 0.008, decay_sec: 0.62, gain: g * 0.85, filter_freq: 6800, filter_q: 1.2 },
          { freq: 1318.51, wave: 'sine', offset_sec: 0.46, attack_sec: 0.008, decay_sec: 0.62, gain: g * 0.74, filter_freq: 7000, filter_q: 1.2 },
          { freq: 1567.98, wave: 'triangle', offset_sec: 0.48, attack_sec: 0.008, decay_sec: 0.68, gain: g * 0.68, filter_freq: 7400, filter_q: 1.2 },
          { freq: 2093.0, wave: 'sine', offset_sec: 0.54, attack_sec: 0.01, decay_sec: 0.72, gain: g * 0.55, filter_freq: 8200, filter_q: 1.1 },
        ],
        noises: [{ offset_sec: 0.42, duration_sec: 0.2, gain: g * 0.28, center_freq: 5200, q: 1.4 }],
      };
    case 'upgrade_t5':
      // Tier 5 Huyền Thoại (S): Deep sub drop + golden brass-synth sweep + radiant 5-note harmonic burst
      return {
        tones: [
          { freq: 110, end_freq: 55, wave: 'sine', offset_sec: 0, attack_sec: 0.015, decay_sec: 0.52, gain: g * 0.72, filter_freq: 520, filter_q: 1.1 },
          { freq: 293.66, end_freq: 587.33, wave: 'sawtooth', offset_sec: 0.05, attack_sec: 0.02, decay_sec: 0.28, gain: g * 0.48, filter_freq: 3200, filter_q: 2.2 },
          { freq: 440, end_freq: 880, wave: 'triangle', offset_sec: 0.18, attack_sec: 0.015, decay_sec: 0.28, gain: g * 0.64, filter_freq: 4600, filter_q: 1.8 },
          { freq: 587.33, end_freq: 1174.66, wave: 'triangle', offset_sec: 0.32, attack_sec: 0.012, decay_sec: 0.26, gain: g * 0.74, filter_freq: 5800, filter_q: 1.6 },
          { freq: 1174.66, wave: 'sine', offset_sec: 0.48, attack_sec: 0.008, decay_sec: 0.76, gain: g * 0.88, filter_freq: 7600, filter_q: 1.2 },
          { freq: 1479.98, wave: 'triangle', offset_sec: 0.5, attack_sec: 0.008, decay_sec: 0.76, gain: g * 0.76, filter_freq: 8000, filter_q: 1.1 },
          { freq: 1760.0, wave: 'sine', offset_sec: 0.52, attack_sec: 0.008, decay_sec: 0.82, gain: g * 0.72, filter_freq: 8600, filter_q: 1.1 },
          { freq: 2349.32, wave: 'sine', offset_sec: 0.58, attack_sec: 0.01, decay_sec: 0.88, gain: g * 0.58, filter_freq: 9800, filter_q: 1.0 },
        ],
        noises: [
          { offset_sec: 0.04, duration_sec: 0.36, gain: g * 0.2, center_freq: 3600, q: 1.8 },
          { offset_sec: 0.46, duration_sec: 0.28, gain: g * 0.32, center_freq: 6200, q: 1.3 },
        ],
      };
    case 'upgrade_t6':
      // Tier 6 Thần Thoại (SS): Dual-octave mythic choir shimmer + crystalline thunder impact
      return {
        tones: [
          { freq: 130.81, end_freq: 48.99, wave: 'sine', offset_sec: 0, attack_sec: 0.012, decay_sec: 0.64, gain: g * 0.78, filter_freq: 480, filter_q: 1.0 },
          { freq: 329.63, end_freq: 659.25, wave: 'sawtooth', offset_sec: 0.06, attack_sec: 0.02, decay_sec: 0.3, gain: g * 0.46, filter_freq: 3600, filter_q: 2.3 },
          { freq: 493.88, end_freq: 987.77, wave: 'triangle', offset_sec: 0.18, attack_sec: 0.016, decay_sec: 0.3, gain: g * 0.64, filter_freq: 5000, filter_q: 1.8 },
          { freq: 659.25, end_freq: 1318.51, wave: 'triangle', offset_sec: 0.32, attack_sec: 0.014, decay_sec: 0.28, gain: g * 0.76, filter_freq: 6200, filter_q: 1.5 },
          { freq: 1318.51, wave: 'sine', offset_sec: 0.48, attack_sec: 0.008, decay_sec: 0.88, gain: g * 0.9, filter_freq: 8200, filter_q: 1.1 },
          { freq: 1661.22, wave: 'triangle', offset_sec: 0.5, attack_sec: 0.008, decay_sec: 0.88, gain: g * 0.76, filter_freq: 8600, filter_q: 1.1 },
          { freq: 1975.53, wave: 'sine', offset_sec: 0.52, attack_sec: 0.008, decay_sec: 0.92, gain: g * 0.74, filter_freq: 9200, filter_q: 1.0 },
          { freq: 2637.02, wave: 'sine', offset_sec: 0.58, attack_sec: 0.012, decay_sec: 0.96, gain: g * 0.6, filter_freq: 10800, filter_q: 1.0 },
          { freq: 3135.96, wave: 'sine', offset_sec: 0.66, attack_sec: 0.012, decay_sec: 0.9, gain: g * 0.45, filter_freq: 12000, filter_q: 1.0 },
        ],
        noises: [
          { offset_sec: 0.05, duration_sec: 0.42, gain: g * 0.24, center_freq: 4200, q: 1.6 },
          { offset_sec: 0.47, duration_sec: 0.36, gain: g * 0.36, center_freq: 7000, q: 1.2 },
        ],
      };
    case 'upgrade_t7':
      // Tier 7 Siêu Việt (SSS): Grand cinematic celestial symphony with sub shockwave + diamond cascade
      return {
        tones: [
          { freq: 146.83, end_freq: 43.65, wave: 'sine', offset_sec: 0, attack_sec: 0.01, decay_sec: 0.85, gain: g * 0.84, filter_freq: 460, filter_q: 1.0 },
          { freq: 261.63, end_freq: 523.25, wave: 'sawtooth', offset_sec: 0.04, attack_sec: 0.025, decay_sec: 0.36, gain: g * 0.48, filter_freq: 3600, filter_q: 2.4 },
          { freq: 392.0, end_freq: 783.99, wave: 'triangle', offset_sec: 0.16, attack_sec: 0.02, decay_sec: 0.34, gain: g * 0.62, filter_freq: 4800, filter_q: 1.9 },
          { freq: 523.25, end_freq: 1046.5, wave: 'triangle', offset_sec: 0.28, attack_sec: 0.018, decay_sec: 0.34, gain: g * 0.74, filter_freq: 6200, filter_q: 1.6 },
          { freq: 783.99, end_freq: 1567.98, wave: 'sine', offset_sec: 0.4, attack_sec: 0.012, decay_sec: 0.32, gain: g * 0.78, filter_freq: 7400, filter_q: 1.4 },
          // Grand SSS chord detonation (C6 + E6 + G6 + B6 + D7 + C7)
          { freq: 1046.5, wave: 'sine', offset_sec: 0.54, attack_sec: 0.008, decay_sec: 1.15, gain: g * 0.92, filter_freq: 8600, filter_q: 1.0 },
          { freq: 1318.51, wave: 'triangle', offset_sec: 0.56, attack_sec: 0.008, decay_sec: 1.1, gain: g * 0.78, filter_freq: 9200, filter_q: 1.0 },
          { freq: 1567.98, wave: 'sine', offset_sec: 0.58, attack_sec: 0.008, decay_sec: 1.15, gain: g * 0.76, filter_freq: 9800, filter_q: 1.0 },
          { freq: 1975.53, wave: 'sine', offset_sec: 0.62, attack_sec: 0.01, decay_sec: 1.1, gain: g * 0.68, filter_freq: 10800, filter_q: 1.0 },
          { freq: 2349.32, wave: 'sine', offset_sec: 0.68, attack_sec: 0.012, decay_sec: 1.05, gain: g * 0.58, filter_freq: 11800, filter_q: 1.0 },
          { freq: 3135.96, wave: 'sine', offset_sec: 0.76, attack_sec: 0.015, decay_sec: 0.95, gain: g * 0.46, filter_freq: 13000, filter_q: 1.0 },
        ],
        noises: [
          { offset_sec: 0.04, duration_sec: 0.48, gain: g * 0.24, center_freq: 4600, q: 1.5 },
          { offset_sec: 0.52, duration_sec: 0.45, gain: g * 0.4, center_freq: 7600, q: 1.1 },
        ],
      };
    case 'chest_shake':
      return {
        tones: [
          { freq: 190, end_freq: 135, wave: 'triangle', offset_sec: 0, attack_sec: 0.005, decay_sec: 0.09, gain: g * 0.55, filter_freq: 1200, filter_q: 1.6 },
          { freq: 220, end_freq: 155, wave: 'triangle', offset_sec: 0.14, attack_sec: 0.005, decay_sec: 0.09, gain: g * 0.62, filter_freq: 1400, filter_q: 1.6 },
          { freq: 260, end_freq: 190, wave: 'triangle', offset_sec: 0.27, attack_sec: 0.005, decay_sec: 0.1, gain: g * 0.68, filter_freq: 1650, filter_q: 1.7 },
        ],
        noises: [
          { offset_sec: 0, duration_sec: 0.06, gain: g * 0.22, center_freq: 1800, q: 2.2 },
          { offset_sec: 0.14, duration_sec: 0.06, gain: g * 0.25, center_freq: 2100, q: 2.2 },
          { offset_sec: 0.27, duration_sec: 0.07, gain: g * 0.28, center_freq: 2500, q: 2.0 },
        ],
      };
    case 'chest_unlock':
      return {
        tones: [
          { freq: 520, end_freq: 980, wave: 'square', offset_sec: 0, attack_sec: 0.003, decay_sec: 0.08, gain: g * 0.36, filter_freq: 3600, filter_q: 2.2 },
          { freq: 1244.5, wave: 'sine', offset_sec: 0.06, attack_sec: 0.004, decay_sec: 0.24, gain: g * 0.72, filter_freq: 6400, filter_q: 1.4 },
          { freq: 1864.66, wave: 'triangle', offset_sec: 0.11, attack_sec: 0.004, decay_sec: 0.3, gain: g * 0.64, filter_freq: 7400, filter_q: 1.2 },
        ],
        noises: [{ offset_sec: 0.02, duration_sec: 0.16, gain: g * 0.32, center_freq: 5200, q: 1.4 }],
      };
    case 'chest_reveal':
      return {
        tones: [
          { freq: 130.81, end_freq: 65.41, wave: 'sine', offset_sec: 0, attack_sec: 0.01, decay_sec: 0.55, gain: g * 0.72, filter_freq: 520, filter_q: 1.0 },
          { freq: 523.25, wave: 'triangle', offset_sec: 0.03, attack_sec: 0.006, decay_sec: 0.32, gain: g * 0.65, filter_freq: 5200, filter_q: 1.2 },
          { freq: 783.99, wave: 'sine', offset_sec: 0.09, attack_sec: 0.006, decay_sec: 0.42, gain: g * 0.76, filter_freq: 6200, filter_q: 1.2 },
          { freq: 1046.5, wave: 'sine', offset_sec: 0.16, attack_sec: 0.008, decay_sec: 0.68, gain: g * 0.86, filter_freq: 7600, filter_q: 1.1 },
          { freq: 1567.98, wave: 'sine', offset_sec: 0.22, attack_sec: 0.008, decay_sec: 0.74, gain: g * 0.72, filter_freq: 8800, filter_q: 1.0 },
          { freq: 2093.0, wave: 'sine', offset_sec: 0.3, attack_sec: 0.01, decay_sec: 0.78, gain: g * 0.58, filter_freq: 10200, filter_q: 1.0 },
        ],
        noises: [{ offset_sec: 0.04, duration_sec: 0.34, gain: g * 0.3, center_freq: 6400, q: 1.2 }],
      };
    case 'gacha_summon':
      return {
        tones: [
          { freq: 220, end_freq: 880, wave: 'sine', offset_sec: 0, attack_sec: 0.03, decay_sec: 0.45, gain: g * 0.56, filter_freq: 3800, filter_q: 2.0 },
          { freq: 440, end_freq: 1760, wave: 'triangle', offset_sec: 0.14, attack_sec: 0.02, decay_sec: 0.42, gain: g * 0.62, filter_freq: 5400, filter_q: 1.8 },
          { freq: 1046.5, wave: 'sine', offset_sec: 0.46, attack_sec: 0.008, decay_sec: 0.72, gain: g * 0.84, filter_freq: 7800, filter_q: 1.1 },
          { freq: 1567.98, wave: 'sine', offset_sec: 0.52, attack_sec: 0.008, decay_sec: 0.78, gain: g * 0.72, filter_freq: 9200, filter_q: 1.1 },
        ],
        noises: [{ offset_sec: 0.42, duration_sec: 0.3, gain: g * 0.28, center_freq: 6600, q: 1.3 }],
      };
    case 'boss_hit':
      return {
        tones: [
          { freq: 155, end_freq: 48, wave: 'sawtooth', offset_sec: 0, attack_sec: 0.003, decay_sec: 0.22, gain: g * 0.76, filter_freq: 920, filter_q: 2.2 },
          { freq: 340, end_freq: 110, wave: 'square', offset_sec: 0.015, attack_sec: 0.003, decay_sec: 0.14, gain: g * 0.42, filter_freq: 2200, filter_q: 1.8 },
        ],
        noises: [{ offset_sec: 0, duration_sec: 0.14, gain: g * 0.36, center_freq: 1400, q: 1.2 }],
      };
    case 'exam_5min_warning':
      return {
        tones: [
          { freq: 587.33, wave: 'sine', offset_sec: 0, attack_sec: 0.01, decay_sec: 0.22, gain: g * 0.75, filter_freq: 3200, filter_q: 1.2 },
          { freq: 587.33, wave: 'sine', offset_sec: 0.28, attack_sec: 0.01, decay_sec: 0.26, gain: g * 0.8, filter_freq: 3200, filter_q: 1.2 },
        ],
        noises: [],
      };
    case 'high_score_top1':
    case 'achievement_unlock':
      return {
        tones: [
          { freq: 523.25, wave: 'triangle', offset_sec: 0, attack_sec: 0.006, decay_sec: 0.14, gain: g * 0.68, filter_freq: 4200, filter_q: 1.2 },
          { freq: 659.25, wave: 'triangle', offset_sec: 0.08, attack_sec: 0.006, decay_sec: 0.16, gain: g * 0.72, filter_freq: 4600, filter_q: 1.2 },
          { freq: 783.99, wave: 'sine', offset_sec: 0.16, attack_sec: 0.006, decay_sec: 0.24, gain: g * 0.78, filter_freq: 5200, filter_q: 1.2 },
          { freq: 1046.5, wave: 'sine', offset_sec: 0.25, attack_sec: 0.008, decay_sec: 0.48, gain: g * 0.85, filter_freq: 6200, filter_q: 1.1 },
        ],
        noises: [],
      };
    case 'pomodoro_start':
      return {
        tones: [
          { freq: 440, wave: 'sine', offset_sec: 0, attack_sec: 0.015, decay_sec: 0.24, gain: g * 0.6, filter_freq: 2800, filter_q: 1.0 },
          { freq: 659.25, wave: 'sine', offset_sec: 0.14, attack_sec: 0.015, decay_sec: 0.38, gain: g * 0.65, filter_freq: 3400, filter_q: 1.0 },
        ],
        noises: [],
      };
    case 'pomodoro_end':
      return {
        tones: [
          { freq: 659.25, wave: 'sine', offset_sec: 0, attack_sec: 0.012, decay_sec: 0.28, gain: g * 0.72, filter_freq: 3600, filter_q: 1.0 },
          { freq: 783.99, wave: 'sine', offset_sec: 0.16, attack_sec: 0.012, decay_sec: 0.32, gain: g * 0.75, filter_freq: 4000, filter_q: 1.0 },
          { freq: 1046.5, wave: 'sine', offset_sec: 0.34, attack_sec: 0.015, decay_sec: 0.55, gain: g * 0.78, filter_freq: 4800, filter_q: 1.0 },
        ],
        noises: [],
      };
    case 'coin':
    case 'unlock':
    case 'gift':
    case 'quest':
    case 'success':
    case 'correct':
    case 'complete':
      return {
        tones: [
          { freq: f0, wave, offset_sec: 0, attack_sec: 0.005, decay_sec: 0.14, gain: g * 0.65, filter_freq: filt, filter_q: 1.2 },
          { freq: f0 * 1.5, wave: 'sine', offset_sec: 0.08, attack_sec: 0.005, decay_sec: 0.28, gain: g * 0.72, filter_freq: filt + 800, filter_q: 1.2 },
        ],
        noises: [],
      };
    case 'click':
    default:
      return {
        tones: [
          { freq: f0, end_freq: f0 * 0.85, wave, offset_sec: 0, attack_sec: 0.003, decay_sec: 0.06, gain: g * 0.52, filter_freq: filt, filter_q: 1.5 },
        ],
        noises: [{ offset_sec: 0, duration_sec: 0.018, gain: g * 0.14, center_freq: 2600, q: 2.2 }],
      };
  }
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
    osc.onended = () => {
      try {
        osc.disconnect();
        filter.disconnect();
        amp.disconnect();
      } catch {
        // ignore
      }
    };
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
    src.onended = () => {
      try {
        src.disconnect();
        filter.disconnect();
        amp.disconnect();
      } catch {
        // ignore
      }
    };
    src.start(start);
    src.stop(start + n.duration_sec + 0.02);
  }
}

export function playSound(event: SoundEventType, packId?: string, volume?: number): void {
  playSfx(event, { packId, volume });
}

const NATIVE_PRO_SFX_EVENTS: ReadonlySet<string> = new Set([
  'hover',
  'tab_switch',
  'purchase',
  'equip',
  'unlock_epic',
  'unlock_s_ss_sss',
  'answer_correct',
  'answer_wrong',
  'exam_complete',
  'message_received',
  'level_up',
  'gift_open',
  'purchase_mlc',
  'purchase_mld',
  'upgrade_t2',
  'upgrade_t3',
  'upgrade_t4',
  'upgrade_t5',
  'upgrade_t6',
  'upgrade_t7',
  'chest_shake',
  'chest_unlock',
  'chest_reveal',
  'gacha_summon',
  'boss_hit',
  'answer_select',
  'exam_5min_warning',
  'exam_submit',
  'high_score_top1',
  'achievement_unlock',
  'pomodoro_start',
  'pomodoro_end',
]);

export function playSfx(
  event: SfxEventName,
  opts?: { packId?: string; volume?: number },
): void {
  if (masterMuted) return;
  if (event === 'hover') {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - lastHoverTs < 55) return;
    lastHoverTs = nowMs;
  }
  const effectiveVolume = Math.max(
    0,
    Math.min(1, (opts?.volume !== undefined ? opts.volume : 1) * masterVolume),
  );
  if (effectiveVolume <= 0.002) return;
  const ctx = getOrCreateContext();
  if (!ctx) return;

  const targetPack = opts?.packId ?? activePackId;

  // 1. For v6 Pro SFX events, always use our rich multi-voice harmonic synthesizer
  if (!NATIVE_PRO_SFX_EVENTS.has(event) && isWasmMainReady()) {
    try {
      const wasm = getWasmSync() as unknown as Record<string, ((...a: unknown[]) => unknown) | undefined>;
      const v5Raw = wasm.audio_sfx_event_json?.(targetPack, event, effectiveVolume);
      if (typeof v5Raw === 'string' && v5Raw.length > 2) {
        const parsed = JSON.parse(v5Raw) as CompiledSfxEvent;
        if (Array.isArray(parsed.tones) && parsed.tones.length > 0) {
          scheduleCompiledSfx(ctx, { tones: parsed.tones, noises: parsed.noises || [] });
          return;
        }
      }
      const legacyRaw = getWasmSync().audio_compile_sfx_event_json(targetPack, event, effectiveVolume);
      if (legacyRaw && legacyRaw.length > 2) {
        scheduleCompiledSfx(ctx, JSON.parse(legacyRaw) as CompiledSfxEvent);
        return;
      }
    } catch {
      // fall through smoothly to clean WebAudio procedural synthesis
    }
  }

  try {
    const compiled = compileFallbackSfx(targetPack, event, effectiveVolume);
    scheduleCompiledSfx(ctx, compiled);
  } catch {
    // Ignore restricted headless audio errors
  }
}

export function previewSoundPack(packId: string, volume = 0.9): void {
  const sfx8 = SFX_PACKS_CATALOG_8.find((p) => p.id === packId);
  if (sfx8) {
    const prevMuted = masterMuted;
    masterMuted = false;
    try {
      playSfx('answer_select', { packId, volume });
      if (typeof window !== 'undefined') {
        window.setTimeout(() => {
          if (!prevMuted) playSfx('purchase', { packId, volume: volume * 0.9 });
        }, 160);
      }
    } finally {
      masterMuted = prevMuted;
    }
    return;
  }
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
