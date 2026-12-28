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

export type AmbientLayerId = 'rain' | 'cafe' | 'waves' | 'whitenoise' | 'campfire';

export interface AmbientLayerLevel {
  enabled: boolean;
  volume: number; // 0..1
}

export type AmbientLayersMap = Record<AmbientLayerId, AmbientLayerLevel>;

export const AMBIENT_LAYERS_META: ReadonlyArray<{
  id: AmbientLayerId;
  label: string;
  description: string;
  accentColor: string;
}> = [
  {
    id: 'rain',
    label: 'Mưa rơi',
    description: 'Tiếng mưa rơi êm dịu trên mái hiên thư viện',
    accentColor: '#38BDF8',
  },
  {
    id: 'cafe',
    label: 'Quán cà phê',
    description: 'Âm thanh ấm áp xôn xao nhẹ góc quán quen',
    accentColor: '#D97706',
  },
  {
    id: 'waves',
    label: 'Sóng biển',
    description: 'Nhịp sóng đại dương rì rào giúp thư giãn sâu',
    accentColor: '#0EA5E9',
  },
  {
    id: 'whitenoise',
    label: 'Tiếng ồn trắng',
    description: 'Lọc tạp âm xung quanh giúp tập trung tuyệt đối',
    accentColor: '#94A3B8',
  },
  {
    id: 'campfire',
    label: 'Lửa trại',
    description: 'Tiếng củi nổ tí tách ấm áp cho buổi ôn thi đêm',
    accentColor: '#F97316',
  },
];

export function createDefaultAmbientLayers(): AmbientLayersMap {
  return {
    rain: { enabled: false, volume: 0.45 },
    cafe: { enabled: false, volume: 0.35 },
    waves: { enabled: false, volume: 0.4 },
    whitenoise: { enabled: false, volume: 0.3 },
    campfire: { enabled: false, volume: 0.4 },
  };
}

export type BgmGenre =
  | 'lofi'
  | 'piano'
  | 'synthwave'
  | 'ambient'
  | 'nature'
  | 'epic'
  | 'zen'
  | 'traditional'
  | 'binaural'
  | 'jazz';

export type BgmRarity =
  | 'common'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'mythic'
  | 'supreme'
  | 'limited';

export interface FocusBgmTrackMeta {
  id: string;
  name: string;
  description: string;
  genre: BgmGenre;
  bpm: number;
  rarity: BgmRarity;
  price: number;
  accentColor: string;
  ambientHint: AmbientDspMode;
  rootFreq: number;
  scaleRatios: number[];
  padWave: OscillatorType;
  filterFreq: number;
  moodLabel: string;
  cachedAudioUrl?: string;
}

export const BGM_GENRE_META: ReadonlyArray<{
  id: BgmGenre | 'all';
  label: string;
}> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'lofi', label: 'Lo-fi Chill' },
  { id: 'piano', label: 'Piano Cổ điển' },
  { id: 'synthwave', label: 'Synthwave' },
  { id: 'ambient', label: 'Không gian' },
  { id: 'nature', label: 'Mưa & Thiên nhiên' },
  { id: 'jazz', label: 'Quán Cà Phê' },
  { id: 'epic', label: 'Hùng tráng' },
  { id: 'zen', label: 'Thiền Zen' },
  { id: 'traditional', label: 'Truyền thống' },
  { id: 'binaural', label: 'Sóng Tập trung' },
];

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

/**
 * Preserved 16 canonical tracks (exact length 16 for backward compatibility with existing tests).
 */
export const FOCUS_BGM_CATALOG_16_FALLBACK: FocusBgmTrackMeta[] = [
  {
    id: 'bgm_lofi_hoc_tap',
    name: 'Lo-fi Học Tập Êm Dịu',
    description: 'Hợp âm ấm áp nhịp chậm giúp duy trì mạch tập trung bền bỉ nhiều giờ.',
    genre: 'lofi',
    bpm: 78,
    rarity: 'common',
    price: 0,
    accentColor: '#6366F1',
    ambientHint: 'pink',
    rootFreq: 220,
    scaleRatios: [1, 1.2, 1.5, 1.8, 2.0],
    padWave: 'triangle',
    filterFreq: 780,
    moodLabel: 'Tập trung',
  },
  {
    id: 'bgm_mua_dem_thu_vien',
    name: 'Mưa Đêm Thư Viện',
    description: 'Tiếng mưa rơi bên cửa kính hòa cùng đệm đàn nhẹ giúp giải tỏa căng thẳng.',
    genre: 'nature',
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
    genre: 'piano',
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
    genre: 'nature',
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
    genre: 'nature',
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
    genre: 'nature',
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
    genre: 'jazz',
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
    genre: 'traditional',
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
    genre: 'zen',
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
    genre: 'binaural',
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
    genre: 'binaural',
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
    genre: 'synthwave',
    bpm: 96,
    rarity: 'epic',
    price: 420,
    accentColor: '#E11D48',
    ambientHint: 'off',
    rootFreq: 220,
    scaleRatios: [1, 1.189, 1.335, 1.498, 1.782, 2.0],
    padWave: 'sawtooth',
    filterFreq: 860,
    moodLabel: 'Năng lượng',
  },
  {
    id: 'bgm_cuc_quang_bac_cuc',
    name: 'Cực Quang Bắc Cực',
    description: 'Dải hòa âm trong suốt như dải cực quang giữa bầu trời đêm vùng cực.',
    genre: 'ambient',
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
    genre: 'ambient',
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
    genre: 'binaural',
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
    genre: 'epic',
    bpm: 84,
    rarity: 'mythic',
    price: 900,
    accentColor: '#F59E0B',
    ambientHint: 'binaural_alpha',
    rootFreq: 261.63,
    scaleRatios: [1, 1.122, 1.26, 1.498, 1.682, 1.888, 2.0],
    padWave: 'triangle',
    filterFreq: 1180,
    moodLabel: 'Độc bản',
  },
];

/**
 * 20 additional v6.0 curated focus tracks -> 36 distinct tracks total!
 */
