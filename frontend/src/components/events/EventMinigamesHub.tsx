import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  Clock,
  Coins,
  Flame,
  Gem,
  Gift,
  Loader2,
  Play,
  RefreshCw,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  attackBossRaid,
  checkinStreakSurvival,
  getBossRaidState,
  getEventsHubV7,
  submitSpeedBlitzResult,
  type BossRaidState,
  type EventsHubV7Response,
  type SpeedBlitzQuestionItem,
  type StreakSurvivalState,
} from '@/lib/apiV7TeacherAdmin';
import { useAuth } from '@/contexts/AuthContext';
import { useEconomy } from '@/contexts/EconomyContext';
import { useToast } from '@/contexts/ToastContext';

const LOCAL_BLITZ_QUESTIONS: SpeedBlitzQuestionItem[] = [
  {
    id: 'sb_1',
    subject: 'Toán học',
    prompt: 'Đạo hàm của hàm số y = x³ - 3x² + 2 tại điểm x = 2 là bao nhiêu?',
    options: ['0', '2', '4', '6'],
    correct_index: 0,
  },
  {
    id: 'sb_2',
    subject: 'Vật lý',
    prompt: 'Đơn vị đo cường độ dòng điện trong hệ SI là gì?',
    options: ['Vôn (V)', 'Ampe (A)', 'Ôm (Ω)', 'Oát (W)'],
    correct_index: 1,
  },
  {
    id: 'sb_3',
    subject: 'Hóa học',
    prompt: 'Số hiệu nguyên tử của nguyên tố Oxy (O) trong bảng tuần hoàn là:',
    options: ['6', '7', '8', '16'],
    correct_index: 2,
  },
  {
    id: 'sb_4',
    subject: 'Toán học',
    prompt: 'Giá trị của log₂(32) bằng:',
    options: ['4', '5', '6', '8'],
    correct_index: 1,
  },
  {
    id: 'sb_5',
    subject: 'Tiếng Anh',
    prompt: 'Chọn dạng đúng: "She ___ studying for the national exam since 7 AM."',
    options: ['is', 'was', 'has been', 'will be'],
    correct_index: 2,
  },
  {
    id: 'sb_6',
    subject: 'Sinh học',
    prompt: 'Bào quan nào được mệnh danh là "nhà máy năng lượng" của tế bào nhân thực?',
    options: ['Ribôxôm', 'Ti thể', 'Bộ máy Gôngi', 'Lizôxôm'],
    correct_index: 1,
  },
  {
    id: 'sb_7',
    subject: 'Toán học',
    prompt: 'Tổng 3 góc trong một tam giác phẳng luôn bằng:',
    options: ['90°', '180°', '270°', '360°'],
    correct_index: 1,
  },
  {
    id: 'sb_8',
    subject: 'Lịch sử',
    prompt: 'Chiến thắng Điện Biên Phủ lừng lẫy năm châu diễn ra vào năm nào?',
    options: ['1945', '1950', '1954', '1975'],
    correct_index: 2,
  },
  {
    id: 'sb_9',
    subject: 'Vật lý',
    prompt: 'Tốc độ truyền ánh sáng trong chân không xấp xỉ:',
    options: ['3 × 10⁶ m/s', '3 × 10⁸ m/s', '3 × 10⁵ m/s', '340 m/s'],
    correct_index: 1,
  },
  {
    id: 'sb_10',
    subject: 'Tin học',
    prompt: 'Số nhị phân 1010₂ tương ứng với giá trị nào ở hệ thập phân?',
    options: ['8', '10', '12', '14'],
    correct_index: 1,
  },
];

