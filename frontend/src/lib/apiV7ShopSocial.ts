import { api, ApiError } from '@/lib/api';
import { fetchWithSwr, invalidateSwrCache } from '@/lib/swrCache';
import type { AtomicEconomyMutationResponse } from '@/lib/apiV6Shop';
import type { ComboPurchaseReceipt, EquippedLoadout, ExamEquippedLoadout } from '@/types';

// =========================================================================
// Frozen Contract v7.0 — Unified Inventory & 7-Tier Evolution Schedule
// =========================================================================

export interface InventoryItemEntry {
  item_id: string;
  quantity: number;
  tier: number;
  acquired_at: string;
  source: string;
  trade_locked_until?: string | null;
  serial_number?: number | null;
}

export interface V7UpgradeStep {
  fromTier: number;
  toTier: number;
  mlc: number;
  mld: number;
  label: string;
  shortLabel: string;
}

export const V7_MAX_TIER = 7;

export const V7_TIER_LABELS: Readonly<Record<number, { name: string; short: string; badgeClass: string; cardClass: string }>> = {
  1: { name: 'Bậc 1 · Cơ Bản', short: 'Bậc 1', badgeClass: 'bg-slate-600 text-white', cardClass: '' },
  2: { name: 'Bậc 2 · Tinh Anh', short: 'Bậc 2', badgeClass: 'ml-tier-badge-2 text-white', cardClass: 'ml-tier-card-2' },
  3: { name: 'Bậc 3 · Sử Thi', short: 'Bậc 3', badgeClass: 'ml-tier-badge-3 text-white', cardClass: 'ml-tier-card-3 ml-card-3d-tilt' },
  4: { name: 'Bậc 4 · Tối Thượng', short: 'Bậc 4', badgeClass: 'ml-tier-badge-4 text-slate-950', cardClass: 'ml-tier-card-4 ml-card-3d-tilt' },
  5: { name: 'Bậc 5 · Huyền Thoại (S)', short: 'Bậc 5 (S)', badgeClass: 'ml-tier-badge-5 text-white', cardClass: 'ml-tier-card-5 ml-card-3d-tilt' },
  6: { name: 'Bậc 6 · Thần Thoại (SS)', short: 'Bậc 6 (SS)', badgeClass: 'ml-tier-badge-6 text-white', cardClass: 'ml-tier-card-6 ml-card-3d-tilt' },
  7: { name: 'Bậc 7 · Siêu Việt (SSS)', short: 'Bậc 7 (SSS)', badgeClass: 'ml-tier-badge-7 text-slate-950', cardClass: 'ml-tier-card-7 ml-card-3d-tilt' },
};

export const V7_UPGRADE_SCHEDULE: readonly V7UpgradeStep[] = [
  { fromTier: 1, toTier: 2, mlc: 600, mld: 8, label: 'Bậc 2 · Tinh Anh', shortLabel: 'Bậc 2' },
  { fromTier: 2, toTier: 3, mlc: 1600, mld: 20, label: 'Bậc 3 · Sử Thi', shortLabel: 'Bậc 3' },
  { fromTier: 3, toTier: 4, mlc: 3800, mld: 45, label: 'Bậc 4 · Tối Thượng', shortLabel: 'Bậc 4' },
  { fromTier: 4, toTier: 5, mlc: 8500, mld: 95, label: 'Bậc 5 · Huyền Thoại (S)', shortLabel: 'Bậc 5 (S)' },
  { fromTier: 5, toTier: 6, mlc: 18000, mld: 180, label: 'Bậc 6 · Thần Thoại (SS)', shortLabel: 'Bậc 6 (SS)' },
  { fromTier: 6, toTier: 7, mlc: 36000, mld: 340, label: 'Bậc 7 · Siêu Việt (SSS)', shortLabel: 'Bậc 7 (SSS)' },
];

export function computeCumulativeUpgradeCostV7(
  currentTier: number,
  targetTier: number
): {
  fromTier: number;
  toTier: number;
  totalMlc: number;
  totalMld: number;
  steps: V7UpgradeStep[];
} {
  const fromT = Math.max(1, Math.min(V7_MAX_TIER, Math.floor(currentTier || 1)));
  const toT = Math.max(fromT, Math.min(V7_MAX_TIER, Math.floor(targetTier || fromT)));
  let totalMlc = 0;
  let totalMld = 0;
  const steps: V7UpgradeStep[] = [];
  for (let t = fromT; t < toT; t += 1) {
    const step = V7_UPGRADE_SCHEDULE[t - 1];
    if (step) {
      totalMlc += step.mlc;
      totalMld += step.mld;
      steps.push(step);
    }
  }
  return { fromTier: fromT, toTier: toT, totalMlc, totalMld, steps };
}

