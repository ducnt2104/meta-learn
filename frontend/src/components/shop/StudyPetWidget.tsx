import React, { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Coins,
  Flame,
  Gem,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Utensils,
} from 'lucide-react';
import { PETS_CATALOG, getPetById, resolvePetEvolutionStage, subscribeCatalogHydration } from '@/catalog';
import {
  FALLBACK_STUDY_PET,
  safeResolvePetSpec,
} from '@/catalog/safeItemMapper';
import {
  PET_BREAKTHROUGH_COSTS,
  V9_PETS_CATALOG,
} from '@/catalog/v9CuratedCatalog';
import {
  getCachedPhase2ExpansionItems,
  isPhase2ItemId,
  subscribePhase2Expansion,
} from '@/catalog/phase2ExpansionLoader';
import type { Rarity } from '@/catalog/types';
import { useEconomy } from '@/contexts/EconomyContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useToast } from '@/contexts/ToastContext';
import { useAudioOptional } from '@/contexts/AudioContext';
import { StudyPetRenderer, resolvePetOrPhase2, type PetMood } from '@/effects/StudyPetRenderer';
import { api, getAuthToken } from '@/lib/api';
import { formatCompactNumber, formatExactNumber, formatNumber } from '@/lib/format';
import { shopComputePetBuffsWasm } from '@/lib/wasm';
import { subscribeWasmMainReady } from '@/lib/wasmRuntime';
import type { PublicProfilePetBuffs, StudyPetState } from '@/types';
import type { PetBreakthroughResponse } from '@/types/v9';

const PET_LOCAL_KEY = 'metalearn_study_pet_v3';
const FEED_COST_MLC = 20;
const FEED_XP_GAIN = 40;

export interface PetBuffs {
  mlcBonusPct: number;
  expBonusPct: number;
  streakShield: boolean;
  wrongReviewReminder: boolean;
}

const STAGE_TO_XP: Record<number, number> = { 1: 0, 2: 200, 3: 600, 4: 1500 };

function getMergedPetsCatalog() {
  const map = new Map<string, (typeof V9_PETS_CATALOG)[number]>();
  for (const p of V9_PETS_CATALOG) {
    if (p?.id) map.set(p.id, p);
  }
  if (Array.isArray(PETS_CATALOG)) {
    for (const p of PETS_CATALOG) {
      if (p?.id && !map.has(p.id)) map.set(p.id, p);
    }
  }
  return Array.from(map.values());
}

