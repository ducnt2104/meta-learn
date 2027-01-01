import React, { useCallback, useEffect, useMemo, useState } from 'react';
import katex from 'katex';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  FileCheck2,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmModal } from '@/components/ConfirmModal';
import { useToast } from '@/contexts/ToastContext';
import {
  ALL_CURRICULUM_GRADES,
  ALL_CURRICULUM_LESSONS,
  CURRICULUM_SUBJECTS,
  normalizeVietnameseText,
} from '@/curriculum';
import type { CurriculumLesson } from '@/curriculum/types';
import { api } from '@/lib/api';
import {
  getAdminCurriculumOverrides,
  getAdminCustomLessons,
  patchAdminCurriculumOverride,
  patchAdminCustomLessonMeta,
  type AdminCurriculumOverrideRecord,
  type AdminCustomLessonRecord,
  type CurriculumReviewStatus,
} from '@/lib/apiV6Admin';
import { formatDateTime, formatNumber } from '@/lib/format';

// =========================================================================
// AUTOMATED CURRICULUM KATEX & CONTENT QUALITY AUDITOR (PURE & TESTABLE!)
// =========================================================================

export interface CurriculumQualityIssue {
  lessonId: string;
  lessonTitle: string;
  subject: string;
  grade: number;
  severity: 'error' | 'warning';
  code: string;
  field: string;
  message: string;
}

export interface CurriculumAuditSummary {
  totalLessons: number;
  passedLessons: number;
  lessonsWithErrors: number;
  lessonsWithWarnings: number;
  totalMathBlocksChecked: number;
  issues: CurriculumQualityIssue[];
  auditedAt: string;
}

const PLACEHOLDER_STUB_RE = /\b(TODO|FIXME|PLACEHOLDER|LOREM IPSUM)\b/i;

function hasBalancedBraces(latex: string): boolean {
  let depth = 0;
  for (let i = 0; i < latex.length; i += 1) {
    const ch = latex[i];
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth < 0) return false;
    }
  }
  return depth === 0;
}

function collectLessonTextFields(lesson: CurriculumLesson): Array<{ field: string; text: string }> {
  const out: Array<{ field: string; text: string }> = [];
  const push = (field: string, text?: string) => {
    if (typeof text === 'string' && text.length > 0) {
      out.push({ field, text });
    }
  };

  push('title', lesson.title);
  push('subtitle', lesson.subtitle);
  push('chapter', lesson.chapter);
  if (lesson.warmup) {
    push('warmup.hookQuestion', lesson.warmup.hookQuestion);
    push('warmup.realWorldContext', lesson.warmup.realWorldContext);
    push('warmup.quickTakeaway', lesson.warmup.quickTakeaway);
  }

  (lesson.sections || []).forEach((sec, si) => {
    push(`sections[${si}].heading`, sec.heading);
    push(`sections[${si}].body`, sec.body);
    sec.callouts?.forEach((c, ci) => {
      push(`sections[${si}].callouts[${ci}].title`, c.title);
      push(`sections[${si}].callouts[${ci}].content`, c.content);
    });
    sec.comparisonTable?.headers.forEach((h, hi) =>
      push(`sections[${si}].table.headers[${hi}]`, h)
    );
    sec.comparisonTable?.rows.forEach((row, ri) =>
      row.forEach((cell, ci) => push(`sections[${si}].table.rows[${ri}][${ci}]`, cell))
    );
  });

  (lesson.workedExamples || []).forEach((ex, ei) => {
    push(`workedExamples[${ei}].title`, ex.title);
    push(`workedExamples[${ei}].problem`, ex.problem);
    ex.steps?.forEach((st, sti) => {
      push(`workedExamples[${ei}].steps[${sti}].title`, st.title);
      push(`workedExamples[${ei}].steps[${sti}].hint`, st.hint);
      push(`workedExamples[${ei}].steps[${sti}].detail`, st.detail);
    });
    push(`workedExamples[${ei}].finalAnswer`, ex.finalAnswer);
  });

  (lesson.checkpoints || []).forEach((cp, ci) => {
    push(`checkpoints[${ci}].question`, cp.question);
    if (cp.kind === 'single_choice') {
      cp.options?.forEach((opt, oi) => push(`checkpoints[${ci}].options[${oi}]`, opt));
      cp.optionExplanations?.forEach((exp, ei) =>
        push(`checkpoints[${ci}].optionExplanations[${ei}]`, exp)
      );
    } else if (cp.kind === 'true_false_4') {
      cp.statements?.forEach((st, si) => {
        push(`checkpoints[${ci}].statements[${si}].text`, st.text);
        push(`checkpoints[${ci}].statements[${si}].explanation`, st.explanation);
      });
    } else if (cp.kind === 'short_answer') {
      push(`checkpoints[${ci}].explanation`, cp.explanation);
    } else if (cp.kind === 'matching') {
      cp.pairs?.forEach((p, pi) => {
        push(`checkpoints[${ci}].pairs[${pi}].left`, p.left);
        push(`checkpoints[${ci}].pairs[${pi}].right`, p.right);
      });
      push(`checkpoints[${ci}].explanation`, cp.explanation);
    }
  });

  (lesson.flashcards || []).forEach((fc, fi) => {
    push(`flashcards[${fi}].front`, fc.front);
    push(`flashcards[${fi}].back`, fc.back);
  });

  (lesson.keyTakeaways || []).forEach((kt, ki) => push(`keyTakeaways[${ki}]`, kt));

  return out;
}

