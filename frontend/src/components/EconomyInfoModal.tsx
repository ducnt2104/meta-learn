import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDownRight,
  ArrowUpCircle,
  ArrowUpRight,
  Coins,
  Crown,
  Gem,
  Info,
  Loader2,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  Trophy,
  X,
} from 'lucide-react';
import { getEconomyInfo } from '@/lib/api';
import { formatDateTime, formatExactNumber } from '@/lib/format';
import type { EconomyInfoResponse } from '@/types';

export type EconomyInfoTab = 'overview' | 'mld' | 'ledger';

export interface EconomyInfoModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: EconomyInfoTab;
}

const REASON_LABELS: Record<string, string> = {
  daily_checkin: 'Điểm danh hằng ngày',
  exam_submit: 'Hoàn thành bài thi',
  exam_high_score: 'Điểm cao bài thi (≥80%)',
  complete_module: 'Hoàn thành học phần',
  pomodoro_complete: 'Phiên tập trung 25 phút',
  mistake_review: 'Ôn tập Sổ tay câu sai',
  practice_combo: 'Chuỗi trả lời đúng',
  lab_challenge: 'Thử thách mô phỏng tương tác',
  quest_reward: 'Nhận thưởng nhiệm vụ',
  quest_milestone: 'Mở rương mốc ngày',
  giftcode_redeem: 'Đổi mã quà tặng',
  mail_reward: 'Nhận quà hòm thư',
  shop_purchase: 'Mua vật phẩm Cửa hàng',
  mystery_box: 'Mở rương kho báu',
  cosmetic_upgrade: 'Nâng Bậc vật phẩm VIP',
  group_space_upgrade: 'Đóng góp nâng cấp Nhóm học',
  admin_adjustment: 'Điều chỉnh từ Quản trị viên',
  economy_rebase: 'Chuẩn hóa mặt bằng giá trị Xu',
};

const MLD_FIVE_UTILITIES = [
  {
    icon: ArrowUpCircle,
    tone: 'text-fuchsia-500 bg-fuchsia-500/15',
    title: '1. Nâng Bậc vật phẩm Tối Thượng (Bậc 1 → Bậc 4)',
    desc: 'Kết hợp MLC + MLD để tiến hóa Khung đại diện, Hiệu ứng giao diện & Vật phẩm VIP lên Bậc 2 (350 MLC + 2 MLD), Bậc 3 (800 MLC + 5 MLD) và Bậc 4 Tối Thượng (1.800 MLC + 12 MLD) với hào quang kim cương độc quyền.',
  },
  {
    icon: Gem,
    tone: 'text-sky-500 bg-sky-500/15',
    title: '2. Kho Báu Kim Cương (MLD Vault)',
    desc: 'Mở khóa các Vật phẩm Độc bản Thần thoại, Đá Nâng Bậc và Rương Kho Báu cao cấp chỉ mở bằng Kim Cương Tri Thức (MLD) — không thể cày lặp để giữ nguyên giá trị danh giá.',
  },
  {
    icon: Crown,
    tone: 'text-amber-500 bg-amber-500/15',
    title: '3. Đặc quyền Phòng thi & Phòng tự học VIP',
    desc: 'Mở khóa không gian Phòng tự học VIP, giao diện phòng thi cao cấp, nhạc nền Độc bản và hiệu ứng ăn mừng nổi bật khi đạt điểm cao.',
  },
  {
    icon: ShieldCheck,
    tone: 'text-emerald-500 bg-emerald-500/15',
    title: '4. Khiên Bảo Vệ Chuỗi & Hiệu ứng chữ Danh hiệu tùy biến',
    desc: 'Đổi Khiên Bảo Vệ Chuỗi dài hạn bảo toàn chuỗi điểm danh và mở khóa Hiệu ứng chữ Danh hiệu ánh kim/cực quang hiển thị trên BXH và cộng đồng.',
  },
  {
    icon: Trophy,
    tone: 'text-indigo-500 bg-indigo-500/15',
    title: '5. Nguồn kiếm MLD minh bạch hoàn toàn từ thực lực học tập',
    desc: 'Kiếm MLD từ Top 1–3 bảng xếp hạng bài thi & đấu trường (+3 đến +10 MLD), chuỗi phiên Pomodoro tập trung sâu, ôn tập sạch Sổ tay câu sai, hoàn thành 100% Nhiệm vụ ngày (+2 MLD) và đạt mốc chuỗi 7/14/30 ngày.',
  },
] as const;

