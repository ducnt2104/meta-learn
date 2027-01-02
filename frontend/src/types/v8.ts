// =========================================================================
// MetaLearn AI v8.0 Production Overhaul — Canonical Shared Contracts
// Single Source of Truth across Frontend & Rust Backend (`models_v3.rs`)
// =========================================================================

import type { DiagnosticQuestion } from './index';

export type UnifiedChestId =
  | 'chest_tri_thuc'
  | 'chest_tinh_van'
  | 'chest_than_thoai'
  | 'chest_doc_ban'
  | 'chest_su_kien_mua';

export interface UnifiedChestDropRate {
  rarity: 'common' | 'rare' | 'epic' | 'legendary' | 'mythic' | 'supreme' | 'limited';
  label: string;
  pct: number;
}

export interface UnifiedChestSpec {
  id: UnifiedChestId;
  name: string;
  subtitle: string;
  description: string;
  rarity: 'rare' | 'epic' | 'legendary' | 'mythic' | 'supreme';
  price_mlc: number;
  price_mld: number;
  pity_threshold: number;
  guaranteed_rarity: 'epic' | 'legendary' | 'mythic' | 'supreme';
  guaranteed_label: string;
  colors: [string, string, string];
  drop_rates: UnifiedChestDropRate[];
  guarantees: string;
  tradeable_pool?: boolean;
}

export const LEGACY_CHEST_ID_MAP: Readonly<Record<string, UnifiedChestId>> = {
  standard: 'chest_tri_thuc',
  chest_tri_thuc: 'chest_tri_thuc',
  chest_tri_thuc_co_ban: 'chest_tri_thuc',
  epic: 'chest_tinh_van',
  chest_elite: 'chest_tinh_van',
  chest_tinh_van: 'chest_tinh_van',
  chest_tinh_anh_lam: 'chest_tinh_van',
  mythic: 'chest_than_thoai',
  chest_legendary: 'chest_than_thoai',
  chest_than_thoai: 'chest_than_thoai',
  chest_huyen_thoai_kim_cuong: 'chest_than_thoai',
  chest_exclusive: 'chest_doc_ban',
  chest_doc_ban: 'chest_doc_ban',
  chest_event: 'chest_su_kien_mua',
  chest_su_kien_mua: 'chest_su_kien_mua',
  chest_boss_raid_vu_tru: 'chest_su_kien_mua',
};

export function resolveUnifiedChestId(rawId: string): UnifiedChestId | null {
  const key = (rawId || '').trim().toLowerCase();
  return LEGACY_CHEST_ID_MAP[key] ?? null;
}

