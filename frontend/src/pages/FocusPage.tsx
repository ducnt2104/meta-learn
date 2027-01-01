import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Clock,
  Flame,
  History,
  Lock,
  Music2,
  Play,
  ShieldCheck,
  Sparkles,
  Timer,
} from 'lucide-react';
import { Layout } from '@/components/Layout';
import {
  FocusLockdownOverlay,
  type LockdownLaunchConfig,
} from '@/components/focus/FocusLockdownOverlay';
import { AudioMixerPanel } from '@/components/audio/AudioMixerPanel';
import { useToast } from '@/contexts/ToastContext';
import type {
  FocusClockStyle,
  FocusLockdownMode,
  FocusLockdownSession,
  FocusTimerDirection,
} from '@/types/v8';

const POMODORO_PRESETS = [
  { id: '25/5', label: '25 / 5 phút', focus: 25, brk: 5, reward: '+25 MLC' },
  { id: '50/10', label: '50 / 10 phút', focus: 50, brk: 10, reward: '+50 MLC' },
  { id: '90/15', label: '90 / 15 phút', focus: 90, brk: 15, reward: '+85 MLC' },
] as const;

const HISTORY_STORAGE_KEY = 'metalearn_focus_lockdown_history_v8';

function loadFocusHistory(): FocusLockdownSession[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as FocusLockdownSession[]).slice(0, 12) : [];
  } catch {
    return [];
  }
}

function saveFocusHistory(list: FocusLockdownSession[]): void {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(list.slice(0, 12)));
  } catch {
    // ignore quota errors
  }
}

