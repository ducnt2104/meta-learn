import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpCircle,
  CheckCircle2,
  Coins,
  Crown,
  Gem,
  Loader2,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { TIER_VISUAL_UNLOCKS_VI } from '@/catalog/curatedV8Catalog';
import { useAuth } from '@/contexts/AuthContext';
import { useEconomy } from '@/contexts/EconomyContext';
import { useToast } from '@/contexts/ToastContext';
import { CategoryPreviewRenderer } from '@/effects/CategoryPreviewRenderer';
import { UserAvatarWithFrame } from '@/effects/AvatarRenderer';
import {
  getTierBadgeClasses,
  getTierFeatureBulletsVi,
  getTierMotifLabelVi,
  resolveTierVisualSpec,
  resolveTranscendentMotif,
} from '@/effects/tierEvolutionEngine';
import {
  computeCumulativeUpgradeCostV7,
  getTierDisplayMetaV7,
  V7_MAX_TIER,
} from '@/lib/apiV7ShopSocial';
import { formatNumber } from '@/lib/format';
import { shopBatchCostWasm } from '@/lib/wasm';

function inferUpgradeCategory(itemId: string, explicitCategory?: string): string {
  if (explicitCategory && explicitCategory.trim()) return explicitCategory.trim();
  const low = (itemId || '').toLowerCase();
  if (low.includes('frame') || low.includes('_frm_')) return 'avatar_frames';
  if (low.includes('title') || low.includes('_ttl_')) return 'titles';
  if (low.includes('badge') || low.includes('_bdg_')) return 'badges';
  if (low.includes('banner') || low.includes('_bnr_') || low.startsWith('ban_')) return 'banners';
  if (low.includes('bubble') || low.includes('_bbl_') || low.startsWith('bub_')) return 'chat_bubbles';
  if (low.includes('pet_')) return 'pets';
  return 'backgrounds';
}

export interface DirectUpgradeModalProps {
  open: boolean;
  itemId: string;
  itemName: string;
  category?: string;
  currentTier: number;
  colors?: [string, string, string];
  onClose: () => void;
  onSuccess: (result: {
    itemId: string;
    itemName: string;
    fromTier: number;
    toTier: number;
    costMlc: number;
    costMld: number;
    colors?: [string, string, string];
  }) => void;
}