const DEFAULT_STREAK_MILESTONES: StreakSurvivalState = {
  current_day: 0,
  max_days: 7,
  checked_in_today: false,
  milestones: [
    { day: 1, label: 'Khởi động', reward_mlc: 120, reward_mld: 1, claimed: false, unlocked: false },
    { day: 2, label: 'Bền bỉ', reward_mlc: 180, reward_mld: 1, claimed: false, unlocked: false },
    { day: 3, label: 'Tăng tốc', reward_mlc: 260, reward_mld: 2, reward_item_label: 'Rương Bạc', claimed: false, unlocked: false },
    { day: 4, label: 'Kỷ luật', reward_mlc: 340, reward_mld: 2, claimed: false, unlocked: false },
    { day: 5, label: 'Đột phá', reward_mlc: 450, reward_mld: 3, reward_item_label: 'Rương Vàng', claimed: false, unlocked: false },
    { day: 6, label: 'Kiên định', reward_mlc: 600, reward_mld: 4, claimed: false, unlocked: false },
    { day: 7, label: 'Bất Bại', reward_mlc: 1000, reward_mld: 8, reward_item_label: 'Phù hiệu Chuỗi Bất Bại', claimed: false, unlocked: false },
  ],
};

const BLITZ_DURATION_SEC = 45;