export function FocusPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();

  const initialModeParam = searchParams.get('mode');
  const [mode, setMode] = useState<FocusLockdownMode>(
    initialModeParam === 'direct_clock' ? 'direct_clock' : 'pomodoro_strict',
  );
  const [targetMinutes, setTargetMinutes] = useState<number>(25);
  const [breakMinutes, setBreakMinutes] = useState<number>(5);
  const [customMinutes, setCustomMinutes] = useState<string>('45');
  const [useCustom, setUseCustom] = useState(false);
  const [clockStyle, setClockStyle] = useState<FocusClockStyle>('flip');
  const [timerDirection, setTimerDirection] = useState<FocusTimerDirection>('countdown');
  const [goalNote, setGoalNote] = useState('');
  const [lockdownOpen, setLockdownOpen] = useState(false);
  const [activeConfig, setActiveConfig] = useState<LockdownLaunchConfig | null>(null);
  const [history, setHistory] = useState<FocusLockdownSession[]>(loadFocusHistory);
  const [showAudioSetup, setShowAudioSetup] = useState(false);

  // Allow 1-tap auto-launch via `/focus?mode=pomodoro_strict&autostart=1` or `/focus?mode=direct_clock&autostart=1`
  useEffect(() => {
    const qMode = searchParams.get('mode');
    if (qMode === 'direct_clock' || qMode === 'pomodoro_strict') {
      setMode(qMode);
    }
    const qGoal = searchParams.get('goal');
    if (qGoal) setGoalNote(qGoal);
    const qMin = Number(searchParams.get('minutes'));
    if (Number.isFinite(qMin) && qMin >= 5 && qMin <= 240) {
      setTargetMinutes(qMin);
    }

    if (searchParams.get('autostart') === '1' && !lockdownOpen) {
      const resolvedMode: FocusLockdownMode =
        qMode === 'direct_clock' ? 'direct_clock' : 'pomodoro_strict';
      const resolvedMinutes =
        Number.isFinite(qMin) && qMin >= 5 && qMin <= 240 ? qMin : 25;
      setActiveConfig({
        mode: resolvedMode,
        clockStyle: resolvedMode === 'direct_clock' ? 'flip' : 'ring',
        timerDirection: resolvedMode === 'direct_clock' ? 'stopwatch' : 'countdown',
        targetMinutes: resolvedMinutes,
        breakMinutes: 5,
        goalNote: qGoal || '',
      });
      setLockdownOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('autostart');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, lockdownOpen]);

  const handleLaunch = () => {
    const mins = useCustom
      ? Math.max(5, Math.min(240, Math.round(Number(customMinutes) || 25)))
      : targetMinutes;

    const launchCfg: LockdownLaunchConfig = {
      mode,
      clockStyle,
      timerDirection: mode === 'pomodoro_strict' ? 'countdown' : timerDirection,
      targetMinutes: mins,
      breakMinutes,
      goalNote: goalNote.trim(),
    };
    setActiveConfig(launchCfg);
    setLockdownOpen(true);
  };

  const handleExitLockdown = (finalSession: FocusLockdownSession | null) => {
    setLockdownOpen(false);
    if (!finalSession) return;
    setHistory((prev) => {
      const next = [finalSession, ...prev.filter((s) => s.id !== finalSession.id)].slice(0, 12);
      saveFocusHistory(next);
      return next;
    });
    if (finalSession.status === 'completed') {
      toast.success(
        finalSession.rewarded_mlc > 0
          ? `Hoàn thành phiên tập trung! +${finalSession.rewarded_mlc} MLC.`
          : 'Hoàn thành phiên tập trung xuất sắc!',
      );
    } else if (finalSession.status === 'failed_violation') {
      toast.error('Phiên tập trung đã bị hủy do vi phạm kỷ luật.');
    } else if (finalSession.status === 'surrendered') {
      toast.info(`Đã dừng phiên tập trung (${finalSession.surrender_reason || 'Dừng sớm'}).`);
    }
  };

  return (
    <Layout>
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Hero Header */}
        <section className="card relative overflow-hidden p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <span className="badge-accent inline-flex items-center gap-1.5 text-xs">
                <ShieldCheck className="h-3.5 w-3.5" />
                Không Gian Tập Trung Kỷ Luật Cao
              </span>
              <h1 className="text-xl font-black tracking-tight text-ink sm:text-2xl">
                Pomodoro Nghiêm Ngặt & Đồng Hồ Học Trực Tiếp
              </h1>
              <p className="max-w-2xl text-sm text-ink-secondary">
                Khóa toàn màn hình, giữ sáng màn hình, cảnh báo ngay khi chuyển tab hoặc thoát
                toàn màn hình, tích hợp Trình Phát Nhạc Tập Trung YouTube không gián đoạn.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAudioSetup((v) => !v)}
              className="btn-secondary min-h-[42px] shrink-0 px-3.5 text-xs font-semibold"
            >
              <Music2 className="h-4 w-4 text-accent-600" />
              {showAudioSetup ? 'Ẩn Bộ trộn nhạc' : 'Cài nhạc & Bộ trộn 4 kênh'}
            </button>
          </div>

          {/* 2 Mode Selector Cards */}
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                setMode('pomodoro_strict');
                setTimerDirection('countdown');
              }}
              className={`rounded-2xl border p-4 text-left transition-all ${
                mode === 'pomodoro_strict'
                  ? 'border-accent-600 bg-accent-600/10 ring-1 ring-accent-600'
                  : 'border-line bg-surface hover:border-line-strong'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-accent-600 text-white">
                  <Lock className="h-4 w-4" />
                </span>
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  Thưởng MLC + Chuỗi
                </span>
              </div>
              <h2 className="mt-3 text-base font-bold text-ink">
                Chế độ 1: Pomodoro Tập Trung Cao Độ
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                Chu kỳ 25/5, 50/10, 90/15 hoặc tùy chọn. Khóa điều hướng, đếm vi phạm kỷ luật
                nghiêm ngặt và yêu cầu nhấn giữ 5 giây nếu dừng khẩn cấp.
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('direct_clock');
                setClockStyle('flip');
              }}
              className={`rounded-2xl border p-4 text-left transition-all ${
                mode === 'direct_clock'
                  ? 'border-sky-500 bg-sky-500/10 ring-1 ring-sky-500'
                  : 'border-line bg-surface hover:border-line-strong'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-sky-600 text-white">
                  <Clock className="h-4 w-4" />
                </span>
                <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-bold text-sky-700 dark:text-sky-300">
                  Đặt trên bàn học
                </span>
              </div>
              <h2 className="mt-3 text-base font-bold text-ink">
                Chế độ 2: Học Trực Tiếp — Đồng Hồ Thuần Khiết
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                Đồng hồ cỡ lớn nhìn rõ từ xa cho giờ học sách vở giấy (Đồng hồ lật hoặc Vòng tròn
                tiến độ), hỗ trợ Đếm ngược hoặc Đếm giờ học thực tế + nhạc YouTube ngay trong màn
                khóa.
              </p>
            </button>
          </div>
        </section>

        {/* Session Configuration Card */}
        <section className="card space-y-5 p-5 sm:p-6">
          <div className="space-y-2">
            <label htmlFor="focus-goal-input" className="text-xs font-bold text-ink">
              Mục tiêu phiên học
            </label>
            <input
              id="focus-goal-input"
              type="text"
              maxLength={120}
              value={goalNote}
              onChange={(e) => setGoalNote(e.target.value)}
              placeholder="Ví dụ: Hoàn thành 30 câu Nguyên hàm, Đọc xong Chương 4 Sinh học..."
              className="input w-full text-sm"
            />
          </div>

          {mode === 'direct_clock' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <p className="text-xs font-bold text-ink">Kiểu đếm thời gian</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTimerDirection('countdown')}
                    className={`min-h-[42px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      timerDirection === 'countdown'
                        ? 'border-accent-600 bg-accent-600 text-white'
                        : 'border-line bg-surface text-ink-secondary hover:text-ink'
                    }`}
                  >
                    Đếm ngược
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimerDirection('stopwatch')}
                    className={`min-h-[42px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      timerDirection === 'stopwatch'
                        ? 'border-accent-600 bg-accent-600 text-white'
                        : 'border-line bg-surface text-ink-secondary hover:text-ink'
                    }`}
                  >
                    Đếm giờ học thực tế
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-ink">Giao diện đồng hồ</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setClockStyle('flip')}
                    className={`min-h-[42px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      clockStyle === 'flip'
                        ? 'border-sky-600 bg-sky-600 text-white'
                        : 'border-line bg-surface text-ink-secondary hover:text-ink'
                    }`}
                  >
                    Đồng hồ lật
                  </button>
                  <button
                    type="button"
                    onClick={() => setClockStyle('ring')}
                    className={`min-h-[42px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      clockStyle === 'ring'
                        ? 'border-sky-600 bg-sky-600 text-white'
                        : 'border-line bg-surface text-ink-secondary hover:text-ink'
                    }`}
                  >
                    Vòng tròn tiến độ
                  </button>
                </div>
              </div>
            </div>
          )}

          {(mode === 'pomodoro_strict' || timerDirection === 'countdown') && (
            <div className="space-y-2.5">
              <p className="text-xs font-bold text-ink">Chọn thời lượng tập trung</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {POMODORO_PRESETS.map((p) => {
                  const active = !useCustom && targetMinutes === p.focus;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setUseCustom(false);
                        setTargetMinutes(p.focus);
                        setBreakMinutes(p.brk);
                      }}
                      className={`flex min-h-[58px] flex-col items-center justify-center rounded-xl border p-2 text-center transition-all ${
                        active
                          ? 'border-accent-600 bg-accent-600/10 text-accent-700 ring-1 ring-accent-600 dark:text-accent-300'
                          : 'border-line bg-surface text-ink-secondary hover:border-line-strong'
                      }`}
                    >
                      <span className="font-mono text-sm font-bold">{p.label}</span>
                      <span className="mt-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                        {p.reward}
                      </span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setUseCustom(true)}
                  className={`flex min-h-[58px] flex-col items-center justify-center rounded-xl border p-2 text-center transition-all ${
                    useCustom
                      ? 'border-accent-600 bg-accent-600/10 text-accent-700 ring-1 ring-accent-600 dark:text-accent-300'
                      : 'border-line bg-surface text-ink-secondary hover:border-line-strong'
                  }`}
                >
                  <span className="text-xs font-bold">Tùy chỉnh</span>
                  <span className="mt-0.5 text-[10px] text-ink-muted">5 – 240 phút</span>
                </button>
              </div>

              {useCustom && (
                <div className="flex items-center gap-2 pt-1">
                  <Timer className="h-4 w-4 text-accent-600" />
                  <input
                    type="number"
                    min={5}
                    max={240}
                    value={customMinutes}
                    onChange={(e) => setCustomMinutes(e.target.value)}
                    className="input w-28 font-mono text-sm"
                    aria-label="Số phút tùy chỉnh"
                  />
                  <span className="text-xs text-ink-muted">phút tập trung liên tục</span>
                </div>
              )}
            </div>
          )}

          {/* Discipline Rules Summary */}
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
            <p className="flex items-center gap-1.5 font-bold">
              <Flame className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              Quy tắc Tập trung Nghiêm ngặt
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-5">
              <li>
                Rời tab, thoát toàn màn hình hoặc bấm Quay lại sẽ phát chuông cảnh báo và trừ điểm
                kỷ luật.
              </li>
              <li>
                Vi phạm từ <strong>3 lần trở lên</strong> hoặc rời màn hình tổng cộng{' '}
                <strong>quá 15 giây</strong> sẽ tự động hủy phiên và mất thưởng chuỗi.
              </li>
              <li>
                Dừng khẩn cấp đòi hỏi <strong>nhấn giữ liên tục 5 giây</strong> và chọn lý do.
              </li>
            </ul>
          </div>

          <button
            type="button"
            onClick={handleLaunch}
            className="btn-accent min-h-[48px] w-full justify-center text-sm font-bold shadow-lg"
          >
            <Play className="h-4 w-4" />
            {mode === 'direct_clock'
              ? 'Bắt đầu Đồng Hồ Học Trực Tiếp'
              : 'Bắt đầu Tập trung Nghiêm ngặt'}
          </button>
        </section>

        {/* Optional Embedded 4-Channel Audio Mixer & YouTube Player */}
        {showAudioSetup && <AudioMixerPanel />}

        {/* Recent Lockdown Sessions Log */}
        {history.length > 0 && (
          <section className="card space-y-3 p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
              <History className="h-4 w-4 text-accent-600" />
              Nhật ký phiên tập trung gần đây
            </h3>
            <div className="divide-y divide-line">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="truncate font-semibold text-ink">
                      {item.goal_note ||
                        (item.mode === 'direct_clock'
                          ? 'Học Trực Tiếp — Đồng Hồ Thuần Khiết'
                          : `Pomodoro Nghiêm ngặt (${item.target_minutes} phút)`)}
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      Kỷ luật {item.integrity_score}/100 · Vi phạm {item.violation_count}/
                      {item.max_violations}
                      {item.surrender_reason ? ` · Lý do: ${item.surrender_reason}` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {item.rewarded_mlc > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                        <Sparkles className="h-3 w-3" />+{item.rewarded_mlc} MLC
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        item.status === 'completed'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : item.status === 'failed_violation'
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {item.status === 'completed'
                        ? 'Hoàn thành'
                        : item.status === 'failed_violation'
                        ? 'Vi phạm kỷ luật'
                        : 'Dừng sớm'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {activeConfig && (
        <FocusLockdownOverlay
          open={lockdownOpen}
          config={activeConfig}
          onExit={handleExitLockdown}
        />
      )}
    </Layout>
  );
}

export default FocusPage;
