import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  Coins,
  Loader2,
  PartyPopper,
  Sparkles,
  X,
} from 'lucide-react';
import { formatNumber } from '@/lib/format';
import {
  normalizeAnswerFxKey,
  normalizeCelebrationFxKey,
  normalizeExamThemeSkinKey,
  normalizeTimerSkinKey,
  normalizeTransitionFxKey,
  type ExamEquippedLoadout,
  type ExamShopItem,
} from '@/types';

const SAMPLE_QUESTIONS = [
  {
    id: 'sample-1',
    number: 1,
    content: 'Giá trị của đạo hàm hàm số f(x) = x³ − 3x + 2 tại điểm x = 2 bằng bao nhiêu?',
    options: ['6', '9', '12', '3'],
  },
  {
    id: 'sample-2',
    number: 2,
    content: 'Một vật dao động điều hòa với tần số góc ω = 2π (rad/s). Chu kì dao động của vật là:',
    options: ['0,5 giây', '1,0 giây', '2,0 giây', '4,0 giây'],
  },
];

const RARITY_LABELS_VI: Record<string, { label: string; color: string; bg: string }> = {
  common: { label: 'Phổ thông', color: '#475569', bg: 'rgba(100,116,139,0.14)' },
  rare: { label: 'Hiếm', color: '#0284C7', bg: 'rgba(2,132,199,0.14)' },
  epic: { label: 'Sử thi', color: '#9333EA', bg: 'rgba(147,51,234,0.14)' },
  legendary: { label: 'Huyền thoại', color: '#D97706', bg: 'rgba(217,119,6,0.16)' },
  mythic: { label: 'Thần thoại', color: '#DB2777', bg: 'rgba(219,39,119,0.16)' },
};

const CELEBRATION_DOTS: Record<string, string[]> = {
  default: ['#10B981', '#4F46E5', '#F59E0B', '#38BDF8'],
  'gold-confetti': ['#F59E0B', '#FDE047', '#FBBF24', '#FFFBEB'],
  aurora: ['#22D3EE', '#A855F7', '#34D399', '#818CF8'],
  'galaxy-fireworks': ['#EC4899', '#6366F1', '#FBBF24', '#22D3EE'],
};

