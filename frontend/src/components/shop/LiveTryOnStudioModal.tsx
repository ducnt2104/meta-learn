import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Coins,
  Gem,
  Lock,
  Palette,
  RotateCcw,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import {
  CURATED_V8_AVATAR_FRAMES,
  CURATED_V8_BADGES,
  CURATED_V8_BANNERS,
  CURATED_V8_TITLES,
  V8_BACKGROUNDS_CATALOG,
} from '@/catalog';
import {
  V9_AVATARS_CATALOG,
  V9_PETS_CATALOG,
  V9_PET_PRICE_MLD_MAP,
} from '@/catalog/v9CuratedCatalog';
import { evaluateSetResonance } from '@/catalog/setResonance';
import { getRarityMeta, type Rarity, type ShopCategoryId } from '@/catalog/types';
import { SHOP_THEME_CATALOG } from '@/effects/shopThemePalettes';
import {
  CuratedBannerArtwork,
  UserAvatarWithFrame,
  UserBadgeTitle,
} from '@/effects/AvatarRenderer';
import { StudyPetRenderer } from '@/effects/StudyPetRenderer';
import { playSfx } from '@/effects/soundEngine';
import { useAuth } from '@/contexts/AuthContext';
import { useEconomy } from '@/contexts/EconomyContext';
import { THEME_CATALOG, useTheme } from '@/contexts/ThemeContext';
import { useToast } from '@/contexts/ToastContext';
import { formatNumber } from '@/lib/format';
import type { LiveTryOnLoadout } from '@/types/v9';

export interface LiveTryOnStudioModalProps {
  open: boolean;
  initialPatch?: Partial<LiveTryOnLoadout> | null;
  onClose: () => void;
}

type TryOnSlotKey =
  | 'avatarId'
  | 'avatarFrameId'
  | 'bannerId'
  | 'titleId'
  | 'badgeId'
  | 'themeId'
  | 'backgroundId'
  | 'petId';

interface TryOnOptionItem {
  id: string;
  name: string;
  rarity: Rarity;
  priceMlc: number;
  priceMld: number;
  colors: [string, string, string];
  category: string;
}

const SLOT_TABS: Array<{ key: TryOnSlotKey; label: string; category: string }> = [
  { key: 'avatarId', label: 'Ảnh đại diện', category: 'avatars' },
  { key: 'avatarFrameId', label: 'Khung đại diện', category: 'avatar_frames' },
  { key: 'bannerId', label: 'Ảnh bìa', category: 'banners' },
  { key: 'titleId', label: 'Danh hiệu', category: 'titles' },
  { key: 'badgeId', label: 'Huy hiệu', category: 'badges' },
  { key: 'themeId', label: 'Chủ đề', category: 'themes' },
  { key: 'backgroundId', label: 'Hình nền động', category: 'backgrounds' },
  { key: 'petId', label: 'Thú cưng', category: 'pets' },
];

const TIER_PREVIEW_LABELS: Readonly<Record<number, string>> = {
  1: 'B1 · Cơ bản',
  2: 'B2 · Tinh Anh',
  3: 'B3 · Sử Thi',
  4: 'B4 · Tối Thượng',
  5: 'B5 · Huyền Thoại',
  6: 'B6 · Thần Thoại',
  7: 'B7 · Siêu Việt',
};