export function getTierDisplayMetaV7(tier: number) {
  const safe = Math.max(1, Math.min(V7_MAX_TIER, Math.floor(tier || 1)));
  return V7_TIER_LABELS[safe] ?? V7_TIER_LABELS[1];
}

export function canonicalizeItemId(raw?: string | null): string {
  if (!raw) return '';
  return raw.trim().toLowerCase();
}

// =========================================================================
// Shop v7: Direct Equip, Batch Buy, Batch Upgrade, Direct Upgrade 1->7
// =========================================================================

export interface V7EquipPayload {
  equipped?: Partial<EquippedLoadout>;
  exam_equipped?: Partial<ExamEquippedLoadout>;
  item_id?: string;
  slot?: string;
  updated_at_ms?: number;
}

export async function equipDirectV7(payload: V7EquipPayload): Promise<AtomicEconomyMutationResponse> {
  try {
    return await api.put<AtomicEconomyMutationResponse>('/api/shop/equip', {
      ...payload,
      updated_at_ms: payload.updated_at_ms ?? Date.now(),
    });
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
      return api.put<AtomicEconomyMutationResponse>('/api/economy/equip', {
        ...payload,
        updated_at_ms: payload.updated_at_ms ?? Date.now(),
      });
    }
    throw err;
  }
}

export interface BatchBuyRequestItem {
  item_id: string;
  quantity: number;
}

export interface BatchBuyResponse extends AtomicEconomyMutationResponse {
  purchased_items?: Array<{ item_id: string; quantity: number; mlc: number; mld: number }>;
  total_mlc?: number;
  total_mld?: number;
  inventory?: Record<string, InventoryItemEntry>;
}

export async function batchBuyShopV7(
  items: BatchBuyRequestItem[],
  idempotencyKey?: string
): Promise<BatchBuyResponse> {
  const res = await api.post<BatchBuyResponse>('/api/shop/batch-buy', {
    items,
    idempotency_key: idempotencyKey || `batch_buy_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  });
  invalidateSwrCache('shop:');
  return res;
}

export interface BatchUpgradeResponse extends AtomicEconomyMutationResponse {
  upgraded?: Array<{ item_id: string; from_tier: number; to_tier: number; mlc: number; mld: number }>;
  total_mlc?: number;
  total_mld?: number;
  inventory?: Record<string, InventoryItemEntry>;
}

export async function batchUpgradeShopV7(
  itemIds: string[],
  targetTier?: number,
  idempotencyKey?: string
): Promise<BatchUpgradeResponse> {
  const res = await api.post<BatchUpgradeResponse>('/api/shop/batch-upgrade', {
    item_ids: itemIds,
    ...(typeof targetTier === 'number' ? { target_tier: targetTier } : {}),
    idempotency_key: idempotencyKey || `batch_upg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  });
  invalidateSwrCache('shop:');
  return res;
}

export interface DirectUpgradeResponse extends AtomicEconomyMutationResponse {
  from_tier?: number;
  to_tier?: number;
  inventory?: Record<string, InventoryItemEntry>;
}

export async function upgradeDirectV7(
  itemId: string,
  targetTier: number,
  idempotencyKey?: string
): Promise<DirectUpgradeResponse> {
  const cleanId = itemId.trim();
  const safeTarget = Math.max(2, Math.min(V7_MAX_TIER, Math.round(targetTier)));
  const body = {
    item_id: cleanId,
    target_tier: safeTarget,
    idempotency_key: idempotencyKey || `upg_${cleanId}_${safeTarget}_${Date.now()}`,
  };
  try {
    const res = await api.post<DirectUpgradeResponse>('/api/shop/upgrade-direct', body);
    invalidateSwrCache('shop:');
    return res;
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
      const fallback = await api.post<DirectUpgradeResponse>('/api/economy/upgrade-cosmetic', body);
      invalidateSwrCache('shop:');
      return fallback;
    }
    throw err;
  }
}

// =========================================================================
// Shop v7: Theme Bundles, Compendium, Gacha & Mystery Chests
// =========================================================================

export interface ShopBundlePiece {
  item_id: string;
  name: string;
  slot: string;
  slot_label: string;
  category: string;
  individual_mlc: number;
  individual_mld?: number;
  owned?: boolean;
}

export interface ShopBundleV7 {
  id: string;
  name: string;
  tagline: string;
  description: string;
  bundle_type: 'exam_room' | 'full_theme' | 'collector';
  rarity: string;
  colors: [string, string, string];
  price_mlc: number;
  price_mld: number;
  original_price_mlc: number;
  original_price_mld?: number;
  discount_percent: number;
  owned_deduction_mlc?: number;
  final_price_mlc?: number;
  final_price_mld?: number;
  exam_skin_key?: string;
  pieces: ShopBundlePiece[];
  featured_badge?: string;
}

