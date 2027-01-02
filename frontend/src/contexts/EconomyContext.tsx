import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useInRouterContext, useLocation } from 'react-router-dom';
import {
  CATALOG_BY_CATEGORY,
  CATEGORY_META,
  DEFAULT_EQUIPPED_IDS,
  FREE_STARTER_ITEM_IDS,
  SHOP_CATEGORY_LIST,
} from '@/catalog';
import {
  DEFAULT_EFFECT_TOGGLES,
  type EffectIntensity,
  type EffectToggles,
  type EffectsPreviewOverride,
  type EquipSlotKey,
  type ShopCategoryId,
} from '@/catalog/types';
import { useAuth } from '@/contexts/AuthContext';
import { useGraphics } from '@/contexts/GraphicsContext';
import {
  CURATED_LEARNING_THEME_IDS,
  FREE_THEME_IDS,
  THEME_SELECTED_EVENT,
  isAnyCustomShopThemeId,
  resolveCanonicalThemeId,
  useTheme,
  type CanonicalThemeId,
  type LearningThemeId,
  type ThemeId,
} from '@/contexts/ThemeContext';
import { useToast } from '@/contexts/ToastContext';
import { VisualFXProvider } from '@/effects/VisualFXProvider';
import { detectDeviceTier, dispatchCoinFly, dispatchTaskEffect } from '@/effects/canvasEngine';
import {
  ensureAudioUnlocked,
  playSound,
  setActiveSoundPack,
  setSoundMasterVolume,
  setSoundMuted as applyEngineSoundMuted,
} from '@/effects/soundEngine';
import {
  ApiError,
  createEconomyPreset,
  deleteEconomyPreset as apiDeleteEconomyPreset,
  equipEconomyPreset,
  getAuthToken,
  getEconomyLedger,
  getEconomyPresets,
  getEconomyWallet,
  updateEconomyPreset,
} from '@/lib/api';
import {
  purchaseEconomyItemV6,
  upgradeCosmeticTierV6,
  type AtomicEconomyMutationResponse,
} from '@/lib/apiV6Shop';
import {
  canonicalizeItemId,
  computeCumulativeUpgradeCostV7,
  equipDirectV7,
  upgradeDirectV7,
  type InventoryItemEntry,
} from '@/lib/apiV7ShopSocial';
import { fetchAppBootstrap } from '@/lib/bootstrap';
import { formatNumber } from '@/lib/format';
import { realtimeWs } from '@/lib/ws';
import {
  getLocalCoinLedger,
  getLocalWalletState,
  putLocalCoinLedgerBatch,
  putLocalCoinLedgerEntry,
  saveLocalWalletState,
} from '@/lib/indexedDb';
import {
  enqueueCheckinMutation,
  enqueueEarnMutation,
  enqueueEquipMutation,
  enqueuePurchaseMutation,
  flushOutbox,
  getOutboxSnapshot,
  initOutboxAutoSync,
  onOutboxError,
  onOutboxWalletReconciled,
  subscribeOutboxStatus,
} from '@/lib/outboxSync';
import { generateUuidV7 } from '@/lib/uuidv7';
import { getWasmSync, isWasmMainReady } from '@/lib/wasmRuntime';
import {
  COIN_REWARD_RULES,
  computeStreakMultiplier,
  type CoinLedgerEntry,
  type CoinRewardReason,
  type EquippedLoadout,
  type LoadoutPreset,
  type SyncEngineStatus,
  type UserWallet,
} from '@/types';

// ============================================================
// Constants & Event Contracts
// ============================================================

export const EFFECTS_PREFS_STORAGE_KEY = 'metalearn_effects_prefs_v3';
export const AWARD_COIN_EVENT = 'metalearn:award-coin';
export const ONBOARDING_COMPLETED_EVENT = 'metalearn:onboarding-completed';
export const HANDBOOK_PROGRESS_EVENT = 'metalearn:handbook-progress';
export const MAX_LOADOUT_PRESETS = 12;
export const MAX_NEW_LOADOUT_PRESETS = 5;
export const MAX_CUSTOM_AVATAR_BYTES = 256 * 1024;

const FREE_STARTER_SET: ReadonlySet<string> = new Set(FREE_STARTER_ITEM_IDS);

const ALLOWED_AVATAR_DATA_PREFIXES = [
  'data:image/png;base64,',
  'data:image/jpeg;base64,',
  'data:image/jpg;base64,',
  'data:image/webp;base64,',
  'data:image/gif;base64,',
] as const;

/** Mirrors backend canonical milestone tiers (50..300 MLC). */
export const CANONICAL_MILESTONE_REWARDS: Readonly<Record<string, number>> = {
  streak_3: 50,
  first_purchase: 50,
  earned_500: 50,
  first_exam: 50,
  first_module: 50,
  modules_5: 75,
  exams_5: 75,
  focus_5: 75,
  mistakes_5: 75,
  streak_7: 100,
  collector_5: 100,
  mistakes_10: 100,
  earned_1000: 100,
  modules_10: 150,
  exams_10: 150,
  focus_20: 150,
  handbook_all: 150,
  earned_2000: 150,
  streak_14: 200,
  collector_15: 200,
  mistakes_25: 200,
  modules_25: 250,
  exams_25: 250,
  focus_50: 250,
  streak_30: 300,
  collector_30: 300,
  earned_5000: 300,
};

export interface EconomyEffectToggles extends EffectToggles {
  /** Synchronized alias for `sounds` so both `sounds` and `soundPacks` keys work seamlessly. */
  soundPacks: boolean;
}

export interface StoredEffectsPrefs {
  effectToggles: EconomyEffectToggles;
  effectIntensity: EffectIntensity;
  masterVolume: number;
  soundMuted: boolean;
}

export interface AwardCoinEventDetail {
  reason: CoinRewardReason;
  idempotencyKey?: string;
  label?: string;
  originX?: number;
  originY?: number;
  amount?: number;
  metadata?: Record<string, unknown>;
}

export interface HandbookProgressEventDetail {
  chapterId?: string;
  readChapters?: string[];
}

export interface EarnCoinsOptions {
  idempotencyKey?: string;
  label?: string;
  originX?: number;
  originY?: number;
  amount?: number;
  metadata?: Record<string, unknown>;
  silent?: boolean;
}

export interface EarnActionResult {
  awarded: number;
  balance: number;
  duplicate: boolean;
  capped: boolean;
  reason: CoinRewardReason;
}

export interface CheckinActionResult {
  awarded: number;
  balance: number;
  dailyStreak: number;
  streakMultiplier: number;
  alreadyCheckedIn: boolean;
  checkinDate: string;
}

export interface PurchaseActionResult {
  purchased: boolean;
  alreadyOwned: boolean;
  insufficientCoins: boolean;
  balance: number;
  itemId: string;
}

export type UserWalletWithInventory = UserWallet & {
  inventory?: Record<string, InventoryItemEntry>;
};

export interface EconomyContextValue {
  wallet: UserWalletWithInventory;
  ledger: CoinLedgerEntry[];
  loading: boolean;
  syncStatus: SyncEngineStatus;
  pendingCount: number;
  checkedInToday: boolean;
  streakMultiplier: number;
  nextCheckinReward: number;
  isOwned: (itemId: string) => boolean;
  isItemOwned: (itemId: string) => boolean;
  getItemQuantity: (itemId: string) => number;
  getItemTier: (itemId: string) => number;
  isThemeOwned: (themeId: CanonicalThemeId | ThemeId | string) => boolean;
  isEquipped: (category: ShopCategoryId, itemId: string) => boolean;
  equipV3Slot: (
    slot: 'banner' | 'chat_bubble' | 'pet_id' | 'bgm_pack' | 'animated_theme',
    itemId: string | null
  ) => boolean;
  setEquippedStickers: (stickerIds: string[]) => boolean;
  earnCoins: (reason: CoinRewardReason, opts?: EarnCoinsOptions) => EarnActionResult;
  dailyCheckin: (origin?: { x?: number; y?: number }) => CheckinActionResult;
  purchaseItem: (
    itemId: string,
    category: ShopCategoryId | 'themes' | string,
    price: number,
    opts?: { priceMld?: number }
  ) => PurchaseActionResult;
  purchaseTheme: (themeId: CanonicalThemeId | string, price: number) => PurchaseActionResult;
  upgradeCosmeticItem: (
    itemId: string,
    targetTier?: number
  ) => Promise<AtomicEconomyMutationResponse>;
  upgradeCosmeticDirect: (
    itemId: string,
    targetTier: number
  ) => Promise<AtomicEconomyMutationResponse>;
  applyWalletReconciliation: (payload: AtomicEconomyMutationResponse) => void;
  equipItem: (category: ShopCategoryId | 'themes', itemId: string) => boolean;
  unequipCategory: (category: ShopCategoryId) => void;
  shuffleLoadout: () => EquippedLoadout;
  syncPresetsFromServer: () => Promise<LoadoutPreset[]>;
  savePreset: (name: string) => Promise<LoadoutPreset | null>;
  renamePreset: (presetId: string, newName: string) => Promise<boolean>;
  applyPreset: (presetId: string) => Promise<boolean>;
  deletePreset: (presetId: string) => Promise<void>;
  setCustomAvatarUrl: (url: string | null) => boolean;
  markOnboardingComplete: () => void;
  markHandbookChapterRead: (chapterId: string) => { awarded: number; firstChapter: boolean };
  claimMilestone: (milestoneId: string, amount?: number, label?: string) => EarnActionResult;
  effectToggles: EconomyEffectToggles;
  updateEffectToggles: (partial: Partial<EconomyEffectToggles>) => void;
  effectIntensity: EffectIntensity;
  setEffectIntensity: (intensity: EffectIntensity) => void;
  masterVolume: number;
  setMasterVolume: (volume: number) => void;
  soundMuted: boolean;
  setSoundMuted: (muted: boolean) => void;
  previewOverride: EffectsPreviewOverride | null;
  setPreviewOverride: (override: EffectsPreviewOverride | null) => void;
  triggerTaskCelebration: (x?: number, y?: number, effectId?: string) => void;
  updateExamEquipped: (
    nextExamEquipped: import('@/types').ExamEquippedLoadout,
    opts?: { ownedItems?: string[]; balance?: number }
  ) => void;
  refreshWallet: () => Promise<void>;
  syncNow: () => Promise<void>;
}

// ============================================================
// Pure Date, Wallet & Preference Helpers
// ============================================================

