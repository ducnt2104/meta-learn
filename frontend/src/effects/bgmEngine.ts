import { BGM_PACKS_CATALOG, getBgmPackById } from '@/catalog';
import { getWasmSync, isWasmMainReady } from '@/lib/wasmRuntime';

type WebkitAudioWindow = Window &
  typeof globalThis & {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };

export type AmbientDspMode =
  | 'off'
  | 'rain'
  | 'ocean'
  | 'fireplace'
  | 'forest'
  | 'pink'
  | 'brown'
  | 'binaural_alpha'
  | 'binaural_theta';

export interface FocusBgmTrackMeta {
  id: string;
  name: string;
  description: string;
  bpm: number;
  rarity: 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';
  price: number;
  accentColor: string;
  ambientHint: AmbientDspMode;
  rootFreq: number;
  scaleRatios: number[];
  padWave: OscillatorType;
  filterFreq: number;
  moodLabel: string;
}

export const AMBIENT_MODES_META: ReadonlyArray<{
  id: AmbientDspMode;
  label: string;
  description: string;
}> = [
  { id: 'off', label: 'Tắt môi trường', description: 'Chỉ nghe nhạc nền thuần' },
  { id: 'rain', label: 'Mưa rơi êm dịu', description: 'Hạt mưa đêm thư viện' },
  { id: 'ocean', label: 'Sóng biển rì rào', description: 'Sóng đại dương thư giãn' },
  { id: 'fireplace', label: 'Lò sưởi mùa đông', description: 'Tiếng củi tí tách ấm áp' },
  { id: 'forest', label: 'Rừng nhiệt đới', description: 'Gió thổi qua tán lá xanh' },
  { id: 'pink', label: 'Tiếng ồn hồng', description: 'Che tạp âm xung quanh nhẹ nhàng' },
  { id: 'brown', label: 'Tiếng ồn nâu', description: 'Âm trầm sâu tăng tập trung cao' },
  { id: 'binaural_alpha', label: 'Sóng Alpha (10Hz)', description: 'Trạng thái học tập tỉnh táo' },
  { id: 'binaural_theta', label: 'Sóng Theta (6Hz)', description: 'Ghi nhớ sâu và tư duy sáng tạo' },
];