export async function fetchShopBundlesV7(force = false): Promise<ShopBundleV7[]> {
  return fetchWithSwr<ShopBundleV7[]>(
    'shop:v7:bundles',
    async () => {
      const res = await api.get<{ bundles?: ShopBundleV7[]; items?: ShopBundleV7[] } | ShopBundleV7[]>(
        '/api/shop/bundles'
      );
      if (Array.isArray(res)) return res;
      if (Array.isArray(res?.bundles)) return res.bundles;
      if (Array.isArray(res?.items)) return res.items;
      return [];
    },
    { staleTimeMs: 60_000, force }
  );
}

export async function buyShopBundleV7(
  bundleId: string,
  idempotencyKey?: string
): Promise<
  AtomicEconomyMutationResponse & {
    inventory?: Record<string, InventoryItemEntry>;
    exam_equipped?: ExamEquippedLoadout;
    receipt?: ComboPurchaseReceipt;
  }
> {
  const res = await api.post<
    AtomicEconomyMutationResponse & {
      inventory?: Record<string, InventoryItemEntry>;
      exam_equipped?: ExamEquippedLoadout;
      receipt?: ComboPurchaseReceipt;
    }
  >(
    `/api/shop/bundles/${encodeURIComponent(bundleId)}/buy`,
    { idempotency_key: idempotencyKey || `bundle_${bundleId}_${Date.now()}` }
  );
  invalidateSwrCache('shop:');
  return res;
}

export interface CompendiumMilestone {
  id: string;
  threshold_percent: number;
  title: string;
  reward_mlc: number;
  reward_mld: number;
  reward_item_name?: string;
  unlocked: boolean;
  claimed: boolean;
}

export interface CompendiumServerItem {
  id: string;
  name: string;
  description?: string;
  category: string;
  rarity: string;
  acquisition_source: string;
  price_mlc?: number;
  price_mld?: number;
  colors?: [string, string, string];
  owned?: boolean;
  tier?: number;
  tradeable?: boolean;
}

export interface CompendiumResponseV7 {
  total_items: number;
  owned_count: number;
  collection_percent: number;
  milestones: CompendiumMilestone[];
  items?: CompendiumServerItem[];
}

export async function fetchCompendiumV7(force = false): Promise<CompendiumResponseV7 | null> {
  try {
    return await fetchWithSwr<CompendiumResponseV7>(
      'shop:v7:compendium',
      () => api.get<CompendiumResponseV7>('/api/shop/compendium'),
      { staleTimeMs: 45_000, force }
    );
  } catch {
    return null;
  }
}

export async function claimCompendiumMilestoneV7(
  milestoneId: string
): Promise<AtomicEconomyMutationResponse & { milestone_id?: string }> {
  const res = await api.post<AtomicEconomyMutationResponse & { milestone_id?: string }>(
    '/api/shop/compendium/claim',
    { milestone_id: milestoneId }
  );
  invalidateSwrCache('shop:v7:compendium');
  return res;
}

export interface GachaRateEntry {
  rarity: string;
  label: string;
  rate_percent: number;
  color: string;
}

export interface GachaInfoV7 {
  banner_id: string;
  banner_name: string;
  subtitle?: string;
  cost_single_mlc: number;
  cost_single_mld: number;
  cost_ten_mlc: number;
  cost_ten_mld: number;
  pity_current: number;
  pity_epic_threshold: number;
  pity_legendary_threshold: number;
  pity_mythic_threshold: number;
  rates: GachaRateEntry[];
  featured_items: Array<{ id: string; name: string; rarity: string; category: string; colors?: [string, string, string] }>;
}

export interface GachaOrChestReward {
  item_id?: string;
  name: string;
  rarity: string;
  category?: string;
  quantity?: number;
  mlc?: number;
  mld?: number;
  is_duplicate?: boolean;
  duplicate_refund_mlc?: number;
}

export interface GachaRollResponseV7 extends AtomicEconomyMutationResponse {
  rewards: GachaOrChestReward[];
  pity_current: number;
  inventory?: Record<string, InventoryItemEntry>;
}

export async function fetchGachaInfoV7(force = false): Promise<GachaInfoV7 | null> {
  try {
    return await fetchWithSwr<GachaInfoV7>(
      'shop:v7:gacha',
      () => api.get<GachaInfoV7>('/api/shop/gacha'),
      { staleTimeMs: 30_000, force }
    );
  } catch {
    return null;
  }
}

