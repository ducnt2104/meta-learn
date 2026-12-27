import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BookMarked,
  BookOpenCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  Compass,
  FilePlus2,
  FileText,
  FolderKanban,
  GraduationCap,
  History,
  KeyRound,
  LogIn,
  Play,
} from 'lucide-react';
import { Layout } from '@/components/Layout';
import { EmptyState, LoadingSpinner } from '@/components/EmptyState';
import { PaginationBar } from '@/components/PaginationBar';
import { PublicExamsTab } from '@/components/exams/PublicExamsTab';
import { MyExamStudioTab } from '@/components/exams/MyExamStudioTab';
import { HistorySpacedRepTab } from '@/components/exams/HistorySpacedRepTab';
import { useAuth } from '@/contexts/AuthContext';
import { getAssignedExams } from '@/lib/api';
import { extractExamCodeFromInput } from '@/lib/examStudioHelpers';
import { formatDateTime, formatScore } from '@/lib/format';
import { prefetchRoute } from '@/lib/routePrefetch';
import type { AssignedExamItem } from '@/types';

const LazyQuestionBankPage = lazy(() =>
  import('@/pages/QuestionBankPage').then((m) => ({ default: m.QuestionBankPage }))
);

type ExamStudioTopTab = 'public' | 'mine' | 'history';
type ExamBankSubMode = 'public' | 'banks';

function resolveTopTabFromUrl(rawTab: string | null): ExamStudioTopTab {
  if (rawTab === 'mine') return 'mine';
  if (rawTab === 'history') return 'history';
  return 'public';
}

