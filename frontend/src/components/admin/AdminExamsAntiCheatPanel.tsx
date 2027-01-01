import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Filter,
  Loader2,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import {
  getAdminCheatLogs,
  getAdminExamsGovernance,
  patchAdminExamGovernance,
  type AdminCheatLogItem,
  type AdminCheatLogsResponse,
  type AdminExamAntiCheatSummary,
  type AdminExamGovernanceItem,
  type CheatLogSeverity,
} from '@/lib/apiV6Admin';
import { formatDateTime, formatNumber } from '@/lib/format';

export const CHEAT_SEVERITY_META: Record<
  CheatLogSeverity,
  { label: string; badgeClass: string }
> = {
  high: { label: 'Nghiêm trọng', badgeClass: 'badge-danger' },
  medium: { label: 'Trung bình', badgeClass: 'badge-warning' },
  low: { label: 'Nhẹ', badgeClass: 'badge-neutral' },
};

export function formatCheatEventLabel(eventType: string, fallback?: string): string {
  if (fallback && fallback.trim()) return fallback.trim();
  switch (eventType.trim().toLowerCase()) {
    case 'tab_switch':
    case 'visibility_hidden':
    case 'tab_hidden':
      return 'Chuyển tab / rời màn hình';
    case 'window_blur':
    case 'blur':
      return 'Mất tiêu điểm cửa sổ';
    case 'fullscreen_exit':
    case 'exit_fullscreen':
      return 'Thoát chế độ toàn màn hình';
    case 'devtools':
    case 'devtools_shortcut':
      return 'Mở DevTools / phím tắt kiểm tra';
    case 'screenshot_attempt':
      return 'Thao tác chụp ảnh màn hình';
    case 'session_conflict':
    case 'multi_session':
      return 'Xung đột phiên làm bài (2 thiết bị/tab)';
    case 'copy_attempt':
    case 'copy':
    case 'context_menu':
    case 'right_click':
      return 'Sao chép / chuột phải';
    case 'paste_attempt':
    case 'paste':
      return 'Dán nội dung';
    default:
      return eventType || 'Cảnh báo giám sát';
  }
}

export function summarizeAntiCheatFlags(cfg?: AdminExamAntiCheatSummary | null): string[] {
  if (!cfg || !cfg.enabled) return ['Tắt giám sát'];
  const tags: string[] = [];
  if (cfg.track_tab_switch) tags.push('Chuyển tab');
  if (cfg.require_fullscreen) tags.push('Toàn màn hình');
  if (cfg.detect_devtools_shortcuts) tags.push('Chặn DevTools');
  if (cfg.show_watermark) tags.push('Watermark');
  if (cfg.enforce_single_session) tags.push('1 Phiên');
  if (cfg.block_copy_context) tags.push('Chặn Copy');
  if (cfg.strict_timer_reject_late) tags.push('Khóa giờ cứng');
  return tags.length > 0 ? tags : ['Giám sát cơ bản'];
}