export function getUtc7DateString(tsMs = Date.now()): string {
  if (isWasmMainReady()) {
    try {
      return getWasmSync().utc7_date_string_wasm(tsMs);
    } catch {
      // fall through
    }
  }
  const shifted = new Date(tsMs + 7 * 3600 * 1000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function computeNextStreakLocal(
  lastCheckinDate: string | null | undefined,
  currentStreak: number,
  todayYmd: string
): { nextStreak: number; alreadyCheckedIn: boolean } {
  if (isWasmMainReady()) {
    try {
      return JSON.parse(
        getWasmSync().compute_next_streak_json(lastCheckinDate || '', currentStreak, todayYmd)
      ) as { nextStreak: number; alreadyCheckedIn: boolean };
    } catch {
      // fall through
    }
  }
  if (lastCheckinDate === todayYmd) {
    return { nextStreak: Math.max(1, currentStreak || 1), alreadyCheckedIn: true };
  }
  return { nextStreak: Math.max(1, (currentStreak || 0) + 1), alreadyCheckedIn: false };
}

function createDefaultWallet(): UserWallet {
  const now = Date.now();
  const today = getUtc7DateString(now);
  const freeThemeKeys = Array.from(FREE_THEME_IDS).map((id) => `theme:${id}`);
  return {
    balance: 0,
    total_earned: 0,
    mld_balance: 0,
    mld_total_earned: 0,
    mlg_balance: 0,
    mlg_total_earned: 0,
    exp: 0,
    daily_streak: 0,
    last_checkin_date: null,
    owned_items: [...freeThemeKeys],
    equipped: {
      title: DEFAULT_EQUIPPED_IDS.title,
      badge: DEFAULT_EQUIPPED_IDS.badge,
      ui_effect: DEFAULT_EQUIPPED_IDS.ui_effect,
      sound_pack: DEFAULT_EQUIPPED_IDS.sound_pack,
      background: DEFAULT_EQUIPPED_IDS.background,
      task_effect: DEFAULT_EQUIPPED_IDS.task_effect,
      cursor_trail: DEFAULT_EQUIPPED_IDS.cursor_trail,
      click_effect: DEFAULT_EQUIPPED_IDS.click_effect,
      avatar: DEFAULT_EQUIPPED_IDS.avatar,
      avatar_frame: DEFAULT_EQUIPPED_IDS.avatar_frame,
      theme: 'light',
      custom_avatar_url: null,
      banner: null,
      chat_bubble: null,
      stickers: [],
      pet_id: null,
      bgm_pack: null,
      animated_theme: null,
    },
    presets: [],
    onboarding_completed_v1: false,
    read_handbook_chapters: [],
    claimed_milestones: [],
    daily_caps_date: today,
    daily_caps_used: {},
    daily_mlc_earned: 0,
    daily_target_counts: {},
    cosmetic_tiers: {},
    arena_tickets: 0,
    streak_freezes: 0,
    ai_pro_credits: 0,
    schema_version: 3,
    version: 1,
    updated_at_ms: now,
  };
}

function syncMldFields(w: UserWallet, incoming?: Partial<UserWallet> | null): UserWallet {
  const mld =
    incoming?.mld_balance ??
    incoming?.mlg_balance ??
    w.mld_balance ??
    w.mlg_balance ??
    0;
  const mldTotal =
    incoming?.mld_total_earned ??
    incoming?.mlg_total_earned ??
    w.mld_total_earned ??
    w.mlg_total_earned ??
    0;
  return {
    ...w,
    mld_balance: mld,
    mlg_balance: mld,
    mld_total_earned: mldTotal,
    mlg_total_earned: mldTotal,
  };
}

function mergeEquippedWithoutClobber(
  prevEq: EquippedLoadout,
  incomingEq?: Partial<EquippedLoadout> | null
): EquippedLoadout {
  if (!incomingEq) return prevEq;
  const merged: EquippedLoadout = { ...prevEq };
  const keys = Object.keys(incomingEq) as Array<keyof EquippedLoadout>;
  for (const key of keys) {
    const val = incomingEq[key];
    if (val === undefined) continue;
    if (key === 'stickers') {
      if (Array.isArray(val) && (val.length > 0 || !Array.isArray(prevEq.stickers) || prevEq.stickers.length === 0)) {
        merged.stickers = val;
      }
      continue;
    }
    if (val !== null && val !== '') {
      (merged as unknown as Record<string, unknown>)[key] = val;
    } else if (val === null && (prevEq[key] === undefined || prevEq[key] === null)) {
      (merged as unknown as Record<string, unknown>)[key] = null;
    }
  }
  return merged;
}

function mergeInventoryMaps(
  prevInv?: Record<string, InventoryItemEntry> | null,
  incomingInv?: Record<string, InventoryItemEntry> | null,
  ownedItems?: string[],
  cosmeticTiers?: Record<string, number>
): Record<string, InventoryItemEntry> {
  const merged: Record<string, InventoryItemEntry> = {};
  const nowIso = new Date().toISOString();

  const applyMap = (src?: Record<string, InventoryItemEntry> | null) => {
    if (!src) return;
    for (const [k, entry] of Object.entries(src)) {
      const canon = canonicalizeItemId(entry?.item_id || k);
      if (!canon) continue;
      const prev = merged[canon];
      const nextQty = typeof entry?.quantity === 'number' ? entry.quantity : prev?.quantity ?? 1;
      const nextTier = Math.max(
        1,
        Math.min(7, Math.round(entry?.tier ?? prev?.tier ?? 1))
      );
      merged[canon] = {
        item_id: canon,
        quantity: Math.max(0, nextQty),
        tier: nextTier,
        acquired_at: entry?.acquired_at || prev?.acquired_at || nowIso,
        source: entry?.source || prev?.source || 'shop',
        trade_locked_until: entry?.trade_locked_until ?? prev?.trade_locked_until ?? null,
        serial_number: entry?.serial_number ?? prev?.serial_number ?? null,
      };
    }
  };

  applyMap(prevInv);
  applyMap(incomingInv);

  for (const rawId of ownedItems || []) {
    const canon = canonicalizeItemId(rawId);
    if (!canon) continue;
    const tierFromMap = cosmeticTiers?.[rawId] ?? cosmeticTiers?.[canon] ?? 1;
    if (!merged[canon]) {
      merged[canon] = {
        item_id: canon,
        quantity: 1,
        tier: Math.max(1, Math.min(7, tierFromMap)),
        acquired_at: nowIso,
        source: 'migration',
      };
    } else if (tierFromMap > merged[canon].tier) {
      merged[canon] = { ...merged[canon], tier: Math.min(7, tierFromMap) };
    }
  }

  for (const [rawId, tierVal] of Object.entries(cosmeticTiers || {})) {
    const canon = canonicalizeItemId(rawId);
    if (!canon || !merged[canon]) continue;
    const clamped = Math.max(1, Math.min(7, Math.round(tierVal || 1)));
    if (clamped > merged[canon].tier) {
      merged[canon] = { ...merged[canon], tier: clamped };
    }
  }

  return merged;
}

export function mergeWalletPatch(
  prev: UserWalletWithInventory,
  incoming: Partial<UserWalletWithInventory> & {
    patch_only?: boolean;
    authoritative?: boolean;
    items_granted?: string[];
    inventoryDelta?: string[];
  }
): UserWalletWithInventory {
  const isPartialPatch =
    Boolean(incoming.patch_only) ||
    !Array.isArray(incoming.owned_items) ||
    !incoming.equipped;

  const combineWithInventory = (
    baseWallet: UserWalletWithInventory,
    replaceInventory = false
  ): UserWalletWithInventory => {
    const nextInv = mergeInventoryMaps(
      replaceInventory ? undefined : prev.inventory,
      incoming.inventory ?? baseWallet.inventory,
      baseWallet.owned_items,
      baseWallet.cosmetic_tiers
    );
    const invOwnedIds = Object.values(nextInv)
      .filter((e) => (e?.quantity ?? 0) >= 1)
      .map((e) => e.item_id);
    const invTiers: Record<string, number> = { ...(baseWallet.cosmetic_tiers || {}) };
    for (const [k, entry] of Object.entries(nextInv)) {
      if (entry.tier > (invTiers[k] || 1)) invTiers[k] = entry.tier;
    }
    return {
      ...baseWallet,
      inventory: nextInv,
      owned_items: Array.from(new Set([...(baseWallet.owned_items || []), ...invOwnedIds])),
      cosmetic_tiers: invTiers,
    };
  };

  if (!isPartialPatch) {
    const norm = normalizeWallet(incoming);
    const trustServerInventory = Boolean(incoming.authoritative);
    return combineWithInventory(
      syncMldFields(
        {
          ...norm,
          equipped: mergeEquippedWithoutClobber(prev.equipped, norm.equipped),
          owned_items: Array.from(
            new Set([
              ...(trustServerInventory ? [] : prev.owned_items || []),
              ...(norm.owned_items || []),
              ...(incoming.items_granted || []),
              ...(incoming.inventoryDelta || []),
            ])
          ),
          cosmetic_tiers: trustServerInventory
            ? { ...(norm.cosmetic_tiers || {}) }
            : {
                ...(prev.cosmetic_tiers || {}),
                ...(norm.cosmetic_tiers || {}),
              },
          presets:
            Array.isArray(norm.presets) && norm.presets.length > 0
              ? norm.presets
              : prev.presets,
          exam_equipped:
            norm.exam_equipped || prev.exam_equipped
              ? { ...(prev.exam_equipped || {}), ...(norm.exam_equipped || {}) }
              : undefined,
        },
        incoming
      ),
      trustServerInventory
    );
  }
  if (isWasmMainReady()) {
    try {
      const merged = JSON.parse(
        getWasmSync().merge_wallet_patch_json(JSON.stringify(prev), JSON.stringify(incoming))
      ) as UserWalletWithInventory;
      return combineWithInventory(
        syncMldFields(
          {
            ...merged,
            equipped: mergeEquippedWithoutClobber(prev.equipped, incoming.equipped ?? merged.equipped),
            owned_items: Array.from(
              new Set([
                ...(prev.owned_items || []),
                ...(merged.owned_items || []),
                ...(incoming.owned_items || []),
                ...(incoming.items_granted || []),
                ...(incoming.inventoryDelta || []),
              ])
            ),
            cosmetic_tiers: {
              ...(prev.cosmetic_tiers || {}),
              ...(merged.cosmetic_tiers || {}),
              ...(incoming.cosmetic_tiers || {}),
            },
            presets:
              Array.isArray(incoming.presets) && incoming.presets.length > 0
                ? incoming.presets
                : prev.presets,
            exam_equipped:
              incoming.exam_equipped || prev.exam_equipped
                ? { ...(prev.exam_equipped || {}), ...(incoming.exam_equipped || {}) }
                : undefined,
            updated_at_ms: Math.max(prev.updated_at_ms, merged.updated_at_ms || 0, Date.now()),
          },
          incoming
        )
      );
    } catch {
      // fall through
    }
  }
  return combineWithInventory(
    syncMldFields(
      {
        ...prev,
        ...incoming,
        equipped: mergeEquippedWithoutClobber(prev.equipped, incoming.equipped),
        owned_items: Array.from(
          new Set([
            ...(prev.owned_items || []),
            ...(incoming.owned_items || []),
            ...(incoming.items_granted || []),
            ...(incoming.inventoryDelta || []),
          ])
        ),
        cosmetic_tiers: {
          ...(prev.cosmetic_tiers || {}),
          ...(incoming.cosmetic_tiers || {}),
        },
        presets:
          Array.isArray(incoming.presets) && incoming.presets.length > 0
            ? incoming.presets
            : prev.presets,
        exam_equipped:
          incoming.exam_equipped || prev.exam_equipped
            ? { ...(prev.exam_equipped || {}), ...(incoming.exam_equipped || {}) }
            : undefined,
        updated_at_ms: Math.max(prev.updated_at_ms, incoming.updated_at_ms || 0, Date.now()),
      },
      incoming
    )
  );
}

function normalizeWallet(raw: Partial<UserWalletWithInventory> | null | undefined): UserWalletWithInventory {
  const base: UserWalletWithInventory = { ...createDefaultWallet(), inventory: {} };
  if (!raw) return base;
  let normalized: UserWalletWithInventory;
  if (isWasmMainReady()) {
    try {
      const parsed = JSON.parse(
        getWasmSync().normalize_full_wallet_json(
          JSON.stringify(raw),
          JSON.stringify(base.equipped),
          JSON.stringify(base.owned_items),
          Date.now()
        )
      ) as UserWalletWithInventory;
      normalized = syncMldFields(parsed, raw);
    } catch {
      normalized = syncMldFields(
        {
          ...base,
          ...raw,
          equipped: { ...base.equipped, ...(raw.equipped || {}) },
          owned_items: Array.from(new Set([...base.owned_items, ...(raw.owned_items || [])])),
          updated_at_ms: raw.updated_at_ms || Date.now(),
        },
        raw
      );
    }
  } else {
    normalized = syncMldFields(
      {
        ...base,
        ...raw,
        equipped: { ...base.equipped, ...(raw.equipped || {}) },
        owned_items: Array.from(new Set([...base.owned_items, ...(raw.owned_items || [])])),
        updated_at_ms: raw.updated_at_ms || Date.now(),
      },
      raw
    );
  }
  const inventory = mergeInventoryMaps(
    undefined,
    raw.inventory,
    normalized.owned_items,
    normalized.cosmetic_tiers
  );
  return { ...normalized, inventory };
}

function defaultEffectsPrefs(): StoredEffectsPrefs {
  const tier = detectDeviceTier();
  const toggles: EconomyEffectToggles = {
    ...DEFAULT_EFFECT_TOGGLES,
    soundPacks: DEFAULT_EFFECT_TOGGLES.sounds,
  };
  return {
    effectToggles: toggles,
    effectIntensity: tier.recommendedIntensity === 'off' ? 'low' : tier.recommendedIntensity,
    masterVolume: 0.45,
    soundMuted: false,
  };
}

function loadEffectsPrefs(): StoredEffectsPrefs {
  const fallback = defaultEffectsPrefs();
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(EFFECTS_PREFS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<Omit<StoredEffectsPrefs, 'effectToggles'>> & {
      effectToggles?: Partial<EconomyEffectToggles>;
    };
    const rawToggles: Partial<EconomyEffectToggles> = parsed.effectToggles || {};
    const soundsEnabled =
      typeof rawToggles.sounds === 'boolean'
        ? rawToggles.sounds
        : typeof rawToggles.soundPacks === 'boolean'
        ? rawToggles.soundPacks
        : fallback.effectToggles.sounds;

    const toggles: EconomyEffectToggles = {
      backgrounds:
        typeof rawToggles.backgrounds === 'boolean'
          ? rawToggles.backgrounds
          : fallback.effectToggles.backgrounds,
      cursorTrails:
        typeof rawToggles.cursorTrails === 'boolean'
          ? rawToggles.cursorTrails
          : fallback.effectToggles.cursorTrails,
      clickEffects:
        typeof rawToggles.clickEffects === 'boolean'
          ? rawToggles.clickEffects
          : fallback.effectToggles.clickEffects,
      taskEffects:
        typeof rawToggles.taskEffects === 'boolean'
          ? rawToggles.taskEffects
          : fallback.effectToggles.taskEffects,
      uiEffects:
        typeof rawToggles.uiEffects === 'boolean'
          ? rawToggles.uiEffects
          : fallback.effectToggles.uiEffects,
      avatarFrames:
        typeof rawToggles.avatarFrames === 'boolean'
          ? rawToggles.avatarFrames
          : fallback.effectToggles.avatarFrames,
      sounds: soundsEnabled,
      soundPacks: soundsEnabled,
    };

    const intensity: EffectIntensity =
      parsed.effectIntensity === 'off' ||
      parsed.effectIntensity === 'low' ||
      parsed.effectIntensity === 'normal' ||
      parsed.effectIntensity === 'max'
        ? parsed.effectIntensity
        : fallback.effectIntensity;

    const masterVolume =
      typeof parsed.masterVolume === 'number' && Number.isFinite(parsed.masterVolume)
        ? Math.max(0, Math.min(1, parsed.masterVolume))
        : fallback.masterVolume;

    const soundMuted =
      typeof parsed.soundMuted === 'boolean' ? parsed.soundMuted : !soundsEnabled;

    return {
      effectToggles: toggles,
      effectIntensity: intensity,
      masterVolume,
      soundMuted,
    };
  } catch {
    return fallback;
  }
}

function saveEffectsPrefs(prefs: StoredEffectsPrefs): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(EFFECTS_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
}

function getWalletBadgeTargetPoint(): { x: number; y: number } {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return { x: 240, y: 28 };
  }
  const el = document.querySelector('[data-tour-id="header-coin-wallet"]');
  if (el) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
    }
  }
  return {
    x: Math.max(80, window.innerWidth - 96),
    y: 28,
  };
}

