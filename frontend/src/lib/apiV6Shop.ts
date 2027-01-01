import { api, ApiError } from '@/lib/api';
import { fetchWithSwr, getSwrCached, invalidateSwrCache, setSwrCached } from '@/lib/swrCache';
import { V6_THEME_COMBO_PACKS, type ThemeComboPack } from '@/catalog/v6CatalogData';
import type { ComboPurchaseReceipt, EquippedLoadout, ExamEquippedLoadout, UserWallet } from '@/types';
import type { InventoryItemEntry } from '@/lib/apiV7ShopSocial';

export type ShopCurrencyFilter = 'all' | 'mlc' | 'mld' | 'free';

export interface ShopCatalogQueryParams {
  page: number;
  limit?: number;
  section?: string;
  category?: string;
  rarity?: string;
  status?: string;
  currency?: ShopCurrencyFilter;
  q?: string;
  sort?: string;
}

export interface ShopCatalogServerItem {
  id: string;
  name?: string;
  description?: string;
  category?: string;
  underlying_category?: string;
  equip_slot?: string | null;
  rarity?: string;
  price?: number;
  price_mlc?: number;
  price_mld?: number;
  colors?: [string, string, string] | string[];
  vfx_preset?: string;
  stock_total?: number | null;
  stock_remaining?: number | null;
  sale_ends_at?: string | null;
  owned?: boolean;
  free?: boolean;
}

export interface ShopCatalogPageResponse {
  items: ShopCatalogServerItem[];
  exam_items?: ShopCatalogServerItem[];
  page: number;
  limit: number;
  total: number;
  filtered_count?: number;
  total_pages?: number;
  has_more?: boolean;
}

export interface AtomicEconomyMutationResponse {
  ok?: boolean;
  purchased?: boolean;
  already_owned?: boolean;
  item_id?: string;
  tier?: number;
  from_tier?: number;
  to_tier?: number;
  tier_label?: string;
  cost_mlc?: number;
  cost_mld?: number;
  mlc_cost?: number;
  mld_cost?: number;
  price_paid_mlc?: number;
  price_paid_mld?: number;
  balance?: number;
  mld_balance?: number;
  mlg_balance?: number;
  owned_items?: string[];
  inventory?: Record<string, InventoryItemEntry>;
  inventoryDelta?: string[];
  granted_items?: string[];
  reward_items?: string[];
  equipped?: Partial<EquippedLoadout>;
  exam_equipped?: Partial<ExamEquippedLoadout>;
  cosmetic_tiers?: Record<string, number>;
  wallet?: Partial<UserWallet> & { inventory?: Record<string, InventoryItemEntry> };
  stock_remaining?: number | null;
  combo_id?: string;
  applied_slots?: string[];
  skipped_unowned?: string[];
  receipt?: ComboPurchaseReceipt;
}

export interface ServerEventReward {
  mlc?: number;
  mld?: number;
  item_id?: string | null;
  item_name?: string | null;
  badge_id?: string | null;
  title_id?: string | null;
}

export interface ServerEventItem {
  id: string;
  slug?: string;
  title: string;
  subtitle?: string;
  description: string;
  event_type?: 'multiplier' | 'leaderboard_race' | 'limited_drop' | 'seasonal_quest' | 'reward_gift' | string;
  kind?: string;
  status?: 'active' | 'upcoming' | 'ended' | string;
  is_active?: boolean;
  active?: boolean;
  banner_theme?: string;
  banner_colors?: [string, string, string];
  badge_label?: string;
  mlc_multiplier?: number;
  mld_multiplier?: number;
  starts_at?: string | null;
  starts_at_ms?: number | null;
  ends_at?: string | null;
  ends_at_ms?: number | null;
  reward?: ServerEventReward;
  reward_mlc?: number;
  reward_mld?: number;
  reward_items?: string[];
  featured_item_ids?: string[];
  priority?: number;
  claimed?: boolean;
  can_claim?: boolean;
  progress_current?: number;
  progress_target?: number;
  cta_href?: string;
  cta_label?: string;
}

export interface ServerEventsListResponse {
  events: ServerEventItem[];
  active_multipliers?: { mlc: number; mld: number };
  active_mlc_multiplier?: number;
  active_mld_multiplier?: number;
  server_now_ms?: number;
  server_time?: string;
}

