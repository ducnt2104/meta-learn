import React, { useMemo, useState } from 'react';
import {
  ArrowUpCircle,
  Bookmark,
  Check,
  Edit3,
  Layers,
  Loader2,
  Plus,
  Shuffle,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  CATALOG_BY_CATEGORY,
  CURATED_V8_ALL_ITEMS,
  isCuratedStorefrontItem,
  resolveCuratedItemId,
} from '@/catalog';
import type { Rarity, ShopCategoryId } from '@/catalog/types';
import { normalizeRarityId } from '@/catalog/shopTaxonomy';
import { V7_EXPANDED_CATALOG, V7_SHOP_BUNDLES } from '@/catalog/v7CatalogData';
import { DirectUpgradeModal } from '@/components/shop/DirectUpgradeModal';
import { MAX_NEW_LOADOUT_PRESETS, useEconomy } from '@/contexts/EconomyContext';
import { useToast } from '@/contexts/ToastContext';
import { CategoryPreviewRenderer } from '@/effects/CategoryPreviewRenderer';
import { UpgradeCinemaModal } from '@/effects/UpgradeCinemaModal';
import { playSfx } from '@/effects/soundEngine';
import { equipExamShopItem } from '@/lib/api';
import { canonicalizeItemId, getTierDisplayMetaV7 } from '@/lib/apiV7ShopSocial';
import { EXAM_THEME_PRESETS } from '@/types';

type WardrobeSlotGroup =
  | 'exam_room'
  | 'avatar_frames'
  | 'avatars'
  | 'titles'
  | 'badges'
  | 'cursor_trails'
  | 'backgrounds'
  | 'ui_effects'
  | 'click_effects'
  | 'task_effects'
  | 'sound_packs';

const WARDROBE_SLOTS: ReadonlyArray<{ id: WardrobeSlotGroup; label: string }> = [
  { id: 'exam_room', label: 'Phòng thi (Phối lẻ)' },
  { id: 'avatar_frames', label: 'Khung đại diện' },
  { id: 'avatars', label: 'Ảnh đại diện' },
  { id: 'titles', label: 'Danh hiệu' },
  { id: 'badges', label: 'Huy hiệu' },
  { id: 'cursor_trails', label: 'Vệt con trỏ' },
  { id: 'backgrounds', label: 'Nền động' },
  { id: 'ui_effects', label: 'Hiệu ứng viền' },
  { id: 'click_effects', label: 'Hiệu ứng chạm' },
  { id: 'task_effects', label: 'Hoàn thành bài' },
  { id: 'sound_packs', label: 'Âm thanh tương tác' },
];

const EXAM_SLOT_LABELS: Record<string, string> = {
  exam_theme: 'Nền phòng thi',
  answer_effect: 'Chọn đáp án',
  transition_effect: 'Chuyển câu',
  timer_skin: 'Đồng hồ thi',
  celebration_effect: 'Chúc mừng nộp bài',
};

interface OwnedWardrobeItem {
  id: string;
  name: string;
  category: string;
  rarity: Rarity;
  colors: [string, string, string];
  isExam: boolean;
  examSlot?: string;
}