function resolveOriginPoint(originX?: number, originY?: number): { x: number; y: number } {
  if (
    typeof originX === 'number' &&
    typeof originY === 'number' &&
    Number.isFinite(originX) &&
    Number.isFinite(originY)
  ) {
    return { x: originX, y: originY };
  }
  if (typeof window !== 'undefined') {
    return {
      x: Math.round(window.innerWidth * 0.5),
      y: Math.round(window.innerHeight * 0.45),
    };
  }
  return { x: 320, y: 240 };
}

function isValidCustomAvatarUrl(url: string | null): boolean {
  if (url === null) return true;
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.length > MAX_CUSTOM_AVATAR_BYTES * 1.4) return false;
  if (trimmed.startsWith('/api/media/')) {
    return trimmed.length <= 512 && !trimmed.includes('..') && !trimmed.includes('\\');
  }
  const lower = trimmed.toLowerCase();
  if (!ALLOWED_AVATAR_DATA_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return false;
  }
  const commaIdx = trimmed.indexOf(',');
  if (commaIdx < 0) return false;
  const approxBytes = Math.ceil(((trimmed.length - commaIdx - 1) * 3) / 4);
  return approxBytes > 0 && approxBytes <= MAX_CUSTOM_AVATAR_BYTES;
}

/**
 * Dispatches a global MetaLearn Coin award event so any page or widget can reward
 * learners cleanly in 1 line without importing context hooks.
 */
export function awardMetaLearnCoin(opts: AwardCoinEventDetail): void {
  if (typeof window === 'undefined' || typeof CustomEvent === 'undefined') return;
  window.dispatchEvent(new CustomEvent<AwardCoinEventDetail>(AWARD_COIN_EVENT, { detail: opts }));
}

// ============================================================
// Rolling Counter Hook (Smooth RAF Animation)
// ============================================================

