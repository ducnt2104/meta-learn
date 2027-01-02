// =========================================================================
// MetaLearn AI v9.0 — Shared Type Contracts
// Covers Dual-Currency Economy Health, Policy Advisor, Admin Infrastructure HUD,
// Live Try-On Studio, Set Resonance, Adaptive Graphics & MLD Sinks.
// =========================================================================

import type { Rarity } from '@/catalog/types';

export type EconomyWindowDays = 7 | 14 | 30;
export type EconomyHealthStatus = 'healthy' | 'inflation_warning' | 'critical_imbalance';
export type PolicySeverity = 'info' | 'warning' | 'critical';

export interface DualCurrencyDailyPoint {
  date: string;
  faucet_mlc: number;
  sink_mlc: number;
  net_mlc: number;
  faucet_mld: number;
  sink_mld: number;
  net_mld: number;
  /** Backward-compatible legacy alias for faucet_mld */
  mld_minted?: number;
  is_outlier_mlc?: boolean;
  is_outlier_mld?: boolean;
  outlier_note?: string | null;
}

export interface EconomyBreakdownItem {
  category: string;
  label: string;
  mlc: number;
  mld: number;
  share_mlc_pct: number;
  share_mld_pct: number;
  tx_count: number;
}

export interface EconomyPolicyRecommendation {
  id: string;
  severity: PolicySeverity;
  title: string;
  evidence: string;
  suggested_actions: string[];
  /** Optional 1-click preset values to populate the Rebase / Price Simulation panel */
  dry_run_preset?: {
    threshold_mlc?: number;
    scale_ratio?: number;
    hard_cap_mlc?: number;
    price_multiplier_high_rarity?: number;
    reason_template?: string;
  };
}

export interface EconomyTopAccountV9 {
  user_id: string;
  username: string;
  full_name: string;
  role: string;
  mlc_balance: number;
  mld_balance: number;
  mlg_balance?: number;
  total_earned: number;
  is_anomaly: boolean;
}

export interface AdminEconomyHealthV9 {
  window_days: number;
  wallet_count: number;
  active_wallets_window: number;
  total_mlc_supply: number;
  total_mld_supply: number;
  total_mlg_supply?: number;
  total_faucet_window_mlc: number;
  total_sink_window_mlc: number;
  total_faucet_window_mld: number;
  total_sink_window_mld: number;
  /** Backward-compatible 14d fields */
  total_faucet_14d: number;
  total_sink_14d: number;
  sink_to_faucet_ratio: number;
  mlc_burn_ratio: number;
  mld_burn_ratio: number;
  health_score: number;
  health_status: EconomyHealthStatus;
  health_label_vi: string;
  gini_mlc: number;
  gini_mld: number;
  top10_pct_share_mlc: number;
  top10_pct_share_mld: number;
  median_mlc: number;
  velocity_mlc: number;
  velocity_mld: number;
  net_inflation_7d_pct: number;
  net_inflation_30d_pct: number;
  inflation_threshold_mlc: number;
  anomaly_count: number;
  top_accounts: EconomyTopAccountV9[];
  daily_series: DualCurrencyDailyPoint[];
  faucet_breakdown: EconomyBreakdownItem[];
  sink_breakdown: EconomyBreakdownItem[];
  policy_recommendations: EconomyPolicyRecommendation[];
}

export interface RebaseSimulationComparison {
  affected_count: number;
  total_removed_mlc: number;
  before_total_supply_mlc?: number;
  after_total_supply_mlc?: number;
  before_gini_mlc?: number;
  after_gini_mlc?: number;
  projected_burn_ratio_lift_pct?: number;
  preview: Array<{
    user_id: string;
    before_mlc: number;
    after_mlc: number;
    delta_mlc: number;
  }>;
}

export interface AdminInfraCloudinaryStatus {
  configured: boolean;
  media_count: number;
  used_mb: number;
  limit_gb: number;
  base64_legacy_count: number;
  base64_legacy_mb: number;
}

export interface AdminInfraHudSnapshot {
  rss_mb: number | null;
  memory_limit_mb: number;
  l1_cache_hit_rate_pct: number | null;
  l1_cache_bytes_used_mb: number;
  l1_cache_bytes_cap_mb: number;
  mongodb_storage_mb: number | null;
  mongodb_data_mb: number | null;
  mongodb_index_mb: number | null;
  mongodb_limit_mb: number;
  online_total_ccu: number;
  online_ws_users: number;
  active_exam_takers: number;
  active_pomodoro_users: number;
  cloudinary: AdminInfraCloudinaryStatus;
}

export type AdaptiveGraphicsTierId = 'auto' | 'low' | 'medium' | 'high' | 'ultra';

export interface LiveTryOnLoadout {
  avatarId: string;
  avatarFrameId: string;
  bannerId: string;
  titleId: string;
  badgeId: string;
  themeId: string;
  backgroundId: string;
  petId: string;
  previewTier: number;
}

export interface SetResonanceThemeSpec {
  id: string;
  name: string;
  tagline: string;
  accentColor: string;
  glowColor: string;
  badgeGradient: [string, string];
  keywords: string[];
  itemIds: string[];
}

export interface SetResonanceResult {
  active: boolean;
  set: SetResonanceThemeSpec | null;
  matchedCount: number;
  requiredCount: number;
  totalSetSlots: number;
  matchedSlots: string[];
}

export interface PetBreakthroughResponse {
  ok: boolean;
  pet_id: string;
  breakthrough_rank: number;
  cost_mlc: number;
  cost_mld: number;
  balance: number;
  mld_balance: number;
  bonus_mlc_pct: number;
  bonus_exp_pct: number;
}

export interface PresetSlotUnlockResponse {
  ok: boolean;
  max_presets: number;
  cost_mld: number;
  mld_balance: number;
}

export interface V9AvatarCatalogSpec {
  id: string;
  name: string;
  description: string;
  category: 'avatars';
  rarity: Rarity;
  price: number;
  price_mld?: number;
  artStyle:
    | 'scholar'
    | 'cyberpunk'
    | 'astronomy'
    | 'ancient'
    | 'chibi'
    | 'mascot'
    | 'minimal'
    | 'royal';
  archetype: string;
  colors: [string, string, string];
  accent: string;
  cloudinaryPublicId?: string;
}
