import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart3,
  BookMarked,
  BookOpen,
  BookX,
  CalendarCheck2,
  ChevronDown,
  Clock,
  Coins,
  Edit3,
  Eye,
  EyeOff,
  FileCheck2,
  FilePlus2,
  Flame,
  FlaskConical,
  GraduationCap,
  KeyRound,
  LayoutGrid,
  Plus,
  QrCode,
  ShoppingBag,
  Sparkles,
  Target,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import { Layout } from '@/components/Layout';
import { getWasmSync } from '@/lib/wasmRuntime';
import { SkeletonDashboard } from '@/components/Skeleton';
import { EmptyState } from '@/components/EmptyState';
import { QrModal } from '@/components/QrModal';
import { ConfirmModal } from '@/components/ConfirmModal';
import { openHandbook } from '@/components/HandbookCornerWidget';
import { KnowledgeRadarCard } from '@/components/KnowledgeRadarCard';
import { MotivationLoopCard } from '@/components/MotivationLoopCard';
import { StudyPetWidget } from '@/components/shop/StudyPetWidget';
import { MiniAudioController } from '@/components/audio/MiniAudioController';
import { useAuth } from '@/contexts/AuthContext';
import { useEconomy, useRollingNumber } from '@/contexts/EconomyContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useToast } from '@/contexts/ToastContext';
import { UserAvatarWithFrame, UserBadgeTitle } from '@/effects/AvatarRenderer';
import { api, getExamsSummary, getQuests, saveDashboardLayout } from '@/lib/api';
import { fetchWithSwr } from '@/lib/swrCache';
import {
  formatDateShort,
  formatDateTime,
  formatDurationSeconds,
  formatNumber,
  formatScore,
} from '@/lib/format';
import {
  isTeacherOrAboveRole,
  type ClassItem,
  type DashboardLayoutConfig,
  type DashboardWidgetId,
  type Exam,
  type LearningPath,
  type QuestItem,
  type SubmissionResult,
} from '@/types';

const DASHBOARD_LAYOUT_KEY = 'metalearn_dashboard_layout_v3';

const DEFAULT_WIDGET_ORDER: DashboardWidgetId[] = [
  'daily_pet',
  'knowledge_radar',
  'daily_quests',
  'fsrs_due',
  'mini_audio',
  'class_progress',
];

const WIDGET_LABELS: Record<DashboardWidgetId, string> = {
  daily_pet: 'Mục tiêu ngày & Thú cưng học tập',
  knowledge_radar: 'Bản đồ năng lực học tập',
  daily_quests: 'Nhiệm vụ hằng ngày',
  fsrs_due: 'Lịch ôn thông minh & Hạn nộp',
  mini_audio: 'Trình phát âm thanh & Nhạc nền',
  class_progress: 'Tiến bộ điểm số & Lớp học',
};

function loadSavedDashboardLayout(): DashboardLayoutConfig {
  try {
    const raw = localStorage.getItem(DASHBOARD_LAYOUT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DashboardLayoutConfig>;
      const validOrder = (parsed.order || []).filter((id): id is DashboardWidgetId =>
        DEFAULT_WIDGET_ORDER.includes(id)
      );
      for (const id of DEFAULT_WIDGET_ORDER) {
        if (!validOrder.includes(id)) validOrder.push(id);
      }
      const hidden = (parsed.hidden || []).filter((id): id is DashboardWidgetId =>
        DEFAULT_WIDGET_ORDER.includes(id)
      );
      return { order: validOrder, hidden };
    }
  } catch {
    // ignore storage error
  }
  return { order: [...DEFAULT_WIDGET_ORDER], hidden: [] };
}

interface OverviewResponse {
  focus?: {
    total_sessions: number;
    total_effective_seconds: number;
    avg_purity_percent: number;
    streak_days: number;
  };
  mastery_by_subject?: Array<{ subject: string; avg_score: number; attempts: number }>;
  upcoming_deadlines?: Array<{
    assignment_id: string;
    class_id: string;
    class_name: string;
    title: string;
    kind: string;
    due_at: string;
    exam_share_code?: string | null;
  }>;
  sm2_due_items?: Array<{
    id: string;
    topic: string;
    concept: string;
    interval_days: number;
    ease_factor: number;
  }>;
}

interface HeroFocusAction {
  eyebrow: string;
  title: string;
  description: string;
  ctaLabel: string;
  ctaTo: string;
  tone: 'urgent' | 'review' | 'continue' | 'diagnose';
}

