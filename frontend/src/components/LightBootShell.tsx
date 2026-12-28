import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  FlaskConical,
  GraduationCap,
  KeyRound,
  LogIn,
  Moon,
  Sparkles,
  Sun,
  Users,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';

export const DRAFT_ROOM_CODE_KEY = 'metalearn_draft_room_code';

const LIGHT_BOOT_PATHS = new Set(['/', '/login', '/register', '/forgot-password']);

export function isLightBootPath(pathname: string): boolean {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return LIGHT_BOOT_PATHS.has(normalized || '/');
}

export const WasmBootSplash: React.FC<{ label?: string }> = ({
  label = 'Đang khởi động không gian học tập...',
}) => (
  <div
    role="status"
    aria-busy="true"
    aria-label={label}
    className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 text-ink"
  >
    <div className="flex flex-col items-center gap-4 text-center">
      <div className="flex items-center gap-2.5">
        <BrandLogo className="h-9 w-9" />
        <span className="text-lg font-bold tracking-tight text-ink">
          MetaLearn <span className="text-accent-600">AI</span>
        </span>
      </div>
      <div className="h-1.5 w-44 overflow-hidden rounded-full bg-surface-muted">
        <div className="h-full w-1/2 animate-pulse rounded-full bg-accent-600" />
      </div>
      <p className="text-xs font-medium text-ink-muted">{label}</p>
    </div>
  </div>
);

const LIGHT_FEATURE_CARDS = [
  {
    icon: Sparkles,
    title: 'Học thích ứng AI',
    subtitle: 'Chẩn đoán 5 phút, lộ trình đúng lỗ hổng kiến thức.',
    cta: 'Bắt đầu học',
    to: '/learn',
  },
  {
    icon: FlaskConical,
    title: 'Mô hình 2D & 3D',
    subtitle: 'Trực quan Toán, Lý, Hóa, Tin ngay trên trình duyệt.',
    cta: 'Mở thư viện',
    to: '/library',
  },
  {
    icon: ClipboardCheck,
    title: 'Phòng thi trực tuyến',
    subtitle: 'Làm bài mượt, xem bảng đáp án ngay sau khi nộp.',
    cta: 'Vào phòng thi',
    to: '/join',
  },
  {
    icon: Users,
    title: 'Lớp học & Giao bài',
    subtitle: 'Quản lý lớp, soạn bài giảng và theo dõi sổ điểm.',
    cta: 'Khám phá lớp học',
    to: '/classes',
  },
];

interface LightBootShellProps {
  pathname: string;
  onNavigateTarget: (path: string) => void;
}

/**
 * Zero-WASM, zero-catalog entry shell rendered at t = 0ms on Landing & Auth routes
 * while `wasm-core` stream-compiles in the background. Keeps Landing interactive
 * immediately without touching `getWasmSync()` or freezing partial catalogs.
 */