export function auditCurriculumLesson(lesson: CurriculumLesson): {
  issues: CurriculumQualityIssue[];
  mathBlocksChecked: number;
} {
  const issues: CurriculumQualityIssue[] = [];
  let mathBlocksChecked = 0;

  const pushIssue = (
    severity: 'error' | 'warning',
    code: string,
    field: string,
    message: string
  ) => {
    issues.push({
      lessonId: lesson.id,
      lessonTitle: lesson.title || lesson.id,
      subject: lesson.subjectLabel || lesson.subject,
      grade: lesson.grade,
      severity,
      code,
      field,
      message,
    });
  };

  if (!lesson.title?.trim()) {
    pushIssue('error', 'EMPTY_TITLE', 'title', 'Thiếu tiêu đề bài học.');
  }
  if (!lesson.subtitle?.trim()) {
    pushIssue('warning', 'EMPTY_SUBTITLE', 'subtitle', 'Thiếu mô tả ngắn của bài học.');
  }
  if (!lesson.warmup?.hookQuestion?.trim() || !lesson.warmup?.quickTakeaway?.trim()) {
    pushIssue('error', 'MISSING_WARMUP', 'warmup', 'Thiếu câu hỏi khởi động hoặc điểm nhấn nhanh.');
  }
  if (!Array.isArray(lesson.sections) || lesson.sections.length === 0) {
    pushIssue('error', 'MISSING_SECTIONS', 'sections', 'Bài học chưa có phần kiến thức cốt lõi.');
  } else {
    lesson.sections.forEach((sec, idx) => {
      if (!sec.heading?.trim() || !sec.body?.trim()) {
        pushIssue(
          'error',
          'EMPTY_SECTION',
          `sections[${idx}]`,
          `Mục kiến thức #${idx + 1} bị thiếu tiêu đề hoặc nội dung.`
        );
      }
    });
  }
  if (!Array.isArray(lesson.workedExamples) || lesson.workedExamples.length === 0) {
    pushIssue(
      'error',
      'MISSING_EXAMPLES',
      'workedExamples',
      'Bài học chưa có ví dụ mẫu giải từng bước.'
    );
  }
  if (!Array.isArray(lesson.checkpoints) || lesson.checkpoints.length === 0) {
    pushIssue(
      'error',
      'MISSING_CHECKPOINTS',
      'checkpoints',
      'Bài học chưa có câu hỏi kiểm tra (Checkpoint).'
    );
  }
  if (!Array.isArray(lesson.keyTakeaways) || lesson.keyTakeaways.length === 0) {
    pushIssue('warning', 'MISSING_TAKEAWAYS', 'keyTakeaways', 'Thiếu tóm tắt trọng tâm cuối bài.');
  }

  const fields = collectLessonTextFields(lesson);
  const mathRegex = /\$\$([\s\S]+?)\$\$|\$(?!\s)([^$\n]+?)(?<!\s)\$/g;

  for (const { field, text } of fields) {
    if (PLACEHOLDER_STUB_RE.test(text)) {
      pushIssue('error', 'PLACEHOLDER_TEXT', field, 'Phát hiện chuỗi nháp (TODO/PLACEHOLDER).');
    }

    mathRegex.lastIndex = 0;
    let stripped = '';
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = mathRegex.exec(text)) !== null) {
      stripped += text.slice(lastIndex, match.index);
      const displayMode = match[1] !== undefined;
      const expr = (match[1] ?? match[2] ?? '').trim();
      mathBlocksChecked += 1;

      if (!expr) {
        pushIssue('error', 'EMPTY_KATEX', field, 'Khối công thức KaTeX rỗng.');
      } else if (!hasBalancedBraces(expr)) {
        pushIssue(
          'error',
          'UNBALANCED_BRACES',
          field,
          `Dấu ngoặc nhọn {} không cân bằng trong công thức: ${expr.slice(0, 60)}`
        );
      } else {
        try {
          katex.renderToString(expr, { displayMode, throwOnError: true, strict: 'ignore' });
        } catch (err) {
          pushIssue(
            'error',
            'KATEX_SYNTAX_ERROR',
            field,
            `Lỗi cú pháp KaTeX: ${err instanceof Error ? err.message : String(err)}`
          );
        }
      }

      lastIndex = match.index + match[0].length;
    }
    stripped += text.slice(lastIndex);
    if (stripped.includes('$')) {
      pushIssue(
        'error',
        'ORPHAN_DOLLAR',
        field,
        'Phát hiện dấu $ lẻ/chưa đóng cặp trong nội dung công thức.'
      );
    }
  }

  return { issues, mathBlocksChecked };
}

export function auditAllCurriculumLessons(
  lessons: readonly CurriculumLesson[]
): CurriculumAuditSummary {
  const allIssues: CurriculumQualityIssue[] = [];
  let lessonsWithErrors = 0;
  let lessonsWithWarnings = 0;
  let totalMathBlocksChecked = 0;

  for (const lesson of lessons) {
    const res = auditCurriculumLesson(lesson);
    totalMathBlocksChecked += res.mathBlocksChecked;
    if (res.issues.length > 0) {
      allIssues.push(...res.issues);
      const hasErr = res.issues.some((i) => i.severity === 'error');
      if (hasErr) lessonsWithErrors += 1;
      else lessonsWithWarnings += 1;
    }
  }

  return {
    totalLessons: lessons.length,
    passedLessons: lessons.length - lessonsWithErrors - lessonsWithWarnings,
    lessonsWithErrors,
    lessonsWithWarnings,
    totalMathBlocksChecked,
    issues: allIssues,
    auditedAt: new Date().toISOString(),
  };
}

const REVIEW_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  approved: { label: 'Đã duyệt chuẩn', cls: 'badge-success' },
  reviewed: { label: 'Đã rà soát', cls: 'badge-accent' },
  pending: { label: 'Chờ rà soát', cls: 'badge-neutral' },
  flagged: { label: 'Cần chỉnh sửa', cls: 'badge-warning' },
  draft: { label: 'Bản nháp', cls: 'badge-neutral' },
};

