import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileText,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import {
  extractDocumentFileV8,
  listLearningRoadmapsV8,
  streamCreateRoadmapV8,
  type ExtractedDocumentV8,
} from '@/lib/apiV7Learning';
import type { LearningRoadmapV8, RoadmapStreamEventV8, SelfLevelV8 } from '@/types';

const EXAMPLE_GOALS = [
  'Mất gốc Đạo hàm lớp 11, ôn gấp trong 5 ngày',
  'Học sâu Hàm số bậc hai theo đề cương',
  'Nắm chắc Động lực học lớp 10',
] as const;

const LEVEL_OPTIONS: ReadonlyArray<{ value: SelfLevelV8; label: string }> = [
  { value: 'lost_root', label: 'Mất gốc' },
  { value: 'medium', label: 'Trung bình' },
  { value: 'advanced', label: 'Khá Giỏi' },
];

const DAILY_TIME_OPTIONS: ReadonlyArray<{ minutes: number; label: string }> = [
  { minutes: 15, label: '15 phút/ngày' },
  { minutes: 30, label: '30 phút/ngày' },
  { minutes: 60, label: '60 phút/ngày' },
];

const PROGRESS_STEPS = [
  { id: 'read', label: 'Đang đọc tài liệu...', minPct: 0 },
  { id: 'plan', label: 'Đang chia chặng học ngắn...', minPct: 35 },
  { id: 'practice', label: 'Đang tạo bài tập tương tác...', minPct: 70 },
] as const;

const LEVEL_LABELS: Record<SelfLevelV8, string> = {
  lost_root: 'Mất gốc',
  medium: 'Trung bình',
  advanced: 'Khá Giỏi',
};

function inferSubjectAndGrade(text: string): { subject: string; grade: string } {
  const lower = text.toLowerCase();
  let subject = 'Tổng hợp';
  if (/đạo hàm|hàm số|parabol|tích phân|phương trình|tam giác|hình học|vectơ|toán|lượng giác|logarit/.test(lower)) {
    subject = 'Toán học';
  } else if (/động lực|lực|vận tốc|sóng|điện|quang|dao động|vật lí|vật lý|newton|nhiệt/.test(lower)) {
    subject = 'Vật lí';
  } else if (/hóa học|phản ứng|mol|axit|bazơ|este|hidrocacbon|oxi hóa|nguyên tử/.test(lower)) {
    subject = 'Hóa học';
  } else if (/sinh học|tế bào|di truyền|adn|quang hợp|tiến hóa|sinh thái/.test(lower)) {
    subject = 'Sinh học';
  } else if (/tin học|python|thuật toán|lập trình|cơ sở dữ liệu|c\+\+/.test(lower)) {
    subject = 'Tin học';
  } else if (/tiếng anh|ngữ pháp|tenses|grammar|ielts|từ vựng/.test(lower)) {
    subject = 'Tiếng Anh';
  } else if (/ngữ văn|nghị luận|tác phẩm|phân tích thơ|văn học/.test(lower)) {
    subject = 'Ngữ văn';
  } else if (/công nghệ|mạch điện|bản vẽ|cơ khí/.test(lower)) {
    subject = 'Công nghệ';
  }

  const gradeMatch = lower.match(/lớp\s*(6|7|8|9|10|11|12)\b/);
  const grade = gradeMatch ? `Lớp ${gradeMatch[1]}` : 'THPT';
  return { subject, grade };
}

function formatShortReviewDate(iso?: string | null): string | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return null;
  const diffDays = Math.ceil((ts - Date.now()) / 86_400_000);
  if (diffDays <= 0) return 'Đến hạn ôn hôm nay';
  if (diffDays === 1) return 'Ôn lại vào ngày mai';
  return `Ôn lại sau ${diffDays} ngày`;
}

export interface AiRoadmapBuilderCardProps {
  onRoadmapCreated?: (roadmap: LearningRoadmapV8) => void;
}