export const UNIFIED_MYSTERY_CHESTS: readonly UnifiedChestSpec[] = [
  {
    id: 'chest_tri_thuc',
    name: 'Rương Tri Thức',
    subtitle: 'Mở nhanh hằng ngày bằng MLC',
    description:
      'Cơ hội nhận danh hiệu, huy hiệu, khung chat, nhãn dán và hiệu ứng tương tác học tập.',
    rarity: 'rare',
    price_mlc: 150,
    price_mld: 0,
    pity_threshold: 10,
    guaranteed_rarity: 'epic',
    guaranteed_label: 'Sử thi (SR)',
    colors: ['#0369A1', '#0EA5E9', '#38BDF8'],
    drop_rates: [
      { rarity: 'common', label: 'Phổ thông (C)', pct: 55 },
      { rarity: 'rare', label: 'Hiếm (R)', pct: 30 },
      { rarity: 'epic', label: 'Sử thi (SR)', pct: 12 },
      { rarity: 'legendary', label: 'Huyền thoại (S)', pct: 3 },
    ],
    guarantees: 'Bảo hiểm trúng hiếm: Tối đa 10 lượt chắc chắn nhận Sử thi (SR) trở lên',
  },
  {
    id: 'chest_tinh_van',
    name: 'Rương Tinh Vân',
    subtitle: 'Tập trung vật phẩm Hiếm, nền động & hiệu ứng',
    description:
      'Tập trung vật phẩm từ Hiếm trở lên cùng cơ hội mở khóa hình nền động và thú cưng học tập.',
    rarity: 'epic',
    price_mlc: 650,
    price_mld: 0,
    pity_threshold: 8,
    guaranteed_rarity: 'legendary',
    guaranteed_label: 'Huyền thoại (S)',
    colors: ['#6D28D9', '#A855F7', '#38BDF8'],
    drop_rates: [
      { rarity: 'rare', label: 'Hiếm (R)', pct: 48 },
      { rarity: 'epic', label: 'Sử thi (SR)', pct: 34 },
      { rarity: 'legendary', label: 'Huyền thoại (S)', pct: 14 },
      { rarity: 'mythic', label: 'Thần thoại (SS)', pct: 4 },
    ],
    guarantees: 'Bảo hiểm trúng hiếm: Tối đa 8 lượt chắc chắn nhận Huyền thoại (S) trở lên',
  },
  {
    id: 'chest_than_thoai',
    name: 'Rương Thần Thoại',
    subtitle: 'Bộ sưu tập Huyền Thoại, Thần Thoại & cơ hội SSS',
    description:
      'Mở khóa bộ sưu tập Huyền thoại, Thần thoại cao cấp và có cơ hội chạm mốc Siêu Việt SSS.',
    rarity: 'legendary',
    price_mlc: 2200,
    price_mld: 18,
    pity_threshold: 5,
    guaranteed_rarity: 'mythic',
    guaranteed_label: 'Thần thoại (SS)',
    colors: ['#B45309', '#F59E0B', '#FDE047'],
    drop_rates: [
      { rarity: 'epic', label: 'Sử thi (SR)', pct: 45 },
      { rarity: 'legendary', label: 'Huyền thoại (S)', pct: 35 },
      { rarity: 'mythic', label: 'Thần thoại (SS)', pct: 17 },
      { rarity: 'supreme', label: 'Siêu Việt (SSS)', pct: 3 },
    ],
    guarantees: 'Bảo hiểm trúng hiếm: Tối đa 5 lượt chắc chắn nhận Thần thoại (SS) trở lên',
  },
  {
    id: 'chest_doc_ban',
    name: 'Rương Độc Bản',
    subtitle: 'Kho báu Kim Cương MLD cấp cao',
    description:
      'Mở bằng MLD, chứa các tuyệt phẩm Độc Bản giao dịch được với tỷ lệ Siêu Việt SSS cao nhất.',
    rarity: 'supreme',
    price_mlc: 0,
    price_mld: 68,
    pity_threshold: 4,
    guaranteed_rarity: 'supreme',
    guaranteed_label: 'Siêu Việt (SSS)',
    colors: ['#BE123C', '#EC4899', '#FACC15'],
    drop_rates: [
      { rarity: 'epic', label: 'Sử thi (SR)', pct: 20 },
      { rarity: 'legendary', label: 'Huyền thoại (S)', pct: 42 },
      { rarity: 'mythic', label: 'Thần thoại (SS)', pct: 24 },
      { rarity: 'supreme', label: 'Siêu Việt (SSS)', pct: 10 },
      { rarity: 'limited', label: 'Độc Bản Hữu Hạn', pct: 4 },
    ],
    guarantees: 'Bảo hiểm trúng hiếm: Tối đa 4 lượt chắc chắn nhận Siêu Việt (SSS) hoặc Hữu hạn',
    tradeable_pool: true,
  },
  {
    id: 'chest_su_kien_mua',
    name: 'Rương Sự Kiện Mùa',
    subtitle: 'Vật phẩm độc quyền theo sự kiện đang diễn ra',
    description:
      'Chứa danh hiệu, huy hiệu và hiệu ứng độc quyền mùa lễ hội không mở bán thường xuyên.',
    rarity: 'mythic',
    price_mlc: 1400,
    price_mld: 10,
    pity_threshold: 6,
    guaranteed_rarity: 'mythic',
    guaranteed_label: 'Thần thoại (SS)',
    colors: ['#4338CA', '#8B5CF6', '#22D3EE'],
    drop_rates: [
      { rarity: 'rare', label: 'Hiếm (R)', pct: 30 },
      { rarity: 'epic', label: 'Sử thi (SR)', pct: 40 },
      { rarity: 'legendary', label: 'Huyền thoại (S)', pct: 20 },
      { rarity: 'mythic', label: 'Thần thoại (SS)', pct: 8 },
      { rarity: 'limited', label: 'Độc Bản Sự Kiện', pct: 2 },
    ],
    guarantees: 'Bảo hiểm trúng hiếm: Tối đa 6 lượt chắc chắn nhận Thần thoại (SS) trở lên',
  },
] as const;

// =========================================================================
// AI Mastery Roadmap & 60FPS Interactive Exercise Engine (`InteractiveBlockV2`)
// =========================================================================

export interface DragMatchBucketDef {
  id: string;
  label: string;
}

export interface DragMatchCardDef {
  id: string;
  text: string;
  target_bucket_id: string;
}

export interface DragMatchBucketsExerciseSpec {
  id: string;
  kind: 'drag_match_buckets';
  title: string;
  prompt: string;
  buckets: DragMatchBucketDef[];
  cards: DragMatchCardDef[];
  explanation: string;
}

export interface ClozeSequenceTileDef {
  id: string;
  text: string;
}

export interface ClozeSequenceExerciseSpec {
  id: string;
  kind: 'cloze_sequence';
  mode: 'cloze' | 'sequence';
  title: string;
  prompt: string;
  /** For `cloze`, array of text chunks around slots (length = correct_order.length + 1). */
  template_segments?: string[];
  tiles: ClozeSequenceTileDef[];
  /** Ordered list of tile IDs representing the correct answer. */
  correct_order: string[];
  explanation: string;
}