export function useRollingNumber(target: number, durationMs = 460): number {
  const [display, setDisplay] = useState<number>(target);
  const fromRef = useRef<number>(target);

  useEffect(() => {
    const startVal = fromRef.current;
    if (startVal === target) {
      setDisplay(target);
      return;
    }
    if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') {
      fromRef.current = target;
      setDisplay(target);
      return;
    }

    const startTime = Date.now();
    let rafId = 0;

    const tick = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(1, elapsed / Math.max(120, durationMs));
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(startVal + (target - startVal) * eased);
      fromRef.current = current;
      setDisplay(current);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        fromRef.current = target;
        setDisplay(target);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return display;
}

// ============================================================
// EconomyContext & Provider
// ============================================================

const EconomyContext = createContext<EconomyContextValue | null>(null);

export function EconomyProvider({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const { setThemeId, stopThemePreview, registerOwnershipChecker, reconcileThemeOwnership } = useTheme();
  const toast = useToast();

  const [wallet, setWallet] = useState<UserWallet>(() => createDefaultWallet());
  const [ledger, setLedger] = useState<CoinLedgerEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [syncStatus, setSyncStatus] = useState<SyncEngineStatus>(() => getOutboxSnapshot().status);
  const [pendingCount, setPendingCount] = useState<number>(() => getOutboxSnapshot().pendingCount);

  const initialPrefs = useMemo(() => loadEffectsPrefs(), []);
  const [effectToggles, setEffectToggles] = useState<EconomyEffectToggles>(
    initialPrefs.effectToggles
  );
  const [effectIntensity, setEffectIntensityState] = useState<EffectIntensity>(
    initialPrefs.effectIntensity
  );
  const [masterVolume, setMasterVolumeState] = useState<number>(initialPrefs.masterVolume);
  const [soundMuted, setSoundMutedState] = useState<boolean>(initialPrefs.soundMuted);
  const [previewOverride, setPreviewOverride] = useState<EffectsPreviewOverride | null>(null);

  const walletRef = useRef<UserWallet>(wallet);
  walletRef.current = wallet;
  const ledgerRef = useRef<CoinLedgerEntry[]>(ledger);
  ledgerRef.current = ledger;
  const seenIdempotencyKeysRef = useRef<Set<string>>(new Set());
  const pendingPurchasesRef = useRef<Map<string, Promise<void>>>(new Map());
  const prevUserIdRef = useRef<string | null>(null);
  const [serverHydrated, setServerHydrated] = useState<boolean>(() => !getAuthToken());

  // Persist effects & audio preferences and sync with Web Audio synth engine
  useEffect(() => {
    ensureAudioUnlocked();
  }, []);

  useEffect(() => {
    saveEffectsPrefs({
      effectToggles,
      effectIntensity,
      masterVolume,
      soundMuted,
    });
    applyEngineSoundMuted(soundMuted || !effectToggles.sounds);
    setSoundMasterVolume(masterVolume);
  }, [effectToggles, effectIntensity, masterVolume, soundMuted]);

  useEffect(() => {
    setActiveSoundPack(wallet.equipped.sound_pack ?? DEFAULT_EQUIPPED_IDS.sound_pack);
  }, [wallet.equipped.sound_pack]);

  // Hydrate instantly from local snapshot & ledger on mount
  useEffect(() => {
    let alive = true;
    Promise.all([getLocalWalletState('current'), getLocalCoinLedger(100)])
      .then(([savedWallet, savedLedger]) => {
        if (!alive) return;
        if (savedWallet) {
          const normalized = normalizeWallet(savedWallet);
          walletRef.current = normalized;
          setWallet(normalized);
        }
        if (Array.isArray(savedLedger) && savedLedger.length > 0) {
          setLedger(savedLedger);
          for (const entry of savedLedger) {
            if (entry.idempotency_key) {
              seenIdempotencyKeysRef.current.add(entry.idempotency_key);
            }
          }
        }
      })
      .catch(() => {
        // graceful fallback to default starter wallet
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, []);

  // Initialize outbox auto-sync & subscribe to status + server wallet reconciliations
  useEffect(() => {
    const detachAutoSync = initOutboxAutoSync();
    const unsubStatus = subscribeOutboxStatus((snap) => {
      setSyncStatus(snap.status);
      setPendingCount(snap.pendingCount);
    });
    const unsubWallet = onOutboxWalletReconciled((serverWallet) => {
      const merged = mergeWalletPatch(walletRef.current, serverWallet);
      walletRef.current = merged;
      setWallet(merged);
      void saveLocalWalletState(merged, 'current');
    });
    const unsubError = onOutboxError((ev) => {
      if (ev.code === 'ITEM_NOT_OWNED') {
        playSound('error');
        stopThemePreview();
        toast.warning(
          ev.message || 'Vật phẩm chưa được mở khóa — đã khôi phục trang bị hợp lệ.'
        );
        if (getAuthToken()) {
          void getEconomyWallet()
            .then(async (remote) => {
              const normalized = normalizeWallet(remote);
              walletRef.current = normalized;
              setWallet(normalized);
              await saveLocalWalletState(normalized, 'current');
            })
            .catch(() => {
              // keep local fallback
            });
        }
      }
    });
    return () => {
      unsubStatus();
      unsubWallet();
      unsubError();
      detachAutoSync();
    };
  }, [stopThemePreview, toast]);

  const refreshWallet = useCallback(async () => {
    if (!getAuthToken()) {
      setServerHydrated(true);
      return;
    }
    try {
      await flushOutbox();
      const [remoteWallet, remoteLedger] = await Promise.all([
        getEconomyWallet(),
        getEconomyLedger({ page: 1, limit: 50 }).catch(() => null),
      ]);
      const isCleanSync =
        getOutboxSnapshot().pendingCount === 0 && pendingPurchasesRef.current.size === 0;
      const merged = mergeWalletPatch(walletRef.current, {
        ...remoteWallet,
        authoritative: isCleanSync,
      });
      walletRef.current = merged;
      setWallet(merged);
      setServerHydrated(true);
      await saveLocalWalletState(merged, 'current');

      if (remoteLedger && Array.isArray(remoteLedger.items)) {
        setLedger(remoteLedger.items);
        for (const entry of remoteLedger.items) {
          if (entry.idempotency_key) {
            seenIdempotencyKeysRef.current.add(entry.idempotency_key);
          }
        }
        await putLocalCoinLedgerBatch(remoteLedger.items);
      }
    } catch {
      // Keep local snapshot cleanly when offline or server temporarily unreachable
      setServerHydrated(true);
    }
  }, []);

  // Reconcile wallet when user logs in or switches account + listen to realtime WS wallet pushes
  useEffect(() => {
    let alive = true;
    const nextUserId = user?.id ?? null;
    if (isAuthenticated && nextUserId) {
      if (prevUserIdRef.current && prevUserIdRef.current !== nextUserId) {
        seenIdempotencyKeysRef.current.clear();
        setServerHydrated(false);
      }
      prevUserIdRef.current = nextUserId;

      if (getOutboxSnapshot().pendingCount > 0) {
        void refreshWallet();
      } else {
        void fetchAppBootstrap().then(async (boot) => {
          if (!alive) return;
          if (boot && boot.authenticated && boot.wallet) {
            const merged = mergeWalletPatch(walletRef.current, boot.wallet);
            walletRef.current = merged;
            setWallet(merged);
            setServerHydrated(true);
            await saveLocalWalletState(merged, 'current');
            return;
          }
          await refreshWallet();
        });
      }
    } else if (!isAuthenticated && prevUserIdRef.current) {
      prevUserIdRef.current = null;
      setServerHydrated(true);
    }

    const unsubWalletWs = realtimeWs.on<
      Partial<UserWallet> & { patch_only?: boolean; items_granted?: string[] }
    >('wallet:updated', (payload) => {
      if (
        payload &&
        (typeof payload.balance === 'number' ||
          typeof payload.mld_balance === 'number' ||
          typeof payload.mlg_balance === 'number')
      ) {
        // CRITICAL PILLAR 1 FIX: Partial merge ONLY! NEVER overwrite equipped/presets/streak with defaults!
        const merged = mergeWalletPatch(walletRef.current, payload);
        walletRef.current = merged;
        setWallet(merged);
        void saveLocalWalletState(merged, 'current');
        // Only refetch full wallet if WS grant notification did NOT already carry updated `owned_items`
        if (
          Array.isArray(payload.items_granted) &&
          payload.items_granted.length > 0 &&
          !Array.isArray(payload.owned_items)
        ) {
          void refreshWallet();
        }
      } else {
        void refreshWallet();
      }
    });
    return () => {
      alive = false;
      unsubWalletWs();
    };
  }, [isAuthenticated, user?.id, refreshWallet]);

  const syncNow = useCallback(async () => {
    await flushOutbox({ force: true });
    if (getAuthToken()) {
      await refreshWallet();
    }
  }, [refreshWallet]);

  const updateExamEquipped = useCallback(
    (
      nextExamEquipped: import('@/types').ExamEquippedLoadout,
      opts?: { ownedItems?: string[]; balance?: number }
    ) => {
      const current = walletRef.current;
      const mergedOwned = Array.isArray(opts?.ownedItems)
        ? Array.from(new Set([...(current.owned_items || []), ...opts.ownedItems]))
        : current.owned_items;
      const timer =
        nextExamEquipped.timer_skin ??
        nextExamEquipped.timer_style ??
        current.exam_equipped?.timer_skin ??
        null;
      const mergedExamEquipped: import('@/types').ExamEquippedLoadout = {
        ...(current.exam_equipped || {}),
        ...nextExamEquipped,
        timer_skin: timer,
        timer_style: timer,
      };
      const nextWallet: UserWallet = {
        ...current,
        balance:
          typeof opts?.balance === 'number' && Number.isFinite(opts.balance)
            ? Math.max(0, Math.round(opts.balance))
            : current.balance,
        owned_items: mergedOwned,
        exam_equipped: mergedExamEquipped,
        updated_at_ms: Date.now(),
      };
      walletRef.current = nextWallet;
      setWallet(nextWallet);
      void saveLocalWalletState(nextWallet, 'current');
    },
    []
  );

  // Derived check-in & streak metrics
  const todayYmd = getUtc7DateString();
  const streakProjection = useMemo(
    () => computeNextStreakLocal(wallet.last_checkin_date, wallet.daily_streak, todayYmd),
    [wallet.last_checkin_date, wallet.daily_streak, todayYmd]
  );
  const checkedInToday = streakProjection.alreadyCheckedIn;
  const streakMultiplier = computeStreakMultiplier(
    checkedInToday ? Math.max(1, wallet.daily_streak) : streakProjection.nextStreak
  );
  const nextCheckinReward = Math.round(COIN_REWARD_RULES.daily_checkin.baseAmount * streakMultiplier);

  // P0.1 Unified Ownership: authoritative wallet.inventory (quantity >= 1) + owned_items canonical match
  const ownedSet = useMemo(() => {
    const s = new Set<string>();
    const inv = (wallet as UserWalletWithInventory).inventory;
    if (inv) {
      for (const [k, entry] of Object.entries(inv)) {
        if (!entry || (entry.quantity ?? 0) < 1) continue;
        const canon = canonicalizeItemId(entry.item_id || k);
        if (!canon) continue;
        s.add(canon);
        if (canon.startsWith('theme:')) {
          s.add(canon.slice(6));
        }
      }
    }
    for (const id of wallet.owned_items || []) {
      if (!id) continue;
      const canon = canonicalizeItemId(id);
      if (!canon) continue;
      // If inventory explicitly tracked quantity=0 (e.g., consumed chest / traded away), respect it
      if (inv && inv[canon] && inv[canon].quantity <= 0) continue;
      s.add(id);
      s.add(canon);
      if (canon.startsWith('theme:')) {
        s.add(canon.slice(6));
      }
    }
    return s;
  }, [wallet.owned_items, (wallet as UserWalletWithInventory).inventory]);

  const getItemQuantity = useCallback(
    (itemId: string): number => {
      if (!itemId) return 0;
      const canon = canonicalizeItemId(itemId);
      const inv = (wallet as UserWalletWithInventory).inventory;
      if (inv && canon in inv) {
        return Math.max(0, Math.floor(inv[canon]?.quantity ?? 0));
      }
      if (ownedSet.has(canon) || ownedSet.has(itemId)) return 1;
      return 0;
    },
    [wallet, ownedSet]
  );

  const getItemTier = useCallback(
    (itemId: string): number => {
      if (!itemId) return 1;
      const canon = canonicalizeItemId(itemId);
      const inv = (wallet as UserWalletWithInventory).inventory;
      const invTier = inv?.[canon]?.tier;
      const mapTier = wallet.cosmetic_tiers?.[itemId] ?? wallet.cosmetic_tiers?.[canon];
      return Math.max(1, Math.min(7, Math.round(invTier ?? mapTier ?? 1)));
    },
    [wallet]
  );

  const isThemeOwned = useCallback(
    (themeId: CanonicalThemeId | ThemeId | string): boolean => {
      if (!themeId) return false;
      const trimmed = String(themeId).trim();
      const bare = trimmed.startsWith('theme:') ? trimmed.slice(6) : trimmed;
      const lowerBare = bare.toLowerCase();
      if (
        CURATED_LEARNING_THEME_IDS.has(lowerBare as LearningThemeId) ||
        FREE_THEME_IDS.has(lowerBare as CanonicalThemeId)
      ) {
        return true;
      }
      if (isAnyCustomShopThemeId(trimmed)) {
        return (
          ownedSet.has(trimmed) ||
          ownedSet.has(trimmed.toLowerCase()) ||
          ownedSet.has(`theme:${bare}`) ||
          ownedSet.has(`theme:${lowerBare}`) ||
          ownedSet.has(bare) ||
          ownedSet.has(lowerBare)
        );
      }
      const canonical = resolveCanonicalThemeId(trimmed as ThemeId);
      if (FREE_THEME_IDS.has(canonical)) return true;
      return ownedSet.has(`theme:${canonical}`) || ownedSet.has(canonical);
    },
    [ownedSet]
  );

  // Register ownership guard in ThemeContext and auto-revert any unowned persisted theme
  // ONLY AFTER server wallet hydration completes so paid themes are never prematurely reverted!
  useEffect(() => {
    registerOwnershipChecker(isThemeOwned);
    if (!loading && serverHydrated) {
      reconcileThemeOwnership(isThemeOwned);
    }
    return () => {
      registerOwnershipChecker(null);
    };
  }, [isThemeOwned, loading, serverHydrated, registerOwnershipChecker, reconcileThemeOwnership]);

  const isOwned = useCallback(
    (itemId: string): boolean => {
      if (!itemId) return false;
      const lower = itemId.toLowerCase();
      if (FREE_STARTER_SET.has(itemId)) return true;
      if (itemId.startsWith('theme:')) {
        const bare = itemId.slice(6) as CanonicalThemeId;
        if (FREE_THEME_IDS.has(bare)) return true;
        return ownedSet.has(itemId) || ownedSet.has(bare) || ownedSet.has(lower);
      }
      if (FREE_THEME_IDS.has(itemId as CanonicalThemeId)) return true;
      return ownedSet.has(itemId) || ownedSet.has(lower) || ownedSet.has(`theme:${itemId}`);
    },
    [ownedSet]
  );

  const isEquipped = useCallback(
    (category: ShopCategoryId, itemId: string): boolean => {
      const slot = CATEGORY_META[category]?.equipSlot;
      if (!slot) return false;
      return wallet.equipped[slot] === itemId;
    },
    [wallet.equipped]
  );

  const triggerTaskCelebration = useCallback(
    (x?: number, y?: number, effectId?: string) => {
      if (!effectToggles.taskEffects || effectIntensity === 'off') return;
      const targetEffectId =
        effectId ??
        previewOverride?.taskEffectId ??
        walletRef.current.equipped.task_effect ??
        DEFAULT_EQUIPPED_IDS.task_effect;
      const pt = resolveOriginPoint(x, y);
      dispatchTaskEffect(targetEffectId || undefined, pt.x, pt.y);
    },
    [effectToggles.taskEffects, effectIntensity, previewOverride?.taskEffectId]
  );

  const commitWalletOptimistically = useCallback(
    (nextWallet: UserWallet, ledgerEntry?: CoinLedgerEntry) => {
      walletRef.current = nextWallet;
      setWallet(nextWallet);
      void saveLocalWalletState(nextWallet, 'current');
      if (ledgerEntry) {
        if (ledgerEntry.idempotency_key) {
          seenIdempotencyKeysRef.current.add(ledgerEntry.idempotency_key);
        }
        const nextLedger = [
          ledgerEntry,
          ...ledgerRef.current.filter((item) => item.id !== ledgerEntry.id),
        ].slice(0, 120);
        ledgerRef.current = nextLedger;
        setLedger(nextLedger);
        void putLocalCoinLedgerEntry(ledgerEntry);
      }
    },
    []
  );

  // ── Daily Check-in (Optimistic <16ms + Outbox) ────────────────────────────
  const dailyCheckin = useCallback(
    (origin?: { x?: number; y?: number }): CheckinActionResult => {
      const current = walletRef.current;
      const today = getUtc7DateString();
      const { nextStreak, alreadyCheckedIn } = computeNextStreakLocal(
        current.last_checkin_date,
        current.daily_streak,
        today
      );
      const mult = computeStreakMultiplier(nextStreak);

      if (alreadyCheckedIn) {
        return {
          awarded: 0,
          balance: current.balance,
          dailyStreak: current.daily_streak,
          streakMultiplier: computeStreakMultiplier(Math.max(1, current.daily_streak)),
          alreadyCheckedIn: true,
          checkinDate: today,
        };
      }

      const awarded = Math.round(COIN_REWARD_RULES.daily_checkin.baseAmount * mult);
      const nowMs = Date.now();
      const idempotencyKey = `checkin:${today}`;
      const capsReset = current.daily_caps_date !== today;
      const nextCaps = capsReset ? { daily_checkin: 1 } : { ...current.daily_caps_used, daily_checkin: 1 };

      const nextWallet: UserWallet = {
        ...current,
        balance: current.balance + awarded,
        total_earned: current.total_earned + awarded,
        daily_streak: nextStreak,
        last_checkin_date: today,
        daily_caps_date: today,
        daily_caps_used: nextCaps,
        version: current.version + 1,
        updated_at_ms: nowMs,
      };

      const entry: CoinLedgerEntry = {
        id: generateUuidV7(),
        idempotency_key: idempotencyKey,
        reason: 'daily_checkin',
        amount: awarded,
        balance_after: nextWallet.balance,
        metadata: { streak: nextStreak, multiplier: mult, date: today },
        created_at: new Date(nowMs).toISOString(),
        created_at_ms: nowMs,
      };

      enqueueCheckinMutation(
        { idempotency_key: idempotencyKey },
        {
          optimisticApply: () => {
            commitWalletOptimistically(nextWallet, entry);
          },
        }
      );

      const fromPt = resolveOriginPoint(origin?.x, origin?.y);
      const toPt = getWalletBadgeTargetPoint();
      dispatchCoinFly(fromPt.x, fromPt.y, toPt.x, toPt.y, awarded);
      triggerTaskCelebration(fromPt.x, fromPt.y);
      playSound('coin');
      toast.success(
        `Điểm danh ngày ${nextStreak} (×${mult.toFixed(1)}) thành công! Nhận +${awarded} MLC.`
      );

      return {
        awarded,
        balance: nextWallet.balance,
        dailyStreak: nextStreak,
        streakMultiplier: mult,
        alreadyCheckedIn: false,
        checkinDate: today,
      };
    },
    [commitWalletOptimistically, toast, triggerTaskCelebration]
  );

  // ── Earn MetaLearn Coin (Optimistic <16ms + Local Cap/Dedup Guard + Outbox) ─
  const earnCoins = useCallback(
    (reason: CoinRewardReason, opts?: EarnCoinsOptions): EarnActionResult => {
      if (reason === 'daily_checkin') {
        const res = dailyCheckin({ x: opts?.originX, y: opts?.originY });
        return {
          awarded: res.awarded,
          balance: res.balance,
          duplicate: res.alreadyCheckedIn,
          capped: res.alreadyCheckedIn,
          reason,
        };
      }

      const current = walletRef.current;
      const rule = COIN_REWARD_RULES[reason];
      if (!rule) {
        return {
          awarded: 0,
          balance: current.balance,
          duplicate: false,
          capped: true,
          reason,
        };
      }

      const idempotencyKey = (opts?.idempotencyKey || generateUuidV7()).trim();
      if (seenIdempotencyKeysRef.current.has(idempotencyKey)) {
        return {
          awarded: 0,
          balance: current.balance,
          duplicate: true,
          capped: false,
          reason,
        };
      }

      const today = getUtc7DateString();
      const capsReset = current.daily_caps_date !== today;
      const capsMap: Record<string, number> = capsReset ? {} : { ...current.daily_caps_used };
      const metadata = opts?.metadata ? { ...opts.metadata } : {};

      const handbookChapterId =
        (reason === 'handbook_chapter_first' || reason === 'handbook_chapter_read') &&
        typeof metadata.chapter_id === 'string'
          ? metadata.chapter_id.trim()
          : '';

      // Enforce lifetime & daily caps locally so UI matches server authoritatively
      if (reason === 'onboarding_complete' && current.onboarding_completed_v1) {
        return { awarded: 0, balance: current.balance, duplicate: true, capped: true, reason };
      }

      if (reason === 'handbook_chapter_first') {
        const priorOtherChapters = handbookChapterId
          ? current.read_handbook_chapters.filter((id) => id !== handbookChapterId).length
          : current.read_handbook_chapters.length;
        const alreadyFirst =
          seenIdempotencyKeysRef.current.has('handbook_chapter_first_v1') ||
          seenIdempotencyKeysRef.current.has('handbook:first') ||
          ledgerRef.current.some((e) => e.reason === 'handbook_chapter_first') ||
          priorOtherChapters >= 1;
        if (alreadyFirst) {
          return { awarded: 0, balance: current.balance, duplicate: true, capped: true, reason };
        }
      }

      if (reason === 'handbook_chapter_read') {
        const priorChaptersCount = handbookChapterId
          ? current.read_handbook_chapters.filter((id) => id !== handbookChapterId).length
          : current.read_handbook_chapters.length;
        const lifetimeReadAwards = ledgerRef.current.filter(
          (e) => e.reason === 'handbook_chapter_read'
        ).length;
        if (lifetimeReadAwards >= rule.maxCount || priorChaptersCount >= rule.maxCount + 1) {
          return { awarded: 0, balance: current.balance, duplicate: false, capped: true, reason };
        }
      }

      if (reason === 'exam_high_score') {
        const scorePct =
          typeof metadata.score_percent === 'number'
            ? metadata.score_percent
            : typeof metadata.score === 'number' &&
              typeof metadata.max_score === 'number' &&
              metadata.max_score > 0
            ? (metadata.score / metadata.max_score) * 100
            : 100;
        if (scorePct < 80) {
          return { awarded: 0, balance: current.balance, duplicate: false, capped: true, reason };
        }
      }

      let awarded = rule.baseAmount;
      let milestoneId: string | null = null;

      if (reason === 'milestone_claim') {
        const rawMid =
          typeof metadata.milestone_id === 'string'
            ? metadata.milestone_id.trim()
            : typeof metadata.id === 'string'
            ? metadata.id.trim()
            : '';
        if (!rawMid) {
          return { awarded: 0, balance: current.balance, duplicate: false, capped: true, reason };
        }
        milestoneId = rawMid;
        if (current.claimed_milestones.includes(rawMid)) {
          return { awarded: 0, balance: current.balance, duplicate: true, capped: true, reason };
        }
        const canonicalAmt = CANONICAL_MILESTONE_REWARDS[rawMid];
        if (canonicalAmt !== undefined) {
          awarded = canonicalAmt;
        } else if (typeof opts?.amount === 'number' && opts.amount >= 50 && opts.amount <= 300) {
          awarded = Math.max(50, Math.min(300, Math.floor(opts.amount / 25) * 25));
        } else {
          awarded = 50;
        }
      } else if (!rule.isLifetimeCap) {
        const usedToday = capsMap[reason] || 0;
        if (usedToday >= rule.maxCount) {
          return { awarded: 0, balance: current.balance, duplicate: false, capped: true, reason };
        }
      }

      const nowMs = Date.now();
      if (!rule.isLifetimeCap) {
        capsMap[reason] = (capsMap[reason] || 0) + 1;
      }

      const nextMilestones =
        milestoneId && !current.claimed_milestones.includes(milestoneId)
          ? [...current.claimed_milestones, milestoneId]
          : current.claimed_milestones;

      const nextHandbookChapters =
        handbookChapterId && !current.read_handbook_chapters.includes(handbookChapterId)
          ? [...current.read_handbook_chapters, handbookChapterId]
          : current.read_handbook_chapters;

      const nextWallet: UserWallet = {
        ...current,
        balance: current.balance + awarded,
        total_earned: current.total_earned + awarded,
        onboarding_completed_v1:
          reason === 'onboarding_complete' ? true : current.onboarding_completed_v1,
        read_handbook_chapters: nextHandbookChapters,
        claimed_milestones: nextMilestones,
        daily_caps_date: today,
        daily_caps_used: capsMap,
        version: current.version + 1,
        updated_at_ms: nowMs,
      };

      const entry: CoinLedgerEntry = {
        id: generateUuidV7(),
        idempotency_key: idempotencyKey,
        reason,
        amount: awarded,
        balance_after: nextWallet.balance,
        metadata,
        created_at: new Date(nowMs).toISOString(),
        created_at_ms: nowMs,
      };

      enqueueEarnMutation(
        {
          idempotency_key: idempotencyKey,
          reason,
          amount: awarded,
          metadata,
        },
        {
          optimisticApply: () => {
            commitWalletOptimistically(nextWallet, entry);
          },
        }
      );

      // Visual + Audio reward feedback (<16ms)
      const fromPt = resolveOriginPoint(opts?.originX, opts?.originY);
      const toPt = getWalletBadgeTargetPoint();
      dispatchCoinFly(fromPt.x, fromPt.y, toPt.x, toPt.y, awarded);
      triggerTaskCelebration(fromPt.x, fromPt.y);
      playSound('coin');

      if (!opts?.silent && opts?.label) {
        toast.success(`+${awarded} MLC — ${opts.label}`);
      }

      return {
        awarded,
        balance: nextWallet.balance,
        duplicate: false,
        capped: false,
        reason,
      };
    },
    [commitWalletOptimistically, dailyCheckin, toast, triggerTaskCelebration]
  );

  const applyWalletReconciliation = useCallback(
    (payload: AtomicEconomyMutationResponse) => {
      if (!payload) return;
      const prev = walletRef.current;
      const incomingWallet = payload.wallet ?? {};
      const deltaItems = [
        ...(Array.isArray(payload.owned_items) ? payload.owned_items : []),
        ...(Array.isArray(payload.inventoryDelta) ? payload.inventoryDelta : []),
        ...(Array.isArray(payload.granted_items) ? payload.granted_items : []),
        ...(Array.isArray(payload.reward_items) ? payload.reward_items : []),
        ...(Array.isArray(incomingWallet.owned_items) ? incomingWallet.owned_items : []),
      ];
      const nextCosmeticTiers: Record<string, number> = {
        ...(prev.cosmetic_tiers || {}),
        ...(incomingWallet.cosmetic_tiers || {}),
        ...(payload.cosmetic_tiers || {}),
      };
      const resolvedTier = payload.to_tier ?? payload.tier;
      if (payload.item_id && typeof resolvedTier === 'number' && resolvedTier >= 1) {
        const clamped = Math.max(1, Math.min(7, Math.round(resolvedTier)));
        nextCosmeticTiers[payload.item_id] = clamped;
        nextCosmeticTiers[canonicalizeItemId(payload.item_id)] = clamped;
      }

      const incomingInventory: Record<string, InventoryItemEntry> = {
        ...((incomingWallet as UserWalletWithInventory).inventory || {}),
        ...(payload.inventory || {}),
      };
      if (payload.item_id && typeof resolvedTier === 'number' && resolvedTier >= 1) {
        const canon = canonicalizeItemId(payload.item_id);
        const existingEntry =
          incomingInventory[canon] ?? (prev as UserWalletWithInventory).inventory?.[canon];
        incomingInventory[canon] = {
          item_id: canon,
          quantity: Math.max(1, existingEntry?.quantity ?? 1),
          tier: Math.max(1, Math.min(7, Math.round(resolvedTier))),
          acquired_at: existingEntry?.acquired_at || new Date().toISOString(),
          source: existingEntry?.source || 'shop',
          trade_locked_until: existingEntry?.trade_locked_until ?? null,
          serial_number: existingEntry?.serial_number ?? null,
        };
      }

      const nextMld =
        typeof payload.mld_balance === 'number'
          ? payload.mld_balance
          : typeof payload.mlg_balance === 'number'
          ? payload.mlg_balance
          : typeof incomingWallet.mld_balance === 'number'
          ? incomingWallet.mld_balance
          : typeof incomingWallet.mlg_balance === 'number'
          ? incomingWallet.mlg_balance
          : prev.mld_balance ?? prev.mlg_balance ?? 0;

      const nextBalance =
        typeof payload.balance === 'number'
          ? payload.balance
          : typeof incomingWallet.balance === 'number'
          ? incomingWallet.balance
          : prev.balance;

      const merged = mergeWalletPatch(prev as UserWalletWithInventory, {
        ...incomingWallet,
        patch_only: true,
        balance: nextBalance,
        mld_balance: nextMld,
        mlg_balance: nextMld,
        owned_items: Array.from(new Set([...(prev.owned_items || []), ...deltaItems])),
        inventory: incomingInventory,
        equipped: payload.equipped ?? incomingWallet.equipped,
        exam_equipped: payload.exam_equipped ?? incomingWallet.exam_equipped,
        cosmetic_tiers: nextCosmeticTiers,
        updated_at_ms: Date.now(),
      });

      walletRef.current = merged;
      setWallet(merged);
      void saveLocalWalletState(merged, 'current');
    },
    []
  );

  // ── Purchase Item / Theme (Optimistic <16ms + Immediate Server Persist — ZERO Outbox Lag!) ──
  const purchaseItem = useCallback(
    (
      itemId: string,
      category: ShopCategoryId | 'themes' | string,
      price: number,
      opts?: { priceMld?: number }
    ): PurchaseActionResult => {
      const current = walletRef.current;
      const safePrice = Math.max(0, Math.round(price));
      const safePriceMld = Math.max(0, Math.round(opts?.priceMld || 0));
      const currentMld = current.mld_balance ?? current.mlg_balance ?? 0;
      const cleanItemId = itemId.trim();
      const normalizedItemId =
        category === 'themes' && !cleanItemId.startsWith('theme:')
          ? `theme:${cleanItemId}`
          : cleanItemId;

      if (isOwned(normalizedItemId)) {
        return {
          purchased: false,
          alreadyOwned: true,
          insufficientCoins: false,
          balance: current.balance,
          itemId: normalizedItemId,
        };
      }

      if (current.balance < safePrice) {
        playSound('error');
        toast.warning(
          `Bạn cần thêm ${formatNumber(safePrice - current.balance)} MLC để mở khóa vật phẩm này.`
        );
        return {
          purchased: false,
          alreadyOwned: false,
          insufficientCoins: true,
          balance: current.balance,
          itemId: normalizedItemId,
        };
      }

      if (safePriceMld > 0 && currentMld < safePriceMld) {
        playSound('error');
        toast.warning(
          `Bạn cần ${safePriceMld} MLD (hiện có ${currentMld} MLD) để mở khóa vật phẩm này.`
        );
        return {
          purchased: false,
          alreadyOwned: false,
          insufficientCoins: true,
          balance: current.balance,
          itemId: normalizedItemId,
        };
      }

      const nowMs = Date.now();
      const idempotencyKey = generateUuidV7();
      const nextOwned = new Set(current.owned_items);
      nextOwned.add(normalizedItemId);
      if (category === 'themes' && normalizedItemId.startsWith('theme:')) {
        nextOwned.add(normalizedItemId.slice(6));
      }

      const nextMldBalance = Math.max(0, currentMld - safePriceMld);
      const nextWallet: UserWallet = {
        ...current,
        balance: current.balance - safePrice,
        mld_balance: nextMldBalance,
        mlg_balance: nextMldBalance,
        owned_items: Array.from(nextOwned),
        version: current.version + 1,
        updated_at_ms: nowMs,
      };

      const entry: CoinLedgerEntry = {
        id: generateUuidV7(),
        idempotency_key: idempotencyKey,
        reason: 'shop_purchase',
        amount: -safePrice,
        balance_after: nextWallet.balance,
        metadata: { item_id: normalizedItemId, category, price_mld: safePriceMld },
        created_at: new Date(nowMs).toISOString(),
        created_at_ms: nowMs,
      };

      // 1. Instant Optimistic UI Update (<16ms)
      commitWalletOptimistically(nextWallet, entry);

      // 2. Immediate synchronous server persistence when authenticated (prevents "Chưa sở hữu" on instant Upgrade!)
      if (getAuthToken()) {
        const persistPromise = purchaseEconomyItemV6({
          idempotency_key: idempotencyKey,
          item_id: normalizedItemId,
          category,
          price: safePrice,
          price_mld: safePriceMld,
        })
          .then((res) => {
            applyWalletReconciliation({
              ...res,
              inventoryDelta: Array.from(
                new Set([
                  normalizedItemId,
                  ...(res.inventoryDelta || []),
                  ...(res.owned_items || []),
                ])
              ),
            });
          })
          .catch((err) => {
            const isNetworkOffline =
              !(err instanceof ApiError) || err.status === 0 || err.status >= 502;
            if (isNetworkOffline) {
              // Offline-first fallback: queue into outbox so purchase syncs once back online
              enqueuePurchaseMutation({
                idempotency_key: idempotencyKey,
                item_id: normalizedItemId,
                category: category as ShopCategoryId | 'themes',
                price: safePrice,
              });
            } else {
              // Authoritative server rejection -> immediately roll back optimistic purchase cleanly!
              walletRef.current = current;
              setWallet(current);
              void saveLocalWalletState(current, 'current');
              playSound('error');
              toast.error(
                err instanceof Error && err.message
                  ? err.message
                  : 'Giao dịch chưa được xác nhận — đã khôi phục số dư ví.'
              );
              void refreshWallet();
            }
          })
          .finally(() => {
            pendingPurchasesRef.current.delete(normalizedItemId);
          });

        pendingPurchasesRef.current.set(normalizedItemId, persistPromise);
      } else {
        enqueuePurchaseMutation({
          idempotency_key: idempotencyKey,
          item_id: normalizedItemId,
          category: category as ShopCategoryId | 'themes',
          price: safePrice,
        });
      }

      playSound('unlock');
      triggerTaskCelebration();

      return {
        purchased: true,
        alreadyOwned: false,
        insufficientCoins: false,
        balance: nextWallet.balance,
        itemId: normalizedItemId,
      };
    },
    [
      applyWalletReconciliation,
      commitWalletOptimistically,
      isOwned,
      refreshWallet,
      toast,
      triggerTaskCelebration,
    ]
  );

  const upgradeCosmeticItem = useCallback(
    async (itemId: string, targetTier?: number): Promise<AtomicEconomyMutationResponse> => {
      const cleanItemId = itemId.trim();
      const canonId = canonicalizeItemId(cleanItemId);
      // Step 1: Await any in-flight purchase for this item (or others) so backend has the purchase
      const inflightForItem =
        pendingPurchasesRef.current.get(cleanItemId) ||
        pendingPurchasesRef.current.get(canonId) ||
        pendingPurchasesRef.current.get(`theme:${canonId}`);
      if (inflightForItem) {
        await inflightForItem.catch(() => {});
      }
      if (pendingPurchasesRef.current.size > 0) {
        await Promise.allSettled(Array.from(pendingPurchasesRef.current.values()));
      }
      // Step 2: Flush any pending outbox mutations BEFORE hitting upgrade endpoint
      if (getOutboxSnapshot().pendingCount > 0) {
        await flushOutbox({ force: true }).catch(() => {});
      }

      const preUpgradeWallet = walletRef.current as UserWalletWithInventory;
      const currentTier = getItemTier(cleanItemId);
      const resolvedTarget = Math.max(
        2,
        Math.min(7, Math.round(targetTier ?? currentTier + 1))
      );

      // Step 3: Instant Optimistic UI update (<16ms) with exact pre-upgrade snapshot for clean rollback
      const costPreview = computeCumulativeUpgradeCostV7(currentTier, resolvedTarget);
      const nowMs = Date.now();
      const prevMld = preUpgradeWallet.mld_balance ?? preUpgradeWallet.mlg_balance ?? 0;
      const nextMlc = Math.max(0, (preUpgradeWallet.balance ?? 0) - costPreview.totalMlc);
      const nextMld = Math.max(0, prevMld - costPreview.totalMld);
      const nextTiers: Record<string, number> = {
        ...(preUpgradeWallet.cosmetic_tiers || {}),
        [cleanItemId]: resolvedTarget,
        ...(canonId ? { [canonId]: resolvedTarget } : {}),
      };
      const prevInv = preUpgradeWallet.inventory || {};
      const existingInv = canonId ? prevInv[canonId] : undefined;
      const nextInventory: Record<string, InventoryItemEntry> = canonId
        ? {
            ...prevInv,
            [canonId]: {
              item_id: canonId,
              quantity: Math.max(1, existingInv?.quantity ?? 1),
              tier: resolvedTarget,
              acquired_at: existingInv?.acquired_at || new Date(nowMs).toISOString(),
              source: existingInv?.source || 'upgrade',
              trade_locked_until: existingInv?.trade_locked_until ?? null,
              serial_number: existingInv?.serial_number ?? null,
            },
          }
        : prevInv;
      const optimisticWallet: UserWalletWithInventory = {
        ...preUpgradeWallet,
        balance: nextMlc,
        mld_balance: nextMld,
        mlg_balance: nextMld,
        cosmetic_tiers: nextTiers,
        inventory: nextInventory,
        updated_at_ms: nowMs,
      };
      commitWalletOptimistically(optimisticWallet);

      try {
        // Step 4: Execute authoritative single-atomic 7-tier upgrade and reconcile without redundant refetch!
        const res = await upgradeDirectV7(cleanItemId, resolvedTarget);
        const achievedTier = res.to_tier ?? res.tier ?? resolvedTarget;
        applyWalletReconciliation({
          ...res,
          item_id: res.item_id || cleanItemId,
          tier: achievedTier,
          to_tier: achievedTier,
          equipped: res.equipped ?? preUpgradeWallet.equipped,
        });
        return { ...res, tier: achievedTier, to_tier: achievedTier };
      } catch (err) {
        // Clean rollback on authoritative server error
        walletRef.current = preUpgradeWallet;
        setWallet(preUpgradeWallet);
        void saveLocalWalletState(preUpgradeWallet, 'current');
        throw err;
      }
    },
    [applyWalletReconciliation, commitWalletOptimistically, getItemTier]
  );

  const upgradeCosmeticDirect = useCallback(
    async (itemId: string, targetTier: number): Promise<AtomicEconomyMutationResponse> => {
      return upgradeCosmeticItem(itemId, targetTier);
    },
    [upgradeCosmeticItem]
  );

  const purchaseTheme = useCallback(
    (themeId: CanonicalThemeId | string, price: number): PurchaseActionResult => {
      const normalized = themeId.startsWith('theme:') ? themeId : `theme:${themeId}`;
      return purchaseItem(normalized, 'themes', price);
    },
    [purchaseItem]
  );

  // ── Equip / Unequip / Shuffle / Presets / Custom Avatar ───────────────────
  // P0.1 Fix: Execute explicit PUT /api/shop/equip IMMEDIATELY when authenticated
  // (never blocked behind stale outbox clock skew after upgrading to Tier 2..7!)
  const persistEquipChange = useCallback(
    (
      nextEquipped: EquippedLoadout,
      extras?: {
        presets?: LoadoutPreset[];
        onboarding_completed_v1?: boolean;
        read_handbook_chapters?: string[];
        custom_avatar_url?: string | null;
      }
    ) => {
      const current = walletRef.current;
      const nowMs = Date.now();
      const nextWallet: UserWalletWithInventory = {
        ...(current as UserWalletWithInventory),
        equipped: nextEquipped,
        presets: extras?.presets ?? current.presets,
        onboarding_completed_v1:
          extras?.onboarding_completed_v1 ?? current.onboarding_completed_v1,
        read_handbook_chapters:
          extras?.read_handbook_chapters ?? current.read_handbook_chapters,
        version: current.version + 1,
        updated_at_ms: nowMs,
      };

      // Instant optimistic update (<16ms)
      commitWalletOptimistically(nextWallet);

      if (getAuthToken() && !extras?.presets && extras?.onboarding_completed_v1 === undefined && !extras?.read_handbook_chapters) {
        void equipDirectV7({
          equipped: nextEquipped,
          updated_at_ms: nowMs,
        })
          .then((res) => {
            if (res && (res.equipped || res.wallet || res.inventory)) {
              applyWalletReconciliation({
                ...res,
                equipped: res.equipped ?? nextEquipped,
              });
            }
          })
          .catch((err) => {
            const isNetworkOffline =
              !(err instanceof ApiError) || err.status === 0 || err.status >= 502;
            if (isNetworkOffline) {
              enqueueEquipMutation({
                equipped: nextEquipped,
                presets: nextWallet.presets,
                onboarding_completed_v1: nextWallet.onboarding_completed_v1,
                read_handbook_chapters: nextWallet.read_handbook_chapters,
                custom_avatar_url:
                  extras && 'custom_avatar_url' in extras
                    ? extras.custom_avatar_url
                    : nextEquipped.custom_avatar_url ?? null,
                updated_at_ms: nowMs,
              });
            }
          });
        return;
      }

      enqueueEquipMutation({
        equipped: nextEquipped,
        presets: nextWallet.presets,
        onboarding_completed_v1: nextWallet.onboarding_completed_v1,
        read_handbook_chapters: nextWallet.read_handbook_chapters,
        custom_avatar_url:
          extras && 'custom_avatar_url' in extras
            ? extras.custom_avatar_url
            : nextEquipped.custom_avatar_url ?? null,
        updated_at_ms: nowMs,
      });
    },
    [applyWalletReconciliation, commitWalletOptimistically]
  );

  const equipItem = useCallback(
    (category: ShopCategoryId | 'themes', itemId: string): boolean => {
      if (category === 'themes') {
        const trimmed = String(itemId || '').trim();
        const bare = trimmed.startsWith('theme:') ? trimmed.slice(6) : trimmed;
        const customShop = isAnyCustomShopThemeId(trimmed);
        const targetId = customShop
          ? trimmed.startsWith('theme:') || trimmed.startsWith('lim_')
            ? trimmed
            : `theme:${bare}`
          : (bare as CanonicalThemeId);
        if (!isThemeOwned(targetId)) {
          playSound('error');
          toast.warning('Bạn chưa mở khóa chủ đề này.');
          return false;
        }
        const nextEquipped: EquippedLoadout = {
          ...walletRef.current.equipped,
          theme: targetId,
        };
        stopThemePreview();
        setThemeId(targetId);
        persistEquipChange(nextEquipped);
        playSound('click');
        return true;
      }

      if (!isOwned(itemId)) {
        playSound('error');
        toast.warning('Bạn cần mở khóa vật phẩm này trước khi trang bị.');
        return false;
      }

      const slot: EquipSlotKey | undefined = CATEGORY_META[category]?.equipSlot;
      if (!slot) return false;

      const nextEquipped: EquippedLoadout = {
        ...walletRef.current.equipped,
        [slot]: itemId,
        ...(category === 'avatars' ? { custom_avatar_url: null } : {}),
      };

      persistEquipChange(nextEquipped, {
        ...(category === 'avatars' ? { custom_avatar_url: null } : {}),
      });
      if (category === 'sound_packs') {
        setActiveSoundPack(itemId);
      }
      playSound('click');
      return true;
    },
    [isOwned, isThemeOwned, persistEquipChange, setThemeId, stopThemePreview, toast]
  );

  const equipV3Slot = useCallback(
    (
      slot: 'banner' | 'chat_bubble' | 'pet_id' | 'bgm_pack' | 'animated_theme',
      itemId: string | null
    ): boolean => {
      if (itemId && !isOwned(itemId)) {
        playSound('error');
        toast.warning('Bạn cần mở khóa vật phẩm này trước khi trang bị.');
        return false;
      }
      const nextEquipped: EquippedLoadout = {
        ...walletRef.current.equipped,
        [slot]: itemId,
      };
      persistEquipChange(nextEquipped);
      playSound('click');
      return true;
    },
    [isOwned, persistEquipChange, toast]
  );

  const setEquippedStickers = useCallback(
    (stickerIds: string[]): boolean => {
      const unique = Array.from(new Set(stickerIds.filter(Boolean)));
      for (const id of unique) {
        if (!isOwned(id)) {
          playSound('error');
          toast.warning('Có nhãn dán chưa được mở khóa.');
          return false;
        }
      }
      const nextEquipped: EquippedLoadout = {
        ...walletRef.current.equipped,
        stickers: unique,
      };
      persistEquipChange(nextEquipped);
      playSound('click');
      return true;
    },
    [isOwned, persistEquipChange, toast]
  );

  const unequipCategory = useCallback(
    (category: ShopCategoryId) => {
      const slot = CATEGORY_META[category]?.equipSlot;
      if (!slot) return;
      const nextEquipped: EquippedLoadout = {
        ...walletRef.current.equipped,
        [slot]: null,
      };
      persistEquipChange(nextEquipped);
      playSound('click');
    },
    [persistEquipChange]
  );

  const shuffleLoadout = useCallback((): EquippedLoadout => {
    const current = walletRef.current;
    const nextEquipped: EquippedLoadout = { ...current.equipped };

    for (const catMeta of SHOP_CATEGORY_LIST) {
      const catalogItems = CATALOG_BY_CATEGORY[catMeta.id];
      const ownedInCat = catalogItems.filter((item) => isOwned(item.id));
      if (ownedInCat.length === 0) continue;
      const currentId = current.equipped[catMeta.equipSlot];
      const pool =
        ownedInCat.length > 1
          ? ownedInCat.filter((item) => item.id !== currentId)
          : ownedInCat;
      const picked = pool[Math.floor(Math.random() * pool.length)];
      if (picked) {
        nextEquipped[catMeta.equipSlot] = picked.id;
      }
    }

    persistEquipChange(nextEquipped);
    if (nextEquipped.sound_pack) {
      setActiveSoundPack(nextEquipped.sound_pack);
    }
    playSound('unlock');
    triggerTaskCelebration(undefined, undefined, nextEquipped.task_effect ?? undefined);
    toast.success('Đã phối ngẫu nhiên bộ trang bị từ kho vật phẩm của bạn!');
    return nextEquipped;
  }, [isOwned, persistEquipChange, toast, triggerTaskCelebration]);

  const syncPresetsFromServer = useCallback(async (): Promise<LoadoutPreset[]> => {
    if (!getAuthToken()) return walletRef.current.presets;
    try {
      const res = await getEconomyPresets();
      if (Array.isArray(res?.presets)) {
        const nextWallet: UserWallet = {
          ...walletRef.current,
          presets: res.presets.slice(0, MAX_LOADOUT_PRESETS),
        };
        commitWalletOptimistically(nextWallet);
        return nextWallet.presets;
      }
    } catch {
      // Keep local wallet presets when offline or server temporarily unreachable
    }
    return walletRef.current.presets;
  }, [commitWalletOptimistically]);

  const savePreset = useCallback(
    async (name: string): Promise<LoadoutPreset | null> => {
      const trimmed = name.trim().slice(0, 80);
      if (!trimmed) {
        toast.warning('Vui lòng nhập tên cho bộ trang bị.');
        return null;
      }
      const current = walletRef.current;
      if (current.presets.length >= MAX_NEW_LOADOUT_PRESETS) {
        toast.warning(
          `Tối đa ${MAX_NEW_LOADOUT_PRESETS} bộ trang bị đã lưu. Hãy cập nhật hoặc xóa bớt một bộ cũ.`
        );
        return null;
      }

      if (getAuthToken()) {
        try {
          const res = await createEconomyPreset({
            name: trimmed,
            equipped: { ...current.equipped },
          });
          const serverPresets = Array.isArray(res?.presets)
            ? res.presets.slice(0, MAX_LOADOUT_PRESETS)
            : res?.preset
            ? [res.preset, ...current.presets].slice(0, MAX_LOADOUT_PRESETS)
            : current.presets;
          commitWalletOptimistically({
            ...walletRef.current,
            presets: serverPresets,
            updated_at_ms: Date.now(),
          });
          playSound('success');
          toast.success(`Đã lưu bộ trang bị "${trimmed}".`);
          return res?.preset ?? serverPresets[serverPresets.length - 1] ?? null;
        } catch (err) {
          toast.error(
            err instanceof Error && err.message
              ? err.message
              : 'Không thể lưu bộ trang bị lên máy chủ.'
          );
          return null;
        }
      }

      const preset: LoadoutPreset = {
        id: generateUuidV7(),
        name: trimmed,
        equipped: { ...current.equipped },
        created_at: new Date().toISOString(),
      };
      const nextPresets = [preset, ...current.presets].slice(0, MAX_NEW_LOADOUT_PRESETS);
      persistEquipChange(current.equipped, { presets: nextPresets });
      playSound('success');
      toast.success(`Đã lưu bộ trang bị "${trimmed}".`);
      return preset;
    },
    [commitWalletOptimistically, persistEquipChange, toast]
  );

  const renamePreset = useCallback(
    async (presetId: string, newName: string): Promise<boolean> => {
      const trimmed = newName.trim().slice(0, 80);
      if (!trimmed) {
        toast.warning('Tên bộ trang bị không được để trống.');
        return false;
      }
      const current = walletRef.current;
      if (!current.presets.some((p) => p.id === presetId)) return false;

      if (getAuthToken()) {
        try {
          const res = await updateEconomyPreset(presetId, { name: trimmed });
          const serverPresets = Array.isArray(res?.presets)
            ? res.presets.slice(0, MAX_LOADOUT_PRESETS)
            : current.presets.map((p) => (p.id === presetId ? { ...p, name: trimmed } : p));
          commitWalletOptimistically({
            ...walletRef.current,
            presets: serverPresets,
            updated_at_ms: Date.now(),
          });
          playSound('click');
          toast.success(`Đã đổi tên bộ trang bị thành "${trimmed}".`);
          return true;
        } catch (err) {
          toast.error(
            err instanceof Error && err.message
              ? err.message
              : 'Không thể đổi tên bộ trang bị lúc này.'
          );
          return false;
        }
      }

      const nextPresets = current.presets.map((p) =>
        p.id === presetId ? { ...p, name: trimmed } : p
      );
      persistEquipChange(current.equipped, { presets: nextPresets });
      playSound('click');
      toast.success(`Đã đổi tên bộ trang bị thành "${trimmed}".`);
      return true;
    },
    [commitWalletOptimistically, persistEquipChange, toast]
  );

  const applyPreset = useCallback(
    async (presetId: string): Promise<boolean> => {
      const current = walletRef.current;
      const target = current.presets.find((p) => p.id === presetId);
      if (!target) return false;

      const sanitized = buildSanitizedPresetLoadout(
        current.equipped,
        target.equipped,
        isOwned,
        isThemeOwned
      );

      if (getAuthToken()) {
        try {
          const res = await equipEconomyPreset(presetId);
          const mergedWallet = res?.wallet
            ? normalizeWallet(res.wallet)
            : { ...walletRef.current, equipped: sanitized, updated_at_ms: Date.now() };
          commitWalletOptimistically(mergedWallet);
          if (mergedWallet.equipped.theme) {
            stopThemePreview();
            setThemeId(mergedWallet.equipped.theme);
          }
          if (mergedWallet.equipped.sound_pack) {
            setActiveSoundPack(mergedWallet.equipped.sound_pack);
          }
          playSound('unlock');
          triggerTaskCelebration(undefined, undefined, mergedWallet.equipped.task_effect ?? undefined);
          toast.success(`Đã áp dụng bộ trang bị "${target.name}".`);
          return true;
        } catch (err) {
          toast.error(
            err instanceof Error && err.message
              ? err.message
              : 'Không thể áp dụng bộ trang bị lúc này.'
          );
          return false;
        }
      }

      if (sanitized.theme) {
        stopThemePreview();
        setThemeId(sanitized.theme);
      }
      persistEquipChange(sanitized, {
        custom_avatar_url: sanitized.custom_avatar_url ?? null,
      });
      if (sanitized.sound_pack) {
        setActiveSoundPack(sanitized.sound_pack);
      }
      playSound('unlock');
      triggerTaskCelebration(undefined, undefined, sanitized.task_effect ?? undefined);
      toast.success(`Đã áp dụng bộ trang bị "${target.name}".`);
      return true;
    },
    [
      commitWalletOptimistically,
      isOwned,
      isThemeOwned,
      persistEquipChange,
      setThemeId,
      stopThemePreview,
      toast,
      triggerTaskCelebration,
    ]
  );

  const deletePreset = useCallback(
    async (presetId: string): Promise<void> => {
      const current = walletRef.current;
      if (!current.presets.some((p) => p.id === presetId)) return;

      if (getAuthToken()) {
        try {
          const res = await apiDeleteEconomyPreset(presetId);
          const serverPresets = Array.isArray(res?.presets)
            ? res.presets.slice(0, MAX_LOADOUT_PRESETS)
            : current.presets.filter((p) => p.id !== presetId);
          commitWalletOptimistically({
            ...walletRef.current,
            presets: serverPresets,
            updated_at_ms: Date.now(),
          });
          playSound('click');
          toast.info('Đã xóa bộ trang bị.');
          return;
        } catch (err) {
          toast.error(
            err instanceof Error && err.message
              ? err.message
              : 'Không thể xóa bộ trang bị lúc này.'
          );
          return;
        }
      }

      const nextPresets = current.presets.filter((p) => p.id !== presetId);
      persistEquipChange(current.equipped, { presets: nextPresets });
      playSound('click');
      toast.info('Đã xóa bộ trang bị.');
    },
    [commitWalletOptimistically, persistEquipChange, toast]
  );

  const setCustomAvatarUrl = useCallback(
    (url: string | null): boolean => {
      if (!isValidCustomAvatarUrl(url)) {
        playSound('error');
        toast.error('Ảnh đại diện không hợp lệ hoặc vượt quá giới hạn 256 KB.');
        return false;
      }
      const cleaned = url ? url.trim() : null;
      const nextEquipped: EquippedLoadout = {
        ...walletRef.current.equipped,
        custom_avatar_url: cleaned,
      };
      persistEquipChange(nextEquipped, { custom_avatar_url: cleaned });
      playSound('success');
      toast.success(
        cleaned
          ? 'Đã cập nhật ảnh đại diện cá nhân của bạn!'
          : 'Đã chuyển về ảnh đại diện nghệ thuật.'
      );
      return true;
    },
    [persistEquipChange, toast]
  );

  const markOnboardingComplete = useCallback(() => {
    const current = walletRef.current;
    if (current.onboarding_completed_v1) return;
    earnCoins('onboarding_complete', {
      idempotencyKey: 'onboarding_complete_v1',
      label: 'Hoàn thành hướng dẫn khởi đầu!',
    });
    persistEquipChange(walletRef.current.equipped, { onboarding_completed_v1: true });
  }, [earnCoins, persistEquipChange]);

  const markHandbookChapterRead = useCallback(
    (chapterId: string): { awarded: number; firstChapter: boolean } => {
      const cleanId = chapterId.trim();
      if (!cleanId) return { awarded: 0, firstChapter: false };
      const current = walletRef.current;
      if (current.read_handbook_chapters.includes(cleanId)) {
        return { awarded: 0, firstChapter: false };
      }

      const firstChapter = current.read_handbook_chapters.length === 0;
      const nextChapters = [...current.read_handbook_chapters, cleanId];

      const earnRes = firstChapter
        ? earnCoins('handbook_chapter_first', {
            idempotencyKey: 'handbook_chapter_first_v1',
            label: 'Đọc xong chương Sổ tay đầu tiên!',
            metadata: { chapter_id: cleanId },
          })
        : earnCoins('handbook_chapter_read', {
            idempotencyKey: `handbook_chapter_read_${cleanId}`,
            label: 'Hoàn thành chương Sổ tay!',
            metadata: { chapter_id: cleanId },
          });

      persistEquipChange(walletRef.current.equipped, { read_handbook_chapters: nextChapters });
      return { awarded: earnRes.awarded, firstChapter };
    },
    [earnCoins, persistEquipChange]
  );

  const claimMilestone = useCallback(
    (milestoneId: string, amount?: number, label?: string): EarnActionResult => {
      const cleanId = milestoneId.trim();
      return earnCoins('milestone_claim', {
        idempotencyKey: `milestone:${cleanId}`,
        amount,
        label: label || 'Nhận thưởng cột mốc thành tích!',
        metadata: { milestone_id: cleanId },
      });
    },
    [earnCoins]
  );

  // ── Effect & Audio Preference Updaters ────────────────────────────────────
  const updateEffectToggles = useCallback((partial: Partial<EconomyEffectToggles>) => {
    setEffectToggles((prev) => {
      const nextSounds =
        partial.sounds !== undefined
          ? partial.sounds
          : partial.soundPacks !== undefined
          ? partial.soundPacks
          : prev.sounds;
      if (partial.sounds !== undefined || partial.soundPacks !== undefined) {
        setSoundMutedState(!nextSounds);
      }
      return {
        ...prev,
        ...partial,
        sounds: nextSounds,
        soundPacks: nextSounds,
      };
    });
  }, []);

  const setEffectIntensity = useCallback((intensity: EffectIntensity) => {
    setEffectIntensityState(intensity);
  }, []);

  const setMasterVolume = useCallback((volume: number) => {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.45));
    setMasterVolumeState(clamped);
  }, []);

  const setSoundMuted = useCallback((muted: boolean) => {
    setSoundMutedState(muted);
    setEffectToggles((prev) => ({
      ...prev,
      sounds: !muted,
      soundPacks: !muted,
    }));
  }, []);

  // ── Global DOM Event Bus (`metalearn:award-coin`, `metalearn:onboarding-completed`, `metalearn:handbook-progress`)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleAwardCoin = (ev: Event) => {
      const detail = (ev as CustomEvent<AwardCoinEventDetail>).detail;
      if (!detail || !detail.reason) return;
      earnCoins(detail.reason, {
        idempotencyKey: detail.idempotencyKey,
        label: detail.label,
        originX: detail.originX,
        originY: detail.originY,
        amount: detail.amount,
        metadata: detail.metadata,
      });
    };

    const handleOnboardingDone = () => {
      markOnboardingComplete();
    };

    const handleHandbookProgress = (ev: Event) => {
      const detail = (ev as CustomEvent<HandbookProgressEventDetail>).detail;
      if (!detail) return;
      const incoming: string[] = [];
      if (typeof detail.chapterId === 'string' && detail.chapterId.trim()) {
        incoming.push(detail.chapterId.trim());
      }
      if (Array.isArray(detail.readChapters)) {
        for (const ch of detail.readChapters) {
          if (typeof ch === 'string' && ch.trim()) {
            incoming.push(ch.trim());
          }
        }
      }
      if (incoming.length === 0) return;

      const current = walletRef.current;
      const mergedSet = new Set<string>(current.read_handbook_chapters);
      let changed = false;
      for (const ch of incoming) {
        if (!mergedSet.has(ch)) {
          mergedSet.add(ch);
          changed = true;
        }
      }
      if (changed) {
        persistEquipChange(current.equipped, {
          read_handbook_chapters: Array.from(mergedSet),
        });
      }
    };

    window.addEventListener(AWARD_COIN_EVENT, handleAwardCoin);
    window.addEventListener(ONBOARDING_COMPLETED_EVENT, handleOnboardingDone);
    window.addEventListener(HANDBOOK_PROGRESS_EVENT, handleHandbookProgress);
    return () => {
      window.removeEventListener(AWARD_COIN_EVENT, handleAwardCoin);
      window.removeEventListener(ONBOARDING_COMPLETED_EVENT, handleOnboardingDone);
      window.removeEventListener(HANDBOOK_PROGRESS_EVENT, handleHandbookProgress);
    };
  }, [earnCoins, markOnboardingComplete, persistEquipChange]);

  const value = useMemo<EconomyContextValue>(
    () => ({
      wallet,
      ledger,
      loading,
      syncStatus,
      pendingCount,
      checkedInToday,
      streakMultiplier,
      nextCheckinReward,
      isOwned,
      isItemOwned: isOwned,
      getItemQuantity,
      getItemTier,
      isThemeOwned,
      isEquipped,
      equipV3Slot,
      setEquippedStickers,
      earnCoins,
      dailyCheckin,
      purchaseItem,
      purchaseTheme,
      upgradeCosmeticItem,
      upgradeCosmeticDirect,
      applyWalletReconciliation,
      equipItem,
      unequipCategory,
      shuffleLoadout,
      syncPresetsFromServer,
      savePreset,
      renamePreset,
      applyPreset,
      deletePreset,
      setCustomAvatarUrl,
      markOnboardingComplete,
      markHandbookChapterRead,
      claimMilestone,
      effectToggles,
      updateEffectToggles,
      effectIntensity,
      setEffectIntensity,
      masterVolume,
      setMasterVolume,
      soundMuted,
      setSoundMuted,
      previewOverride,
      setPreviewOverride,
      triggerTaskCelebration,
      updateExamEquipped,
      refreshWallet,
      syncNow,
    }),
    [
      wallet,
      ledger,
      loading,
      syncStatus,
      pendingCount,
      checkedInToday,
      streakMultiplier,
      nextCheckinReward,
      isOwned,
      getItemQuantity,
      getItemTier,
      isThemeOwned,
      isEquipped,
      equipV3Slot,
      setEquippedStickers,
      earnCoins,
      dailyCheckin,
      purchaseItem,
      purchaseTheme,
      upgradeCosmeticItem,
      upgradeCosmeticDirect,
      applyWalletReconciliation,
      equipItem,
      unequipCategory,
      shuffleLoadout,
      syncPresetsFromServer,
      savePreset,
      renamePreset,
      applyPreset,
      deletePreset,
      setCustomAvatarUrl,
      markOnboardingComplete,
      markHandbookChapterRead,
      claimMilestone,
      effectToggles,
      updateEffectToggles,
      effectIntensity,
      setEffectIntensity,
      masterVolume,
      setMasterVolume,
      soundMuted,
      setSoundMuted,
      previewOverride,
      triggerTaskCelebration,
      updateExamEquipped,
      refreshWallet,
      syncNow,
    ]
  );

  // Keep Topbar curated/quick theme switcher synchronized with wallet.equipped.theme cleanly!
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onThemeSelected = (ev: Event) => {
      const nextThemeId = (ev as CustomEvent<{ themeId?: string }>).detail?.themeId;
      if (!nextThemeId) return;
      const curTheme = walletRef.current.equipped.theme;
      const normNext = nextThemeId.startsWith('theme:') ? nextThemeId.slice(6) : nextThemeId;
      const normCur = (curTheme || '').startsWith('theme:') ? (curTheme || '').slice(6) : (curTheme || '');
      if (normNext === normCur) return;
      const nextWallet: UserWalletWithInventory = {
        ...(walletRef.current as UserWalletWithInventory),
        equipped: {
          ...walletRef.current.equipped,
          theme: nextThemeId,
        },
        updated_at_ms: Date.now(),
      };
      commitWalletOptimistically(nextWallet);
    };
    window.addEventListener(THEME_SELECTED_EVENT, onThemeSelected);
    return () => window.removeEventListener(THEME_SELECTED_EVENT, onThemeSelected);
  }, [commitWalletOptimistically]);

  return <EconomyContext.Provider value={value}>{children}</EconomyContext.Provider>;
}