export function StudentDashboardPage() {
  const { user } = useAuth();
  const { isDark } = useTheme();
  const {
    wallet,
    checkedInToday,
    streakMultiplier,
    nextCheckinReward,
    dailyCheckin,
    effectToggles,
    getItemTier,
  } = useEconomy();
  const displayBalance = useRollingNumber(wallet.balance, 460);
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [submissions, setSubmissions] = useState<SubmissionResult[]>([]);
  const [paths, setPaths] = useState<LearningPath[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [myExams, setMyExams] = useState<Exam[]>([]);
  const [dailyQuests, setDailyQuests] = useState<QuestItem[]>([]);
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [qrExam, setQrExam] = useState<Exam | null>(null);
  const [deleteExamTarget, setDeleteExamTarget] = useState<Exam | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const [layoutCfg, setLayoutCfg] = useState<DashboardLayoutConfig>(() =>
    loadSavedDashboardLayout()
  );

  const persistLayout = (next: DashboardLayoutConfig) => {
    setLayoutCfg(next);
    try {
      localStorage.setItem(DASHBOARD_LAYOUT_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    void saveDashboardLayout(next).catch((err) => {
      console.warn('Could not persist dashboard layout remotely:', err);
    });
  };

  const toggleWidgetVisibility = (id: DashboardWidgetId) => {
    const isHidden = layoutCfg.hidden.includes(id);
    const hidden = isHidden
      ? layoutCfg.hidden.filter((x) => x !== id)
      : [...layoutCfg.hidden, id];
    persistLayout({ ...layoutCfg, hidden });
  };

  const moveWidget = (id: DashboardWidgetId, delta: -1 | 1) => {
    const idx = layoutCfg.order.indexOf(id);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= layoutCfg.order.length) return;
    const order = [...layoutCfg.order];
    [order[idx], order[target]] = [order[target], order[idx]];
    persistLayout({ ...layoutCfg, order });
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [subRes, pathRes, clsRes, exRes, ovRes, qRes] = await Promise.allSettled([
        fetchWithSwr(
          'dashboard:submissions:mine',
          () =>
            api.get<SubmissionResult[] | { submissions?: SubmissionResult[] }>(
              '/api/submissions/mine?summary=true'
            ),
          { staleTimeMs: 45_000, persistIdb: true }
        ),
        api.get<LearningPath[] | { paths?: LearningPath[] }>('/api/learning/paths'),
        api.get<ClassItem[] | { classes?: ClassItem[] }>('/api/classes'),
        getExamsSummary({ limit: 40, include_questions: false }),
        fetchWithSwr(
          'dashboard:analytics:overview',
          () => api.get<OverviewResponse>('/api/analytics/overview'),
          { staleTimeMs: 45_000, persistIdb: true }
        ),
        getQuests(),
      ]);
      if (subRes.status === 'fulfilled') {
        const val = subRes.value;
        setSubmissions(Array.isArray(val) ? val : val?.submissions || []);
      }
      if (pathRes.status === 'fulfilled') {
        const val = pathRes.value;
        setPaths(Array.isArray(val) ? val : val?.paths || []);
      }
      if (clsRes.status === 'fulfilled') {
        const val = clsRes.value;
        setClasses(Array.isArray(val) ? val : val?.classes || []);
      }
      if (exRes.status === 'fulfilled') {
        setMyExams(exRes.value.items);
      }
      if (ovRes.status === 'fulfilled' && ovRes.value) {
        setOverview(ovRes.value);
      }
      if (qRes.status === 'fulfilled' && Array.isArray(qRes.value?.daily)) {
        setDailyQuests(qRes.value.daily);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDeleteMyExam = async () => {
    if (!deleteExamTarget) return;
    try {
      await api.delete(`/api/exams/${deleteExamTarget.id}`);
      setMyExams((prev) => prev.filter((e) => e.id !== deleteExamTarget.id));
      toast.success('Đã xóa đề thi.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể xóa đề thi.');
    } finally {
      setDeleteExamTarget(null);
    }
  };

  const handleJoinClass = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (!cleaned) return;
    setJoining(true);
    try {
      await api.post('/api/classes/join', { join_code: cleaned });
      toast.success(`Đã tham gia lớp học mã ${cleaned}.`);
      setJoinCode('');
      loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Mã lớp không hợp lệ.');
    } finally {
      setJoining(false);
    }
  };

  const chartData = [...submissions]
    .filter((s) => typeof s.score === 'number')
    .reverse()
    .map((s, idx) => ({
      label:
        s.submitted_at || s.created_at
          ? formatDateShort(s.submitted_at || s.created_at)
          : `Bài ${idx + 1}`,
      score: Number(s.score),
      title: s.exam_title || 'Bài thi',
    }));

  const avgScore =
    chartData.length > 0
      ? chartData.reduce((a, b) => a + b.score, 0) / chartData.length
      : null;

  const dueReviewItems = overview?.sm2_due_items || [];
  const upcomingDeadlines = overview?.upcoming_deadlines || [];
  const masteryBySubject = overview?.mastery_by_subject || [];
  const isTeacher = isTeacherOrAboveRole(user?.role);

  const equippedFrameId = wallet.equipped.avatar_frame;
  const equippedFrameTier = equippedFrameId ? getItemTier(equippedFrameId) : 1;
  const equippedBadgeTier = wallet.equipped.badge ? getItemTier(wallet.equipped.badge) : 1;
  const equippedTitleTier = wallet.equipped.title ? getItemTier(wallet.equipped.title) : 1;

  // Single-Focus Hero Priority strictly per SOUL.md:
  // 1. Class deadline < 24h -> "Làm bài ngay"
  // 2. Spaced-repetition mistake cards due -> "Ôn nhanh 3 phút"
  // 3. In-progress learning path -> "Học tiếp chỗ đang dở"
  // 4. Fresh learner -> "Chẩn đoán lỗ hổng 5 phút"
  const primaryFocus = useMemo<HeroFocusAction>(() => {
    const nowMs = Date.now();
    const urgentDeadline = upcomingDeadlines.find((d) => {
      const dueMs = new Date(d.due_at).getTime();
      return Number.isFinite(dueMs) && dueMs > nowMs && dueMs - nowMs <= 24 * 3600 * 1000;
    });
    if (urgentDeadline) {
      return {
        eyebrow: 'Ưu tiên số 1 · Sắp hết hạn trong 24 giờ',
        title: urgentDeadline.title,
        description: `${urgentDeadline.class_name} · Hạn nộp ${formatDateTime(urgentDeadline.due_at)}`,
        ctaLabel: 'Làm bài ngay',
        ctaTo: urgentDeadline.exam_share_code
          ? `/exam/${urgentDeadline.exam_share_code}`
          : `/classes/${urgentDeadline.class_id}`,
        tone: 'urgent',
      };
    }

    if (dueReviewItems.length > 0) {
      const firstConcept = dueReviewItems[0]?.concept;
      return {
        eyebrow: 'Ưu tiên hôm nay · Giữ trí nhớ dài hạn',
        title: `Bạn có ${dueReviewItems.length} thẻ kiến thức đến lượt ôn`,
        description: firstConcept
          ? `Bắt đầu nhanh với "${firstConcept}" để củng cố kiến thức vừa học.`
          : 'Ôn gọn trong 3 phút để không quên những câu từng sai.',
        ctaLabel: 'Ôn nhanh 3 phút',
        ctaTo: '/mistakes',
        tone: 'review',
      };
    }

    const activePath = paths.find((p) => {
      const total = p.modules?.length || 0;
      const done =
        p.modules?.filter((m) => m.completed || m.status === 'completed').length || 0;
      const pct = total > 0 ? Math.round((done / total) * 100) : p.progress_percent || 0;
      return pct < 100;
    });
    if (activePath) {
      const total = activePath.modules?.length || 0;
      const done =
        activePath.modules?.filter((m) => m.completed || m.status === 'completed').length || 0;
      const pct = total > 0 ? Math.round((done / total) * 100) : activePath.progress_percent || 0;
      return {
        eyebrow: 'Lộ trình đang học dở',
        title: activePath.topic,
        description: `Đã hoàn thành ${done}/${total} bài (${pct}%). Tiếp tục ngay để giữ nhịp học tập.`,
        ctaLabel: 'Học tiếp chỗ đang dở',
        ctaTo: `/learn/${activePath.id}`,
        tone: 'continue',
      };
    }

    return {
      eyebrow: 'Bắt đầu phiên học hôm nay',
      title: 'Khám phá điểm mạnh & lấp nhanh lỗ hổng kiến thức',
      description:
        'Thực hiện bài kiểm tra chẩn đoán ngắn để nhận lộ trình học và mô phỏng 2D/3D phù hợp nhất với bạn.',
      ctaLabel: 'Chẩn đoán lỗ hổng 5 phút',
      ctaTo: '/learn',
      tone: 'diagnose',
    };
  }, [upcomingDeadlines, dueReviewItems, paths]);

  if (loading) {
    return (
      <Layout>
        <SkeletonDashboard />
      </Layout>
    );
  }

  const streakDays = overview?.focus?.streak_days ?? wallet.daily_streak ?? 0;

  return (
    <Layout>
      <div className="space-y-6">
        {/* Clean Identity Header with Equipped Avatar Frame, Tier, Badge & Title */}
        <section className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex min-w-0 items-center gap-3.5">
            <Link
              to="/profile"
              className="shrink-0 transition-transform hover:scale-[1.03]"
              title="Xem Hồ sơ học tập cá nhân"
            >
              <UserAvatarWithFrame
                size={60}
                avatarId={wallet.equipped.avatar}
                frameId={equippedFrameId}
                frameTier={equippedFrameTier}
                tier={equippedFrameTier}
                customAvatarUrl={wallet.equipped.custom_avatar_url}
                showFrame={effectToggles.avatarFrames}
                name={user?.full_name || user?.username}
                alt={user?.full_name || user?.username}
              />
            </Link>
            <div className="min-w-0 space-y-1">
              <h1 className="truncate text-xl font-bold text-ink sm:text-2xl">
                Xin chào, {user?.full_name || user?.username}
              </h1>
              <UserBadgeTitle
                badgeId={wallet.equipped.badge}
                titleId={wallet.equipped.title}
                badgeTier={equippedBadgeTier}
                titleTier={equippedTitleTier}
                size="xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex items-center gap-2 rounded-xl border border-status-warning/35 bg-status-warning/10 px-3 py-1.5"
              title={`Số dư MetaLearn Coin (MLC) và hệ số thưởng chuỗi ×${streakMultiplier.toFixed(1)}`}
            >
              <Coins className="h-4 w-4 shrink-0 text-status-warning" />
              <div className="leading-tight">
                <p className="font-mono text-sm font-bold tabular-nums text-ink">
                  {formatNumber(displayBalance)}{' '}
                  <span className="text-[11px] font-semibold text-status-warning">MLC</span>
                </p>
                <p className="text-[10px] text-ink-muted">
                  Chuỗi {wallet.daily_streak} ngày · ×{streakMultiplier.toFixed(1)}
                </p>
              </div>
              {!checkedInToday && (
                <button
                  type="button"
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    dailyCheckin({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
                  }}
                  className="ml-1 inline-flex items-center gap-1 rounded-lg bg-status-warning px-2.5 py-1 text-[11px] font-semibold text-ink-inverse hover:opacity-90"
                >
                  <CalendarCheck2 className="h-3 w-3" /> +{nextCheckinReward}
                </button>
              )}
            </div>

            {isTeacher && (
              <Link
                to="/teacher"
                className="btn-accent min-h-[38px] text-xs font-semibold shadow-sm"
              >
                <GraduationCap className="h-4 w-4" /> Góc Giảng dạy
              </Link>
            )}

            <Link to="/shop" className="btn-secondary min-h-[38px] text-xs">
              <ShoppingBag className="h-3.5 w-3.5 text-accent-600" /> Cửa hàng
            </Link>
          </div>
        </section>

        {/* SINGLE-FOCUS HERO CARD (SOUL.md: 1 Clear Primary Action Front-and-Center) */}
        <section
          data-testid="primary-focus-hero"
          className="card relative overflow-hidden border-accent-500/35 bg-surface p-6 sm:p-7"
        >
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 max-w-2xl space-y-2.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${
                  primaryFocus.tone === 'urgent'
                    ? 'bg-status-danger/15 text-status-danger'
                    : primaryFocus.tone === 'review'
                    ? 'bg-status-warning/15 text-status-warning'
                    : 'bg-accent-500/15 text-accent-600'
                }`}
              >
                {primaryFocus.tone === 'urgent' ? (
                  <Clock className="h-3.5 w-3.5" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {primaryFocus.eyebrow}
              </span>

              <h2 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">
                {primaryFocus.title}
              </h2>
              <p className="text-sm leading-relaxed text-ink-secondary">
                {primaryFocus.description}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <Link
                to={primaryFocus.ctaTo}
                className="btn-accent min-h-[44px] px-5 text-sm font-semibold shadow-sm"
              >
                {primaryFocus.ctaLabel}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/join" className="btn-secondary min-h-[44px] px-4 text-xs font-semibold">
                <KeyRound className="h-3.5 w-3.5 text-accent-600" />
                Nhập mã phòng thi
              </Link>
            </div>
          </div>

          {/* Calm Compact 3-Metric Strip + 4 Focused Learning Shortcuts */}
          <div className="mt-6 flex flex-col gap-4 border-t border-line pt-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="grid grid-cols-3 gap-3 sm:gap-5">
              <div className="min-w-0">
                <p className="flex items-center gap-1 text-[11px] text-ink-muted">
                  <Flame className="h-3.5 w-3.5 shrink-0 text-status-warning" />
                  <span className="truncate">Chuỗi học</span>
                </p>
                <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-ink sm:text-lg">
                  {streakDays} ngày
                </p>
              </div>
              <div className="min-w-0">
                <p className="truncate text-[11px] text-ink-muted">Cần ôn hôm nay</p>
                <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-accent-600 sm:text-lg">
                  {dueReviewItems.length} thẻ
                </p>
              </div>
              <div className="min-w-0">
                <p className="truncate text-[11px] text-ink-muted">Điểm trung bình</p>
                <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-status-success sm:text-lg">
                  {avgScore !== null ? formatScore(avgScore) : '—'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link to="/learn" className="btn-secondary min-h-[38px] text-xs">
                <BookOpen className="h-3.5 w-3.5 text-accent-600" /> Học bài mới
              </Link>
              <Link to="/library" className="btn-secondary min-h-[38px] text-xs">
                <FlaskConical className="h-3.5 w-3.5 text-accent-600" /> Mô phỏng 2D/3D
              </Link>
              <Link to="/mistakes" className="btn-secondary min-h-[38px] text-xs">
                <BookX className="h-3.5 w-3.5 text-accent-600" /> Sổ tay câu sai
              </Link>
              <Link to="/leaderboards" className="btn-secondary min-h-[38px] text-xs">
                <Trophy className="h-3.5 w-3.5 text-status-warning" /> Bảng xếp hạng
              </Link>
            </div>
          </div>
        </section>

        {/* Active Learning Paths Preview (Clean, Max 3 Items when Present) */}
        {paths.length > 0 && (
          <section className="card p-5">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink">Lộ trình học đang theo dõi</h2>
              <Link to="/learn" className="text-xs font-semibold text-accent-600 hover:underline">
                Xem tất cả ({paths.length}) →
              </Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {paths.slice(0, 3).map((p) => {
                const total = p.modules?.length || 0;
                const done =
                  p.modules?.filter((m) => m.completed || m.status === 'completed').length || 0;
                const pct =
                  total > 0 ? Math.round((done / total) * 100) : p.progress_percent || 0;
                return (
                  <Link
                    key={p.id}
                    to={`/learn/${p.id}`}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-surface-muted/35 p-3.5 transition-colors hover:border-accent-500"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 text-sm font-semibold text-ink">{p.topic}</p>
                      <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
                    </div>
                    <div className="space-y-1.5">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className="h-full rounded-full bg-accent-600"
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-ink-muted">
                        {done}/{total} bài · {pct}%
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* COLLAPSIBLE SECONDARY TELEMETRY & TOOLS ACCORDION */}
        <section className="card overflow-hidden">
          <button
            type="button"
            data-testid="dashboard-details-toggle"
            onClick={() => setDetailsExpanded((v) => !v)}
            aria-expanded={detailsExpanded}
            className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-surface-muted/50"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">
                Thống kê chuyên sâu, Lớp học & Tiện ích mở rộng
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                {classes.length} lớp học · {dailyQuests.length} nhiệm vụ ngày · {submissions.length}{' '}
                bài đã nộp · Thú cưng & Bản đồ năng lực
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink-secondary">
              {detailsExpanded ? 'Thu gọn' : 'Mở rộng'}
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-150 ${
                  detailsExpanded ? 'rotate-180' : ''
                }`}
              />
            </span>
          </button>

          {detailsExpanded && (
            <div className="space-y-6 border-t border-line p-5">
              {/* Compact Controls Bar inside Accordion */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to={classes.length > 0 ? `/classes/${classes[0].id}` : '/classes'}
                    className="btn-secondary min-h-[36px] text-xs"
                  >
                    <GraduationCap className="h-3.5 w-3.5 text-accent-600" /> Lớp học của tôi
                  </Link>
                  <Link to="/quests" className="btn-secondary min-h-[36px] text-xs">
                    <Target className="h-3.5 w-3.5 text-status-warning" /> Nhiệm vụ ngày
                  </Link>
                  <button
                    type="button"
                    onClick={() => openHandbook()}
                    className="btn-secondary min-h-[36px] text-xs"
                  >
                    <BookMarked className="h-3.5 w-3.5 text-accent-600" /> Sổ tay hướng dẫn
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setCustomizing((v) => !v)}
                  className={`btn-secondary min-h-[36px] text-xs ${
                    customizing ? 'border-accent-500 text-accent-600' : ''
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  {customizing ? 'Xong tùy chỉnh' : 'Tùy chỉnh khối'}
                </button>
              </div>

              {/* Motivation Loop */}
              <MotivationLoopCard />

              {/* Customizable Dashboard Widget Drawer */}
              {customizing && (
                <div className="card space-y-2.5 border-accent-500/40 bg-accent-500/10 p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-ink">Sắp xếp & Ẩn/Hiện các khối thống kê</p>
                    <button
                      type="button"
                      onClick={() =>
                        persistLayout({ order: [...DEFAULT_WIDGET_ORDER], hidden: [] })
                      }
                      className="text-[11px] font-semibold text-accent-600 hover:underline"
                    >
                      Khôi phục mặc định
                    </button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {layoutCfg.order.map((wid, idx) => {
                      const hidden = layoutCfg.hidden.includes(wid);
                      return (
                        <div
                          key={wid}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                            hidden
                              ? 'border-dashed border-line opacity-60'
                              : 'border-line bg-surface'
                          }`}
                        >
                          <span className="truncate font-medium text-ink">
                            {WIDGET_LABELS[wid]}
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveWidget(wid, -1)}
                              className="rounded p-1 hover:bg-surface-muted disabled:opacity-30"
                              title="Đưa lên"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === layoutCfg.order.length - 1}
                              onClick={() => moveWidget(wid, 1)}
                              className="rounded p-1 hover:bg-surface-muted disabled:opacity-30"
                              title="Đưa xuống"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleWidgetVisibility(wid)}
                              className="rounded p-1 hover:bg-surface-muted"
                              title={hidden ? 'Hiện khối' : 'Ẩn khối'}
                            >
                              {hidden ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5 text-accent-600" />
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Customizable Ordered Secondary Widgets */}
              {layoutCfg.order.map((wid) => {
                if (layoutCfg.hidden.includes(wid)) return null;
                if (wid === 'daily_pet') {
                  return (
                    <div key={wid} className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="card p-4">
                          <p className="flex items-center gap-1.5 text-xs text-ink-muted">
                            <Flame className="h-3.5 w-3.5 text-status-warning" /> Thời gian tập trung
                          </p>
                          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">
                            {overview?.focus
                              ? `${(overview.focus.total_effective_seconds / 3600).toFixed(1)} giờ`
                              : '0.0 giờ'}
                          </p>
                          <p className="text-[11px] text-ink-muted">
                            Chuỗi {streakDays} ngày liên tiếp
                          </p>
                        </div>
                        <div className="card p-4">
                          <p className="text-xs text-ink-muted">Lớp học đang tham gia</p>
                          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">
                            {classes.length}
                          </p>
                          <Link
                            to="/classes"
                            className="text-[11px] font-medium text-accent-600 hover:underline"
                          >
                            Xem danh sách lớp →
                          </Link>
                        </div>
                      </div>
                      <StudyPetWidget variant="compact" />
                    </div>
                  );
                }
                if (wid === 'knowledge_radar') {
                  return <KnowledgeRadarCard key={wid} fallbackMastery={masteryBySubject} />;
                }
                if (wid === 'daily_quests') {
                  return (
                    <section key={wid} className="card space-y-3 p-5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                          <Target className="h-4 w-4 text-status-warning" />
                          Nhiệm vụ hằng ngày
                        </h3>
                        <Link
                          to="/quests"
                          className="text-xs font-semibold text-accent-600 hover:underline"
                        >
                          Mở tất cả & Rương thưởng →
                        </Link>
                      </div>
                      {dailyQuests.length === 0 ? (
                        <p className="text-xs text-ink-muted">
                          Mở mục Nhiệm vụ để xem mục tiêu ngày hôm nay và nhận thêm MetaLearn Coin.
                        </p>
                      ) : (
                        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                          {dailyQuests.slice(0, 3).map((q) => {
                            const pct = Math.min(
                              100,
                              Math.round((q.progress / Math.max(1, q.target)) * 100)
                            );
                            return (
                              <Link
                                key={q.id}
                                to="/quests"
                                className="rounded-xl border border-line bg-surface-muted/35 p-3 text-xs transition-colors hover:border-accent-500"
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <p className="truncate font-semibold text-ink">{q.title}</p>
                                  <span className="shrink-0 font-mono text-[11px] font-bold text-status-warning">
                                    +{q.reward_mlc} MLC
                                  </span>
                                </div>
                                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                                  <div
                                    className="h-full rounded-full bg-accent-600"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <p className="mt-1 font-mono text-[10px] text-ink-muted">
                                  {Math.min(q.progress, q.target)} / {q.target}{' '}
                                  {q.claimed ? '· Đã nhận' : ''}
                                </p>
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  );
                }
                if (wid === 'mini_audio') {
                  return (
                    <section key={wid} className="card p-4">
                      <MiniAudioController variant="inline" />
                    </section>
                  );
                }
                if (wid === 'fsrs_due') {
                  return (
                    (upcomingDeadlines.length > 0 ||
                      dueReviewItems.length > 0 ||
                      masteryBySubject.length > 0) && (
                      <div key={wid} className="grid gap-4 lg:grid-cols-3">
                        <div className="card space-y-2.5 p-4">
                          <h3 className="text-sm font-semibold text-ink">
                            Hạn nộp sắp tới ({upcomingDeadlines.length})
                          </h3>
                          {upcomingDeadlines.length === 0 ? (
                            <p className="text-xs text-ink-muted">
                              Chưa có bài tập nào sắp đến hạn.
                            </p>
                          ) : (
                            upcomingDeadlines.slice(0, 5).map((d) => (
                              <Link
                                key={d.assignment_id}
                                to={
                                  d.exam_share_code
                                    ? `/exam/${d.exam_share_code}`
                                    : `/classes/${d.class_id}`
                                }
                                className="block rounded-lg border border-line p-2.5 text-xs hover:border-accent-500"
                              >
                                <p className="font-semibold text-ink">{d.title}</p>
                                <p className="text-[11px] text-ink-muted">
                                  {d.class_name} · Hạn: {formatDateTime(d.due_at)}
                                </p>
                              </Link>
                            ))
                          )}
                        </div>
                        <div className="card space-y-2.5 p-4">
                          <h3 className="text-sm font-semibold text-ink">Kết quả theo môn học</h3>
                          {masteryBySubject.length === 0 ? (
                            <p className="text-xs text-ink-muted">
                              Hoàn thành thêm bài thi để xem thống kê theo môn.
                            </p>
                          ) : (
                            masteryBySubject.map((m) => (
                              <div key={m.subject} className="space-y-1 text-xs">
                                <div className="flex justify-between">
                                  <span className="text-ink-secondary">{m.subject}</span>
                                  <span className="font-mono font-semibold tabular-nums text-ink">
                                    {m.avg_score}/10 ({m.attempts} bài)
                                  </span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-surface-muted">
                                  <div
                                    className="h-1.5 rounded-full bg-accent-600"
                                    style={{ width: `${Math.min(100, m.avg_score * 10)}%` }}
                                  />
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                        <div className="card space-y-2.5 p-4">
                          <h3 className="text-sm font-semibold text-ink">
                            Ôn tập đến hạn hôm nay ({dueReviewItems.length})
                          </h3>
                          {dueReviewItems.length === 0 ? (
                            <p className="text-xs text-ink-muted">
                              Bạn đã hoàn thành hết thẻ cần ôn hôm nay.
                            </p>
                          ) : (
                            dueReviewItems.slice(0, 4).map((it) => (
                              <div
                                key={it.id}
                                className="space-y-1.5 rounded-lg border border-line p-2.5 text-xs"
                              >
                                <p className="font-semibold text-ink">
                                  {it.concept}{' '}
                                  <span className="font-normal text-ink-muted">({it.topic})</span>
                                </p>
                                <div className="flex gap-1.5">
                                  {[
                                    { q: 1, label: 'Chưa nhớ' },
                                    { q: 3, label: 'Tạm nhớ' },
                                    { q: 5, label: 'Đã thuộc' },
                                  ].map((btn) => (
                                    <button
                                      key={btn.q}
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await api.post(`/api/analytics/sm2/${it.id}/review`, {
                                            quality: btn.q,
                                          });
                                          toast.success(`Đã cập nhật lịch ôn "${it.concept}".`);
                                          loadData();
                                        } catch {
                                          toast.error('Chưa thể cập nhật trạng thái ôn tập.');
                                        }
                                      }}
                                      className="rounded border border-line px-2 py-0.5 text-[11px] text-ink-secondary hover:bg-surface-muted hover:text-ink"
                                    >
                                      {btn.label}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )
                  );
                }
                if (wid === 'class_progress') {
                  return (
                    <div key={wid} className="grid gap-6 lg:grid-cols-[1fr_320px]">
                      <div className="card p-5">
                        <h3 className="text-sm font-semibold text-ink">
                          Tiến bộ điểm số theo thời gian
                        </h3>
                        {chartData.length > 0 ? (
                          <div
                            className="mt-4 h-64 w-full"
                            dangerouslySetInnerHTML={{
                              __html: getWasmSync().analytics_trend_area_svg_wasm(
                                JSON.stringify(
                                  chartData.map((c) => ({ label: c.label, value: c.score }))
                                ),
                                560,
                                256,
                                isDark
                              ),
                            }}
                          />
                        ) : (
                          <div className="mt-4">
                            <EmptyState
                              icon={FileCheck2}
                              title="Chưa có dữ liệu điểm số"
                              description="Hoàn thành một đề thi có công bố điểm để biểu đồ tiến bộ tự động hiển thị."
                              action={
                                <Link to="/join" className="btn-accent text-xs">
                                  Vào phòng thi ngay
                                </Link>
                              }
                            />
                          </div>
                        )}
                      </div>

                      <div className="card flex flex-col justify-between p-5">
                        <div>
                          <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                            <Users className="h-4 w-4 text-accent-600" />
                            Tham gia lớp học
                          </h3>
                          <p className="mt-1 text-xs text-ink-muted">
                            Nhập mã mời do giáo viên cung cấp.
                          </p>
                          <form onSubmit={handleJoinClass} className="mt-3 flex min-w-0 gap-2">
                            <input
                              className="input min-w-0 flex-1 font-mono uppercase tracking-wider"
                              placeholder="Nhập mã lớp..."
                              value={joinCode}
                              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                            />
                            <button
                              type="submit"
                              disabled={joining}
                              className="btn-accent shrink-0 px-3 text-xs"
                              aria-label="Tham gia lớp"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </form>

                          <div className="mt-5 space-y-2">
                            <p className="text-xs font-medium text-ink-muted">
                              Lớp của tôi ({classes.length})
                            </p>
                            {classes.length === 0 ? (
                              <p className="text-xs text-ink-muted">
                                Bạn chưa tham gia lớp học nào.
                              </p>
                            ) : (
                              classes.map((cls) => (
                                <Link
                                  key={cls.id}
                                  to={`/classes/${cls.id}`}
                                  className="flex items-center justify-between rounded-lg border border-line bg-surface-muted/40 px-3 py-2 text-xs hover:border-accent-500"
                                >
                                  <span className="truncate font-medium text-ink">{cls.name}</span>
                                  <span className="font-mono text-ink-muted">{cls.join_code}</span>
                                </Link>
                              ))
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                }
                return null;
              })}

              {/* Self-Created Exams (only shown to teachers or users with existing personal practice sets) */}
              {(isTeacher || myExams.length > 0) && (
                <div className="card p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-ink">
                        Bộ đề luyện tập đã tạo ({myExams.length})
                      </h3>
                      <p className="text-xs text-ink-muted">
                        Ôn luyện nhanh hoặc chia sẻ mã phòng cho nhóm bạn cùng làm.
                      </p>
                    </div>
                    {isTeacher && (
                      <Link to="/exams/new" className="btn-accent min-h-[36px] text-xs">
                        <FilePlus2 className="h-3.5 w-3.5" /> Tạo đề mới
                      </Link>
                    )}
                  </div>
                  {myExams.length === 0 ? (
                    <EmptyState
                      icon={FilePlus2}
                      title="Chưa có đề nào"
                      description="Bắt đầu tạo bộ câu hỏi đầu tiên cho lớp học của bạn."
                    />
                  ) : (
                    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {myExams.map((ex) => (
                        <div
                          key={ex.id}
                          className="flex flex-col justify-between rounded-xl border border-line bg-surface-muted/40 p-4"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <p className="line-clamp-2 text-sm font-semibold text-ink">
                                {ex.title}
                              </p>
                              <span className="shrink-0 rounded bg-surface px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ink-secondary">
                                {ex.share_code}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-ink-muted">
                              {ex.question_count ?? ex.questions?.length ?? 0} câu ·{' '}
                              {ex.duration_minutes
                                ? `${ex.duration_minutes} phút`
                                : 'Không giới hạn'}
                            </p>
                          </div>
                          <div className="mt-3 flex flex-wrap items-center gap-1.5">
                            <Link
                              to={`/exam/${ex.share_code}`}
                              className="btn-accent min-h-[32px] px-2.5 py-1 text-[11px]"
                            >
                              Làm bài
                            </Link>
                            <button
                              type="button"
                              onClick={() => setQrExam(ex)}
                              className="btn-secondary min-h-[32px] px-2 py-1 text-[11px]"
                              title="Chia sẻ mã & QR"
                            >
                              <QrCode className="h-3.5 w-3.5" />
                            </button>
                            {isTeacher && (
                              <>
                                <Link
                                  to={`/exams/${ex.id}/edit`}
                                  className="btn-secondary min-h-[32px] px-2 py-1 text-[11px]"
                                  title="Sửa đề"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </Link>
                                <Link
                                  to={`/exams/${ex.id}/analytics`}
                                  className="btn-secondary min-h-[32px] px-2 py-1 text-[11px]"
                                  title="Phân tích kết quả"
                                >
                                  <BarChart3 className="h-3.5 w-3.5" />
                                </Link>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => setDeleteExamTarget(ex)}
                              className="btn-secondary ml-auto min-h-[32px] px-2 py-1 text-[11px] text-status-danger"
                              title="Xóa đề"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Recent Submissions Table */}
              <div className="card p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-ink">Lịch sử nộp bài gần đây</h3>
                  <Link
                    to="/profile"
                    className="text-xs font-semibold text-accent-600 hover:underline"
                  >
                    Xem hồ sơ đầy đủ →
                  </Link>
                </div>
                {submissions.length === 0 ? (
                  <EmptyState icon={FileCheck2} title="Chưa có bài nộp nào" />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[420px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-line text-ink-muted">
                          <th className="pb-2 font-medium">Đề thi</th>
                          <th className="pb-2 text-right font-medium">Điểm</th>
                          <th className="pb-2 text-right font-medium">Thời gian</th>
                          <th className="pb-2 text-right font-medium">Ngày nộp</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {submissions.slice(0, 8).map((s) => (
                          <tr key={s.id}>
                            <td className="py-2.5 pr-3 font-medium text-ink">
                              {s.exam_title || s.share_code || 'Bài thi'}
                            </td>
                            <td className="py-2.5 text-right font-mono font-semibold tabular-nums text-accent-600">
                              {s.score !== null ? formatScore(s.score) : 'Ẩn'}
                            </td>
                            <td className="py-2.5 text-right font-mono tabular-nums text-ink-muted">
                              {formatDurationSeconds(s.time_spent_seconds || 0)}
                            </td>
                            <td className="py-2.5 text-right text-ink-muted">
                              {formatDateTime(s.submitted_at || s.created_at)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      <QrModal
        open={!!qrExam}
        title={qrExam?.title || ''}
        shareCode={qrExam?.share_code || ''}
        url={qrExam ? `${window.location.origin}/exam/${qrExam.share_code}` : ''}
        onClose={() => setQrExam(null)}
      />

      <ConfirmModal
        open={!!deleteExamTarget}
        title="Xóa đề thi tự tạo?"
        description={`Bạn có chắc muốn xóa đề "${deleteExamTarget?.title}"? Lịch sử bài nộp của đề này cũng sẽ bị xóa.`}
        confirmLabel="Xóa đề"
        destructive
        onClose={() => setDeleteExamTarget(null)}
        onConfirm={handleDeleteMyExam}
      />
    </Layout>
  );
}
