import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Coins,
  Eye,
  Gem,
  Layers,
  Loader2,
  Music2,
  Package,
  Radio,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { V6_THEME_COMBO_PACKS, type ThemeComboPack } from '@/catalog/v6CatalogData';
import { V7_SHOP_BUNDLES } from '@/catalog/v7CatalogData';
import { getRarityMeta } from '@/catalog/types';
import {
  buyShopBundleV7,
  fetchShopBundlesV7,
  type ShopBundleV7,
} from '@/lib/apiV7ShopSocial';
import { equipExamShopItem } from '@/lib/api';
import { useAudioOptional } from '@/contexts/AudioContext';
import { useAuth } from '@/contexts/AuthContext';
import { useEconomy } from '@/contexts/EconomyContext';
import { useGraphics } from '@/contexts/GraphicsContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useToast } from '@/contexts/ToastContext';
import { CategoryPreviewRenderer } from '@/effects/CategoryPreviewRenderer';
import { ProceduralVfxBackdrop } from '@/effects/ProceduralVfxEngine';
import { dispatchTaskEffect } from '@/effects/canvasEngine';
import { playSfx } from '@/effects/soundEngine';
import {
  applyShopComboV6,
  fetchShopCombosV6,
  purchaseShopComboV6,
} from '@/lib/apiV6Shop';
import { formatNumber } from '@/lib/format';
import type { ComboPurchaseReceipt, ComboReceiptPiece } from '@/types/v8';