export interface ClaimEventResponse extends AtomicEconomyMutationResponse {
  event_id?: string;
  claimed?: boolean;
  already_claimed?: boolean;
  reward_mlc?: number;
  reward_mld?: number;
  awarded_mlc?: number;
  awarded_mld?: number;
  message?: string;
}

export function buildCatalogSwrKey(params: ShopCatalogQueryParams): string {
  const norm = {
    p: Math.max(1, params.page || 1),
    l: params.limit || 24,
    sec: params.section || 'all',
    cat: params.category || 'all',
    rar: params.rarity || 'all',
    st: params.status || 'all',
    cur: params.currency || 'all',
    q: (params.q || '').trim().toLowerCase(),
    sort: params.sort || 'popular',
  };
  return `shop:v6:catalog:${JSON.stringify(norm)}`;
}

function buildCatalogQueryString(params: ShopCatalogQueryParams): string {
  const qs = new URLSearchParams();
  qs.set('page', String(Math.max(1, params.page || 1)));
  qs.set('limit', String(params.limit || 24));
  if (params.section && params.section !== 'all') {
    qs.set('shop_section', params.section);
  }
  if (params.category && params.category !== 'all') {
    if (params.category === 'exam_room_all') {
      qs.set('tab', 'exam_room');
    } else {
      qs.set('category', params.category);
    }
  }
  if (params.rarity && params.rarity !== 'all') qs.set('rarity', params.rarity);
  if (params.status && params.status !== 'all') qs.set('status', params.status);
  if (params.currency && params.currency !== 'all') qs.set('currency', params.currency);
  if (params.q && params.q.trim()) qs.set('q', params.q.trim());
  if (params.sort && params.sort !== 'popular') qs.set('sort', params.sort);
  return qs.toString();
}

export async function fetchShopCatalogV6(
  params: ShopCatalogQueryParams,
  options?: { force?: boolean }
): Promise<ShopCatalogPageResponse> {
  const key = buildCatalogSwrKey(params);
  const qs = buildCatalogQueryString(params);
  return fetchWithSwr<ShopCatalogPageResponse>(
    key,
    async () => {
      const raw = await api.get<Partial<ShopCatalogPageResponse>>(`/api/shop/catalog?${qs}`);
      const items = Array.isArray(raw?.items) ? raw.items : [];
      const examItems = Array.isArray(raw?.exam_items) ? raw.exam_items : undefined;
      const limit = raw?.limit || params.limit || 24;
      const total =
        typeof raw?.filtered_count === 'number'
          ? raw.filtered_count
          : typeof raw?.total === 'number'
          ? raw.total
          : items.length;
      return {
        items,
        exam_items: examItems,
        page: raw?.page || params.page || 1,
        limit,
        total,
        filtered_count: total,
        total_pages: raw?.total_pages || Math.max(1, Math.ceil(total / Math.max(1, limit))),
        has_more: typeof raw?.has_more === 'boolean' ? raw.has_more : (params.page || 1) * limit < total,
      };
    },
    { staleTimeMs: 45_000, force: options?.force }
  );
}

/**
 * Prefetches page + 1 in the background into L1/L2 SWR cache so Next Page renders in < 20ms.
 */
export function prefetchShopCatalogPage(params: ShopCatalogQueryParams): void {
  const nextParams: ShopCatalogQueryParams = { ...params, page: Math.max(1, params.page) + 1 };
  const key = buildCatalogSwrKey(nextParams);
  const cached = getSwrCached<ShopCatalogPageResponse>(key);
  if (cached && !cached.isStale) return;
  void fetchShopCatalogV6(nextParams).catch(() => {
    // non-fatal background prefetch
  });
}

export function getCachedShopCatalogPage(
  params: ShopCatalogQueryParams
): ShopCatalogPageResponse | null {
  return getSwrCached<ShopCatalogPageResponse>(buildCatalogSwrKey(params))?.data ?? null;
}