export function useEconomy(): EconomyContextValue {
  const ctx = useContext(EconomyContext);
  if (!ctx) {
    throw new Error('useEconomy must be used within EconomyProvider');
  }
  return ctx;
}

function GlobalEffectsOverlayInner({ isExamRoute }: { isExamRoute: boolean }): React.ReactElement | null {
  const {
    wallet,
    effectToggles,
    effectIntensity,
    soundMuted,
    previewOverride,
  } = useEconomy();
  const { settings, activeCustomThemeId, effectiveReducedMotion } = useTheme();
  const { tier: graphicsTier } = useGraphics();

  const stageToggles = useMemo<EffectToggles>(
    () => ({
      backgrounds: effectToggles.backgrounds && !isExamRoute,
      cursorTrails: effectToggles.cursorTrails && !isExamRoute,
      clickEffects: effectToggles.clickEffects && !isExamRoute,
      taskEffects: effectToggles.taskEffects && !isExamRoute,
      uiEffects: effectToggles.uiEffects,
      sounds: effectToggles.sounds && !soundMuted,
      avatarFrames: effectToggles.avatarFrames,
    }),
    [effectToggles, soundMuted, isExamRoute]
  );

  // Strictly ONE unified VisualFXProvider (single rAF loop: z-0 live bg + z-[9999] cursor/click)
  return (
    <VisualFXProvider
      backgroundId={wallet.equipped.background ?? null}
      animatedThemeId={wallet.equipped.animated_theme ?? null}
      activeCustomThemeId={activeCustomThemeId}
      cursorTrailId={wallet.equipped.cursor_trail ?? null}
      clickEffectId={wallet.equipped.click_effect ?? null}
      uiEffectId={wallet.equipped.ui_effect ?? null}
      taskEffectId={wallet.equipped.task_effect ?? null}
      soundPackId={wallet.equipped.sound_pack ?? null}
      cosmeticTiers={wallet.cosmetic_tiers}
      graphicsTier={effectiveReducedMotion ? 2 : graphicsTier}
      toggles={stageToggles}
      intensity={effectIntensity}
      lowSpecMode={settings.lowSpecMode}
      paused={isExamRoute}
      previewOverride={previewOverride}
    />
  );
}