export const FOCUS_BGM_CATALOG_16_FALLBACK: FocusBgmTrackMeta[] = [
  {
    id: 'bgm_lofi_hoc_tap',
    name: 'Lo-fi Học Tập Êm Dịu',
    description: 'Hợp âm ấm áp nhịp chậm giúp duy trì mạch tập trung bền bỉ nhiều giờ.',
    bpm: 78,
    rarity: 'common',
    price: 0,
    accentColor: '#6366F1',
    ambientHint: 'pink',
    rootFreq: 220,
    scaleRatios: [1, 1.2, 1.5, 1.8, 2.0],
    padWave: 'triangle',
    filterFreq: 760,
    moodLabel: 'Tập trung',
  },
  {
    id: 'bgm_mua_dem_thu_vien',
    name: 'Mưa Đêm Thư Viện',
    description: 'Tiếng mưa rơi bên cửa kính hòa cùng đệm đàn nhẹ giúp giải tỏa căng thẳng.',
    bpm: 68,
    rarity: 'common',
    price: 0,
    accentColor: '#38BDF8',
    ambientHint: 'rain',
    rootFreq: 196,
    scaleRatios: [1, 1.189, 1.498, 1.782, 2.0],
    padWave: 'sine',
    filterFreq: 680,
    moodLabel: 'Thư giãn',
  },
  {
    id: 'bgm_piano_co_dien',
    name: 'Piano Cổ Điển Tập Trung',
    description: 'Âm sắc dương cầm mềm mại không lời tối ưu cho đọc hiểu và giải toán.',
    bpm: 72,
    rarity: 'common',
    price: 0,
    accentColor: '#8B5CF6',
    ambientHint: 'off',
    rootFreq: 261.63,
    scaleRatios: [1, 1.122, 1.26, 1.498, 1.682, 2.0],
    padWave: 'sine',
    filterFreq: 980,
    moodLabel: 'Học thuật',
  },
  {
    id: 'bgm_song_bien_binh_minh',
    name: 'Sóng Biển Bình Minh',
    description: 'Sóng biển dập dìu hòa âm trong trẻo đánh thức tinh thần buổi sớm.',
    bpm: 64,
    rarity: 'common',
    price: 0,
    accentColor: '#0EA5E9',
    ambientHint: 'ocean',
    rootFreq: 233.08,
    scaleRatios: [1, 1.26, 1.498, 1.888, 2.0],
    padWave: 'sine',
    filterFreq: 720,
    moodLabel: 'Thiên nhiên',
  },
  {
    id: 'bgm_lo_suoi_mua_dong',
    name: 'Lò Sưởi Mùa Đông',
    description: 'Tiếng củi tí tách ấm áp bên tách trà nóng cho những đêm ôn thi dài.',
    bpm: 66,
    rarity: 'rare',
    price: 180,
    accentColor: '#F97316',
    ambientHint: 'fireplace',
    rootFreq: 174.61,
    scaleRatios: [1, 1.2, 1.5, 1.782, 2.0],
    padWave: 'triangle',
    filterFreq: 620,
    moodLabel: 'Ấm áp',
  },
  {
    id: 'bgm_rung_nhiet_doi',
    name: 'Rừng Nhiệt Đới Sương Mai',
    description: 'Hương gió đại ngàn Cát Tiên thanh mát cùng giai điệu ngũ cung êm dịu.',
    bpm: 70,
    rarity: 'rare',
    price: 180,
    accentColor: '#10B981',
    ambientHint: 'forest',
    rootFreq: 246.94,
    scaleRatios: [1, 1.122, 1.335, 1.498, 1.782],
    padWave: 'sine',
    filterFreq: 840,
    moodLabel: 'Thiên nhiên',
  },
  {
    id: 'bgm_cafe_sai_gon',
    name: 'Góc Cà Phê Sài Gòn',
    description: 'Nhịp jazz chill nhẹ nhàng tạo cảm giác như đang tự học ở quán quen.',
    bpm: 82,
    rarity: 'rare',
    price: 220,
    accentColor: '#D97706',
    ambientHint: 'pink',
    rootFreq: 207.65,
    scaleRatios: [1, 1.189, 1.498, 1.782, 2.245],
    padWave: 'triangle',
    filterFreq: 880,
    moodLabel: 'Chill',
  },
  {
    id: 'bgm_dan_tranh_tinh_tam',
    name: 'Đàn Tranh Tĩnh Tâm',
    description: 'Âm thanh đàn tranh truyền thống thanh tao giúp đầu óc nhẹ nhàng, sáng suốt.',
    bpm: 70,
    rarity: 'rare',
    price: 240,
    accentColor: '#EC4899',
    ambientHint: 'off',
    rootFreq: 293.66,
    scaleRatios: [1, 1.122, 1.335, 1.498, 1.682, 2.0],
    padWave: 'triangle',
    filterFreq: 1120,
    moodLabel: 'Truyền thống',
  },
  {
    id: 'bgm_thien_zen_chuong_gio',
    name: 'Thiền Zen & Chuông Gió',
    description: 'Chuông gió ngân vang nhẹ kết hợp hơi thở tĩnh lặng cho phiên học sâu.',
    bpm: 60,
    rarity: 'epic',
    price: 320,
    accentColor: '#14B8A6',
    ambientHint: 'forest',
    rootFreq: 256,
    scaleRatios: [1, 1.25, 1.5, 1.875, 2.0],
    padWave: 'sine',
    filterFreq: 900,
    moodLabel: 'Tĩnh tâm',
  },
  {
    id: 'bgm_song_alpha_tap_trung',
    name: 'Sóng Alpha Tập Trung Sâu',
    description: 'Tần số sóng Alpha 10Hz dịu nhẹ hỗ trợ trạng thái tập trung tỉnh táo.',
    bpm: 74,
    rarity: 'epic',
    price: 360,
    accentColor: '#06B6D4',
    ambientHint: 'binaural_alpha',
    rootFreq: 200,
    scaleRatios: [1, 1.25, 1.5, 2.0],
    padWave: 'sine',
    filterFreq: 640,
    moodLabel: 'Tập trung sâu',
  },
  {
    id: 'bgm_song_theta_ghi_nho',
    name: 'Sóng Theta Ghi Nhớ Nhanh',
    description: 'Tần số sóng Theta 6Hz kết hợp nền ấm giúp hệ thống hóa và ghi nhớ công thức.',
    bpm: 62,
    rarity: 'epic',
    price: 380,
    accentColor: '#7C3AED',
    ambientHint: 'binaural_theta',
    rootFreq: 180,
    scaleRatios: [1, 1.2, 1.5, 1.8],
    padWave: 'sine',
    filterFreq: 560,
    moodLabel: 'Ghi nhớ',
  },
  {
    id: 'bgm_synthwave_dem_khuya',
    name: 'Synthwave Đêm Khuya',
    description: 'Nhịp điện tử mượt mà tiếp thêm năng lượng cho những buổi luyện đề tăng tốc.',
    bpm: 96,
    rarity: 'epic',
    price: 420,
    accentColor: '#E11D48',
    ambientHint: 'off',
    rootFreq: 220,
    scaleRatios: [1, 1.189, 1.335, 1.498, 1.782, 2.0],
    padWave: 'sawtooth',
    filterFreq: 740,
    moodLabel: 'Năng lượng',
  },
  {
    id: 'bgm_cuc_quang_bac_cuc',
    name: 'Cực Quang Bắc Cực',
    description: 'Dải hòa âm trong suốt như dải cực quang bắc cực giữa bầu trời đêm.',
    bpm: 68,
    rarity: 'legendary',
    price: 550,
    accentColor: '#22D3EE',
    ambientHint: 'pink',
    rootFreq: 246.94,
    scaleRatios: [1, 1.26, 1.498, 1.888, 2.245],
    padWave: 'sine',
    filterFreq: 960,
    moodLabel: 'Cảm hứng',
  },
  {
    id: 'bgm_vu_tru_tinh_van',
    name: 'Vũ Trụ Tinh Vân',
    description: 'Không gian tĩnh lặng vô tận giữa tinh vân giúp tách biệt hoàn toàn khỏi xao nhãng.',
    bpm: 60,
    rarity: 'legendary',
    price: 620,
    accentColor: '#A855F7',
    ambientHint: 'brown',
    rootFreq: 164.81,
    scaleRatios: [1, 1.25, 1.5, 1.875, 2.25],
    padWave: 'triangle',
    filterFreq: 580,
    moodLabel: 'Không gian',
  },
  {
    id: 'bgm_tieng_on_nau_tinh_lang',
    name: 'Tiếng Ồn Nâu Tĩnh Lặng',
    description: 'Âm trầm mượt mà lọc nhiễu cực tốt — đặc biệt phù hợp khi làm bài thi thử.',
    bpm: 56,
    rarity: 'rare',
    price: 160,
    accentColor: '#78716C',
    ambientHint: 'brown',
    rootFreq: 146.83,
    scaleRatios: [1, 1.5, 2.0],
    padWave: 'sine',
    filterFreq: 420,
    moodLabel: 'Phòng thi',
  },
  {
    id: 'bgm_giao_huong_thien_ha',
    name: 'Giao Hưởng Thiên Hà',
    description: 'Bản giao hưởng không lời hùng tráng truyền động lực chinh phục đỉnh cao.',
    bpm: 84,
    rarity: 'mythic',
    price: 900,
    accentColor: '#F59E0B',
    ambientHint: 'binaural_alpha',
    rootFreq: 261.63,
    scaleRatios: [1, 1.122, 1.26, 1.498, 1.682, 1.888, 2.0],
    padWave: 'triangle',
    filterFreq: 1180,
    moodLabel: 'Độc bản VIP',
  },
];