export async function rollGachaV7(
  count: 1 | 10,
  currency: 'mlc' | 'mld' = 'mlc',
  bannerId?: string
): Promise<GachaRollResponseV7> {
  const res = await api.post<GachaRollResponseV7>('/api/shop/gacha/roll', {
    count,
    currency,
    banner_id: bannerId,
    idempotency_key: `gacha_${count}_${Date.now()}`,
  });
  invalidateSwrCache('shop:v7:gacha');
  return res;
}

export async function buyMysteryChestV7(
  chestId: string,
  quantity: number
): Promise<AtomicEconomyMutationResponse & { chest_id: string; quantity: number; inventory?: Record<string, InventoryItemEntry> }> {
  const res = await api.post<AtomicEconomyMutationResponse & { chest_id: string; quantity: number; inventory?: Record<string, InventoryItemEntry> }>(
    '/api/shop/chests/buy',
    {
      chest_id: chestId,
      quantity: Math.max(1, Math.min(20, Math.floor(quantity))),
      idempotency_key: `chest_buy_${chestId}_${quantity}_${Date.now()}`,
    }
  );
  invalidateSwrCache('shop:');
  return res;
}

export async function openMysteryChestV7(
  chestId: string,
  count: number,
  options?: { autoBuy?: boolean }
): Promise<
  AtomicEconomyMutationResponse & {
    chest_name?: string;
    pity_count?: number;
    pity_threshold?: number;
    rewards: GachaOrChestReward[];
    remaining_quantity?: number;
    inventory?: Record<string, InventoryItemEntry>;
  }
> {
  const res = await api.post<
    AtomicEconomyMutationResponse & {
      chest_name?: string;
      pity_count?: number;
      pity_threshold?: number;
      rewards: GachaOrChestReward[];
      remaining_quantity?: number;
      inventory?: Record<string, InventoryItemEntry>;
    }
  >(
    '/api/shop/chests/open',
    {
      chest_id: chestId,
      count: Math.max(1, Math.min(10, Math.floor(count))),
      ...(options?.autoBuy ? { auto_buy: true } : {}),
      idempotency_key: `chest_open_${chestId}_${count}_${Date.now()}`,
    }
  );
  invalidateSwrCache('shop:');
  return res;
}

// =========================================================================
// P2P Marketplace & 1-1 Atomic Escrow Trade
// =========================================================================

export interface MarketListingV7 {
  id: string;
  seller_id: string;
  seller_name: string;
  item_id: string;
  item_name: string;
  category: string;
  rarity: string;
  tier: number;
  quantity: number;
  price_mlc: number;
  price_mld: number;
  floor_mlc?: number;
  ceiling_mlc?: number;
  fee_percent?: number;
  serial_number?: number | null;
  status: 'active' | 'sold' | 'cancelled' | string;
  created_at: string;
  colors?: [string, string, string];
}

export async function fetchMarketListingsV7(params?: {
  q?: string;
  rarity?: string;
  category?: string;
  sort?: string;
}): Promise<{ listings: MarketListingV7[]; fee_percent: number }> {
  const qs = new URLSearchParams();
  if (params?.q) qs.set('q', params.q);
  if (params?.rarity && params.rarity !== 'all') qs.set('rarity', params.rarity);
  if (params?.category && params.category !== 'all') qs.set('category', params.category);
  if (params?.sort) qs.set('sort', params.sort);
  const query = qs.toString();
  const res = await api.get<{ listings?: MarketListingV7[]; items?: MarketListingV7[]; fee_percent?: number }>(
    `/api/market/listings${query ? `?${query}` : ''}`
  );
  return {
    listings: Array.isArray(res?.listings) ? res.listings : Array.isArray(res?.items) ? res.items : [],
    fee_percent: typeof res?.fee_percent === 'number' ? res.fee_percent : 5,
  };
}

export async function createMarketListingV7(payload: {
  item_id: string;
  quantity: number;
  price_mlc: number;
  price_mld?: number;
}): Promise<{ listing: MarketListingV7; wallet?: AtomicEconomyMutationResponse['wallet'] }> {
  return api.post('/api/market/listings', {
    ...payload,
    idempotency_key: `list_${payload.item_id}_${Date.now()}`,
  });
}

export async function buyMarketListingV7(
  listingId: string
): Promise<AtomicEconomyMutationResponse & { listing_id?: string; inventory?: Record<string, InventoryItemEntry> }> {
  return api.post(`/api/market/listings/${encodeURIComponent(listingId)}/buy`, {
    idempotency_key: `buy_listing_${listingId}_${Date.now()}`,
  });
}

export async function cancelMarketListingV7(listingId: string): Promise<{ ok: boolean }> {
  return api.delete(`/api/market/listings/${encodeURIComponent(listingId)}`);
}