export const EconomyInfoModal: React.FC<EconomyInfoModalProps> = ({
  open,
  onClose,
  initialTab = 'overview',
}) => {
  const [data, setData] = useState<EconomyInfoResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<EconomyInfoTab>(initialTab);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    void getEconomyInfo()
      .then((res) => {
        if (alive) setData(res);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      alive = false;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const dailyEarned = data?.user_status?.daily_mlc_earned ?? 0;
  const dailyCap = data?.user_status?.daily_mlc_cap ?? 600;
  const dailyPct = Math.min(100, Math.round((dailyEarned / Math.max(1, dailyCap)) * 100));
  const userMldBalance = data?.user_status?.mld_balance ?? data?.user_status?.mlg_balance ?? 0;

  return createPortal(
    <div
      className="no-print fixed inset-0 z-[96] flex items-end justify-center bg-zinc-950/60 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Bảng minh bạch giá trị Xu và Kim Cương Tri Thức"
      onClick={onClose}
    >
      <div
        className="animate-scale-in flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-2xl border border-line bg-surface text-ink shadow-2xl sm:max-w-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-cyan-400">
              {tab === 'mld' ? <Gem className="h-5 w-5" /> : <Info className="h-5 w-5" />}
            </div>
            <div>
              <h2 className="text-base font-bold text-ink">
                Hệ sinh thái Xu (MLC) & Kim Cương Tri Thức (MLD)
              </h2>
              <p className="text-xs text-ink-muted">
                Quy chuẩn minh bạch, 5 công dụng cốt lõi của MLD & lịch sử biến động số dư
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink"
            aria-label="Đóng bảng minh bạch"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface-muted/40 px-5 py-2">
          <button
            type="button"
            onClick={() => setTab('mld')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'mld'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'text-ink-secondary hover:bg-surface hover:text-ink'
            }`}
          >
            <Gem className="h-3.5 w-3.5" />
            Giá trị & Cách kiếm MLD
          </button>
          <button
            type="button"
            onClick={() => setTab('overview')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'overview'
                ? 'bg-accent-600 text-white'
                : 'text-ink-secondary hover:bg-surface hover:text-ink'
            }`}
          >
            Quy chuẩn & Chống lạm phát
          </button>
          <button
            type="button"
            onClick={() => setTab('ledger')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'ledger'
                ? 'bg-accent-600 text-white'
                : 'text-ink-secondary hover:bg-surface hover:text-ink'
            }`}
          >
            Lịch sử biến động ({data?.recent_ledger?.length ?? 0})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {loading && !data && tab !== 'mld' ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-ink-muted">
              <Loader2 className="h-4 w-4 animate-spin" />
              Đang tải thông tin kinh tế...
            </div>
          ) : tab === 'mld' ? (
            <div className="space-y-4">
              {/* MLD Hero Summary */}
              <div className="relative overflow-hidden rounded-2xl border border-sky-400/40 bg-gradient-to-br from-sky-500/12 via-indigo-500/10 to-fuchsia-500/12 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/20 px-2.5 py-0.5 text-[11px] font-bold text-sky-700 dark:text-cyan-300">
                      <Gem className="h-3.5 w-3.5" /> Kim Cương Tri Thức (MLD)
                    </span>
                    <h3 className="text-base font-extrabold text-ink">
                      Tiền tệ thành tựu danh giá — Không bán, chỉ chinh phục bằng học tập!
                    </h3>
                    <p className="text-xs text-ink-muted">
                      Mỗi viên MLD đại diện cho nỗ lực thật sự: đạt top bài thi, giữ kỷ luật Pomodoro và làm chủ kiến thức sai.
                    </p>
                  </div>
                  <div className="rounded-xl border border-sky-400/35 bg-surface/90 px-4 py-2.5 text-right shadow-sm">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                      Số dư hiện tại
                    </p>
                    <p className="font-mono text-xl font-extrabold tabular-nums text-sky-600 dark:text-cyan-300">
                      {formatExactNumber(userMldBalance)} MLD
                    </p>
                  </div>
                </div>
              </div>

              {/* All 5 MLD Utilities */}
              <div className="space-y-2.5">
                {MLD_FIVE_UTILITIES.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="flex items-start gap-3 rounded-xl border border-line bg-surface p-3.5"
                    >
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.tone}`}
                      >
                        <Icon className="h-4.5 w-4.5" />
                      </span>
                      <div className="min-w-0 space-y-1">
                        <h4 className="text-xs font-bold text-ink">{item.title}</h4>
                        <p className="text-[11px] leading-relaxed text-ink-muted">{item.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Transparent MLD Earning Table */}
              <div className="rounded-xl border border-line bg-surface-muted/40 p-3.5">
                <p className="text-xs font-bold text-ink">Bảng thưởng MLD minh bạch</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2 text-[11px]">
                  {[
                    { label: 'Top 1–3 bảng xếp hạng bài thi', amount: '+3 đến +10 MLD' },
                    { label: 'Hoàn thành 100% Nhiệm vụ ngày', amount: '+2 MLD' },
                    { label: 'Chuỗi học tập 7 / 14 / 30 ngày', amount: '+3 / +6 / +15 MLD' },
                    { label: 'Hoàn thành 4 phiên Pomodoro / ngày', amount: '+1 MLD' },
                    { label: 'Ôn tập sạch Sổ tay câu sai (≥10 câu)', amount: '+1 MLD' },
                    { label: 'Sự kiện & Mã quà tặng đặc biệt', amount: '+2 đến +20 MLD' },
                  ].map((row) => (
                    <div
                      key={row.label}
                      className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface px-2.5 py-2"
                    >
                      <span className="text-ink-secondary">{row.label}</span>
                      <span className="shrink-0 font-mono font-bold text-sky-600 dark:text-cyan-300">
                        {row.amount}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : tab === 'overview' ? (
            <div className="space-y-4">
              {/* Benchmark Banner */}
              <div className="rounded-xl border border-amber-300/70 bg-amber-50/70 p-3.5 dark:border-amber-800/60 dark:bg-amber-950/30">
                <p className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                  <Sparkles className="h-4 w-4" />
                  Định chuẩn giá trị rõ ràng
                </p>
                <p className="mt-1 text-sm font-semibold text-ink">
                  {data?.benchmark ||
                    '100 MLC ≈ 1 bài luyện tập/đề thi đạt chuẩn hoặc 1 phiên học tập trung 25 phút'}
                </p>
              </div>

              {/* Current User Balance & Daily Cap Meter */}
              {data?.user_status && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-line bg-surface-muted/40 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                        <Coins className="h-4 w-4" /> Xu Học tập (MLC)
                      </span>
                      <span className="font-mono text-base font-extrabold tabular-nums text-ink">
                        {formatExactNumber(data.user_status.mlc_balance)} MLC
                      </span>
                    </div>
                    <div className="mt-2.5 space-y-1">
                      <div className="flex justify-between text-[11px] text-ink-muted">
                        <span>Hạn mức tác vụ lặp hôm nay</span>
                        <span className="font-mono font-semibold text-ink">
                          {dailyEarned}/{dailyCap} MLC
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-500 transition-all"
                          style={{ width: `${dailyPct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-line bg-surface-muted/40 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-600 dark:text-cyan-400">
                        <Gem className="h-4 w-4" /> Kim Cương Tri Thức (MLD)
                      </span>
                      <span className="font-mono text-base font-extrabold tabular-nums text-ink">
                        {formatExactNumber(userMldBalance)} MLD
                      </span>
                    </div>
                    <p className="mt-2 text-[11px] text-ink-muted">
                      Tiền tệ thành tựu hiếm — dùng nâng Bậc 2→4 Tối Thượng, mở Kho Báu Kim Cương và đặc quyền VIP.
                    </p>
                  </div>
                </div>
              )}

              {/* Dual Currency Breakdown */}
              <div className="grid gap-3 sm:grid-cols-2">
                {(data?.currencies || []).map((cur) => {
                  const isDiamond = cur.code === 'MLD' || cur.code === 'MLG';
                  const displayName = isDiamond
                    ? 'Kim Cương Tri Thức (MLD)'
                    : cur.name;
                  return (
                    <div
                      key={cur.code}
                      className="space-y-2.5 rounded-xl border border-line bg-surface p-3.5"
                    >
                      <div className="flex items-center gap-2">
                        {isDiamond ? (
                          <Gem className="h-4 w-4 text-sky-500" />
                        ) : (
                          <Coins className="h-4 w-4 text-amber-500" />
                        )}
                        <h3 className="text-xs font-bold text-ink">{displayName}</h3>
                      </div>
                      <p className="text-[11px] leading-relaxed text-ink-muted">
                        {cur.description.replace(/MLG/g, 'MLD').replace(/Ngọc Tri Thức/g, 'Kim Cương Tri Thức')}
                      </p>
                      <div>
                        <p className="text-[11px] font-semibold text-ink">Nguồn kiếm hợp lệ:</p>
                        <ul className="mt-1 space-y-1 text-[11px] text-ink-secondary">
                          {cur.sources.map((s) => (
                            <li key={s.label} className="flex items-start justify-between gap-2">
                              <span>• {s.label.replace(/MLG/g, 'MLD')}</span>
                              <span className="shrink-0 font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                                {s.amount.replace(/MLG/g, 'MLD')}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold text-ink">Cách sử dụng:</p>
                        <ul className="mt-1 space-y-0.5 text-[11px] text-ink-muted">
                          {cur.uses.map((u) => (
                            <li key={u}>
                              • {u.replace(/MLG/g, 'MLD').replace(/Ngọc Tri Thức/g, 'Kim Cương Tri Thức')}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Anti-Inflation Rules */}
              <div className="rounded-xl border border-line bg-surface-muted/35 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Cơ chế Chống lạm phát & Công bằng học tập
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {(data?.anti_inflation?.diminishing_returns || []).map((step) => (
                    <div
                      key={step.attempt}
                      className="rounded-lg border border-line bg-surface p-2.5 text-[11px]"
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span className="text-ink">Lần {step.attempt}</span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                            step.percent === 100
                              ? 'bg-emerald-500/15 text-emerald-600'
                              : step.percent === 25
                              ? 'bg-amber-500/15 text-amber-600'
                              : 'bg-zinc-500/15 text-ink-muted'
                          }`}
                        >
                          {step.percent}%
                        </span>
                      </div>
                      <p className="mt-1 text-ink-muted">{step.label}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {!data?.recent_ledger?.length ? (
                <div className="rounded-xl border border-dashed border-line py-10 text-center text-xs text-ink-muted">
                  Chưa có giao dịch biến động số dư gần đây.
                </div>
              ) : (
                data.recent_ledger.map((row) => {
                  const deltaMld = row.delta_mld ?? row.delta_mlg ?? 0;
                  const isPositive = row.delta_mlc > 0 || deltaMld > 0;
                  return (
                    <div
                      key={row.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface p-3 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            isPositive
                              ? 'bg-emerald-500/15 text-emerald-600'
                              : 'bg-rose-500/15 text-rose-600'
                          }`}
                        >
                          {isPositive ? (
                            <ArrowUpRight className="h-4 w-4" />
                          ) : (
                            <ArrowDownRight className="h-4 w-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink">
                            {REASON_LABELS[row.reason] || row.reason}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
                            <span>{formatDateTime(row.created_at)}</span>
                            {typeof row.diminishing_factor === 'number' &&
                              row.diminishing_factor < 1 && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                  <TrendingDown className="h-3 w-3" />
                                  {Math.round(row.diminishing_factor * 100)}%
                                </span>
                              )}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right font-mono">
                        {row.delta_mlc !== 0 && (
                          <p
                            className={`text-xs font-bold tabular-nums ${
                              row.delta_mlc > 0 ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          >
                            {row.delta_mlc > 0 ? '+' : ''}
                            {formatExactNumber(row.delta_mlc)} MLC
                          </p>
                        )}
                        {deltaMld !== 0 && (
                          <p
                            className={`text-xs font-bold tabular-nums ${
                              deltaMld > 0 ? 'text-sky-600 dark:text-cyan-300' : 'text-rose-600'
                            }`}
                          >
                            {deltaMld > 0 ? '+' : ''}
                            {formatExactNumber(deltaMld)} MLD
                          </p>
                        )}
                        <p className="text-[10px] text-ink-muted tabular-nums">
                          Sau GD: {formatExactNumber(row.balance_mlc_after)} MLC
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
