import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Briefcase,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Compass,
  Flame,
  GraduationCap,
  Layers,
  Lightbulb,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { Layout } from '@/components/Layout';
import { Skeleton } from '@/components/Skeleton';
import { useToast } from '@/contexts/ToastContext';
import { toFriendlyErrorMessage } from '@/lib/api';
import {
  LIKERT_SCALE_OPTIONS,
  RIASEC_DIMENSION_META,
  RIASEC_DIMENSION_ORDER,
  computeLocalRiasecPreview,
  getCareerProfile,
  hasRealCompetencyData,
  isZeroMockEmptyState,
  requestCareerAdvisor,
  resolveRoadmapTaskLink,
  submitCareerRiasec,
  validateRiasecAnswers,
  type CareerAdvisorReport,
  type CareerProfileResponse,
  type RiasecDimension,
  type RiasecScores,
} from '@/lib/apiCareer';
import { formatDateTime, formatNumber, formatScore } from '@/lib/format';

const QUESTIONS_PER_STEP = 6;

function RiasecRadarSvg({ scores }: { scores: RiasecScores }) {
  const cx = 140;
  const cy = 132;
  const maxR = 84;
  const levels = [25, 50, 75, 100];

  const pointAt = (index: number, pct: number) => {
    const angle = (-Math.PI / 2) + (index * (2 * Math.PI)) / 6;
    const r = (Math.max(0, Math.min(100, pct)) / 100) * maxR;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const dataPolygon = RIASEC_DIMENSION_ORDER.map((dim, idx) => {
    const pt = pointAt(idx, scores[dim]);
    return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
  }).join(' ');

  return (
    <svg
      viewBox="0 0 280 264"
      className="mx-auto h-auto w-full max-w-[270px]"
      role="img"
      aria-label="Biểu đồ thiên hướng Holland RIASEC 6 trục"
    >
      {/* Concentric hexagonal grid */}
      {levels.map((lv) => {
        const pts = RIASEC_DIMENSION_ORDER.map((_, idx) => {
          const p = pointAt(idx, lv);
          return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
        }).join(' ');
        return (
          <polygon
            key={lv}
            points={pts}
            fill="none"
            stroke="rgb(var(--color-border))"
            strokeWidth={lv === 100 ? 1.4 : 1}
            strokeDasharray={lv === 100 ? undefined : '3 3'}
          />
        );
      })}

      {/* Axis spokes */}
      {RIASEC_DIMENSION_ORDER.map((dim, idx) => {
        const outer = pointAt(idx, 100);
        return (
          <line
            key={`axis-${dim}`}
            x1={cx}
            y1={cy}
            x2={outer.x}
            y2={outer.y}
            stroke="rgb(var(--color-border))"
            strokeWidth="1"
          />
        );
      })}

      {/* Student RIASEC polygon */}
      <polygon
        points={dataPolygon}
        fill="rgb(var(--accent-500) / 0.22)"
        stroke="rgb(var(--accent-600))"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />

      {/* Data vertices + axis labels */}
      {RIASEC_DIMENSION_ORDER.map((dim, idx) => {
        const pt = pointAt(idx, scores[dim]);
        const lbl = pointAt(idx, 122);
        const meta = RIASEC_DIMENSION_META[dim];
        return (
          <g key={`v-${dim}`}>
            <circle
              cx={pt.x}
              cy={pt.y}
              r="4.2"
              fill="rgb(var(--accent-600))"
              stroke="rgb(var(--color-surface))"
              strokeWidth="1.8"
            />
            <text
              x={lbl.x}
              y={lbl.y}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="rgb(var(--color-text))"
              fontSize="11.5"
              fontWeight="700"
            >
              {dim} · {meta.shortName}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function SubjectCompetencySvg({
  subjects,
}: {
  subjects: CareerProfileResponse['subject_competencies'];
}) {
  const scoredSubjects = subjects.filter(
    (s) => s.avg_score_10 !== null || s.competency_score !== null
  );
  if (scoredSubjects.length === 0) return null;

  const rowHeight = 40;
  const topPad = 14;
  const labelW = 92;
  const rightPad = 56;
  const chartW = 360;
  const totalW = labelW + chartW + rightPad;
  const totalH = topPad + scoredSubjects.length * rowHeight + 12;

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${totalW} ${totalH}`}
        className="h-auto w-full min-w-[300px]"
        role="img"
        aria-label="Biểu đồ năng lực thực tế theo từng môn học"
      >
        {[0, 25, 50, 75, 100].map((tick) => {
          const x = labelW + (tick / 100) * chartW;
          return (
            <line
              key={tick}
              x1={x}
              y1={topPad - 4}
              x2={x}
              y2={totalH - 12}
              stroke="rgb(var(--color-border))"
              strokeWidth="1"
              strokeDasharray={tick === 0 ? undefined : '3 3'}
            />
          );
        })}

        {scoredSubjects.map((sub, idx) => {
          const y = topPad + idx * rowHeight;
          const pct = Math.max(
            0,
            Math.min(
              100,
              sub.competency_score ?? (sub.avg_score_10 !== null ? sub.avg_score_10 * 10 : 0)
            )
          );
          const barW = Math.max(6, (pct / 100) * chartW);
          const fillToken =
            pct >= 80
              ? 'rgb(var(--status-success))'
              : pct >= 65
              ? 'rgb(var(--accent-600))'
              : 'rgb(var(--status-warning))';
          const valueLabel =
            sub.avg_score_10 !== null
              ? `${formatScore(sub.avg_score_10)}/10`
              : `${Math.round(pct)}%`;

          return (
            <g key={sub.subject_id}>
              <text
                x={labelW - 10}
                y={y + 18}
                textAnchor="end"
                dominantBaseline="middle"
                fill="rgb(var(--color-text))"
                fontSize="12.5"
                fontWeight="600"
              >
                {sub.subject}
              </text>
              <rect
                x={labelW}
                y={y + 7}
                width={chartW}
                height={20}
                rx={6}
                fill="rgb(var(--color-surface-muted))"
              />
              <rect
                x={labelW}
                y={y + 7}
                width={barW}
                height={20}
                rx={6}
                fill={fillToken}
              />
              <text
                x={labelW + chartW + 8}
                y={y + 18}
                textAnchor="start"
                dominantBaseline="middle"
                fill="rgb(var(--color-text-secondary))"
                fontSize="12"
                fontWeight="700"
              >
                {valueLabel}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function evidenceBasisLabel(basis: string): string {
  switch (basis) {
    case 'combined':
      return 'Điểm thực tế + Holland';
    case 'academic_only':
      return 'Theo điểm thi thực tế';
    case 'riasec_only':
      return 'Theo thiên hướng Holland';
    default:
      return 'Dữ liệu thực tế';
  }
}

export function CareerCompassPage() {
  const toast = useToast();
  const riasecSectionRef = useRef<HTMLElement | null>(null);

  const [profile, setProfile] = useState<CareerProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // RIASEC interactive stepper state
  const [riasecAnswers, setRiasecAnswers] = useState<Record<string, number>>({});
  const [riasecStep, setRiasecStep] = useState(0);
  const [editingRiasec, setEditingRiasec] = useState(false);
  const [savingRiasec, setSavingRiasec] = useState(false);

  // Career Advisor state
  const [advisorReport, setAdvisorReport] = useState<CareerAdvisorReport | null>(null);
  const [advisorCached, setAdvisorCached] = useState(false);
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [activeRoadmapWeek, setActiveRoadmapWeek] = useState<number>(1);

  const hydrateFromProfile = useCallback((data: CareerProfileResponse) => {
    setProfile(data);
    setAdvisorReport(data.advisor_report);
    setAdvisorCached(Boolean(data.advisor_report && data.advisor_cache_fresh));
    if (data.riasec?.answers && Object.keys(data.riasec.answers).length > 0) {
      setRiasecAnswers(data.riasec.answers);
      setEditingRiasec(false);
    } else {
      setEditingRiasec(true);
    }
    if (data.advisor_report?.weekly_roadmap?.length) {
      setActiveRoadmapWeek(data.advisor_report.weekly_roadmap[0].week);
    }
  }, []);

  const loadProfile = useCallback(
    async (refresh = false) => {
      if (refresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMsg(null);
      try {
        const data = await getCareerProfile({ refresh });
        hydrateFromProfile(data);
      } catch (err) {
        setErrorMsg(
          toFriendlyErrorMessage(err, 'Không thể tải dữ liệu La bàn Định hướng lúc này.')
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [hydrateFromProfile]
  );

  useEffect(() => {
    void loadProfile(false);
  }, [loadProfile]);

  const questions = useMemo(() => profile?.riasec_questions ?? [], [profile]);
  const totalSteps = Math.max(1, Math.ceil(questions.length / QUESTIONS_PER_STEP));
  const currentStepQuestions = useMemo(() => {
    const start = riasecStep * QUESTIONS_PER_STEP;
    return questions.slice(start, start + QUESTIONS_PER_STEP);
  }, [questions, riasecStep]);

  const riasecValidation = useMemo(
    () => validateRiasecAnswers(riasecAnswers, questions),
    [riasecAnswers, questions]
  );

  const localRiasecPreview = useMemo(
    () => computeLocalRiasecPreview(riasecAnswers, questions),
    [riasecAnswers, questions]
  );

  const currentStepComplete = useMemo(
    () =>
      currentStepQuestions.length > 0 &&
      currentStepQuestions.every((q) => {
        const v = riasecAnswers[q.id];
        return typeof v === 'number' && v >= 1 && v <= 5;
      }),
    [currentStepQuestions, riasecAnswers]
  );

  const scrollToRiasec = useCallback(() => {
    setEditingRiasec(true);
    setRiasecStep(0);
    window.setTimeout(() => {
      riasecSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  }, []);

  const handleSelectLikert = useCallback((questionId: string, value: number) => {
    setRiasecAnswers((prev) => ({ ...prev, [questionId]: value }));
  }, []);

  const handleSaveRiasec = useCallback(async () => {
    if (!riasecValidation.isComplete) {
      toast.error(
        `Bạn còn ${formatNumber(riasecValidation.missingIds.length)} nhận định chưa chọn.`
      );
      return;
    }
    setSavingRiasec(true);
    try {
      const res = await submitCareerRiasec(riasecAnswers);
      hydrateFromProfile(res.profile);
      setEditingRiasec(false);
      toast.success(`Đã lưu thiên hướng nghề nghiệp (Mã Holland ${res.riasec.holland_code}).`);
    } catch (err) {
      toast.error(toFriendlyErrorMessage(err, 'Không thể lưu kết quả trắc nghiệm Holland.'));
    } finally {
      setSavingRiasec(false);
    }
  }, [riasecValidation, riasecAnswers, hydrateFromProfile, toast]);

  const handleGenerateAdvisor = useCallback(
    async (forceRefresh = false) => {
      if (!profile?.readiness.has_sufficient_data) {
        toast.error(
          'Hãy làm ít nhất 1 đề thi hoặc hoàn thành trắc nghiệm Holland trước khi tạo lộ trình.'
        );
        return;
      }
      setAdvisorLoading(true);
      try {
        const res = await requestCareerAdvisor({ forceRefresh });
        setAdvisorReport(res.report);
        setAdvisorCached(res.cached);
        if (res.report.weekly_roadmap.length > 0) {
          setActiveRoadmapWeek(res.report.weekly_roadmap[0].week);
        }
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                advisor_report: res.report,
                advisor_cache_fresh: res.report.data_version_hash === prev.data_version_hash,
              }
            : prev
        );
        if (res.rate_limited && res.message) {
          toast.info(res.message);
        } else if (res.cached) {
          toast.success('Đã mở nhanh báo cáo cố vấn phù hợp với dữ liệu mới nhất của bạn.');
        } else if (res.report.is_ai_generated) {
          toast.success('Đã tạo xong báo cáo cố vấn và lộ trình học 4 tuần cá nhân hóa!');
        } else {
          toast.info('Đã lập lộ trình học 4 tuần trực tiếp từ dữ liệu học tập thực tế của bạn.');
        }
      } catch (err) {
        toast.error(toFriendlyErrorMessage(err, 'Không thể tạo báo cáo cố vấn lúc này.'));
      } finally {
        setAdvisorLoading(false);
      }
    },
    [profile, toast]
  );

  const isBrandNewEmpty = isZeroMockEmptyState(profile);
  const showCompetencyChart = hasRealCompetencyData(profile);
  const activeWeekObj = useMemo(() => {
    const weeks = advisorReport?.weekly_roadmap ?? [];
    return weeks.find((w) => w.week === activeRoadmapWeek) ?? weeks[0] ?? null;
  }, [advisorReport, activeRoadmapWeek]);

  return (
    <Layout>
      <div className="min-w-0 space-y-6 overflow-x-clip">
        {/* Top Hero Header */}
        <section className="card p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 space-y-1.5">
              <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-muted px-3 py-1 text-xs font-semibold text-accent-600">
                <Compass className="h-3.5 w-3.5 shrink-0" />
                <span>La bàn Định hướng & Năng lực Thực tế</span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                Định hướng Khối thi & Nghề nghiệp
              </h1>
              <p className="max-w-2xl text-sm text-ink-secondary">
                Tổng hợp hoàn toàn từ kết quả bài thi, tiến độ bài giảng, sổ tay câu sai và trắc
                nghiệm thiên hướng Holland của chính bạn — không dùng điểm mẫu hay ước đoán ảo.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void loadProfile(true)}
                disabled={loading || refreshing}
                className="btn-secondary min-h-[42px] px-3.5 py-2 text-xs font-semibold"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span>Làm mới dữ liệu</span>
              </button>
              <Link
                to="/exams"
                className="btn-accent min-h-[42px] px-3.5 py-2 text-xs font-semibold"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                <span>Làm thêm đề thi</span>
              </Link>
            </div>
          </div>
        </section>

        {/* Loading Skeleton */}
        {loading && (
          <div className="space-y-4" role="status" aria-label="Đang tải hồ sơ định hướng">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="card space-y-2 p-4">
                  <Skeleton className="h-3.5 w-20" />
                  <Skeleton className="h-7 w-16" />
                </div>
              ))}
            </div>
            <div className="card space-y-3 p-6">
              <Skeleton className="h-6 w-64" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-36 w-full rounded-xl" />
            </div>
          </div>
        )}

        {/* Error State */}
        {!loading && errorMsg && (
          <section className="card border-status-danger/30 bg-status-danger/5 p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-status-danger" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">Chưa thể tải hồ sơ định hướng</p>
                  <p className="mt-0.5 text-xs text-ink-secondary">{errorMsg}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void loadProfile(true)}
                className="btn-secondary min-h-[40px] shrink-0 px-3.5 py-2 text-xs font-semibold"
              >
                Thử lại
              </button>
            </div>
          </section>
        )}

        {/* Main 4-Part Content */}
        {!loading && profile && (
          <>
            {/* ============================================================= */}
            {/* PART 1: TRẠNG THÁI DỮ LIỆU & KHỞI ĐỘNG THÔNG MINH             */}
            {/* ============================================================= */}
            <section
              data-testid="career-readiness-section"
              className="space-y-4"
              aria-label="Trạng thái dữ liệu và khởi động thông minh"
            >
              {isBrandNewEmpty ? (
                <div className="card border-accent-500/30 bg-surface p-5 sm:p-6">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 max-w-2xl space-y-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-500/15 px-3 py-1 text-xs font-semibold text-accent-600">
                        <Sparkles className="h-3.5 w-3.5" />
                        Khởi động hồ sơ thực tế
                      </span>
                      <h2 className="text-lg font-bold text-ink sm:text-xl">
                        Chưa có dữ liệu đánh giá để phân tích định hướng
                      </h2>
                      <p className="text-sm text-ink-secondary">
                        Để mọi con số, tổ hợp môn và ngành nghề gợi ý phản ánh đúng năng lực thật của
                        bạn, MetaLearn chỉ tính toán sau khi bạn hoàn thành ít nhất một trong hai bước
                        ngắn dưới đây.
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
                    {profile.readiness.missing_steps.map((step, idx) => {
                      const isRiasecLink = step.cta_route === '#riasec-section';
                      return (
                        <div
                          key={step.key}
                          className="flex flex-col justify-between gap-3 rounded-2xl border border-line bg-surface-muted/50 p-4"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-600 text-xs font-bold text-white">
                                {idx + 1}
                              </span>
                              <h3 className="text-sm font-bold text-ink">{step.title}</h3>
                            </div>
                            <p className="text-xs leading-relaxed text-ink-secondary">
                              {step.description}
                            </p>
                          </div>
                          <div>
                            {isRiasecLink ? (
                              <button
                                type="button"
                                onClick={scrollToRiasec}
                                className="btn-accent min-h-[42px] px-4 py-2 text-xs font-semibold"
                              >
                                <span>{step.cta_label}</span>
                                <ArrowRight className="h-3.5 w-3.5" />
                              </button>
                            ) : (
                              <Link
                                to={step.cta_route}
                                className="btn-secondary inline-flex min-h-[42px] items-center gap-2 px-4 py-2 text-xs font-semibold"
                              >
                                <span>{step.cta_label}</span>
                                <ArrowRight className="h-3.5 w-3.5" />
                              </Link>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <>
                  {/* Real Metrics Summary Strip */}
                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <div className="card p-4">
                      <div className="flex items-center justify-between text-xs text-ink-muted">
                        <span>Đề thi đã làm</span>
                        <ClipboardCheck className="h-4 w-4 text-accent-600" />
                      </div>
                      <p className="mt-1.5 text-2xl font-bold text-ink">
                        {formatNumber(profile.readiness.exam_count)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        {profile.subject_competencies.filter((s) => s.exam_count > 0).length} môn có điểm thực tế
                      </p>
                    </div>

                    <div className="card p-4">
                      <div className="flex items-center justify-between text-xs text-ink-muted">
                        <span>Bài giảng hoàn thành</span>
                        <BookOpen className="h-4 w-4 text-status-success" />
                      </div>
                      <p className="mt-1.5 text-2xl font-bold text-ink">
                        {formatNumber(profile.readiness.completed_lessons)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        {formatNumber(profile.readiness.active_mistakes)} câu sai cần ôn lại
                      </p>
                    </div>

                    <div className="card p-4">
                      <div className="flex items-center justify-between text-xs text-ink-muted">
                        <span>Tập trung thực học</span>
                        <Flame className="h-4 w-4 text-status-warning" />
                      </div>
                      <p className="mt-1.5 text-2xl font-bold text-ink">
                        {formatNumber(profile.study_habits.total_focus_minutes)} phút
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        {formatNumber(profile.study_habits.active_study_days_30d)} ngày học trong 30 ngày qua
                      </p>
                    </div>

                    <div className="card p-4">
                      <div className="flex items-center justify-between text-xs text-ink-muted">
                        <span>Mã thiên hướng Holland</span>
                        <Compass className="h-4 w-4 text-accent-600" />
                      </div>
                      <p className="mt-1.5 text-2xl font-bold text-ink">
                        {profile.riasec ? profile.riasec.holland_code : 'Chưa làm'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        {profile.riasec
                          ? profile.riasec.top_dimensions
                              .map((d) => RIASEC_DIMENSION_META[d]?.shortName ?? d)
                              .join(' · ')
                          : 'Làm nhanh 2 phút bên dưới'}
                      </p>
                    </div>
                  </div>

                  {/* Partial Readiness Checklist Banner */}
                  {profile.readiness.missing_steps.length > 0 && (
                    <div className="card border-status-info/30 bg-surface p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs font-bold uppercase tracking-wide text-accent-600">
                            Bổ sung thêm dữ liệu để gợi ý sắc nét hơn
                          </p>
                          <p className="text-sm text-ink-secondary">
                            {profile.readiness.missing_steps[0].title} —{' '}
                            {profile.readiness.missing_steps[0].description}
                          </p>
                        </div>
                        <div className="shrink-0">
                          {profile.readiness.missing_steps[0].cta_route === '#riasec-section' ? (
                            <button
                              type="button"
                              onClick={scrollToRiasec}
                              className="btn-accent min-h-[40px] px-3.5 py-2 text-xs font-semibold"
                            >
                              {profile.readiness.missing_steps[0].cta_label}
                            </button>
                          ) : (
                            <Link
                              to={profile.readiness.missing_steps[0].cta_route}
                              className="btn-accent inline-flex min-h-[40px] items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
                            >
                              <span>{profile.readiness.missing_steps[0].cta_label}</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>

            {/* ============================================================= */}
            {/* PART 2: TRẮC NGHIỆM THIÊN HƯỚNG HOLLAND (RIASEC)              */}
            {/* ============================================================= */}
            <section
              id="riasec-section"
              ref={riasecSectionRef}
              className="card p-5 sm:p-6"
              aria-label="Trắc nghiệm thiên hướng Holland RIASEC"
            >
              <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
                    <Target className="h-5 w-5 shrink-0 text-accent-600" />
                    <span>Trắc nghiệm Thiên hướng Holland (RIASEC)</span>
                  </h2>
                  <p className="mt-0.5 text-xs text-ink-secondary">
                    18 nhận định ngắn về sở thích học tập & làm việc (thang 1–5), giúp nhận diện 3
                    nhóm thiên hướng nổi bật nhất của bạn.
                  </p>
                </div>
                {profile.riasec && !editingRiasec && (
                  <button
                    type="button"
                    onClick={() => {
                      setRiasecStep(0);
                      setEditingRiasec(true);
                    }}
                    className="btn-secondary min-h-[40px] shrink-0 px-3.5 py-2 text-xs font-semibold"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Làm lại trắc nghiệm</span>
                  </button>
                )}
              </div>

              {/* Completed RIASEC Visualization */}
              {profile.riasec && !editingRiasec ? (
                <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
                  <div className="lg:col-span-5">
                    <div className="rounded-2xl border border-line bg-surface-muted/40 p-4 text-center">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-600 px-3 py-1 text-xs font-bold text-white">
                        Mã Holland của bạn: {profile.riasec.holland_code}
                      </span>
                      <div className="mt-2">
                        <RiasecRadarSvg scores={profile.riasec.scores} />
                      </div>
                      <p className="mt-1 text-[11px] text-ink-muted">
                        Cập nhật lần cuối: {formatDateTime(profile.riasec.updated_at)}
                      </p>
                    </div>
                  </div>

                  <div className="min-w-0 space-y-4 lg:col-span-7">
                    <div className="space-y-2.5">
                      {RIASEC_DIMENSION_ORDER.map((dim) => {
                        const val = profile.riasec!.scores[dim];
                        const meta = RIASEC_DIMENSION_META[dim];
                        const isTop = profile.riasec!.top_dimensions.includes(dim);
                        return (
                          <div key={dim} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span
                                className={`font-semibold ${
                                  isTop ? 'text-ink' : 'text-ink-secondary'
                                }`}
                              >
                                {meta.name}
                                {isTop && (
                                  <span className="ml-2 rounded-full bg-accent-500/15 px-2 py-0.5 text-[10px] font-bold text-accent-600">
                                    Nổi bật
                                  </span>
                                )}
                              </span>
                              <span className="font-mono font-bold text-ink">
                                {formatNumber(val)}%
                              </span>
                            </div>
                            <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  isTop ? 'bg-accent-600' : 'bg-ink-muted/45'
                                }`}
                                style={{ width: `${Math.max(3, val)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      {profile.riasec.top_dimensions.map((dim: RiasecDimension, i) => {
                        const meta = RIASEC_DIMENSION_META[dim];
                        if (!meta) return null;
                        return (
                          <div
                            key={dim}
                            className="rounded-xl border border-line bg-surface-muted/50 p-3"
                          >
                            <p className="text-xs font-bold text-accent-600">
                              #{i + 1} · {meta.name}
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                              {meta.summary}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : (
                /* Interactive 3-Step Likert Assessment */
                <div className="mt-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-ink">
                      Bước {formatNumber(riasecStep + 1)} / {formatNumber(totalSteps)} · Đã chọn{' '}
                      <span className="text-accent-600">
                        {formatNumber(riasecValidation.answeredCount)}/
                        {formatNumber(riasecValidation.totalCount)}
                      </span>{' '}
                      nhận định
                    </span>
                    <div className="flex items-center gap-1.5">
                      {Array.from({ length: totalSteps }).map((_, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setRiasecStep(idx)}
                          className={`h-2.5 rounded-full transition-all ${
                            idx === riasecStep
                              ? 'w-8 bg-accent-600'
                              : 'w-2.5 bg-line-strong hover:bg-accent-500/60'
                          }`}
                          aria-label={`Chuyển đến bước ${idx + 1}`}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Scale Legend */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-muted/50 px-3.5 py-2 text-[11px] text-ink-secondary">
                    <span>1 = Rất không giống mình</span>
                    <span>3 = Trung lập</span>
                    <span>5 = Rất giống mình</span>
                  </div>

                  {/* 6 Question Cards for Current Step */}
                  <div className="space-y-3">
                    {currentStepQuestions.map((q, idx) => {
                      const selected = riasecAnswers[q.id];
                      const globalNum = riasecStep * QUESTIONS_PER_STEP + idx + 1;
                      const dimMeta = RIASEC_DIMENSION_META[q.dimension];
                      return (
                        <div
                          key={q.id}
                          className="rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-line-strong"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-medium leading-relaxed text-ink">
                              <span className="mr-2 font-mono text-xs font-bold text-accent-600">
                                {String(globalNum).padStart(2, '0')}.
                              </span>
                              {q.text}
                            </p>
                            <span className="shrink-0 rounded-full border border-line bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                              {dimMeta?.shortName ?? q.dimension}
                            </span>
                          </div>

                          <div
                            className="mt-3 grid grid-cols-5 gap-1.5 sm:gap-2"
                            role="radiogroup"
                            aria-label={`Mức độ đồng ý cho câu ${globalNum}`}
                          >
                            {LIKERT_SCALE_OPTIONS.map((opt) => {
                              const active = selected === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  role="radio"
                                  aria-checked={active}
                                  onClick={() => handleSelectLikert(q.id, opt.value)}
                                  className={`flex min-h-[44px] flex-col items-center justify-center rounded-xl border px-1.5 py-1.5 text-center transition-colors ${
                                    active
                                      ? 'border-accent-600 bg-accent-600 text-white shadow-sm'
                                      : 'border-line bg-surface-muted/40 text-ink-secondary hover:border-line-strong hover:bg-surface-muted hover:text-ink'
                                  }`}
                                >
                                  <span className="font-mono text-sm font-bold">
                                    {opt.shortLabel}
                                  </span>
                                  <span className="hidden text-[10px] leading-tight sm:block">
                                    {opt.label}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Stepper Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <div className="flex items-center gap-2">
                      {riasecStep > 0 && (
                        <button
                          type="button"
                          onClick={() => setRiasecStep((s) => Math.max(0, s - 1))}
                          className="btn-secondary min-h-[44px] px-4 py-2 text-xs font-semibold"
                        >
                          <ChevronLeft className="h-4 w-4" />
                          <span>Bước trước</span>
                        </button>
                      )}
                      {profile.riasec && (
                        <button
                          type="button"
                          onClick={() => {
                            setRiasecAnswers(profile.riasec!.answers);
                            setEditingRiasec(false);
                          }}
                          className="btn-secondary min-h-[44px] px-3.5 py-2 text-xs font-semibold"
                        >
                          Hủy chỉnh sửa
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {localRiasecPreview && (
                        <span className="hidden rounded-full bg-status-success/10 px-3 py-1 text-xs font-semibold text-status-success sm:inline-flex">
                          Dự kiến: {localRiasecPreview.hollandCode}
                        </span>
                      )}
                      {riasecStep < totalSteps - 1 ? (
                        <button
                          type="button"
                          onClick={() => setRiasecStep((s) => Math.min(totalSteps - 1, s + 1))}
                          disabled={!currentStepComplete}
                          className="btn-accent min-h-[44px] px-4 py-2 text-xs font-semibold disabled:opacity-50"
                        >
                          <span>Tiếp tục</span>
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleSaveRiasec()}
                          disabled={!riasecValidation.isComplete || savingRiasec}
                          className="btn-accent min-h-[44px] px-5 py-2 text-xs font-semibold disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>
                            {savingRiasec ? 'Đang lưu kết quả...' : 'Lưu kết quả Holland'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* ============================================================= */}
            {/* PART 3: BẢN ĐỒ NĂNG LỰC THỰC TẾ & KHỐI THI / NGÀNH NGHỀ       */}
            {/* ============================================================= */}
            <section
              className="space-y-5"
              aria-label="Bản đồ năng lực thực tế và gợi ý khối thi, ngành nghề"
            >
              {/* 3A. Competency Chart + Cognitive Tier Breakdown */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="card min-w-0 p-5 lg:col-span-7">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="flex items-center gap-2 text-base font-bold text-ink">
                        <TrendingUp className="h-4 w-4 text-accent-600" />
                        <span>Bản đồ Năng lực Thực tế theo Môn</span>
                      </h2>
                      <p className="mt-0.5 text-xs text-ink-secondary">
                        Chỉ hiển thị các môn đã có điểm thi hoặc tiến độ bài giảng thực tế.
                      </p>
                    </div>
                  </div>

                  {showCompetencyChart ? (
                    <div className="mt-4 space-y-4">
                      <SubjectCompetencySvg subjects={profile.subject_competencies} />
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {profile.subject_competencies.map((sub) => (
                          <div
                            key={sub.subject_id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-muted/40 px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-ink">{sub.subject}</p>
                              <p className="text-[11px] text-ink-muted">
                                {formatNumber(sub.exam_count)} đề ·{' '}
                                {formatNumber(sub.completed_lessons)} bài học ·{' '}
                                {formatNumber(sub.active_mistakes)} lỗi sai
                              </p>
                            </div>
                            <div className="shrink-0 text-right">
                              <p className="font-mono text-sm font-bold text-ink">
                                {sub.avg_score_10 !== null
                                  ? `${formatScore(sub.avg_score_10)}/10`
                                  : 'Chưa thi'}
                              </p>
                              {sub.avg_seconds_per_question !== null && (
                                <p className="text-[10px] text-ink-muted">
                                  {formatScore(sub.avg_seconds_per_question)}s/câu
                                </p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 rounded-2xl border border-dashed border-line-strong bg-surface-muted/40 p-6 text-center">
                      <p className="text-sm font-semibold text-ink">
                        Chưa có điểm bài thi hoặc bài giảng hoàn thành
                      </p>
                      <p className="mx-auto mt-1 max-w-md text-xs text-ink-secondary">
                        Hoàn thành ít nhất 1 đề thi ở phòng thi để biểu đồ năng lực tự động vẽ điểm
                        trung bình và tốc độ làm bài thực tế của bạn.
                      </p>
                      <Link
                        to="/exams"
                        className="btn-secondary mt-3 inline-flex min-h-[40px] items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
                      >
                        <span>Làm bài đánh giá đầu tiên</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  )}
                </div>

                {/* Cognitive Tiers + Weak Topics */}
                <div className="card min-w-0 space-y-5 p-5 lg:col-span-5">
                  <div>
                    <h3 className="flex items-center gap-2 text-base font-bold text-ink">
                      <Layers className="h-4 w-4 text-accent-600" />
                      <span>Độ chính xác theo Mức độ Tư duy</span>
                    </h3>
                    <div className="mt-3 space-y-2.5">
                      {profile.cognitive_breakdown.map((tier) => (
                        <div key={tier.level} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-ink">{tier.label}</span>
                            {tier.accuracy_pct !== null ? (
                              <span className="font-mono font-bold text-ink">
                                {formatScore(tier.accuracy_pct)}%{' '}
                                <span className="font-normal text-ink-muted">
                                  ({formatNumber(tier.correct_questions)}/
                                  {formatNumber(tier.total_questions)})
                                </span>
                              </span>
                            ) : (
                              <span className="text-[11px] text-ink-muted">Chưa có dữ liệu</span>
                            )}
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                            {tier.accuracy_pct !== null && (
                              <div
                                className={`h-full rounded-full ${
                                  tier.accuracy_pct >= 80
                                    ? 'bg-status-success'
                                    : tier.accuracy_pct >= 60
                                    ? 'bg-accent-600'
                                    : 'bg-status-warning'
                                }`}
                                style={{ width: `${Math.max(4, tier.accuracy_pct)}%` }}
                              />
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-line pt-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-ink">Chuyên đề cần ưu tiên ôn lại</h3>
                      <Link
                        to="/mistakes"
                        className="text-xs font-semibold text-accent-600 hover:underline"
                      >
                        Sổ tay câu sai →
                      </Link>
                    </div>
                    {profile.weak_topics.length > 0 ? (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {profile.weak_topics.slice(0, 6).map((wt) => (
                          <span
                            key={`${wt.subject_id}-${wt.topic}`}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-status-warning/30 bg-status-warning/10 px-2.5 py-1 text-xs font-medium text-ink"
                          >
                            <span className="font-semibold">{wt.subject}:</span>
                            <span className="truncate max-w-[160px]">{wt.topic}</span>
                            <span className="rounded-full bg-surface px-1.5 py-0.5 font-mono text-[10px] font-bold text-status-warning">
                              {formatNumber(wt.mistake_count)}
                            </span>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-ink-muted">
                        Chưa ghi nhận chuyên đề sai tồn đọng. Khi làm bài thi, các câu sai sẽ tự
                        động tổng hợp tại đây.
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* 3B. Exam Block Recommendations */}
              <div className="card p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
                      <GraduationCap className="h-5 w-5 text-accent-600" />
                      <span>Tổ hợp Xét tuyển / Khối thi Phù hợp</span>
                    </h2>
                    <p className="mt-0.5 text-xs text-ink-secondary">
                      Xếp hạng từ điểm trung bình thực tế các môn đã thi kết hợp thiên hướng Holland.
                    </p>
                  </div>
                </div>

                {profile.exam_block_recommendations.length > 0 ? (
                  <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                    {profile.exam_block_recommendations.map((block, idx) => (
                      <div
                        key={block.code}
                        className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 ${
                          idx === 0
                            ? 'border-accent-500/50 bg-accent-500/5'
                            : 'border-line bg-surface-muted/35'
                        }`}
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="inline-flex items-center gap-1.5 font-mono text-base font-bold text-ink">
                                Khối {block.code}
                                {idx === 0 && (
                                  <span className="rounded-full bg-accent-600 px-2 py-0.5 font-sans text-[10px] font-bold text-white">
                                    Ưu tiên #1
                                  </span>
                                )}
                              </span>
                              <p className="text-xs font-medium text-ink-secondary">{block.name}</p>
                            </div>
                            <span className="shrink-0 rounded-xl bg-surface px-2.5 py-1 font-mono text-sm font-bold text-accent-600 ring-1 ring-line">
                              {formatNumber(block.match_score)}%
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {block.subject_scores.map((ss) => (
                              <span
                                key={ss.subject_id}
                                className={`rounded-lg border px-2 py-0.5 text-[11px] font-medium ${
                                  ss.avg_score_10 !== null
                                    ? 'border-line bg-surface text-ink'
                                    : 'border-dashed border-line-strong bg-transparent text-ink-muted'
                                }`}
                              >
                                {ss.subject}:{' '}
                                {ss.avg_score_10 !== null
                                  ? `${formatScore(ss.avg_score_10)}/10`
                                  : 'Chưa thi'}
                              </span>
                            ))}
                          </div>

                          <p className="text-xs leading-relaxed text-ink-secondary">
                            {block.reasoning}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-4 rounded-2xl border border-dashed border-line-strong bg-surface-muted/40 p-5 text-center text-xs text-ink-secondary">
                    Cần ít nhất 1 đề thi thực tế có chấm điểm để tính toán tổ hợp xét tuyển phù hợp
                    (A00, A01, B00, C00, D01, ĐGNL...).
                  </div>
                )}
              </div>

              {/* 3C. Future Career Groups */}
              <div className="card p-5 sm:p-6">
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
                    <Briefcase className="h-5 w-5 text-accent-600" />
                    <span>Nhóm Ngành nghề Tương lai Gợi ý</span>
                  </h2>
                  <p className="mt-0.5 text-xs text-ink-secondary">
                    Mỗi nhóm ngành hiển thị rõ cơ sở đánh giá, thế mạnh hiện có và kỹ năng cần bồi
                    đắp thêm.
                  </p>
                </div>

                {profile.career_group_recommendations.length > 0 ? (
                  <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                    {profile.career_group_recommendations.slice(0, 6).map((group, idx) => (
                      <div
                        key={group.id}
                        className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 ${
                          idx < 2
                            ? 'border-accent-500/40 bg-surface'
                            : 'border-line bg-surface-muted/30'
                        }`}
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-base font-bold text-ink">{group.name}</h3>
                                <span className="rounded-full border border-line bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                                  {evidenceBasisLabel(group.evidence_basis)}
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs text-ink-secondary">{group.tagline}</p>
                            </div>
                            <span className="shrink-0 rounded-xl bg-accent-600/10 px-2.5 py-1 font-mono text-sm font-bold text-accent-600">
                              {formatNumber(group.match_score)}%
                            </span>
                          </div>

                          {/* Breakdown pills (only show dimensions with real data!) */}
                          <div className="flex flex-wrap gap-2 text-[11px]">
                            {group.academic_fit_pct !== null && (
                              <span className="rounded-lg bg-status-success/10 px-2 py-0.5 font-semibold text-status-success">
                                Học thuật: {formatNumber(group.academic_fit_pct)}%
                              </span>
                            )}
                            {group.riasec_fit_pct !== null && (
                              <span className="rounded-lg bg-accent-500/15 px-2 py-0.5 font-semibold text-accent-600">
                                Thiên hướng: {formatNumber(group.riasec_fit_pct)}%
                              </span>
                            )}
                            <span className="rounded-lg bg-surface-muted px-2 py-0.5 text-ink-muted">
                              Môn trụ cột: {group.key_subjects.join(', ')}
                            </span>
                          </div>

                          {/* Match reasons */}
                          <ul className="space-y-1 text-xs text-ink-secondary">
                            {group.match_reasons.map((reason, rIdx) => (
                              <li key={rIdx} className="flex items-start gap-1.5">
                                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-success" />
                                <span>{reason}</span>
                              </li>
                            ))}
                          </ul>

                          {/* Skill gaps */}
                          {group.skill_gaps.length > 0 && (
                            <div className="rounded-xl border border-line bg-surface-muted/50 p-2.5">
                              <p className="text-[11px] font-bold uppercase tracking-wide text-ink-muted">
                                Cần bù đắp để tăng lợi thế
                              </p>
                              <ul className="mt-1 space-y-1 text-xs text-ink-secondary">
                                {group.skill_gaps.map((gap, gIdx) => (
                                  <li key={gIdx} className="flex items-start gap-1.5">
                                    <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-warning" />
                                    <span>{gap}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>

                        <div className="border-t border-line pt-2.5">
                          <p className="text-[11px] text-ink-muted">
                            <span className="font-semibold text-ink-secondary">Ngành tiêu biểu:</span>{' '}
                            {group.suggested_majors.join(' · ')}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-4 rounded-2xl border border-dashed border-line-strong bg-surface-muted/40 p-5 text-center text-xs text-ink-secondary">
                    Hoàn thành ít nhất 1 đề thi hoặc trắc nghiệm thiên hướng Holland để xem danh
                    sách nhóm ngành phù hợp với bạn.
                  </div>
                )}
              </div>
            </section>

            {/* ============================================================= */}
            {/* PART 4: CỐ VẤN ĐỊNH HƯỚNG AI & LỘ TRÌNH HỌC 4 TUẦN            */}
            {/* ============================================================= */}
            <section
              className="card p-5 sm:p-6"
              aria-label="Cố vấn Định hướng AI và Lộ trình học hằng tuần"
            >
              <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
                    <Sparkles className="h-5 w-5 shrink-0 text-accent-600" />
                    <span>Cố vấn Định hướng AI & Lộ trình Học 4 Tuần</span>
                  </h2>
                  <p className="mt-0.5 text-xs text-ink-secondary">
                    Phân tích sâu từ dữ liệu học tập thực tế kèm kế hoạch học hằng tuần gắn trực
                    tiếp tới bài giảng tương tác và đề luyện tập trên MetaLearn.
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {advisorReport ? (
                    <button
                      type="button"
                      onClick={() => void handleGenerateAdvisor(true)}
                      disabled={advisorLoading || !profile.readiness.has_sufficient_data}
                      className="btn-secondary min-h-[42px] px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${advisorLoading ? 'animate-spin' : ''}`}
                      />
                      <span>
                        {advisorLoading ? 'Đang phân tích...' : 'Cập nhật lại phân tích'}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleGenerateAdvisor(false)}
                      disabled={advisorLoading || !profile.readiness.has_sufficient_data}
                      className="btn-accent min-h-[42px] px-4 py-2 text-xs font-semibold disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>
                        {advisorLoading
                          ? 'Đang lập lộ trình 4 tuần...'
                          : 'Tạo phân tích & lộ trình 4 tuần'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {!advisorReport ? (
                <div className="mt-5 rounded-2xl border border-dashed border-line-strong bg-surface-muted/40 p-6 text-center">
                  <Sparkles className="mx-auto h-7 w-7 text-accent-600" />
                  <h3 className="mt-2 text-sm font-bold text-ink">
                    {profile.readiness.has_sufficient_data
                      ? 'Sẵn sàng lập lộ trình 4 tuần dành riêng cho bạn'
                      : 'Hoàn thành bước khởi động để mở khóa Cố vấn Định hướng'}
                  </h3>
                  <p className="mx-auto mt-1 max-w-lg text-xs leading-relaxed text-ink-secondary">
                    {profile.readiness.has_sufficient_data
                      ? 'Bấm nút "Tạo phân tích & lộ trình 4 tuần" để nhận nhận xét điểm mạnh, khoảng trống cần vá và danh sách bài học tương tác cụ thể từng tuần.'
                      : 'Hãy làm ít nhất 1 đề thi hoặc hoàn thành trắc nghiệm thiên hướng Holland ở trên để cố vấn có dữ liệu thực tế phân tích.'}
                  </p>
                </div>
              ) : (
                <div className="mt-5 space-y-5">
                  {/* Honest Source & Freshness Status Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-muted/50 px-3.5 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          advisorReport.is_ai_generated
                            ? 'bg-accent-600 text-white'
                            : 'bg-status-warning/15 text-status-warning'
                        }`}
                      >
                        {advisorReport.is_ai_generated
                          ? 'Phân tích bởi Cố vấn AI'
                          : 'Lộ trình tổng hợp trực tiếp từ dữ liệu thực tế'}
                      </span>
                      {advisorCached && profile.advisor_cache_fresh && (
                        <span className="text-ink-muted">Đã đồng bộ theo hồ sơ mới nhất</span>
                      )}
                      {!profile.advisor_cache_fresh && (
                        <span className="font-semibold text-status-warning">
                          Hồ sơ của bạn vừa có dữ liệu mới — bạn có thể bấm cập nhật lại phân tích.
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-ink-muted">
                      Tạo lúc: {formatDateTime(advisorReport.generated_at)}
                    </span>
                  </div>

                  {advisorReport.status_notice && (
                    <div className="rounded-xl border border-status-warning/30 bg-status-warning/10 px-3.5 py-2.5 text-xs text-ink">
                      {advisorReport.status_notice}
                    </div>
                  )}

                  {/* Summary + Strengths + Priority Gaps */}
                  <div className="rounded-2xl border border-line bg-surface-muted/35 p-4">
                    <p className="text-sm leading-relaxed text-ink">{advisorReport.summary}</p>
                    <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div className="space-y-1.5">
                        <h3 className="text-xs font-bold uppercase tracking-wide text-status-success">
                          Điểm mạnh thực tế
                        </h3>
                        <ul className="space-y-1.5 text-xs text-ink-secondary">
                          {advisorReport.strengths.map((item, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-success" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="space-y-1.5">
                        <h3 className="text-xs font-bold uppercase tracking-wide text-status-warning">
                          Khoảng trống ưu tiên khắc phục
                        </h3>
                        <ul className="space-y-1.5 text-xs text-ink-secondary">
                          {advisorReport.priority_gaps.map((item, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <Target className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-warning" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {(advisorReport.exam_block_advice || advisorReport.career_direction_advice) && (
                      <div className="mt-4 grid grid-cols-1 gap-3 border-t border-line pt-3 md:grid-cols-2">
                        {advisorReport.exam_block_advice && (
                          <div className="rounded-xl border border-line bg-surface p-3">
                            <p className="text-[11px] font-bold uppercase tracking-wide text-accent-600">
                              Chiến lược chọn tổ hợp
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                              {advisorReport.exam_block_advice}
                            </p>
                          </div>
                        )}
                        {advisorReport.career_direction_advice && (
                          <div className="rounded-xl border border-line bg-surface p-3">
                            <p className="text-[11px] font-bold uppercase tracking-wide text-accent-600">
                              Định hướng ngành nghề
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                              {advisorReport.career_direction_advice}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* 4-Week Interactive Study Roadmap */}
                  {advisorReport.weekly_roadmap.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-ink">
                          Lộ trình Học tập 4 Tuần (bấm vào từng nhiệm vụ để học ngay)
                        </h3>
                        <div className="flex flex-wrap gap-1.5" role="tablist">
                          {advisorReport.weekly_roadmap.map((w) => {
                            const active = activeWeekObj?.week === w.week;
                            return (
                              <button
                                key={w.week}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                onClick={() => setActiveRoadmapWeek(w.week)}
                                className={`min-h-[36px] rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                                  active
                                    ? 'border-accent-600 bg-accent-600 text-white'
                                    : 'border-line bg-surface-muted/50 text-ink-secondary hover:border-line-strong hover:text-ink'
                                }`}
                              >
                                Tuần {formatNumber(w.week)}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {activeWeekObj && (
                        <div className="rounded-2xl border border-line bg-surface-muted/30 p-4">
                          <div className="mb-3">
                            <p className="text-sm font-bold text-ink">{activeWeekObj.title}</p>
                            {activeWeekObj.focus_goal && (
                              <p className="mt-0.5 text-xs text-ink-secondary">
                                {activeWeekObj.focus_goal}
                              </p>
                            )}
                          </div>

                          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                            {activeWeekObj.tasks.map((task, tIdx) => {
                              const resolved = resolveRoadmapTaskLink(task);
                              return (
                                <Link
                                  key={`${activeWeekObj.week}-${tIdx}`}
                                  to={resolved.route}
                                  className="group flex flex-col justify-between gap-3 rounded-xl border border-line bg-surface p-3.5 transition-colors hover:border-accent-500/60 hover:bg-surface-elevated"
                                >
                                  <div className="space-y-1.5">
                                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                                      <span className="rounded-full bg-accent-500/15 px-2 py-0.5 text-[10px] font-bold text-accent-600">
                                        {task.subject}
                                      </span>
                                      <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                                        <Clock className="h-3 w-3" />
                                        {formatNumber(task.duration_minutes)} phút
                                      </span>
                                    </div>
                                    <p className="text-sm font-semibold text-ink group-hover:text-accent-600">
                                      {task.title}
                                    </p>
                                    {task.reason && (
                                      <p className="text-xs leading-relaxed text-ink-secondary">
                                        {task.reason}
                                      </p>
                                    )}
                                    {resolved.matchedLesson && (
                                      <p className="text-[11px] text-ink-muted">
                                        Bài học liên kết: {resolved.matchedLesson.title} (Lớp{' '}
                                        {formatNumber(resolved.matchedLesson.grade)})
                                      </p>
                                    )}
                                  </div>

                                  <div className="flex items-center justify-between border-t border-line pt-2 text-xs font-semibold text-accent-600">
                                    <span>{resolved.ctaLabel}</span>
                                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                                  </div>
                                </Link>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </Layout>
  );
}