interface CustomLessonFormState {
  id?: string;
  title: string;
  subject: string;
  grade_level: string;
  chapter: string;
  description: string;
  markdown: string;
  formulasRaw: string;
}

const EMPTY_CUSTOM_FORM: CustomLessonFormState = {
  title: '',
  subject: 'Toán học',
  grade_level: '12',
  chapter: '',
  description: '',
  markdown: '',
  formulasRaw: '',
};

export const AdminCurriculumCmsPanel: React.FC = () => {
  const toast = useToast();
  const [cmsTab, setCmsTab] = useState<'builtin' | 'custom'>('builtin');

  // Built-in curriculum filters & server overrides
  const [search, setSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState<string>('ALL');
  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'all' | 'visible' | 'hidden' | 'approved' | 'flagged'>('all');

  const [overridesMap, setOverridesMap] = useState<Record<string, AdminCurriculumOverrideRecord>>({});
  const [customLessons, setCustomLessons] = useState<AdminCustomLessonRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);

  // Automated KaTeX + structure quality audit
  const [runningAudit, setRunningAudit] = useState(false);
  const [auditResult, setAuditResult] = useState<CurriculumAuditSummary | null>(null);

  // Built-in lesson inspection & review modal
  const [inspectLesson, setInspectLesson] = useState<CurriculumLesson | null>(null);
  const [reviewStatusDraft, setReviewStatusDraft] = useState<CurriculumReviewStatus>('approved');
  const [reviewNoteDraft, setReviewNoteDraft] = useState('');
  const [reviewHiddenDraft, setReviewHiddenDraft] = useState(false);

  // Custom lesson create/edit modal
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customForm, setCustomForm] = useState<CustomLessonFormState>(EMPTY_CUSTOM_FORM);
  const [savingCustom, setSavingCustom] = useState(false);
  const [deleteCustomTarget, setDeleteCustomTarget] = useState<AdminCustomLessonRecord | null>(null);

  const loadCmsData = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, customRes] = await Promise.allSettled([
        getAdminCurriculumOverrides(),
        getAdminCustomLessons({ limit: 100 }),
      ]);
      if (ovRes.status === 'fulfilled') {
        const nextMap: Record<string, AdminCurriculumOverrideRecord> = {};
        for (const item of ovRes.value.items) {
          nextMap[item.lesson_id || item.id] = item;
        }
        setOverridesMap(nextMap);
      }
      if (customRes.status === 'fulfilled') {
        setCustomLessons(customRes.value.items);
      } else {
        // Fallback to GET /api/lessons if needed
        const fallback = await api.get<AdminCustomLessonRecord[]>('/api/lessons').catch(() => []);
        if (Array.isArray(fallback)) setCustomLessons(fallback);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được dữ liệu CMS Học liệu.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadCmsData();
  }, [loadCmsData]);

  const handleRunQualityAudit = () => {
    setRunningAudit(true);
    window.setTimeout(() => {
      try {
        const summary = auditAllCurriculumLessons(ALL_CURRICULUM_LESSONS);
        setAuditResult(summary);
        if (summary.lessonsWithErrors === 0 && summary.lessonsWithWarnings === 0) {
          toast.success(
            `Kiểm định hoàn tất: ${formatNumber(summary.passedLessons)}/${formatNumber(
              summary.totalLessons
            )} bài đạt chuẩn (${formatNumber(summary.totalMathBlocksChecked)} công thức KaTeX hợp lệ)!`
          );
        } else {
          toast.warning(
            `Phát hiện ${formatNumber(summary.issues.length)} vấn đề trên ${formatNumber(
              summary.lessonsWithErrors + summary.lessonsWithWarnings
            )} bài học.`
          );
        }
      } finally {
        setRunningAudit(false);
      }
    }, 20);
  };

  const handleQuickCurriculumPatch = async (
    lesson: CurriculumLesson,
    patch: {
      is_hidden?: boolean;
      is_published?: boolean;
      is_verified?: boolean;
      review_status?: CurriculumReviewStatus;
      review_note?: string;
    }
  ) => {
    setSavingId(lesson.id);
    try {
      await patchAdminCurriculumOverride(lesson.id, {
        title: lesson.title,
        ...patch,
        reason: patch.is_hidden
          ? `Ẩn bài học chương trình chuẩn: ${lesson.title}`
          : patch.is_hidden === false
          ? `Hiển thị lại bài học: ${lesson.title}`
          : `Cập nhật rà soát CMS bài học: ${lesson.title}`,
      });
      setOverridesMap((prev) => {
        const cur = prev[lesson.id];
        const nextHidden = patch.is_hidden ?? cur?.is_hidden ?? false;
        return {
          ...prev,
          [lesson.id]: {
            id: lesson.id,
            lesson_id: lesson.id,
            title: lesson.title,
            is_hidden: nextHidden,
            is_published: patch.is_published ?? !nextHidden,
            is_verified: patch.is_verified ?? cur?.is_verified ?? false,
            review_status: patch.review_status ?? cur?.review_status ?? 'reviewed',
            review_note: patch.review_note ?? cur?.review_note ?? '',
            updated_at: new Date().toISOString(),
          },
        };
      });
      toast.success(`Đã lưu trạng thái bài "${lesson.title}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái bài học.');
    } finally {
      setSavingId(null);
    }
  };

  const openInspectModal = (lesson: CurriculumLesson) => {
    const ov = overridesMap[lesson.id];
    setInspectLesson(lesson);
    setReviewStatusDraft((ov?.review_status as CurriculumReviewStatus) || 'approved');
    setReviewNoteDraft(ov?.review_note || '');
    setReviewHiddenDraft(Boolean(ov?.is_hidden));
  };

  const handleSaveInspectReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectLesson) return;
    await handleQuickCurriculumPatch(inspectLesson, {
      is_hidden: reviewHiddenDraft,
      is_published: !reviewHiddenDraft,
      is_verified: reviewStatusDraft === 'approved',
      review_status: reviewStatusDraft,
      review_note: reviewNoteDraft.trim(),
    });
    setInspectLesson(null);
  };

  const handleQuickCustomLessonPatch = async (
    item: AdminCustomLessonRecord,
    patch: { is_hidden?: boolean; is_verified?: boolean; review_status?: CurriculumReviewStatus }
  ) => {
    setSavingId(item.id);
    try {
      await patchAdminCustomLessonMeta(item.id, {
        ...patch,
        reason: `Cập nhật kiểm duyệt bài giảng tùy chỉnh: ${item.title}`,
      });
      setCustomLessons((prev) =>
        prev.map((it) =>
          it.id === item.id
            ? {
                ...it,
                is_hidden: patch.is_hidden ?? it.is_hidden,
                is_published: patch.is_hidden !== undefined ? !patch.is_hidden : it.is_published,
                is_verified: patch.is_verified ?? it.is_verified,
                review_status: patch.review_status ?? it.review_status,
              }
            : it
        )
      );
      toast.success(`Đã cập nhật bài giảng "${item.title}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi cập nhật bài giảng.');
    } finally {
      setSavingId(null);
    }
  };

  const openCreateCustomModal = () => {
    setCustomForm(EMPTY_CUSTOM_FORM);
    setShowCustomModal(true);
  };

  const openEditCustomModal = (lesson: AdminCustomLessonRecord) => {
    const firstBlock = (lesson.blocks || [])[0] as
      | { markdown?: string; content?: string; key_formulas?: string[] }
      | undefined;
    setCustomForm({
      id: lesson.id,
      title: lesson.title || '',
      subject: lesson.subject || 'Toán học',
      grade_level: lesson.grade_level || '12',
      chapter: lesson.chapter || '',
      description: lesson.description || '',
      markdown: firstBlock?.markdown || firstBlock?.content || '',
      formulasRaw: Array.isArray(firstBlock?.key_formulas)
        ? firstBlock.key_formulas.join('\n')
        : '',
    });
    setShowCustomModal(true);
  };

  const handleSaveCustomLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customForm.title.trim()) {
      toast.warning('Vui lòng nhập tiêu đề bài giảng.');
      return;
    }
    setSavingCustom(true);
    try {
      const gradeNum = Number.parseInt(customForm.grade_level, 10);
      const educationLevel = Number.isFinite(gradeNum) && gradeNum <= 9 ? 'THCS' : 'THPT';
      const keyFormulas = customForm.formulasRaw
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const payload = {
        title: customForm.title.trim(),
        description: customForm.description.trim(),
        education_level: educationLevel,
        grade_level: customForm.grade_level.trim(),
        subject: customForm.subject.trim(),
        chapter: customForm.chapter.trim(),
        blocks: [
          {
            type: 'markdown_formula',
            id: 'cms-block-main',
            title: 'Kiến thức trọng tâm',
            markdown: customForm.markdown.trim(),
            key_formulas: keyFormulas,
          },
        ],
      };

      if (customForm.id) {
        await api.patch(`/api/lessons/${encodeURIComponent(customForm.id)}`, payload);
        toast.success(`Đã cập nhật bài giảng "${payload.title}".`);
      } else {
        await api.post('/api/lessons', payload);
        toast.success(`Đã tạo bài giảng tùy chỉnh "${payload.title}".`);
      }
      setShowCustomModal(false);
      await loadCmsData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể lưu bài giảng tùy chỉnh.');
    } finally {
      setSavingCustom(false);
    }
  };

  const handleDeleteCustomLesson = async () => {
    if (!deleteCustomTarget) return;
    try {
      await api.delete(`/api/lessons/${encodeURIComponent(deleteCustomTarget.id)}`);
      setCustomLessons((prev) => prev.filter((l) => l.id !== deleteCustomTarget.id));
      toast.success(`Đã xóa bài giảng "${deleteCustomTarget.title}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể xóa bài giảng.');
    } finally {
      setDeleteCustomTarget(null);
    }
  };

  const filteredBuiltIn = useMemo(() => {
    const normQ = normalizeVietnameseText(search);
    const tokens = normQ ? normQ.split(' ') : [];
    return ALL_CURRICULUM_LESSONS.filter((lesson) => {
      if (gradeFilter !== 'ALL' && String(lesson.grade) !== gradeFilter) return false;
      if (subjectFilter !== 'ALL' && lesson.subject !== subjectFilter) return false;

      const ov = overridesMap[lesson.id];
      const isHidden = Boolean(ov?.is_hidden);
      const reviewSt = ov?.review_status || 'reviewed';
      if (statusFilter === 'visible' && isHidden) return false;
      if (statusFilter === 'hidden' && !isHidden) return false;
      if (statusFilter === 'approved' && !ov?.is_verified && reviewSt !== 'approved') return false;
      if (statusFilter === 'flagged' && reviewSt !== 'flagged') return false;

      if (tokens.length === 0) return true;
      const hay = normalizeVietnameseText(
        `${lesson.id} ${lesson.title} ${lesson.subtitle} ${lesson.chapter} ${lesson.subjectLabel} lop ${lesson.grade}`
      );
      return tokens.every((t) => hay.includes(t));
    });
  }, [search, gradeFilter, subjectFilter, statusFilter, overridesMap]);

  const filteredCustom = useMemo(() => {
    const normQ = normalizeVietnameseText(search);
    return customLessons.filter((item) => {
      if (gradeFilter !== 'ALL' && !String(item.grade_level || '').includes(gradeFilter)) {
        return false;
      }
      if (subjectFilter !== 'ALL') {
        const subMeta = CURRICULUM_SUBJECTS.find((s) => s.id === subjectFilter);
        const itemSubNorm = normalizeVietnameseText(item.subject || '');
        const matchSub =
          itemSubNorm.includes(normalizeVietnameseText(subMeta?.label || subjectFilter)) ||
          itemSubNorm.includes(normalizeVietnameseText(subMeta?.shortLabel || subjectFilter));
        if (!matchSub) return false;
      }
      if (!normQ) return true;
      const hay = normalizeVietnameseText(
        `${item.title} ${item.chapter} ${item.subject} ${item.author_name}`
      );
      return hay.includes(normQ);
    });
  }, [customLessons, search, gradeFilter, subjectFilter]);

  const hiddenBuiltinCount = useMemo(
    () => Object.values(overridesMap).filter((o) => o.is_hidden).length,
    [overridesMap]
  );
  const approvedBuiltinCount = useMemo(
    () =>
      Object.values(overridesMap).filter((o) => o.is_verified || o.review_status === 'approved')
        .length,
    [overridesMap]
  );

  return (
    <div className="space-y-5 text-xs">
      {/* KPI Header + 1-Click Automated Quality Audit */}
      <div className="card space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-600/15 text-accent-600">
              <BookOpen className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-ink">
                Quản lý Học liệu — CMS Chương trình GDPT 2018 & Bài giảng Tùy chỉnh
              </h2>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                Duyệt, ẩn/hiện, ghi chú rà soát trên {formatNumber(ALL_CURRICULUM_LESSONS.length)} bài
                học chuẩn (8 môn · Lớp 6–12), soạn bài giảng MongoDB mới và chạy kiểm định cú pháp
                KaTeX tự động.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={runningAudit}
              onClick={handleRunQualityAudit}
              className="btn-accent min-h-[38px] px-4 text-xs font-semibold"
            >
              {runningAudit ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileCheck2 className="h-3.5 w-3.5" />
              )}
              Kiểm tra chất lượng công thức & nội dung
            </button>
            <button
              type="button"
              onClick={openCreateCustomModal}
              className="btn-secondary min-h-[38px] px-3.5 text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" /> Tạo bài giảng mới
            </button>
            <button
              type="button"
              onClick={() => void loadCmsData()}
              className="btn-ghost h-9 px-2.5"
              title="Tải lại dữ liệu CMS"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-line bg-surface-muted/40 p-3">
            <p className="text-[11px] text-ink-muted">Bài học chuẩn GDPT 2018</p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-ink">
              {formatNumber(ALL_CURRICULUM_LESSONS.length)}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface-muted/40 p-3">
            <p className="text-[11px] text-ink-muted">Bài giảng tùy chỉnh (DB)</p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-accent-600">
              {formatNumber(customLessons.length)}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface-muted/40 p-3">
            <p className="text-[11px] text-ink-muted">Đã duyệt / Rà soát</p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-status-success">
              {formatNumber(approvedBuiltinCount)}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface-muted/40 p-3">
            <p className="text-[11px] text-ink-muted">Đang tạm ẩn</p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-status-warning">
              {formatNumber(hiddenBuiltinCount)}
            </p>
          </div>
        </div>

        {/* Automated Audit Report Panel */}
        {auditResult && (
          <div
            className={`space-y-3 rounded-xl border p-4 ${
              auditResult.lessonsWithErrors > 0
                ? 'border-status-danger/40 bg-status-danger/5'
                : 'border-status-success/40 bg-status-success/5'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {auditResult.lessonsWithErrors === 0 ? (
                  <CheckCircle2 className="h-4 w-4 text-status-success" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-status-danger" />
                )}
                <p className="font-bold text-ink">
                  Kết quả Kiểm định Chất lượng Học liệu ({formatNumber(auditResult.passedLessons)}/
                  {formatNumber(auditResult.totalLessons)} bài đạt chuẩn)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                <span className="badge-accent">
                  {formatNumber(auditResult.totalMathBlocksChecked)} công thức KaTeX đã kiểm tra
                </span>
                <span className="badge-danger">
                  {formatNumber(auditResult.lessonsWithErrors)} bài có lỗi
                </span>
                <span className="badge-warning">
                  {formatNumber(auditResult.lessonsWithWarnings)} cảnh báo
                </span>
                <button
                  type="button"
                  onClick={() => setAuditResult(null)}
                  className="rounded p-1 text-ink-muted hover:bg-surface"
                  aria-label="Đóng báo cáo kiểm định"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {auditResult.issues.length === 0 ? (
              <p className="text-xs text-status-success">
                Toàn bộ {formatNumber(auditResult.totalLessons)} bài học đều có đầy đủ Khởi động,
                Kiến thức cốt lõi, Ví dụ mẫu, Trạm kiểm tra và {formatNumber(auditResult.totalMathBlocksChecked)} công thức KaTeX hợp lệ 100%!
              </p>
            ) : (
              <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {auditResult.issues.slice(0, 50).map((issue, idx) => (
                  <div
                    key={`${issue.lessonId}-${issue.field}-${idx}`}
                    className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-[11px]"
                  >
                    <div className="min-w-0 flex-1">
                      <span
                        className={
                          issue.severity === 'error' ? 'badge-danger mr-1.5' : 'badge-warning mr-1.5'
                        }
                      >
                        {issue.code}
                      </span>
                      <strong className="text-ink">{issue.lessonTitle}</strong>{' '}
                      <span className="text-ink-muted">
                        ({issue.subject} · Lớp {issue.grade})
                      </span>
                      <p className="mt-0.5 text-ink-secondary">{issue.message}</p>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-ink-muted">
                      {issue.field}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sub-tabs & Unified Filters */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-line bg-surface-muted p-1">
            <button
              type="button"
              onClick={() => setCmsTab('builtin')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                cmsTab === 'builtin'
                  ? 'bg-accent-600 text-white'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Chương trình Chuẩn ({formatNumber(filteredBuiltIn.length)}/
              {formatNumber(ALL_CURRICULUM_LESSONS.length)})
            </button>
            <button
              type="button"
              onClick={() => setCmsTab('custom')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                cmsTab === 'custom'
                  ? 'bg-accent-600 text-white'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Bài giảng Tùy chỉnh ({formatNumber(filteredCustom.length)})
            </button>
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink-muted" />
            <input
              className="input pl-9 text-xs"
              placeholder="Tìm tên bài học, chương, mã bài..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="input text-xs"
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            aria-label="Lọc theo khối lớp"
          >
            <option value="ALL">Tất cả khối lớp (6–12)</option>
            {ALL_CURRICULUM_GRADES.map((g) => (
              <option key={g} value={String(g)}>
                Lớp {g} ({g <= 9 ? 'THCS' : 'THPT'})
              </option>
            ))}
          </select>
          <select
            className="input text-xs"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label="Lọc theo môn học"
          >
            <option value="ALL">Tất cả 8 môn học</option>
            {CURRICULUM_SUBJECTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
          {cmsTab === 'builtin' && (
            <select
              className="input text-xs"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value as 'all' | 'visible' | 'hidden' | 'approved' | 'flagged'
                )
              }
              aria-label="Lọc theo trạng thái hiển thị"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="visible">Đang hiển thị</option>
              <option value="hidden">Đang tạm ẩn</option>
              <option value="approved">Đã duyệt chuẩn</option>
              <option value="flagged">Đánh dấu cần sửa</option>
            </select>
          )}
        </div>
      </div>

      {/* Tab 1: Built-in 100 Curriculum Lessons Table */}
      {cmsTab === 'builtin' && (
        <div className="card overflow-hidden">
          {/* Mobile Cards */}
          <div className="space-y-2.5 p-3 md:hidden">
            {filteredBuiltIn.slice(0, 60).map((lesson) => {
              const ov = overridesMap[lesson.id];
              const isHidden = Boolean(ov?.is_hidden);
              const revMeta =
                REVIEW_STATUS_LABELS[ov?.review_status || 'reviewed'] ||
                REVIEW_STATUS_LABELS.reviewed;
              return (
                <div
                  key={lesson.id}
                  className="space-y-2 rounded-xl border border-line bg-surface-muted/30 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-ink">{lesson.title}</p>
                      <p className="text-[11px] text-ink-muted">
                        {lesson.subjectLabel} · Lớp {lesson.grade} · {lesson.chapter}
                      </p>
                    </div>
                    <span className={isHidden ? 'badge-warning' : 'badge-success'}>
                      {isHidden ? 'Đang ẩn' : 'Hiển thị'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className={revMeta.cls}>{revMeta.label}</span>
                    <span className="badge-neutral">
                      {formatNumber(lesson.sections.length)} mục ·{' '}
                      {formatNumber(lesson.workedExamples.length)} VD ·{' '}
                      {formatNumber(lesson.checkpoints.length)} câu hỏi
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => openInspectModal(lesson)}
                      className="btn-secondary min-h-[40px] text-[11px]"
                    >
                      Rà soát
                    </button>
                    <button
                      type="button"
                      disabled={savingId === lesson.id}
                      onClick={() =>
                        void handleQuickCurriculumPatch(lesson, {
                          is_verified: true,
                          review_status: 'approved',
                        })
                      }
                      className="btn-secondary min-h-[40px] text-[11px] text-status-success"
                    >
                      Duyệt
                    </button>
                    <button
                      type="button"
                      disabled={savingId === lesson.id}
                      onClick={() =>
                        void handleQuickCurriculumPatch(lesson, {
                          is_hidden: !isHidden,
                          is_published: isHidden,
                        })
                      }
                      className="btn-secondary min-h-[40px] text-[11px]"
                    >
                      {isHidden ? 'Hiện' : 'Ẩn'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden max-h-[64vh] overflow-auto md:block">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-line bg-surface-muted/95 text-ink-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Bài học & Chương</th>
                  <th className="px-3 py-3 font-medium">Môn / Lớp</th>
                  <th className="px-3 py-3 text-right font-medium">Cấu trúc bài</th>
                  <th className="px-3 py-3 font-medium">Trạng thái CMS</th>
                  <th className="px-4 py-3 text-right font-medium">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredBuiltIn.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-ink-muted">
                      Không có bài học nào khớp bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  filteredBuiltIn.map((lesson) => {
                    const ov = overridesMap[lesson.id];
                    const isHidden = Boolean(ov?.is_hidden);
                    const revMeta =
                      REVIEW_STATUS_LABELS[ov?.review_status || 'reviewed'] ||
                      REVIEW_STATUS_LABELS.reviewed;
                    return (
                      <tr key={lesson.id} className="hover:bg-surface-muted/25">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-ink">{lesson.title}</p>
                          <p className="text-[11px] text-ink-muted">{lesson.chapter}</p>
                          {ov?.review_note && (
                            <p className="mt-0.5 text-[10px] text-accent-600">
                              Ghi chú: {ov.review_note}
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <span className="badge-neutral">{lesson.subjectLabel}</span>
                          <span className="ml-1.5 font-mono text-[11px] font-semibold text-ink-secondary">
                            Lớp {lesson.grade}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-[11px] tabular-nums text-ink-secondary">
                          {formatNumber(lesson.sections.length)} mục ·{' '}
                          {formatNumber(lesson.workedExamples.length)} VD ·{' '}
                          {formatNumber(lesson.checkpoints.length)} CP
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={isHidden ? 'badge-warning' : 'badge-success'}>
                              {isHidden ? 'Đã ẩn' : 'Đang hiển thị'}
                            </span>
                            <span className={revMeta.cls}>{revMeta.label}</span>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openInspectModal(lesson)}
                              className="btn-secondary min-h-[28px] px-2.5 py-1 text-[11px]"
                            >
                              <Edit3 className="h-3 w-3" /> Rà soát
                            </button>
                            <button
                              type="button"
                              disabled={savingId === lesson.id}
                              onClick={() =>
                                void handleQuickCurriculumPatch(lesson, {
                                  is_verified: !ov?.is_verified,
                                  review_status: !ov?.is_verified ? 'approved' : 'reviewed',
                                })
                              }
                              className="btn-ghost px-2 py-1 text-[11px] text-status-success"
                              title="Duyệt chuẩn bài học"
                            >
                              <ShieldCheck className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={savingId === lesson.id}
                              onClick={() =>
                                void handleQuickCurriculumPatch(lesson, {
                                  is_hidden: !isHidden,
                                  is_published: isHidden,
                                })
                              }
                              className="btn-ghost px-2 py-1 text-[11px]"
                              title={isHidden ? 'Hiển thị lại bài học' : 'Tạm ẩn bài học'}
                            >
                              {isHidden ? (
                                <Eye className="h-3.5 w-3.5 text-status-success" />
                              ) : (
                                <EyeOff className="h-3.5 w-3.5 text-status-warning" />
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
        </div>
      )}

      {/* Tab 2: Custom MongoDB Lessons */}
      {cmsTab === 'custom' && (
        <div className="card overflow-hidden">
          {loading ? (
            <p className="py-10 text-center text-ink-muted">Đang tải bài giảng tùy chỉnh...</p>
          ) : filteredCustom.length === 0 ? (
            <div className="space-y-3 py-10 text-center">
              <p className="text-ink-muted">
                Chưa có bài giảng tùy chỉnh nào khớp bộ lọc. Bạn có thể soạn bài mới trực tiếp tại
                đây.
              </p>
              <button type="button" onClick={openCreateCustomModal} className="btn-accent text-xs">
                <Plus className="h-3.5 w-3.5" /> Tạo bài giảng tùy chỉnh đầu tiên
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line bg-surface-muted/60 text-ink-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">Tiêu đề & Chương</th>
                    <th className="px-3 py-3 font-medium">Môn / Lớp</th>
                    <th className="px-3 py-3 font-medium">Tác giả</th>
                    <th className="px-3 py-3 font-medium">Trạng thái</th>
                    <th className="px-3 py-3 font-medium">Cập nhật</th>
                    <th className="px-4 py-3 text-right font-medium">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filteredCustom.map((item) => (
                    <tr key={item.id} className="hover:bg-surface-muted/25">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">{item.title}</p>
                        <p className="text-[11px] text-ink-muted">
                          {item.chapter || item.description || 'Bài giảng tương tác'} ·{' '}
                          {formatNumber(item.blocks_count ?? item.blocks?.length ?? 0)} khối nội dung
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <span className="badge-neutral">{item.subject || 'Chung'}</span>
                        {item.grade_level && (
                          <span className="ml-1.5 font-mono text-[11px] text-ink-secondary">
                            Lớp {item.grade_level}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-ink-secondary">{item.author_name || 'Admin'}</td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1">
                          <span className={item.is_hidden ? 'badge-warning' : 'badge-success'}>
                            {item.is_hidden ? 'Đã ẩn' : 'Đang bật'}
                          </span>
                          {item.is_verified && <span className="badge-accent">Đã duyệt</span>}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-ink-muted">
                        {formatDateTime(item.updated_at)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditCustomModal(item)}
                            className="btn-secondary min-h-[28px] px-2 py-1 text-[11px]"
                          >
                            <Edit3 className="h-3 w-3" /> Sửa
                          </button>
                          <button
                            type="button"
                            disabled={savingId === item.id}
                            onClick={() =>
                              void handleQuickCustomLessonPatch(item, {
                                is_verified: !item.is_verified,
                                review_status: !item.is_verified ? 'approved' : 'reviewed',
                              })
                            }
                            className="btn-ghost px-2 py-1 text-[11px] text-status-success"
                            title="Duyệt chuẩn"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={savingId === item.id}
                            onClick={() =>
                              void handleQuickCustomLessonPatch(item, {
                                is_hidden: !item.is_hidden,
                              })
                            }
                            className="btn-ghost px-2 py-1 text-[11px]"
                            title={item.is_hidden ? 'Hiện bài giảng' : 'Ẩn bài giảng'}
                          >
                            {item.is_hidden ? (
                              <Eye className="h-3.5 w-3.5" />
                            ) : (
                              <EyeOff className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteCustomTarget(item)}
                            className="btn-ghost px-2 py-1 text-[11px] text-status-danger"
                            title="Xóa bài giảng"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modal: Built-in Lesson Inspect & CMS Review Override */}
      {inspectLesson && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-zinc-950/60 p-4"
          onClick={() => setInspectLesson(null)}
        >
          <form
            onSubmit={handleSaveInspectReview}
            onClick={(e) => e.stopPropagation()}
            className="card max-h-[88vh] w-full max-w-2xl space-y-4 overflow-y-auto p-6 text-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-[10px] text-ink-muted">{inspectLesson.id}</p>
                <h3 className="text-base font-bold text-ink">{inspectLesson.title}</h3>
                <p className="text-[11px] text-ink-muted">
                  {inspectLesson.subjectLabel} · Lớp {inspectLesson.grade} · {inspectLesson.chapter}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectLesson(null)}
                className="rounded-lg p-1 text-ink-muted hover:bg-surface-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 rounded-xl border border-line bg-surface-muted/40 p-3">
              <p className="font-semibold text-ink">Tóm tắt cấu trúc bài học</p>
              <p className="text-ink-secondary">{inspectLesson.subtitle}</p>
              <div className="flex flex-wrap gap-2 font-mono text-[11px] text-ink-muted">
                <span>Khởi động: 1</span>
                <span>• Kiến thức: {formatNumber(inspectLesson.sections.length)} mục</span>
                <span>• Ví dụ mẫu: {formatNumber(inspectLesson.workedExamples.length)}</span>
                <span>• Checkpoint: {formatNumber(inspectLesson.checkpoints.length)}</span>
                <span>• Flashcard: {formatNumber(inspectLesson.flashcards.length)}</span>
              </div>
              <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-ink-secondary">
                {inspectLesson.sections.map((s) => (
                  <li key={s.id}>{s.heading}</li>
                ))}
              </ul>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">Trạng thái rà soát biên tập</label>
                <select
                  className="input text-xs"
                  value={reviewStatusDraft}
                  onChange={(e) => setReviewStatusDraft(e.target.value as CurriculumReviewStatus)}
                >
                  <option value="approved">Đã duyệt chuẩn (Approved)</option>
                  <option value="reviewed">Đã rà soát (Reviewed)</option>
                  <option value="pending">Chờ rà soát (Pending)</option>
                  <option value="flagged">Đánh dấu cần sửa (Flagged)</option>
                  <option value="draft">Bản nháp (Draft)</option>
                </select>
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-ink">
                  <input
                    type="checkbox"
                    checked={reviewHiddenDraft}
                    onChange={(e) => setReviewHiddenDraft(e.target.checked)}
                    className="rounded accent-accent-600"
                  />
                  Tạm ẩn bài học này khỏi danh sách học sinh
                </label>
              </div>
            </div>

            <div>
              <label className="label">Ghi chú biên tập / rà soát nội bộ</label>
              <textarea
                rows={3}
                className="input text-xs"
                value={reviewNoteDraft}
                onChange={(e) => setReviewNoteDraft(e.target.value)}
                placeholder="VD: Đã đối chiếu SGK GDPT 2018 và xác minh 100% công thức KaTeX..."
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setInspectLesson(null)}
                className="btn-secondary text-xs"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingId === inspectLesson.id}
                className="btn-accent text-xs"
              >
                <Save className="h-3.5 w-3.5" /> Lưu trạng thái CMS
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Create / Edit Custom Lesson */}
      {showCustomModal && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-zinc-950/60 p-4"
          onClick={() => setShowCustomModal(false)}
        >
          <form
            onSubmit={handleSaveCustomLesson}
            onClick={(e) => e.stopPropagation()}
            className="card max-h-[90vh] w-full max-w-2xl space-y-3.5 overflow-y-auto p-6 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-ink">
                {customForm.id ? 'Chỉnh sửa Bài giảng Tùy chỉnh' : 'Soạn Bài giảng Tùy chỉnh mới'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="rounded-lg p-1 text-ink-muted hover:bg-surface-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="label">Tiêu đề bài giảng *</label>
                <input
                  className="input text-xs"
                  value={customForm.title}
                  onChange={(e) => setCustomForm({ ...customForm, title: e.target.value })}
                  placeholder="VD: Chuyên đề Ứng dụng Tích phân tính Thể tích"
                  required
                />
              </div>
              <div>
                <label className="label">Môn học</label>
                <select
                  className="input text-xs"
                  value={customForm.subject}
                  onChange={(e) => setCustomForm({ ...customForm, subject: e.target.value })}
                >
                  {CURRICULUM_SUBJECTS.map((s) => (
                    <option key={s.id} value={s.label}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Khối lớp</label>
                <select
                  className="input text-xs"
                  value={customForm.grade_level}
                  onChange={(e) => setCustomForm({ ...customForm, grade_level: e.target.value })}
                >
                  {ALL_CURRICULUM_GRADES.map((g) => (
                    <option key={g} value={String(g)}>
                      Lớp {g}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="label">Chương / Chủ đề</label>
                <input
                  className="input text-xs"
                  value={customForm.chapter}
                  onChange={(e) => setCustomForm({ ...customForm, chapter: e.target.value })}
                  placeholder="VD: Chương III — Nguyên hàm & Tích phân"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label">Mô tả ngắn</label>
                <input
                  className="input text-xs"
                  value={customForm.description}
                  onChange={(e) => setCustomForm({ ...customForm, description: e.target.value })}
                  placeholder="Tóm tắt mục tiêu cần đạt của bài giảng..."
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label">Nội dung bài giảng (Hỗ trợ Markdown & KaTeX $...$)</label>
                <textarea
                  rows={5}
                  className="input font-mono text-xs"
                  value={customForm.markdown}
                  onChange={(e) => setCustomForm({ ...customForm, markdown: e.target.value })}
                  placeholder="Nhập lý thuyết, ví dụ mẫu, công thức $V = \pi \int_a^b f^2(x)\,dx$..."
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label">Công thức trọng tâm (mỗi dòng 1 biểu thức LaTeX)</label>
                <textarea
                  rows={2}
                  className="input font-mono text-xs"
                  value={customForm.formulasRaw}
                  onChange={(e) => setCustomForm({ ...customForm, formulasRaw: e.target.value })}
                  placeholder="V = \pi \int_a^b [f(x)]^2 \, dx"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="btn-secondary text-xs"
              >
                Hủy
              </button>
              <button type="submit" disabled={savingCustom} className="btn-accent text-xs">
                {savingCustom ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                {customForm.id ? 'Cập nhật bài giảng' : 'Lưu bài giảng mới'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteCustomTarget)}
        title="Xóa bài giảng tùy chỉnh?"
        description={`Xóa vĩnh viễn bài giảng "${deleteCustomTarget?.title || ''}" khỏi cơ sở dữ liệu?`}
        confirmLabel="Xóa bài giảng"
        destructive
        onConfirm={() => void handleDeleteCustomLesson()}
        onClose={() => setDeleteCustomTarget(null)}
      />
    </div>
  );
};