let cachedBgm16: FocusBgmTrackMeta[] | null = null;

export function getFocusBgmCatalog16(): FocusBgmTrackMeta[] {
  if (cachedBgm16) return cachedBgm16;

  const byId = new Map<string, FocusBgmTrackMeta>();
  // Merge existing WASM catalog packs first (preserving any legacy IDs)
  for (const p of BGM_PACKS_CATALOG) {
    byId.set(p.id, {
      id: p.id,
      name: p.name,
      description: p.description,
      bpm: p.config?.bpm ?? 72,
      rarity: p.rarity,
      price: p.price,
      accentColor: p.config?.accentColor ?? '#6366F1',
      ambientHint:
        p.config?.noiseType === 'ocean'
          ? 'ocean'
          : p.config?.noiseType === 'brown'
          ? 'brown'
          : p.config?.noiseType === 'pink'
          ? 'pink'
          : 'off',
      rootFreq: p.config?.rootFreq ?? 220,
      scaleRatios: p.config?.scaleRatios?.length ? p.config.scaleRatios : [1, 1.25, 1.5, 2.0],
      padWave: p.config?.padWave ?? 'sine',
      filterFreq: p.config?.filterFreq ?? 760,
      moodLabel: 'Tập trung',
    });
  }

  // Try v5 WASM catalog export if available
  if (isWasmMainReady()) {
    try {
      const wasm = getWasmSync() as unknown as Record<string, ((...a: unknown[]) => unknown) | undefined>;
      const raw = wasm.audio_bgm_catalog_json?.();
      if (typeof raw === 'string' && raw.length > 2) {
        const parsed = JSON.parse(raw) as Array<Partial<FocusBgmTrackMeta>>;
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (!item.id || !item.name) continue;
            const fb = FOCUS_BGM_CATALOG_16_FALLBACK.find((x) => x.id === item.id);
            byId.set(item.id, {
              id: item.id,
              name: item.name,
              description: item.description || fb?.description || 'Nhạc nền học tập tập trung.',
              bpm: item.bpm ?? fb?.bpm ?? 72,
              rarity: item.rarity || fb?.rarity || 'common',
              price: typeof item.price === 'number' ? item.price : fb?.price ?? 0,
              accentColor: item.accentColor || fb?.accentColor || '#6366F1',
              ambientHint: (item.ambientHint as AmbientDspMode) || fb?.ambientHint || 'off',
              rootFreq: item.rootFreq ?? fb?.rootFreq ?? 220,
              scaleRatios: item.scaleRatios?.length ? item.scaleRatios : fb?.scaleRatios || [1, 1.25, 1.5, 2.0],
              padWave: item.padWave || fb?.padWave || 'sine',
              filterFreq: item.filterFreq ?? fb?.filterFreq ?? 760,
              moodLabel: item.moodLabel || fb?.moodLabel || 'Tập trung',
            });
          }
        }
      }
    } catch {
      // fall through cleanly
    }
  }

  // Ensure all 16 canonical tracks are present
  for (const fb of FOCUS_BGM_CATALOG_16_FALLBACK) {
    if (!byId.has(fb.id)) {
      byId.set(fb.id, fb);
    }
  }

  cachedBgm16 = Array.from(byId.values()).slice(0, 16);
  return cachedBgm16;
}