function GlobalEffectsOverlayWithRouter(): React.ReactElement | null {
  const { pathname } = useLocation();
  const isExamRoute = pathname === '/exam' || pathname.startsWith('/exam/');
  return <GlobalEffectsOverlayInner isExamRoute={isExamRoute} />;
}

/**
 * Mounts `<EffectsStage />` once at app root (`App.tsx`), wired seamlessly to
 * `EconomyContext` equipped loadout, live Shop preview overrides, audio toggles,
 * `ThemeContext`'s low-spec performance mode, and automatic particle pause on `/exam/*` routes.
 */
export function GlobalEffectsOverlay(): React.ReactElement | null {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return <GlobalEffectsOverlayWithRouter />;
  }
  const fallbackExam =
    typeof window !== 'undefined' &&
    (window.location.pathname === '/exam' || window.location.pathname.startsWith('/exam/'));
  return <GlobalEffectsOverlayInner isExamRoute={fallbackExam} />;
}

export function buildSanitizedPresetLoadout(
  current: EquippedLoadout,
  presetEquipped: EquippedLoadout,
  isOwnedFn: (itemId: string) => boolean,
  isThemeOwnedFn: (themeId: string) => boolean
): EquippedLoadout {
  const ownedIds = new Set<string>();
  for (const catMeta of SHOP_CATEGORY_LIST) {
    const val = presetEquipped[catMeta.equipSlot];
    if (typeof val === 'string' && val && isOwnedFn(val)) ownedIds.add(val);
  }
  for (const slot of ['banner', 'chat_bubble', 'pet_id', 'bgm_pack', 'animated_theme'] as const) {
    const val = presetEquipped[slot];
    if (typeof val === 'string' && val && isOwnedFn(val)) ownedIds.add(val);
  }
  if (Array.isArray(presetEquipped.stickers)) {
    for (const id of presetEquipped.stickers) {
      if (id && isOwnedFn(id)) ownedIds.add(id);
    }
  }
  if (presetEquipped.theme && isThemeOwnedFn(presetEquipped.theme)) {
    ownedIds.add(presetEquipped.theme);
    ownedIds.add(
      presetEquipped.theme.startsWith('theme:')
        ? presetEquipped.theme.slice(6)
        : `theme:${presetEquipped.theme}`
    );
  }
  return JSON.parse(
    getWasmSync().sanitize_preset_loadout_json(
      JSON.stringify(current),
      JSON.stringify(presetEquipped),
      JSON.stringify(Array.from(ownedIds))
    )
  ) as EquippedLoadout;
}