export interface TradeAssetItem {
  item_id: string;
  item_name?: string;
  quantity: number;
  tier?: number;
}

export interface TradeOfferV7 {
  id: string;
  from_user_id: string;
  from_user_name: string;
  to_user_id: string;
  to_user_name: string;
  offer_items: TradeAssetItem[];
  offer_mlc: number;
  offer_mld: number;
  request_items: TradeAssetItem[];
  request_mlc: number;
  request_mld: number;
  note?: string;
  status: 'pending' | 'accepted' | 'cancelled' | 'expired' | string;
  created_at: string;
}

export async function fetchTradeOffersV7(): Promise<{ incoming: TradeOfferV7[]; outgoing: TradeOfferV7[] }> {
  const res = await api.get<{
    incoming?: TradeOfferV7[];
    outgoing?: TradeOfferV7[];
    trades?: TradeOfferV7[];
  }>('/api/market/trades');
  return {
    incoming: Array.isArray(res?.incoming) ? res.incoming : [],
    outgoing: Array.isArray(res?.outgoing) ? res.outgoing : [],
  };
}

export async function createTradeOfferV7(payload: {
  to_user_id: string;
  offer_items: TradeAssetItem[];
  offer_mlc: number;
  offer_mld: number;
  request_items: TradeAssetItem[];
  request_mlc: number;
  request_mld: number;
  note?: string;
}): Promise<{ trade: TradeOfferV7 }> {
  return api.post('/api/market/trades/offer', {
    ...payload,
    idempotency_key: `trade_offer_${payload.to_user_id}_${Date.now()}`,
  });
}

export async function acceptTradeOfferV7(
  tradeId: string
): Promise<AtomicEconomyMutationResponse & { trade?: TradeOfferV7; inventory?: Record<string, InventoryItemEntry> }> {
  return api.post(`/api/market/trades/${encodeURIComponent(tradeId)}/accept`, {
    confirmed: true,
    idempotency_key: `trade_acc_${tradeId}_${Date.now()}`,
  });
}

export async function cancelTradeOfferV7(tradeId: string): Promise<{ ok: boolean }> {
  return api.post(`/api/market/trades/${encodeURIComponent(tradeId)}/cancel`, {});
}

// =========================================================================
// Monthly Study Pass v7
// =========================================================================

export interface StudyPassTierV7 {
  tier: number;
  title: string;
  xp_required: number;
  reward_mlc: number;
  reward_mld: number;
  reward_item_id?: string | null;
  reward_item_name?: string | null;
  premium_reward_mlc?: number;
  premium_reward_mld?: number;
  premium_reward_item_id?: string | null;
  premium_reward_item_name?: string | null;
  unlocked: boolean;
  claimed: boolean;
  claimable: boolean;
  premium_claimed?: boolean;
  premium_claimable?: boolean;
  highlight?: boolean;
}

export interface StudyPassResponseV7 {
  season_id?: string;
  month_key?: string;
  season_name: string;
  theme_subtitle?: string;
  theme_colors?: [string, string, string];
  is_premium?: boolean;
  premium_price_mld?: number;
  current_tier: number;
  max_tier: number;
  total_xp: number;
  max_xp: number;
  sources?: {
    pomodoro_completed: number;
    exams_submitted: number;
    daily_streak: number;
  };
  tiers: StudyPassTierV7[];
}

export async function fetchStudyPassV7(): Promise<StudyPassResponseV7> {
  return api.get<StudyPassResponseV7>('/api/quests/study-pass');
}

export async function activateStudyPassPremiumV7(): Promise<
  AtomicEconomyMutationResponse & { is_premium?: boolean; message?: string }
> {
  return api.post('/api/quests/study-pass/activate-premium', {
    idempotency_key: `pass_premium_${new Date().toISOString().slice(0, 7)}_${Date.now()}`,
  });
}

export async function claimStudyPassV7(
  tier: number,
  track: 'free' | 'premium' = 'free'
): Promise<AtomicEconomyMutationResponse & { awarded_mlc?: number; awarded_mld?: number; reward_item_name?: string }> {
  return api.post('/api/quests/study-pass/claim', { tier, track });
}

// =========================================================================
// Multi-Leaderboard Hub & Automatic Rank Effects
// =========================================================================

export type LeaderboardCategoryV7 =
  | 'study'
  | 'class'
  | 'exam'
  | 'streak'
  | 'collection'
  | 'event'
  | 'affinity';

export type RankEffectTier = 'top1' | 'top2' | 'top3' | 'top10' | null;