export function resolveFocusBgmMeta(packId?: string | null): FocusBgmTrackMeta {
  const catalog = getFocusBgmCatalog16();
  if (packId) {
    const found = catalog.find((p) => p.id === packId);
    if (found) return found;
    const legacy = getBgmPackById(packId);
    if (legacy) {
      return {
        id: legacy.id,
        name: legacy.name,
        description: legacy.description,
        bpm: legacy.config.bpm,
        rarity: legacy.rarity,
        price: legacy.price,
        accentColor: legacy.config.accentColor,
        ambientHint: legacy.config.noiseType === 'ocean' ? 'ocean' : legacy.config.noiseType === 'brown' ? 'brown' : 'pink',
        rootFreq: legacy.config.rootFreq,
        scaleRatios: legacy.config.scaleRatios,
        padWave: legacy.config.padWave,
        filterFreq: legacy.config.filterFreq,
        moodLabel: 'Tập trung',
      };
    }
  }
  return catalog[0] || FOCUS_BGM_CATALOG_16_FALLBACK[0];
}

interface ActiveLayer {
  packId: string;
  gainNode: GainNode;
  cleanup: () => void;
}

interface BgmCompiledNote {
  freq: number;
  wave: OscillatorType;
  offset_sec: number;
  attack_sec: number;
  decay_sec: number;
  peak_gain: number;
  sustain_gain: number;
}

interface BgmCompiledStep {
  pack_id: string;
  mode: string;
  noise_type: 'none' | 'pink' | 'brown' | 'ocean';
  filter_type: BiquadFilterType;
  filter_freq: number;
  filter_q: number;
  bed_gain: number;
  beat_ms: number;
  pad_notes: BgmCompiledNote[];
  melody_note: BgmCompiledNote | null;
}