export const FOCUS_BGM_V6_EXPANSION: FocusBgmTrackMeta[] = [
  {
    id: 'bgm_anh_dao_mua_thi',
    name: 'Gió Anh Đào Mùa Thi',
    description: 'Cánh hoa anh đào rơi nhẹ cùng hợp âm dương cầm ngũ cung trong trẻo.',
    genre: 'piano',
    bpm: 74,
    rarity: 'common',
    price: 0,
    accentColor: '#F472B6',
    ambientHint: 'off',
    rootFreq: 277.18,
    scaleRatios: [1, 1.122, 1.335, 1.498, 1.782, 2.0],
    padWave: 'sine',
    filterFreq: 1020,
    moodLabel: 'Nhẹ nhàng',
  },
  {
    id: 'bgm_cyberpunk_mua_neon',
    name: 'Mưa Neon Tokyo 2099',
    description: 'Tiếng mưa thành phố hòa cùng âm trầm điện tử mượt mà và nhịp synth lấp lánh.',
    genre: 'synthwave',
    bpm: 92,
    rarity: 'epic',
    price: 380,
    accentColor: '#EC4899',
    ambientHint: 'rain',
    rootFreq: 196,
    scaleRatios: [1, 1.189, 1.335, 1.498, 1.782, 2.0],
    padWave: 'sawtooth',
    filterFreq: 920,
    moodLabel: 'Tương lai',
  },
  {
    id: 'bgm_hanh_khuc_chinh_phuc',
    name: 'Hành Khúc Phòng Thi',
    description: 'Nhịp trống rền vang có tiết chế và hòa âm mạnh mẽ giúp bật tinh thần quyết tâm.',
    genre: 'epic',
    bpm: 94,
    rarity: 'epic',
    price: 350,
    accentColor: '#EF4444',
    ambientHint: 'off',
    rootFreq: 220,
    scaleRatios: [1, 1.122, 1.25, 1.5, 1.782, 2.0],
    padWave: 'triangle',
    filterFreq: 1080,
    moodLabel: 'Quyết tâm',
  },
  {
    id: 'bgm_hoai_niem_bang_cassette',
    name: 'Hoài Niệm Băng Cassette 90s',
    description: 'Chất âm lo-fi ấm nồng hơi cổ điển với nhịp gõ nhẹ nhàng như buổi chiều mùa thu.',
    genre: 'lofi',
    bpm: 76,
    rarity: 'common',
    price: 0,
    accentColor: '#FB923C',
    ambientHint: 'pink',
    rootFreq: 207.65,
    scaleRatios: [1, 1.2, 1.498, 1.782, 2.0],
    padWave: 'triangle',
    filterFreq: 720,
    moodLabel: 'Hoài niệm',
  },
  {
    id: 'bgm_thu_vien_hoang_gia',
    name: 'Thư Viện Hoàng Gia',
    description: 'Hòa tấu đàn dây ấm áp trang nhã tạo không gian nghiên cứu quý tộc tĩnh lặng.',
    genre: 'piano',
    bpm: 66,
    rarity: 'rare',
    price: 220,
    accentColor: '#CA8A04',
    ambientHint: 'off',
    rootFreq: 246.94,
    scaleRatios: [1, 1.122, 1.26, 1.498, 1.682, 1.888, 2.0],
    padWave: 'triangle',
    filterFreq: 920,
    moodLabel: 'Trang nhã',
  },
  {
    id: 'bgm_sao_truc_suong_som',
    name: 'Sáo Trúc Sương Sớm',
    description: 'Âm sắc sáo trúc thanh thoát hòa cùng nhịp đàn tranh dân tộc nhẹ nhàng.',
    genre: 'traditional',
    bpm: 68,
    rarity: 'rare',
    price: 240,
    accentColor: '#22C55E',
    ambientHint: 'forest',
    rootFreq: 329.63,
    scaleRatios: [1, 1.122, 1.335, 1.498, 1.782, 2.0],
    padWave: 'sine',
    filterFreq: 1180,
    moodLabel: 'Thanh thoát',
  },
  {
    id: 'bgm_espresso_nua_dem',
    name: 'Espresso Nửa Đêm',
    description: 'Hợp âm jazz 7th sâu lắng cùng nhịp lofi êm cho các cú nước rút ôn thi.',
    genre: 'jazz',
    bpm: 84,
    rarity: 'rare',
    price: 200,
    accentColor: '#92400E',
    ambientHint: 'rain',
    rootFreq: 185,
    scaleRatios: [1, 1.189, 1.498, 1.782, 2.12],
    padWave: 'triangle',
    filterFreq: 840,
    moodLabel: 'Tỉnh táo',
  },
  {
    id: 'bgm_vuon_thien_kyoto',
    name: 'Vườn Thiền Kyoto',
    description: 'Chuông chùa ngân xa, nước suối róc rách giúp làm dịu mọi áp lực bài vở.',
    genre: 'zen',
    bpm: 58,
    rarity: 'epic',
    price: 300,
    accentColor: '#0D9488',
    ambientHint: 'forest',
    rootFreq: 220,
    scaleRatios: [1, 1.059, 1.335, 1.498, 1.587, 2.0],
    padWave: 'sine',
    filterFreq: 820,
    moodLabel: 'An yên',
  },
  {
    id: 'bgm_duong_cam_anh_trang',
    name: 'Dương Cầm Ánh Trăng',
    description: 'Giai điệu piano đêm khuya sâu lắng, chậm rãi hỗ trợ tư duy mạch lạc.',
    genre: 'piano',
    bpm: 62,
    rarity: 'common',
    price: 0,
    accentColor: '#60A5FA',
    ambientHint: 'off',
    rootFreq: 233.08,
    scaleRatios: [1, 1.189, 1.335, 1.498, 1.782, 2.0],
    padWave: 'sine',
    filterFreq: 900,
    moodLabel: 'Sâu lắng',
  },
  {
    id: 'bgm_luong_tu_khong_gian',
    name: 'Lăng Kính Lượng Tử',
    description: 'Âm thanh không gian hiện đại kết hợp nhịp đập tinh thể sắc nét đầy cảm hứng.',
    genre: 'ambient',
    bpm: 76,
    rarity: 'legendary',
    price: 560,
    accentColor: '#06B6D4',
    ambientHint: 'binaural_alpha',
    rootFreq: 261.63,
    scaleRatios: [1, 1.25, 1.498, 1.875, 2.25],
    padWave: 'triangle',
    filterFreq: 1040,
    moodLabel: 'Sáng tạo',
  },
  {
    id: 'bgm_hoang_hon_hoc_duong',
    name: 'Hoàng Hôn Học Đường',
    description: 'Nhịp lo-fi nắng chiều ấm áp mang lại cảm giác thân thuộc như giờ tự học sau tan trường.',
    genre: 'lofi',
    bpm: 80,
    rarity: 'common',
    price: 0,
    accentColor: '#F59E0B',
    ambientHint: 'off',
    rootFreq: 246.94,
    scaleRatios: [1, 1.122, 1.26, 1.498, 1.682, 2.0],
    padWave: 'triangle',
    filterFreq: 860,
    moodLabel: 'Ấm áp',
  },
  {
    id: 'bgm_bao_tuyet_bac_au',
    name: 'Dương Cầm Tuyết Bắc Âu',
    description: 'Tiếng phím đàn thanh mảnh trong không gian mùa đông yên tĩnh tuyệt đối.',
    genre: 'piano',
    bpm: 64,
    rarity: 'rare',
    price: 210,
    accentColor: '#93C5FD',
    ambientHint: 'pink',
    rootFreq: 293.66,
    scaleRatios: [1, 1.189, 1.335, 1.498, 1.682, 2.0],
    padWave: 'sine',
    filterFreq: 940,
    moodLabel: 'Trong trẻo',
  },
  {
    id: 'bgm_luot_song_synth_80s',
    name: 'Đại Lộ Ánh Sao 80s',
    description: 'Âm trầm điện tử căng tràn nhịp điệu đều giúp giữ tốc độ làm bài ổn định.',
    genre: 'synthwave',
    bpm: 102,
    rarity: 'epic',
    price: 400,
    accentColor: '#A855F7',
    ambientHint: 'off',
    rootFreq: 174.61,
    scaleRatios: [1, 1.189, 1.335, 1.498, 1.782, 2.0],
    padWave: 'sawtooth',
    filterFreq: 960,
    moodLabel: 'Tăng tốc',
  },
  {
    id: 'bgm_dai_duong_tham_tham',
    name: 'Đại Dương Sâu Thẳm',
    description: 'Tầng âm trầm đại dương êm dịu tách biệt mọi tiếng ồn xung quanh.',
    genre: 'ambient',
    bpm: 56,
    rarity: 'rare',
    price: 230,
    accentColor: '#0284C7',
    ambientHint: 'ocean',
    rootFreq: 155.56,
    scaleRatios: [1, 1.25, 1.5, 1.875, 2.0],
    padWave: 'sine',
    filterFreq: 540,
    moodLabel: 'Sâu thẳm',
  },
  {
    id: 'bgm_lua_phuong_hoang',
    name: 'Khúc Khải Hoàn Phượng Hoàng',
    description: 'Hòa âm rực lửa đầy khí thế cho những cột mốc nước rút về đích.',
    genre: 'epic',
    bpm: 98,
    rarity: 'legendary',
    price: 640,
    accentColor: '#F97316',
    ambientHint: 'fireplace',
    rootFreq: 246.94,
    scaleRatios: [1, 1.122, 1.26, 1.5, 1.782, 2.0],
    padWave: 'sawtooth',
    filterFreq: 1120,
    moodLabel: 'Bùng nổ',
  },
  {
    id: 'bgm_mua_rao_ban_cong',
    name: 'Mưa Rào Ban Công',
    description: 'Tiếng mưa chiều rả rích kết hợp nhịp lo-fi nhẹ nhàng đầy thư thái.',
    genre: 'lofi',
    bpm: 72,
    rarity: 'rare',
    price: 170,
    accentColor: '#38BDF8',
    ambientHint: 'rain',
    rootFreq: 196,
    scaleRatios: [1, 1.2, 1.5, 1.782, 2.0],
    padWave: 'triangle',
    filterFreq: 700,
    moodLabel: 'Thư thái',
  },
  {
    id: 'bgm_dan_bau_que_huong',
    name: 'Đàn Bầu & Trăng Khuya',
    description: 'Giai điệu dân tộc trầm bổng, ngân vang sâu lắng nuôi dưỡng cảm xúc học văn.',
    genre: 'traditional',
    bpm: 64,
    rarity: 'epic',
    price: 310,
    accentColor: '#F43F5E',
    ambientHint: 'off',
    rootFreq: 261.63,
    scaleRatios: [1, 1.122, 1.335, 1.498, 1.682, 2.0],
    padWave: 'sine',
    filterFreq: 1000,
    moodLabel: 'Sâu sắc',
  },
  {
    id: 'bgm_song_gamma_tu_duy',
    name: 'Sóng Tập Trung Tư Duy Toán',
    description: 'Hòa âm cân bằng sạch sẽ tối ưu cho tư duy logic, lập trình và giải đề khó.',
    genre: 'binaural',
    bpm: 78,
    rarity: 'epic',
    price: 390,
    accentColor: '#10B981',
    ambientHint: 'binaural_alpha',
    rootFreq: 216,
    scaleRatios: [1, 1.25, 1.5, 1.875, 2.0],
    padWave: 'sine',
    filterFreq: 740,
    moodLabel: 'Tư duy sâu',
  },
  {
    id: 'bgm_phong_tra_jazz_ha_noi',
    name: 'Phòng Trà Jazz Hà Nội',
    description: 'Nhịp bass điềm đạm và hợp âm phím ấm áp cho những buổi tối ôn luyện chill.',
    genre: 'jazz',
    bpm: 86,
    rarity: 'rare',
    price: 250,
    accentColor: '#EAB308',
    ambientHint: 'fireplace',
    rootFreq: 220,
    scaleRatios: [1, 1.189, 1.498, 1.782, 2.0, 2.245],
    padWave: 'triangle',
    filterFreq: 900,
    moodLabel: 'Ấm cúng',
  },
  {
    id: 'bgm_hac_long_chi_ton',
    name: 'Hắc Long Chí Tôn',
    description: 'Bản phối điện ảnh sâu thẳm uy lực dành riêng cho hành trình chinh phục đỉnh cao.',
    genre: 'epic',
    bpm: 88,
    rarity: 'supreme',
    price: 1200,
    accentColor: '#FACC15',
    ambientHint: 'brown',
    rootFreq: 164.81,
    scaleRatios: [1, 1.122, 1.25, 1.498, 1.682, 2.0],
    padWave: 'sawtooth',
    filterFreq: 1160,
    moodLabel: 'Chí tôn',
  },
];

