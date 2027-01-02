import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Coins,
  Gem,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Store,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { ALL_SHOP_ITEMS } from '@/catalog';
import { getRarityMeta } from '@/catalog/types';
import { V7_EXPANDED_CATALOG_MAP } from '@/catalog/v7CatalogData';
import { useAuth } from '@/contexts/AuthContext';
import { useEconomy } from '@/contexts/EconomyContext';
import { useToast } from '@/contexts/ToastContext';
import { playSfx } from '@/effects/soundEngine';
import { api } from '@/lib/api';
import { formatNumber } from '@/lib/format';
import {
  acceptTradeOfferV7,
  buyMarketListingV7,
  cancelMarketListingV7,
  cancelTradeOfferV7,
  createMarketListingV7,
  createTradeOfferV7,
  fetchMarketListingsV7,
  fetchTradeOffersV7,
  getTierDisplayMetaV7,
  type MarketListingV7,
  type TradeOfferV7,
} from '@/lib/apiV7ShopSocial';

interface SimpleFriendOption {
  id: string;
  full_name: string;
  username: string;
}

function resolveCatalogDisplay(itemId: string): { name: string; basePrice: number; rarity: string } {
  const v7 = V7_EXPANDED_CATALOG_MAP.get(itemId);
  if (v7) {
    return {
      name: v7.name,
      basePrice: v7.price_mlc > 0 ? v7.price_mlc : Math.max(800, v7.price_mld * 80),
      rarity: v7.rarity,
    };
  }
  const core = ALL_SHOP_ITEMS.find((i) => i.id === itemId);
  if (core) {
    return { name: core.name, basePrice: Math.max(300, core.price), rarity: core.rarity };
  }
  return { name: itemId, basePrice: 600, rarity: 'rare' };
}