function createEqualPowerCurve(fadeIn: boolean, steps = 32): Float32Array<ArrayBuffer> {
  const arr = new Float32Array(new ArrayBuffer(steps * 4));
  for (let i = 0; i < steps; i += 1) {
    const t = i / (steps - 1);
    arr[i] = fadeIn
      ? Math.max(0.0001, Math.sin(t * Math.PI * 0.5))
      : Math.max(0.0001, Math.cos(t * Math.PI * 0.5));
  }
  return arr;
}

function generateFallbackNoiseChannel(
  mode: AmbientDspMode,
  length: number,
  sampleRate: number
): Float32Array {
  const out = new Float32Array(length);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  let brown = 0;
  let seed = 1337421 >>> 0;
  const rand = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return ((seed >>> 0) / 4294967296) * 2 - 1;
  };
  for (let i = 0; i < length; i += 1) {
    const w = rand();
    if (mode === 'brown' || mode === 'fireplace') {
      brown = (brown + 0.02 * w) / 1.02;
      const crackle = mode === 'fireplace' && Math.abs(w) > 0.996 ? w * 0.35 : 0;
      out[i] = Math.max(-0.9, Math.min(0.9, brown * 1.9 + crackle));
    } else if (mode === 'ocean') {
      const env = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin((i / sampleRate) * 0.65));
      brown = (brown + 0.02 * w) / 1.02;
      out[i] = Math.max(-0.9, Math.min(0.9, (brown * 1.3 + w * 0.12) * env));
    } else if (mode === 'binaural_alpha' || mode === 'binaural_theta') {
      const f = mode === 'binaural_alpha' ? 200 : 180;
      out[i] = Math.sin((2 * Math.PI * f * i) / sampleRate) * 0.22;
    } else {
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      const p = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
      out[i] = Math.max(-0.9, Math.min(0.9, p));
    }
  }
  return out;
}