export const AiRoadmapBuilderCard: React.FC<AiRoadmapBuilderCardProps> = ({
  onRoadmapCreated,
}) => {
  const { isAuthenticated } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);

  const [goal, setGoal] = useState('');
  const [selfLevel, setSelfLevel] = useState<SelfLevelV8>('medium');
  const [dailyMinutes, setDailyMinutes] = useState<number>(30);
  const [extractedDoc, setExtractedDoc] = useState<ExtractedDocumentV8 | null>(null);
  const [extractingFile, setExtractingFile] = useState(false);
  const [dragOverFile, setDragOverFile] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [streamPct, setStreamPct] = useState(0);
  const [streamMsg, setStreamMsg] = useState('');

  const [roadmaps, setRoadmaps] = useState<LearningRoadmapV8[]>([]);
  const [loadingRoadmaps, setLoadingRoadmaps] = useState(true);

  const loadRoadmaps = useCallback(async () => {
    setLoadingRoadmaps(true);
    try {
      const list = await listLearningRoadmapsV8();
      setRoadmaps(list);
    } finally {
      setLoadingRoadmaps(false);
    }
  }, []);

  useEffect(() => {
    void loadRoadmaps();
  }, [loadRoadmaps]);

  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
    };
  }, []);

  const processSelectedFile = async (file: File) => {
    setExtractingFile(true);
    try {
      const result = await extractDocumentFileV8(file);
      setExtractedDoc(result);
      if (!goal.trim()) {
        const cleanName = result.file_name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
        setGoal(`Học chắc kiến thức theo tài liệu: ${cleanName}`);
      }
      toast.success(`Đã đọc xong tệp "${result.file_name}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể đọc tệp này. Vui lòng thử tệp khác.');
    } finally {
      setExtractingFile(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processSelectedFile(file);
  };

  const handleDropFile = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOverFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processSelectedFile(file);
  };

  const handleCancelGenerate = () => {
    streamAbortRef.current?.abort();
    setGenerating(false);
    setStreamPct(0);
    setStreamMsg('');
    toast.info('Đã dừng tạo lộ trình.');
  };

  const handleCreateRoadmap = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedGoal = goal.trim();
    if (!trimmedGoal && !extractedDoc) {
      toast.warning('Hãy nhập mục tiêu học tập hoặc tải lên đề cương của bạn.');
      return;
    }

    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập tài khoản để tạo và lưu lộ trình học cá nhân.');
      navigate('/login', { state: { from: '/learn' } });
      return;
    }

    streamAbortRef.current?.abort();
    const ctrl = new AbortController();
    streamAbortRef.current = ctrl;

    const finalGoal =
      trimmedGoal ||
      `Nắm vững kiến thức từ tài liệu ${extractedDoc?.file_name || 'của bạn'}`;
    const inferred = inferSubjectAndGrade(`${finalGoal} ${extractedDoc?.file_name || ''}`);

    setGenerating(true);
    setStreamPct(12);
    setStreamMsg('Đang đọc tài liệu và phân tích mục tiêu của bạn...');

    try {
      const created = await streamCreateRoadmapV8(
        {
          goal: finalGoal,
          subject: inferred.subject,
          grade: inferred.grade,
          self_level: selfLevel,
          daily_minutes: dailyMinutes,
          document_text: extractedDoc?.text ? extractedDoc.text.slice(0, 12000) : undefined,
          source_file_name: extractedDoc?.file_name ?? null,
          source_type: extractedDoc?.file_type ?? null,
          image_base64: extractedDoc?.image_base64 ?? null,
          image_mime_type: extractedDoc?.image_base64 ? extractedDoc.mime_type : null,
        },
        (ev: RoadmapStreamEventV8) => {
          if (typeof ev.progress_pct === 'number' && ev.progress_pct > 0) {
            setStreamPct((prev) => Math.max(prev, Math.min(100, Math.round(ev.progress_pct!))));
          } else if (ev.event === 'milestone_ready') {
            setStreamPct((prev) => Math.min(92, Math.max(prev + 12, 72)));
          }
          if (ev.message && ev.message.trim()) {
            setStreamMsg(ev.message.trim());
          }
        },
        ctrl.signal
      );

      setStreamPct(100);
      setRoadmaps((prev) => [created, ...prev.filter((r) => r.id !== created.id)]);
      onRoadmapCreated?.(created);
      toast.success('Lộ trình học cá nhân của bạn đã sẵn sàng!');
      navigate(`/learn/${encodeURIComponent(created.id)}`);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      toast.error(
        err instanceof Error
          ? err.message
          : 'Chưa thể tạo lộ trình lúc này. Vui lòng thử lại sau giây lát.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const activeStepIdx = useMemo(() => {
    if (streamPct >= 70) return 2;
    if (streamPct >= 35) return 1;
    return 0;
  }, [streamPct]);

  return (
    <div className="min-w-0 space-y-5">
      {/* HERO CREATOR CARD: FRONT-AND-CENTER AT TOP OF /learn */}
      <section
        aria-label="Tạo lộ trình học với trợ lý AI"
        className="relative overflow-hidden rounded-3xl border border-accent-500/35 bg-gradient-to-br from-accent-600/10 via-sky-500/5 to-surface p-5 shadow-sm sm:p-6"
      >
        <form onSubmit={handleCreateRoadmap} className="space-y-4">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-600 px-3 py-1 text-[11px] font-bold text-white shadow-sm">
                <Sparkles className="h-3.5 w-3.5" /> Học nhanh · Chặng ngắn 5–10 phút
              </span>
              <h2 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
                Tạo Lộ Trình Học Với AI
              </h2>
              <p className="text-xs leading-relaxed text-ink-secondary sm:text-sm">
                Tải đề cương, trang vở hoặc nhập điều bạn muốn giỏi — hệ thống tự chia thành các chặng ngắn kèm bài kéo thả và đồ thị trực quan.
              </p>
            </div>
          </div>

          {/* Goal Textarea + Example Pills */}
          <div className="space-y-2.5">
            <label htmlFor="ai-roadmap-goal" className="block text-xs font-bold text-ink">
              Bạn muốn ôn hoặc học chắc kiến thức nào?
            </label>
            <textarea
              id="ai-roadmap-goal"
              rows={2}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              disabled={generating}
              placeholder="Ví dụ: Mất gốc Đạo hàm lớp 11, muốn hiểu bản chất và làm được bài kiểm tra trong 5 ngày..."
              className="input min-h-[76px] w-full resize-y bg-surface text-sm leading-relaxed"
            />

            {/* 1-Tap Friendly Example Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-ink-muted">Gợi ý nhanh:</span>
              {EXAMPLE_GOALS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  disabled={generating}
                  onClick={() => setGoal(sample)}
                  className="rounded-full border border-line bg-surface px-3 py-1.5 text-left text-[11px] font-semibold text-ink-secondary transition-colors hover:border-accent-500 hover:bg-accent-500/10 hover:text-ink"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>

          {/* Drag/Tap File Upload Box */}
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.pptx,.txt,.md,.png,.jpg,.jpeg,.webp,image/*"
              onChange={handleFileInputChange}
              className="hidden"
            />

            {extractedDoc ? (
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                    {extractedDoc.image_base64 ? (
                      <ImageIcon className="h-4 w-4" />
                    ) : (
                      <FileText className="h-4 w-4" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-bold text-ink">{extractedDoc.file_name}</p>
                    <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                      {extractedDoc.image_base64
                        ? 'Đã nhận ảnh đề cương — sẵn sàng phân tích'
                        : `Đã đọc ${extractedDoc.char_count.toLocaleString('vi-VN')} ký tự tài liệu`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => setExtractedDoc(null)}
                  aria-label="Xóa tệp đã đính kèm"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-ink-muted hover:text-rose-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div
                role="button"
                tabIndex={0}
                onClick={() => !extractingFile && !generating && fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !extractingFile && !generating) {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverFile(true);
                }}
                onDragLeave={() => setDragOverFile(false)}
                onDrop={handleDropFile}
                className={`flex min-h-[58px] cursor-pointer flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-dashed px-4 py-3 text-xs transition-colors ${
                  dragOverFile
                    ? 'border-accent-500 bg-accent-500/10'
                    : 'border-line-strong bg-surface/75 hover:border-accent-500 hover:bg-surface'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {extractingFile ? (
                    <Loader2 className="h-5 w-5 shrink-0 animate-spin text-accent-600" />
                  ) : (
                    <Upload className="h-5 w-5 shrink-0 text-accent-600" />
                  )}
                  <div className="min-w-0">
                    <p className="font-bold text-ink">
                      {extractingFile
                        ? 'Đang đọc nội dung tài liệu của bạn...'
                        : 'Đính kèm đề cương, slide hoặc ảnh vở ghi (tùy chọn)'}
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      Hỗ trợ PDF, Word, PowerPoint, ghi chú chữ và ảnh chụp (tối đa 10 MB)
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-xl border border-line bg-surface-muted px-3 py-1.5 font-semibold text-ink">
                  Chọn tệp
                </span>
              </div>
            )}
          </div>

          {/* Level & Daily Time Pills */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-ink">Mức độ hiện tại của bạn</p>
              <div className="grid grid-cols-3 gap-1.5">
                {LEVEL_OPTIONS.map((opt) => {
                  const active = selfLevel === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={generating}
                      onClick={() => setSelfLevel(opt.value)}
                      className={`min-h-[42px] rounded-xl border px-2.5 py-2 text-xs font-bold transition-colors ${
                        active
                          ? 'border-accent-600 bg-accent-600 text-white shadow-sm'
                          : 'border-line bg-surface text-ink-secondary hover:border-accent-500 hover:text-ink'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-bold text-ink">Thời gian học mỗi ngày</p>
              <div className="grid grid-cols-3 gap-1.5">
                {DAILY_TIME_OPTIONS.map((opt) => {
                  const active = dailyMinutes === opt.minutes;
                  return (
                    <button
                      key={opt.minutes}
                      type="button"
                      disabled={generating}
                      onClick={() => setDailyMinutes(opt.minutes)}
                      className={`min-h-[42px] rounded-xl border px-2 py-2 text-xs font-bold transition-colors ${
                        active
                          ? 'border-accent-600 bg-accent-600 text-white shadow-sm'
                          : 'border-line bg-surface text-ink-secondary hover:border-accent-500 hover:text-ink'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Live Progress Stepper while generating */}
          {generating ? (
            <div className="space-y-3 rounded-2xl border border-accent-500/35 bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-ink">
                  <Loader2 className="h-4 w-4 animate-spin text-accent-600" />
                  <span>{streamMsg || PROGRESS_STEPS[activeStepIdx].label}</span>
                </div>
                <button
                  type="button"
                  onClick={handleCancelGenerate}
                  className="btn-secondary min-h-[34px] px-3 py-1 text-xs font-semibold text-rose-600"
                >
                  Hủy tạo
                </button>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                <div
                  className="h-full rounded-full bg-accent-600 transition-all duration-300"
                  style={{ width: `${Math.max(8, streamPct)}%` }}
                />
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {PROGRESS_STEPS.map((st, idx) => {
                  const done = activeStepIdx > idx || streamPct >= 100;
                  const current = activeStepIdx === idx && streamPct < 100;
                  return (
                    <div
                      key={st.id}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[11px] font-semibold ${
                        done
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : current
                          ? 'border-accent-500/50 bg-accent-500/10 text-accent-700 dark:text-accent-300'
                          : 'border-line bg-surface-muted/40 text-ink-muted'
                      }`}
                    >
                      {done ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      ) : current ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                      ) : (
                        <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-line-strong text-[10px]">
                          {idx + 1}
                        </span>
                      )}
                      <span className="truncate">{st.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-ink-muted">
                Có kiểm tra đầu vào 3 câu để bỏ qua phần đã biết và lịch ôn nhắc lại 1–3–7 ngày.
              </p>
              <button
                type="submit"
                disabled={extractingFile}
                className="btn-accent min-h-[46px] w-full px-6 text-sm font-bold shadow-sm sm:w-auto"
              >
                <Sparkles className="h-4 w-4" />
                Tạo lộ trình học ngay
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </form>
      </section>

      {/* YOUR AI ROADMAPS LIST (RIGHT BELOW CREATOR CARD) */}
      {(loadingRoadmaps || roadmaps.length > 0) && (
        <section aria-label="Lộ trình học của bạn" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-ink sm:text-lg">
                Lộ trình học của bạn
              </h2>
              <p className="text-xs text-ink-muted">
                Tiếp tục đúng chặng đang dở và theo dõi lịch ôn nhắc lại 1–3–7 ngày.
              </p>
            </div>
            {roadmaps.length > 0 && (
              <span className="rounded-full bg-surface-muted px-2.5 py-1 font-mono text-[11px] font-bold text-ink-secondary">
                {roadmaps.length} lộ trình
              </span>
            )}
          </div>

          {loadingRoadmaps && roadmaps.length === 0 ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="h-32 animate-pulse rounded-2xl border border-line bg-surface-muted/40" />
              <div className="h-32 animate-pulse rounded-2xl border border-line bg-surface-muted/40" />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {roadmaps.slice(0, 6).map((rm) => {
                const totalMs = rm.milestones.length;
                const doneMs = rm.milestones.filter((m) => m.completed).length;
                const pct = totalMs > 0 ? Math.round((doneMs / totalMs) * 100) : 0;
                const nextReviewText = formatShortReviewDate(rm.next_review_at);
                const ctaLabel =
                  doneMs === 0
                    ? 'Bắt đầu chặng 1'
                    : doneMs >= totalMs && totalMs > 0
                    ? 'Ôn lại lộ trình'
                    : 'Học tiếp chặng đang dở';

                return (
                  <article
                    key={rm.id}
                    className="card flex flex-col justify-between gap-3.5 p-4 transition-colors hover:border-accent-500"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="rounded-full bg-accent-600/15 px-2.5 py-0.5 font-bold text-accent-700 dark:text-accent-300">
                          {rm.subject}
                        </span>
                        <span className="rounded-full bg-surface-muted px-2 py-0.5 font-semibold text-ink-secondary">
                          {rm.grade}
                        </span>
                        <span className="rounded-full bg-surface-muted px-2 py-0.5 font-semibold text-ink-secondary">
                          {LEVEL_LABELS[rm.self_level]}
                        </span>
                        <span className="inline-flex items-center gap-1 text-ink-muted">
                          <Clock className="h-3 w-3" /> {rm.daily_minutes}p/ngày
                        </span>
                      </div>

                      <h3 className="line-clamp-2 text-sm font-extrabold text-ink sm:text-base">
                        {rm.title}
                      </h3>

                      {/* Progress Bar */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-ink-secondary">
                            Tiến độ: {doneMs}/{totalMs} chặng
                          </span>
                          <span className="font-mono font-bold text-accent-700 dark:text-accent-300">
                            {pct}%
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                          <div
                            className="h-full rounded-full bg-accent-600 transition-all"
                            style={{ width: `${Math.max(pct, 6)}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-3">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                        {nextReviewText || 'Lịch ôn nhắc 1–3–7 ngày'}
                      </span>

                      <Link
                        to={`/learn/${encodeURIComponent(rm.id)}`}
                        className="btn-accent min-h-[40px] px-4 text-xs font-bold"
                      >
                        {ctaLabel} <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
