import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Coins,
  Gem,
  Gift,
  Info,
  Loader2,
  PackageOpen,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import { UNIFIED_MYSTERY_CHESTS, type UnifiedChestSpec } from '@/types/v8';
import { getRarityMeta } from '@/catalog/types';
import { useAuth } from '@/contexts/AuthContext';
import { useEconomy } from '@/contexts/EconomyContext';
import { useToast } from '@/contexts/ToastContext';
import { ChestRevealModal, type ChestRewardEntry } from '@/effects/ChestRevealModal';
import { playSfx } from '@/effects/soundEngine';
import {
  buyMysteryChestV7,
  fetchGachaInfoV7,
  openMysteryChestV7,
  rollGachaV7,
  type GachaInfoV7,
} from '@/lib/apiV7ShopSocial';
import { formatNumber } from '@/lib/format';

const DEFAULT_GACHA_INFO: GachaInfoV7 = {
  banner_id: 'banner_celestial_v7',
  banner_name: 'Triệu Hồi Tinh Tú Học Thuật',
  subtitle: 'Cơ hội sở hữu Khung, Hiệu ứng và Danh hiệu Độc Bản không mở bán thường xuyên',
  cost_single_mlc: 450,
  cost_single_mld: 6,
  cost_ten_mlc: 4050,
  cost_ten_mld: 54,
  pity_current: 0,
  pity_epic_threshold: 10,
  pity_legendary_threshold: 30,
  pity_mythic_threshold: 50,
  rates: [
    { rarity: 'common', label: 'Phổ thông (C)', rate_percent: 42, color: '#64748B' },
    { rarity: 'rare', label: 'Hiếm (R)', rate_percent: 33, color: '#0EA5E9' },
    { rarity: 'epic', label: 'Sử thi (SR)', rate_percent: 16, color: '#A855F7' },
    { rarity: 'legendary', label: 'Huyền thoại (S)', rate_percent: 6.2, color: '#F59E0B' },
    { rarity: 'mythic', label: 'Thần thoại (SS)', rate_percent: 2.1, color: '#E11D48' },
    { rarity: 'supreme', label: 'Siêu Việt (SSS)', rate_percent: 0.7, color: '#FACC15' },
  ],
  featured_items: [
    { id: 'v7_frame_solar_phoenix', name: 'Khung Đại Diện Phượng Hoàng Thái Dương', rarity: 'mythic', category: 'avatar_frames', colors: ['#F97316', '#EF4444', '#FDE047'] },
    { id: 'v7_cursor_prism_seraph', name: 'Vệt Con Trỏ Thiên Sứ Quang Phổ', rarity: 'supreme', category: 'cursor_trails', colors: ['#FACC15', '#38BDF8', '#EC4899'] },
    { id: 'v7_bg_celestial_harp', name: 'Nền Động Thiên Cầm Ngân Hà', rarity: 'mythic', category: 'backgrounds', colors: ['#7E22CE', '#C084FC', '#FDE047'] },
  ],
};

export interface GachaAndChestsPanelProps {
  initialSubView?: 'gacha' | 'chests';
}