export const DirectUpgradeModal: React.FC<DirectUpgradeModalProps> = ({
  open,
  itemId,
  itemName,
  category,
  currentTier,
  colors,
  onClose,
  onSuccess,
}) => {
  const { user } = useAuth();
  const { wallet, upgradeCosmeticDirect } = useEconomy();
  const toast = useToast();
  const resolvedCategory = useMemo(
    () => inferUpgradeCategory(itemId, category),
    [itemId, category],
  );

  const safeCurTier = Math.max(1, Math.min(V7_MAX_TIER, Math.floor(currentTier || 1)));
  const [targetTier, setTargetTier] = useState<number>(Math.min(V7_MAX_TIER, safeCurTier + 1));
  const [previewTier, setPreviewTier] = useState<number>(Math.min(V7_MAX_TIER, safeCurTier + 1));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      const next = Math.min(V7_MAX_TIER, safeCurTier + 1);
      setTargetTier(next);
      setPreviewTier(next);
      setBusy(false);
    }
  }, [open, safeCurTier, itemId]);

  const previewTierSpec = useMemo(
    () => resolveTierVisualSpec(itemId, previewTier),
    [itemId, previewTier],
  );
  const previewBullets = useMemo(() => getTierFeatureBulletsVi(previewTier), [previewTier]);
  const previewMotif = useMemo(
    () => resolveTranscendentMotif({ id: itemId, name: itemName, category: resolvedCategory }),
    [itemId, itemName, resolvedCategory],
  );

  const userMlc = wallet.balance ?? 0;
  const userMld = wallet.mld_balance ?? wallet.mlg_balance ?? 0;

  const costSummary = useMemo(() => {
    const wasmCalc = shopBatchCostWasm({
      upgrades: [{ item_id: itemId, from_tier: safeCurTier, to_tier: targetTier }],
      balance_mlc: userMlc,
      balance_mld: userMld,
    });
    const fallback = computeCumulativeUpgradeCostV7(safeCurTier, targetTier);
    return {
      totalMlc: wasmCalc.upgrade_mlc || fallback.totalMlc,
      totalMld: wasmCalc.upgrade_mld || fallback.totalMld,
      shortfallMlc: Math.max(0, (wasmCalc.upgrade_mlc || fallback.totalMlc) - userMlc),
      shortfallMld: Math.max(0, (wasmCalc.upgrade_mld || fallback.totalMld) - userMld),
      canAfford:
        userMlc >= (wasmCalc.upgrade_mlc || fallback.totalMlc) &&
        userMld >= (wasmCalc.upgrade_mld || fallback.totalMld),
      steps: fallback.steps,
    };
  }, [itemId, safeCurTier, targetTier, userMlc, userMld]);

  if (!open) return null;

  const selectableTiers = [];
  for (let t = safeCurTier + 1; t <= V7_MAX_TIER; t += 1) {
    selectableTiers.push(t);
  }

  const tgtMeta = getTierDisplayMetaV7(targetTier);
  void tgtMeta;

  const handleConfirm = async () => {
    const cleanItemId = (itemId || '').trim();
    if (busy || !cleanItemId || safeCurTier >= V7_MAX_TIER || targetTier <= safeCurTier) return;
    if (!costSummary.canAfford) {
      toast.warning(
        `Chưa đủ tài nguyên (thiếu ${
          costSummary.shortfallMlc > 0 ? `${formatNumber(costSummary.shortfallMlc)} MLC` : ''
        }${costSummary.shortfallMlc > 0 && costSummary.shortfallMld > 0 ? ' và ' : ''}${
          costSummary.shortfallMld > 0 ? `${formatNumber(costSummary.shortfallMld)} MLD` : ''
        }).`
      );
      return;
    }
    setBusy(true);
    try {
      const res = await upgradeCosmeticDirect(cleanItemId, targetTier);
      const achieved = res.to_tier ?? res.tier ?? targetTier;
      onSuccess({
        itemId: res.item_id || cleanItemId,
        itemName,
        fromTier: safeCurTier,
        toTier: achieved,
        costMlc: res.cost_mlc ?? res.mlc_cost ?? costSummary.totalMlc,
        costMld: res.cost_mld ?? res.mld_cost ?? costSummary.totalMld,
        colors,
      });
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể nâng cấp bậc lúc này.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      style={{ zIndex: 'var(--z-modal, 50)' }}
      className="fixed inset-0 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-line bg-surface-muted/50 px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 rounded-full bg-fuchsia-500/15 px-2.5 py-0.5 text-[11px] font-bold text-fuchsia-700 dark:text-fuchsia-300">
              <Sparkles className="h-3 w-3" /> Tiến hóa 7 Bậc
            </span>
            <h3 className="mt-1 truncate text-base font-extrabold text-ink">{itemName}</h3>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Đóng hộp thoại nâng cấp"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[75vh] space-y-4 overflow-y-auto p-4 sm:p-5">
          {safeCurTier >= V7_MAX_TIER ? (
            <div className="rounded-2xl border border-amber-400/50 bg-amber-500/10 p-4 text-center">
              <Crown className="mx-auto h-8 w-8 text-amber-500" />
              <p className="mt-2 text-sm font-bold text-ink">
                Vật phẩm đã đạt cảnh giới tối đa Bậc 7 · Siêu Việt (SSS)!
              </p>
            </div>
          ) : (
            <>
              {/* Live Before vs After Visual Comparison Stage */}
              <div className="space-y-2.5 rounded-2xl border border-line bg-surface-muted/40 p-3.5">
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5">
                  <div className="flex flex-col items-center gap-2 rounded-xl border border-line/80 bg-surface p-2.5">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${getTierBadgeClasses(safeCurTier)}`}>
                      Bậc hiện tại · Bậc {safeCurTier}
                    </span>
                    {resolvedCategory === 'avatar_frames' ? (
                      <div className="flex h-24 items-center justify-center">
                        <UserAvatarWithFrame
                          avatarId={wallet.equipped.avatar}
                          customAvatarUrl={wallet.equipped.custom_avatar_url}
                          frameId={itemId}
                          frameTier={safeCurTier}
                          name={user?.full_name || user?.username || itemName}
                          size={68}
                          showFrame
                        />
                      </div>
                    ) : (
                      <div className="w-full">
                        <CategoryPreviewRenderer
                          itemId={itemId}
                          name={itemName}
                          category={resolvedCategory}
                          colors={colors}
                          tier={safeCurTier}
                          active
                          currentUserAvatarId={wallet.equipped.avatar}
                          currentUserCustomAvatarUrl={wallet.equipped.custom_avatar_url}
                          currentUserDisplayName={user?.full_name || user?.username}
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col items-center justify-center gap-1 text-fuchsia-500">
                    <ArrowRight className="h-5 w-5" />
                    <span className="font-mono text-[10px] font-extrabold">
                      {previewTier > safeCurTier ? `+${previewTier - safeCurTier}` : `Bậc ${previewTier}`}
                    </span>
                  </div>

                  <div className="flex flex-col items-center gap-2 rounded-xl border border-fuchsia-500/45 bg-surface p-2.5 shadow-sm">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${getTierBadgeClasses(previewTier)}`}>
                      {previewTier === targetTier ? 'Bậc mục tiêu' : 'Xem trước'} · {previewTierSpec.shortLabel}
                    </span>
                    {resolvedCategory === 'avatar_frames' ? (
                      <div className="flex h-24 items-center justify-center">
                        <UserAvatarWithFrame
                          avatarId={wallet.equipped.avatar}
                          customAvatarUrl={wallet.equipped.custom_avatar_url}
                          frameId={itemId}
                          frameTier={previewTier}
                          name={user?.full_name || user?.username || itemName}
                          size={68}
                          showFrame
                        />
                      </div>
                    ) : (
                      <div className="w-full">
                        <CategoryPreviewRenderer
                          itemId={itemId}
                          name={itemName}
                          category={resolvedCategory}
                          colors={colors}
                          tier={previewTier}
                          active
                          currentUserAvatarId={wallet.equipped.avatar}
                          currentUserCustomAvatarUrl={wallet.equipped.custom_avatar_url}
                          currentUserDisplayName={user?.full_name || user?.username}
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Interactive Tier 1 -> 7 Preview Slider */}
                <div className="space-y-1.5 rounded-xl border border-line/70 bg-surface p-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <label htmlFor="tier-preview-slider" className="font-bold text-ink">
                      Thanh trượt xem trước Bậc 1 → Bậc 7
                    </label>
                    <span className="font-mono font-extrabold text-fuchsia-600 dark:text-fuchsia-300">
                      {previewTierSpec.badgeText}
                    </span>
                  </div>
                  <input
                    id="tier-preview-slider"
                    type="range"
                    min={1}
                    max={V7_MAX_TIER}
                    step={1}
                    value={previewTier}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setPreviewTier(next);
                      if (next > safeCurTier) setTargetTier(next);
                    }}
                    className="h-2 w-full cursor-pointer accent-fuchsia-600"
                  />
                  <div className="flex justify-between font-mono text-[10px] text-ink-muted">
                    {[1, 2, 3, 4, 5, 6, 7].map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          setPreviewTier(t);
                          if (t > safeCurTier) setTargetTier(t);
                        }}
                        className={`rounded px-1 ${
                          previewTier === t ? 'font-extrabold text-fuchsia-600 dark:text-fuchsia-300' : ''
                        }`}
                      >
                        B{t}
                      </button>
                    ))}
                  </div>
                </div>

                {TIER_VISUAL_UNLOCKS_VI[previewTier] && (
                  <div className="space-y-1 rounded-lg border border-fuchsia-500/20 bg-fuchsia-500/5 px-2.5 py-2 text-[11px] text-ink-secondary">
                    <p>
                      <strong className="text-fuchsia-700 dark:text-fuchsia-300">
                        {TIER_VISUAL_UNLOCKS_VI[previewTier].title}:
                      </strong>{' '}
                      {TIER_VISUAL_UNLOCKS_VI[previewTier].summary}
                    </p>
                    {previewTierSpec.hasTranscendentMotif && (
                      <p className="font-semibold text-amber-600 dark:text-amber-300">
                        ✦ Ấn ký Siêu Việt mở khóa: {getTierMotifLabelVi(previewMotif)}
                      </p>
                    )}
                    <ul className="list-inside list-disc space-y-0.5 text-[10.5px] text-ink-muted">
                      {previewBullets.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-ink">Chọn bậc mục tiêu</label>
                  <button
                    type="button"
                    onClick={() => {
                      setTargetTier(V7_MAX_TIER);
                      setPreviewTier(V7_MAX_TIER);
                    }}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
                  >
                    <Zap className="h-3.5 w-3.5" /> Nâng tối đa Bậc 7
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {selectableTiers.map((t) => {
                    const m = getTierDisplayMetaV7(t);
                    const active = targetTier === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          setTargetTier(t);
                          setPreviewTier(t);
                        }}
                        className={`flex min-h-[44px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center transition-all ${
                          active
                            ? 'border-fuchsia-500 bg-fuchsia-600 text-white shadow-sm'
                            : 'border-line bg-surface text-ink hover:border-fuchsia-400/60 hover:bg-surface-muted'
                        }`}
                      >
                        <span className="text-xs font-extrabold">Bậc {t}</span>
                        <span className={`text-[10px] ${active ? 'text-white/90' : 'text-ink-muted'}`}>
                          {t >= 7 ? 'SSS' : t === 6 ? 'SS' : t === 5 ? 'S' : m.short}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Cumulative Step-by-Step Breakdown */}
              <div className="space-y-2 rounded-xl border border-line bg-surface-muted/30 p-3">
                <p className="text-xs font-bold text-ink">
                  Chi tiết chi phí cộng dồn ({costSummary.steps.length} bậc)
                </p>
                <div className="space-y-1.5">
                  {costSummary.steps.map((step) => (
                    <div
                      key={step.toTier}
                      className="flex items-center justify-between text-xs text-ink-secondary"
                    >
                      <span>
                        Bậc {step.fromTier} → <strong>{step.label}</strong>
                      </span>
                      <span className="font-mono font-semibold tabular-nums">
                        {formatNumber(step.mlc)} MLC + {formatNumber(step.mld)} MLD
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 text-sm font-extrabold">
                  <span className="text-ink">Tổng chi phí 1 lần</span>
                  <div className="flex items-center gap-3 font-mono tabular-nums">
                    <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                      <Coins className="h-4 w-4" />
                      {formatNumber(costSummary.totalMlc)} MLC
                    </span>
                    <span className="inline-flex items-center gap-1 text-sky-600 dark:text-cyan-400">
                      <Gem className="h-4 w-4" />
                      {formatNumber(costSummary.totalMld)} MLD
                    </span>
                  </div>
                </div>
              </div>

              {/* Balance Check */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs">
                <span className="text-ink-muted">Số dư ví của bạn:</span>
                <div className="flex items-center gap-3 font-mono font-bold tabular-nums">
                  <span className={costSummary.shortfallMlc > 0 ? 'text-rose-600' : 'text-emerald-600'}>
                    {formatNumber(userMlc)} MLC
                  </span>
                  <span className={costSummary.shortfallMld > 0 ? 'text-rose-600' : 'text-emerald-600'}>
                    {formatNumber(userMld)} MLD
                  </span>
                </div>
              </div>

              <p className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                Nâng cấp giữ nguyên trạng thái đang trang bị và mở khóa ngay hào quang Bậc {targetTier}.
              </p>
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line bg-surface-muted/40 px-4 py-3 sm:px-5">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="btn-secondary min-h-[44px] px-4 text-xs font-semibold"
          >
            Đóng
          </button>
          {safeCurTier < V7_MAX_TIER && (
            <button
              type="button"
              disabled={busy || !costSummary.canAfford}
              onClick={() => void handleConfirm()}
              className="btn-accent min-h-[44px] px-5 text-xs font-bold disabled:opacity-50"
            >
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Đang nâng cấp...
                </>
              ) : (
                <>
                  <ArrowUpCircle className="h-4 w-4" /> Xác nhận nâng lên Bậc {targetTier}
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default DirectUpgradeModal;