export interface LeaderboardHubEntryV7 {
  rank: number;
  user_id: string;
  username?: string;
  display_name: string;
  full_name?: string;
  partner_user_id?: string;
  partner_name?: string;
  class_name?: string | null;
  score: number;
  metric_label?: string;
  secondary_metric?: string;
  daily_streak?: number;
  collection_percent?: number;
  rank_effect_tier?: RankEffectTier;
  equipped?: {
    avatar?: string | null;
    avatar_frame?: string | null;
    title?: string | null;
    custom_avatar_url?: string | null;
  } | null;
  is_me?: boolean;
}

export interface LeaderboardHubResponseV7 {
  category: LeaderboardCategoryV7;
  scope: 'public' | 'class';
  period_label?: string;
  entries: LeaderboardHubEntryV7[];
  my_rank: number | null;
  my_entry?: LeaderboardHubEntryV7 | null;
  total_participants?: number;
}

export function resolveRankEffectTier(rank?: number | null, explicit?: RankEffectTier): RankEffectTier {
  if (explicit) return explicit;
  if (!rank || rank <= 0) return null;
  if (rank === 1) return 'top1';
  if (rank === 2) return 'top2';
  if (rank === 3) return 'top3';
  if (rank <= 10) return 'top10';
  return null;
}

function toSafeFiniteNumber(v: unknown, fallback = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

export function normalizeLeaderboardEntryV7(
  raw: Record<string, unknown>,
  idx: number,
  category: LeaderboardCategoryV7
): LeaderboardHubEntryV7 {
  const rank = Math.max(1, Math.round(toSafeFiniteNumber(raw.rank, idx + 1)));
  const userId = String(raw.user_id ?? raw.id ?? `row-${rank}`);
  const username = typeof raw.username === 'string' ? raw.username : undefined;
  const fullName = typeof raw.full_name === 'string' ? raw.full_name : undefined;
  const displayName =
    (typeof raw.display_name === 'string' && raw.display_name.trim()) ||
    (fullName && fullName.trim()) ||
    (username && username.trim()) ||
    'Thành viên MetaLearn';

  // Class leaderboard returns `avg_score` / `total_score` / `exp` rather than `score`;
  // weekly fallback returns `weekly_score`. Coerce cleanly to a concrete finite number.
  const rawScore =
    raw.score !== undefined && raw.score !== null
      ? raw.score
      : category === 'class'
      ? raw.total_score ?? raw.avg_score ?? raw.exp ?? 0
      : raw.weekly_score ?? raw.xp ?? raw.exp ?? raw.daily_streak ?? 0;
  const score = toSafeFiniteNumber(rawScore, 0);

  const rawEquipped =
    raw.equipped && typeof raw.equipped === 'object'
      ? (raw.equipped as LeaderboardHubEntryV7['equipped'])
      : raw.avatar || raw.avatar_frame || raw.title
      ? {
          avatar: typeof raw.avatar === 'string' ? raw.avatar : null,
          avatar_frame: typeof raw.avatar_frame === 'string' ? raw.avatar_frame : null,
          title: typeof raw.title === 'string' ? raw.title : null,
          custom_avatar_url:
            typeof raw.custom_avatar_url === 'string' ? raw.custom_avatar_url : null,
        }
      : null;

  const secondaryMetric =
    typeof raw.secondary_metric === 'string' && raw.secondary_metric.trim()
      ? raw.secondary_metric
      : category === 'class' && raw.completed !== undefined
      ? `Hoàn thành ${toSafeFiniteNumber(raw.completed, 0)}/${toSafeFiniteNumber(
          raw.total_assignments,
          0
        )} bài · TB ${toSafeFiniteNumber(raw.avg_score, 0)}`
      : undefined;

  const explicitTier =
    raw.rank_effect_tier === 'top1' ||
    raw.rank_effect_tier === 'top2' ||
    raw.rank_effect_tier === 'top3' ||
    raw.rank_effect_tier === 'top10'
      ? raw.rank_effect_tier
      : null;

  return {
    rank,
    user_id: userId,
    username,
    display_name: displayName,
    full_name: fullName || displayName,
    partner_user_id: typeof raw.partner_user_id === 'string' ? raw.partner_user_id : undefined,
    partner_name: typeof raw.partner_name === 'string' ? raw.partner_name : undefined,
    class_name: typeof raw.class_name === 'string' ? raw.class_name : null,
    score,
    metric_label:
      typeof raw.metric_label === 'string' && raw.metric_label.trim()
        ? raw.metric_label
        : category === 'class'
        ? 'điểm lớp'
        : undefined,
    secondary_metric: secondaryMetric,
    daily_streak: toSafeFiniteNumber(raw.daily_streak, 0),
    collection_percent: toSafeFiniteNumber(raw.collection_percent, 0),
    rank_effect_tier: resolveRankEffectTier(rank, explicitTier),
    equipped: rawEquipped,
    is_me: Boolean(raw.is_me),
  };
}

export async function fetchLeaderboardHubV7(params: {
  category: LeaderboardCategoryV7;
  scope?: 'public' | 'class';
  classId?: string;
}): Promise<LeaderboardHubResponseV7> {
  const qs = new URLSearchParams();
  qs.set('category', params.category === 'class' ? 'study' : params.category);
  qs.set('scope', params.category === 'class' ? 'class' : params.scope || 'public');
  if (params.classId) qs.set('class_id', params.classId);

  if (params.category === 'class' && params.classId) {
    try {
      const clsRes = await api.get<{
        entries?: Array<Record<string, unknown>>;
        my_rank?: number | null;
        my_entry?: Record<string, unknown> | null;
        total_participants?: number;
      }>(`/api/classes/${encodeURIComponent(params.classId)}/leaderboard`);
      const entries = Array.isArray(clsRes?.entries)
        ? clsRes.entries
            .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
            .map((item, idx) => normalizeLeaderboardEntryV7(item, idx, 'class'))
        : [];
      const myEntry =
        clsRes?.my_entry && typeof clsRes.my_entry === 'object'
          ? normalizeLeaderboardEntryV7(clsRes.my_entry, 0, 'class')
          : entries.find((e) => e.is_me) ?? null;
      return {
        category: 'class',
        scope: 'class',
        entries,
        my_rank: typeof clsRes?.my_rank === 'number' ? clsRes.my_rank : myEntry?.rank ?? null,
        my_entry: myEntry,
        total_participants: toSafeFiniteNumber(clsRes?.total_participants, entries.length),
      };
    } catch {
      // fall through to hub endpoint
    }
  }

  const raw = await api.get<{
    category?: LeaderboardCategoryV7;
    scope?: 'public' | 'class';
    period_label?: string;
    entries?: Array<Record<string, unknown>>;
    my_rank?: number | null;
    my_entry?: Record<string, unknown> | null;
    total_participants?: number;
  }>(`/api/leaderboards/hub?${qs.toString()}`);

  const entries = Array.isArray(raw?.entries)
    ? raw.entries
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item, idx) => normalizeLeaderboardEntryV7(item, idx, params.category))
    : [];
  const myEntry =
    raw?.my_entry && typeof raw.my_entry === 'object'
      ? normalizeLeaderboardEntryV7(raw.my_entry, 0, params.category)
      : entries.find((e) => e.is_me) ?? null;

  return {
    category: raw?.category ?? params.category,
    scope: raw?.scope ?? (params.category === 'class' ? 'class' : params.scope || 'public'),
    period_label: typeof raw?.period_label === 'string' ? raw.period_label : undefined,
    entries,
    my_rank: typeof raw?.my_rank === 'number' ? raw.my_rank : myEntry?.rank ?? null,
    my_entry: myEntry,
    total_participants: toSafeFiniteNumber(raw?.total_participants, entries.length),
  };
}