export const GachaAndChestsPanel: React.FC<GachaAndChestsPanelProps> = ({
  initialSubView = 'gacha',
}) => {
  const { isAuthenticated } = useAuth();
  const { wallet, getItemQuantity, applyWalletReconciliation, refreshWallet } = useEconomy();
  const toast = useToast();

  const [subView, setSubView] = useState<'gacha' | 'chests'>(initialSubView);
  const [gachaInfo, setGachaInfo] = useState<GachaInfoV7>(DEFAULT_GACHA_INFO);
  const [gachaCurrency, setGachaCurrency] = useState<'mlc' | 'mld'>('mlc');
  const [rolling, setRolling] = useState<1 | 10 | null>(null);
  const [showRates, setShowRates] = useState(false);

  const [chestBuyQty, setChestBuyQty] = useState<Record<string, number>>({});
  const [busyChestId, setBusyChestId] = useState<string | null>(null);

  const [revealState, setRevealState] = useState<{
    open: boolean;
    chestName: string;
    rewards: ChestRewardEntry[];
  }>({ open: false, chestName: '', rewards: [] });

  useEffect(() => {
    setSubView(initialSubView);
  }, [initialSubView]);

  const loadGacha = useCallback(async () => {
    const info = await fetchGachaInfoV7();
    if (info && info.banner_name) {
      setGachaInfo({
        ...DEFAULT_GACHA_INFO,
        ...info,
        rates: Array.isArray(info.rates) && info.rates.length > 0 ? info.rates : DEFAULT_GACHA_INFO.rates,
        featured_items:
          Array.isArray(info.featured_items) && info.featured_items.length > 0
            ? info.featured_items
            : DEFAULT_GACHA_INFO.featured_items,
      });
    }
  }, []);

  useEffect(() => {
    void loadGacha();
  }, [loadGacha]);

  const userMlc = wallet.balance ?? 0;
  const userMld = wallet.mld_balance ?? wallet.mlg_balance ?? 0;

  const handleRollGacha = async (count: 1 | 10) => {
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để tham gia Khu Triệu Hồi.');
      return;
    }
    if (rolling) return;
    const cost =
      gachaCurrency === 'mld'
        ? count === 10
          ? gachaInfo.cost_ten_mld
          : gachaInfo.cost_single_mld
        : count === 10
        ? gachaInfo.cost_ten_mlc
        : gachaInfo.cost_single_mlc;

    if (gachaCurrency === 'mld' && userMld < cost) {
      toast.warning(`Bạn cần ${cost} MLD (hiện có ${userMld} MLD) để triệu hồi.`);
      return;
    }
    if (gachaCurrency === 'mlc' && userMlc < cost) {
      toast.warning(`Bạn cần ${formatNumber(cost)} MLC để triệu hồi.`);
      return;
    }

    setRolling(count);
    try {
      const res = await rollGachaV7(count, gachaCurrency, gachaInfo.banner_id);
      applyWalletReconciliation(res);
      setGachaInfo((prev) => ({
        ...prev,
        pity_current: typeof res.pity_current === 'number' ? res.pity_current : prev.pity_current + count,
      }));
      playSfx('gacha_summon');
      const mapped: ChestRewardEntry[] = (res.rewards || []).map((r) => ({
        item_id: r.item_id,
        name: r.name,
        rarity: r.rarity || 'rare',
        quantity: r.quantity ?? 1,
        mlc: r.mlc ?? r.duplicate_refund_mlc,
        mld: r.mld,
      }));
      setRevealState({
        open: true,
        chestName: `${gachaInfo.banner_name} · Triệu hồi x${count}`,
        rewards: mapped,
      });
      void refreshWallet();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể thực hiện triệu hồi lúc này.');
    } finally {
      setRolling(null);
    }
  };

  const handleBuyChest = async (chest: UnifiedChestSpec, qty: number) => {
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để mua Rương Bí Mật vào Kho đồ.');
      return;
    }
    if (busyChestId) return;
    const totalMlc = chest.price_mlc * qty;
    const totalMld = chest.price_mld * qty;
    if (userMlc < totalMlc || userMld < totalMld) {
      toast.warning('Số dư MLC hoặc MLD chưa đủ cho số lượng rương đã chọn.');
      return;
    }
    setBusyChestId(`buy:${chest.id}`);
    try {
      const res = await buyMysteryChestV7(chest.id, qty);
      applyWalletReconciliation(res);
      playSfx(totalMld > 0 ? 'purchase_mld' : 'purchase_mlc');
      toast.success(`Đã thêm x${qty} ${chest.name} vào Kho đồ của bạn!`);
      void refreshWallet();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể mua rương lúc này.');
    } finally {
      setBusyChestId(null);
    }
  };

  const handleOpenChest = async (chest: UnifiedChestSpec, count: number) => {
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để mở Rương Bí Mật.');
      return;
    }
    if (busyChestId) return;
    const ownedQty = getItemQuantity(chest.id);
    if (ownedQty < count) {
      toast.warning(`Bạn chỉ có ${ownedQty} ${chest.name} trong Kho đồ.`);
      return;
    }
    setBusyChestId(`open:${chest.id}`);
    try {
      const res = await openMysteryChestV7(chest.id, count);
      applyWalletReconciliation(res);
      playSfx('chest_unlock');
      const mapped: ChestRewardEntry[] = (res.rewards || []).map((r) => ({
        item_id: r.item_id,
        name: r.name,
        rarity: r.rarity || chest.rarity,
        quantity: r.quantity ?? 1,
        mlc: r.mlc ?? r.duplicate_refund_mlc,
        mld: r.mld,
      }));
      setRevealState({
        open: true,
        chestName: res.chest_name || `${chest.name} (x${count})`,
        rewards: mapped,
      });
      void refreshWallet();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể mở rương lúc này.');
    } finally {
      setBusyChestId(null);
    }
  };

  const pityPct = Math.min(
    100,
    Math.round((gachaInfo.pity_current / Math.max(1, gachaInfo.pity_mythic_threshold)) * 100)
  );

  return (
    <div className="space-y-5">
      {/* Sub-navigation cleanly separating Gacha vs Mystery Chests */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-2xl border border-line bg-surface-muted/60 p-1">
          <button
            type="button"
            onClick={() => setSubView('gacha')}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-xs font-bold transition-all ${
              subView === 'gacha'
                ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-sm'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <Sparkles className="h-4 w-4" /> Khu Triệu Hồi
          </button>
          <button
            type="button"
            onClick={() => setSubView('chests')}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-xs font-bold transition-all ${
              subView === 'chests'
                ? 'bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-sm'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <Box className="h-4 w-4" /> Rương Bí Mật
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs text-ink-muted">
          <ShieldCheck className="h-4 w-4 text-emerald-500" />
          <span>Tỷ lệ công khai 100% · Bảo hiểm trúng hiếm minh bạch</span>
        </div>
      </div>

      {subView === 'gacha' ? (
        <section className="space-y-4">
          {/* Hero Gacha Banner */}
          <div className="relative overflow-hidden rounded-3xl border border-violet-500/40 bg-gradient-to-br from-indigo-950 via-violet-950 to-slate-950 p-5 text-white shadow-xl sm:p-6">
            <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
              <div className="max-w-xl space-y-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-fuchsia-500/25 px-3 py-1 text-[11px] font-bold text-fuchsia-200">
                  <Star className="h-3.5 w-3.5" /> Banner Đặc Biệt Đang Mở
                </span>
                <h2 className="text-xl font-extrabold sm:text-2xl">{gachaInfo.banner_name}</h2>
                <p className="text-xs leading-relaxed text-slate-200/90 sm:text-sm">
                  {gachaInfo.subtitle}
                </p>

                {/* Featured showcase pills */}
                <div className="flex flex-wrap gap-2 pt-1">
                  {gachaInfo.featured_items.map((fi) => {
                    const rm = getRarityMeta(fi.rarity);
                    return (
                      <span
                        key={fi.id}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-semibold"
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: rm.color }}
                        />
                        {fi.name}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Protection Meter & Currency Switch */}
              <div className="w-full space-y-3 rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm lg:w-80">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-violet-200">Bảo hiểm trúng hiếm</span>
                  <span className="font-mono font-extrabold text-amber-300">
                    {gachaInfo.pity_current} / {gachaInfo.pity_mythic_threshold}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-400 via-fuchsia-400 to-amber-300 transition-all duration-500"
                    style={{ width: `${pityPct}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-200/85">
                  Chắc chắn từ <strong>Sử Thi (SR)</strong> mỗi {gachaInfo.pity_epic_threshold} lượt · Chắc chắn <strong>Thần Thoại (SS+)</strong> ở mốc {gachaInfo.pity_mythic_threshold}.
                </p>

                <div className="flex items-center gap-1.5 rounded-xl bg-black/25 p-1 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setGachaCurrency('mlc')}
                    className={`flex min-h-[36px] flex-1 items-center justify-center gap-1 rounded-lg transition-colors ${
                      gachaCurrency === 'mlc' ? 'bg-amber-500 text-slate-950' : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <Coins className="h-3.5 w-3.5" /> Dùng MLC
                  </button>
                  <button
                    type="button"
                    onClick={() => setGachaCurrency('mld')}
                    className={`flex min-h-[36px] flex-1 items-center justify-center gap-1 rounded-lg transition-colors ${
                      gachaCurrency === 'mld' ? 'bg-sky-400 text-slate-950' : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <Gem className="h-3.5 w-3.5" /> Dùng MLD
                  </button>
                </div>
              </div>
            </div>

            {/* Action Buttons: Roll x1 & Roll x10 */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-4">
              <button
                type="button"
                onClick={() => setShowRates((v) => !v)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 text-xs font-semibold text-white hover:bg-white/20"
              >
                <Info className="h-4 w-4" /> {showRates ? 'Ẩn bảng tỷ lệ' : 'Xem bảng tỷ lệ rơi'}
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={rolling !== null}
                  onClick={() => void handleRollGacha(1)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/25 bg-white/15 px-4 text-xs font-extrabold text-white transition-all hover:bg-white/25 disabled:opacity-50"
                >
                  {rolling === 1 ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  <span>
                    Quay x1 ·{' '}
                    {gachaCurrency === 'mld'
                      ? `${formatNumber(gachaInfo.cost_single_mld)} MLD`
                      : `${formatNumber(gachaInfo.cost_single_mlc)} MLC`}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={rolling !== null}
                  onClick={() => void handleRollGacha(10)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-fuchsia-400 px-5 text-xs font-extrabold text-slate-950 shadow-lg transition-transform hover:scale-[1.02] disabled:opacity-50"
                >
                  {rolling === 10 ? <Loader2 className="h-4 w-4 animate-spin" /> : <Gift className="h-4 w-4" />}
                  <span>
                    Quay x10 (Giảm 10%) ·{' '}
                    {gachaCurrency === 'mld'
                      ? `${formatNumber(gachaInfo.cost_ten_mld)} MLD`
                      : `${formatNumber(gachaInfo.cost_ten_mlc)} MLC`}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {showRates && (
            <div className="card p-4">
              <h3 className="text-xs font-bold uppercase tracking-wide text-ink-muted">
                Bảng tỷ lệ công khai — {gachaInfo.banner_name}
              </h3>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                {gachaInfo.rates.map((r) => (
                  <div
                    key={r.rarity}
                    className="rounded-xl border border-line bg-surface-muted/40 p-2.5 text-center"
                  >
                    <p className="text-[11px] font-bold" style={{ color: r.color }}>
                      {r.label}
                    </p>
                    <p className="mt-1 font-mono text-base font-extrabold text-ink">
                      {r.rate_percent}%
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      ) : (
        <section className="grid gap-4 md:grid-cols-2">
          {UNIFIED_MYSTERY_CHESTS.map((chest) => {
            const ownedQty = getItemQuantity(chest.id);
            const selectedQty = chestBuyQty[chest.id] ?? 1;
            const rm = getRarityMeta(chest.rarity);
            const isBuying = busyChestId === `buy:${chest.id}`;
            const isOpening = busyChestId === `open:${chest.id}`;

            return (
              <article
                key={chest.id}
                className="card flex flex-col justify-between overflow-hidden p-4 transition-all hover:border-line-strong"
                style={{ borderColor: rm.borderColor }}
              >
                <div className="space-y-3">
                  <div
                    className="relative flex items-center justify-between rounded-2xl p-4 text-white"
                    style={{
                      background: `linear-gradient(135deg, ${chest.colors[0]}, ${chest.colors[1]}, ${chest.colors[2]})`,
                    }}
                  >
                    <div className="min-w-0 pr-2">
                      <span className="inline-block rounded-full bg-black/25 px-2.5 py-0.5 text-[10px] font-bold">
                        {rm.label}
                      </span>
                      <h3 className="mt-1.5 text-lg font-extrabold">{chest.name}</h3>
                      <p className="text-xs text-white/90">{chest.subtitle}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <Box className="h-9 w-9 text-white/90" />
                      <span className="rounded-full bg-black/35 px-2.5 py-0.5 font-mono text-[11px] font-extrabold">
                        Trong kho: x{ownedQty}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-ink-secondary">{chest.description}</p>

                  {/* Drop Rates Pills */}
                  <div className="flex flex-wrap gap-1.5">
                    {chest.drop_rates.map((d) => (
                      <span
                        key={d.rarity}
                        className="rounded-full border border-line bg-surface-muted/60 px-2 py-0.5 text-[10px] font-semibold text-ink-secondary"
                      >
                        {d.label}: <strong className="font-mono text-ink">{d.pct}%</strong>
                      </span>
                    ))}
                  </div>
                  <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    ✦ {chest.guarantees}
                  </p>
                </div>

                {/* Buy bulk into Inventory + Open from Inventory */}
                <div className="mt-4 space-y-2.5 border-t border-line pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface-muted/50 p-1">
                      {[1, 5, 10].map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => setChestBuyQty((prev) => ({ ...prev, [chest.id]: q }))}
                          className={`min-h-[34px] rounded-lg px-2.5 font-mono text-xs font-bold transition-colors ${
                            selectedQty === q
                              ? 'bg-accent-600 text-white'
                              : 'text-ink-secondary hover:bg-surface'
                          }`}
                        >
                          x{q}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={Boolean(busyChestId)}
                      onClick={() => void handleBuyChest(chest, selectedQty)}
                      className="btn-accent min-h-[44px] flex-1 px-3 text-xs font-bold sm:flex-none"
                    >
                      {isBuying ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : chest.price_mld > 0 ? (
                        <Gem className="h-4 w-4" />
                      ) : (
                        <Coins className="h-4 w-4" />
                      )}
                      <span>
                        Mua x{selectedQty} ·{' '}
                        {chest.price_mlc > 0 ? `${formatNumber(chest.price_mlc * selectedQty)} MLC` : ''}
                        {chest.price_mlc > 0 && chest.price_mld > 0 ? ' + ' : ''}
                        {chest.price_mld > 0 ? `${formatNumber(chest.price_mld * selectedQty)} MLD` : ''}
                      </span>
                    </button>
                  </div>

                  {ownedQty > 0 && (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-2">
                      <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        Mở từ Kho đồ:
                      </span>
                      <div className="ml-auto flex flex-wrap gap-1.5">
                        {[1, 5, 10]
                          .filter((n) => n === 1 || ownedQty >= n)
                          .map((n) => (
                            <button
                              key={n}
                              type="button"
                              disabled={Boolean(busyChestId)}
                              onClick={() => void handleOpenChest(chest, n)}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              {isOpening ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <PackageOpen className="h-3.5 w-3.5" />
                              )}
                              Mở x{n}
                            </button>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}

      <ChestRevealModal
        open={revealState.open}
        chestName={revealState.chestName}
        rewards={revealState.rewards}
        onClose={() => setRevealState((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
};

export default GachaAndChestsPanel;