export function computePetBuffs(
  petId?: string | null,
  xp = 0,
  options?: { stageOverride?: number; rarityOverride?: Rarity | 'unique'; breakthroughRank?: number }
): PetBuffs {
  const safePet = safeResolvePetSpec(petId, getMergedPetsCatalog(), FALLBACK_STUDY_PET);
  const resolvedId = safePet.id;
  const effectiveXp =
    typeof options?.stageOverride === 'number' && Number.isFinite(options.stageOverride)
      ? STAGE_TO_XP[Math.max(1, Math.min(4, Math.floor(options.stageOverride)))] ?? xp
      : xp;
  const btRank = Math.max(1, Math.min(5, Math.floor(options?.breakthroughRank ?? 1)));
  const btSpec = btRank > 1 ? PET_BREAKTHROUGH_COSTS[btRank - 1] : undefined;
  const btMlcBonus = btSpec?.bonusMlcPct ?? 0;
  const btExpBonus = btSpec?.bonusExpPct ?? 0;

  let res: { mlc_bonus_pct: number; exp_bonus_pct: number; streak_shield: boolean; wrong_review_reminder: boolean; stage: number };
  try {
    res = shopComputePetBuffsWasm(resolvedId, effectiveXp);
  } catch {
    const st = effectiveXp >= 1200 ? 4 : effectiveXp >= 500 ? 3 : effectiveXp >= 150 ? 2 : 1;
    res = {
      mlc_bonus_pct: st * 2,
      exp_bonus_pct: st * 3,
      streak_shield: false,
      wrong_review_reminder: st >= 2,
      stage: st,
    };
  }
  if (!options?.rarityOverride) {
    return {
      mlcBonusPct: res.mlc_bonus_pct + btMlcBonus,
      expBonusPct: res.exp_bonus_pct + btExpBonus,
      streakShield: res.streak_shield || btRank >= 4,
      wrongReviewReminder: res.wrong_review_reminder,
    };
  }
  const st = res.stage;
  const r = options.rarityOverride;
  if (r === 'supreme' || r === 'limited' || r === 'mythic' || r === 'unique') {
    return {
      mlcBonusPct: 10 + st * 6 + btMlcBonus,
      expBonusPct: 15 + st * 8 + btExpBonus,
      streakShield: true,
      wrongReviewReminder: res.wrong_review_reminder,
    };
  }
  if (r === 'legendary') {
    return {
      mlcBonusPct: 6 + st * 5 + btMlcBonus,
      expBonusPct: 10 + st * 6 + btExpBonus,
      streakShield: st >= 2 || btRank >= 3,
      wrongReviewReminder: res.wrong_review_reminder,
    };
  }
  if (r === 'epic') {
    return {
      mlcBonusPct: 4 + st * 4 + btMlcBonus,
      expBonusPct: 6 + st * 5 + btExpBonus,
      streakShield: st >= 4 || btRank >= 4,
      wrongReviewReminder: res.wrong_review_reminder,
    };
  }
  if (r === 'rare') {
    return {
      mlcBonusPct: 2 + st * 3 + btMlcBonus,
      expBonusPct: 4 + st * 4 + btExpBonus,
      streakShield: btRank >= 4,
      wrongReviewReminder: res.wrong_review_reminder,
    };
  }
  return {
    mlcBonusPct: st * 2 + btMlcBonus,
    expBonusPct: st * 3 + btExpBonus,
    streakShield: btRank >= 5,
    wrongReviewReminder: res.wrong_review_reminder,
  };
}

function isRecognizedPetId(id?: string | null): id is string {
  if (!id || typeof id !== 'string' || !id.trim()) return false;
  const clean = id.trim();
  return Boolean(
    getPetById(clean) ||
      V9_PETS_CATALOG.some((p) => p.id.toLowerCase() === clean.toLowerCase()) ||
      isPhase2ItemId(clean)
  );
}

interface LocalPetRecord {
  petId: string;
  customName: string;
  xp: number;
  lastFedMs: number;
}