// =========================================================================
// Social Affinity, Relationships & Nicknames
// =========================================================================

export type RelationshipTagV7 = 'best_friend' | 'lover' | 'crush' | 'classmate' | 'rival';

export const RELATIONSHIP_META_V7: Record<
  RelationshipTagV7,
  { label: string; emoji: string; badgeCls: string; requiresMutual: boolean }
> = {
  best_friend: {
    label: 'Bạn thân',
    emoji: '🤝',
    badgeCls: 'bg-sky-500/15 text-sky-700 border-sky-400/40 dark:text-sky-300',
    requiresMutual: true,
  },
  lover: {
    label: 'Người yêu',
    emoji: '💖',
    badgeCls: 'bg-rose-500/15 text-rose-700 border-rose-400/40 dark:text-rose-300',
    requiresMutual: true,
  },
  crush: {
    label: 'Crush',
    emoji: '✨',
    badgeCls: 'bg-pink-500/15 text-pink-700 border-pink-400/40 dark:text-pink-300',
    requiresMutual: false,
  },
  classmate: {
    label: 'Đồng môn',
    emoji: '📚',
    badgeCls: 'bg-emerald-500/15 text-emerald-700 border-emerald-400/40 dark:text-emerald-300',
    requiresMutual: false,
  },
  rival: {
    label: 'Đối thủ',
    emoji: '⚔️',
    badgeCls: 'bg-amber-500/15 text-amber-700 border-amber-400/40 dark:text-amber-300',
    requiresMutual: true,
  },
};