export async function purchaseEconomyItemV6(payload: {
  idempotency_key: string;
  item_id: string;
  category: string;
  price: number;
  price_mld?: number;
}): Promise<AtomicEconomyMutationResponse> {
  const cleanPayload = {
    ...payload,
    item_id: payload.item_id.trim(),
  };
  const isMldOrSpecial =
    (cleanPayload.price_mld ?? 0) > 0 ||
    cleanPayload.category === 'mld_exclusive' ||
    cleanPayload.category === 'upgrade_stones' ||
    cleanPayload.category === 'vip_privileges' ||
    cleanPayload.category === 'limited';

  const endpoint = isMldOrSpecial ? '/api/shop/purchase' : '/api/economy/purchase';
  try {
    const res = await api.post<AtomicEconomyMutationResponse>(endpoint, cleanPayload);
    invalidateSwrCache('shop:v6:catalog:');
    invalidateSwrCache('shop:unified:catalog');
    return res;
  } catch (err) {
    // Graceful fallback between /api/economy/purchase and /api/shop/purchase if item lives in unified catalog
    if (
      err instanceof ApiError &&
      (err.status === 404 || err.status === 400) &&
      endpoint === '/api/economy/purchase'
    ) {
      const fallback = await api.post<AtomicEconomyMutationResponse>('/api/shop/purchase', {
        idempotency_key: cleanPayload.idempotency_key,
        item_id: cleanPayload.item_id,
        category: cleanPayload.category,
      });
      invalidateSwrCache('shop:v6:catalog:');
      invalidateSwrCache('shop:unified:catalog');
      return fallback;
    }
    throw err;
  }
}

export async function upgradeCosmeticTierV6(
  itemId: string,
  targetTier?: number
): Promise<AtomicEconomyMutationResponse> {
  const cleanId = itemId.trim();
  const payload = {
    item_id: cleanId,
    ...(targetTier ? { target_tier: Math.max(2, Math.min(7, Math.round(targetTier))) } : {}),
    idempotency_key: `upg_${cleanId}_${targetTier || 'next'}_${Date.now()}`,
  };
  try {
    const res = await api.post<AtomicEconomyMutationResponse>('/api/shop/upgrade-direct', payload);
    invalidateSwrCache('shop:v6:catalog:');
    invalidateSwrCache('shop:v7:');
    return res;
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
      const res = await api.post<AtomicEconomyMutationResponse>('/api/economy/upgrade-cosmetic', payload);
      invalidateSwrCache('shop:v6:catalog:');
      return res;
    }
    throw err;
  }
}

function normalizeServerCombo(raw: Record<string, unknown>, idx: number): ThemeComboPack {
  const fallback = V6_THEME_COMBO_PACKS[idx % V6_THEME_COMBO_PACKS.length];
  const id = String(raw.id || fallback.id);
  const matchedFallback = V6_THEME_COMBO_PACKS.find((c) => c.id === id) || fallback;
  const rawItems = Array.isArray(raw.items) ? raw.items : null;
  const rawItemIds = Array.isArray(raw.item_ids)
    ? raw.item_ids.map((x) => String(x))
    : matchedFallback.item_ids;

  const items = rawItems
    ? rawItems.map((it, i) => {
        if (typeof it === 'string') {
          const ref = matchedFallback.items[i];
          return {
            slot: ref?.slot || 'background',
            slotLabel: ref?.slotLabel || 'Vật phẩm trong bộ',
            itemId: it,
            itemName: ref?.itemName || it,
          };
        }
        const obj = it as Record<string, unknown>;
        const ref = matchedFallback.items[i];
        return {
          slot: (String(obj.slot || ref?.slot || 'background') as ThemeComboPack['items'][number]['slot']),
          slotLabel: String(obj.slot_label || obj.slotLabel || ref?.slotLabel || 'Vật phẩm'),
          itemId: String(obj.item_id || obj.itemId || obj.id || ref?.itemId || ''),
          itemName: String(obj.item_name || obj.itemName || obj.name || ref?.itemName || ''),
        };
      })
    : matchedFallback.items;

  const rawColors = Array.isArray(raw.colors) && raw.colors.length >= 3
    ? ([String(raw.colors[0]), String(raw.colors[1]), String(raw.colors[2])] as [string, string, string])
    : matchedFallback.colors;

  const priceMlc =
    typeof raw.price_mlc === 'number'
      ? raw.price_mlc
      : typeof raw.price === 'number'
      ? raw.price
      : matchedFallback.price_mlc;
  const originalPrice =
    typeof raw.original_price_mlc === 'number'
      ? raw.original_price_mlc
      : matchedFallback.original_price_mlc;
  const discountPct =
    typeof raw.discount_percent === 'number'
      ? raw.discount_percent
      : originalPrice > 0
      ? Math.max(0, Math.round(((originalPrice - priceMlc) / originalPrice) * 100))
      : matchedFallback.discount_percent;

  return {
    id,
    name: String(raw.name || matchedFallback.name),
    tagline: String(raw.tagline || matchedFallback.tagline),
    description: String(raw.description || matchedFallback.description),
    rarity: (String(raw.rarity || matchedFallback.rarity) as ThemeComboPack['rarity']),
    price_mlc: priceMlc,
    price_mld: typeof raw.price_mld === 'number' ? raw.price_mld : matchedFallback.price_mld,
    original_price_mlc: originalPrice,
    discount_percent: discountPct,
    colors: rawColors,
    vfx_preset: String(raw.vfx_preset || matchedFallback.vfx_preset),
    beat_sync_ready:
      typeof raw.beat_sync_ready === 'boolean'
        ? raw.beat_sync_ready
        : typeof raw.beat_sync === 'boolean'
        ? raw.beat_sync
        : matchedFallback.beat_sync_ready,
    items,
    item_ids: rawItemIds.length > 0 ? rawItemIds : items.map((i) => i.itemId).filter(Boolean),
  };
}