export const FOCUS_BGM_CATALOG_32: FocusBgmTrackMeta[] = [
  ...FOCUS_BGM_CATALOG_16_FALLBACK,
  ...FOCUS_BGM_V6_EXPANSION,
];

let cachedFullBgmCatalog: FocusBgmTrackMeta[] | null = null;

function inferGenreFromId(id: string, ambientHint: AmbientDspMode): BgmGenre {
  const s = id.toLowerCase();
  if (s.includes('lofi') || s.includes('cassette')) return 'lofi';
  if (s.includes('piano') || s.includes('duong_cam') || s.includes('hoang_gia')) return 'piano';
  if (s.includes('synth') || s.includes('cyber') || s.includes('80s')) return 'synthwave';
  if (s.includes('cafe') || s.includes('jazz') || s.includes('espresso')) return 'jazz';
  if (s.includes('dan_tranh') || s.includes('dan_bau') || s.includes('sao_truc')) return 'traditional';
  if (s.includes('zen') || s.includes('thien') || s.includes('kyoto')) return 'zen';
  if (s.includes('giao_huong') || s.includes('hanh_khuc') || s.includes('phuong_hoang') || s.includes('hac_long')) return 'epic';
  if (ambientHint === 'binaural_alpha' || ambientHint === 'binaural_theta' || s.includes('song_')) return 'binaural';
  if (ambientHint === 'rain' || ambientHint === 'ocean' || ambientHint === 'forest' || ambientHint === 'fireplace') return 'nature';
  return 'ambient';
}

