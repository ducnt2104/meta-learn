import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  CheckCircle2,
  Coins,
  Gem,
  Gift,
  Loader2,
  Package,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { ApiError, redeemGiftcode } from '@/lib/api';
import { useEconomy } from '@/contexts/EconomyContext';
import { useAudioOptional } from '@/contexts/AudioContext';
import { useToast } from '@/contexts/ToastContext';
import { playSfx, type SfxEventName } from '@/effects/soundEngine';
import { formatNumber } from '@/lib/format';
import type { MailRewards } from '@/types';

export interface GiftcodeRedeemModalProps {
  open: boolean;
  onClose: () => void;
  onRedeemed?: (rewards: MailRewards) => void;
}

type ExtendedGiftRewards = MailRewards & {
  mld?: number;
  mlg?: number;
  title?: string | null;
};

const CELEBRATION_SPARKLES = [
  { left: '12%', top: '16%', color: '#F59E0B', delay: '0ms', size: 10 },
  { left: '26%', top: '8%', color: '#38BDF8', delay: '80ms', size: 8 },
  { left: '48%', top: '6%', color: '#A855F7', delay: '40ms', size: 11 },
  { left: '72%', top: '10%', color: '#10B981', delay: '120ms', size: 9 },
  { left: '86%', top: '20%', color: '#F43F5E', delay: '60ms', size: 10 },
  { left: '18%', top: '72%', color: '#FBBF24', delay: '140ms', size: 8 },
  { left: '82%', top: '70%', color: '#60A5FA', delay: '100ms', size: 9 },
  { left: '50%', top: '82%', color: '#34D399', delay: '160ms', size: 8 },
];

function mapGiftcodeError(err: unknown): string {
  if (err instanceof ApiError) {
    const code = (err.code || '').toUpperCase();
    if (code === 'RATE_LIMITED' || err.status === 429) {
      return 'Bạn nhập mã quá nhanh. Vui lòng đợi một lát rồi thử lại.';
    }
    if (code === 'ALREADY_CLAIMED' || code === 'ALREADY_REDEEMED') {
      return 'Bạn đã sử dụng mã quà tặng này trước đó.';
    }
    if (code === 'EXPIRED' || code === 'CODE_EXPIRED') {
      return 'Mã quà tặng đã hết hạn sử dụng.';
    }
    if (code === 'NOT_STARTED') {
      return 'Mã quà tặng chưa tới thời gian kích hoạt.';
    }
    if (code === 'MAX_USES_REACHED' || code === 'OUT_OF_STOCK') {
      return 'Mã quà tặng đã hết lượt quy đổi.';
    }
    if (code === 'INVALID_CODE' || err.status === 404) {
      return 'Mã quà tặng không tồn tại hoặc đã bị tắt.';
    }
    return err.message;
  }
  return err instanceof Error ? err.message : 'Không thể đổi mã quà tặng lúc này.';
}

