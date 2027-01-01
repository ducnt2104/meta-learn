import { useCallback, useEffect, useMemo, useState } from 'react';
import { Monitor, Smartphone } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { getLocalWalletState } from '@/lib/indexedDb';
import { adaptTextForDevice, detectHandbookDeviceMode } from '@/handbook/handbookData';
import {
  SPOTLIGHT_STEPS_EVENT,
  SpotlightEngine,
  type SpotlightStep,
} from './SpotlightEngine';

export const ONBOARDING_COMPLETED_KEY = 'onboarding_completed_v1';
const LEGACY_TOUR_SEEN_KEY = 'metalearn_tour_seen_v2';
const SESSION_DISMISSED_KEY = 'onboarding_dismissed_session_v1';

export type TourRole = 'STUDENT' | 'TEACHER';
export type TourDeviceMode = 'mobile' | 'desktop';

type SpotlightMode = 'onboarding' | 'custom';

function readOnboardingCompleted(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_COMPLETED_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeOnboardingCompleted(): void {
  try {
    localStorage.setItem(ONBOARDING_COMPLETED_KEY, 'true');
    localStorage.setItem(LEGACY_TOUR_SEEN_KEY, '1');
    sessionStorage.removeItem(SESSION_DISMISSED_KEY);
  } catch {
    // storage quota ignored
  }
}

function markDismissedThisSession(): void {
  try {
    sessionStorage.setItem(SESSION_DISMISSED_KEY, '1');
  } catch {
    // ignore
  }
}

export function detectDefaultTourDevice(): TourDeviceMode {
  return detectHandbookDeviceMode();
}

export function buildOnboardingSteps(
  role: TourRole,
  alreadyCompleted: boolean,
  device: TourDeviceMode = 'desktop',
): SpotlightStep[] {
  const isTeacher = role === 'TEACHER';
  const isMobile = device === 'mobile';

  return [
    {
      id: 'onboarding-overview',
      tourId: 'nav-overview',
      badge: isTeacher ? 'Giáo viên' : 'Học sinh',
      title: isTeacher
        ? 'Trung tâm Tổng quan Giáo viên'
        : 'Bảng điều khiển Tổng quan của bạn',
      description: isTeacher
        ? 'Theo dõi nhanh tất cả đề thi đã tạo, số lượt nộp bài mới, phổ điểm lớp học và lối tắt công việc hằng ngày tại đây.'
        : 'Xem nhanh tiến độ học tập, chuỗi điểm danh mỗi ngày, các lộ trình đang học dở và kết quả kiểm tra gần nhất.',
      tip: isMobile
        ? 'Thanh điều hướng phía dưới màn hình giúp bạn chạm chuyển nhanh giữa Tổng quan, Học tập, Phòng thi, Cộng đồng và Cửa hàng.'
        : 'Mọi tính năng học, thi và cá nhân hóa đều nằm gọn trong thanh điều hướng chính.',
    },
    {
      id: 'onboarding-learn',
      tourId: 'nav-learn',
      badge: 'Học tập',
      title: 'Thư viện 2D/3D, Học thích ứng AI & Sổ tay câu sai',
      description: isTeacher
        ? 'Mở kho mô phỏng 2D/3D trực quan để trình chiếu ngay trên lớp, tra cứu học liệu theo khối lớp và bài giảng tương tác.'
        : 'Chẩn đoán năng lực nhanh, chụp ảnh bài khó để AI giải chi tiết, xoay mô hình 2D/3D trực quan và ôn câu sai bằng thẻ ghi nhớ.',
      tip: isMobile
        ? 'Vuốt ngang thanh chế độ học tập ở đầu trang để chuyển nhanh giữa Lý thuyết, Ví dụ mẫu, Luyện tập và Lỗi sai.'
        : 'Bạn có thể lưu ngoại tuyến các mô phỏng 2D/3D để mở mượt mà ngay cả khi không có Wi-Fi.',
    },
    {
      id: 'onboarding-exam',
      tourId: 'nav-exam',
      badge: 'Phòng thi',
      title: isTeacher
        ? 'Tạo đề kéo-thả & Ngân hàng câu hỏi'
        : 'Phòng thi trực tuyến & Đáp án tức thì',
      description: isTeacher
        ? 'Kéo-thả tệp Word, Excel, PDF hoặc Ảnh để tạo đề nhanh, tự đặt mã phòng thi và xuất bản in khi cần thi giấy.'
        : 'Nhập mã phòng thi làm đủ 4 phần (Trắc nghiệm, Đúng/Sai, Trả lời ngắn, Tự luận), tự lưu nháp và hỏi AI giải thích từng câu.',
      tip: 'Hệ thống tự động lưu ngoại tuyến từng đáp án — rớt mạng hay tải lại trang vẫn an toàn tuyệt đối.',
    },
    {
      id: 'onboarding-classes',
      tourId: 'nav-classes',
      badge: 'Lớp học',
      title: isTeacher
        ? 'Quản lý Lớp học & Bài giảng tương tác'
        : 'Lớp học & Bài tập từ Giáo viên',
      description: isTeacher
        ? 'Mời học sinh bằng mã lớp, QR hoặc tệp Excel/CSV; soạn Bài giảng tương tác có sơ đồ tư duy, biểu đồ và mô hình nhúng.'
        : 'Tham gia lớp học bằng mã mời để nhận thông báo, bài giảng trực quan, làm bài tập đúng hạn và xem bảng điểm minh bạch.',
      tip: 'Mọi bài kiểm tra được giao trong lớp đều tự đồng bộ hạn nộp và nhắc nhở kịp thời.',
    },
    isMobile
      ? {
          id: 'onboarding-search',
          tourId: 'header-search-btn',
          badge: 'Tìm nhanh',
          title: 'Tìm nhanh mọi thứ chỉ với 1 chạm',
          description:
            'Chạm vào biểu tượng kính lúp ở góc trên để tìm nhanh bài học, mã đề, lớp học, mô phỏng 2D/3D hoặc đổi giao diện tức thì.',
          tip: 'Hỗ trợ gõ tiếng Việt không dấu cực nhanh — chạm trực tiếp vào kết quả để mở ngay.',
        }
      : {
          id: 'onboarding-search',
          tourId: 'header-search-btn',
          badge: 'Phím tắt',
          title: 'Tìm nhanh mọi thứ với Ctrl + K',
          description:
            'Bấm vào ô Tìm nhanh (hoặc nhấn tổ hợp Ctrl + K) để nhảy tức thì tới bất kỳ đề thi, lớp học, mô hình 2D/3D nào hoặc đổi giao diện trong 1 giây.',
          tip: 'Hỗ trợ gõ tiếng Việt không dấu cực nhanh, dùng mũi tên ↑ ↓ và Enter để mở ngay.',
        },
    {
      id: 'onboarding-coin-wallet',
      tourId: 'header-coin-wallet',
      badge: 'MetaLearn Coin',
      title: 'Ví MetaLearn Coin & Cửa hàng',
      description:
        'Học chăm, điểm danh mỗi ngày và hoàn thành nhiệm vụ để nhận MetaLearn Coin miễn phí, mở khóa giao diện và hiệu ứng yêu thích.',
      tip: 'Mỗi danh mục trong Cửa hàng đều có sẵn vật phẩm miễn phí 0 MLC và chế độ Xem trước trực tiếp.',
    },
    {
      id: 'onboarding-handbook-final',
      tourId: 'floating-handbook-btn',
      badge: 'Quan trọng nhất',
      title: 'Cuốn Sổ tay Hướng dẫn luôn ở góc màn hình',
      description: isMobile
        ? 'Bất cứ lúc nào cần xem hướng dẫn chi tiết từng tính năng, mẹo tự học hoặc chạy lại hướng dẫn tương tác, hãy chạm vào cuốn sổ này!'
        : 'Bất cứ lúc nào cần xem hướng dẫn chi tiết từng tính năng, mẹo nâng cao hoặc chạy lại hướng dẫn tương tác, hãy bấm vào cuốn sổ này!',
      tip: alreadyCompleted
        ? isMobile
          ? 'Bạn có thể chạm trực tiếp vào Cuốn Sổ ngay bây giờ hoặc nhấn Hoàn thành để bắt đầu học.'
          : 'Bạn có thể bấm trực tiếp vào Cuốn Sổ ngay bây giờ hoặc nhấn Hoàn thành để bắt đầu học.'
        : isMobile
        ? 'Chạm Hoàn thành (hoặc chạm trực tiếp vào Cuốn Sổ) để nhận ngay +100 MetaLearn Coin khởi đầu!'
        : 'Nhấn Hoàn thành (hoặc bấm trực tiếp vào Cuốn Sổ) để nhận ngay +100 MetaLearn Coin khởi đầu!',
      interactive: true,
    },
  ];
}

export function launchOnboardingTour(role?: TourRole, device?: TourDeviceMode): void {
  window.dispatchEvent(new CustomEvent('metalearn:start-tour', { detail: { role, device } }));
}

export function OnboardingTour() {
  const { user, isAuthenticated } = useAuth();

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<SpotlightMode>('onboarding');
  const [role, setRole] = useState<TourRole>('STUDENT');
  const [device, setDevice] = useState<TourDeviceMode>(() => detectDefaultTourDevice());
  const [stepIdx, setStepIdx] = useState(0);
  const [customSteps, setCustomSteps] = useState<SpotlightStep[]>([]);
  const [alreadyCompleted, setAlreadyCompleted] = useState<boolean>(() => readOnboardingCompleted());

  useEffect(() => {
    if (user?.role === 'TEACHER' || user?.role === 'ADMIN') {
      setRole('TEACHER');
    } else {
      setRole('STUDENT');
    }
  }, [user?.role]);

  // Listen for manual tour launch (GuidePage, SettingsPage, CommandPalette, Handbook)
  useEffect(() => {
    const onStartTour = (ev: Event) => {
      const detail = (ev as CustomEvent<{ role?: TourRole; device?: TourDeviceMode }>).detail;
      if (detail?.role === 'STUDENT' || detail?.role === 'TEACHER') {
        setRole(detail.role);
      }
      setDevice(detail?.device ?? detectDefaultTourDevice());
      setAlreadyCompleted(readOnboardingCompleted());
      setMode('onboarding');
      setCustomSteps([]);
      setStepIdx(0);
      setOpen(true);
    };

    const onSpotlightSteps = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{ steps?: SpotlightStep[]; deviceMode?: TourDeviceMode }>
      ).detail;
      if (!detail?.steps || detail.steps.length === 0) return;
      setDevice(detail.deviceMode ?? detectDefaultTourDevice());
      setMode('custom');
      setCustomSteps(detail.steps);
      setStepIdx(0);
      setOpen(true);
    };

    window.addEventListener('metalearn:start-tour', onStartTour);
    window.addEventListener(SPOTLIGHT_STEPS_EVENT, onSpotlightSteps);
    return () => {
      window.removeEventListener('metalearn:start-tour', onStartTour);
      window.removeEventListener(SPOTLIGHT_STEPS_EVENT, onSpotlightSteps);
    };
  }, []);

  // Sync completion state quietly; users can launch the tour anytime from Handbook / Settings / Guide.
  useEffect(() => {
    if (!isAuthenticated || readOnboardingCompleted()) return;
    let cancelled = false;
    getLocalWalletState()
      .then((wallet) => {
        if (cancelled) return;
        if (wallet?.onboarding_completed_v1) {
          writeOnboardingCompleted();
          setAlreadyCompleted(true);
        }
      })
      .catch((err) => {
        console.warn('[OnboardingTour] Could not inspect local wallet completion flag:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  const onboardingSteps = useMemo(
    () => buildOnboardingSteps(role, alreadyCompleted, device),
    [role, alreadyCompleted, device],
  );

  const adaptedCustomSteps = useMemo(() => {
    if (device !== 'mobile') return customSteps;
    return customSteps.map((st) => ({
      ...st,
      title: adaptTextForDevice(st.title, 'mobile'),
      description: adaptTextForDevice(st.description, 'mobile'),
      tip: st.tip ? adaptTextForDevice(st.tip, 'mobile') : undefined,
    }));
  }, [customSteps, device]);

  const activeSteps = mode === 'custom' ? adaptedCustomSteps : onboardingSteps;

  const completeOnboarding = useCallback(() => {
    setOpen(false);
    if (mode !== 'onboarding') return;

    const wasCompleted = readOnboardingCompleted();
    writeOnboardingCompleted();
    setAlreadyCompleted(true);

    window.dispatchEvent(
      new CustomEvent('metalearn:onboarding-completed', {
        detail: { completed: true },
      }),
    );

    if (!wasCompleted) {
      window.dispatchEvent(
        new CustomEvent('metalearn:award-coin', {
          detail: {
            reason: 'onboarding_complete',
            idempotencyKey: 'onboarding_complete_v1',
            label: 'Hoàn thành hướng dẫn lần đầu (+100 MLC)',
          },
        }),
      );
    }
  }, [mode]);

  const skipTour = useCallback(() => {
    setOpen(false);
    if (mode === 'onboarding') {
      markDismissedThisSession();
    }
  }, [mode]);

  useEffect(() => {
    if (!open) return;
    const onHandbookOpened = () => {
      if (mode === 'onboarding' && stepIdx >= onboardingSteps.length - 1) {
        completeOnboarding();
      } else {
        setOpen(false);
      }
    };
    window.addEventListener('metalearn:handbook-opened', onHandbookOpened);
    return () => window.removeEventListener('metalearn:handbook-opened', onHandbookOpened);
  }, [open, mode, stepIdx, onboardingSteps.length, completeOnboarding]);

  const headerControls = (
    <div className="flex flex-wrap items-center gap-1.5">
      {/* 2-Device Toggle Pill: Điện thoại | Máy tính */}
      <div
        className="inline-flex rounded-lg border border-line bg-surface p-0.5 text-[11px]"
        role="group"
        aria-label="Chọn thiết bị xem hướng dẫn"
      >
        <button
          type="button"
          onClick={() => setDevice('mobile')}
          aria-pressed={device === 'mobile'}
          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium transition-colors ${
            device === 'mobile'
              ? 'bg-accent-600 text-white'
              : 'text-ink-muted hover:text-ink'
          }`}
        >
          <Smartphone className="h-3 w-3" />
          <span>Điện thoại</span>
        </button>
        <button
          type="button"
          onClick={() => setDevice('desktop')}
          aria-pressed={device === 'desktop'}
          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium transition-colors ${
            device === 'desktop'
              ? 'bg-accent-600 text-white'
              : 'text-ink-muted hover:text-ink'
          }`}
        >
          <Monitor className="h-3 w-3" />
          <span>Máy tính</span>
        </button>
      </div>

      {mode === 'onboarding' && (
        <div
          className="inline-flex rounded-lg border border-line bg-surface p-0.5 text-[11px]"
          role="group"
          aria-label="Chọn vai trò xem hướng dẫn"
        >
          <button
            type="button"
            onClick={() => {
              setRole('STUDENT');
              setStepIdx(0);
            }}
            className={`rounded-md px-2 py-0.5 font-medium transition-colors ${
              role === 'STUDENT'
                ? 'bg-accent-600 text-white'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Học sinh
          </button>
          <button
            type="button"
            onClick={() => {
              setRole('TEACHER');
              setStepIdx(0);
            }}
            className={`rounded-md px-2 py-0.5 font-medium transition-colors ${
              role === 'TEACHER'
                ? 'bg-accent-600 text-white'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Giáo viên
          </button>
        </div>
      )}
    </div>
  );

  return (
    <SpotlightEngine
      open={open}
      steps={activeSteps}
      stepIndex={stepIdx}
      onStepChange={setStepIdx}
      onComplete={completeOnboarding}
      onSkip={skipTour}
      headerExtra={headerControls}
      deviceMode={device}
      completeLabel={
        mode === 'onboarding' && !alreadyCompleted ? 'Hoàn thành (+100 MLC)' : 'Hoàn thành'
      }
    />
  );
}