/**
 * Returns the complete expanded Focus BGM library (36+ curated tracks + legacy catalog IDs).
 */
export function getFocusBgmCatalog(): FocusBgmTrackMeta[] {
  if (cachedFullBgmCatalog) return cachedFullBgmCatalog;

  const byId = new Map<string, FocusBgmTrackMeta>();

  // 1. Seed all 36 curated v6 tracks first so rich genres & descriptions take precedence
  for (const track of FOCUS_BGM_CATALOG_32) {
    byId.set(track.id, track);
  }

  // 2. Merge existing WASM/legacy catalog packs (preserving 100% of legacy IDs)
  for (const p of BGM_PACKS_CATALOG) {
    if (byId.has(p.id)) continue;
    const ambientHint: AmbientDspMode =
      p.config?.noiseType === 'ocean'
        ? 'ocean'
        : p.config?.noiseType === 'brown'
        ? 'brown'
        : p.config?.noiseType === 'pink'
        ? 'pink'
        : 'off';
    byId.set(p.id, {
      id: p.id,
      name: p.name,
      description: p.description,
      genre: inferGenreFromId(p.id, ambientHint),
      bpm: p.config?.bpm ?? 72,
      rarity: p.rarity,
      price: p.price,
      accentColor: p.config?.accentColor ?? '#6366F1',
      ambientHint,
      rootFreq: p.config?.rootFreq ?? 220,
      scaleRatios: p.config?.scaleRatios?.length ? p.config.scaleRatios : [1, 1.25, 1.5, 2.0],
      padWave: p.config?.padWave ?? 'sine',
      filterFreq: p.config?.filterFreq ?? 760,
      moodLabel: 'Tập trung',
    });
  }

  // 3. Merge any extra WASM catalog exports cleanly
  if (isWasmMainReady()) {
    try {
      const wasm = getWasmSync() as unknown as Record<string, ((...a: unknown[]) => unknown) | undefined>;
      const raw = wasm.audio_bgm_catalog_json?.();
      if (typeof raw === 'string' && raw.length > 2) {
        const parsed = JSON.parse(raw) as Array<Partial<FocusBgmTrackMeta>>;
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (!item.id || !item.name || byId.has(item.id)) continue;
            const ambientHint = (item.ambientHint as AmbientDspMode) || 'off';
            byId.set(item.id, {
              id: item.id,
              name: item.name,
              description: item.description || 'Nhạc nền học tập tập trung.',
              genre: item.genre || inferGenreFromId(item.id, ambientHint),
              bpm: item.bpm ?? 72,
              rarity: (item.rarity as BgmRarity) || 'common',
              price: typeof item.price === 'number' ? item.price : 0,
              accentColor: item.accentColor || '#6366F1',
              ambientHint,
              rootFreq: item.rootFreq ?? 220,
              scaleRatios: item.scaleRatios?.length ? item.scaleRatios : [1, 1.25, 1.5, 2.0],
              padWave: item.padWave || 'sine',
              filterFreq: item.filterFreq ?? 760,
              moodLabel: item.moodLabel || 'Tập trung',
            });
          }
        }
      }
    } catch {
      // fall through cleanly
    }
  }

  cachedFullBgmCatalog = Array.from(byId.values());
  return cachedFullBgmCatalog;
}

/**
 * Backward-compatible alias returning the expanded 36+ Focus BGM catalog.
 */
export function getFocusBgmCatalog16(): FocusBgmTrackMeta[] {
  return getFocusBgmCatalog();
}