interface ExamThemeLivePreviewModalProps {
  open: boolean;
  item: ExamShopItem | null;
  equipped: ExamEquippedLoadout;
  owned: boolean;
  isEquipped: boolean;
  busy?: boolean;
  onClose: () => void;
  onBuy: (item: ExamShopItem) => void;
  onEquip: (item: ExamShopItem) => void;
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function ExamThemeLivePreviewModal({
  open,
  item,
  equipped,
  owned,
  isEquipped,
  busy = false,
  onClose,
  onBuy,
  onEquip,
}: ExamThemeLivePreviewModalProps) {
  const [sampleIdx, setSampleIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(1);
  const [clockSec, setClockSec] = useState(44 * 60 + 59);
  const [celebrating, setCelebrating] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSampleIdx(0);
    setSelectedOpt(1);
    setClockSec(44 * 60 + 59);
    setCelebrating(item?.category === 'celebration_effect');

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const timer = window.setInterval(() => {
      setClockSec((prev) => (prev > 0 ? prev - 1 : 45 * 60));
    }, 1000);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearInterval(timer);
    };
  }, [open, item?.id, item?.category, onClose]);

  if (!open || !item) return null;

  const themeSkin =
    item.category === 'exam_theme'
      ? normalizeExamThemeSkinKey(item.skin_key || item.id)
      : normalizeExamThemeSkinKey(equipped.exam_theme);

  const answerFx =
    item.category === 'answer_effect'
      ? normalizeAnswerFxKey(item.skin_key || item.id)
      : normalizeAnswerFxKey(equipped.answer_effect);

  const transitionFx =
    item.category === 'transition_effect'
      ? normalizeTransitionFxKey(item.skin_key || item.id)
      : normalizeTransitionFxKey(equipped.transition_effect);

  const timerSkin =
    item.category === 'timer_skin' || item.category === 'timer_style'
      ? normalizeTimerSkinKey(item.skin_key || item.id)
      : normalizeTimerSkinKey(equipped.timer_skin ?? equipped.timer_style);

  const celebrationFx =
    item.category === 'celebration_effect'
      ? normalizeCelebrationFxKey(item.skin_key || item.id)
      : normalizeCelebrationFxKey(equipped.celebration_effect);

  const rarityInfo = RARITY_LABELS_VI[item.rarity] || RARITY_LABELS_VI.common;
  const q = SAMPLE_QUESTIONS[sampleIdx];
  const celebColors = CELEBRATION_DOTS[celebrationFx] || CELEBRATION_DOTS.default;

  return (
    <div
      className="no-print fixed inset-0 z-[95] flex items-end justify-center bg-zinc-950/60 md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Xem thử ${item.name}`}
      onClick={onClose}
    >
      <div
        className="animate-sheet-up flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-line bg-surface text-ink shadow-2xl md:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                style={{ backgroundColor: rarityInfo.bg, color: rarityInfo.color }}
              >
                {rarityInfo.label}
              </span>
              <span className="text-[11px] font-medium text-ink-muted">
                Phòng thi mẫu tương tác thật
              </span>
            </div>
            <h2 className="truncate text-base font-bold text-ink sm:text-lg">{item.name}</h2>
            <p className="text-xs text-ink-muted">{item.description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted hover:text-ink"
            aria-label="Đóng xem thử"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Interactive Exam Preview Stage */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <div
            className="exam-room-shell space-y-4 rounded-2xl border border-line p-4"
            data-exam-theme={themeSkin}
            data-answer-fx={answerFx}
            data-transition-fx={transitionFx}
            data-timer-skin={timerSkin}
          >
            {/* Top Sample Exam Bar with Live Ticking Timer */}
            <div className="card flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-ink">
                  Đề thi mẫu tương tác — MetaLearn
                </p>
                <p className="text-[11px] text-ink-muted">
                  Bấm thử các đáp án A/B/C/D để trải nghiệm trực tiếp
                </p>
              </div>
              <div className="exam-timer-pill flex items-center gap-1.5 rounded-lg border border-line bg-surface-muted px-3 py-1 font-mono text-sm font-bold tabular-nums text-ink">
                <Clock className="h-3.5 w-3.5" />
                {formatClock(clockSec)}
              </div>
            </div>

            {/* Sample Question Card */}
            <div
              key={`${q.id}-${sampleIdx}`}
              className="card exam-q-card exam-q-focused space-y-3.5 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex h-6 items-center rounded-md bg-ink px-2 font-mono text-xs font-semibold text-ink-inverse">
                  Câu {q.number}
                </span>
                <span className="text-[11px] text-ink-muted">Trắc nghiệm mẫu</span>
              </div>

              <p className="text-sm font-medium leading-relaxed text-ink">{q.content}</p>

              <div className="grid gap-2 sm:grid-cols-2">
                {q.options.map((opt, idx) => {
                  const selected = selectedOpt === idx;
                  const letter = String.fromCharCode(65 + idx);
                  return (
                    <button
                      key={`${q.id}-${idx}`}
                      type="button"
                      onClick={() => setSelectedOpt(idx)}
                      className={`flex min-h-[46px] items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors ${
                        selected
                          ? 'exam-opt-selected-fx border-accent-500 bg-accent-50 text-ink dark:bg-accent-950/45'
                          : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted'
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border font-mono text-xs font-bold ${
                          selected
                            ? 'border-accent-600 bg-accent-600 text-white'
                            : 'border-line-strong bg-surface-muted text-ink'
                        }`}
                      >
                        {letter}
                      </span>
                      <span className="min-w-0 flex-1 font-medium">{opt}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interactive Stage Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setSampleIdx((i) => (i + 1) % SAMPLE_QUESTIONS.length);
                  setSelectedOpt(null);
                }}
                className="btn-secondary min-h-[38px] px-3 py-1.5 text-xs"
              >
                Chuyển câu mẫu
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCelebrating((c) => !c)}
                className="btn-secondary min-h-[38px] px-3 py-1.5 text-xs"
              >
                <PartyPopper className="h-3.5 w-3.5 text-amber-500" />
                {celebrating ? 'Ẩn ăn mừng mẫu' : 'Thử ăn mừng nộp bài'}
              </button>
            </div>

            {/* Optional Celebration Preview Strip */}
            {celebrating && (
              <div
                data-celebration-fx={celebrationFx}
                className="exam-celebration-hero relative overflow-hidden rounded-xl border border-line bg-surface p-4 text-center"
              >
                <div className="mb-2 flex justify-center gap-1.5" aria-hidden="true">
                  {celebColors.map((hex, i) => (
                    <span
                      key={i}
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
                <p className="inline-flex items-center gap-1.5 text-sm font-bold text-ink">
                  <Sparkles className="h-4 w-4 text-amber-500" />
                  Chúc mừng! Bạn đạt 9,5 / 10 điểm
                </p>
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  Hiệu ứng ăn mừng hiển thị rực rỡ ngay khi hoàn thành bài thi đạt điểm cao.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] md:pb-3.5">
          <div>
            <p className="text-[11px] text-ink-muted">Giá vật phẩm</p>
            <p className="inline-flex items-center gap-1 font-mono text-base font-bold text-amber-600 dark:text-amber-400">
              {item.price_mlc <= 0 ? (
                <span className="text-status-success">Miễn phí</span>
              ) : (
                <>
                  <Coins className="h-4 w-4" />
                  {formatNumber(item.price_mlc)} MLC
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary min-h-[42px] px-4 text-xs"
            >
              Đóng
            </button>
            {isEquipped ? (
              <span className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-status-success/35 bg-status-success/10 px-4 text-xs font-bold text-status-success">
                <Check className="h-4 w-4" />
                Đang sử dụng
              </span>
            ) : owned ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => onEquip(item)}
                className="btn-accent min-h-[42px] px-5 text-xs font-semibold"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Trang bị ngay
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => onBuy(item)}
                className="btn-accent min-h-[42px] px-5 text-xs font-semibold"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Coins className="h-4 w-4" />}
                Mua ngay · {formatNumber(item.price_mlc)} MLC
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