export const EventMinigamesHub: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const { syncNow } = useEconomy();
  const toast = useToast();

  const [activeGame, setActiveGame] = useState<'speed_blitz' | 'boss_raid' | 'streak_survival'>(
    'speed_blitz'
  );
  const [hub, setHub] = useState<EventsHubV7Response | null>(null);
  const [loadingHub, setLoadingHub] = useState(true);

  // Speed Blitz interactive state
  const [blitzPhase, setBlitzPhase] = useState<'idle' | 'playing' | 'finished'>('idle');
  const [blitzQuestions, setBlitzQuestions] = useState<SpeedBlitzQuestionItem[]>(LOCAL_BLITZ_QUESTIONS);
  const [blitzIdx, setBlitzIdx] = useState(0);
  const [blitzTimeLeft, setBlitzTimeLeft] = useState(BLITZ_DURATION_SEC);
  const [blitzCorrect, setBlitzCorrect] = useState(0);
  const [blitzCombo, setBlitzCombo] = useState(0);
  const [blitzMaxCombo, setBlitzMaxCombo] = useState(0);
  const [blitzFeedback, setBlitzFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [blitzSubmitting, setBlitzSubmitting] = useState(false);
  const [blitzClaimedResult, setBlitzClaimedResult] = useState<{
    awarded_mlc: number;
    awarded_mld: number;
    combo_multiplier: number;
    score: number;
  } | null>(null);
  const blitzStartMsRef = useRef<number>(0);

  // Boss Raid interactive state
  const [boss, setBoss] = useState<BossRaidState | null>(null);
  const [bossQuizOpen, setBossQuizOpen] = useState(false);
  const [bossQuestion, setBossQuestion] = useState<SpeedBlitzQuestionItem>(LOCAL_BLITZ_QUESTIONS[0]);
  const [bossAttacking, setBossAttacking] = useState(false);
  const [lastBossHit, setLastBossHit] = useState<{
    damage: number;
    critical: boolean;
    mlc: number;
    mld: number;
    chest?: string | null;
  } | null>(null);

  // Streak Survival state
  const [streakState, setStreakState] = useState<StreakSurvivalState>(DEFAULT_STREAK_MILESTONES);
  const [checkingInStreak, setCheckingInStreak] = useState(false);

  const loadHub = useCallback(async () => {
    setLoadingHub(true);
    try {
      const res = await getEventsHubV7();
      setHub(res);
      if (Array.isArray(res.speed_blitz?.questions) && res.speed_blitz.questions.length >= 4) {
        setBlitzQuestions(res.speed_blitz.questions);
      }
      if (res.boss_raid) setBoss(res.boss_raid);
      if (res.streak_survival) setStreakState(res.streak_survival);
    } catch {
      try {
        const b = await getBossRaidState();
        setBoss(b);
      } catch {
        // Keep clean empty/initial state when offline
      }
    } finally {
      setLoadingHub(false);
    }
  }, []);

  useEffect(() => {
    void loadHub();
  }, [loadHub]);

  const finishSpeedBlitz = useCallback(
    async (finalCorrect: number, finalMaxCombo: number, totalAnswered: number) => {
      setBlitzPhase('finished');
      if (!isAuthenticated) {
        toast.info('Đăng nhập để ghi nhận điểm và nhận thưởng MLC/MLD từ Đấu Trường Tốc Độ.');
        return;
      }
      setBlitzSubmitting(true);
      try {
        const durationMs = Math.max(1000, Date.now() - blitzStartMsRef.current);
        const res = await submitSpeedBlitzResult({
          correct_count: finalCorrect,
          total_questions: Math.max(1, totalAnswered),
          max_combo: finalMaxCombo,
          duration_ms: durationMs,
        });
        setBlitzClaimedResult({
          awarded_mlc: res.awarded_mlc,
          awarded_mld: res.awarded_mld,
          combo_multiplier: res.combo_multiplier,
          score: res.score,
        });
        await syncNow();
        toast.success(
          `Hoàn thành Đấu Trường Tốc Độ! Nhận +${res.awarded_mlc.toLocaleString('vi-VN')} MLC${
            res.awarded_mld > 0 ? ` và +${res.awarded_mld} MLD` : ''
          }!`
        );
        void loadHub();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Chưa thể ghi nhận kết quả lúc này.');
      } finally {
        setBlitzSubmitting(false);
      }
    },
    [isAuthenticated, loadHub, syncNow, toast]
  );

  // Speed Blitz countdown timer
  useEffect(() => {
    if (blitzPhase !== 'playing') return;
    if (blitzTimeLeft <= 0) {
      void finishSpeedBlitz(blitzCorrect, blitzMaxCombo, blitzIdx);
      return;
    }
    const t = window.setTimeout(() => setBlitzTimeLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [blitzPhase, blitzTimeLeft, blitzCorrect, blitzMaxCombo, blitzIdx, finishSpeedBlitz]);

  const startSpeedBlitz = () => {
    const pool =
      hub?.speed_blitz?.questions && hub.speed_blitz.questions.length >= 4
        ? [...hub.speed_blitz.questions]
        : [...LOCAL_BLITZ_QUESTIONS];
    // Deterministic Fisher-Yates shuffle per run
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    setBlitzQuestions(pool);
    setBlitzIdx(0);
    setBlitzCorrect(0);
    setBlitzCombo(0);
    setBlitzMaxCombo(0);
    setBlitzFeedback(null);
    setBlitzClaimedResult(null);
    setBlitzTimeLeft(BLITZ_DURATION_SEC);
    blitzStartMsRef.current = Date.now();
    setBlitzPhase('playing');
  };

  const handleBlitzAnswer = (optionIdx: number) => {
    if (blitzPhase !== 'playing') return;
    const current = blitzQuestions[blitzIdx];
    if (!current) return;
    const isRight = optionIdx === current.correct_index;
    const nextCorrect = isRight ? blitzCorrect + 1 : blitzCorrect;
    const nextCombo = isRight ? blitzCombo + 1 : 0;
    const nextMaxCombo = Math.max(blitzMaxCombo, nextCombo);

    setBlitzCorrect(nextCorrect);
    setBlitzCombo(nextCombo);
    setBlitzMaxCombo(nextMaxCombo);
    setBlitzFeedback(isRight ? 'correct' : 'wrong');

    const nextIdx = blitzIdx + 1;
    window.setTimeout(() => {
      setBlitzFeedback(null);
      if (nextIdx >= blitzQuestions.length) {
        void finishSpeedBlitz(nextCorrect, nextMaxCombo, nextIdx);
      } else {
        setBlitzIdx(nextIdx);
      }
    }, 240);
  };

  const openBossStrikeQuiz = () => {
    const pick =
      blitzQuestions[Math.floor(Math.random() * blitzQuestions.length)] ||
      LOCAL_BLITZ_QUESTIONS[0];
    setBossQuestion(pick);
    setBossQuizOpen(true);
  };

  const handleBossQuizAnswer = async (optIdx: number) => {
    if (!isAuthenticated) {
      toast.warning('Vui lòng đăng nhập để tham gia tấn công Boss cùng toàn máy chủ.');
      return;
    }
    const isRight = optIdx === bossQuestion.correct_index;
    setBossQuizOpen(false);
    if (!isRight) {
      toast.warning('Đáp án chưa chính xác! Hãy thử tung đòn bằng câu hỏi khác nhé.');
      return;
    }
    setBossAttacking(true);
    try {
      const res = await attackBossRaid({
        damage_source: 'quiz',
        correct_count: 1,
      });
      if (res.boss) setBoss(res.boss);
      setLastBossHit({
        damage: res.damage_dealt,
        critical: res.critical,
        mlc: res.awarded_mlc,
        mld: res.awarded_mld,
        chest: res.chest_dropped,
      });
      await syncNow();
      toast.success(
        `${res.critical ? 'CHÍ MẠNG! ' : ''}Gây ${res.damage_dealt.toLocaleString('vi-VN')} sát thương lên Boss · Nhận +${res.awarded_mlc} MLC${
          res.awarded_mld > 0 ? ` + ${res.awarded_mld} MLD` : ''
        }!`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể tung đòn tấn công Boss lúc này.');
    } finally {
      setBossAttacking(false);
    }
  };

  const handleStreakCheckin = async () => {
    if (!isAuthenticated) {
      toast.warning('Đăng nhập để điểm danh Thử Thách Chuỗi Bất Bại và nhận thưởng.');
      return;
    }
    setCheckingInStreak(true);
    try {
      const res = await checkinStreakSurvival();
      if (res.streak_survival) {
        setStreakState(res.streak_survival);
      } else {
        void loadHub();
      }
      await syncNow();
      toast.success(
        `Điểm danh Chuỗi Bất Bại ngày ${res.current_day}! Nhận +${res.awarded_mlc.toLocaleString('vi-VN')} MLC${
          res.awarded_mld > 0 ? ` + ${res.awarded_mld} MLD` : ''
        }${res.awarded_item_label ? ` + ${res.awarded_item_label}` : ''}!`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Bạn đã điểm danh hôm nay hoặc chưa thể nhận thưởng.');
    } finally {
      setCheckingInStreak(false);
    }
  };

  const comboMultiplier = (1 + Math.min(2.5, blitzCombo * 0.25)).toFixed(2);
  const bossHpPct =
    boss && boss.hp_max > 0
      ? Math.max(0, Math.min(100, (boss.hp_current / boss.hp_max) * 100))
      : 0;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink">
            <Sparkles className="h-5 w-5 text-amber-500" />
            Trung tâm Minigame & Chiến Dịch Học Tập
          </h2>
          <p className="text-xs text-ink-muted">
            Chơi nhanh mỗi ngày để rèn phản xạ kiến thức, hợp sức săn Boss toàn máy chủ và giữ chuỗi bất bại.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadHub()}
          disabled={loadingHub}
          className="btn-secondary min-h-[44px] px-3 text-xs md:min-h-[36px]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingHub ? 'animate-spin' : ''}`} />
          Cập nhật
        </button>
      </div>

      {/* Responsive Scrollable Mode Tabs */}
      <div className="no-scrollbar flex flex-nowrap gap-2 overflow-x-auto pb-1">
        {[
          { id: 'speed_blitz' as const, label: 'Đấu Trường Tốc Độ', icon: Zap, tone: 'text-amber-500' },
          { id: 'boss_raid' as const, label: 'Săn Boss Toàn Server', icon: Swords, tone: 'text-rose-500' },
          { id: 'streak_survival' as const, label: 'Chuỗi Bất Bại 7 Ngày', icon: Flame, tone: 'text-emerald-500' },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeGame === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveGame(t.id)}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border px-4 py-2 text-xs font-bold transition-colors ${
                active
                  ? 'border-accent-500 bg-accent-600 text-white shadow-sm'
                  : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink'
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? 'text-white' : t.tone}`} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. SPEED BLITZ */}
      {activeGame === 'speed_blitz' && (
        <div className="card space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                <Zap className="h-3.5 w-3.5" /> Phản xạ nhanh {BLITZ_DURATION_SEC} giây
              </span>
              <h3 className="mt-1.5 text-base font-extrabold text-ink">
                Đấu Trường Tốc Độ (Speed Blitz)
              </h3>
              <p className="text-xs text-ink-muted">
                Trả lời liên tiếp các câu hỏi kiến thức tổng hợp — chuỗi đúng càng dài, hệ số thưởng càng cao!
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <div className="rounded-xl border border-line bg-surface-muted/40 px-3 py-1.5 text-center">
                <p className="text-[10px] text-ink-muted">Lượt hôm nay</p>
                <p className="font-mono font-bold text-ink">
                  {hub?.speed_blitz?.daily_attempts_used ?? 0}/{hub?.speed_blitz?.daily_attempts_max ?? 5}
                </p>
              </div>
              <div className="rounded-xl border border-line bg-surface-muted/40 px-3 py-1.5 text-center">
                <p className="text-[10px] text-ink-muted">Kỷ lục điểm</p>
                <p className="font-mono font-bold text-amber-600 dark:text-amber-400">
                  {hub?.speed_blitz?.best_score ?? 0}
                </p>
              </div>
            </div>
          </div>

          {blitzPhase === 'idle' && (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-amber-400/50 bg-amber-500/5 px-4 py-8 text-center">
              <Zap className="h-10 w-10 text-amber-500" />
              <div className="max-w-md space-y-1">
                <p className="text-sm font-bold text-ink">Sẵn sàng bứt phá trong 45 giây?</p>
                <p className="text-xs text-ink-muted">
                  Mỗi câu trả lời đúng cộng điểm và tăng hệ số Combo lên tới ×3.5. Kết quả được máy chủ xác thực và trao thưởng MLC/MLD ngay lập tức.
                </p>
              </div>
              <button
                type="button"
                onClick={startSpeedBlitz}
                className="btn-accent min-h-[44px] px-6 text-sm font-bold shadow-sm"
              >
                <Play className="h-4 w-4" /> Bắt đầu thử thách ngay
              </button>
            </div>
          )}

          {blitzPhase === 'playing' && blitzQuestions[blitzIdx] && (
            <div className="space-y-4">
              {/* Live HUD */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-muted/40 px-3.5 py-2.5 text-xs">
                <span className="inline-flex items-center gap-1.5 font-mono font-bold text-ink">
                  <Clock className={`h-4 w-4 ${blitzTimeLeft <= 10 ? 'animate-pulse text-rose-500' : 'text-accent-600'}`} />
                  Còn {blitzTimeLeft}s
                </span>
                <span className="font-semibold text-ink-secondary">
                  Câu {blitzIdx + 1}/{blitzQuestions.length} · Đúng {blitzCorrect}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 font-mono font-extrabold text-amber-700 dark:text-amber-300">
                  <Flame className="h-3.5 w-3.5" /> Combo {blitzCombo} (×{comboMultiplier})
                </span>
              </div>

              <div
                className={`rounded-2xl border p-4 transition-colors ${
                  blitzFeedback === 'correct'
                    ? 'border-emerald-500 bg-emerald-500/10'
                    : blitzFeedback === 'wrong'
                    ? 'border-rose-500 bg-rose-500/10'
                    : 'border-line bg-surface'
                }`}
              >
                <span className="badge-accent text-[10px]">
                  {blitzQuestions[blitzIdx].subject}
                </span>
                <p className="mt-2 text-base font-bold text-ink">
                  {blitzQuestions[blitzIdx].prompt}
                </p>
                <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                  {blitzQuestions[blitzIdx].options.map((opt, idx) => (
                    <button
                      key={`${blitzQuestions[blitzIdx].id}_${idx}`}
                      type="button"
                      onClick={() => handleBlitzAnswer(idx)}
                      className="flex min-h-[48px] items-center gap-2.5 rounded-xl border border-line bg-surface-muted/40 px-3.5 py-2.5 text-left text-sm font-medium text-ink transition-colors hover:border-accent-500 hover:bg-accent-500/10"
                    >
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface font-mono text-xs font-bold text-accent-600">
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span className="min-w-0 flex-1">{opt}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {blitzPhase === 'finished' && (
            <div className="space-y-4 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5 text-center">
              <Trophy className="mx-auto h-10 w-10 text-amber-500" />
              <div>
                <h4 className="text-lg font-extrabold text-ink">Hoàn thành lượt đấu!</h4>
                <p className="mt-1 text-xs text-ink-secondary">
                  Trả lời đúng <strong>{blitzCorrect}</strong> câu · Chuỗi Combo cao nhất:{' '}
                  <strong>{blitzMaxCombo}</strong>
                </p>
              </div>
              {blitzSubmitting ? (
                <div className="inline-flex items-center gap-2 text-xs text-ink-muted">
                  <Loader2 className="h-4 w-4 animate-spin" /> Đang xác thực và trao thưởng...
                </div>
              ) : blitzClaimedResult ? (
                <div className="inline-flex flex-wrap items-center justify-center gap-3 rounded-xl border border-amber-400/50 bg-surface px-4 py-2.5 text-xs">
                  <span className="font-mono font-bold text-ink">
                    Điểm: {blitzClaimedResult.score} (×{blitzClaimedResult.combo_multiplier.toFixed(2)})
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono font-extrabold text-amber-600 dark:text-amber-400">
                    <Coins className="h-3.5 w-3.5" /> +{blitzClaimedResult.awarded_mlc.toLocaleString('vi-VN')} MLC
                  </span>
                  {blitzClaimedResult.awarded_mld > 0 && (
                    <span className="inline-flex items-center gap-1 font-mono font-extrabold text-sky-600 dark:text-sky-400">
                      <Gem className="h-3.5 w-3.5" /> +{blitzClaimedResult.awarded_mld} MLD
                    </span>
                  )}
                </div>
              ) : null}
              <div>
                <button
                  type="button"
                  onClick={startSpeedBlitz}
                  className="btn-accent min-h-[44px] px-5 text-xs font-bold"
                >
                  <Play className="h-4 w-4" /> Chơi lượt tiếp theo
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. CO-OP BOSS RAID */}
      {activeGame === 'boss_raid' && (
        <div className="card space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                <Swords className="h-3.5 w-3.5" /> Hợp tác Toàn Máy Chủ
              </span>
              <h3 className="mt-1.5 text-lg font-extrabold text-ink">
                {boss?.boss_name || 'Thủ Lĩnh Tri Thức Mùa Thi'}
              </h3>
              <p className="text-xs text-ink-muted">
                {boss?.boss_title || 'Trả lời câu hỏi hoặc hoàn thành đề thi để gây sát thương chung và mở Rương Kho Báu toàn máy chủ.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <div className="rounded-xl border border-line bg-surface-muted/40 px-3 py-1.5 text-center">
                <p className="text-[10px] text-ink-muted">Chiến binh tham gia</p>
                <p className="font-mono font-bold text-ink">
                  {(boss?.total_participants ?? 0).toLocaleString('vi-VN')}
                </p>
              </div>
              <div className="rounded-xl border border-line bg-surface-muted/40 px-3 py-1.5 text-center">
                <p className="text-[10px] text-ink-muted">Sát thương của bạn</p>
                <p className="font-mono font-bold text-rose-600 dark:text-rose-400">
                  {(boss?.my_damage ?? 0).toLocaleString('vi-VN')}
                </p>
              </div>
            </div>
          </div>

          {/* Boss HP Bar */}
          <div className="space-y-2 rounded-2xl border border-rose-500/35 bg-gradient-to-br from-rose-500/10 via-amber-500/5 to-transparent p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-1.5 font-bold text-rose-700 dark:text-rose-300">
                <Shield className="h-4 w-4" /> Sinh lực Boss (HP)
              </span>
              <span className="font-mono font-extrabold tabular-nums text-ink">
                {(boss?.hp_current ?? 0).toLocaleString('vi-VN')} /{' '}
                {(boss?.hp_max ?? 100000).toLocaleString('vi-VN')} ({bossHpPct.toFixed(1)}%)
              </span>
            </div>
            <div className="h-4 w-full overflow-hidden rounded-full bg-surface-muted p-0.5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-rose-600 via-orange-500 to-amber-400 transition-all duration-500"
                style={{ width: `${Math.max(boss?.status === 'defeated' ? 0 : 2, bossHpPct)}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-ink-secondary">
              <span className="inline-flex items-center gap-1">
                <Gift className="h-3.5 w-3.5 text-amber-500" />
                Phần thưởng hạ Boss:{' '}
                <strong>
                  {boss?.reward_chest_name || 'Rương Chiến Lợi Phẩm Boss'} +{' '}
                  {(boss?.reward_mlc ?? 500).toLocaleString('vi-VN')} MLC · {boss?.reward_mld ?? 5} MLD
                </strong>
              </span>
              <span className="font-mono text-ink-muted">
                Lượt đánh hôm nay: {boss?.my_attacks_today ?? 0}/{boss?.max_attacks_today ?? 10}
              </span>
            </div>
          </div>

          {lastBossHit && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/50 bg-amber-500/10 px-3.5 py-2.5 text-xs">
              <span className="font-bold text-ink">
                {lastBossHit.critical ? '⚡ Đòn Chí Mạng! ' : '⚔️ Trúng đích! '}
                Gây -{lastBossHit.damage.toLocaleString('vi-VN')} HP cho Boss
              </span>
              <span className="font-mono font-bold text-amber-700 dark:text-amber-300">
                +{lastBossHit.mlc} MLC{lastBossHit.mld > 0 ? ` · +${lastBossHit.mld} MLD` : ''}
                {lastBossHit.chest ? ` · Rớt ${lastBossHit.chest}` : ''}
              </span>
            </div>
          )}

          {/* Boss Attack Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={bossAttacking || boss?.status === 'defeated'}
              onClick={openBossStrikeQuiz}
              className="btn-accent min-h-[44px] px-4 text-xs font-bold"
            >
              {bossAttacking ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Swords className="h-4 w-4" />
              )}
              {boss?.status === 'defeated'
                ? 'Boss đã bị hạ gục!'
                : 'Giải câu hỏi để Tấn công Boss'}
            </button>
            <Link to="/exams" className="btn-secondary min-h-[44px] px-4 text-xs font-semibold">
              <Award className="h-4 w-4 text-accent-600" /> Làm đề thi gây sát thương lớn
            </Link>
          </div>

          {/* Inline Strike Quiz */}
          {bossQuizOpen && (
            <div className="space-y-3 rounded-2xl border border-accent-500/50 bg-accent-500/5 p-4">
              <p className="text-[11px] font-bold uppercase tracking-wide text-accent-600">
                Trả lời đúng để tung đòn vào Boss ({bossQuestion.subject})
              </p>
              <p className="text-sm font-bold text-ink">{bossQuestion.prompt}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {bossQuestion.options.map((opt, idx) => (
                  <button
                    key={`boss_opt_${idx}`}
                    type="button"
                    onClick={() => void handleBossQuizAnswer(idx)}
                    className="flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-left text-xs font-medium text-ink hover:border-rose-500 hover:bg-rose-500/10"
                  >
                    <span className="font-mono font-bold text-rose-600">
                      {String.fromCharCode(65 + idx)}.
                    </span>
                    <span>{opt}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Damage Leaderboard */}
          <div className="space-y-2 border-t border-line pt-3">
            <h4 className="flex items-center gap-1.5 text-sm font-bold text-ink">
              <Trophy className="h-4 w-4 text-amber-500" />
              Bảng Vàng Sát Thương Toàn Server
            </h4>
            {!boss?.top_attackers || boss.top_attackers.length === 0 ? (
              <p className="py-4 text-center text-xs text-ink-muted">
                Chưa có đòn tấn công nào trong mùa Boss này — hãy là người khai hỏa đầu tiên!
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {boss.top_attackers.slice(0, 10).map((row) => (
                  <div
                    key={row.user_id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-muted/30 px-3 py-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-mono font-extrabold text-amber-600 dark:text-amber-400">
                        #{row.rank}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-ink">{row.display_name}</p>
                        <p className="text-[10px] text-ink-muted">{row.attacks} đòn đánh</p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono font-bold text-rose-600 dark:text-rose-400">
                      {row.damage.toLocaleString('vi-VN')} DMG
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. STREAK SURVIVAL */}
      {activeGame === 'streak_survival' && (
        <div className="card space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                <Flame className="h-3.5 w-3.5" /> Thử thách {streakState.max_days} ngày liên tiếp
              </span>
              <h3 className="mt-1.5 text-base font-extrabold text-ink">
                Thử Thách Chuỗi Bất Bại (Streak Survival)
              </h3>
              <p className="text-xs text-ink-muted">
                Duy trì học tập và điểm danh mỗi ngày để mở khóa các mốc Kim Cương MLD, Rương Quà và Phù hiệu độc quyền.
              </p>
            </div>
            <button
              type="button"
              disabled={checkingInStreak || streakState.checked_in_today}
              onClick={() => void handleStreakCheckin()}
              className="btn-accent min-h-[44px] px-4 text-xs font-bold"
            >
              {checkingInStreak ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : streakState.checked_in_today ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <Flame className="h-4 w-4" />
              )}
              {streakState.checked_in_today
                ? `Đã điểm danh ngày ${streakState.current_day}`
                : `Điểm danh nhận quà Ngày ${Math.min(streakState.max_days, streakState.current_day + 1)}`}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
            {streakState.milestones.map((m) => {
              const isCurrentNext =
                !streakState.checked_in_today && m.day === streakState.current_day + 1;
              return (
                <div
                  key={m.day}
                  className={`flex flex-col justify-between rounded-2xl border p-3 text-center text-xs ${
                    m.claimed
                      ? 'border-emerald-500/50 bg-emerald-500/10'
                      : isCurrentNext
                      ? 'border-amber-500 bg-amber-500/10 ring-1 ring-amber-400'
                      : 'border-line bg-surface-muted/30'
                  }`}
                >
                  <div>
                    <p className="font-mono text-[10px] font-bold uppercase text-ink-muted">
                      Ngày {m.day}
                    </p>
                    <p className="mt-0.5 font-bold text-ink">{m.label}</p>
                  </div>
                  <div className="my-2 space-y-1 font-mono text-[11px]">
                    <p className="font-bold text-amber-600 dark:text-amber-400">
                      +{m.reward_mlc} MLC
                    </p>
                    {m.reward_mld > 0 && (
                      <p className="font-bold text-sky-600 dark:text-sky-400">
                        +{m.reward_mld} MLD
                      </p>
                    )}
                    {m.reward_item_label && (
                      <p className="rounded bg-accent-500/15 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-accent-700 dark:text-accent-300">
                        {m.reward_item_label}
                      </p>
                    )}
                  </div>
                  <div>
                    {m.claimed ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Đã nhận
                      </span>
                    ) : isCurrentNext ? (
                      <span className="text-[10px] font-bold text-amber-600">Sẵn sàng</span>
                    ) : (
                      <span className="text-[10px] text-ink-muted">Chưa mở</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