export const LightBootShell: React.FC<LightBootShellProps> = ({
  pathname,
  onNavigateTarget,
}) => {
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  );
  const [roomCode, setRoomCode] = useState<string>(() => {
    try {
      return sessionStorage.getItem(DRAFT_ROOM_CODE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [navigatingTo, setNavigatingTo] = useState<string | null>(null);

  useEffect(() => {
    try {
      if (roomCode) {
        sessionStorage.setItem(DRAFT_ROOM_CODE_KEY, roomCode);
      } else {
        sessionStorage.removeItem(DRAFT_ROOM_CODE_KEY);
      }
    } catch {
      // Ignore storage restrictions
    }
  }, [roomCode]);

  const toggleLightDark = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    const nextTheme = nextDark ? 'dark' : 'light';
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', nextTheme);
      document.documentElement.classList.toggle('dark', nextDark);
    }
    try {
      const raw = localStorage.getItem('metalearn_settings');
      const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      localStorage.setItem(
        'metalearn_settings',
        JSON.stringify({ ...parsed, theme: nextTheme, colorMode: nextTheme })
      );
    } catch {
      // Ignore storage quota errors
    }
  };

  const go = (to: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    setNavigatingTo(to);
    onNavigateTarget(to);
  };

  if (navigatingTo) {
    return <WasmBootSplash label="Đang mở không gian học tập..." />;
  }

  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (normalized === '/login' || normalized === '/register' || normalized === '/forgot-password') {
    const authTitle =
      normalized === '/register'
        ? 'Đăng ký MetaLearn AI'
        : normalized === '/forgot-password'
        ? 'Khôi phục mật khẩu'
        : 'Đăng nhập MetaLearn AI';
    return (
      <div className="app-shell flex min-h-screen flex-col bg-canvas text-ink">
        <div className="flex flex-1 flex-col items-center justify-center px-4 py-10">
          <div className="card w-full max-w-sm space-y-5 p-6 sm:p-7">
            <div className="flex items-center gap-2.5">
              <BrandLogo className="h-8 w-8 shrink-0" />
              <div>
                <h1 className="text-lg font-semibold text-ink">{authTitle}</h1>
                <p className="text-xs text-ink-muted">Đang chuẩn bị biểu mẫu bảo mật...</p>
              </div>
            </div>
            <div className="space-y-3">
              <div className="h-10 w-full animate-pulse rounded-xl bg-surface-muted" />
              <div className="h-10 w-full animate-pulse rounded-xl bg-surface-muted" />
              <div className="h-10 w-full animate-pulse rounded-xl bg-accent-600/20" />
            </div>
          </div>
        </div>
        <footer className="border-t border-line bg-surface/60 py-4 text-center text-xs text-ink-muted">
          © 2026 MetaLearn AI — Đội ngũ DNT
        </footer>
      </div>
    );
  }

  const handleQuickJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomCode.trim();
    const target = cleaned ? `/exam/${encodeURIComponent(cleaned)}` : '/join';
    setNavigatingTo(target);
    onNavigateTarget(target);
  };

  return (
    <div className="app-shell flex min-h-screen flex-col bg-canvas text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <a href="/" onClick={go('/')} className="flex shrink-0 items-center gap-2.5">
            <BrandLogo className="h-8 w-8 shrink-0" />
            <span className="whitespace-nowrap text-base font-semibold tracking-tight text-ink">
              MetaLearn <span className="text-accent-600">AI</span>
            </span>
          </a>

          <nav aria-label="Điều hướng trang chủ" className="hidden items-center gap-5 text-sm font-medium text-ink-secondary md:flex">
            <a href="/library" onClick={go('/library')} className="hover:text-ink">
              Thư viện 2D/3D
            </a>
            <a href="/learn" onClick={go('/learn')} className="hover:text-ink">
              Học thích ứng
            </a>
            <a href="/join" onClick={go('/join')} className="hover:text-ink">
              Phòng thi
            </a>
            <a href="/guide" onClick={go('/guide')} className="hover:text-ink">
              Hướng dẫn
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={toggleLightDark}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-surface text-ink-secondary hover:bg-surface-muted"
              aria-label="Đổi sáng tối nhanh"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <a
              href="/login"
              onClick={go('/login')}
              className="btn-primary min-h-[40px] whitespace-nowrap px-3.5 py-1.5 text-xs sm:text-sm"
            >
              <LogIn className="h-4 w-4" />
              Đăng nhập
            </a>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 pb-12 pt-12 sm:px-6 sm:pt-16">
          <div className="grid items-center gap-10 lg:grid-cols-[1.2fr_0.8fr]">
            <div>
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-accent-200 bg-accent-50 px-3 py-1 text-xs font-medium text-accent-700 dark:border-accent-800 dark:bg-accent-950/60 dark:text-accent-300">
                <GraduationCap className="h-3.5 w-3.5" />
                Nền tảng học tập & khảo thí cho mọi cấp học
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-5xl">
                Học thông minh hơn. Thi tự tin hơn.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-ink-secondary">
                Chẩn đoán kiến thức trong 5 phút, khám phá mô hình 2D/3D trực quan và luyện đề trực tuyến trên mọi thiết bị.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <a href="/learn" onClick={go('/learn')} className="btn-accent px-5 py-2.5 text-sm">
                  <Sparkles className="h-4 w-4" />
                  Học ngay miễn phí
                </a>
                <a href="/library" onClick={go('/library')} className="btn-secondary px-5 py-2.5 text-sm">
                  <BookOpen className="h-4 w-4" />
                  Xem mô hình 2D/3D
                </a>
              </div>
            </div>

            <div className="card p-6 shadow-sm">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-50 text-accent-600 dark:bg-accent-950/60 dark:text-accent-400">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-ink">Vào phòng thi nhanh</h2>
                  <p className="text-xs text-ink-muted">Nhập mã đề do giáo viên chia sẻ</p>
                </div>
              </div>

              <form onSubmit={handleQuickJoin} className="mt-4 space-y-3">
                <input
                  className="input font-mono text-sm tracking-wide"
                  placeholder="Nhập mã phòng thi..."
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value)}
                  aria-label="Mã phòng thi"
                />
                <button type="submit" className="btn-primary w-full text-sm">
                  Mở phòng thi
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>

          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {LIGHT_FEATURE_CARDS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.to} className="card flex flex-col justify-between p-5">
                  <div>
                    <div className="mb-3.5 flex h-10 w-10 items-center justify-center rounded-lg bg-accent-50 text-accent-600 dark:bg-accent-950/60 dark:text-accent-400">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h2 className="text-base font-semibold text-ink">{item.title}</h2>
                    <p className="mt-1.5 text-sm text-ink-muted">{item.subtitle}</p>
                  </div>
                  <a
                    href={item.to}
                    onClick={go(item.to)}
                    className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-accent-600 hover:underline"
                  >
                    {item.cta}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </a>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface/60 py-6 text-center text-xs text-ink-muted">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6">
          <span>© 2026 MetaLearn AI — Phát triển bởi Đội ngũ DNT.</span>
          <div className="flex flex-wrap items-center gap-4">
            <a href="/about" onClick={go('/about')} className="hover:text-ink">Giới thiệu</a>
            <a href="/guide" onClick={go('/guide')} className="hover:text-ink">Hướng dẫn</a>
            <a href="/terms" onClick={go('/terms')} className="hover:text-ink">Điều khoản</a>
            <a href="/privacy" onClick={go('/privacy')} className="hover:text-ink">Bảo mật</a>
          </div>
        </div>
      </footer>
    </div>
  );
};
