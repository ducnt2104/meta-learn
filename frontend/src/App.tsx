import { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import '@/effects/effects.css';
import { getLesson } from '@/lib/api';
import { initWasmMain, isWasmMainReady } from '@/lib/wasmRuntime';
import type { InteractiveLesson } from '@/types';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { GraphicsProvider } from '@/contexts/GraphicsContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { AuthProvider } from '@/contexts/AuthContext';
import { NotificationProvider } from '@/contexts/NotificationContext';
import { EconomyProvider, GlobalEffectsOverlay } from '@/contexts/EconomyContext';
import { AudioProvider } from '@/contexts/AudioContext';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { Layout } from '@/components/Layout';
import { LearnSectionTabs } from '@/components/LearnSectionTabs';
import { ScrollToTop } from '@/components/ScrollToTop';
import { LoadingSpinner } from '@/components/EmptyState';
import { Skeleton } from '@/components/Skeleton';
import { OnboardingTour } from '@/components/OnboardingTour';
import { HandbookCornerWidget } from '@/components/HandbookCornerWidget';
import { MaintenanceGate } from '@/components/MaintenanceGate';
import { WasmBootSplash, isLightBootPath } from '@/components/LightBootShell';

// Route-level code splitting: every page chunk loads on demand for fast TTI
const LandingPage = lazy(() =>
  import('@/pages/LandingPage').then((m) => ({ default: m.LandingPage }))
);
const AboutPage = lazy(() =>
  import('@/pages/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const TermsPage = lazy(() =>
  import('@/pages/TermsPage').then((m) => ({ default: m.TermsPage }))
);
const PrivacyPage = lazy(() =>
  import('@/pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage }))
);
const GuidePage = lazy(() =>
  import('@/pages/GuidePage').then((m) => ({ default: m.GuidePage }))
);
const SettingsPage = lazy(() =>
  import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const LoginPage = lazy(() =>
  import('@/pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('@/pages/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);
const ForgotPasswordPage = lazy(() =>
  import('@/pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage }))
);
const JoinExamPage = lazy(() =>
  import('@/pages/JoinExamPage').then((m) => ({ default: m.JoinExamPage }))
);
const ExamRoomPage = lazy(() =>
  import('@/pages/ExamRoomPage').then((m) => ({ default: m.ExamRoomPage }))
);
const LearnPage = lazy(() =>
  import('@/pages/LearnPage').then((m) => ({ default: m.LearnPage }))
);
const InteractiveLessonReader = lazy(() =>
  import('@/components/learning/InteractiveLessonReader').then((m) => ({
    default: m.InteractiveLessonReader,
  }))
);
const LearningPathPage = lazy(() =>
  import('@/pages/LearningPathPage').then((m) => ({ default: m.LearningPathPage }))
);
const StudentDashboardPage = lazy(() =>
  import('@/pages/StudentDashboardPage').then((m) => ({ default: m.StudentDashboardPage }))
);
const TeacherDashboardPage = lazy(() =>
  import('@/pages/TeacherDashboardPage').then((m) => ({ default: m.TeacherDashboardPage }))
);
const ExamCreatorPage = lazy(() =>
  import('@/pages/ExamCreatorPage').then((m) => ({ default: m.ExamCreatorPage }))
);
const ExamAnalyticsPage = lazy(() =>
  import('@/pages/ExamAnalyticsPage').then((m) => ({ default: m.ExamAnalyticsPage }))
);
const AdminDashboardPage = lazy(() =>
  import('@/pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const NotFoundPage = lazy(() =>
  import('@/pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);
const LibraryPage = lazy(() =>
  import('@/pages/LibraryPage').then((m) => ({ default: m.LibraryPage }))
);
const QuestionBankPage = lazy(() =>
  import('@/pages/QuestionBankPage').then((m) => ({ default: m.QuestionBankPage }))
);
const MistakeNotebookPage = lazy(() =>
  import('@/pages/MistakeNotebookPage').then((m) => ({ default: m.MistakeNotebookPage }))
);
const ClassroomPage = lazy(() =>
  import('@/pages/ClassroomPage').then((m) => ({ default: m.ClassroomPage }))
);
const InboxPage = lazy(() =>
  import('@/pages/InboxPage').then((m) => ({ default: m.InboxPage }))
);
const ChatPage = lazy(() =>
  import('@/pages/ChatPage').then((m) => ({ default: m.ChatPage }))
);
const CommunityHubPage = lazy(() =>
  import('@/pages/CommunityHubPage').then((m) => ({ default: m.CommunityHubPage }))
);
const PrivateGroupsPage = lazy(() =>
  import('@/pages/PrivateGroupsPage').then((m) => ({ default: m.PrivateGroupsPage }))
);
const QuestsPage = lazy(() =>
  import('@/pages/QuestsPage').then((m) => ({ default: m.QuestsPage }))
);
const PublicProfilePage = lazy(() =>
  import('@/pages/PublicProfilePage').then((m) => ({ default: m.PublicProfilePage }))
);
const DuelArenaPage = lazy(() =>
  import('@/pages/DuelArenaPage').then((m) => ({ default: m.DuelArenaPage }))
);
const PublicResourcePage = lazy(() =>
  import('@/pages/PublicResourcePage').then((m) => ({ default: m.PublicResourcePage }))
);
const LazyInteractiveLessonStudio = lazy(() =>
  import('@/components/InteractiveLessonStudio').then((m) => ({ default: m.InteractiveLessonStudio }))
);
const LazyShopPage = lazy(() =>
  import('@/pages/ShopPage').then((m) => ({ default: m.ShopPage }))
);
const EventsPage = lazy(() =>
  import('@/pages/EventsPage').then((m) => ({ default: m.EventsPage }))
);
const CareerCompassPage = lazy(() =>
  import('@/pages/CareerCompassPage').then((m) => ({ default: m.CareerCompassPage }))
);

const AUTH_HIDDEN_HANDBOOK_PATHS = new Set(['/login', '/register', '/forgot-password']);

function ConditionalHandbookWidget() {
  const { pathname } = useLocation();
  if (AUTH_HIDDEN_HANDBOOK_PATHS.has(pathname)) {
    return null;
  }
  return <HandbookCornerWidget hideFloatingTrigger />;
}

/**
 * Route-boundary safety guard ensuring `wasm-core` is initialized before any
 * non-light route mounts (protects all 180+ `getWasmSync()` call sites).
 */
function WasmRouteBoundary({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const [ready, setReady] = useState<boolean>(() => isWasmMainReady());

  useEffect(() => {
    if (ready) return;
    let alive = true;
    void initWasmMain()
      .then(() => {
        if (alive) setReady(true);
      })
      .catch((err) => {
        console.warn('[WasmRouteBoundary] Failed to initialize WASM:', err);
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, [ready]);

  if (!ready && !isLightBootPath(pathname)) {
    return <WasmBootSplash label="Đang nạp bộ máy mô phỏng & học tập..." />;
  }

  return <>{children}</>;
}

/**
 * Layout-stable route skeleton preventing flash / CLS while lazy page chunks stream in.
 */
function RoutePageSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Đang tải trang..."
      className="min-h-screen bg-canvas text-ink"
    >
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-4 border-b border-line pb-4">
          <div className="space-y-2">
            <Skeleton className="h-7 w-52" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </div>
          <div className="hidden gap-2 sm:flex">
            <Skeleton className="h-9 w-24 rounded-xl" />
            <Skeleton className="h-9 w-28 rounded-xl" />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="card space-y-3 p-5">
              <Skeleton className="h-5 w-24 rounded-full" />
              <Skeleton className="h-5 w-4/5" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function StandaloneLessonStudioRoute() {
  const [searchParams] = useSearchParams();
  const lessonIdParam = searchParams.get('id')?.trim() || '';
  const [loadedLesson, setLoadedLesson] = useState<InteractiveLesson | null>(null);
  const [loadingLesson, setLoadingLesson] = useState(Boolean(lessonIdParam));

  useEffect(() => {
    if (!lessonIdParam) {
      setLoadedLesson(null);
      setLoadingLesson(false);
      return;
    }
    let alive = true;
    setLoadingLesson(true);
    void getLesson(lessonIdParam)
      .then((res) => {
        if (alive) setLoadedLesson(res);
      })
      .catch((err) => {
        console.warn('Could not load studio lesson by id:', err);
        if (alive) setLoadedLesson(null);
      })
      .finally(() => {
        if (alive) setLoadingLesson(false);
      });
    return () => {
      alive = false;
    };
  }, [lessonIdParam]);

  return (
    <Layout>
      <div className="space-y-5">
        <LearnSectionTabs />
        <ErrorBoundary compact fallbackTitle="Không thể tải trình soạn bài giảng tương tác">
          {loadingLesson ? (
            <LoadingSpinner label="Đang tải bài giảng tương tác..." />
          ) : (
            <Suspense fallback={<LoadingSpinner label="Đang mở trình soạn bài giảng..." />}>
              <LazyInteractiveLessonStudio
                key={loadedLesson?.id || 'standalone-new'}
                initialLesson={loadedLesson}
              />
            </Suspense>
          )}
        </ErrorBoundary>
      </div>
    </Layout>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <GraphicsProvider>
              <NotificationProvider>
              <EconomyProvider>
                <AudioProvider>
                  <BrowserRouter>
                    <MaintenanceGate />
                    <ScrollToTop />
                    <WasmRouteBoundary>
                    <Suspense fallback={<RoutePageSkeleton />}>
                      <Routes>
                        <Route path="/" element={<LandingPage />} />
                        <Route path="/about" element={<AboutPage />} />
                        <Route path="/terms" element={<TermsPage />} />
                        <Route path="/privacy" element={<PrivacyPage />} />
                        <Route path="/guide" element={<GuidePage />} />
                        <Route path="/settings" element={<SettingsPage />} />
                        <Route path="/shop" element={<LazyShopPage />} />
                        <Route path="/compendium" element={<Navigate to="/shop?tab=compendium" replace />} />
                        <Route path="/market" element={<Navigate to="/shop?tab=market" replace />} />
                        <Route path="/leaderboards" element={<Navigate to="/community?tab=leaderboard" replace />} />
                        <Route path="/events" element={<EventsPage />} />

                        {/* Auth (Real Email OTP) */}
                        <Route path="/login" element={<LoginPage />} />
                        <Route path="/register" element={<RegisterPage />} />
                        <Route path="/forgot-password" element={<ForgotPasswordPage />} />

                        {/* Public Community Resources (Banks, Matrices, Shared Mistake Decks) */}
                        <Route path="/public/banks/:slug" element={<PublicResourcePage kind="bank" />} />
                        <Route path="/public/matrices/:slug" element={<PublicResourcePage kind="matrix" />} />
                        <Route path="/public/mistakes/:slug" element={<PublicResourcePage kind="mistake" />} />
                        <Route path="/public/mistake-decks/:slug" element={<PublicResourcePage kind="mistake" />} />

                        {/* Public Learning, Library & Exam Join */}
                        <Route path="/library" element={<LibraryPage />} />
                        <Route path="/community" element={<CommunityHubPage />} />
                        <Route path="/learn" element={<LearnPage />} />
                        <Route path="/learn/lesson/:lessonId" element={<InteractiveLessonReader />} />
                        <Route path="/learn/:pathId" element={<LearningPathPage />} />
                        <Route path="/join" element={<JoinExamPage />} />
                        <Route path="/exams" element={<JoinExamPage />} />
                        <Route path="/exam/:shareCode" element={<ExamRoomPage />} />

                        {/* Authenticated Student / Common Dashboard */}
                        <Route
                          path="/dashboard"
                          element={
                            <ProtectedRoute>
                              <StudentDashboardPage />
                            </ProtectedRoute>
                          }
                        />

                        {/* Classroom, Lesson Studio, Question Banks, Mistakes & Exams */}
                        <Route
                          path="/classes"
                          element={
                            <ProtectedRoute>
                              <ClassroomPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/classes/:classId"
                          element={
                            <ProtectedRoute>
                              <ClassroomPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/groups"
                          element={
                            <ProtectedRoute>
                              <PrivateGroupsPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/lessons/studio"
                          element={
                            <ProtectedRoute>
                              <StandaloneLessonStudioRoute />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/banks"
                          element={
                            <ProtectedRoute>
                              <QuestionBankPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/mistakes"
                          element={
                            <ProtectedRoute>
                              <MistakeNotebookPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/inbox"
                          element={
                            <ProtectedRoute>
                              <InboxPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/chat"
                          element={
                            <ProtectedRoute>
                              <ChatPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/quests"
                          element={
                            <ProtectedRoute>
                              <QuestsPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/career"
                          element={
                            <ProtectedRoute>
                              <CareerCompassPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/profile"
                          element={
                            <ProtectedRoute>
                              <PublicProfilePage />
                            </ProtectedRoute>
                          }
                        />
                        <Route path="/profile/:userId" element={<PublicProfilePage />} />
                        <Route path="/u/:username" element={<PublicProfilePage />} />
                        <Route path="/duel" element={<DuelArenaPage />} />
                        <Route path="/duel/:roomCode" element={<DuelArenaPage />} />
                        <Route
                          path="/teacher"
                          element={
                            <ProtectedRoute roles={['TEACHER', 'MODERATOR', 'ADMIN', 'SUPER_ADMIN']}>
                              <TeacherDashboardPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/exams/new"
                          element={
                            <ProtectedRoute>
                              <ExamCreatorPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/exams/create"
                          element={
                            <ProtectedRoute>
                              <ExamCreatorPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/exams/:id/edit"
                          element={
                            <ProtectedRoute>
                              <ExamCreatorPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/exams/:id/analytics"
                          element={
                            <ProtectedRoute>
                              <ExamAnalyticsPage />
                            </ProtectedRoute>
                          }
                        />

                        {/* Admin & Moderation Center */}
                        <Route
                          path="/admin"
                          element={
                            <ProtectedRoute roles={['MODERATOR', 'ADMIN', 'SUPER_ADMIN']}>
                              <AdminDashboardPage />
                            </ProtectedRoute>
                          }
                        />

                        <Route path="*" element={<NotFoundPage />} />
                      </Routes>
                    </Suspense>
                    </WasmRouteBoundary>
                    <GlobalEffectsOverlay />
                    <OnboardingTour />
                    <ConditionalHandbookWidget />
                  </BrowserRouter>
                </AudioProvider>
              </EconomyProvider>
            </NotificationProvider>
            </GraphicsProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