export const AdminExamsAntiCheatPanel: React.FC = () => {
  const toast = useToast();

  // Section 1: Exams Governance
  const [exams, setExams] = useState<AdminExamGovernanceItem[]>([]);
  const [loadingExams, setLoadingExams] = useState(true);
  const [examSearch, setExamSearch] = useState('');
  const [examVisibilityFilter, setExamVisibilityFilter] = useState<'all' | 'public' | 'hidden'>('all');
  const [busyExamId, setBusyExamId] = useState<string | null>(null);

  // Section 2: Live Anti-Cheat Monitor
  const [cheatData, setCheatData] = useState<AdminCheatLogsResponse>({
    kind: 'cheat_logs',
    items: [],
    summary: { total: 0, high_count: 0, medium_count: 0, low_count: 0, by_event_type: {} },
  });
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [logSeverity, setLogSeverity] = useState<'all' | CheatLogSeverity>('all');
  const [logExamId, setLogExamId] = useState<string>('');
  const [logSearch, setLogSearch] = useState('');
  const [liveRefresh, setLiveRefresh] = useState(false);

  const loadExams = useCallback(async () => {
    setLoadingExams(true);
    try {
      const res = await getAdminExamsGovernance({
        q: examSearch.trim() || undefined,
        limit: 80,
      });
      setExams(res.items);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được danh sách đề thi.');
    } finally {
      setLoadingExams(false);
    }
  }, [examSearch, toast]);

  const loadCheatLogs = useCallback(
    async (quiet = false) => {
      if (!quiet) setLoadingLogs(true);
      try {
        const res = await getAdminCheatLogs({
          severity: logSeverity,
          exam_id: logExamId || undefined,
          q: logSearch.trim() || undefined,
          limit: 100,
        });
        setCheatData(res);
      } catch (err) {
        if (!quiet) {
          toast.error(err instanceof Error ? err.message : 'Không tải được nhật ký chống gian lận.');
        }
      } finally {
        if (!quiet) setLoadingLogs(false);
      }
    },
    [logSeverity, logExamId, logSearch, toast]
  );

  useEffect(() => {
    void loadExams();
  }, [loadExams]);

  useEffect(() => {
    void loadCheatLogs(false);
  }, [loadCheatLogs]);

  useEffect(() => {
    if (!liveRefresh) return;
    const t = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void loadCheatLogs(true);
    }, 10_000);
    return () => window.clearInterval(t);
  }, [liveRefresh, loadCheatLogs]);

  const handlePatchExam = async (
    exam: AdminExamGovernanceItem,
    patch: {
      is_published?: boolean;
      is_verified?: boolean;
      is_hidden?: boolean;
      visibility?: 'PUBLIC' | 'LINK_ONLY' | 'CLASS_ONLY' | 'PRIVATE';
      reason: string;
    }
  ) => {
    setBusyExamId(exam.id);
    try {
      await patchAdminExamGovernance(exam.id, patch);
      setExams((prev) =>
        prev.map((it) =>
          it.id === exam.id
            ? {
                ...it,
                is_published: patch.is_published ?? it.is_published,
                is_verified: patch.is_verified ?? it.is_verified,
                is_hidden: patch.is_hidden ?? it.is_hidden,
                visibility: patch.visibility ?? it.visibility,
              }
            : it
        )
      );
      toast.success(`Đã cập nhật đề thi "${exam.title}" (đã lưu Nhật ký Bất biến).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái đề thi.');
    } finally {
      setBusyExamId(null);
    }
  };

  const filteredExams = useMemo(() => {
    return exams.filter((ex) => {
      if (examVisibilityFilter === 'public') return ex.is_published && !ex.is_hidden;
      if (examVisibilityFilter === 'hidden') return !ex.is_published || ex.is_hidden;
      return true;
    });
  }, [exams, examVisibilityFilter]);

  const publicExamsCount = useMemo(
    () => exams.filter((e) => e.is_published && !e.is_hidden).length,
    [exams]
  );

  const jumpToExamLogs = (examId: string) => {
    setLogExamId(examId);
    const el = document.getElementById('admin-anti-cheat-monitor');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-6 text-xs">
      {/* Summary Integrity KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="card p-4">
          <p className="text-[11px] text-ink-muted">Đề thi trong danh sách</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-ink">
            {formatNumber(exams.length)}
          </p>
        </div>
        <div className="card p-4">
          <p className="text-[11px] text-ink-muted">Đề đang mở công khai</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-status-success">
            {formatNumber(publicExamsCount)}
          </p>
        </div>
        <div className="card border-status-danger/30 p-4">
          <p className="text-[11px] text-ink-muted">Cảnh báo Nghiêm trọng</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-status-danger">
            {formatNumber(cheatData.summary.high_count)}
          </p>
        </div>
        <div className="card border-status-warning/30 p-4">
          <p className="text-[11px] text-ink-muted">Cảnh báo Trung bình</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-status-warning">
            {formatNumber(cheatData.summary.medium_count)}
          </p>
        </div>
        <div className="card col-span-2 p-4 lg:col-span-1">
          <p className="text-[11px] text-ink-muted">Tổng sự kiện giám sát</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-ink">
            {formatNumber(cheatData.summary.total)}
          </p>
        </div>
      </div>

      {/* SECTION 1: PUBLIC EXAMS GOVERNANCE */}
      <section className="card space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-600/15 text-accent-600">
              <FileText className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-ink">
                1. Danh sách Đề thi Công khai & Kiểm duyệt ({formatNumber(filteredExams.length)})
              </h2>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                Theo dõi cấu hình chống gian lận, số cảnh báo vi phạm của từng đề và duyệt/ẩn/gỡ
                nhanh (tự động ghi Nhật ký Quản trị).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadExams()}
            disabled={loadingExams}
            className="btn-secondary min-h-[34px] px-3 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingExams ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink-muted" />
            <input
              className="input pl-9 text-xs"
              placeholder="Tìm tên đề thi, mã chia sẻ hoặc giáo viên tạo..."
              value={examSearch}
              onChange={(e) => setExamSearch(e.target.value)}
            />
          </div>
          <select
            className="input w-48 text-xs"
            value={examVisibilityFilter}
            onChange={(e) =>
              setExamVisibilityFilter(e.target.value as 'all' | 'public' | 'hidden')
            }
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="public">Đang mở / công khai</option>
            <option value="hidden">Đã ẩn / gỡ công khai</option>
          </select>
        </div>

        {/* Mobile Exam Cards */}
        <div className="space-y-2.5 md:hidden">
          {loadingExams ? (
            <p className="py-8 text-center text-ink-muted">Đang tải danh sách đề thi...</p>
          ) : filteredExams.length === 0 ? (
            <p className="py-8 text-center text-ink-muted">Không có đề thi nào khớp bộ lọc.</p>
          ) : (
            filteredExams.map((ex) => {
              const isHidden = !ex.is_published || ex.is_hidden;
              const flags = summarizeAntiCheatFlags(ex.anti_cheat);
              return (
                <div
                  key={ex.id}
                  className="space-y-2 rounded-xl border border-line bg-surface-muted/30 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-ink">{ex.title}</p>
                      <p className="text-[11px] text-ink-muted">
                        {ex.subject || 'Chung'} {ex.grade ? `· Lớp ${ex.grade}` : ''} · Mã{' '}
                        <span className="font-mono">{ex.share_code || '—'}</span>
                      </p>
                    </div>
                    <span className={isHidden ? 'badge-warning' : 'badge-success'}>
                      {isHidden ? 'Đã ẩn' : 'Đang mở'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {flags.slice(0, 4).map((f) => (
                      <span key={f} className="badge-neutral text-[10px]">
                        {f}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-ink-muted">Tạo bởi: {ex.creator_name || '—'}</span>
                    <button
                      type="button"
                      onClick={() => jumpToExamLogs(ex.id)}
                      className={`font-mono font-bold ${
                        ex.violation_count > 0 ? 'text-status-danger underline' : 'text-ink-muted'
                      }`}
                    >
                      {formatNumber(ex.violation_count)} cảnh báo
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    <button
                      type="button"
                      disabled={busyExamId === ex.id}
                      onClick={() =>
                        void handlePatchExam(ex, {
                          is_verified: !ex.is_verified,
                          reason: !ex.is_verified
                            ? `Duyệt chuẩn đề thi ${ex.title}`
                            : `Bỏ duyệt đề thi ${ex.title}`,
                        })
                      }
                      className="btn-secondary min-h-[38px] text-[11px]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-status-success" />
                      {ex.is_verified ? 'Bỏ duyệt' : 'Duyệt chuẩn'}
                    </button>
                    <button
                      type="button"
                      disabled={busyExamId === ex.id}
                      onClick={() =>
                        void handlePatchExam(ex, {
                          is_published: isHidden,
                          is_hidden: !isHidden,
                          visibility: isHidden ? 'PUBLIC' : 'PRIVATE',
                          reason: isHidden
                            ? `Mở lại công khai đề thi ${ex.title}`
                            : `Ẩn/gỡ công khai đề thi ${ex.title}`,
                        })
                      }
                      className="btn-secondary min-h-[38px] text-[11px]"
                    >
                      {isHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      {isHidden ? 'Mở lại' : 'Ẩn / Gỡ'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Exam Table */}
        <div className="hidden max-h-[46vh] overflow-auto md:block">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-line bg-surface-muted/95 text-ink-muted">
              <tr>
                <th className="px-3 py-2.5 font-medium">Đề thi & Mã</th>
                <th className="px-3 py-2.5 font-medium">Cấu hình Chống gian lận</th>
                <th className="px-3 py-2.5 text-right font-medium">Vi phạm</th>
                <th className="px-3 py-2.5 font-medium">Trạng thái</th>
                <th className="px-3 py-2.5 text-right font-medium">Kiểm duyệt nhanh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {loadingExams ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-ink-muted">
                    Đang tải danh sách đề thi...
                  </td>
                </tr>
              ) : filteredExams.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-ink-muted">
                    Không có đề thi nào khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                filteredExams.map((ex) => {
                  const isHidden = !ex.is_published || ex.is_hidden;
                  const flags = summarizeAntiCheatFlags(ex.anti_cheat);
                  return (
                    <tr key={ex.id} className="hover:bg-surface-muted/25">
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-ink">{ex.title}</p>
                        <p className="text-[11px] text-ink-muted">
                          {ex.subject || 'Chung'}
                          {ex.grade ? ` · Lớp ${ex.grade}` : ''} ·{' '}
                          <span className="font-mono">{ex.share_code || '—'}</span> ·{' '}
                          {ex.creator_name || '—'}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex max-w-[260px] flex-wrap gap-1">
                          {flags.map((f) => (
                            <span key={f} className="badge-neutral text-[10px]">
                              {f}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => jumpToExamLogs(ex.id)}
                          className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold transition ${
                            ex.violation_count > 0
                              ? 'bg-status-danger/15 text-status-danger hover:bg-status-danger/25'
                              : 'bg-surface-muted text-ink-muted hover:text-ink'
                          }`}
                          title="Lọc nhật ký vi phạm của đề này"
                        >
                          {formatNumber(ex.violation_count)}
                        </button>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className={isHidden ? 'badge-warning' : 'badge-success'}>
                            {isHidden ? 'Đã ẩn' : ex.visibility || 'PUBLIC'}
                          </span>
                          {ex.is_verified && <span className="badge-accent">Đã duyệt</span>}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={busyExamId === ex.id}
                            onClick={() =>
                              void handlePatchExam(ex, {
                                is_verified: !ex.is_verified,
                                reason: !ex.is_verified
                                  ? `Duyệt chuẩn đề thi ${ex.title}`
                                  : `Bỏ duyệt đề thi ${ex.title}`,
                              })
                            }
                            className="btn-secondary min-h-[28px] px-2 py-1 text-[11px]"
                          >
                            <ShieldCheck className="h-3 w-3 text-status-success" />
                            {ex.is_verified ? 'Bỏ duyệt' : 'Duyệt'}
                          </button>
                          <button
                            type="button"
                            disabled={busyExamId === ex.id}
                            onClick={() =>
                              void handlePatchExam(ex, {
                                is_published: isHidden,
                                is_hidden: !isHidden,
                                visibility: isHidden ? 'PUBLIC' : 'PRIVATE',
                                reason: isHidden
                                  ? `Mở lại công khai đề thi ${ex.title}`
                                  : `Ẩn/gỡ công khai đề thi ${ex.title}`,
                              })
                            }
                            className="btn-secondary min-h-[28px] px-2 py-1 text-[11px]"
                          >
                            {isHidden ? (
                              <>
                                <Eye className="h-3 w-3 text-status-success" /> Mở lại
                              </>
                            ) : (
                              <>
                                <EyeOff className="h-3 w-3 text-status-warning" /> Ẩn / Gỡ
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* SECTION 2: LIVE ANTI-CHEAT / PROCTOR VIOLATIONS MONITOR */}
      <section id="admin-anti-cheat-monitor" className="card space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-status-danger/15 text-status-danger">
              <ShieldAlert className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-ink">
                2. Nhật ký Giám sát Gian lận Trực tiếp ({formatNumber(cheatData.items.length)})
              </h2>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                Theo dõi thời gian thực các cảnh báo chuyển tab, mở DevTools, thoát toàn màn hình,
                xung đột phiên đăng nhập nhiều thiết bị từ phòng thi.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-surface-muted/50 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary">
              <input
                type="checkbox"
                checked={liveRefresh}
                onChange={(e) => setLiveRefresh(e.target.checked)}
                className="rounded accent-accent-600"
              />
              <Radio className={`h-3 w-3 ${liveRefresh ? 'animate-pulse text-status-success' : ''}`} />
              Tự cập nhật (10s)
            </label>
            <button
              type="button"
              onClick={() => void loadCheatLogs(false)}
              disabled={loadingLogs}
              className="btn-secondary min-h-[34px] px-3 text-xs"
            >
              {loadingLogs ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Làm mới
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="grid gap-2.5 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink-muted" />
            <input
              className="input pl-9 text-xs"
              placeholder="Tìm tên thí sinh, loại vi phạm, tên đề..."
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
            />
          </div>
          <div className="relative">
            <Filter className="pointer-events-none absolute left-3 top-3 h-3.5 w-3.5 text-ink-muted" />
            <select
              className="input pl-8 text-xs"
              value={logSeverity}
              onChange={(e) => setLogSeverity(e.target.value as 'all' | CheatLogSeverity)}
              aria-label="Lọc mức độ cảnh báo gian lận"
            >
              <option value="all">Tất cả mức độ cảnh báo</option>
              <option value="high">Nghiêm trọng (DevTools, Xung đột phiên, Chụp ảnh)</option>
              <option value="medium">Trung bình (Chuyển tab, Thoát toàn màn hình)</option>
              <option value="low">Nhẹ (Mất tiêu điểm, Sao chép/Chuột phải)</option>
            </select>
          </div>
          <select
            className="input text-xs"
            value={logExamId}
            onChange={(e) => setLogExamId(e.target.value)}
            aria-label="Lọc theo đề thi"
          >
            <option value="">Tất cả đề thi</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title} {ex.share_code ? `(${ex.share_code})` : ''}
              </option>
            ))}
          </select>
        </div>

        {/* Breakdown Chips */}
        {Object.keys(cheatData.summary.by_event_type || {}).length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {Object.entries(cheatData.summary.by_event_type).map(([evType, cnt]) => (
              <span
                key={evType}
                className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-muted/60 px-2.5 py-0.5 text-[10px] font-semibold text-ink-secondary"
              >
                <AlertTriangle className="h-3 w-3 text-status-warning" />
                {formatCheatEventLabel(evType)}:{' '}
                <strong className="font-mono text-ink">{formatNumber(cnt)}</strong>
              </span>
            ))}
          </div>
        )}

        {/* Cheat Logs Table / Empty State */}
        {loadingLogs && cheatData.items.length === 0 ? (
          <p className="py-8 text-center text-ink-muted">Đang tải nhật ký giám sát gian lận...</p>
        ) : cheatData.items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line py-8 text-center text-ink-muted">
            Chưa ghi nhận cảnh báo gian lận nào khớp bộ lọc hiện tại.
          </div>
        ) : (
          <div className="max-h-[54vh] overflow-auto rounded-xl border border-line">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-line bg-surface-muted/95 text-ink-muted">
                <tr>
                  <th className="px-3 py-2.5 font-medium">Thời gian</th>
                  <th className="px-3 py-2.5 font-medium">Thí sinh</th>
                  <th className="px-3 py-2.5 font-medium">Đề thi</th>
                  <th className="px-3 py-2.5 font-medium">Loại sự kiện</th>
                  <th className="px-3 py-2.5 font-medium">Mức độ</th>
                  <th className="px-3 py-2.5 font-medium">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {cheatData.items.map((log: AdminCheatLogItem) => {
                  const sevMeta = CHEAT_SEVERITY_META[log.severity] || CHEAT_SEVERITY_META.low;
                  return (
                    <tr key={log.id} className="hover:bg-surface-muted/25">
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-ink-muted">
                        {formatDateTime(log.timestamp_iso)}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-ink">{log.student_name}</p>
                        <p className="font-mono text-[10px] text-ink-muted">
                          Lượt: {log.attempt_id.slice(0, 8)}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="max-w-[200px] truncate font-medium text-ink" title={log.exam_title}>
                          {log.exam_title}
                        </p>
                        {log.exam_share_code && (
                          <p className="font-mono text-[10px] text-ink-muted">
                            Mã {log.exam_share_code}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-ink">
                          {formatCheatEventLabel(log.event_type, log.event_label_vi)}
                        </p>
                        <p className="font-mono text-[10px] text-ink-muted">{log.event_type}</p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span className={sevMeta.badgeClass}>{sevMeta.label}</span>
                      </td>
                      <td className="max-w-[220px] truncate px-3 py-2.5 text-[11px] text-ink-secondary" title={log.detail || ''}>
                        {log.detail || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