export type GeometrySandboxKind =
  | 'parabola_target'
  | 'polygon_transform'
  | 'vector_balance'
  | 'wave_match';

export interface GeometryGraphSandboxExerciseSpec {
  id: string;
  kind: 'geometry_graph_sandbox';
  sandbox_type: GeometrySandboxKind;
  title: string;
  prompt: string;
  initial_params: Record<string, number>;
  target_params: Record<string, number>;
  tolerance: number;
  target_points?: Array<[number, number]>;
  grid_snap?: number;
  explanation: string;
}

export type InteractiveExerciseSpec =
  | DragMatchBucketsExerciseSpec
  | ClozeSequenceExerciseSpec
  | GeometryGraphSandboxExerciseSpec;

export interface RoadmapMilestoneV8 {
  id: string;
  order: number;
  title: string;
  duration_minutes: number;
  summary_markdown: string;
  key_formulas: string[];
  interactive_exercises: InteractiveExerciseSpec[];
  socratic_hints: string[];
  review_intervals_days: number[];
  completed: boolean;
  mastered_score?: number | null;
  completed_at?: string | null;
}

export type SelfLevelV8 = 'lost_root' | 'medium' | 'advanced';

export interface LearningRoadmapV8 {
  id: string;
  user_id: string;
  title: string;
  goal: string;
  subject: string;
  grade: string;
  self_level: SelfLevelV8;
  daily_minutes: number;
  source_file_name?: string | null;
  source_type?: string | null;
  entry_check_questions: DiagnosticQuestion[];
  entry_check_completed: boolean;
  skipped_milestone_ids?: string[];
  milestones: RoadmapMilestoneV8[];
  next_review_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface RoadmapStreamEventV8 {
  event: 'step' | 'milestone_ready' | 'complete' | 'error';
  step?: string;
  progress_pct?: number;
  message?: string;
  milestone?: RoadmapMilestoneV8;
  roadmap?: LearningRoadmapV8;
}

// =========================================================================
// Strict Pomodoro Lockdown & Direct Study Clock
// =========================================================================

export type FocusLockdownMode = 'pomodoro_strict' | 'direct_clock';
export type FocusClockStyle = 'flip' | 'ring';
export type FocusTimerDirection = 'countdown' | 'stopwatch';
export type FocusViolationKind =
  | 'tab_switch'
  | 'window_blur'
  | 'fullscreen_exit'
  | 'back_navigation';

export interface FocusViolationEvent {
  kind: FocusViolationKind;
  occurred_at_ms: number;
  away_ms: number;
}

export interface FocusLockdownSession {
  id: string;
  user_id: string;
  mode: FocusLockdownMode;
  clock_style: FocusClockStyle;
  timer_direction: FocusTimerDirection;
  target_minutes: number;
  goal_note: string;
  started_at_ms: number;
  ended_at_ms?: number | null;
  status: 'active' | 'completed' | 'failed_violation' | 'surrendered';
  violation_count: number;
  max_violations: number;
  total_away_ms: number;
  integrity_score: number;
  violations: FocusViolationEvent[];
  surrender_reason?: string | null;
  rewarded_mlc: number;
  focus_streak?: number;
}

// =========================================================================
// Tier 1-7 Visual Evolution & Audio 4-Channel Mixer Contracts
// =========================================================================

export interface TierVisualSpec {
  tier: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  label: string;
  shortLabel: string;
  badgeText: string;
  particleMultiplier: number;
  speedMultiplier: number;
  glowRadiusPx: number;
  glowAlpha: number;
  borderWidthPx: number;
  hasMultiStopDepth: boolean;
  hasShimmer: boolean;
  hasSecondaryParticles: boolean;
  hasParallaxOrbit: boolean;
  hasPointerReaction: boolean;
  hasBreathingAura: boolean;
  hasHolographicPrism: boolean;
  hasEntranceBurst: boolean;
  hasTranscendentMotif: boolean;
  hasRotatingConicBorder: boolean;
  conicSpeedSec: number;
}

export type AudioChannelId = 'master' | 'sfx' | 'alerts' | 'music';

export interface AudioMixerSettings {
  masterVolume: number;
  sfxVolume: number;
  alertsVolume: number;
  musicVolume: number;
  mutedAll: boolean;
}

export interface ComboReceiptPiece {
  item_id: string;
  name: string;
  category: string;
  already_owned: boolean;
  refund_mlc: number;
  refund_mld: number;
}

export interface ComboPurchaseReceipt {
  combo_id: string;
  combo_name: string;
  granted_items: ComboReceiptPiece[];
  already_owned_items: ComboReceiptPiece[];
  refund_mlc: number;
  refund_mld: number;
  final_charged_mlc: number;
  final_charged_mld: number;
}