export function resolveFocusBgmMeta(packId?: string | null): FocusBgmTrackMeta {
  const catalog = getFocusBgmCatalog();
  if (packId) {
    const found = catalog.find((p) => p.id === packId);
    if (found) return found;
    const legacy = getBgmPackById(packId);
    if (legacy) {
      const ambientHint: AmbientDspMode =
        legacy.config.noiseType === 'ocean'
          ? 'ocean'
          : legacy.config.noiseType === 'brown'
          ? 'brown'
          : 'pink';
      return {
        id: legacy.id,
        name: legacy.name,
        description: legacy.description,
        genre: inferGenreFromId(legacy.id, ambientHint),
        bpm: legacy.config.bpm,
        rarity: legacy.rarity,
        price: legacy.price,
        accentColor: legacy.config.accentColor,
        ambientHint,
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

const BGM_TRACK_CACHE_NAME = 'metalearn-bgm-tracks-v1';

/**
 * Loads an optional audio track URL with Cache Storage persistence for seamless replay.
 */
export async function loadCachedBgmTrackBuffer(
  ctx: AudioContext,
  url: string,
): Promise<AudioBuffer | null> {
  try {
    let raw: ArrayBuffer | null = null;
    if (typeof caches !== 'undefined') {
      try {
        const cache = await caches.open(BGM_TRACK_CACHE_NAME);
        const hit = await cache.match(url);
        if (hit) {
          raw = await hit.arrayBuffer();
        } else {
          const resp = await fetch(url);
          if (resp.ok) {
            await cache.put(url, resp.clone());
            raw = await resp.arrayBuffer();
          }
        }
      } catch {
        // fall back to plain fetch
      }
    }
    if (!raw) {
      const resp = await fetch(url);
      if (!resp.ok) return null;
      raw = await resp.arrayBuffer();
    }
    if (!raw || raw.byteLength < 64) return null;
    return await ctx.decodeAudioData(raw.slice(0));
  } catch {
    return null;
  }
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
  sampleRate: number,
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

function createHiHatNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const length = Math.max(256, Math.floor(ctx.sampleRate * 0.06));
  const buf = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let seed = 987654321 >>> 0;
  for (let i = 0; i < length; i += 1) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    const white = ((seed >>> 0) / 4294967296) * 2 - 1;
    const env = Math.pow(1 - i / length, 2.4);
    data[i] = white * env;
  }
  return buf;
}

function createStereoPannerSafe(ctx: AudioContext, pan: number): AudioNode | null {
  if (typeof ctx.createStereoPanner === 'function') {
    try {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      return p;
    } catch {
      return null;
    }
  }
  return null;
}

export class FocusBgmEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private ambientGain: GainNode | null = null;
  private currentLayer: ActiveLayer | null = null;
  private pendingTimers = new Set<number>();
  private hiHatBuffer: AudioBuffer | null = null;
  private mediaElementSources = new WeakMap<HTMLAudioElement, MediaElementAudioSourceNode>();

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

  // Multi-layer simultaneous ambient mixer (rain, cafe, waves, whitenoise, campfire)
  private ambientLayersState: AmbientLayersMap = createDefaultAmbientLayers();
  private ambientLayerNodes = new Map<
    AmbientLayerId,
    { gain: GainNode; cleanup: () => void }
  >();
  private ambientMultiMasterGain: GainNode | null = null;

  private getOrCreateContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const w = window as WebkitAudioWindow;
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    if (!Ctor) return null;
    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        this.ctx = new Ctor();
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 256;
        this.analyser.smoothingTimeConstant = 0.78;
        this.analyser.connect(this.ctx.destination);

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0.0001 : this.effectiveGain();
        this.masterGain.connect(this.analyser);

        this.ambientGain = this.ctx.createGain();
        this.ambientGain.gain.value = this.ambientMuted ? 0.0001 : this.effectiveAmbientGain();
        this.ambientGain.connect(this.ctx.destination);

        this.ambientMultiMasterGain = this.ctx.createGain();
        this.ambientMultiMasterGain.gain.value = this.ambientMuted
          ? 0.0001
          : this.effectiveAmbientGain();
        this.ambientMultiMasterGain.connect(this.ctx.destination);

        this.hiHatBuffer = null;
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

  /**
   * Returns the live master `AnalyserNode` (`fftSize = 256`, `smoothingTimeConstant = 0.78`)
   * for Beat-Sync & Mini Audio Visualizer.
   */
  public getAnalyserNode(): AnalyserNode | null {
    const ctx = this.getOrCreateContext();
    if (!ctx) return null;
    return this.analyser;
  }

  /**
   * Connects an `HTMLAudioElement` (custom/streamed audio) into the shared master `AnalyserNode`
   * so Beat-Sync & spectrum bars react to BOTH built-in BGM synth AND custom streams!
   */
  public attachHtmlAudioElement(el: HTMLAudioElement): AnalyserNode | null {
    const ctx = this.getOrCreateContext();
    if (!ctx || !this.analyser) return null;
    // Only route CORS-compatible elements so cross-origin streams without ACAO never silence
    if (el.crossOrigin !== 'anonymous') return this.analyser;

    let src = this.mediaElementSources.get(el);
    if (!src) {
      try {
        src = ctx.createMediaElementSource(el);
        src.connect(this.analyser);
        this.mediaElementSources.set(el, src);
      } catch {
        return this.analyser;
      }
    }
    return this.analyser;
  }

  private effectiveGain(): number {
    return Math.max(0.0001, Math.min(0.48, this.volume * 0.36));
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
    this.syncMultiAmbientMasterGain();
  }

  public setAmbientMuted(muted: boolean): void {
    this.ambientMuted = Boolean(muted);
    this.applyAmbientGain();
    this.syncMultiAmbientMasterGain();
  }

  /**
   * Synchronizes all 5 independent ambient soundscape layers simultaneously
   * (`rain`, `cafe`, `waves`, `whitenoise`, `campfire`) without stopping active BGM/YouTube.
   */
  public syncAmbientLayers(layers: AmbientLayersMap): void {
    this.ambientLayersState = {
      rain: { ...layers.rain },
      cafe: { ...layers.cafe },
      waves: { ...layers.waves },
      whitenoise: { ...layers.whitenoise },
      campfire: { ...layers.campfire },
    };

    const anyEnabled = (Object.keys(this.ambientLayersState) as AmbientLayerId[]).some(
      (id) => this.ambientLayersState[id].enabled && this.ambientLayersState[id].volume > 0.01,
    );

    if (!anyEnabled) {
      this.stopAllAmbientLayerNodes();
      return;
    }

    const ctx = this.getOrCreateContext();
    if (!ctx || !this.ambientMultiMasterGain) return;
    this.syncMultiAmbientMasterGain();

    for (const id of Object.keys(this.ambientLayersState) as AmbientLayerId[]) {
      const cfg = this.ambientLayersState[id];
      const shouldRun = cfg.enabled && cfg.volume > 0.01;
      const existing = this.ambientLayerNodes.get(id);

      if (!shouldRun) {
        if (existing) {
          existing.cleanup();
          this.ambientLayerNodes.delete(id);
        }
        continue;
      }

      const targetVol = Math.max(0.001, Math.min(0.95, cfg.volume * 0.72));
      if (existing) {
        try {
          existing.gain.gain.setTargetAtTime(targetVol, ctx.currentTime, 0.06);
        } catch {
          existing.gain.gain.value = targetVol;
        }
      } else {
        const created = this.spawnAmbientLayerNode(ctx, this.ambientMultiMasterGain, id, targetVol);
        if (created) {
          this.ambientLayerNodes.set(id, created);
        }
      }
    }
  }

  private syncMultiAmbientMasterGain(): void {
    if (!this.ambientMultiMasterGain || !this.ctx || this.ctx.state === 'closed') return;
    const g = this.ambientMuted ? 0.0001 : this.effectiveAmbientGain();
    try {
      this.ambientMultiMasterGain.gain.setTargetAtTime(g, this.ctx.currentTime, 0.06);
    } catch {
      this.ambientMultiMasterGain.gain.value = g;
    }
  }

  private stopAllAmbientLayerNodes(): void {
    for (const [, entry] of this.ambientLayerNodes) {
      try {
        entry.cleanup();
      } catch {
        // ignore
      }
    }
    this.ambientLayerNodes.clear();
  }

  private spawnAmbientLayerNode(
    ctx: AudioContext,
    dest: GainNode,
    id: AmbientLayerId,
    initialGain: number,
  ): { gain: GainNode; cleanup: () => void } | null {
    try {
      const durSec = id === 'waves' ? 6 : 4;
      const len = Math.max(2048, Math.floor(ctx.sampleRate * durSec));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);

      if (id === 'whitenoise') {
        let seed = 0x51a7_3319 >>> 0;
        for (let i = 0; i < len; i += 1) {
          seed ^= seed << 13;
          seed ^= seed >>> 17;
          seed ^= seed << 5;
          data[i] = (((seed >>> 0) / 4294967296) * 2 - 1) * 0.34;
        }
      } else if (id === 'cafe') {
        // Warm pink murmur modulated slowly to feel like gentle coffee-shop ambience
        const pink = generateFallbackNoiseChannel('pink', len, ctx.sampleRate);
        for (let i = 0; i < len; i += 1) {
          const t = i / ctx.sampleRate;
          const mod = 0.68 + 0.2 * Math.sin(t * 1.9) + 0.12 * Math.sin(t * 4.3);
          data[i] = pink[i] * mod * 0.85;
        }
      } else {
        const mappedMode: AmbientDspMode =
          id === 'rain' ? 'rain' : id === 'waves' ? 'ocean' : 'fireplace';
        data.set(generateFallbackNoiseChannel(mappedMode, len, ctx.sampleRate));
      }

      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      if (id === 'rain') {
        filter.type = 'bandpass';
        filter.frequency.value = 1150;
        filter.Q.value = 0.65;
      } else if (id === 'cafe') {
        filter.type = 'bandpass';
        filter.frequency.value = 620;
        filter.Q.value = 0.9;
      } else if (id === 'waves') {
        filter.type = 'lowpass';
        filter.frequency.value = 540;
        filter.Q.value = 0.7;
      } else if (id === 'campfire') {
        filter.type = 'lowpass';
        filter.frequency.value = 780;
        filter.Q.value = 0.85;
      } else {
        filter.type = 'lowpass';
        filter.frequency.value = 3400;
        filter.Q.value = 0.5;
      }

      const layerGain = ctx.createGain();
      layerGain.gain.value = initialGain;

      src.connect(filter);
      filter.connect(layerGain);
      layerGain.connect(dest);
      src.start();

      return {
        gain: layerGain,
        cleanup: () => {
          try {
            src.stop();
          } catch {
            // ignore
          }
          try {
            src.disconnect();
            filter.disconnect();
            layerGain.disconnect();
          } catch {
            // ignore
          }
        },
      };
    } catch {
      return null;
    }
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
    this.stopAllAmbientLayerNodes();
    if (this.ambientMultiMasterGain) {
      try {
        this.ambientMultiMasterGain.disconnect();
      } catch {
        // ignore
      }
      this.ambientMultiMasterGain = null;
    }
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
    this.stopAllAmbientLayerNodes();
    if (this.ambientMultiMasterGain) {
      try {
        this.ambientMultiMasterGain.disconnect();
      } catch {
        // ignore
      }
      this.ambientMultiMasterGain = null;
    }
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
    this.stopAllAmbientLayerNodes();
    if (this.ambientMultiMasterGain) {
      try {
        this.ambientMultiMasterGain.disconnect();
      } catch {
        // ignore
      }
      this.ambientMultiMasterGain = null;
    }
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
      0.08,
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
          gain:
            this.ambientMuted || this.ambientMode === 'off'
              ? 0
              : Math.max(0.08, this.ambientVolume * 0.55),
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

  private scheduleTimer(fn: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      this.pendingTimers.delete(id);
      fn();
    }, ms);
    this.pendingTimers.add(id);
  }

  /**
   * Starts a focus BGM soundscape with a smooth 1.5s equal-power crossfade.
   * Supports optional Cache Storage audio tracks (`meta.cachedAudioUrl`) or lush stereo synthesis.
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
      this.scheduleTimer(() => {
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

    // Optional cached audio track overlay (if track defines a Cache Storage audio URL)
    if (meta.cachedAudioUrl) {
      const targetLayer = this.currentLayer;
      void loadCachedBgmTrackBuffer(ctx, meta.cachedAudioUrl).then((audioBuf) => {
        if (!audioBuf || this.currentLayer !== targetLayer || ctx.state === 'closed') return;
        try {
          const src = ctx.createBufferSource();
          src.buffer = audioBuf;
          src.loop = true;
          const fileGain = ctx.createGain();
          fileGain.gain.value = 0.85;
          src.connect(fileGain);
          fileGain.connect(layerGain);
          src.start();
          const prevCleanup = targetLayer.cleanup;
          targetLayer.cleanup = () => {
            try {
              src.stop();
              src.disconnect();
              fileGain.disconnect();
            } catch {
              // ignore
            }
            prevCleanup();
          };
        } catch {
          // keep synthesized soundscape seamlessly
        }
      });
    }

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
    this.scheduleTimer(() => {
      try {
        prev.cleanup();
        prev.gainNode.disconnect();
      } catch {
        // ignore
      }
    }, Math.ceil(fadeSec * 1000) + 80);
  }

  public dispose(): void {
    for (const id of this.pendingTimers) {
      window.clearTimeout(id);
    }
    this.pendingTimers.clear();
    if (this.currentLayer) {
      try {
        this.currentLayer.cleanup();
        this.currentLayer.gainNode.disconnect();
      } catch {
        // ignore
      }
      this.currentLayer = null;
    }
    this.stopAmbientFallback();
    this.stopAllAmbientLayerNodes();
    if (this.ambientMultiMasterGain) {
      try {
        this.ambientMultiMasterGain.disconnect();
      } catch {
        // ignore
      }
      this.ambientMultiMasterGain = null;
    }
    if (this.workletNode) {
      try {
        this.workletNode.disconnect();
      } catch {
        // ignore
      }
      this.workletNode = null;
    }
    if (this.analyser) {
      try {
        this.analyser.disconnect();
      } catch {
        // ignore
      }
      this.analyser = null;
    }
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.close().catch(() => {});
    this.ctx = null;
    this.masterGain = null;
    this.ambientGain = null;
    this.hiHatBuffer = null;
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
    const progressions: Record<BgmGenre, number[]> = {
      lofi: [1, 0.89, 0.75, 0.84],
      jazz: [1, 0.89, 1.122, 0.84],
      piano: [1, 0.75, 0.84, 0.89],
      synthwave: [1, 0.84, 0.75, 0.944],
      epic: [1, 0.794, 0.89, 0.75],
      traditional: [1, 1.122, 0.89, 1],
      zen: [1, 0.89, 0.75, 1],
      ambient: [1, 0.84, 0.75, 0.89],
      nature: [1, 0.89, 0.75, 0.84],
      binaural: [1, 0.944, 0.89, 1],
    };
    const prog = progressions[meta.genre] ?? progressions.lofi;
    const baseMult = prog[step % prog.length];
    const root = meta.rootFreq * baseMult;
    const beatMs = Math.max(1800, Math.round((60000 / Math.max(50, meta.bpm)) * 4));
    const decay = beatMs / 1000;

    const padNotes: BgmCompiledNote[] = [0, 1, 2].map((i) => ({
      freq: root * ratios[i % ratios.length] * (i === 0 ? 0.5 : 1),
      wave: i === 0 ? 'sine' : meta.padWave,
      offset_sec: i * 0.06,
      attack_sec: meta.genre === 'piano' ? 0.04 : 0.35,
      decay_sec: decay * 0.92,
      peak_gain: i === 0 ? 0.13 : 0.085,
      sustain_gain: 0.018,
    }));

    const melodyRatio = ratios[(step * 2 + 1) % ratios.length];
    const melodyNote: BgmCompiledNote = {
      freq: root * melodyRatio * (meta.genre === 'traditional' ? 2 : 1.5),
      wave: meta.genre === 'synthwave' ? 'triangle' : 'sine',
      offset_sec: meta.genre === 'piano' ? 0.25 : 0.5,
      attack_sec: meta.genre === 'traditional' ? 0.012 : 0.045,
      decay_sec: Math.min(1.6, decay * 0.48),
      peak_gain: meta.genre === 'traditional' ? 0.095 : 0.068,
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
      filter_q: meta.genre === 'synthwave' ? 1.8 : 0.95,
      bed_gain: 0.12,
      beat_ms: beatMs,
      pad_notes: padNotes,
      melody_note: melodyNote,
    };
  }

  private buildSoundscape(ctx: AudioContext, dest: GainNode, meta: FocusBgmTrackMeta): () => void {
    let disposed = false;
    const disposers: Array<() => void> = [];
    const liveNodes = new Set<AudioNode>();

    const trackNode = <T extends AudioNode>(node: T): T => {
      liveNodes.add(node);
      return node;
    };

    const releaseNodes = (nodes: AudioNode[]) => {
      for (const n of nodes) {
        liveNodes.delete(n);
        try {
          n.disconnect();
        } catch {
          // ignore
        }
      }
    };

    const initStep = this.compileStepSafe(meta, 0, ctx.sampleRate);

    // 1. Optional atmospheric texture bed (rain / ocean / pink / brown / lo-fi warmth)
    if (initStep.noise_type !== 'none') {
      const dur = initStep.noise_type === 'ocean' ? 6 : 4;
      const len = ctx.sampleRate * dur;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      let filled = false;
      if (isWasmMainReady()) {
        try {
          buf.getChannelData(0).set(
            getWasmSync().audio_generate_noise_bed_f32(initStep.noise_type, len, ctx.sampleRate, 42n),
          );
          filled = true;
        } catch {
          // fall through
        }
      }
      if (!filled) {
        buf.getChannelData(0).set(
          generateFallbackNoiseChannel(
            meta.ambientHint === 'off' ? 'pink' : meta.ambientHint,
            len,
            ctx.sampleRate,
          ),
        );
      }
      const src = trackNode(ctx.createBufferSource());
      src.buffer = buf;
      src.loop = true;
      const filter = trackNode(ctx.createBiquadFilter());
      filter.type = initStep.filter_type || 'lowpass';
      filter.frequency.value = initStep.filter_freq;
      filter.Q.value = initStep.filter_q;
      const bedGain = trackNode(ctx.createGain());
      bedGain.gain.value = initStep.bed_gain;
      src.connect(filter);
      filter.connect(bedGain);
      bedGain.connect(dest);
      src.start();
      disposers.push(() => {
        try {
          src.stop();
        } catch {
          // ignore
        }
        releaseNodes([src, filter, bedGain]);
      });
    }

    // 2. True stereo binaural carrier for Alpha (10Hz) / Theta (6Hz) tracks
    if (meta.ambientHint === 'binaural_alpha' || meta.ambientHint === 'binaural_theta') {
      const baseHz = meta.ambientHint === 'binaural_alpha' ? 200 : 180;
      const offsetHz = meta.ambientHint === 'binaural_alpha' ? 10 : 6;
      const oscL = trackNode(ctx.createOscillator());
      const oscR = trackNode(ctx.createOscillator());
      const gainL = trackNode(ctx.createGain());
      const gainR = trackNode(ctx.createGain());
      const panL = createStereoPannerSafe(ctx, -0.85);
      const panR = createStereoPannerSafe(ctx, 0.85);
      if (panL) trackNode(panL);
      if (panR) trackNode(panR);

      oscL.type = 'sine';
      oscR.type = 'sine';
      oscL.frequency.value = baseHz;
      oscR.frequency.value = baseHz + offsetHz;
      gainL.gain.value = 0.045;
      gainR.gain.value = 0.045;

      oscL.connect(gainL);
      oscR.connect(gainR);
      if (panL && panR) {
        gainL.connect(panL);
        panL.connect(dest);
        gainR.connect(panR);
        panR.connect(dest);
      } else {
        gainL.connect(dest);
        gainR.connect(dest);
      }
      oscL.start();
      oscR.start();
      disposers.push(() => {
        try {
          oscL.stop();
          oscR.stop();
        } catch {
          // ignore
        }
        releaseNodes([oscL, oscR, gainL, gainR, ...(panL ? [panL] : []), ...(panR ? [panR] : [])]);
      });
    }

    // 3. Shared stereo bus filter for warm chords + arpeggio
    const padFilter = trackNode(ctx.createBiquadFilter());
    padFilter.type = 'lowpass';
    padFilter.frequency.value = initStep.filter_freq;
    padFilter.Q.value = meta.genre === 'synthwave' ? 2.1 : 1.05;
    padFilter.connect(dest);

    const bassBus = trackNode(ctx.createBiquadFilter());
    bassBus.type = 'lowpass';
    bassBus.frequency.value = 210;
    bassBus.Q.value = 0.85;
    bassBus.connect(dest);

    if (!this.hiHatBuffer || this.hiHatBuffer.sampleRate !== ctx.sampleRate) {
      this.hiHatBuffer = createHiHatNoiseBuffer(ctx);
    }
    const hatBuf = this.hiHatBuffer;

    let step = 0;
    const quarterMs = Math.max(420, Math.round(60000 / Math.max(52, meta.bpm)));
    const barMs = quarterMs * 4;

    const triggerSoftKick = (startTime: number, punch: number) => {
      const osc = trackNode(ctx.createOscillator());
      const g = trackNode(ctx.createGain());
      osc.type = 'sine';
      osc.frequency.setValueAtTime(118, startTime);
      osc.frequency.exponentialRampToValueAtTime(44, startTime + 0.14);
      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(punch, startTime + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.24);
      osc.connect(g);
      g.connect(bassBus);
      osc.onended = () => releaseNodes([osc, g]);
      osc.start(startTime);
      osc.stop(startTime + 0.26);
    };

    const triggerSoftHat = (startTime: number, level: number) => {
      if (!hatBuf) return;
      const src = trackNode(ctx.createBufferSource());
      src.buffer = hatBuf;
      const hp = trackNode(ctx.createBiquadFilter());
      hp.type = 'highpass';
      hp.frequency.value = meta.genre === 'lofi' || meta.genre === 'jazz' ? 4800 : 6200;
      const g = trackNode(ctx.createGain());
      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(level, startTime + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.055);
      src.connect(hp);
      hp.connect(g);
      g.connect(dest);
      src.onended = () => releaseNodes([src, hp, g]);
      src.start(startTime);
      src.stop(startTime + 0.065);
    };

    const triggerPluckOrArp = (
      startTime: number,
      freq: number,
      wave: OscillatorType,
      peak: number,
      decaySec: number,
      panVal: number,
    ) => {
      const osc = trackNode(ctx.createOscillator());
      const g = trackNode(ctx.createGain());
      const pan = createStereoPannerSafe(ctx, panVal);
      if (pan) trackNode(pan);

      osc.type = wave;
      osc.frequency.setValueAtTime(Math.max(60, freq), startTime);
      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(peak, startTime + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + Math.max(0.12, decaySec));
      osc.connect(g);
      if (pan) {
        g.connect(pan);
        pan.connect(padFilter);
      } else {
        g.connect(padFilter);
      }
      osc.onended = () => releaseNodes([osc, g, ...(pan ? [pan] : [])]);
      osc.start(startTime);
      osc.stop(startTime + decaySec + 0.05);
    };

    const triggerBar = () => {
      if (disposed || ctx.state !== 'running') return;
      const now = ctx.currentTime + 0.015;
      const compiled = this.compileStepSafe(meta, step, ctx.sampleRate);
      const qSec = quarterMs / 1000;
      const barSec = barMs / 1000;

      // Subtle filter breathing for synthwave & cosmic ambient
      if (meta.genre === 'synthwave' || meta.genre === 'ambient') {
        try {
          padFilter.frequency.setValueAtTime(meta.filterFreq * 0.85, now);
          padFilter.frequency.linearRampToValueAtTime(meta.filterFreq * 1.35, now + barSec * 0.5);
          padFilter.frequency.linearRampToValueAtTime(meta.filterFreq * 0.85, now + barSec);
        } catch {
          // ignore
        }
      }

      // A. Warm stereo detuned pad chords (cleanly bounded stop time -> zero dangling nodes!)
      compiled.pad_notes.forEach((note, idx) => {
        const start = now + Math.max(0, note.offset_sec);
        const dur = Math.min(barSec * 1.08, Math.max(0.4, note.attack_sec + note.decay_sec));
        const panOffset = idx === 0 ? 0 : idx % 2 === 1 ? -0.35 : 0.35;
        const osc = trackNode(ctx.createOscillator());
        const g = trackNode(ctx.createGain());
        const pan = createStereoPannerSafe(ctx, panOffset);
        if (pan) trackNode(pan);

        osc.type = note.wave || 'sine';
        osc.frequency.setValueAtTime(Math.max(40, note.freq), start);
        if (idx > 0) {
          osc.detune.setValueAtTime(idx % 2 === 1 ? -4.5 : 4.5, start);
        }
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(
          Math.max(0.001, note.peak_gain),
          start + Math.max(0.02, note.attack_sec),
        );
        g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        osc.connect(g);
        if (pan) {
          g.connect(pan);
          pan.connect(padFilter);
        } else {
          g.connect(padFilter);
        }
        osc.onended = () => releaseNodes([osc, g, ...(pan ? [pan] : [])]);
        osc.start(start);
        osc.stop(start + dur + 0.06);
      });

      // B. Warm bass pulse (drives rich musical feel AND authentic Beat-Sync bass energy)
      const rootNote = compiled.pad_notes[0]?.freq ?? meta.rootFreq * 0.5;
      const bassFreq = Math.max(48, Math.min(130, rootNote));
      if (meta.genre === 'lofi' || meta.genre === 'jazz') {
        triggerSoftKick(now, 0.28);
        triggerSoftKick(now + qSec * 2, 0.22);
        triggerSoftHat(now + qSec * 0.5, 0.055);
        triggerSoftHat(now + qSec * 1.5, 0.048);
        triggerSoftHat(now + qSec * 2.5, 0.055);
        triggerSoftHat(now + qSec * 3.5, 0.052);
      } else if (meta.genre === 'synthwave') {
        for (let b = 0; b < 4; b += 1) {
          triggerSoftKick(now + qSec * b, b % 2 === 0 ? 0.3 : 0.22);
          triggerSoftHat(now + qSec * (b + 0.5), 0.06);
        }
        // Driving analog bass pulse
        for (let e = 0; e < 8; e += 1) {
          const osc = trackNode(ctx.createOscillator());
          const g = trackNode(ctx.createGain());
          const t = now + qSec * e * 0.5;
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(bassFreq * (e % 4 === 3 ? 1.122 : 1), t);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.11, t + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0001, t + qSec * 0.42);
          osc.connect(g);
          g.connect(bassBus);
          osc.onended = () => releaseNodes([osc, g]);
          osc.start(t);
          osc.stop(t + qSec * 0.45);
        }
      } else if (meta.genre === 'epic') {
        triggerSoftKick(now, 0.34);
        triggerSoftKick(now + qSec * 1.5, 0.24);
        triggerSoftKick(now + qSec * 2.5, 0.28);
        triggerSoftHat(now + qSec * 1, 0.05);
        triggerSoftHat(now + qSec * 3, 0.055);
      } else {
        // Gentle sub-bass heartbeat for piano, ambient, zen, traditional, binaural, nature
        const osc = trackNode(ctx.createOscillator());
        const g = trackNode(ctx.createGain());
        osc.type = 'sine';
        osc.frequency.setValueAtTime(bassFreq, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.15, now + 0.16);
        g.gain.exponentialRampToValueAtTime(0.0001, now + Math.min(2.2, barSec * 0.8));
        osc.connect(g);
        g.connect(bassBus);
        osc.onended = () => releaseNodes([osc, g]);
        osc.start(now);
        osc.stop(now + Math.min(2.3, barSec * 0.85));
      }

      // C. Genre melody / arpeggio motif
      const ratios = meta.scaleRatios.length >= 3 ? meta.scaleRatios : [1, 1.25, 1.5, 2.0];
      if (meta.genre === 'piano' || meta.genre === 'traditional') {
        for (let k = 0; k < 4; k += 1) {
          const r = ratios[(step + k) % ratios.length];
          const freq = meta.rootFreq * r * (k === 3 ? 2 : 1);
          triggerPluckOrArp(
            now + qSec * k * 0.85,
            freq,
            meta.genre === 'traditional' ? 'triangle' : 'sine',
            meta.genre === 'traditional' ? 0.09 : 0.075,
            meta.genre === 'traditional' ? 0.72 : 1.15,
            (k % 2 === 0 ? -1 : 1) * 0.28,
          );
        }
      } else if (meta.genre === 'synthwave') {
        for (let k = 0; k < 4; k += 1) {
          const r = ratios[(step * 2 + k) % ratios.length];
          triggerPluckOrArp(
            now + qSec * k * 0.75,
            meta.rootFreq * r * 1.5,
            'triangle',
            0.065,
            0.38,
            (k % 2 === 0 ? -1 : 1) * 0.4,
          );
        }
      } else if (compiled.melody_note) {
        triggerPluckOrArp(
          now + Math.max(0.1, compiled.melody_note.offset_sec),
          compiled.melody_note.freq,
          compiled.melody_note.wave || 'sine',
          compiled.melody_note.peak_gain,
          Math.max(0.5, compiled.melody_note.decay_sec),
          step % 2 === 0 ? -0.25 : 0.25,
        );
      }

      step += 1;
    };

    triggerBar();
    const timer = window.setInterval(triggerBar, Math.max(1500, barMs));
    disposers.push(() => {
      disposed = true;
      window.clearInterval(timer);
      for (const node of Array.from(liveNodes)) {
        try {
          if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
            (node as AudioScheduledSourceNode).stop();
          }
        } catch {
          // ignore
        }
        try {
          node.disconnect();
        } catch {
          // ignore
        }
      }
      liveNodes.clear();
    });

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