export class FocusBgmEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private currentLayer: ActiveLayer | null = null;
  private volume = 0.35;
  private muted = false;

  // Independent Ambient channel (powered by /audio-dsp.worklet.js with clean WebAudio fallback)
  private ambientVolume = 0.28;
  private ambientMuted = false;
  private ambientMode: AmbientDspMode = 'off';
  private workletLoadPromise: Promise<boolean> | null = null;
  private workletReady = false;
  private workletNode: AudioWorkletNode | null = null;
  private ambientFallbackCleanup: (() => void) | null = null;

  private getOrCreateContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const w = window as WebkitAudioWindow;
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    if (!Ctor) return null;
    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        this.ctx = new Ctor();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0.0001 : this.effectiveGain();
        this.masterGain.connect(this.ctx.destination);

        this.ambientGain = this.ctx.createGain();
        this.ambientGain.gain.value = this.ambientMuted ? 0.0001 : this.effectiveAmbientGain();
        this.ambientGain.connect(this.ctx.destination);

        this.workletLoadPromise = null;
        this.workletReady = false;
        this.workletNode = null;
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
      return this.ctx;
    } catch {
      return null;
    }
  }

  private effectiveGain(): number {
    return Math.max(0.0001, Math.min(0.42, this.volume * 0.32));
  }

  private effectiveAmbientGain(): number {
    return Math.max(0.0001, Math.min(0.45, this.ambientVolume * 0.36));
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 0.35));
    this.applyMasterGain();
  }

  public setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    this.applyMasterGain();
  }

  public setAmbientVolume(vol: number): void {
    this.ambientVolume = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 0.28));
    this.applyAmbientGain();
  }

  public setAmbientMuted(muted: boolean): void {
    this.ambientMuted = Boolean(muted);
    this.applyAmbientGain();
  }

  public getAmbientMode(): AmbientDspMode {
    return this.ambientMode;
  }

  public setAmbientMode(mode: AmbientDspMode): void {
    this.ambientMode = mode;
    if (mode === 'off') {
      if (this.workletNode) {
        try {
          this.workletNode.port.postMessage({ mode: 'off', gain: 0 });
        } catch {
          // ignore
        }
      }
      this.stopAmbientFallback();
      return;
    }

    const ctx = this.getOrCreateContext();
    if (!ctx || !this.ambientGain) return;
    void this.ensureAmbientRunning(ctx, mode);
  }

  private async ensureWorkletLoaded(ctx: AudioContext): Promise<boolean> {
    if (this.workletReady) return true;
    if (typeof AudioWorkletNode === 'undefined' || !ctx.audioWorklet?.addModule) {
      return false;
    }
    if (!this.workletLoadPromise) {
      this.workletLoadPromise = ctx.audioWorklet
        .addModule('/audio-dsp.worklet.js')
        .then(() => {
          this.workletReady = true;
          return true;
        })
        .catch(() => false);
    }
    return this.workletLoadPromise;
  }

  private stopAmbientFallback(): void {
    if (this.ambientFallbackCleanup) {
      try {
        this.ambientFallbackCleanup();
      } catch {
        // ignore
      }
      this.ambientFallbackCleanup = null;
    }
  }

  private async ensureAmbientRunning(ctx: AudioContext, mode: AmbientDspMode): Promise<void> {
    if (!this.ambientGain || ctx.state === 'closed') return;
    const loaded = await this.ensureWorkletLoaded(ctx);
    if (this.ambientMode !== mode || (ctx.state as string) === 'closed') return;

    if (loaded) {
      this.stopAmbientFallback();
      try {
        if (!this.workletNode) {
          this.workletNode = new AudioWorkletNode(ctx, 'metalearn-ambient-dsp', {
            numberOfInputs: 0,
            numberOfOutputs: 1,
            outputChannelCount: [2],
          });
          this.workletNode.connect(this.ambientGain);
        }
        this.workletNode.port.postMessage({
          mode,
          gain: this.ambientMuted ? 0 : Math.max(0.08, this.ambientVolume * 0.55),
        });
        this.applyAmbientGain();
        return;
      } catch {
        // Fall through smoothly to WebAudio buffer fallback
      }
    }

    // Graceful WebAudio filter/gain node fallback
    this.stopAmbientFallback();
    try {
      const dur = mode === 'ocean' ? 6 : 4;
      const len = ctx.sampleRate * dur;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      buf.getChannelData(0).set(generateFallbackNoiseChannel(mode, len, ctx.sampleRate));
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = mode === 'forest' ? 'bandpass' : 'lowpass';
      filter.frequency.value =
        mode === 'rain' ? 920 : mode === 'fireplace' ? 540 : mode === 'forest' ? 420 : 680;
      filter.Q.value = mode === 'forest' ? 0.9 : 0.7;
      src.connect(filter);
      filter.connect(this.ambientGain);
      src.start();
      this.ambientFallbackCleanup = () => {
        try {
          src.stop();
          src.disconnect();
          filter.disconnect();
        } catch {
          // ignore
        }
      };
      this.applyAmbientGain();
    } catch {
      // ignore restricted audio environments
    }
  }

  private applyMasterGain(): void {
    if (!this.masterGain || !this.ctx || this.ctx.state === 'closed') return;
    this.masterGain.gain.setTargetAtTime(
      this.muted ? 0.0001 : this.effectiveGain(),
      this.ctx.currentTime,
      0.08
    );
  }

  private applyAmbientGain(): void {
    if (!this.ambientGain || !this.ctx || this.ctx.state === 'closed') return;
    const g = this.ambientMuted || this.ambientMode === 'off' ? 0.0001 : this.effectiveAmbientGain();
    this.ambientGain.gain.setTargetAtTime(g, this.ctx.currentTime, 0.08);
    if (this.workletNode) {
      try {
        this.workletNode.port.postMessage({
          mode: this.ambientMode,
          gain: this.ambientMuted || this.ambientMode === 'off' ? 0 : Math.max(0.08, this.ambientVolume * 0.55),
        });
      } catch {
        // ignore
      }
    }
  }

  public isRunning(): boolean {
    return this.currentLayer !== null;
  }

  public getActivePackId(): string | null {
    return this.currentLayer?.packId ?? null;
  }

  /**
   * Starts a focus BGM soundscape with a smooth 1.5s equal-power crossfade.
   */
  public start(packId: string, crossfadeSec = 1.5): boolean {
    const ctx = this.getOrCreateContext();
    if (!ctx || !this.masterGain) return false;
    const meta = resolveFocusBgmMeta(packId);
    const resolvedId = meta.id;
    const fadeDuration = Math.max(0.2, crossfadeSec);

    if (this.currentLayer) {
      const prev = this.currentLayer;
      this.currentLayer = null;
      const now = ctx.currentTime;
      try {
        prev.gainNode.gain.cancelScheduledValues(now);
        const startVal = Math.max(0.0001, prev.gainNode.gain.value);
        const curve = createEqualPowerCurve(false);
        for (let i = 0; i < curve.length; i += 1) {
          curve[i] = Math.max(0.0001, curve[i] * startVal);
        }
        prev.gainNode.gain.setValueCurveAtTime(curve, now, fadeDuration);
      } catch {
        try {
          prev.gainNode.gain.linearRampToValueAtTime(0.0001, now + fadeDuration);
        } catch {
          // ignore
        }
      }
      window.setTimeout(() => {
        try {
          prev.cleanup();
          prev.gainNode.disconnect();
        } catch {
          // ignore
        }
      }, Math.ceil(fadeDuration * 1000) + 120);
    }

    const layerGain = ctx.createGain();
    const now = ctx.currentTime;
    try {
      layerGain.gain.setValueAtTime(0.0001, now);
      layerGain.gain.setValueCurveAtTime(createEqualPowerCurve(true), now, fadeDuration);
    } catch {
      layerGain.gain.setValueAtTime(0.0001, now);
      layerGain.gain.linearRampToValueAtTime(1.0, now + fadeDuration);
    }
    layerGain.connect(this.masterGain);

    const cleanup = this.buildSoundscape(ctx, layerGain, meta);
    this.currentLayer = { packId: resolvedId, gainNode: layerGain, cleanup };
    this.applyMasterGain();
    return true;
  }

  public stop(fadeSec = 0.45): void {
    const prev = this.currentLayer;
    this.currentLayer = null;
    if (!prev) return;
    if (this.ctx && this.ctx.state !== 'closed') {
      const now = this.ctx.currentTime;
      try {
        prev.gainNode.gain.cancelScheduledValues(now);
        prev.gainNode.gain.setValueAtTime(Math.max(0.0001, prev.gainNode.gain.value), now);
        prev.gainNode.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      } catch {
        // ignore
      }
    }
    window.setTimeout(() => {
      try {
        prev.cleanup();
        prev.gainNode.disconnect();
      } catch {
        // ignore
      }
    }, Math.ceil(fadeSec * 1000) + 80);
  }

  public dispose(): void {
    this.stop(0.05);
    this.stopAmbientFallback();
    if (this.workletNode) {
      try {
        this.workletNode.disconnect();
      } catch {
        // ignore
      }
      this.workletNode = null;
    }
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.close().catch(() => {});
    this.ctx = null;
    this.masterGain = null;
    this.ambientGain = null;
  }

  private compileStepSafe(meta: FocusBgmTrackMeta, step: number, sampleRate: number): BgmCompiledStep {
    if (isWasmMainReady()) {
      try {
        const raw = getWasmSync().audio_compile_bgm_step_json(meta.id, step, sampleRate);
        if (raw && raw.length > 2) {
          return JSON.parse(raw) as BgmCompiledStep;
        }
      } catch {
        // fall through to rich JS chord generator
      }
    }

    const ratios = meta.scaleRatios.length >= 3 ? meta.scaleRatios : [1, 1.25, 1.5, 2.0];
    const chordIdx = step % 4;
    const baseMult = [1, 0.89, 0.75, 0.84][chordIdx];
    const root = meta.rootFreq * baseMult;
    const beatMs = Math.max(2200, Math.round((60000 / Math.max(50, meta.bpm)) * 4));
    const decay = beatMs / 1000;

    const padNotes: BgmCompiledNote[] = [0, 1, 2].map((i) => ({
      freq: root * ratios[i % ratios.length] * (i === 0 ? 0.5 : 1),
      wave: i === 0 ? 'sine' : meta.padWave,
      offset_sec: i * 0.08,
      attack_sec: 0.45,
      decay_sec: decay * 0.9,
      peak_gain: i === 0 ? 0.11 : 0.075,
      sustain_gain: 0.02,
    }));

    const melodyRatio = ratios[(step * 2 + 1) % ratios.length];
    const melodyNote: BgmCompiledNote = {
      freq: root * melodyRatio * 2,
      wave: 'sine',
      offset_sec: 0.55,
      attack_sec: 0.06,
      decay_sec: Math.min(1.6, decay * 0.45),
      peak_gain: 0.055,
      sustain_gain: 0.002,
    };

    return {
      pack_id: meta.id,
      mode: meta.ambientHint,
      noise_type:
        meta.ambientHint === 'ocean'
          ? 'ocean'
          : meta.ambientHint === 'brown' || meta.ambientHint === 'fireplace'
          ? 'brown'
          : meta.ambientHint === 'rain' || meta.ambientHint === 'pink' || meta.ambientHint === 'forest'
          ? 'pink'
          : 'none',
      filter_type: 'lowpass',
      filter_freq: meta.filterFreq,
      filter_q: 0.9,
      bed_gain: 0.14,
      beat_ms: beatMs,
      pad_notes: padNotes,
      melody_note: melodyNote,
    };
  }

  private buildSoundscape(ctx: AudioContext, dest: GainNode, meta: FocusBgmTrackMeta): () => void {
    const disposers: Array<() => void> = [];
    const initStep = this.compileStepSafe(meta, 0, ctx.sampleRate);

    if (initStep.noise_type !== 'none') {
      const dur = initStep.noise_type === 'ocean' ? 6 : 4;
      const len = ctx.sampleRate * dur;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      let filled = false;
      if (isWasmMainReady()) {
        try {
          buf.getChannelData(0).set(
            getWasmSync().audio_generate_noise_bed_f32(initStep.noise_type, len, ctx.sampleRate, 42n)
          );
          filled = true;
        } catch {
          // fall through
        }
      }
      if (!filled) {
        buf.getChannelData(0).set(
          generateFallbackNoiseChannel(meta.ambientHint === 'off' ? 'pink' : meta.ambientHint, len, ctx.sampleRate)
        );
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = initStep.filter_type || 'lowpass';
      filter.frequency.value = initStep.filter_freq;
      filter.Q.value = initStep.filter_q;
      const bedGain = ctx.createGain();
      bedGain.gain.value = initStep.bed_gain;
      src.connect(filter);
      filter.connect(bedGain);
      bedGain.connect(dest);
      src.start();
      disposers.push(() => {
        src.stop();
        src.disconnect();
        filter.disconnect();
        bedGain.disconnect();
      });
    }

    if (initStep.pad_notes.length > 0 || initStep.melody_note) {
      const padFilter = ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.value = initStep.filter_freq;
      padFilter.Q.value = 1.05;
      padFilter.connect(dest);

      let step = 0;
      let activeOscs: Array<{ osc: OscillatorNode; g: GainNode }> = [];
      const triggerChord = () => {
        if (ctx.state !== 'running') return;
        const now = ctx.currentTime;
        activeOscs.forEach(({ osc, g }) => {
          try {
            g.gain.setTargetAtTime(0.0001, now, 0.14);
            osc.stop(now + 0.5);
          } catch {
            // ignore
          }
        });
        activeOscs = [];

        const compiled = this.compileStepSafe(meta, step, ctx.sampleRate);
        const allNotes = compiled.melody_note
          ? [...compiled.pad_notes, compiled.melody_note]
          : compiled.pad_notes;

        for (const note of allNotes) {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = note.wave || 'sine';
          osc.frequency.value = Math.max(40, note.freq);
          const start = now + Math.max(0, note.offset_sec);
          g.gain.setValueAtTime(0.0001, start);
          g.gain.linearRampToValueAtTime(
            Math.max(0.0005, note.peak_gain),
            start + Math.max(0.01, note.attack_sec)
          );
          g.gain.exponentialRampToValueAtTime(
            Math.max(0.0001, note.sustain_gain),
            start + Math.max(0.05, note.attack_sec + note.decay_sec)
          );
          osc.connect(g);
          g.connect(padFilter);
          osc.start(start);
          if (note === compiled.melody_note) {
            osc.stop(start + note.attack_sec + note.decay_sec + 0.1);
          } else {
            activeOscs.push({ osc, g });
          }
        }
        step += 1;
      };

      triggerChord();
      const timer = window.setInterval(triggerChord, Math.max(1500, initStep.beat_ms));
      disposers.push(() => {
        window.clearInterval(timer);
        activeOscs.forEach(({ osc, g }) => {
          try {
            osc.stop();
            osc.disconnect();
            g.disconnect();
          } catch {
            // ignore
          }
        });
        padFilter.disconnect();
      });
    }

    return () => {
      for (const fn of disposers) {
        try {
          fn();
        } catch {
          // ignore
        }
      }
    };
  }
}

export const focusBgmEngine = new FocusBgmEngine();