export function JoinExamPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isAuthenticated } = useAuth();

  const rawTab = searchParams.get('tab');
  const activeTab = resolveTopTabFromUrl(rawTab);
  const [librarySub, setLibrarySub] = useState<ExamBankSubMode>(() =>
    searchParams.get('sub') === 'banks' ? 'banks' : 'public'
  );

  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const codeInputRef = useRef<HTMLInputElement | null>(null);

  // Focus code input automatically when visiting `/join` or `?tab=code`
  useEffect(() => {
    if (location.pathname === '/join' || rawTab === 'code' || rawTab === 'enter') {
      codeInputRef.current?.focus();
    }
  }, [location.pathname, rawTab]);

  // Assigned classroom exams under `Đề của tôi`
  const [assignedExams, setAssignedExams] = useState<AssignedExamItem[]>([]);
  const [assignedPage, setAssignedPage] = useState(1);
  const [assignedLimit, setAssignedLimit] = useState(12);
  const [assignedTotal, setAssignedTotal] = useState(0);
  const [assignedTotalPages, setAssignedTotalPages] = useState(1);
  const [loadingAssigned, setLoadingAssigned] = useState(false);

  const switchTab = (next: ExamStudioTopTab) => {
    const nextParams = new URLSearchParams();
    nextParams.set('tab', next);
    setSearchParams(nextParams, { replace: false });
  };

  const loadAssigned = useCallback(async () => {
    if (!isAuthenticated || activeTab !== 'mine') return;
    setLoadingAssigned(true);
    try {
      const res = await getAssignedExams(assignedPage, assignedLimit);
      setAssignedExams(res.items);
      setAssignedTotal(res.total);
      setAssignedTotalPages(res.totalPages);
    } catch {
      setAssignedExams([]);
      setAssignedTotal(0);
    } finally {
      setLoadingAssigned(false);
    }
  }, [isAuthenticated, activeTab, assignedPage, assignedLimit]);

  useEffect(() => {
    void loadAssigned();
  }, [loadAssigned]);

  const handleSubmitCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = extractExamCodeFromInput(code);
    if (cleaned.length < 2) {
      setError('Vui lòng nhập mã đề thi hoặc dán đường dẫn phòng thi hợp lệ.');
      return;
    }
    setError('');
    navigate(`/exam/${encodeURIComponent(cleaned)}`);
  };

  const tabs: Array<{
    id: ExamStudioTopTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'public', label: 'Kho đề', icon: Compass },
    { id: 'mine', label: 'Đề của tôi', icon: FolderKanban },
    { id: 'history', label: 'Lịch sử thi', icon: History },
  ];

  return (
    <Layout>
      <div className="space-y-5">
        {/* Header + Primary Shortcut */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-ink">
              <ClipboardList className="h-6 w-6 text-accent-600" />
              Phòng thi & Kho đề
            </h1>
            <p className="mt-1 text-sm text-ink-muted">
              Nhập mã vào phòng thi ngay, khám phá kho đề công khai, quản lý đề của bạn và xem lại lịch sử thi.
            </p>
          </div>
          {isAuthenticated && (
            <Link
              to="/exams/new"
              onPointerEnter={() => prefetchRoute('/exams/new')}
              onTouchStart={() => prefetchRoute('/exams/new')}
              className="btn-accent min-h-[40px] text-xs font-semibold"
            >
              <FilePlus2 className="h-3.5 w-3.5" /> Tạo đề mới
            </Link>
          )}
        </div>

        {/* Prominent Quick Exam Code Join Bar right at the top */}
        <form
          onSubmit={handleSubmitCode}
          className="card border-accent-500/35 bg-gradient-to-r from-accent-500/5 via-surface to-surface p-3.5 sm:p-4"
        >
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-accent-600" />
              <input
                ref={codeInputRef}
                id="share-code-input"
                data-tour-id="exam-code-input"
                className="input min-h-[44px] pl-10 font-mono text-sm font-semibold tracking-wide"
                placeholder="Nhập mã phòng thi hoặc dán đường dẫn đề thi..."
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (error) setError('');
                }}
              />
            </div>
            <button
              type="submit"
              className="btn-accent min-h-[44px] shrink-0 px-5 text-sm font-semibold"
            >
              Vào thi ngay
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
          {error && (
            <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </p>
          )}
        </form>

        {/* Clean 3-Tab Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav
            aria-label="Điều hướng Phòng thi"
            className="flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-line bg-surface-muted/60 p-1.5 text-xs font-semibold scrollbar-none sm:flex-wrap"
          >
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => switchTab(t.id)}
                  className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 transition-colors ${
                    active
                      ? 'bg-accent-600 text-white shadow-sm'
                      : 'text-ink-secondary hover:bg-surface hover:text-ink'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </nav>

          {activeTab === 'history' && isAuthenticated && (
            <Link
              to="/mistakes"
              onPointerEnter={() => prefetchRoute('/mistakes')}
              onTouchStart={() => prefetchRoute('/mistakes')}
              className="btn-secondary min-h-[38px] text-xs font-semibold"
            >
              <BookOpenCheck className="h-3.5 w-3.5 text-accent-600" />
              Ôn câu sai tại Sổ tay →
            </Link>
          )}
        </div>

        {/* TAB 1: KHO ĐỀ (Kho đề công khai + Ngân hàng & Ma trận) */}
        {activeTab === 'public' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl border border-line bg-surface-muted/60 p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setLibrarySub('public')}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition-colors ${
                    librarySub === 'public'
                      ? 'bg-surface text-ink shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Compass className="h-3.5 w-3.5 text-accent-600" />
                  Kho đề công khai
                </button>
                <button
                  type="button"
                  onPointerEnter={() => prefetchRoute('/banks')}
                  onTouchStart={() => prefetchRoute('/banks')}
                  onClick={() => setLibrarySub('banks')}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition-colors ${
                    librarySub === 'banks'
                      ? 'bg-surface text-ink shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <BookMarked className="h-3.5 w-3.5 text-accent-600" />
                  Ngân hàng & Ma trận
                </button>
              </div>
              {librarySub === 'banks' && isAuthenticated && (
                <Link to="/banks" className="text-xs font-semibold text-accent-600 hover:underline">
                  Mở toàn trang Ngân hàng →
                </Link>
              )}
            </div>

            {librarySub === 'public' ? (
              <PublicExamsTab />
            ) : isAuthenticated ? (
              <Suspense fallback={<LoadingSpinner label="Đang mở Ngân hàng & Ma trận..." />}>
                <LazyQuestionBankPage embedded />
              </Suspense>
            ) : (
              <div className="card flex flex-col items-center justify-center gap-3 py-14 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-600/15 text-accent-600">
                  <BookMarked className="h-6 w-6" />
                </div>
                <h2 className="text-base font-bold text-ink">
                  Đăng nhập để dùng Ngân hàng câu hỏi & Ma trận đề
                </h2>
                <p className="max-w-md text-xs text-ink-muted">
                  Tạo ngân hàng câu hỏi, xây dựng ma trận đề tự động và chia sẻ cùng cộng đồng giáo viên.
                </p>
                <div className="flex gap-2 pt-1">
                  <Link to="/login" className="btn-accent text-xs">
                    Đăng nhập
                  </Link>
                  <Link to="/register" className="btn-secondary text-xs">
                    Đăng ký tài khoản
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: ĐỀ CỦA TÔI (Đề tự tạo + Đề được giao từ lớp học) */}
        {activeTab === 'mine' &&
          (isAuthenticated ? (
            <div className="space-y-8">
              <MyExamStudioTab />

              {/* Assigned Classroom Exams */}
              <section className="space-y-3 border-t border-line pt-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-base font-bold text-ink">
                    <GraduationCap className="h-5 w-5 text-accent-600" />
                    Đề được giao từ lớp học ({assignedTotal})
                  </h2>
                  <Link
                    to="/community?tab=classes"
                    className="text-xs font-semibold text-accent-600 hover:underline"
                  >
                    Xem tất cả lớp học →
                  </Link>
                </div>

                {loadingAssigned ? (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {Array.from({ length: 3 }).map((_, idx) => (
                      <div key={idx} className="card h-36 animate-pulse bg-surface-muted/40 p-4" />
                    ))}
                  </div>
                ) : assignedExams.length === 0 ? (
                  <EmptyState
                    icon={GraduationCap}
                    title="Chưa có đề thi nào được giao từ lớp học"
                    description="Khi giáo viên gán đề thi vào lớp bạn tham gia, bài thi sẽ xuất hiện tự động tại đây."
                  />
                ) : (
                  <>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {assignedExams.map((item) => (
                        <article
                          key={`${item.class_id}-${item.exam_id}`}
                          className="card ml-virtual-card flex flex-col justify-between gap-3 p-4 text-xs"
                        >
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                                {item.class_name}
                              </span>
                              {item.attempted ? (
                                <span className="badge-success text-[10px]">
                                  <CheckCircle2 className="h-3 w-3" />
                                  {item.best_score !== null && item.best_score !== undefined
                                    ? `Cao nhất: ${formatScore(item.best_score)}`
                                    : 'Đã làm'}
                                </span>
                              ) : (
                                <span className="badge-warning text-[10px]">Chưa làm</span>
                              )}
                            </div>

                            <h3 className="line-clamp-2 text-sm font-bold text-ink">{item.title}</h3>

                            <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink-muted">
                              {item.subject && <span>{item.subject}</span>}
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3 w-3" /> {item.duration_minutes}p
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <FileText className="h-3 w-3" /> {item.question_count} câu
                              </span>
                            </div>

                            {item.due_at && (
                              <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                Hạn nộp: {formatDateTime(item.due_at)}
                              </p>
                            )}
                          </div>

                          <Link
                            to={`/exam/${encodeURIComponent(item.code)}`}
                            className="btn-accent min-h-[36px] w-full text-xs font-semibold"
                          >
                            <Play className="h-3.5 w-3.5" />
                            {item.attempted ? 'Làm lại bài' : 'Vào làm bài'}
                          </Link>
                        </article>
                      ))}
                    </div>

                    {assignedTotalPages > 1 && (
                      <PaginationBar
                        page={assignedPage}
                        totalPages={assignedTotalPages}
                        totalItems={assignedTotal}
                        limit={assignedLimit}
                        onPageChange={setAssignedPage}
                        onLimitChange={(next) => {
                          setAssignedLimit(next);
                          setAssignedPage(1);
                        }}
                        itemLabel="đề được giao"
                      />
                    )}
                  </>
                )}
              </section>
            </div>
          ) : (
            <div className="card flex flex-col items-center justify-center gap-3 py-14 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-600/15 text-accent-600">
                <LogIn className="h-6 w-6" />
              </div>
              <h2 className="text-base font-bold text-ink">
                Đăng nhập để quản lý Đề của bạn
              </h2>
              <p className="max-w-md text-xs text-ink-muted">
                Tạo đề thi mới, xem đề được giáo viên giao từ lớp học và theo dõi thống kê chi tiết.
              </p>
              <div className="flex gap-2 pt-1">
                <Link to="/login" className="btn-accent text-xs">
                  Đăng nhập
                </Link>
                <Link to="/register" className="btn-secondary text-xs">
                  Đăng ký tài khoản
                </Link>
              </div>
            </div>
          ))}

        {/* TAB 3: LỊCH SỬ THI */}
        {activeTab === 'history' && (
          <HistorySpacedRepTab onJumpToCode={() => codeInputRef.current?.focus()} />
        )}
      </div>
    </Layout>
  );
}