export interface FriendAffinityEntryV7 {
  friend_user_id: string;
  username?: string;
  full_name?: string;
  affinity_points: number;
  intimacy_level: number;
  intimacy_label: string;
  next_level_points: number;
  relationship_tag?: RelationshipTagV7 | null;
  pending_relationship_tag?: RelationshipTagV7 | null;
  pending_from_user_id?: string | null;
  nickname?: string | null;
  their_nickname_for_me?: string | null;
}

export async function fetchFriendsAffinityV7(): Promise<FriendAffinityEntryV7[]> {
  try {
    const res = await api.get<{ items?: FriendAffinityEntryV7[]; entries?: FriendAffinityEntryV7[] } | FriendAffinityEntryV7[]>(
      '/api/friends/affinity'
    );
    if (Array.isArray(res)) return res;
    if (Array.isArray(res?.items)) return res.items;
    if (Array.isArray(res?.entries)) return res.entries;
    return [];
  } catch {
    return [];
  }
}

export async function setFriendRelationshipV7(
  friendUserId: string,
  relationshipTag: RelationshipTagV7 | null
): Promise<{ ok?: boolean; status?: string; pending?: boolean; message?: string }> {
  return api.post(`/api/friends/${encodeURIComponent(friendUserId)}/relationship`, {
    relationship_tag: relationshipTag,
  });
}

export async function respondFriendRelationshipV7(
  friendUserId: string,
  accept: boolean
): Promise<{ ok?: boolean; message?: string }> {
  return api.post(`/api/friends/${encodeURIComponent(friendUserId)}/relationship/respond`, {
    accept,
  });
}

export async function setFriendNicknameV7(
  friendUserId: string,
  nickname: string
): Promise<{ ok?: boolean; nickname: string }> {
  return api.put(`/api/friends/${encodeURIComponent(friendUserId)}/nickname`, {
    nickname: nickname.trim().slice(0, 40),
  });
}

// =========================================================================
// Class / Community Funds, Chat Room Skins & Buffs
// =========================================================================

export interface FundLedgerEntryV7 {
  id: string;
  user_id: string;
  display_name: string;
  action: 'contribute' | 'unlock_skin' | 'activate_buff' | string;
  amount_mlc: number;
  amount_mld: number;
  note?: string;
  created_at: string;
}

export interface GroupFundStateV7 {
  scope: 'class' | 'community';
  target_id: string;
  balance_mlc: number;
  balance_mld: number;
  active_skin_id: string;
  unlocked_skins: string[];
  active_buff?: {
    id: string;
    label: string;
    bonus_percent: number;
    expires_at: string;
  } | null;
  ledger: FundLedgerEntryV7[];
}

export async function fetchFundV7(
  scope: 'class' | 'community',
  targetId: string
): Promise<GroupFundStateV7> {
  return api.get<GroupFundStateV7>(
    `/api/funds/${encodeURIComponent(scope)}/${encodeURIComponent(targetId)}`
  );
}

export async function contributeFundV7(
  scope: 'class' | 'community',
  targetId: string,
  payload: { amount_mlc: number; amount_mld?: number; note?: string }
): Promise<GroupFundStateV7 & { wallet?: AtomicEconomyMutationResponse['wallet'] }> {
  return api.post(
    `/api/funds/${encodeURIComponent(scope)}/${encodeURIComponent(targetId)}/contribute`,
    {
      ...payload,
      idempotency_key: `fund_${scope}_${targetId}_${Date.now()}`,
    }
  );
}

export async function unlockFundSkinV7(
  scope: 'class' | 'community',
  targetId: string,
  skinId: string
): Promise<GroupFundStateV7> {
  return api.post(
    `/api/funds/${encodeURIComponent(scope)}/${encodeURIComponent(targetId)}/unlock-skin`,
    { skin_id: skinId }
  );
}

export async function activateFundBuffV7(
  scope: 'class' | 'community',
  targetId: string,
  buffId = 'boost_20_2h'
): Promise<GroupFundStateV7> {
  return api.post(
    `/api/funds/${encodeURIComponent(scope)}/${encodeURIComponent(targetId)}/activate-buff`,
    { buff_id: buffId }
  );
}

// =========================================================================
// Admin / SuperAdmin Quick Room Moderation
// =========================================================================

export async function moderateRoomV7(
  scope: 'chat' | 'group' | 'class' | 'community',
  roomId: string,
  action: 'lock' | 'unlock' | 'ban' | 'delete',
  reason: string
): Promise<{ ok: boolean; status?: string; message?: string }> {
  return api.post(
    `/api/admin/v3/moderation/rooms/${encodeURIComponent(scope)}/${encodeURIComponent(roomId)}/action`,
    { action, reason: reason.trim() }
  );
}