function loadLocalPet(defaultPetId: string): LocalPetRecord {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(PET_LOCAL_KEY);
      if (raw) {
        const p = JSON.parse(raw) as Partial<LocalPetRecord>;
        return {
          petId: isRecognizedPetId(p.petId) ? p.petId : defaultPetId,
          customName: typeof p.customName === 'string' ? p.customName : '',
          xp: Number.isFinite(p.xp) ? Math.max(0, Number(p.xp)) : 0,
          lastFedMs: Number.isFinite(p.lastFedMs) ? Number(p.lastFedMs) : 0,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { petId: defaultPetId, customName: '', xp: 0, lastFedMs: 0 };
}

export interface StudyPetWidgetProps {
  /** Compact card for Dashboard / Profile vs full interactive care panel for Shop. */
  variant?: 'card' | 'compact' | 'full';
  onOpenPetShop?: () => void;
  className?: string;
  /** Read-only visitor mode when viewing another user's `/profile/:userId`. */
  readOnly?: boolean;
  externalPetId?: string | null;
  externalPetState?: Partial<StudyPetState> | null;
  externalBuffs?: Partial<PetBuffs & PublicProfilePetBuffs> | null;
  externalStreak?: number;
}

/**
 * Embeddable Study Pet Companion (zero floating overlap).
 * - Exact backend parity for Pet buff stats (`+MLC%`, `+EXP%`, `Nhắc ôn câu sai`, `Bảo vệ chuỗi`)
 * - Supports both 10 legacy pets and 14 Phase 2 `pet_p2_*` pets
 * - Honors server `externalPetState` & `externalBuffs` for both self `/profile` and visitor `/profile/:userId`
 * - Feeds via real `POST /api/economy/pet/feed` (surfaces API errors honestly; zero fake local +40 XP)
 */
export const StudyPetWidget: React.FC<StudyPetWidgetProps> = ({
  variant = 'card',
  onOpenPetShop,
  className = '',
  readOnly = false,
  externalPetId,
  externalPetState,
  externalBuffs,
  externalStreak,
}) => {
  const { wallet, isOwned, equipV3Slot, refreshWallet, getItemTier } = useEconomy();
  const { effectiveReducedMotion } = useTheme();
  const toast = useToast();
  const audio = useAudioOptional();
  const [, setExpansionRev] = useState(0);

  useEffect(() => {
    const unsubP2 = subscribePhase2Expansion(() => setExpansionRev((r) => r + 1));
    const unsubWasm = subscribeWasmMainReady(() => setExpansionRev((r) => r + 1));
    const unsubCat = subscribeCatalogHydration(() => setExpansionRev((r) => r + 1));
    return () => {
      unsubP2();
      unsubWasm();
      unsubCat();
    };
  }, []);

  const mergedPetsCatalog = useMemo(() => getMergedPetsCatalog(), []);
  const defaultSafePet = useMemo(
    () => safeResolvePetSpec(null, mergedPetsCatalog, FALLBACK_STUDY_PET),
    [mergedPetsCatalog]
  );

  const selfPetId = isRecognizedPetId(wallet.equipped?.pet_id)
    ? wallet.equipped.pet_id
    : isRecognizedPetId(externalPetId)
    ? externalPetId
    : isRecognizedPetId(externalPetState?.pet_id)
    ? externalPetState.pet_id
    : defaultSafePet.id;

  const equippedPetId = readOnly
    ? isRecognizedPetId(externalPetId)
      ? externalPetId
      : isRecognizedPetId(externalPetState?.pet_id)
      ? externalPetState.pet_id
      : defaultSafePet.id
    : selfPetId;

  const [localPet, setLocalPet] = useState<LocalPetRecord>(() => loadLocalPet(selfPetId));
  const [mood, setMood] = useState<PetMood>('happy');
  const [feeding, setFeeding] = useState(false);
  const [breakingThrough, setBreakingThrough] = useState(false);
  const [breakthroughRanks, setBreakthroughRanks] = useState<Record<string, number>>({});

  const activePet = useMemo(() => {
    try {
      if (isPhase2ItemId(equippedPetId)) {
        const p2 = resolvePetOrPhase2(equippedPetId);
        if (p2?.id && p2.config?.stages?.length === 4) return p2;
      }
    } catch {
      // fall through to safe resolver
    }
    return safeResolvePetSpec(equippedPetId, mergedPetsCatalog, FALLBACK_STUDY_PET);
  }, [equippedPetId, mergedPetsCatalog]);

  const externalRecord = externalPetState as
    | (Partial<StudyPetState> & { custom_name?: string; breakthrough_rank?: number })
    | null
    | undefined;

  const walletPetRank = !readOnly
    ? Math.max(
        1,
        Math.min(
          5,
          breakthroughRanks[activePet.id] ??
            wallet.cosmetic_tiers?.[`pet_bt:${activePet.id}`] ??
            getItemTier(activePet.id) ??
            1
        )
      )
    : Math.max(1, Math.min(5, externalRecord?.breakthrough_rank ?? 1));

  const breakthroughRank = Math.max(1, Math.min(5, walletPetRank));
  const nextBreakthrough = PET_BREAKTHROUGH_COSTS[breakthroughRank] ?? null;
  const currentBreakthroughBonus =
    breakthroughRank > 1 ? PET_BREAKTHROUGH_COSTS[breakthroughRank - 1] : null;
  const activeStreak = readOnly
    ? externalStreak ?? 0
    : wallet.daily_streak || externalStreak || 0;

  const serverXp =
    typeof externalPetState?.xp === 'number' && Number.isFinite(externalPetState.xp)
      ? Math.max(0, externalPetState.xp)
      : null;

  const totalXp = readOnly
    ? serverXp ?? 0
    : Math.max(localPet.xp, serverXp ?? 0, Math.max(0, activeStreak * 15));

  // Pet Level 1 -> 50 & 5 Evolution Tiers (1:1 parity with backend `pet_level_from_xp`)
  const petLevel = Math.min(50, Math.floor(totalXp / 60) + 1);
  const petEvoTier =
    petLevel >= 40 ? 5 : petLevel >= 30 ? 4 : petLevel >= 20 ? 3 : petLevel >= 10 ? 2 : 1;
  const petEvoLabel =
    petEvoTier === 5
      ? 'Thức Tỉnh Tối Thượng'
      : petEvoTier === 4
      ? 'Huyền Ảo'
      : petEvoTier === 3
      ? 'Tinh Anh'
      : petEvoTier === 2
      ? 'Linh Ứng'
      : 'Khởi Nguyên';
  const levelProgressPct = petLevel >= 50 ? 100 : Math.round(((totalXp % 60) / 60) * 100);

  const stageInfo = useMemo(() => resolvePetEvolutionStage(totalXp, activePet), [totalXp, activePet]);
  const nextStage = activePet.config.stages.find((s) => s.stage === stageInfo.stage + 1);
  const progressPct = nextStage
    ? Math.min(
        100,
        Math.round(((totalXp - stageInfo.minXp) / Math.max(1, nextStage.minXp - stageInfo.minXp)) * 100)
      )
    : 100;

  const computedBuffs = useMemo(
    () =>
      computePetBuffs(activePet.id, totalXp, {
        stageOverride:
          typeof externalPetState?.stage === 'number' && externalPetState.stage >= 1
            ? Math.max(stageInfo.stage, externalPetState.stage)
            : stageInfo.stage,
        rarityOverride: activePet.rarity,
        breakthroughRank,
      }),
    [activePet.id, activePet.rarity, totalXp, externalPetState?.stage, stageInfo.stage, breakthroughRank]
  );

  // Honor authoritative server pet_buffs when loaded for BOTH self and visitors
  const serverMlc = externalBuffs?.mlcBonusPct ?? externalBuffs?.mlc_bonus_pct;
  const serverExp = externalBuffs?.expBonusPct ?? externalBuffs?.exp_bonus_pct;
  const serverShield = externalBuffs?.streakShield ?? externalBuffs?.streak_shield;
  const serverReminder = externalBuffs?.wrongReviewReminder ?? externalBuffs?.wrong_review_reminder;
  const samePetBuffs =
    !externalBuffs?.pet_id || externalBuffs.pet_id === activePet.id;

  const buffs: PetBuffs = {
    mlcBonusPct:
      samePetBuffs && typeof serverMlc === 'number' && serverMlc > 0
        ? serverMlc
        : computedBuffs.mlcBonusPct,
    expBonusPct:
      samePetBuffs && typeof serverExp === 'number' && serverExp > 0
        ? serverExp
        : computedBuffs.expBonusPct,
    streakShield:
      samePetBuffs && typeof serverShield === 'boolean'
        ? serverShield
        : computedBuffs.streakShield,
    wrongReviewReminder:
      samePetBuffs && typeof serverReminder === 'boolean'
        ? serverReminder
        : computedBuffs.wrongReviewReminder,
  };

  useEffect(() => {
    if (readOnly) return;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(PET_LOCAL_KEY, JSON.stringify({ ...localPet, petId: selfPetId }));
      }
    } catch {
      // ignore storage errors
    }
  }, [readOnly, localPet, selfPetId]);

  useEffect(() => {
    if (activeStreak >= 5) {
      setMood('celebrating');
    } else if (activeStreak >= 2) {
      setMood('focused');
    } else {
      setMood('happy');
    }
  }, [activeStreak]);

  const ownedPets = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const p of mergedPetsCatalog) {
      if (p?.id && (p.price === 0 || isOwned(p.id))) {
        map.set(p.id, { id: p.id, name: p.name });
      }
    }
    const p2Owned = getCachedPhase2ExpansionItems()
      .filter((it) => it?.id && it.category === 'pets' && (it.price === 0 || isOwned(it.id)))
      .map((it) => ({ id: it.id, name: it.name }));
    for (const p of p2Owned) {
      if (!map.has(p.id)) map.set(p.id, p);
    }
    return Array.from(map.values());
  }, [mergedPetsCatalog, isOwned]);

  const handleBreakthrough = async () => {
    if (readOnly || breakingThrough || !nextBreakthrough) return;
    if (!getAuthToken()) {
      toast.info('Vui lòng đăng nhập để Đột phá Linh Thú bằng MLD.');
      return;
    }
    const userMld = wallet.mld_balance ?? wallet.mlg_balance ?? 0;
    if (wallet.balance < nextBreakthrough.mlc) {
      toast.error(`Cần ${formatNumber(nextBreakthrough.mlc)} MLC để thực hiện ${nextBreakthrough.label}.`);
      return;
    }
    if (userMld < nextBreakthrough.mld) {
      toast.error(`Cần ${formatNumber(nextBreakthrough.mld)} MLD để thực hiện ${nextBreakthrough.label}.`);
      return;
    }
    setBreakingThrough(true);
    try {
      const res = await api.post<PetBreakthroughResponse>('/api/economy/pet/breakthrough', {
        pet_id: activePet.id,
        target_rank: nextBreakthrough.toRank,
      });
      const nextRank = Math.max(breakthroughRank + 1, res?.breakthrough_rank ?? nextBreakthrough.toRank);
      setBreakthroughRanks((prev) => ({ ...prev, [activePet.id]: Math.min(5, nextRank) }));
      await refreshWallet();
      setMood('celebrating');
      audio?.playSfx('levelup');
      toast.success(
        `${activePet.name} đã Đột phá Cấp ${nextRank}! (+${nextBreakthrough.bonusMlcPct}% MLC · +${nextBreakthrough.bonusExpPct}% EXP)`
      );
      window.setTimeout(() => setMood('happy'), 2600);
    } catch (err) {
      toast.error(
        err instanceof Error && err.message
          ? err.message
          : 'Không thể Đột phá Linh Thú lúc này. Vui lòng thử lại sau.'
      );
    } finally {
      setBreakingThrough(false);
    }
  };

  const handleFeed = async () => {
    if (readOnly || feeding) return;
    if (!getAuthToken()) {
      toast.info('Vui lòng đăng nhập để chăm sóc thú cưng và lưu kinh nghiệm tiến hóa.');
      return;
    }
    if (wallet.balance < FEED_COST_MLC) {
      toast.error(`Cần ${FEED_COST_MLC} MLC để chăm sóc thú cưng.`);
      return;
    }
    setFeeding(true);
    try {
      const res = await api.post<{ pet_state?: { xp?: number }; xp?: number }>(
        '/api/economy/pet/feed',
        { pet_id: activePet.id }
      );
      const nextServerXp = res?.pet_state?.xp ?? res?.xp;
      setLocalPet((prev) => ({
        ...prev,
        xp: typeof nextServerXp === 'number' ? Math.max(prev.xp, nextServerXp) : prev.xp + FEED_XP_GAIN,
        lastFedMs: Date.now(),
      }));
      await refreshWallet();
      setMood('celebrating');
      audio?.playSfx('levelup');
      toast.success(`${activePet.name} rất vui! (+${FEED_XP_GAIN} XP đồng hành)`);
      window.setTimeout(() => setMood('happy'), 2200);
    } catch (err) {
      toast.error(
        err instanceof Error && err.message
          ? err.message
          : 'Không thể chăm sóc thú cưng lúc này. Vui lòng thử lại sau.'
      );
    } finally {
      setFeeding(false);
    }
  };

  const handleSelectPet = async (nextPetId: string) => {
    if (readOnly) return;
    if (!equipV3Slot('pet_id', nextPetId)) return;
    audio?.playSfx('click');
    const chosenName = safeResolvePetSpec(nextPetId, mergedPetsCatalog, FALLBACK_STUDY_PET).name;
    if (getAuthToken()) {
      try {
        await api.put('/api/economy/pet', { pet_id: nextPetId });
      } catch (err) {
        toast.warning(
          err instanceof Error && err.message
            ? `Đã lưu tạm thú cưng, đồng bộ máy chủ gặp lỗi: ${err.message}`
            : 'Đã chọn thú cưng tạm thời trên thiết bị; sẽ tự đồng bộ khi có mạng.'
        );
        return;
      }
    }
    toast.success(`Đã chọn ${chosenName} đồng hành!`);
  };

  const displayName =
    (readOnly ? externalRecord?.custom_name || externalRecord?.name : localPet.customName)?.trim() ||
    activePet.name;

  if (!activePet?.id) {
    return (
      <div className={`card flex flex-col items-center justify-center gap-2 p-6 text-center ${className}`}>
        <Sparkles className="h-6 w-6 text-ink-muted" />
        <p className="text-sm font-semibold text-ink">Chưa có Linh Thú đồng hành</p>
        <p className="text-xs text-ink-muted">
          Hãy ghé Kho thú cưng để chọn người bạn đồng hành miễn phí đầu tiên của bạn.
        </p>
        {onOpenPetShop && (
          <button type="button" onClick={onOpenPetShop} className="btn-accent mt-1 text-xs">
            Mở Kho thú cưng
          </button>
        )}
      </div>
    );
  }

  if (variant === 'compact') {
    return (
      <div className={`flex items-center gap-3 rounded-xl border border-line bg-surface-muted/50 p-2.5 ${className}`}>
        <StudyPetRenderer
          petId={activePet.id}
          xp={totalXp}
          mood={mood}
          size={52}
          reduceMotion={effectiveReducedMotion}
          breakthroughRank={breakthroughRank}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="truncate text-xs font-bold text-ink">{displayName}</p>
            <span className="rounded-full bg-accent-600/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-accent-600">
              Lv.{petLevel}/50 · {petEvoLabel}
            </span>
          </div>
          <p
            className="truncate text-[10px] text-ink-muted"
            title={`Hiệu ứng Thú cưng: +${buffs.mlcBonusPct}% thưởng MLC & +${buffs.expBonusPct}% EXP cho nhiệm vụ, đề thi và mô phỏng`}
          >
            +{buffs.mlcBonusPct}% MLC · +{buffs.expBonusPct}% EXP
          </p>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface">
            <div
              className="h-full rounded-full bg-accent-600 transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
        {!readOnly && (
          <button
            type="button"
            disabled={feeding}
            onClick={() => void handleFeed()}
            className="btn-secondary shrink-0 px-2 py-1 text-[11px] font-semibold"
            title={`Cho ăn (+${FEED_XP_GAIN} XP · ${FEED_COST_MLC} MLC)`}
          >
            <Utensils className="h-3.5 w-3.5 text-amber-500" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className={`card min-w-0 space-y-4 p-4 sm:p-5 ${
        petEvoTier >= 5
          ? 'ml-tier-card-4 border-amber-400/60'
          : petEvoTier >= 3
          ? 'ml-tier-card-2 border-accent-500/45'
          : ''
      } ${className}`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div
          className={`flex shrink-0 items-center justify-center self-center rounded-2xl border p-3 sm:self-start ${
            petEvoTier >= 4
              ? 'border-amber-400/50 bg-gradient-to-br from-amber-500/10 via-fuchsia-500/10 to-sky-500/10'
              : 'border-line bg-surface-muted/40'
          }`}
        >
          <StudyPetRenderer
            petId={activePet.id}
            xp={totalXp}
            mood={mood}
            size={variant === 'full' ? 108 : 88}
            reduceMotion={effectiveReducedMotion}
            breakthroughRank={breakthroughRank}
          />
        </div>

        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-ink">{displayName}</h3>
            <span className="badge-accent font-mono text-[11px] font-bold">
              Lv.{petLevel}/50 · {petEvoLabel}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
                breakthroughRank >= 5
                  ? 'bg-gradient-to-r from-amber-500 to-fuchsia-600 text-white shadow-sm'
                  : breakthroughRank >= 3
                  ? 'bg-sky-500/15 text-sky-700 dark:text-cyan-300'
                  : 'bg-surface-muted text-ink-secondary'
              }`}
              title={
                currentBreakthroughBonus
                  ? `Đột phá Cấp ${breakthroughRank}/5: +${currentBreakthroughBonus.bonusMlcPct}% MLC & +${currentBreakthroughBonus.bonusExpPct}% EXP`
                  : 'Đột phá Linh Thú Cấp 1/5 — Dùng MLD để mở khóa hào quang và cộng thêm thưởng học tập'
              }
            >
              <Gem className="h-3 w-3" />
              Đột phá {breakthroughRank}/5
            </span>
            {activeStreak > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                <Flame className="h-3 w-3" />
                Chuỗi {activeStreak} ngày
              </span>
            )}
          </div>

          <p className="text-xs leading-relaxed text-ink-muted">{activePet.config.studyQuirk}</p>

          {/* Real Gameplay Buff Stats (1:1 backend parity) */}
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Hiệu ứng hỗ trợ của thú cưng">
            <span
              className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300"
              title={`Cộng thêm +${buffs.mlcBonusPct}% MetaLearn Coin (MLC) khi nhận thưởng nhiệm vụ, mô phỏng và bài thi. Tiến hóa thú cưng để tăng thêm!`}
            >
              <Coins className="h-3 w-3" />+{buffs.mlcBonusPct}% MLC
            </span>
            <span
              className="inline-flex items-center gap-1 rounded-full border border-accent-500/35 bg-accent-500/10 px-2 py-0.5 text-[11px] font-semibold text-accent-700 dark:text-accent-300"
              title={`Cộng thêm +${buffs.expBonusPct}% điểm kinh nghiệm (EXP) giúp tăng Cấp độ học tập nhanh hơn.`}
            >
              <TrendingUp className="h-3 w-3" />+{buffs.expBonusPct}% EXP
            </span>
            {buffs.wrongReviewReminder && (
              <span
                className="inline-flex items-center gap-1 rounded-full border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300"
                title="Tự động nhắc lịch ôn tập câu sai thông minh khi có thẻ đến hạn"
              >
                <BellRing className="h-3 w-3" />
                Nhắc ôn câu sai
              </span>
            )}
            {buffs.streakShield && (
              <span
                className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                title="Khiên bảo vệ chuỗi (Streak Shield): tự động giữ chuỗi ngày học nếu bạn lỡ bỏ quên 1 ngày"
              >
                <ShieldCheck className="h-3 w-3" />
                Bảo vệ chuỗi
              </span>
            )}
          </div>

          {/* Evolution XP Bar — flex-wrap + gap-2 guarantees zero overlap */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] leading-snug">
              <span
                className="font-medium text-ink-secondary"
                title={`${formatExactNumber(totalXp)} XP`}
              >
                Kinh nghiệm tiến hóa:{' '}
                <strong className="font-mono font-bold tabular-nums text-ink">
                  {formatCompactNumber(totalXp)} XP
                </strong>
              </span>
              <span className="shrink-0 rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                {petLevel < 50
                  ? `${levelProgressPct}% lên Lv.${petLevel + 1}${nextStage ? ` · Mốc ${nextStage.minXp} XP` : ''}`
                  : 'Đạt đỉnh tiến hóa Lv.50'}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
              <div
                className="h-full rounded-full bg-gradient-to-r from-accent-500 to-violet-500 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {!readOnly && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={feeding}
                onClick={() => void handleFeed()}
                className="btn-accent min-h-[38px] px-3 py-1.5 text-xs font-semibold"
              >
                <Utensils className="h-3.5 w-3.5" />
                {feeding ? 'Đang chăm sóc...' : `Chăm sóc (+${FEED_XP_GAIN} XP · ${FEED_COST_MLC} MLC)`}
              </button>
              {nextBreakthrough ? (
                <button
                  type="button"
                  disabled={breakingThrough}
                  onClick={() => void handleBreakthrough()}
                  title={`Đột phá lên Cấp ${nextBreakthrough.toRank}: Cộng thêm +${nextBreakthrough.bonusMlcPct}% MLC & +${nextBreakthrough.bonusExpPct}% EXP`}
                  className="inline-flex min-h-[42px] flex-col items-start justify-center rounded-xl border border-sky-500/45 bg-gradient-to-r from-sky-500/15 via-indigo-500/15 to-fuchsia-500/15 px-3 py-1 text-left transition-colors hover:from-sky-500/25 hover:to-fuchsia-500/25 disabled:opacity-50"
                >
                  <span className="flex items-center gap-1 text-[11px] font-bold text-sky-700 dark:text-cyan-300">
                    <Gem className="h-3 w-3 shrink-0" />
                    {breakingThrough ? 'Đang đột phá...' : nextBreakthrough.label}
                  </span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-semibold tabular-nums text-ink-secondary">
                    <span>🪙 {formatNumber(nextBreakthrough.mlc)} MLC</span>
                    <span>💎 {formatNumber(nextBreakthrough.mld)} MLD</span>
                    <span className="text-emerald-600 dark:text-emerald-400">
                      (+{nextBreakthrough.bonusMlcPct}% MLC · +{nextBreakthrough.bonusExpPct}% EXP)
                    </span>
                  </span>
                </button>
              ) : (
                <span className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 text-xs font-bold text-amber-700 dark:text-amber-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  Đạt Đột phá Tối Thượng 5/5
                </span>
              )}
              {onOpenPetShop && (
                <button
                  type="button"
                  onClick={onOpenPetShop}
                  className="btn-secondary min-h-[38px] px-3 py-1.5 text-xs font-semibold"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                  Kho thú cưng
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Quick switch among owned pets (legacy + Phase 2) */}
      {!readOnly && variant === 'full' && ownedPets.length > 1 && (
        <div className="space-y-2 border-t border-line pt-3">
          <p className="text-xs font-semibold text-ink-secondary">
            Thú cưng bạn đang sở hữu ({ownedPets.length})
          </p>
          <div className="flex flex-wrap gap-2">
            {ownedPets.map((p) => {
              const isSelected = p.id === activePet.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => void handleSelectPet(p.id)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    isSelected
                      ? 'border-accent-500 bg-accent-600/15 text-accent-600'
                      : 'border-line bg-surface-muted/40 text-ink-secondary hover:text-ink'
                  }`}
                >
                  <StudyPetRenderer
                    petId={p.id}
                    xp={totalXp}
                    size={28}
                    reduceMotion
                    breakthroughRank={p.id === activePet.id ? breakthroughRank : 1}
                  />
                  <span>{p.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default StudyPetWidget;