export const MarketplacePanel: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const { wallet, applyWalletReconciliation, refreshWallet, getItemTier, getItemQuantity } = useEconomy();
  const toast = useToast();

  const [tab, setTab] = useState<'listings' | 'trades'>('listings');
  const [listings, setListings] = useState<MarketListingV7[]>([]);
  const [feePercent, setFeePercent] = useState(5);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [rarityFilter, setRarityFilter] = useState('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Create Listing Modal state
  const [listModalOpen, setListModalOpen] = useState(false);
  const [sellItemId, setSellItemId] = useState('');
  const [sellQty, setSellQty] = useState(1);
  const [sellPriceMlc, setSellPriceMlc] = useState(1000);
  const [sellPriceMld, setSellPriceMld] = useState(0);

  // 1-1 Trade state
  const [incomingTrades, setIncomingTrades] = useState<TradeOfferV7[]>([]);
  const [outgoingTrades, setOutgoingTrades] = useState<TradeOfferV7[]>([]);
  const [friends, setFriends] = useState<SimpleFriendOption[]>([]);
  const [tradeModalOpen, setTradeModalOpen] = useState(false);
  const [tradeTargetUserId, setTradeTargetUserId] = useState('');
  const [tradeOfferItemId, setTradeOfferItemId] = useState('');
  const [tradeOfferMlc, setTradeOfferMlc] = useState(0);
  const [tradeOfferMld, setTradeOfferMld] = useState(0);
  const [tradeReqMlc, setTradeReqMlc] = useState(0);
  const [tradeReqMld, setTradeReqMld] = useState(0);
  const [tradeNote, setTradeNote] = useState('');

  // 2-Step Confirmation Modal for accepting a 1-1 trade
  const [confirmAcceptTrade, setConfirmAcceptTrade] = useState<TradeOfferV7 | null>(null);
  const [confirmStep2Checked, setConfirmStep2Checked] = useState(false);

  const loadMarket = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchMarketListingsV7({
        q: search.trim() || undefined,
        rarity: rarityFilter,
      });
      setListings(res.listings);
      setFeePercent(res.fee_percent);
    } catch {
      setListings([]);
    } finally {
      setLoading(false);
    }
  }, [search, rarityFilter]);

  const loadTradesAndFriends = useCallback(async () => {
    if (!isAuthenticated) return;
    const [trRes, frRes] = await Promise.allSettled([
      fetchTradeOffersV7(),
      api.get<{ friends?: SimpleFriendOption[] }>('/api/friends'),
    ]);
    if (trRes.status === 'fulfilled') {
      setIncomingTrades(trRes.value.incoming);
      setOutgoingTrades(trRes.value.outgoing);
    }
    if (frRes.status === 'fulfilled') {
      setFriends(Array.isArray(frRes.value?.friends) ? frRes.value.friends : []);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void loadMarket();
  }, [loadMarket]);

  useEffect(() => {
    void loadTradesAndFriends();
  }, [loadTradesAndFriends]);

  const ownSellableItems = useMemo(() => {
    const ownedIds = Array.from(new Set(wallet.owned_items || [])).filter(
      (id) => !id.startsWith('theme:light') && !id.startsWith('theme:dark') && !id.startsWith('theme:paper') && !id.startsWith('theme:high-contrast')
    );
    return ownedIds
      .map((id) => {
        const meta = resolveCatalogDisplay(id);
        const qty = getItemQuantity(id);
        const tier = getItemTier(id);
        const floorMlc = Math.max(150, Math.round(meta.basePrice * 0.5));
        const ceilingMlc = Math.max(2000, Math.round(meta.basePrice * 3.5));
        return { id, name: meta.name, rarity: meta.rarity, qty, tier, floorMlc, ceilingMlc };
      })
      .filter((x) => x.qty >= 1);
  }, [wallet.owned_items, getItemQuantity, getItemTier]);

  const selectedSellMeta = ownSellableItems.find((x) => x.id === sellItemId);
  const feePreviewMlc = Math.round((sellPriceMlc * feePercent) / 100);
  const netReceiveMlc = Math.max(0, sellPriceMlc - feePreviewMlc);

  const handleCreateListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sellItemId || busyId) return;
    if (selectedSellMeta) {
      if (sellPriceMlc > 0 && (sellPriceMlc < selectedSellMeta.floorMlc || sellPriceMlc > selectedSellMeta.ceilingMlc)) {
        toast.warning(
          `Giá niêm yết phải nằm trong khung an toàn ${formatNumber(selectedSellMeta.floorMlc)} – ${formatNumber(selectedSellMeta.ceilingMlc)} MLC.`
        );
        return;
      }
    }
    setBusyId('create_listing');
    try {
      await createMarketListingV7({
        item_id: sellItemId,
        quantity: Math.max(1, sellQty),
        price_mlc: Math.max(0, Math.round(sellPriceMlc)),
        price_mld: Math.max(0, Math.round(sellPriceMld)),
      });
      playSfx('unlock');
      toast.success('Đã niêm yết vật phẩm lên Chợ Trao Đổi!');
      setListModalOpen(false);
      await Promise.all([loadMarket(), refreshWallet()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể niêm yết vật phẩm này.');
    } finally {
      setBusyId(null);
    }
  };

  const handleBuyListing = async (l: MarketListingV7) => {
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để mua vật phẩm trên Chợ P2P.');
      return;
    }
    if (busyId) return;
    setBusyId(l.id);
    try {
      const res = await buyMarketListingV7(l.id);
      applyWalletReconciliation(res);
      playSfx('purchase_mlc');
      toast.success(`Giao dịch thành công! Đã nhận "${l.item_name}" vào Kho đồ.`);
      await Promise.all([loadMarket(), refreshWallet()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể mua vật phẩm này lúc này.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelListing = async (l: MarketListingV7) => {
    if (busyId) return;
    setBusyId(l.id);
    try {
      await cancelMarketListingV7(l.id);
      toast.success('Đã hủy niêm yết và hoàn vật phẩm về Kho đồ.');
      await Promise.all([loadMarket(), refreshWallet()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể hủy niêm yết.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateTrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tradeTargetUserId || busyId) {
      toast.warning('Vui lòng chọn người nhận đề nghị trao đổi.');
      return;
    }
    if (!tradeOfferItemId && tradeOfferMlc <= 0 && tradeOfferMld <= 0) {
      toast.warning('Vui lòng chọn ít nhất một vật phẩm hoặc số tiền bạn đưa ra.');
      return;
    }
    setBusyId('create_trade');
    try {
      await createTradeOfferV7({
        to_user_id: tradeTargetUserId,
        offer_items: tradeOfferItemId ? [{ item_id: tradeOfferItemId, quantity: 1 }] : [],
        offer_mlc: Math.max(0, Math.round(tradeOfferMlc)),
        offer_mld: Math.max(0, Math.round(tradeOfferMld)),
        request_items: [],
        request_mlc: Math.max(0, Math.round(tradeReqMlc)),
        request_mld: Math.max(0, Math.round(tradeReqMld)),
        note: tradeNote.trim() || undefined,
      });
      playSfx('click');
      toast.success('Đã gửi đề nghị trao đổi 1-1! Tài sản đã được giữ an toàn chờ đối phương xác nhận.');
      setTradeModalOpen(false);
      setTradeNote('');
      await Promise.all([loadTradesAndFriends(), refreshWallet()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể gửi đề nghị trao đổi.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmAcceptTrade = async () => {
    if (!confirmAcceptTrade || !confirmStep2Checked || busyId) return;
    setBusyId(confirmAcceptTrade.id);
    try {
      const res = await acceptTradeOfferV7(confirmAcceptTrade.id);
      applyWalletReconciliation(res);
      playSfx('unlock');
      toast.success('Trao đổi 1-1 hoàn tất an toàn!');
      setConfirmAcceptTrade(null);
      setConfirmStep2Checked(false);
      await Promise.all([loadTradesAndFriends(), refreshWallet()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể hoàn tất giao dịch lúc này.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelTrade = async (tradeId: string) => {
    if (busyId) return;
    setBusyId(tradeId);
    try {
      await cancelTradeOfferV7(tradeId);
      toast.info('Đã hủy giao dịch và hoàn trả tài sản.');
      await Promise.all([loadTradesAndFriends(), refreshWallet()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể hủy giao dịch.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-2xl border border-line bg-surface-muted/60 p-1">
          <button
            type="button"
            onClick={() => setTab('listings')}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-xs font-bold transition-all ${
              tab === 'listings'
                ? 'bg-accent-600 text-white shadow-sm'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <Store className="h-4 w-4" /> Chợ Niêm Yết P2P
          </button>
          <button
            type="button"
            onClick={() => setTab('trades')}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-xs font-bold transition-all ${
              tab === 'trades'
                ? 'bg-accent-600 text-white shadow-sm'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <ArrowLeftRight className="h-4 w-4" /> Trao đổi 1-1
            {incomingTrades.length > 0 && (
              <span className="rounded-full bg-rose-500 px-1.5 py-0.5 font-mono text-[10px] text-white">
                {incomingTrades.length}
              </span>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'listings' ? (
            <button
              type="button"
              onClick={() => {
                if (!isAuthenticated) {
                  toast.info('Vui lòng đăng nhập để đăng bán vật phẩm.');
                  return;
                }
                if (ownSellableItems[0] && !sellItemId) {
                  setSellItemId(ownSellableItems[0].id);
                  setSellPriceMlc(ownSellableItems[0].floorMlc);
                }
                setListModalOpen(true);
              }}
              className="btn-accent min-h-[44px] px-4 text-xs font-bold"
            >
              <Plus className="h-4 w-4" /> Đăng bán vật phẩm
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (!isAuthenticated) {
                  toast.info('Vui lòng đăng nhập để tạo giao dịch 1-1.');
                  return;
                }
                setTradeModalOpen(true);
              }}
              className="btn-accent min-h-[44px] px-4 text-xs font-bold"
            >
              <ArrowLeftRight className="h-4 w-4" /> Tạo giao dịch 1-1
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              void loadMarket();
              void loadTradesAndFriends();
            }}
            className="btn-secondary min-h-[44px] px-3 text-xs font-semibold"
          >
            <RefreshCw className="h-4 w-4" /> Làm mới
          </button>
        </div>
      </div>

      {/* Security Trust Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
        <span className="flex items-center gap-2 font-semibold">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          Giao dịch ký quỹ an toàn hai chiều · Khung giá sàn/trần bảo vệ kinh tế · Phí sàn minh bạch {feePercent}%
        </span>
      </div>

      {tab === 'listings' ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm vật phẩm đang rao bán..."
                className="input min-h-[42px] pl-9 text-xs"
              />
            </div>
            <select
              value={rarityFilter}
              onChange={(e) => setRarityFilter(e.target.value)}
              aria-label="Lọc độ hiếm chợ P2P"
              className="h-[42px] rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink"
            >
              <option value="all">Độ hiếm: Tất cả</option>
              <option value="rare">Hiếm (R)</option>
              <option value="epic">Sử thi (SR)</option>
              <option value="legendary">Huyền thoại (S)</option>
              <option value="mythic">Thần thoại (SS)</option>
              <option value="supreme">Siêu Việt (SSS)</option>
              <option value="limited">Độc Bản Hữu Hạn</option>
            </select>
          </div>

          {loading ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="card h-36 animate-pulse bg-surface-muted/60" />
              ))}
            </div>
          ) : listings.length === 0 ? (
            <div className="card p-8 text-center">
              <Store className="mx-auto h-10 w-10 text-ink-muted" />
              <h3 className="mt-2 text-sm font-bold text-ink">Chưa có vật phẩm nào đang niêm yết</h3>
              <p className="mt-1 text-xs text-ink-muted">
                Hãy là người đầu tiên đăng bán vật phẩm hiếm hoặc Độc Bản từ Kho đồ của bạn!
              </p>
            </div>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {listings.map((l) => {
                const rm = getRarityMeta(l.rarity);
                const tierMeta = getTierDisplayMetaV7(l.tier || 1);
                const isMine = user?.id && l.seller_id === user.id;
                return (
                  <article
                    key={l.id}
                    className="card flex flex-col justify-between p-4"
                    style={{ borderColor: rm.borderColor }}
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={{ backgroundColor: rm.bgTint, color: rm.color }}
                        >
                          {rm.label}
                        </span>
                        <div className="flex items-center gap-1">
                          {(l.tier || 1) >= 2 && (
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${tierMeta.badgeClass}`}>
                              {tierMeta.short}
                            </span>
                          )}
                          {Number(l.serial_number) > 0 ? (
                            <span className="rounded-full bg-surface-muted px-2 py-0.5 font-mono text-[10px] font-bold text-ink">
                              #{String(l.serial_number).padStart(3, '0')}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <h4 className="truncate text-sm font-bold text-ink" title={l.item_name}>
                        {l.item_name} {l.quantity > 1 ? `(x${l.quantity})` : ''}
                      </h4>
                      <p className="text-xs text-ink-muted">
                        Người bán: <strong className="text-ink-secondary">{l.seller_name}</strong>
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-xs font-extrabold">
                        {l.price_mlc > 0 && (
                          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                            <Coins className="h-3.5 w-3.5" />
                            {formatNumber(l.price_mlc)} MLC
                          </span>
                        )}
                        {l.price_mld > 0 && (
                          <span className="inline-flex items-center gap-1 text-sky-600 dark:text-cyan-400">
                            <Gem className="h-3.5 w-3.5" />
                            {l.price_mld} MLD
                          </span>
                        )}
                      </div>

                      {isMine ? (
                        <button
                          type="button"
                          disabled={busyId === l.id}
                          onClick={() => void handleCancelListing(l)}
                          className="btn-secondary min-h-[38px] px-3 text-xs font-semibold text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Gỡ xuống
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === l.id}
                          onClick={() => void handleBuyListing(l)}
                          className="btn-accent min-h-[38px] px-3.5 text-xs font-bold"
                        >
                          {busyId === l.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Tag className="h-3.5 w-3.5" />}
                          Mua ngay
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <section className="grid gap-4 lg:grid-cols-2">
          {/* Incoming Offers */}
          <div className="card space-y-3 p-4">
            <h3 className="text-sm font-extrabold text-ink">
              Đề nghị gửi đến bạn ({incomingTrades.length})
            </h3>
            {incomingTrades.length === 0 ? (
              <p className="rounded-xl bg-surface-muted/50 p-4 text-center text-xs text-ink-muted">
                Chưa có đề nghị trao đổi nào gửi đến bạn.
              </p>
            ) : (
              incomingTrades.map((t) => (
                <div key={t.id} className="space-y-2.5 rounded-xl border border-line bg-surface-muted/30 p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-ink">Từ: {t.from_user_name}</span>
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                      Chờ xác nhận
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-surface p-2">
                      <p className="text-[10px] font-bold text-emerald-600">Bạn sẽ nhận</p>
                      {t.offer_items.map((it) => (
                        <p key={it.item_id} className="truncate font-semibold text-ink">
                          • {it.item_name || resolveCatalogDisplay(it.item_id).name} x{it.quantity}
                        </p>
                      ))}
                      {t.offer_mlc > 0 && <p className="font-mono text-amber-600">+{formatNumber(t.offer_mlc)} MLC</p>}
                      {t.offer_mld > 0 && <p className="font-mono text-sky-600">+{formatNumber(t.offer_mld)} MLD</p>}
                    </div>
                    <div className="rounded-lg bg-surface p-2">
                      <p className="text-[10px] font-bold text-rose-600">Bạn trao đổi</p>
                      {t.request_items.map((it) => (
                        <p key={it.item_id} className="truncate font-semibold text-ink">
                          • {it.item_name || resolveCatalogDisplay(it.item_id).name} x{it.quantity}
                        </p>
                      ))}
                      {t.request_mlc > 0 && <p className="font-mono text-amber-600">{formatNumber(t.request_mlc)} MLC</p>}
                      {t.request_mld > 0 && <p className="font-mono text-sky-600">{formatNumber(t.request_mld)} MLD</p>}
                      {t.request_items.length === 0 && t.request_mlc === 0 && t.request_mld === 0 && (
                        <p className="text-ink-muted">Quà tặng trực tiếp</p>
                      )}
                    </div>
                  </div>
                  {t.note && <p className="text-[11px] italic text-ink-muted">"{t.note}"</p>}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={busyId === t.id}
                      onClick={() => void handleCancelTrade(t.id)}
                      className="btn-secondary min-h-[38px] px-3 text-xs"
                    >
                      Từ chối
                    </button>
                    <button
                      type="button"
                      disabled={busyId === t.id}
                      onClick={() => {
                        setConfirmAcceptTrade(t);
                        setConfirmStep2Checked(false);
                      }}
                      className="btn-accent min-h-[38px] px-3.5 text-xs font-bold"
                    >
                      <Check className="h-3.5 w-3.5" /> Kiểm tra & Chấp nhận
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Outgoing Offers */}
          <div className="card space-y-3 p-4">
            <h3 className="text-sm font-extrabold text-ink">
              Đề nghị bạn đã gửi ({outgoingTrades.length})
            </h3>
            {outgoingTrades.length === 0 ? (
              <p className="rounded-xl bg-surface-muted/50 p-4 text-center text-xs text-ink-muted">
                Bạn chưa gửi đề nghị trao đổi 1-1 nào.
              </p>
            ) : (
              outgoingTrades.map((t) => (
                <div key={t.id} className="space-y-2 rounded-xl border border-line bg-surface-muted/30 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-ink">Gửi đến: {t.to_user_name}</span>
                    <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                      Đang chờ đối phương
                    </span>
                  </div>
                  <p className="text-ink-secondary">
                    Gửi: {t.offer_items.map((x) => x.item_name || x.item_id).join(', ') || 'Không có vật phẩm'}
                    {t.offer_mlc > 0 ? ` · ${formatNumber(t.offer_mlc)} MLC` : ''}
                    {t.offer_mld > 0 ? ` · ${formatNumber(t.offer_mld)} MLD` : ''}
                  </p>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={busyId === t.id}
                      onClick={() => void handleCancelTrade(t.id)}
                      className="btn-secondary min-h-[36px] px-3 text-xs text-rose-600"
                    >
                      Thu hồi đề nghị
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* Create Listing Modal */}
      {listModalOpen && (
        <div
          style={{ zIndex: 'var(--z-modal, 50)' }}
          className="fixed inset-0 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setListModalOpen(false);
          }}
        >
          <form
            onSubmit={(e) => void handleCreateListing(e)}
            className="w-full max-w-md space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-ink">Đăng bán vật phẩm lên Chợ P2P</h3>
              <button
                type="button"
                onClick={() => setListModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-bold text-ink">Chọn vật phẩm trong Kho đồ</label>
                <select
                  value={sellItemId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSellItemId(id);
                    const found = ownSellableItems.find((x) => x.id === id);
                    if (found) setSellPriceMlc(found.floorMlc);
                  }}
                  className="input min-h-[42px] text-xs"
                >
                  <option value="">-- Chọn vật phẩm --</option>
                  {ownSellableItems.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name} (Bậc {it.tier} · x{it.qty})
                    </option>
                  ))}
                </select>
              </div>

              {selectedSellMeta && (
                <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-2.5 text-[11px] text-sky-800 dark:text-sky-200">
                  Khung giá hợp lệ: <strong>{formatNumber(selectedSellMeta.floorMlc)}</strong> –{' '}
                  <strong>{formatNumber(selectedSellMeta.ceilingMlc)} MLC</strong>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block font-bold text-ink">Giá bán (MLC)</label>
                  <input
                    type="number"
                    min={0}
                    value={sellPriceMlc}
                    onChange={(e) => setSellPriceMlc(Math.max(0, Number(e.target.value)))}
                    className="input min-h-[42px] font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-ink">Giá bán thêm (MLD)</label>
                  <input
                    type="number"
                    min={0}
                    value={sellPriceMld}
                    onChange={(e) => setSellPriceMld(Math.max(0, Number(e.target.value)))}
                    className="input min-h-[42px] font-mono text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-bold text-ink">Số lượng</label>
                <input
                  type="number"
                  min={1}
                  max={selectedSellMeta?.qty ?? 1}
                  value={sellQty}
                  onChange={(e) => setSellQty(Math.max(1, Number(e.target.value)))}
                  className="input min-h-[42px] font-mono text-xs"
                />
              </div>

              <div className="rounded-xl border border-line bg-surface-muted/40 p-3 space-y-1">
                <div className="flex justify-between">
                  <span className="text-ink-muted">Phí sàn ({feePercent}%):</span>
                  <span className="font-mono font-bold text-rose-600">-{formatNumber(feePreviewMlc)} MLC</span>
                </div>
                <div className="flex justify-between font-bold text-ink">
                  <span>Thực nhận khi bán thành công:</span>
                  <span className="font-mono text-emerald-600">{formatNumber(netReceiveMlc)} MLC</span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setListModalOpen(false)} className="btn-secondary min-h-[42px] px-4 text-xs">
                Hủy
              </button>
              <button
                type="submit"
                disabled={!sellItemId || busyId === 'create_listing'}
                className="btn-accent min-h-[42px] px-5 text-xs font-bold"
              >
                {busyId === 'create_listing' ? 'Đang đăng...' : 'Xác nhận niêm yết'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create 1-1 Trade Modal */}
      {tradeModalOpen && (
        <div
          style={{ zIndex: 'var(--z-modal, 50)' }}
          className="fixed inset-0 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTradeModalOpen(false);
          }}
        >
          <form
            onSubmit={(e) => void handleCreateTrade(e)}
            className="w-full max-w-md space-y-3.5 rounded-2xl border border-line bg-surface p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-ink">Tạo đề nghị trao đổi 1-1</h3>
              <button
                type="button"
                onClick={() => setTradeModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-bold text-ink">Chọn bạn bè trao đổi</label>
                <select
                  value={tradeTargetUserId}
                  onChange={(e) => setTradeTargetUserId(e.target.value)}
                  className="input min-h-[42px] text-xs"
                >
                  <option value="">-- Chọn bạn bè --</option>
                  {friends.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.full_name} (@{f.username})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block font-bold text-ink">Vật phẩm bạn đưa ra (tùy chọn)</label>
                <select
                  value={tradeOfferItemId}
                  onChange={(e) => setTradeOfferItemId(e.target.value)}
                  className="input min-h-[42px] text-xs"
                >
                  <option value="">Không kèm vật phẩm</option>
                  {ownSellableItems.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name} (Bậc {it.tier})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block font-bold text-ink">Bạn gửi MLC</label>
                  <input
                    type="number"
                    min={0}
                    value={tradeOfferMlc}
                    onChange={(e) => setTradeOfferMlc(Math.max(0, Number(e.target.value)))}
                    className="input min-h-[40px] font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-ink">Bạn gửi MLD</label>
                  <input
                    type="number"
                    min={0}
                    value={tradeOfferMld}
                    onChange={(e) => setTradeOfferMld(Math.max(0, Number(e.target.value)))}
                    className="input min-h-[40px] font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block font-bold text-ink">Yêu cầu nhận MLC</label>
                  <input
                    type="number"
                    min={0}
                    value={tradeReqMlc}
                    onChange={(e) => setTradeReqMlc(Math.max(0, Number(e.target.value)))}
                    className="input min-h-[40px] font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-ink">Yêu cầu nhận MLD</label>
                  <input
                    type="number"
                    min={0}
                    value={tradeReqMld}
                    onChange={(e) => setTradeReqMld(Math.max(0, Number(e.target.value)))}
                    className="input min-h-[40px] font-mono text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-bold text-ink">Lời nhắn kèm theo</label>
                <input
                  type="text"
                  maxLength={120}
                  value={tradeNote}
                  onChange={(e) => setTradeNote(e.target.value)}
                  placeholder="VD: Đổi khung lấy MLC ôn thi nhé!"
                  className="input min-h-[40px] text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setTradeModalOpen(false)} className="btn-secondary min-h-[42px] px-4 text-xs">
                Hủy
              </button>
              <button
                type="submit"
                disabled={busyId === 'create_trade'}
                className="btn-accent min-h-[42px] px-5 text-xs font-bold"
              >
                Gửi đề nghị trao đổi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 2-Step Confirmation Modal for Accepting Trade */}
      {confirmAcceptTrade && (
        <div
          style={{ zIndex: 'var(--z-modal, 50)' }}
          className="fixed inset-0 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm"
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-amber-500/50 bg-surface p-5 shadow-2xl">
            <h3 className="text-base font-extrabold text-ink">Xác nhận giao dịch 1-1 (2 bước)</h3>
            <p className="text-xs text-ink-secondary">
              Vui lòng kiểm tra kỹ tài sản trao đổi với <strong>{confirmAcceptTrade.from_user_name}</strong>. Sau khi xác nhận, hệ thống chuyển tài sản tức thì và không thể hoàn tác.
            </p>
            <div className="rounded-xl border border-line bg-surface-muted/40 p-3 text-xs space-y-1">
              <p>
                <strong>Bạn nhận:</strong>{' '}
                {confirmAcceptTrade.offer_items.map((x) => `${x.item_name || x.item_id} x${x.quantity}`).join(', ') || 'Không có vật phẩm'}
                {confirmAcceptTrade.offer_mlc > 0 ? ` + ${formatNumber(confirmAcceptTrade.offer_mlc)} MLC` : ''}
                {confirmAcceptTrade.offer_mld > 0 ? ` + ${formatNumber(confirmAcceptTrade.offer_mld)} MLD` : ''}
              </p>
              <p>
                <strong>Bạn gửi:</strong>{' '}
                {confirmAcceptTrade.request_items.map((x) => `${x.item_name || x.item_id} x${x.quantity}`).join(', ') || 'Không có vật phẩm'}
                {confirmAcceptTrade.request_mlc > 0 ? ` + ${formatNumber(confirmAcceptTrade.request_mlc)} MLC` : ''}
                {confirmAcceptTrade.request_mld > 0 ? ` + ${formatNumber(confirmAcceptTrade.request_mld)} MLD` : ''}
              </p>
            </div>

            <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-line p-2.5 text-xs">
              <input
                type="checkbox"
                checked={confirmStep2Checked}
                onChange={(e) => setConfirmStep2Checked(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-accent-600"
              />
              <span className="text-ink">
                Bước 2: Tôi đã kiểm tra đầy đủ vật phẩm và số dư MLC/MLD, đồng ý hoàn tất giao dịch này.
              </span>
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAcceptTrade(null)}
                className="btn-secondary min-h-[42px] px-4 text-xs"
              >
                Quay lại
              </button>
              <button
                type="button"
                disabled={!confirmStep2Checked || busyId === confirmAcceptTrade.id}
                onClick={() => void handleConfirmAcceptTrade()}
                className="btn-accent min-h-[42px] px-5 text-xs font-bold disabled:opacity-50"
              >
                {busyId === confirmAcceptTrade.id ? 'Đang xử lý...' : 'Khóa & Hoàn tất giao dịch'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MarketplacePanel;