export function GiftcodeRedeemModal({ open, onClose, onRedeemed }: GiftcodeRedeemModalProps) {
  const { refreshWallet, triggerTaskCelebration } = useEconomy();
  const audio = useAudioOptional();
  const toast = useToast();

  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [claimedRewards, setClaimedRewards] = useState<ExtendedGiftRewards | null>(null);
  const [burstVisible, setBurstVisible] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setClaimedRewards(null);
    setBurstVisible(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.trim().toUpperCase();
    if (cleaned.length < 3) {
      setErrorMsg('Vui lòng nhập mã quà tặng hợp lệ (tối thiểu 3 ký tự).');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await redeemGiftcode(cleaned);
      const rewards = (res.rewards || {}) as ExtendedGiftRewards;
      setClaimedRewards(rewards);
      setBurstVisible(true);
      setCode('');
      void refreshWallet();
      triggerTaskCelebration();
      if (audio) {
        audio.playSfx('gift_open' as SfxEventName);
      } else {
        playSfx('gift_open' as SfxEventName);
      }
      toast.success(res.message || 'Mở hộp quà thành công!');
      onRedeemed?.(rewards);
    } catch (err) {
      setErrorMsg(mapGiftcodeError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const mldAmount = claimedRewards ? (claimedRewards.mld ?? claimedRewards.mlg ?? 0) : 0;

  return createPortal(
    <div
      className="no-print fixed inset-0 z-[95] flex items-end justify-center bg-zinc-950/60 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Nhập mã quà tặng"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up relative w-full overflow-hidden rounded-t-2xl border border-line bg-surface p-5 pb-safe text-ink shadow-2xl sm:max-w-md sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <Gift className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-ink">Nhập mã quà tặng</h2>
              <p className="text-xs text-ink-muted">
                Nhận Xu Học tập (MLC), Kim Cương Tri Thức (MLD) và vật phẩm Cửa hàng
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink"
            aria-label="Đóng hộp nhập mã quà tặng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {claimedRewards ? (
          <div className="space-y-4">
            <div className="relative overflow-hidden rounded-2xl border border-amber-400/70 bg-gradient-to-br from-amber-50/90 via-emerald-50/70 to-sky-50/80 p-5 text-center shadow-inner dark:border-amber-500/50 dark:from-amber-950/40 dark:via-emerald-950/35 dark:to-sky-950/40">
              {/* Vibrant GPU-only sparkle burst (transform + opacity) */}
              {burstVisible && (
                <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                  {CELEBRATION_SPARKLES.map((sp, i) => (
                    <span
                      key={i}
                      className="absolute animate-ping rounded-full opacity-80 motion-reduce:hidden"
                      style={{
                        left: sp.left,
                        top: sp.top,
                        width: sp.size,
                        height: sp.size,
                        backgroundColor: sp.color,
                        animationDelay: sp.delay,
                        animationDuration: '1.35s',
                      }}
                    />
                  ))}
                </div>
              )}

              <div className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-lg ring-4 ring-amber-400/25">
                <Gift className="h-7 w-7 animate-bounce motion-reduce:animate-none" />
              </div>

              <p className="relative mt-3 flex items-center justify-center gap-1.5 text-base font-extrabold text-ink">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                Mở hộp quà thành công!
              </p>
              <p className="relative mt-0.5 text-xs text-ink-muted">
                Toàn bộ phần thưởng đã được cộng ngay vào tài khoản của bạn.
              </p>

              <div className="relative mt-4 flex flex-wrap justify-center gap-2 text-xs">
                {Boolean(claimedRewards.mlc && claimedRewards.mlc > 0) && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/15 px-3 py-1 font-mono font-bold text-amber-800 dark:text-amber-300">
                    <Coins className="h-3.5 w-3.5" />+
                    {formatNumber(claimedRewards.mlc)} MLC
                  </span>
                )}
                {mldAmount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/50 bg-sky-500/15 px-3 py-1 font-mono font-bold text-sky-700 dark:text-cyan-300">
                    <Gem className="h-3.5 w-3.5" />+
                    {formatNumber(mldAmount)} MLD
                  </span>
                )}
                {Boolean(claimedRewards.exp && claimedRewards.exp > 0) && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-indigo-400/40 bg-indigo-500/15 px-3 py-1 font-mono font-bold text-indigo-700 dark:text-indigo-300">
                    <Sparkles className="h-3.5 w-3.5" />+{claimedRewards.exp} EXP
                  </span>
                )}
                {Boolean(claimedRewards.ai_boost && claimedRewards.ai_boost > 0) && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/40 bg-violet-500/15 px-3 py-1 font-mono font-bold text-violet-700 dark:text-violet-300">
                    <Zap className="h-3.5 w-3.5" />+{claimedRewards.ai_boost} Lượt AI
                  </span>
                )}
                {claimedRewards.title && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/40 bg-rose-500/15 px-3 py-1 font-semibold text-rose-700 dark:text-rose-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    Danh hiệu: {claimedRewards.title}
                  </span>
                )}
              </div>

              {Array.isArray(claimedRewards.items) && claimedRewards.items.length > 0 && (
                <div className="relative mt-3 rounded-xl border border-line/70 bg-surface/80 p-2.5 text-left">
                  <p className="flex items-center gap-1 text-[11px] font-bold text-ink">
                    <Package className="h-3.5 w-3.5 text-accent-600" />
                    Vật phẩm đã mở khóa ({claimedRewards.items.length}):
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {claimedRewards.items.map((it) => (
                      <span
                        key={it}
                        className="rounded-lg bg-accent-500/15 px-2 py-0.5 text-[11px] font-semibold text-accent-700 dark:text-accent-300"
                      >
                        {it}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setClaimedRewards(null);
                  setBurstVisible(false);
                }}
                className="btn-secondary text-xs"
              >
                Nhập mã khác
              </button>
              <button type="button" onClick={onClose} className="btn-accent text-xs">
                Hoàn tất
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label htmlFor="giftcode-input" className="label">
                Mã quà tặng
              </label>
              <input
                id="giftcode-input"
                type="text"
                autoFocus
                autoComplete="off"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.toUpperCase());
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="VD: METALEARN2026"
                className="input py-2.5 text-center font-mono text-base font-bold uppercase tracking-widest"
              />
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/35 dark:text-rose-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={onClose} className="btn-secondary text-xs">
                Đóng
              </button>
              <button
                type="submit"
                disabled={submitting || code.trim().length < 3}
                className="btn-accent text-xs"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Đang mở quà...
                  </>
                ) : (
                  <>
                    <Gift className="h-3.5 w-3.5" /> Đổi mã ngay
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}
