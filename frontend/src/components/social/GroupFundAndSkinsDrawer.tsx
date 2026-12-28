import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Coins,
  Gem,
  Loader2,
  Palette,
  PiggyBank,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { V7_CHAT_ROOM_SKINS, type ChatRoomSkinSpecV7 } from '@/catalog/v7CatalogData';
import { useEconomy } from '@/contexts/EconomyContext';
import { useToast } from '@/contexts/ToastContext';
import { playSfx } from '@/effects/soundEngine';
import { formatDateTime } from '@/lib/format';
import {
  activateFundBuffV7,
  contributeFundV7,
  fetchFundV7,
  unlockFundSkinV7,
  type GroupFundStateV7,
} from '@/lib/apiV7ShopSocial';

export interface GroupFundAndSkinsProps {
  open: boolean;
  scope: 'class' | 'community';
  targetId: string;
  targetName: string;
  onClose: () => void;
  onSkinChanged?: (skinId: string) => void;
}

export const GroupFundAndSkinsDrawer: React.FC<GroupFundAndSkinsProps> = ({
  open,
  scope,
  targetId,
  targetName,
  onClose,
  onSkinChanged,
}) => {
  const { wallet, refreshWallet } = useEconomy();
  const toast = useToast();

  const [fund, setFund] = useState<GroupFundStateV7 | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [amountMlc, setAmountMlc] = useState(200);
  const [amountMld, setAmountMld] = useState(0);
  const [note, setNote] = useState('');

  const loadFund = useCallback(async () => {
    if (!targetId) return;
    setLoading(true);
    try {
      const res = await fetchFundV7(scope, targetId);
      setFund(res);
      if (res.active_skin_id) onSkinChanged?.(res.active_skin_id);
    } catch {
      setFund({
        scope,
        target_id: targetId,
        balance_mlc: 0,
        balance_mld: 0,
        active_skin_id: 'default',
        unlocked_skins: ['default'],
        active_buff: null,
        ledger: [],
      });
    } finally {
      setLoading(false);
    }
  }, [scope, targetId, onSkinChanged]);

  useEffect(() => {
    if (open) void loadFund();
  }, [open, loadFund]);

  if (!open) return null;

  const handleContribute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || (amountMlc <= 0 && amountMld <= 0)) return;
    const userMld = wallet.mld_balance ?? wallet.mlg_balance ?? 0;
    if (wallet.balance < amountMlc || userMld < amountMld) {
      toast.warning('Số dư ví cá nhân chưa đủ để đóng góp mức này.');
      return;
    }
    setBusy('contribute');
    try {
      const res = await contributeFundV7(scope, targetId, {
        amount_mlc: Math.max(0, Math.round(amountMlc)),
        amount_mld: Math.max(0, Math.round(amountMld)),
        note: note.trim() || undefined,
      });
      setFund(res);
      setNote('');
      playSfx('coin');
      toast.success('Cảm ơn bạn đã đóng góp vào quỹ chung!');
      void refreshWallet();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể đóng góp quỹ lúc này.');
    } finally {
      setBusy(null);
    }
  };

  const handleSkinAction = async (skin: ChatRoomSkinSpecV7) => {
    if (busy) return;
    setBusy(`skin:${skin.id}`);
    try {
      const res = await unlockFundSkinV7(scope, targetId, skin.id);
      setFund(res);
      onSkinChanged?.(res.active_skin_id || skin.id);
      playSfx('unlock');
      toast.success(`Đã áp dụng giao diện phòng "${skin.name}"!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Quỹ chưa đủ để mở khóa giao diện này.');
    } finally {
      setBusy(null);
    }
  };

  const handleActivateBuff = async () => {
    if (busy) return;
    setBusy('buff');
    try {
      const res = await activateFundBuffV7(scope, targetId, 'boost_20_2h');
      setFund(res);
      playSfx('upgrade_t4');
      toast.success('Đã kích hoạt Buff +20% EXP & MLC trong 2 giờ cho toàn bộ thành viên!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Quỹ cần tối thiểu 500 MLC để kích hoạt Buff.');
    } finally {
      setBusy(null);
    }
  };

  const unlockedSkins = new Set(fund?.unlocked_skins || ['default']);

  return (
    <div
      style={{ zIndex: 'var(--z-modal, 50)' }}
      className="fixed inset-0 flex justify-end bg-black/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-lg flex-col border-l border-line bg-surface shadow-2xl">
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-accent-600">
              <PiggyBank className="h-3.5 w-3.5" />
              {scope === 'class' ? 'Quỹ Lớp & Giao Diện' : 'Quỹ Cộng Đồng & Skin Phòng'}
            </span>
            <h3 className="truncate text-base font-extrabold text-ink">{targetName}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng quỹ"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
          {loading && !fund ? (
            <div className="flex items-center justify-center py-12 text-xs text-ink-muted">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Đang tải quỹ & giao diện...
            </div>
          ) : (
            <>
              {/* Fund Balance & Class Buff Card */}
              <div className="rounded-2xl border border-amber-400/40 bg-gradient-to-br from-amber-500/10 via-surface to-sky-500/10 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold text-ink-muted">Số dư quỹ hiện tại</p>
                    <div className="mt-1 flex items-center gap-4 font-mono text-lg font-extrabold">
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                        <Coins className="h-4 w-4" />
                        {(fund?.balance_mlc ?? 0).toLocaleString('vi-VN')} MLC
                      </span>
                      <span className="inline-flex items-center gap-1 text-sky-600 dark:text-cyan-400">
                        <Gem className="h-4 w-4" />
                        {(fund?.balance_mld ?? 0).toLocaleString('vi-VN')} MLD
                      </span>
                    </div>
                  </div>
                </div>

                {fund?.active_buff ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200">
                    <span className="flex items-center gap-1.5 font-bold">
                      <Zap className="h-4 w-4 text-emerald-500" />
                      Đang bật: {fund.active_buff.label || `+${fund.active_buff.bonus_percent}% EXP & MLC`}
                    </span>
                    <span className="font-mono text-[11px]">
                      Hết lúc {formatDateTime(fund.active_buff.expires_at)}
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busy === 'buff'}
                    onClick={() => void handleActivateBuff()}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-fuchsia-600 px-4 text-xs font-extrabold text-white shadow-sm hover:brightness-110 disabled:opacity-50"
                  >
                    {busy === 'buff' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Zap className="h-4 w-4" />
                    )}
                    Kích hoạt Buff +20% EXP & MLC trong 2 giờ (500 MLC từ quỹ)
                  </button>
                )}
              </div>

              {/* Contribute Form */}
              <form onSubmit={(e) => void handleContribute(e)} className="card space-y-3 p-4 text-xs">
                <p className="font-extrabold text-ink">Đóng góp vào quỹ chung</p>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-ink-muted">Số MLC</label>
                    <input
                      type="number"
                      min={0}
                      step={50}
                      value={amountMlc}
                      onChange={(e) => setAmountMlc(Math.max(0, Number(e.target.value)))}
                      className="input min-h-[40px] font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-ink-muted">Số MLD</label>
                    <input
                      type="number"
                      min={0}
                      value={amountMld}
                      onChange={(e) => setAmountMld(Math.max(0, Number(e.target.value)))}
                      className="input min-h-[40px] font-mono text-xs"
                    />
                  </div>
                </div>
                <input
                  type="text"
                  maxLength={80}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Lời nhắn đóng góp (tùy chọn)..."
                  className="input min-h-[40px] text-xs"
                />
                <button
                  type="submit"
                  disabled={busy === 'contribute'}
                  className="btn-accent min-h-[42px] w-full text-xs font-bold"
                >
                  {busy === 'contribute' ? 'Đang chuyển vào quỹ...' : 'Xác nhận đóng góp'}
                </button>
              </form>

              {/* Unlockable Animated Chat Room Skins */}
              <div className="space-y-2.5">
                <h4 className="flex items-center gap-1.5 text-sm font-extrabold text-ink">
                  <Palette className="h-4 w-4 text-fuchsia-600" />
                  Giao Diện Phòng Chat Động
                </h4>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {V7_CHAT_ROOM_SKINS.map((skin) => {
                    const isUnlocked = skin.cost_mlc === 0 && skin.cost_mld === 0 || unlockedSkins.has(skin.id);
                    const isActive = (fund?.active_skin_id || 'default') === skin.id;
                    return (
                      <div
                        key={skin.id}
                        className={`card flex flex-col justify-between overflow-hidden p-3 ${
                          isActive ? 'ring-2 ring-emerald-500' : ''
                        }`}
                      >
                        <div className="space-y-2">
                          <div
                            className="flex h-12 items-center justify-between rounded-xl px-3 text-white shadow-inner"
                            style={{ background: skin.previewGradient }}
                          >
                            <span className="rounded-full bg-black/35 px-2 py-0.5 text-[10px] font-bold">
                              {skin.badgeText}
                            </span>
                            {isActive && <Check className="h-4 w-4 text-white" />}
                          </div>
                          <div>
                            <p className="text-xs font-bold text-ink">{skin.name}</p>
                            <p className="text-[11px] text-ink-muted">{skin.description}</p>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={busy === `skin:${skin.id}` || isActive}
                          onClick={() => void handleSkinAction(skin)}
                          className={`mt-2.5 min-h-[38px] w-full rounded-xl px-3 text-[11px] font-bold transition-colors ${
                            isActive
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : isUnlocked
                              ? 'btn-secondary'
                              : 'btn-accent'
                          }`}
                        >
                          {isActive ? (
                            'Đang áp dụng'
                          ) : isUnlocked ? (
                            'Chọn giao diện này'
                          ) : (
                            <>
                              <Sparkles className="mr-1 inline h-3.5 w-3.5" />
                              Mở ({skin.cost_mlc.toLocaleString('vi-VN')} MLC
                              {skin.cost_mld > 0 ? ` + ${skin.cost_mld} MLD` : ''})
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Transparent Ledger */}
              <div className="space-y-2">
                <h4 className="text-sm font-extrabold text-ink">
                  Sổ Thu Chi Minh Bạch ({fund?.ledger?.length ?? 0})
                </h4>
                {!fund?.ledger || fund.ledger.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line p-4 text-center text-xs text-ink-muted">
                    Chưa có giao dịch quỹ nào được ghi nhận.
                  </p>
                ) : (
                  <div className="divide-y divide-line rounded-xl border border-line">
                    {fund.ledger.slice(0, 20).map((entry) => (
                      <div key={entry.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                        <div className="min-w-0">
                          <p className="truncate font-bold text-ink">{entry.display_name}</p>
                          <p className="truncate text-[11px] text-ink-muted">
                            {entry.note ||
                              (entry.action === 'contribute'
                                ? 'Đóng góp quỹ'
                                : entry.action === 'unlock_skin'
                                ? 'Mở khóa giao diện phòng'
                                : 'Kích hoạt Buff lớp')}
                          </p>
                        </div>
                        <div className="shrink-0 text-right font-mono text-[11px] font-bold">
                          {entry.amount_mlc !== 0 && (
                            <p className={entry.amount_mlc > 0 ? 'text-emerald-600' : 'text-rose-600'}>
                              {entry.amount_mlc > 0 ? '+' : ''}
                              {entry.amount_mlc.toLocaleString('vi-VN')} MLC
                            </p>
                          )}
                          {entry.amount_mld !== 0 && (
                            <p className={entry.amount_mld > 0 ? 'text-sky-600' : 'text-rose-600'}>
                              {entry.amount_mld > 0 ? '+' : ''}
                              {entry.amount_mld} MLD
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default GroupFundAndSkinsDrawer;