export async function fetchShopCombosV6(force = false): Promise<ThemeComboPack[]> {
  return fetchWithSwr<ThemeComboPack[]>(
    'shop:v6:combos',
    async () => {
      try {
        const res = await api.get<{ combos?: Record<string, unknown>[]; items?: Record<string, unknown>[] } | Record<string, unknown>[]>(
          '/api/shop/combos'
        );
        const arr = Array.isArray(res)
          ? res
          : Array.isArray(res?.combos)
          ? res.combos
          : Array.isArray(res?.items)
          ? res.items
          : [];
        if (arr.length > 0) {
          return arr.map((item, idx) => normalizeServerCombo(item, idx));
        }
      } catch {
        // Fallback to curated client definitions if endpoint is unavailable
      }
      return V6_THEME_COMBO_PACKS;
    },
    { staleTimeMs: 90_000, force }
  );
}

export async function purchaseShopComboV6(
  comboId: string,
  idempotencyKey?: string
): Promise<AtomicEconomyMutationResponse> {
  const res = await api.post<AtomicEconomyMutationResponse>(
    `/api/economy/combos/${encodeURIComponent(comboId)}/purchase`,
    { idempotency_key: idempotencyKey || `combo_${comboId}_${Date.now()}` }
  );
  invalidateSwrCache('shop:v6:combos');
  invalidateSwrCache('shop:v6:catalog:');
  return res;
}

export async function applyShopComboV6(comboId: string): Promise<AtomicEconomyMutationResponse> {
  return api.post<AtomicEconomyMutationResponse>(
    `/api/economy/combos/${encodeURIComponent(comboId)}/apply`,
    {}
  );
}

export async function fetchServerEventsV6(force = false): Promise<ServerEventsListResponse> {
  return fetchWithSwr<ServerEventsListResponse>(
    'events:v6:list',
    async () => {
      const res = await api.get<
        Partial<ServerEventsListResponse> & { items?: ServerEventItem[]; data?: ServerEventItem[] }
      >('/api/events');
      const list = Array.isArray(res?.events)
        ? res.events
        : Array.isArray(res?.items)
        ? res.items
        : Array.isArray(res?.data)
        ? res.data
        : [];
      const mlcMult = res?.active_multipliers?.mlc ?? res?.active_mlc_multiplier ?? 1;
      const mldMult = res?.active_multipliers?.mld ?? res?.active_mld_multiplier ?? 1;
      return {
        events: list,
        active_multipliers: { mlc: mlcMult, mld: mldMult },
        active_mlc_multiplier: mlcMult,
        active_mld_multiplier: mldMult,
        server_now_ms: res?.server_now_ms ?? Date.now(),
        server_time: res?.server_time || new Date().toISOString(),
      };
    },
    { staleTimeMs: 30_000, force }
  );
}

export async function claimServerEventV6(
  eventId: string,
  idempotencyKey?: string
): Promise<ClaimEventResponse> {
  const res = await api.post<ClaimEventResponse>(
    `/api/events/${encodeURIComponent(eventId)}/claim`,
    { idempotency_key: idempotencyKey || `event_${eventId}_${Date.now()}` }
  );
  // Optimistically patch cached events list
  const cached = getSwrCached<ServerEventsListResponse>('events:v6:list');
  if (cached?.data) {
    setSwrCached(
      'events:v6:list',
      {
        ...cached.data,
        events: cached.data.events.map((ev) =>
          ev.id === eventId ? { ...ev, claimed: true, can_claim: false } : ev
        ),
      },
      30_000
    );
  }
  return res;
}