export const LiveTryOnStudioModal: React.FC<LiveTryOnStudioModalProps> = ({
  open,
  initialPatch,
  onClose,
}) => {
  const { user, isAuthenticated } = useAuth();
  const {
    wallet,
    isOwned,
    isThemeOwned,
    equipItem,
    equipV3Slot,
    purchaseItem,
    purchaseTheme,
    refreshWallet,
  } = useEconomy();
  const { activeTheme, activeCustomThemeId, setThemeId, effectiveReducedMotion } = useTheme();
  const toast = useToast();

  const [activeSlot, setActiveSlot] = useState<TryOnSlotKey>('avatarFrameId');
  const [busyApply, setBusyApply] = useState(false);

  const buildDefaultLoadout = (): LiveTryOnLoadout => ({
    avatarId: wallet.equipped.avatar || V9_AVATARS_CATALOG[0]?.id || 'avatar_hoc_gia_lam_ngoc',
    avatarFrameId:
      wallet.equipped.avatar_frame || CURATED_V8_AVATAR_FRAMES[0]?.id || 'frame_none',
    bannerId: wallet.equipped.banner || CURATED_V8_BANNERS[0]?.id || '',
    titleId: wallet.equipped.title || CURATED_V8_TITLES[0]?.id || '',
    badgeId: wallet.equipped.badge || CURATED_V8_BADGES[0]?.id || '',
    themeId: activeCustomThemeId || wallet.equipped.theme || activeTheme || 'midnight_focus',
    backgroundId: wallet.equipped.background || V8_BACKGROUNDS_CATALOG[0]?.id || 'bg_none',
    petId: wallet.equipped.pet_id || V9_PETS_CATALOG[0]?.id || 'pet_cu_tri_thuc',
    previewTier: 1,
  });

  const [loadout, setLoadout] = useState<LiveTryOnLoadout>(() => ({
    ...buildDefaultLoadout(),
    ...(initialPatch || {}),
  }));

  useEffect(() => {
    if (!open) return;
    setLoadout({
      ...buildDefaultLoadout(),
      ...(initialPatch || {}),
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialPatch]);

  const optionsBySlot = useMemo<Record<TryOnSlotKey, TryOnOptionItem[]>>(() => {
    const avatars: TryOnOptionItem[] = V9_AVATARS_CATALOG.map((a) => ({
      id: a.id,
      name: a.name,
      rarity: a.rarity,
      priceMlc: a.price,
      priceMld: a.price_mld ?? 0,
      colors: a.colors,
      category: 'avatars',
    }));

    const frames: TryOnOptionItem[] = CURATED_V8_AVATAR_FRAMES.map((f) => ({
      id: f.id,
      name: f.name,
      rarity: f.rarity,
      priceMlc: f.price,
      priceMld: f.priceMld ?? 0,
      colors: f.colors,
      category: 'avatar_frames',
    }));

    const banners: TryOnOptionItem[] = CURATED_V8_BANNERS.map((b) => ({
      id: b.id,
      name: b.name,
      rarity: b.rarity,
      priceMlc: b.price,
      priceMld: b.priceMld ?? 0,
      colors: b.colors,
      category: 'banners',
    }));

    const titles: TryOnOptionItem[] = CURATED_V8_TITLES.map((t) => ({
      id: t.id,
      name: t.name,
      rarity: t.rarity,
      priceMlc: t.price,
      priceMld: t.priceMld ?? 0,
      colors: t.colors,
      category: 'titles',
    }));

    const badges: TryOnOptionItem[] = CURATED_V8_BADGES.map((b) => ({
      id: b.id,
      name: b.name,
      rarity: b.rarity,
      priceMlc: b.price,
      priceMld: b.priceMld ?? 0,
      colors: b.colors,
      category: 'badges',
    }));

    const themes: TryOnOptionItem[] = [
      ...SHOP_THEME_CATALOG.map((st) => ({
        id: st.id,
        name: st.label,
        rarity: st.rarity,
        priceMlc: st.priceMlc,
        priceMld: st.priceMld ?? 0,
        colors: st.swatches,
        category: 'themes',
      })),
      ...THEME_CATALOG.map((t) => ({
        id: t.id,
        name: t.label,
        rarity: (t.coinPrice >= 500
          ? 'legendary'
          : t.coinPrice >= 350
          ? 'epic'
          : t.free
          ? 'common'
          : 'rare') as Rarity,
        priceMlc: t.coinPrice,
        priceMld: 0,
        colors: t.swatches,
        category: 'themes',
      })),
    ];

    const backgrounds: TryOnOptionItem[] = V8_BACKGROUNDS_CATALOG.map((bg) => ({
      id: bg.id,
      name: bg.name,
      rarity: bg.rarity,
      priceMlc: bg.price,
      priceMld: 0,
      colors: [
        bg.config.palette[0] || '#0F172A',
        bg.config.palette[1] || '#4F46E5',
        bg.config.palette[2] || '#38BDF8',
      ],
      category: 'backgrounds',
    }));

    const pets: TryOnOptionItem[] = V9_PETS_CATALOG.map((p) => ({
      id: p.id,
      name: p.name,
      rarity: p.rarity,
      priceMlc: p.price,
      priceMld: V9_PET_PRICE_MLD_MAP[p.id] ?? 0,
      colors: [p.config.primaryColor, p.config.accentColor, p.config.secondaryColor],
      category: 'pets',
    }));

    return {
      avatarId: avatars,
      avatarFrameId: frames,
      bannerId: banners,
      titleId: titles,
      badgeId: badges,
      themeId: themes,
      backgroundId: backgrounds,
      petId: pets,
    };
  }, []);

  const checkOptionOwned = (slot: TryOnSlotKey, opt: TryOnOptionItem): boolean => {
    if (opt.priceMlc <= 0 && opt.priceMld <= 0) return true;
    if (slot === 'themeId') {
      return isThemeOwned(opt.id) || isOwned(opt.id) || isOwned(`theme:${opt.id}`);
    }
    return isOwned(opt.id);
  };

  const selectedItems = useMemo(() => {
    const out: Array<{ slot: TryOnSlotKey; item: TryOnOptionItem; owned: boolean }> = [];
    for (const tab of SLOT_TABS) {
      const val = loadout[tab.key];
      const found = optionsBySlot[tab.key].find((o) => o.id === val);
      if (found) {
        out.push({
          slot: tab.key,
          item: found,
          owned: checkOptionOwned(tab.key, found),
        });
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadout, optionsBySlot, wallet.owned_items]);

  const missingItems = useMemo(
    () => selectedItems.filter((entry) => !entry.owned),
    [selectedItems]
  );

  const missingTotalMlc = useMemo(
    () => missingItems.reduce((sum, e) => sum + e.item.priceMlc, 0),
    [missingItems]
  );

  const missingTotalMld = useMemo(
    () => missingItems.reduce((sum, e) => sum + e.item.priceMld, 0),
    [missingItems]
  );

  const resonance = useMemo(
    () =>
      evaluateSetResonance({
        avatar: loadout.avatarId,
        avatar_frame: loadout.avatarFrameId,
        banner: loadout.bannerId,
        title: loadout.titleId,
        badge: loadout.badgeId,
        theme: loadout.themeId,
        background: loadout.backgroundId,
        pet_id: loadout.petId,
      }),
    [loadout]
  );

  const selectedThemeSpec = useMemo(
    () => optionsBySlot.themeId.find((t) => t.id === loadout.themeId),
    [optionsBySlot.themeId, loadout.themeId]
  );

  const selectedBgSpec = useMemo(
    () => optionsBySlot.backgroundId.find((b) => b.id === loadout.backgroundId),
    [optionsBySlot.backgroundId, loadout.backgroundId]
  );

  const selectedBannerSpec = useMemo(
    () => optionsBySlot.bannerId.find((b) => b.id === loadout.bannerId),
    [optionsBySlot.bannerId, loadout.bannerId]
  );

  const applyEquippedSlots = (entries: Array<{ slot: TryOnSlotKey; item: TryOnOptionItem }>) => {
    let applied = 0;
    for (const { slot, item } of entries) {
      if (slot === 'avatarId') {
        if (equipItem('avatars', item.id)) applied++;
      } else if (slot === 'avatarFrameId') {
        if (equipItem('avatar_frames', item.id)) applied++;
      } else if (slot === 'titleId') {
        if (equipItem('titles', item.id)) applied++;
      } else if (slot === 'badgeId') {
        if (equipItem('badges', item.id)) applied++;
      } else if (slot === 'backgroundId') {
        if (equipItem('backgrounds', item.id)) applied++;
      } else if (slot === 'bannerId') {
        if (equipV3Slot('banner', item.id)) applied++;
      } else if (slot === 'petId') {
        if (equipV3Slot('pet_id', item.id)) applied++;
      } else if (slot === 'themeId') {
        setThemeId(item.id);
        applied++;
      }
    }
    return applied;
  };

  const handleEquipOwned = () => {
    const ownedList = selectedItems.filter((e) => e.owned);
    if (ownedList.length === 0) {
      toast.info('Chưa có món nào đã sở hữu trong phối đồ hiện tại.');
      return;
    }
    const count = applyEquippedSlots(ownedList);
    playSfx('purchase_mlc');
    toast.success(`Đã trang bị ${count} món đã sở hữu từ Phòng Thử Đồ!`);
    onClose();
  };

  const handleUnlockAndEquipAll = async () => {
    if (busyApply) return;
    if (missingItems.length === 0) {
      handleEquipOwned();
      return;
    }
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để mở khóa và phối đồ ngay.');
      return;
    }
    const userMld = wallet.mld_balance ?? wallet.mlg_balance ?? 0;
    if (wallet.balance < missingTotalMlc) {
      toast.error(
        `Còn thiếu ${formatNumber(missingTotalMlc - wallet.balance)} MLC để mở khóa toàn bộ bộ phối đồ.`
      );
      return;
    }
    if (userMld < missingTotalMld) {
      toast.error(
        `Còn thiếu ${formatNumber(missingTotalMld - userMld)} MLD để mở khóa toàn bộ bộ phối đồ.`
      );
      return;
    }

    setBusyApply(true);
    try {
      let bought = 0;
      const toEquip: Array<{ slot: TryOnSlotKey; item: TryOnOptionItem }> = [];
      for (const entry of selectedItems) {
        if (entry.owned) {
          toEquip.push(entry);
          continue;
        }
        if (entry.slot === 'themeId' && entry.item.priceMld === 0) {
          const res = purchaseTheme(entry.item.id, entry.item.priceMlc);
          if (res.purchased || res.alreadyOwned) {
            bought++;
            toEquip.push(entry);
          }
        } else {
          const res = purchaseItem(
            entry.item.id,
            entry.item.category as ShopCategoryId,
            entry.item.priceMlc,
            entry.item.priceMld > 0 ? { priceMld: entry.item.priceMld } : undefined
          );
          if (res.purchased || res.alreadyOwned) {
            bought++;
            toEquip.push(entry);
          }
        }
      }
      applyEquippedSlots(toEquip);
      await refreshWallet();
      playSfx('levelup');
      toast.success(`Đã mở khóa ${bought} món mới & áp dụng trọn bộ phối đồ!`);
      onClose();
    } finally {
      setBusyApply(false);
    }
  };

  if (!open || typeof document === 'undefined') return null;

  const currentSlotOptions = optionsBySlot[activeSlot];
  const displayName = user?.full_name || user?.username || 'Học Giả MetaLearn';
  const usernameText = user?.username || 'metalearn_scholar';
  const previewBackdropColors = selectedBgSpec?.colors || selectedThemeSpec?.colors || [
    '#0F172A',
    '#4F46E5',
    '#38BDF8',
  ];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Phòng Thử Đồ Trực Tiếp"
      className="no-print fixed inset-0 z-[85] flex items-center justify-center bg-zinc-950/75 p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-line bg-surface text-ink shadow-2xl"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white shadow-sm">
              <Wand2 className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-extrabold text-ink sm:text-base">
                Phòng Thử Đồ Trực Tiếp
              </h2>
              <p className="truncate text-[11px] text-ink-muted">
                Phối thử tự do 8 món (kể cả chưa mua) & xem Cộng hưởng Bộ Sưu Tập thời gian thực
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setLoadout(buildDefaultLoadout())}
              className="btn-secondary min-h-[36px] px-2.5 text-xs"
              title="Khôi phục về trang bị đang dùng"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Đặt lại</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng Phòng Thử Đồ"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted hover:text-ink"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Main 2-column Studio Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12 lg:overflow-hidden">
          {/* Left Stage: Live Composed Profile Card + Theme Backdrop + Pet */}
          <div className="flex flex-col gap-3 border-b border-line p-4 lg:col-span-5 lg:overflow-y-auto lg:border-b-0 lg:border-r">
            {/* Live Stage Frame */}
            <div
              className="relative overflow-hidden rounded-2xl border p-3 shadow-lg transition-all"
              style={{
                backgroundImage: `radial-gradient(circle at 18% 18%, ${previewBackdropColors[1]}55, transparent 58%), radial-gradient(circle at 82% 80%, ${previewBackdropColors[2]}44, transparent 58%), linear-gradient(145deg, ${previewBackdropColors[0]}, ${
                  selectedThemeSpec?.colors[0] || '#0B1120'
                })`,
                borderColor: resonance.active && resonance.set ? resonance.set.accentColor : undefined,
                boxShadow:
                  resonance.active && resonance.set
                    ? `0 0 0 1px ${resonance.set.accentColor}55, 0 12px 30px -10px ${resonance.set.glowColor}`
                    : undefined,
              }}
            >
              {/* Set Resonance Live Pill */}
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-1.5">
                {resonance.active && resonance.set ? (
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold text-white shadow"
                    style={{
                      backgroundImage: `linear-gradient(90deg, ${resonance.set.badgeGradient[0]}, ${resonance.set.badgeGradient[1]})`,
                    }}
                  >
                    <Sparkles className="h-3 w-3" />
                    Cộng hưởng: {resonance.set.name} ({resonance.matchedCount} món)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-semibold text-white/85">
                    <Palette className="h-3 w-3 text-cyan-300" />
                    Cộng hưởng bộ: {resonance.matchedCount}/{resonance.requiredCount} món cùng chủ đề
                  </span>
                )}
                <span className="rounded-full bg-black/55 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                  Bậc {loadout.previewTier}/7
                </span>
              </div>

              {/* Composed Mini Profile Card */}
              <div className="overflow-hidden rounded-2xl border border-white/15 bg-slate-950/75 text-white shadow-xl">
                {/* Banner */}
                <div
                  className="relative h-24 overflow-hidden px-3 py-2"
                  style={{
                    backgroundImage: selectedBannerSpec
                      ? `linear-gradient(125deg, ${selectedBannerSpec.colors[0]}, ${selectedBannerSpec.colors[1]}, ${selectedBannerSpec.colors[2]})`
                      : 'linear-gradient(125deg, #1E3A8A, #4F46E5, #0EA5E9)',
                  }}
                >
                  <CuratedBannerArtwork bannerId={loadout.bannerId} tier={loadout.previewTier} />
                  {selectedBannerSpec && (
                    <span className="relative z-10 inline-block rounded-full bg-black/55 px-2 py-0.5 text-[9.5px] font-semibold text-white">
                      {selectedBannerSpec.name}
                    </span>
                  )}
                </div>

                {/* Avatar + Frame + Name + Title + Badge + Study Pet */}
                <div className="relative px-3.5 pb-3.5 pt-2">
                  <div className="flex items-end justify-between gap-2">
                    <div className="-mt-11 rounded-full border-2 border-slate-950 bg-slate-950 p-0.5 shadow-lg">
                      <UserAvatarWithFrame
                        size={72}
                        avatarId={loadout.avatarId}
                        frameId={loadout.avatarFrameId}
                        frameTier={loadout.previewTier}
                        tier={loadout.previewTier}
                        showFrame
                        name={displayName}
                        alt={displayName}
                      />
                    </div>
                    <div className="-mt-8 flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-900/90 px-2 py-1 shadow">
                      <StudyPetRenderer
                        petId={loadout.petId}
                        xp={1200}
                        mood="happy"
                        size={42}
                        reduceMotion={effectiveReducedMotion}
                      />
                      <div className="max-w-[96px] text-left">
                        <p className="truncate text-[10px] font-bold text-white">
                          {optionsBySlot.petId.find((p) => p.id === loadout.petId)?.name || 'Linh thú'}
                        </p>
                        <p className="text-[9px] text-emerald-300">Đồng hành</p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-2 space-y-1">
                    <p className="truncate text-sm font-extrabold text-white">{displayName}</p>
                    <p className="font-mono text-[10px] text-slate-300">@{usernameText}</p>
                    <div className="pt-0.5">
                      <UserBadgeTitle
                        badgeId={loadout.badgeId}
                        titleId={loadout.titleId}
                        badgeTier={loadout.previewTier}
                        titleTier={loadout.previewTier}
                        size="sm"
                      />
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1 border-t border-white/10 pt-2 text-[9.5px] text-slate-300">
                    {selectedThemeSpec && (
                      <span className="rounded-md bg-white/10 px-1.5 py-0.5">
                        Chủ đề: {selectedThemeSpec.name}
                      </span>
                    )}
                    {selectedBgSpec && (
                      <span className="rounded-md bg-white/10 px-1.5 py-0.5">
                        Nền: {selectedBgSpec.name}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive Tier 1 -> 7 Preview Selector */}
            <div className="space-y-1.5 rounded-2xl border border-line bg-surface-muted/45 p-3">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-ink">Thử hiệu ứng Bậc nâng cấp (1 → 7)</span>
                <span className="font-mono font-bold text-accent-600">
                  {TIER_PREVIEW_LABELS[loadout.previewTier]}
                </span>
              </div>
              <div className="grid grid-cols-7 gap-1">
                {[1, 2, 3, 4, 5, 6, 7].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      playSfx('tab_switch');
                      setLoadout((prev) => ({ ...prev, previewTier: t }));
                    }}
                    className={`min-h-[34px] rounded-lg border font-mono text-xs font-extrabold transition-all ${
                      loadout.previewTier === t
                        ? t >= 6
                          ? 'border-amber-400 bg-gradient-to-r from-amber-500 to-fuchsia-600 text-white shadow-sm'
                          : 'border-accent-600 bg-accent-600 text-white shadow-sm'
                        : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink'
                    }`}
                  >
                    B{t}
                  </button>
                ))}
              </div>
            </div>

            {/* Resonance Slots Summary */}
            {resonance.active && resonance.set && (
              <div
                className="rounded-2xl border p-2.5 text-[11px]"
                style={{
                  borderColor: `${resonance.set.accentColor}66`,
                  backgroundColor: `${resonance.set.accentColor}12`,
                }}
              >
                <p className="font-bold text-ink">✨ Đã kích hoạt {resonance.set.name}</p>
                <p className="mt-0.5 text-ink-secondary">
                  {resonance.set.tagline} · Đang khớp: {resonance.matchedSlots.join(', ')}
                </p>
              </div>
            )}
          </div>

          {/* Right Panel: 8-Slot Selector + Item Grid */}
          <div className="flex min-h-0 flex-col p-4 lg:col-span-7">
            {/* Slot Tabs */}
            <div className="mb-3 flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              {SLOT_TABS.map((tab) => {
                const active = activeSlot === tab.key;
                const chosen = selectedItems.find((s) => s.slot === tab.key);
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => {
                      playSfx('tab_switch');
                      setActiveSlot(tab.key);
                    }}
                    className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                      active
                        ? 'border-accent-600 bg-accent-600 text-white shadow-sm'
                        : 'border-line bg-surface-muted/50 text-ink-secondary hover:bg-surface-muted hover:text-ink'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {chosen && !chosen.owned && (
                      <Lock className={`h-3 w-3 ${active ? 'text-amber-200' : 'text-amber-500'}`} />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Option Cards */}
            <div className="grid min-h-0 flex-1 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
              {currentSlotOptions.map((opt) => {
                const selected = loadout[activeSlot] === opt.id;
                const owned = checkOptionOwned(activeSlot, opt);
                const rMeta = getRarityMeta(opt.rarity);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      playSfx('click');
                      setLoadout((prev) => ({ ...prev, [activeSlot]: opt.id }));
                    }}
                    className={`flex flex-col justify-between rounded-xl border p-2.5 text-left transition-all ${
                      selected
                        ? 'border-accent-600 bg-accent-500/10 ring-2 ring-accent-500/40'
                        : 'border-line bg-surface-muted/35 hover:border-line-strong hover:bg-surface-muted/70'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className="rounded-full px-1.5 py-0.5 text-[9.5px] font-bold"
                          style={{ backgroundColor: rMeta.bgTint, color: rMeta.color }}
                        >
                          {rMeta.label}
                        </span>
                        {owned ? (
                          <span className="inline-flex items-center gap-0.5 text-[9.5px] font-bold text-status-success">
                            <Check className="h-3 w-3" /> Đã có
                          </span>
                        ) : (
                          <Lock className="h-3 w-3 text-ink-muted" />
                        )}
                      </div>

                      <div
                        className="h-9 w-full rounded-lg border border-white/10"
                        style={{
                          backgroundImage: `linear-gradient(125deg, ${opt.colors[0]}, ${opt.colors[1]}, ${opt.colors[2]})`,
                        }}
                      />

                      <p className="line-clamp-2 text-[11.5px] font-bold leading-snug text-ink">
                        {opt.name}
                      </p>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-1 font-mono text-[10px] font-bold tabular-nums">
                      {owned ? (
                        <span className="text-status-success">Sẵn sàng trang bị</span>
                      ) : (
                        <>
                          {opt.priceMlc > 0 && (
                            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-700 dark:text-amber-300">
                              🪙 {formatNumber(opt.priceMlc)} MLC
                            </span>
                          )}
                          {opt.priceMld > 0 && (
                            <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-sky-700 dark:text-cyan-300">
                              💎 {formatNumber(opt.priceMld)} MLD
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer: Missing Cost Calculator + Actions */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-muted/40 px-4 py-3 sm:px-5">
          <div className="min-w-0 text-xs">
            {missingItems.length === 0 ? (
              <p className="font-bold text-status-success">
                ✓ Bạn đã sở hữu toàn bộ {selectedItems.length} món trong phối đồ này!
              </p>
            ) : (
              <div className="space-y-0.5">
                <p className="font-bold text-ink">
                  Còn thiếu {missingItems.length} món chưa mở khóa:
                </p>
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-bold tabular-nums">
                  {missingTotalMlc > 0 && (
                    <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-300">
                      <Coins className="h-3.5 w-3.5" /> {formatNumber(missingTotalMlc)} MLC
                    </span>
                  )}
                  {missingTotalMld > 0 && (
                    <span className="inline-flex items-center gap-1 text-sky-600 dark:text-cyan-300">
                      <Gem className="h-3.5 w-3.5" /> {formatNumber(missingTotalMld)} MLD
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleEquipOwned}
              className="btn-secondary min-h-[42px] px-3.5 text-xs font-bold"
            >
              Trang bị các món đã có
            </button>
            <button
              type="button"
              disabled={busyApply}
              onClick={() => void handleUnlockAndEquipAll()}
              className="btn-accent min-h-[42px] px-4 text-xs font-bold disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {busyApply
                ? 'Đang mở khóa...'
                : missingItems.length === 0
                ? 'Áp dụng trọn bộ ngay'
                : 'Mở khóa & Phối ngay'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default LiveTryOnStudioModal;