const ComboFullScreenPreviewModal: React.FC<{
  combo: ThemeComboPack | null;
  ownedCount: number;
  allOwned: boolean;
  busyPurchase: boolean;
  busyApply: boolean;
  onClose: () => void;
  onPurchase: (combo: ThemeComboPack) => void;
  onApply: (combo: ThemeComboPack) => void;
}> = ({
  combo,
  ownedCount,
  allOwned,
  busyPurchase,
  busyApply,
  onClose,
  onPurchase,
  onApply,
}) => {
  const { user } = useAuth();
  const { wallet } = useEconomy();
  const { tier: graphicsTier } = useGraphics();
  const { effectiveReducedMotion } = useTheme();
  const audio = useAudioOptional();
  const [beatDemoOn, setBeatDemoOn] = useState(true);

  useEffect(() => {
    if (!combo) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [combo, onClose]);

  if (!combo || typeof document === 'undefined') return null;
  const rarityMeta = getRarityMeta(combo.rarity);
  const bgmRef = combo.items.find((i) => i.slot === 'bgm_pack');
  const frameRef = combo.items.find((i) => i.slot === 'avatar_frame');
  const titleRef = combo.items.find((i) => i.slot === 'title');
  const bubbleRef = combo.items.find((i) => i.slot === 'chat_bubble');

  return createPortal(
    <div
      className="no-print fixed inset-0 z-[95] flex items-center justify-center bg-zinc-950/80 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Xem trước trọn bộ ${combo.name}`}
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-surface text-ink shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Live Panoramic Stage */}
        <div className="relative h-64 w-full shrink-0 overflow-hidden sm:h-72">
          <ProceduralVfxBackdrop
            itemId={combo.id}
            name={combo.name}
            category="backgrounds"
            colors={combo.colors}
            preset={combo.vfx_preset}
            rarity={combo.rarity}
            tier={4}
            active={!effectiveReducedMotion}
            reduceMotion={effectiveReducedMotion}
            graphicsTier={graphicsTier}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/35" />

          {/* Header Controls */}
          <div className="absolute inset-x-4 top-4 flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                  combo.rarity === 'supreme'
                    ? 'ml-rarity-badge-sss'
                    : combo.rarity === 'limited'
                    ? 'ml-rarity-badge-limited'
                    : ''
                }`}
                style={
                  combo.rarity === 'supreme' || combo.rarity === 'limited'
                    ? undefined
                    : { backgroundColor: rarityMeta.bgTint, color: '#FFFFFF' }
                }
              >
                {rarityMeta.label}
              </span>
              <span className="rounded-full bg-emerald-500/90 px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow">
                Tiết kiệm {combo.discount_percent}%
              </span>
              {combo.beat_sync_ready && (
                <button
                  type="button"
                  onClick={() => {
                    setBeatDemoOn((v) => !v);
                    if (bgmRef) audio?.playBgm(bgmRef.itemId);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-cyan-500/85 px-2.5 py-0.5 text-[11px] font-bold text-slate-950 shadow"
                >
                  <Radio className="h-3 w-3" />
                  {beatDemoOn ? 'Đồng bộ nhịp nhạc: Bật' : 'Đồng bộ nhịp nhạc: Tắt'}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng xem trước"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Live Simulated Profile + Chat Bubble Showcase */}
          <div className="absolute inset-x-4 bottom-4 grid grid-cols-1 items-end gap-4 sm:grid-cols-[auto_1fr_auto]">
            <div className="flex items-center gap-3">
              <div className="h-24 w-24 shrink-0 overflow-hidden rounded-full">
                <CategoryPreviewRenderer
                  itemId={frameRef?.itemId || combo.id}
                  name={frameRef?.itemName || combo.name}
                  category="avatar_frames"
                  rarity={combo.rarity}
                  colors={combo.colors}
                  vfxPreset={combo.vfx_preset}
                  tier={4}
                  active={!effectiveReducedMotion && beatDemoOn}
                  reduceMotion={effectiveReducedMotion}
                  graphicsTier={graphicsTier}
                  currentUserAvatarId={wallet.equipped.avatar}
                  currentUserCustomAvatarUrl={wallet.equipped.custom_avatar_url}
                  currentUserDisplayName={user?.full_name || user?.username}
                  className="h-24 border-0 bg-transparent"
                />
              </div>
              <div className="min-w-0 text-white">
                <h2 className="truncate text-xl font-extrabold drop-shadow">{combo.name}</h2>
                <p className="mt-0.5 text-xs text-white/85">{combo.tagline}</p>
                {titleRef && (
                  <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-amber-300/60 bg-black/55 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
                    <Sparkles className="h-3 w-3" />
                    {titleRef.itemName}
                  </span>
                )}
              </div>
            </div>

            {bubbleRef && (
              <div className="hidden justify-end sm:flex">
                <div
                  className="max-w-[260px] rounded-2xl rounded-br-sm border-2 px-3.5 py-2 text-xs font-semibold text-white shadow-lg"
                  style={{
                    background: `linear-gradient(135deg, ${combo.colors[0]}, ${combo.colors[1]})`,
                    borderColor: combo.colors[2],
                  }}
                >
                  Đang dùng trọn bộ {combo.name} — học tập cực cuốn! ✨
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Included Items Grid */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-ink">
                Trọn bộ {combo.items.length} món đồng bộ ({ownedCount}/{combo.items.length} đã sở hữu)
              </h3>
              <p className="text-xs text-ink-muted">{combo.description}</p>
            </div>
            {bgmRef && (
              <button
                type="button"
                onClick={() => audio?.playBgm(bgmRef.itemId)}
                className="btn-secondary min-h-[38px] px-3 text-xs font-semibold"
              >
                <Music2 className="h-4 w-4 text-accent-600" />
                Nghe thử nhạc bộ
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {combo.items.map((ref) => (
              <div
                key={`${combo.id}_${ref.slot}_${ref.itemId}`}
                className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-muted/40 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                    {ref.slotLabel}
                  </span>
                  <p className="truncate text-xs font-bold text-ink">{ref.itemName}</p>
                </div>
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: combo.colors[1] }}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Sticky Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-muted/35 px-5 py-3.5">
          <div className="flex items-baseline gap-2">
            <span className="text-base font-extrabold text-ink tabular-nums">
              {formatNumber(combo.price_mlc)} MLC
              {combo.price_mld > 0 ? ` + ${formatNumber(combo.price_mld)} MLD` : ''}
            </span>
            {combo.original_price_mlc > combo.price_mlc && (
              <span className="text-xs text-ink-muted line-through tabular-nums">
                {formatNumber(combo.original_price_mlc)} MLC
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {allOwned ? (
              <button
                type="button"
                disabled={busyApply}
                onClick={() => onApply(combo)}
                className="btn-accent min-h-[44px] px-5 text-xs font-bold"
              >
                {busyApply ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Wand2 className="h-4 w-4" />
                )}
                Áp dụng cả bộ (1-Click)
              </button>
            ) : (
              <>
                {ownedCount > 0 && (
                  <button
                    type="button"
                    disabled={busyApply}
                    onClick={() => onApply(combo)}
                    className="btn-secondary min-h-[44px] px-4 text-xs font-semibold"
                  >
                    Áp dụng {ownedCount} món đang có
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyPurchase}
                  onClick={() => onPurchase(combo)}
                  className="btn-accent min-h-[44px] px-5 text-xs font-bold"
                >
                  {busyPurchase ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : combo.price_mld > 0 ? (
                    <Gem className="h-4 w-4" />
                  ) : (
                    <Coins className="h-4 w-4" />
                  )}
                  Mua trọn bộ · Tiết kiệm {combo.discount_percent}%
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export const ComboPacksPanel: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const {
    wallet,
    isOwned,
    applyWalletReconciliation,
    refreshWallet,
    equipItem,
    equipV3Slot,
  } = useEconomy();
  const { tier: graphicsTier } = useGraphics();
  const { effectiveReducedMotion } = useTheme();
  const audio = useAudioOptional();
  const toast = useToast();

  const [combos, setCombos] = useState<ThemeComboPack[]>(V6_THEME_COMBO_PACKS);
  const [v7Bundles, setV7Bundles] = useState<ShopBundleV7[]>(V7_SHOP_BUNDLES);
  const [loading, setLoading] = useState(false);
  const [previewCombo, setPreviewCombo] = useState<ThemeComboPack | null>(null);
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [receiptModal, setReceiptModal] = useState<{
    receipt: ComboPurchaseReceipt;
    onEquipAll: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    void Promise.allSettled([fetchShopCombosV6(), fetchShopBundlesV7()])
      .then(([combosRes, bundlesRes]) => {
        if (!alive) return;
        if (combosRes.status === 'fulfilled' && combosRes.value.length > 0) {
          setCombos(combosRes.value);
        }
        if (bundlesRes.status === 'fulfilled' && bundlesRes.value.length > 0) {
          setV7Bundles(bundlesRes.value);
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const computeBundleDynamicPrice = (bundle: ShopBundleV7) => {
    const ownedPieces = bundle.pieces.filter((p) => p.owned || isOwned(p.item_id));
    const ownedCount = ownedPieces.length;
    const allOwned = ownedCount >= bundle.pieces.length && bundle.pieces.length > 0;
    const deductionRatio = bundle.pieces.length > 0 ? ownedCount / bundle.pieces.length : 0;
    const deductedMlc =
      typeof bundle.owned_deduction_mlc === 'number'
        ? bundle.owned_deduction_mlc
        : Math.round(bundle.price_mlc * deductionRatio);
    const finalMlc = allOwned
      ? 0
      : typeof bundle.final_price_mlc === 'number'
      ? bundle.final_price_mlc
      : Math.max(0, bundle.price_mlc - deductedMlc);
    const finalMld = allOwned
      ? 0
      : typeof bundle.final_price_mld === 'number'
      ? bundle.final_price_mld
      : Math.max(0, Math.round(bundle.price_mld * (1 - deductionRatio)));
    return { ownedCount, allOwned, deductedMlc, finalMlc, finalMld };
  };

  const handleBuyV7Bundle = async (bundle: ShopBundleV7) => {
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để mua Bộ Chủ Đề.');
      return;
    }
    const pricing = computeBundleDynamicPrice(bundle);
    const userMld = wallet.mld_balance ?? wallet.mlg_balance ?? 0;
    if (wallet.balance < pricing.finalMlc) {
      toast.warning(
        `Cần thêm ${formatNumber(pricing.finalMlc - wallet.balance)} MLC để sở hữu "${bundle.name}".`
      );
      return;
    }
    if (pricing.finalMld > userMld) {
      toast.warning(`Cần ${pricing.finalMld} MLD (hiện có ${userMld} MLD) để sở hữu "${bundle.name}".`);
      return;
    }
    setBuyingId(bundle.id);
    try {
      const preOwnedSet = new Set(
        bundle.pieces.filter((p) => p.owned || isOwned(p.item_id)).map((p) => p.item_id),
      );
      const res = await buyShopBundleV7(bundle.id);
      applyWalletReconciliation({
        ...res,
        inventoryDelta: [
          ...(res.inventoryDelta || []),
          ...(res.granted_items || []),
          ...bundle.pieces.map((p) => p.item_id),
        ],
      });
      playSfx(pricing.finalMld > 0 ? 'purchase_mld' : 'purchase_mlc');
      dispatchTaskEffect();

      const fallbackPieces: ComboReceiptPiece[] = bundle.pieces.map((p) => {
        const wasOwned = preOwnedSet.has(p.item_id);
        return {
          item_id: p.item_id,
          name: p.name,
          category: p.slot_label || p.category,
          already_owned: wasOwned,
          refund_mlc: wasOwned ? Math.round(p.individual_mlc * 0.3) : 0,
          refund_mld: wasOwned ? Math.round((p.individual_mld ?? 0) * 0.3) : 0,
        };
      });
      const builtReceipt: ComboPurchaseReceipt = res.receipt ?? {
        combo_id: bundle.id,
        combo_name: bundle.name,
        granted_items: fallbackPieces.filter((p) => !p.already_owned),
        already_owned_items: fallbackPieces.filter((p) => p.already_owned),
        refund_mlc: pricing.deductedMlc,
        refund_mld: Math.max(0, bundle.price_mld - pricing.finalMld),
        final_charged_mlc: res.cost_mlc ?? res.price_paid_mlc ?? pricing.finalMlc,
        final_charged_mld: res.cost_mld ?? res.price_paid_mld ?? pricing.finalMld,
      };
      setReceiptModal({
        receipt: builtReceipt,
        onEquipAll: () => handleApplyV7Bundle(bundle),
      });
      toast.success(`Đã sở hữu trọn bộ "${bundle.name}"!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể mua bộ chủ đề lúc này.');
    } finally {
      setBuyingId(null);
    }
  };

  const handleApplyV7Bundle = async (bundle: ShopBundleV7) => {
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để áp dụng Bộ Chủ Đề.');
      return;
    }
    setApplyingId(bundle.id);
    try {
      for (const piece of bundle.pieces) {
        if (!isOwned(piece.item_id)) continue;
        if (
          piece.category === 'exam_theme' ||
          piece.category === 'answer_effect' ||
          piece.category === 'transition_effect' ||
          piece.category === 'timer_skin' ||
          piece.category === 'celebration_effect'
        ) {
          await equipExamShopItem(piece.item_id, piece.category).catch(() => {});
        } else if (piece.slot === 'avatar_frame') {
          equipItem('avatar_frames', piece.item_id);
        } else if (piece.slot === 'cursor_trail') {
          equipItem('cursor_trails', piece.item_id);
        } else if (piece.slot === 'background') {
          equipItem('backgrounds', piece.item_id);
        } else if (piece.slot === 'title') {
          equipItem('titles', piece.item_id);
        }
      }
      await refreshWallet();
      playSfx('upgrade_t4');
      dispatchTaskEffect();
      toast.success(`Đã trang bị đồng bộ "${bundle.name}"!`);
    } finally {
      setApplyingId(null);
    }
  };

  const countOwnedInCombo = (combo: ThemeComboPack): number =>
    combo.item_ids.filter((id) => isOwned(id)).length;

  const handlePurchaseCombo = async (combo: ThemeComboPack) => {
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để mua Gói Combo Giao diện.');
      return;
    }
    const userMld = wallet.mld_balance ?? wallet.mlg_balance ?? 0;
    if (wallet.balance < combo.price_mlc) {
      toast.warning(
        `Bạn cần thêm ${formatNumber(combo.price_mlc - wallet.balance)} MLC để sở hữu gói "${combo.name}".`
      );
      return;
    }
    if (combo.price_mld > userMld) {
      toast.warning(`Gói "${combo.name}" cần ${combo.price_mld} MLD (hiện có ${userMld} MLD).`);
      return;
    }
    setBuyingId(combo.id);
    try {
      const preOwnedSet = new Set(combo.items.filter((it) => isOwned(it.itemId)).map((it) => it.itemId));
      const res = await purchaseShopComboV6(combo.id);
      applyWalletReconciliation({
        wallet: res.wallet,
        balance: res.balance,
        mld_balance: res.mld_balance,
        owned_items: res.owned_items,
        inventoryDelta: [...(res.inventoryDelta || []), ...(res.granted_items || []), ...combo.item_ids],
        equipped: res.equipped,
        cosmetic_tiers: res.cosmetic_tiers,
      });
      playSfx(combo.price_mld > 0 ? 'purchase_mld' : 'purchase_mlc');
      dispatchTaskEffect();

      const perPieceMlc = combo.items.length > 0 ? Math.round(combo.price_mlc / combo.items.length) : 0;
      const pieces: ComboReceiptPiece[] = combo.items.map((it) => {
        const wasOwned = preOwnedSet.has(it.itemId);
        return {
          item_id: it.itemId,
          name: it.itemName,
          category: it.slotLabel,
          already_owned: wasOwned,
          refund_mlc: wasOwned ? perPieceMlc : 0,
          refund_mld: 0,
        };
      });
      const builtReceipt: ComboPurchaseReceipt = res.receipt ?? {
        combo_id: combo.id,
        combo_name: combo.name,
        granted_items: pieces.filter((p) => !p.already_owned),
        already_owned_items: pieces.filter((p) => p.already_owned),
        refund_mlc: pieces.reduce((acc, p) => acc + p.refund_mlc, 0),
        refund_mld: 0,
        final_charged_mlc: res.cost_mlc ?? res.price_paid_mlc ?? combo.price_mlc,
        final_charged_mld: res.cost_mld ?? res.price_paid_mld ?? combo.price_mld,
      };
      setPreviewCombo(null);
      setReceiptModal({
        receipt: builtReceipt,
        onEquipAll: () => handleApplyCombo(combo),
      });
      toast.success(`Đã mở khóa trọn bộ "${combo.name}"!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể mua gói combo lúc này.');
    } finally {
      setBuyingId(null);
    }
  };

  const handleApplyCombo = async (combo: ThemeComboPack) => {
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để áp dụng trọn bộ giao diện.');
      return;
    }
    setApplyingId(combo.id);
    try {
      const res = await applyShopComboV6(combo.id);
      applyWalletReconciliation({
        wallet: res.wallet,
        equipped: res.equipped,
      });
      const bgmRef = combo.items.find((i) => i.slot === 'bgm_pack');
      if (bgmRef) audio?.playBgm(bgmRef.itemId);
      playSfx('upgrade_t4');
      dispatchTaskEffect();
      toast.success(`Đã áp dụng trọn bộ "${combo.name}" thành công!`);
      setPreviewCombo(null);
    } catch {
      // Fallback: apply owned slots locally without wiping unrelated slots
      for (const item of combo.items) {
        if (!isOwned(item.itemId)) continue;
        if (item.slot === 'theme') equipItem('themes', item.itemId);
        else if (item.slot === 'background') equipItem('backgrounds', item.itemId);
        else if (item.slot === 'avatar_frame') equipItem('avatar_frames', item.itemId);
        else if (item.slot === 'title') equipItem('titles', item.itemId);
        else if (item.slot === 'banner') equipV3Slot('banner', item.itemId);
        else if (item.slot === 'chat_bubble') equipV3Slot('chat_bubble', item.itemId);
        else if (item.slot === 'bgm_pack') {
          equipV3Slot('bgm_pack', item.itemId);
          audio?.playBgm(item.itemId);
        }
      }
      void refreshWallet();
      toast.success(`Đã áp dụng các vật phẩm đã sở hữu trong bộ "${combo.name}".`);
      setPreviewCombo(null);
    } finally {
      setApplyingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* v7 Bundle-First Section: Exam Room & Full Theme Bundles with Auto Owned-Item Deduction */}
      <section className="space-y-3.5">
        <div className="card flex flex-wrap items-center justify-between gap-3 border-fuchsia-500/35 bg-gradient-to-r from-indigo-500/10 via-fuchsia-500/10 to-sky-500/10 p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-fuchsia-500/15 text-fuchsia-600 dark:text-fuchsia-300">
              <Sparkles className="h-6 w-6" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-ink">
                Bộ Chủ Đề Phòng Thi & Toàn Diện · Tự động trừ giá món đã có
              </h2>
              <p className="text-xs text-ink-muted">
                Mua gộp trọn bộ tiết kiệm 30% và phối lẻ từng món bất kỳ lúc nào trong Tủ đồ Hồ sơ.
              </p>
            </div>
          </div>
          {loading && (
            <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Đang đồng bộ...
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {v7Bundles.map((bundle) => {
            const rarityMeta = getRarityMeta(bundle.rarity);
            const pricing = computeBundleDynamicPrice(bundle);
            const busyPurchase = buyingId === bundle.id;
            const busyApply = applyingId === bundle.id;

            return (
              <article
                key={bundle.id}
                className="card flex flex-col justify-between overflow-hidden p-0 transition-all hover:border-line-strong"
                style={{ borderColor: rarityMeta.borderColor }}
              >
                <div
                  className="relative p-4 text-white"
                  style={{
                    background: `linear-gradient(135deg, ${bundle.colors[0]}, ${bundle.colors[1]}, ${bundle.colors[2]})`,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-black/35 px-2.5 py-0.5 text-[10px] font-extrabold">
                      {rarityMeta.label}
                    </span>
                    <div className="flex items-center gap-1">
                      {bundle.featured_badge && (
                        <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold text-slate-950">
                          {bundle.featured_badge}
                        </span>
                      )}
                      <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                        -{bundle.discount_percent}%
                      </span>
                    </div>
                  </div>
                  <h3 className="mt-2.5 text-base font-extrabold drop-shadow">{bundle.name}</h3>
                  <p className="mt-0.5 text-xs text-white/85">{bundle.tagline}</p>
                </div>

                <div className="flex flex-1 flex-col justify-between space-y-3 p-4">
                  <div className="space-y-2.5">
                    <p className="text-xs leading-relaxed text-ink-muted">{bundle.description}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {bundle.pieces.map((p) => {
                        const ownedPiece = p.owned || isOwned(p.item_id);
                        return (
                          <span
                            key={p.item_id}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-semibold ${
                              ownedPiece
                                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : 'border-line bg-surface-muted/60 text-ink-secondary'
                            }`}
                          >
                            {ownedPiece ? (
                              <Check className="h-3 w-3" />
                            ) : (
                              <Layers className="h-3 w-3 text-accent-500" />
                            )}
                            {p.slot_label}: {p.name}
                          </span>
                        );
                      })}
                    </div>
                    {pricing.ownedCount > 0 && !pricing.allOwned && (
                      <p className="rounded-lg bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        Đã sở hữu {pricing.ownedCount}/{bundle.pieces.length} món · Giảm trừ thêm{' '}
                        {formatNumber(pricing.deductedMlc)} MLC!
                      </p>
                    )}
                  </div>

                  <div className="space-y-2 border-t border-line pt-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-sm font-extrabold">
                        {pricing.allOwned ? (
                          <span className="text-emerald-600 dark:text-emerald-400">
                            Đã sở hữu đủ bộ
                          </span>
                        ) : (
                          <>
                            {pricing.finalMlc > 0 && (
                              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                                <Coins className="h-4 w-4" />
                                {formatNumber(pricing.finalMlc)} MLC
                              </span>
                            )}
                            {pricing.finalMld > 0 && (
                              <span className="inline-flex items-center gap-1 text-sky-600 dark:text-cyan-400">
                                <Gem className="h-4 w-4" />
                                {formatNumber(pricing.finalMld)} MLD
                              </span>
                            )}
                          </>
                        )}
                      </div>
                      {!pricing.allOwned && bundle.original_price_mlc > pricing.finalMlc && (
                        <span className="font-mono text-xs text-ink-muted line-through">
                          {formatNumber(bundle.original_price_mlc)} MLC
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {pricing.allOwned ? (
                        <button
                          type="button"
                          disabled={busyApply}
                          onClick={() => void handleApplyV7Bundle(bundle)}
                          className="btn-accent min-h-[42px] w-full text-xs font-bold"
                        >
                          {busyApply ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Wand2 className="h-4 w-4" />
                          )}
                          Áp dụng trọn bộ ngay
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={busyPurchase}
                            onClick={() => void handleBuyV7Bundle(bundle)}
                            className="btn-accent min-h-[42px] flex-1 text-xs font-bold"
                          >
                            {busyPurchase ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Package className="h-4 w-4" />
                            )}
                            Mua trọn bộ
                          </button>
                          {pricing.ownedCount > 0 && (
                            <button
                              type="button"
                              disabled={busyApply}
                              onClick={() => void handleApplyV7Bundle(bundle)}
                              className="btn-secondary min-h-[42px] px-3 text-xs font-semibold"
                            >
                              Dùng món đã có
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <div className="card flex flex-wrap items-center justify-between gap-3 border-accent-500/35 bg-gradient-to-r from-indigo-500/10 via-fuchsia-500/10 to-cyan-500/10 p-4">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent-600/15 text-accent-600">
            <Package className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-base font-extrabold text-ink">
              {combos.length} Gói Combo Giao Diện Tuyển Chọn · Tiết kiệm đến 35%
            </h2>
            <p className="text-xs text-ink-muted">
              Đồng bộ Nền động, Khung đại diện, Ảnh bìa, Danh hiệu, Khung chat & Nhạc nền trong 1 lần bấm.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {combos.map((combo) => {
          const rarityMeta = getRarityMeta(combo.rarity);
          const ownedCount = countOwnedInCombo(combo);
          const allOwned = ownedCount >= combo.item_ids.length && combo.item_ids.length > 0;
          const busyPurchase = buyingId === combo.id;
          const busyApply = applyingId === combo.id;
          const isSupreme = combo.rarity === 'supreme';

          return (
            <article
              key={combo.id}
              onMouseEnter={() => playSfx('hover')}
              className={`card ml-virtual-card flex flex-col justify-between overflow-hidden p-0 transition-all hover:border-line-strong ${
                isSupreme ? 'ml-rarity-card-supreme' : ''
              }`}
              style={{ borderColor: rarityMeta.borderColor }}
            >
              {/* Layered Combo Visual Banner */}
              <div className="relative h-36 w-full overflow-hidden">
                <ProceduralVfxBackdrop
                  itemId={combo.id}
                  name={combo.name}
                  category="backgrounds"
                  colors={combo.colors}
                  preset={combo.vfx_preset}
                  rarity={combo.rarity}
                  tier={isSupreme ? 4 : 3}
                  active={!effectiveReducedMotion}
                  reduceMotion={effectiveReducedMotion}
                  graphicsTier={graphicsTier}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />

                <div className="absolute inset-x-3 top-2.5 flex items-center justify-between gap-1.5">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      isSupreme ? 'ml-rarity-badge-sss' : ''
                    }`}
                    style={
                      isSupreme
                        ? undefined
                        : { backgroundColor: 'rgba(0,0,0,0.65)', color: rarityMeta.color }
                    }
                  >
                    {rarityMeta.label}
                  </span>
                  <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-extrabold text-white shadow">
                    -{combo.discount_percent}%
                  </span>
                </div>

                <div className="absolute inset-x-3 bottom-2.5 flex items-end justify-between gap-2 text-white">
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-extrabold drop-shadow">{combo.name}</h3>
                    <p className="truncate text-[11px] text-white/80">{combo.tagline}</p>
                  </div>
                  {combo.beat_sync_ready && (
                    <span className="shrink-0 rounded-full bg-cyan-500/25 px-2 py-0.5 text-[10px] font-bold text-cyan-200 ring-1 ring-cyan-400/50">
                      Nhịp nhạc
                    </span>
                  )}
                </div>
              </div>

              {/* Body */}
              <div className="flex flex-1 flex-col justify-between space-y-3 p-4">
                <div className="space-y-2">
                  <p className="line-clamp-2 text-xs leading-relaxed text-ink-muted">
                    {combo.description}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {combo.items.slice(0, 6).map((ref) => (
                      <span
                        key={ref.itemId}
                        className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-muted/60 px-2 py-0.5 text-[10px] font-semibold text-ink-secondary"
                      >
                        <Layers className="h-2.5 w-2.5 text-accent-500" />
                        {ref.slotLabel}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-ink-muted">
                      Sở hữu: <strong className="text-ink">{ownedCount}/{combo.items.length}</strong> món
                    </span>
                    <div className="flex items-baseline gap-1.5">
                      {combo.original_price_mlc > combo.price_mlc && (
                        <span className="text-[11px] text-ink-muted line-through tabular-nums">
                          {formatNumber(combo.original_price_mlc)}
                        </span>
                      )}
                      <span className="font-mono font-extrabold text-ink tabular-nums">
                        {formatNumber(combo.price_mlc)} MLC
                        {combo.price_mld > 0 ? ` + ${formatNumber(combo.price_mld)} MLD` : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewCombo(combo)}
                      className="btn-secondary min-h-[40px] shrink-0 px-3 text-xs font-semibold"
                    >
                      <Eye className="h-3.5 w-3.5 text-accent-600" />
                      Xem toàn bộ
                    </button>

                    {allOwned ? (
                      <button
                        type="button"
                        disabled={busyApply}
                        onClick={() => void handleApplyCombo(combo)}
                        className="btn-accent min-h-[40px] flex-1 px-3 text-xs font-bold"
                      >
                        {busyApply ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        Áp dụng cả bộ (1-Click)
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyPurchase}
                        onClick={() => void handlePurchaseCombo(combo)}
                        className="btn-accent min-h-[40px] flex-1 px-3 text-xs font-bold"
                      >
                        {busyPurchase ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : combo.price_mld > 0 ? (
                          <Gem className="h-3.5 w-3.5" />
                        ) : (
                          <Coins className="h-3.5 w-3.5" />
                        )}
                        Mua trọn bộ
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <ComboFullScreenPreviewModal
        combo={previewCombo}
        ownedCount={previewCombo ? countOwnedInCombo(previewCombo) : 0}
        allOwned={
          previewCombo
            ? countOwnedInCombo(previewCombo) >= previewCombo.item_ids.length
            : false
        }
        busyPurchase={Boolean(previewCombo && buyingId === previewCombo.id)}
        busyApply={Boolean(previewCombo && applyingId === previewCombo.id)}
        onClose={() => setPreviewCombo(null)}
        onPurchase={(c) => void handlePurchaseCombo(c)}
        onApply={(c) => void handleApplyCombo(c)}
      />

      {/* Biên nhận Gói Combo (Atomic Receipt Modal) */}
      {receiptModal && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="no-print fixed inset-0 z-[96] flex items-center justify-center bg-zinc-950/75 p-4 backdrop-blur-sm"
              role="dialog"
              aria-modal="true"
              aria-label={`Biên nhận Gói Combo ${receiptModal.receipt.combo_name}`}
              onClick={() => setReceiptModal(null)}
            >
              <div
                className="w-full max-w-lg overflow-hidden rounded-3xl border border-emerald-500/40 bg-surface text-ink shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-line bg-emerald-500/10 px-5 py-4">
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                      <Check className="h-3 w-3" /> Biên nhận Gói Combo
                    </span>
                    <h3 className="mt-1 truncate text-base font-extrabold text-ink">
                      {receiptModal.receipt.combo_name}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReceiptModal(null)}
                    aria-label="Đóng biên nhận"
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted hover:text-ink"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="max-h-[65vh] space-y-4 overflow-y-auto p-5 text-xs">
                  <div className="space-y-2">
                    <p className="font-bold text-ink">
                      Vật phẩm vừa mở khóa ({receiptModal.receipt.granted_items.length})
                    </p>
                    <div className="space-y-1.5">
                      {receiptModal.receipt.granted_items.map((piece) => (
                        <div
                          key={piece.item_id}
                          className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-bold text-ink">{piece.name}</p>
                            <p className="text-[11px] text-ink-muted">{piece.category}</p>
                          </div>
                          <span className="shrink-0 rounded-full bg-emerald-600/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            Mới nhận
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {receiptModal.receipt.already_owned_items.length > 0 ? (
                    <div className="space-y-2 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3">
                      <p className="font-bold text-amber-800 dark:text-amber-200">
                        Vật phẩm đã sở hữu trước đó ({receiptModal.receipt.already_owned_items.length}) — Hoàn / Giảm trừ minh bạch
                      </p>
                      <ul className="space-y-1 text-[11px] text-ink-secondary">
                        {receiptModal.receipt.already_owned_items.map((piece) => (
                          <li key={piece.item_id} className="flex items-center justify-between gap-2">
                            <span className="truncate">{piece.name}</span>
                            {Number(piece.refund_mlc) > 0 || Number(piece.refund_mld) > 0 ? (
                              <span className="shrink-0 font-mono font-bold text-amber-700 dark:text-amber-300">
                                {Number(piece.refund_mlc) > 0 ? `+${formatNumber(piece.refund_mlc)} MLC` : ''}
                                {Number(piece.refund_mlc) > 0 && Number(piece.refund_mld) > 0 ? ' · ' : ''}
                                {Number(piece.refund_mld) > 0 ? `+${formatNumber(piece.refund_mld)} MLD` : ''}
                              </span>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  <div className="space-y-1.5 rounded-2xl border border-line bg-surface-muted/40 p-3 font-mono text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-sans text-ink-muted">Thực thanh toán</span>
                      <span className="font-extrabold text-ink">
                        {formatNumber(receiptModal.receipt.final_charged_mlc)} MLC
                        {Number(receiptModal.receipt.final_charged_mld) > 0
                          ? ` + ${formatNumber(receiptModal.receipt.final_charged_mld)} MLD`
                          : ''}
                      </span>
                    </div>
                    {Number(receiptModal.receipt.refund_mlc) > 0 ||
                    Number(receiptModal.receipt.refund_mld) > 0 ? (
                      <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-300">
                        <span className="font-sans font-semibold">Hoàn / Giảm trừ trùng món</span>
                        <span className="font-bold">
                          {Number(receiptModal.receipt.refund_mlc) > 0
                            ? `${formatNumber(receiptModal.receipt.refund_mlc)} MLC`
                            : ''}
                          {Number(receiptModal.receipt.refund_mlc) > 0 &&
                          Number(receiptModal.receipt.refund_mld) > 0
                            ? ' + '
                            : ''}
                          {Number(receiptModal.receipt.refund_mld) > 0
                            ? `${formatNumber(receiptModal.receipt.refund_mld)} MLD`
                            : ''}
                        </span>
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-line bg-surface-muted/35 px-5 py-3.5">
                  <button
                    type="button"
                    onClick={() => setReceiptModal(null)}
                    className="btn-secondary min-h-[42px] px-4 text-xs font-semibold"
                  >
                    Để sau
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(applyingId)}
                    onClick={() => {
                      const action = receiptModal.onEquipAll;
                      void action().finally(() => setReceiptModal(null));
                    }}
                    className="btn-accent min-h-[42px] px-5 text-xs font-bold"
                  >
                    {applyingId ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Wand2 className="h-4 w-4" />
                    )}
                    Trang bị ngay cả bộ
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
};

export default ComboPacksPanel;