export const ProfileWardrobePanel: React.FC = () => {
  const {
    wallet,
    isOwned,
    getItemTier,
    equipItem,
    unequipCategory,
    shuffleLoadout,
    savePreset,
    applyPreset,
    renamePreset,
    deletePreset,
    updateExamEquipped,
  } = useEconomy();
  const toast = useToast();

  const [activeSlot, setActiveSlot] = useState<WardrobeSlotGroup>('exam_room');
  const [busyExamId, setBusyExamId] = useState<string | null>(null);

  // 5 Loadout Presets state
  const [newPresetName, setNewPresetName] = useState('');
  const [savingPreset, setSavingPreset] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  // Direct 7-Tier Upgrade + Cinema modal
  const [upgradeTarget, setUpgradeTarget] = useState<{
    id: string;
    name: string;
    tier: number;
    colors?: [string, string, string];
  } | null>(null);
  const [cinema, setCinema] = useState<{
    open: boolean;
    itemName: string;
    fromTier: number;
    toTier: number;
    costMlc: number;
    costMld: number;
    colors?: [string, string, string];
  }>({ open: false, itemName: '', fromTier: 1, toTier: 2, costMlc: 0, costMld: 0 });

  const ownedExamPieces = useMemo<OwnedWardrobeItem[]>(() => {
    const map = new Map<string, OwnedWardrobeItem>();
    for (const preset of EXAM_THEME_PRESETS) {
      const owned = preset.priceMlc === 0 || isOwned(preset.id);
      if (!owned) continue;
      map.set(preset.id, {
        id: preset.id,
        name: preset.name,
        category: 'exam_theme',
        rarity: preset.rarity,
        colors: preset.colors,
        isExam: true,
        examSlot: 'exam_theme',
      });
    }
    for (const bundle of V7_SHOP_BUNDLES) {
      if (bundle.bundle_type !== 'exam_room') continue;
      for (const piece of bundle.pieces) {
        if (!isOwned(piece.item_id) || map.has(piece.item_id)) continue;
        map.set(piece.item_id, {
          id: piece.item_id,
          name: piece.name,
          category: piece.category,
          rarity: normalizeRarityId(bundle.rarity),
          colors: bundle.colors,
          isExam: true,
          examSlot: piece.slot,
        });
      }
    }
    for (const v7 of V7_EXPANDED_CATALOG) {
      if (v7.category !== 'exam_theme') continue;
      if (!isOwned(v7.id) || map.has(v7.id)) continue;
      map.set(v7.id, {
        id: v7.id,
        name: v7.name,
        category: 'exam_theme',
        rarity: v7.rarity,
        colors: v7.colors,
        isExam: true,
        examSlot: 'exam_theme',
      });
    }
    return Array.from(map.values());
  }, [isOwned]);

  const ownedSlotItems = useMemo<OwnedWardrobeItem[]>(() => {
    if (activeSlot === 'exam_room') return ownedExamPieces;
    const map = new Map<string, OwnedWardrobeItem>();
    for (const curated of CURATED_V8_ALL_ITEMS) {
      if (curated.category !== activeSlot) continue;
      if (curated.price > 0 && !isOwned(curated.id)) continue;
      const colors: [string, string, string] =
        'colors' in curated ? curated.colors : ['#4F46E5', '#0EA5E9', '#EC4899'];
      map.set(curated.id, {
        id: curated.id,
        name: curated.name,
        category: curated.category,
        rarity: curated.rarity,
        colors,
        isExam: false,
      });
    }
    const catItems = CATALOG_BY_CATEGORY[activeSlot as ShopCategoryId] || [];
    for (const item of catItems) {
      if (!isCuratedStorefrontItem(item.id, item.category)) continue;
      if (item.price > 0 && !isOwned(item.id)) continue;
      if (map.has(item.id)) continue;
      map.set(item.id, {
        id: item.id,
        name: item.name,
        category: item.category,
        rarity: item.rarity,
        colors: ['#4F46E5', '#0EA5E9', '#EC4899'],
        isExam: false,
      });
    }
    for (const v7 of V7_EXPANDED_CATALOG) {
      if (v7.category !== activeSlot) continue;
      if (!isCuratedStorefrontItem(v7.id, v7.category)) continue;
      if (!isOwned(v7.id) || map.has(v7.id)) continue;
      map.set(v7.id, {
        id: v7.id,
        name: v7.name,
        category: v7.category,
        rarity: v7.rarity,
        colors: v7.colors,
        isExam: false,
      });
    }
    return Array.from(map.values());
  }, [activeSlot, ownedExamPieces, isOwned]);

  const isPieceEquipped = (item: OwnedWardrobeItem): boolean => {
    if (item.isExam) {
      const slot = item.examSlot || item.category;
      const eq = wallet.exam_equipped || {};
      const val =
        slot === 'exam_theme'
          ? eq.exam_theme
          : slot === 'answer_effect'
          ? eq.answer_effect
          : slot === 'transition_effect'
          ? eq.transition_effect
          : slot === 'timer_skin'
          ? eq.timer_skin ?? eq.timer_style
          : eq.celebration_effect;
      if (!val && item.id === 'exam_theme_default') return true;
      return canonicalizeItemId(val) === canonicalizeItemId(item.id);
    }
    const eq = wallet.equipped;
    if (item.category === 'avatars') return eq.avatar === item.id;
    if (item.category === 'avatar_frames') {
      return resolveCuratedItemId(eq.avatar_frame, 'avatar_frames') === resolveCuratedItemId(item.id, 'avatar_frames');
    }
    if (item.category === 'titles') {
      return resolveCuratedItemId(eq.title, 'titles') === resolveCuratedItemId(item.id, 'titles');
    }
    if (item.category === 'badges') {
      return resolveCuratedItemId(eq.badge, 'badges') === resolveCuratedItemId(item.id, 'badges');
    }
    if (item.category === 'cursor_trails') return eq.cursor_trail === item.id;
    if (item.category === 'backgrounds') return eq.background === item.id;
    if (item.category === 'ui_effects') return eq.ui_effect === item.id;
    if (item.category === 'click_effects') return eq.click_effect === item.id;
    if (item.category === 'task_effects') return eq.task_effect === item.id;
    if (item.category === 'sound_packs') return eq.sound_pack === item.id;
    return false;
  };

  const handleEquipPiece = async (item: OwnedWardrobeItem) => {
    if (item.isExam) {
      setBusyExamId(item.id);
      try {
        const res = await equipExamShopItem(item.id, item.examSlot || item.category);
        if (res.exam_equipped) updateExamEquipped(res.exam_equipped);
        playSfx('click');
        toast.success(`Đã phối "${item.name}" vào Phòng thi của bạn!`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Chưa thể trang bị vật phẩm phòng thi.');
      } finally {
        setBusyExamId(null);
      }
      return;
    }

    const equippedNow = isPieceEquipped(item);
    if (equippedNow) {
      unequipCategory(item.category as ShopCategoryId);
      toast.info(`Đã tháo "${item.name}".`);
    } else {
      const ok = equipItem(item.category as ShopCategoryId, item.id);
      if (ok) toast.success(`Đã trang bị "${item.name}"!`);
    }
  };

  const handleSaveNewPreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPresetName.trim() || savingPreset) return;
    setSavingPreset(true);
    try {
      const saved = await savePreset(newPresetName.trim());
      if (saved) setNewPresetName('');
    } finally {
      setSavingPreset(false);
    }
  };

  const presets = (wallet.presets || []).slice(0, MAX_NEW_LOADOUT_PRESETS);

  return (
    <div className="space-y-5">
      {/* 5 Loadout Presets Manager */}
      <section className="card space-y-3.5 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-ink">
              <Bookmark className="h-4 w-4 text-accent-600" />
              Bộ Trang Bị Nhanh ({presets.length}/{MAX_NEW_LOADOUT_PRESETS} Preset)
            </h2>
            <p className="text-xs text-ink-muted">
              Lưu lại tối đa 5 cách phối đồ yêu thích (kết hợp tự do từ mọi Bộ Chủ Đề) để chuyển đổi trong 1 chạm.
            </p>
          </div>
          <button
            type="button"
            onClick={() => shuffleLoadout()}
            className="btn-secondary min-h-[40px] px-3 text-xs font-semibold"
          >
            <Shuffle className="h-3.5 w-3.5" /> Phối ngẫu nhiên
          </button>
        </div>

        <form onSubmit={(e) => void handleSaveNewPreset(e)} className="flex flex-wrap gap-2">
          <input
            type="text"
            maxLength={50}
            value={newPresetName}
            onChange={(e) => setNewPresetName(e.target.value)}
            placeholder="Đặt tên bộ trang bị hiện tại (VD: Ôn thi tập trung, Dạ tiệc Galaxy)..."
            className="input min-h-[42px] min-w-[200px] flex-1 text-xs"
          />
          <button
            type="submit"
            disabled={savingPreset || !newPresetName.trim() || presets.length >= MAX_NEW_LOADOUT_PRESETS}
            className="btn-accent min-h-[42px] px-4 text-xs font-bold disabled:opacity-50"
          >
            {savingPreset ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Lưu bộ hiện tại
          </button>
        </form>

        {presets.length > 0 ? (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {presets.map((p) => {
              const isRenaming = renamingId === p.id;
              return (
                <div
                  key={p.id}
                  className="flex flex-col justify-between gap-2.5 rounded-xl border border-line bg-surface-muted/40 p-3"
                >
                  {isRenaming ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        maxLength={50}
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        className="input min-h-[36px] flex-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (renameDraft.trim()) {
                            await renamePreset(p.id, renameDraft.trim());
                          }
                          setRenamingId(null);
                        }}
                        className="btn-accent min-h-[36px] px-2.5 text-xs"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingId(null)}
                        className="btn-secondary min-h-[36px] px-2 text-xs"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-bold text-ink">{p.name}</p>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(p.id);
                            setRenameDraft(p.name);
                          }}
                          aria-label="Đổi tên preset"
                          className="rounded-lg p-1.5 text-ink-muted hover:bg-surface hover:text-ink"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deletePreset(p.id)}
                          aria-label="Xóa preset"
                          className="rounded-lg p-1.5 text-ink-muted hover:bg-rose-500/10 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => void applyPreset(p.id)}
                    className="btn-accent min-h-[38px] w-full text-xs font-bold"
                  >
                    <Wand2 className="h-3.5 w-3.5" /> Mặc bộ này ngay
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-line p-4 text-center text-xs text-ink-muted">
            Chưa có bộ trang bị nhanh nào được lưu. Phối các món bên dưới rồi bấm "Lưu bộ hiện tại" nhé!
          </p>
        )}
      </section>

      {/* Mix-n-Match Wardrobe Slot Picker */}
      <section className="card space-y-4 p-4 sm:p-5">
        <div>
          <h2 className="flex items-center gap-2 text-base font-extrabold text-ink">
            <Layers className="h-4 w-4 text-fuchsia-600" />
            Tủ Đồ & Phối Đồ Tự Do (Hỗ trợ trang bị ở mọi Bậc 1 → 7)
          </h2>
          <p className="text-xs text-ink-muted">
            Chọn từng mảnh lẻ từ mọi Bộ Chủ Đề bạn sở hữu (VD: Nền phòng thi A + Đồng hồ B + Vệt con trỏ C + Khung đại diện D).
          </p>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {WARDROBE_SLOTS.map((slot) => (
            <button
              key={slot.id}
              type="button"
              onClick={() => setActiveSlot(slot.id)}
              className={`min-h-[42px] shrink-0 whitespace-nowrap rounded-xl border px-3.5 text-xs font-bold transition-colors ${
                activeSlot === slot.id
                  ? 'border-accent-600 bg-accent-600 text-white shadow-sm'
                  : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink'
              }`}
            >
              {slot.label}
            </button>
          ))}
        </div>

        {ownedSlotItems.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line p-8 text-center text-xs text-ink-muted">
            Bạn chưa sở hữu vật phẩm nào trong nhóm này. Ghé Cửa hàng hoặc Bộ Chủ Đề để mở khóa nhé!
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {ownedSlotItems.map((item) => {
              const equipped = isPieceEquipped(item);
              const tier = getItemTier(item.id);
              const tierMeta = getTierDisplayMetaV7(tier);
              const busy = busyExamId === item.id;

              return (
                <article
                  key={item.id}
                  className={`card relative flex flex-col justify-between p-3.5 transition-all ${
                    tier >= 2 ? tierMeta.cardClass : ''
                  } ${equipped ? 'ring-2 ring-status-success/80' : 'hover:border-line-strong'}`}
                >
                  <div className="relative z-10 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-bold text-ink-secondary">
                        {item.isExam
                          ? EXAM_SLOT_LABELS[item.examSlot || item.category] || 'Phòng thi'
                          : WARDROBE_SLOTS.find((s) => s.id === activeSlot)?.label}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${tierMeta.badgeClass}`}>
                        {tierMeta.name}
                      </span>
                    </div>

                    <CategoryPreviewRenderer
                      itemId={item.id}
                      name={item.name}
                      category={item.category}
                      rarity={item.rarity}
                      colors={item.colors}
                      tier={tier}
                      active
                      reduceMotion={false}
                      graphicsTier={4}
                      currentUserAvatarId={wallet.equipped.avatar}
                      currentUserCustomAvatarUrl={wallet.equipped.custom_avatar_url}
                    />

                    <h3 className="truncate text-sm font-bold text-ink">{item.name}</h3>
                  </div>

                  <div className="relative z-10 mt-3 flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleEquipPiece(item)}
                      className={`min-h-[42px] flex-1 rounded-xl px-3 text-xs font-bold transition-colors ${
                        equipped
                          ? 'border border-status-success/40 bg-status-success/10 text-status-success hover:bg-status-success/20'
                          : 'btn-accent'
                      }`}
                    >
                      {busy ? (
                        <Loader2 className="mx-auto h-4 w-4 animate-spin" />
                      ) : equipped ? (
                        item.isExam ? (
                          'Đang trang bị'
                        ) : (
                          'Đang dùng (Bấm để tháo)'
                        )
                      ) : (
                        'Trang bị ngay'
                      )}
                    </button>

                    {!item.isExam && tier < 7 && (
                      <button
                        type="button"
                        onClick={() =>
                          setUpgradeTarget({
                            id: item.id,
                            name: item.name,
                            tier,
                            colors: item.colors,
                          })
                        }
                        className="inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-xl border border-fuchsia-500/40 bg-fuchsia-500/10 px-2.5 text-xs font-bold text-fuchsia-700 hover:bg-fuchsia-500/20 dark:text-fuchsia-300"
                        title="Nâng cấp lên Bậc cao hơn (1→7)"
                      >
                        <ArrowUpCircle className="h-4 w-4" />
                        <span>B{tier + 1}</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <DirectUpgradeModal
        open={Boolean(upgradeTarget)}
        itemId={upgradeTarget?.id || ''}
        itemName={upgradeTarget?.name || ''}
        currentTier={upgradeTarget?.tier || 1}
        colors={upgradeTarget?.colors}
        onClose={() => setUpgradeTarget(null)}
        onSuccess={(res) => {
          setCinema({
            open: true,
            itemName: res.itemName,
            fromTier: res.fromTier,
            toTier: res.toTier,
            costMlc: res.costMlc,
            costMld: res.costMld,
            colors: res.colors,
          });
        }}
      />

      <UpgradeCinemaModal
        open={cinema.open}
        itemName={cinema.itemName}
        fromTier={cinema.fromTier}
        toTier={cinema.toTier}
        costMlc={cinema.costMlc}
        costMld={cinema.costMld}
        colors={cinema.colors}
        onClose={() => setCinema((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
};

export default ProfileWardrobePanel;
