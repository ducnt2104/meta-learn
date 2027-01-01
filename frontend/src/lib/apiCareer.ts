import { api } from '@/lib/api';
import {
  ALL_CURRICULUM_LESSONS,
  normalizeVietnameseText,
} from '@/curriculum';
import type { CurriculumLesson, CurriculumSubjectId } from '@/curriculum/types';

export type RiasecDimension = 'R' | 'I' | 'A' | 'S' | 'E' | 'C';

export const RIASEC_DIMENSION_ORDER: readonly RiasecDimension[] = [
  'R',
  'I',
  'A',
  'S',
  'E',
  'C',
] as const;

export interface RiasecDimensionMeta {
  code: RiasecDimension;
  name: string;
  shortName: string;
  summary: string;
  careersHint: string;
}

export const RIASEC_DIMENSION_META: Record<RiasecDimension, RiasecDimensionMeta> = {
  R: {
    code: 'R',
    name: 'Thực tế (Realistic)',
    shortName: 'Thực tế',
    summary: 'Thích thao tác trực tiếp, thực nghiệm, máy móc, phần cứng và tạo ra sản phẩm hữu hình.',
    careersHint: 'Kỹ thuật, Cơ điện tử, Tự động hóa, Kiến trúc, Công nghệ thực hành',
  },
  I: {
    code: 'I',
    name: 'Nghiên cứu (Investigative)',
    shortName: 'Nghiên cứu',
    summary: 'Thích tư duy phân tích, giải bài toán logic, tìm hiểu bản chất khoa học và dữ liệu.',
    careersHint: 'Công nghệ & AI, Khoa học dữ liệu, Y – Sinh học, Nghiên cứu khoa học',
  },
  A: {
    code: 'A',
    name: 'Nghệ thuật (Artistic)',
    shortName: 'Sáng tạo',
    summary: 'Giàu trí tưởng tượng, nhạy cảm thẩm mỹ, thích thiết kế, ngôn từ và cách tiếp cận mới mẻ.',
    careersHint: 'Thiết kế UI/UX, Đồ họa, Truyền thông đa phương tiện, Kiến trúc',
  },
  S: {
    code: 'S',
    name: 'Xã hội (Social)',
    shortName: 'Xã hội',
    summary: 'Hứng thú với việc giảng giải, lắng nghe, kết nối con người và tạo giá trị cho cộng đồng.',
    careersHint: 'Sư phạm & Giáo dục, Y tế, Tâm lý học, Luật – Xã hội',
  },
  E: {
    code: 'E',
    name: 'Quản lý (Enterprising)',
    shortName: 'Lãnh đạo',
    summary: 'Tự tin dẫn dắt đội nhóm, thuyết phục, hoạch định mục tiêu và yêu thích bài toán tăng trưởng.',
    careersHint: 'Kinh tế – Tài chính, Quản trị kinh doanh, Marketing, Luật kinh tế',
  },
  C: {
    code: 'C',
    name: 'Hệ thống (Conventional)',
    shortName: 'Hệ thống',
    summary: 'Cẩn thận, chỉn chu với số liệu, yêu thích kế hoạch rõ ràng và quy trình có trật tự.',
    careersHint: 'Tài chính định lượng, Kế toán – Kiểm toán, Quản trị dữ liệu, Vận hành',
  },
};

export const LIKERT_SCALE_OPTIONS: ReadonlyArray<{ value: number; shortLabel: string; label: string }> = [
  { value: 1, shortLabel: '1', label: 'Rất không giống' },
  { value: 2, shortLabel: '2', label: 'Ít giống' },
  { value: 3, shortLabel: '3', label: 'Trung lập' },
  { value: 4, shortLabel: '4', label: 'Khá giống' },
  { value: 5, shortLabel: '5', label: 'Rất giống mình' },
];

export interface RiasecQuestionItem {
  id: string;
  dimension: RiasecDimension;
  text: string;
}

export interface RiasecScores {
  R: number;
  I: number;
  A: number;
  S: number;
  E: number;
  C: number;
}

export interface RiasecProfileView {
  scores: RiasecScores;
  holland_code: string;
  top_dimensions: RiasecDimension[];
  answers: Record<string, number>;
  updated_at: string;
}

export interface CareerMissingStep {
  key: string;
  title: string;
  description: string;
  cta_label: string;
  cta_route: string;
}

export interface CareerReadiness {
  has_exam_data: boolean;
  has_riasec: boolean;
  has_curriculum_data: boolean;
  has_sufficient_data: boolean;
  full_profile_ready: boolean;
  exam_count: number;
  completed_lessons: number;
  active_mistakes: number;
  focus_minutes: number;
  missing_steps: CareerMissingStep[];
}

export interface SubjectCompetencyItem {
  subject_id: string;
  subject: string;
  avg_score_10: number | null;
  competency_score: number | null;
  exam_count: number;
  completed_lessons: number;
  in_progress_lessons: number;
  active_mistakes: number;
  avg_seconds_per_question: number | null;
}

export interface CognitiveTierMetric {
  level: 'REMEMBER' | 'UNDERSTAND' | 'APPLY' | 'HIGH_APPLY' | string;
  label: string;
  total_questions: number;
  correct_questions: number;
  accuracy_pct: number | null;
}

export interface WeakTopicItem {
  subject_id: string;
  subject: string;
  topic: string;
  mistake_count: number;
  due_count: number;
}

export interface StudyHabitsSummary {
  total_focus_minutes: number;
  total_focus_sessions: number;
  avg_focus_purity_pct: number | null;
  active_study_days_30d: number;
  focus_streak_days: number;
  avg_seconds_per_question: number | null;
}

export interface ExamBlockSubjectScore {
  subject_id: string;
  subject: string;
  avg_score_10: number | null;
}

export interface ExamBlockRecommendation {
  code: string;
  name: string;
  match_score: number;
  academic_fit_pct: number;
  riasec_fit_pct: number | null;
  covered_subjects: number;
  total_subjects: number;
  subject_scores: ExamBlockSubjectScore[];
  reasoning: string;
}

export interface CareerGroupRecommendation {
  id: string;
  name: string;
  tagline: string;
  match_score: number;
  academic_fit_pct: number | null;
  riasec_fit_pct: number | null;
  evidence_basis: 'combined' | 'academic_only' | 'riasec_only' | string;
  key_subjects: string[];
  suggested_majors: string[];
  match_reasons: string[];
  skill_gaps: string[];
}

export interface WeeklyRoadmapTask {
  title: string;
  subject_id: string;
  subject: string;
  topic: string;
  action_type: 'lesson' | 'exam' | 'mistake_review' | string;
  lesson_id: string | null;
  route: string;
  duration_minutes: number;
  reason: string;
}

export interface WeeklyRoadmapWeek {
  week: number;
  title: string;
  focus_goal: string;
  tasks: WeeklyRoadmapTask[];
}

export interface CareerAdvisorReport {
  summary: string;
  strengths: string[];
  priority_gaps: string[];
  exam_block_advice: string;
  career_direction_advice: string;
  weekly_roadmap: WeeklyRoadmapWeek[];
  source: 'gemini_ai' | 'deterministic_fallback' | string;
  is_ai_generated: boolean;
  status_notice: string | null;
  data_version_hash: string;
  generated_at: string;
}

export interface CareerProfileResponse {
  readiness: CareerReadiness;
  subject_competencies: SubjectCompetencyItem[];
  cognitive_breakdown: CognitiveTierMetric[];
  weak_topics: WeakTopicItem[];
  study_habits: StudyHabitsSummary;
  riasec: RiasecProfileView | null;
  riasec_questions: RiasecQuestionItem[];
  exam_block_recommendations: ExamBlockRecommendation[];
  career_group_recommendations: CareerGroupRecommendation[];
  data_version_hash: string;
  advisor_report: CareerAdvisorReport | null;
  advisor_cache_fresh: boolean;
  ai_advisor_available: boolean;
}

export interface SaveRiasecResponse {
  ok: boolean;
  riasec: RiasecProfileView;
  profile: CareerProfileResponse;
}

export interface CareerAdvisorResponse {
  ok: boolean;
  cached: boolean;
  rate_limited: boolean;
  retry_after_seconds?: number;
  message?: string;
  report: CareerAdvisorReport;
}

// =========================================================================
// HTTP CLIENT METHODS
// =========================================================================

export async function getCareerProfile(options?: {
  refresh?: boolean;
}): Promise<CareerProfileResponse> {
  const qs = options?.refresh ? '?refresh=1' : '';
  return api.get<CareerProfileResponse>(`/api/career/profile${qs}`);
}

export async function submitCareerRiasec(
  answers: Record<string, number>
): Promise<SaveRiasecResponse> {
  return api.post<SaveRiasecResponse>('/api/career/riasec', { answers });
}

export async function requestCareerAdvisor(options?: {
  forceRefresh?: boolean;
}): Promise<CareerAdvisorResponse> {
  return api.post<CareerAdvisorResponse>('/api/career/advisor', {
    force_refresh: Boolean(options?.forceRefresh),
  });
}

// =========================================================================
// PURE HELPERS (SHARED BY UI & UNIT TESTS — ZERO MOCK LOGIC)
// =========================================================================

export function isZeroMockEmptyState(profile: CareerProfileResponse | null | undefined): boolean {
  if (!profile) return true;
  return !profile.readiness.has_exam_data && !profile.readiness.has_riasec;
}

export function hasRealCompetencyData(profile: CareerProfileResponse | null | undefined): boolean {
  if (!profile) return false;
  return profile.subject_competencies.some(
    (s) => s.avg_score_10 !== null || s.competency_score !== null || s.completed_lessons > 0
  );
}

export function validateRiasecAnswers(
  answers: Record<string, number>,
  questions: readonly RiasecQuestionItem[]
): {
  isComplete: boolean;
  answeredCount: number;
  totalCount: number;
  missingIds: string[];
  invalidIds: string[];
} {
  const missingIds: string[] = [];
  const invalidIds: string[] = [];
  let answeredCount = 0;

  for (const q of questions) {
    const val = answers[q.id];
    if (typeof val !== 'number' || Number.isNaN(val)) {
      missingIds.push(q.id);
    } else if (!Number.isInteger(val) || val < 1 || val > 5) {
      invalidIds.push(q.id);
    } else {
      answeredCount += 1;
    }
  }

  return {
    isComplete:
      questions.length > 0 && missingIds.length === 0 && invalidIds.length === 0,
    answeredCount,
    totalCount: questions.length,
    missingIds,
    invalidIds,
  };
}

/**
 * Exact parity with backend `score_riasec_answers`:
 * 3 statements per R/I/A/S/E/C (1..=5 -> sum 3..=15 -> normalized 0..=100) + top-3 Holland code.
 */
export function computeLocalRiasecPreview(
  answers: Record<string, number>,
  questions: readonly RiasecQuestionItem[]
): { scores: RiasecScores; hollandCode: string; topDimensions: RiasecDimension[] } | null {
  const check = validateRiasecAnswers(answers, questions);
  if (!check.isComplete) return null;

  const sums: Record<RiasecDimension, number> = { R: 0, I: 0, A: 0, S: 0, E: 0, C: 0 };
  const counts: Record<RiasecDimension, number> = { R: 0, I: 0, A: 0, S: 0, E: 0, C: 0 };

  for (const q of questions) {
    const dim = q.dimension;
    sums[dim] += answers[q.id];
    counts[dim] += 1;
  }

  const normalize = (dim: RiasecDimension): number => {
    const n = Math.max(1, counts[dim]);
    const minSum = n;
    const span = n * 4;
    const clamped = Math.max(minSum, Math.min(n * 5, sums[dim]));
    return Math.round(((clamped - minSum) / span) * 100);
  };

  const scores: RiasecScores = {
    R: normalize('R'),
    I: normalize('I'),
    A: normalize('A'),
    S: normalize('S'),
    E: normalize('E'),
    C: normalize('C'),
  };

  const ranked = [...RIASEC_DIMENSION_ORDER].sort((a, b) => {
    if (scores[b] !== scores[a]) return scores[b] - scores[a];
    return RIASEC_DIMENSION_ORDER.indexOf(a) - RIASEC_DIMENSION_ORDER.indexOf(b);
  });

  const topDimensions = ranked.slice(0, 3);
  return {
    scores,
    hollandCode: topDimensions.join('-'),
    topDimensions,
  };
}

export interface ResolvedRoadmapAction {
  route: string;
  ctaLabel: string;
  matchedLesson: CurriculumLesson | null;
}

const VALID_CURRICULUM_SUBJECTS = new Set<string>([
  'toan',
  'vat_li',
  'hoa_hoc',
  'sinh_hoc',
  'cong_nghe',
  'tin_hoc',
  'tieng_anh',
  'ngu_van',
]);

function normalizeSubjectIdForCurriculum(raw: string): CurriculumSubjectId | null {
  const clean = normalizeVietnameseText(raw).replace(/\s+/g, '_');
  if (VALID_CURRICULUM_SUBJECTS.has(clean)) {
    return clean as CurriculumSubjectId;
  }
  if (clean.includes('toan')) return 'toan';
  if (clean.includes('vat_li') || clean.includes('vat_ly') || clean === 'li' || clean === 'ly') {
    return 'vat_li';
  }
  if (clean.includes('hoa')) return 'hoa_hoc';
  if (clean.includes('sinh')) return 'sinh_hoc';
  if (clean.includes('cong_nghe') || clean.includes('congnghe')) return 'cong_nghe';
  if (clean.includes('tin')) return 'tin_hoc';
  if (clean.includes('anh') || clean.includes('english')) return 'tieng_anh';
  if (clean.includes('van')) return 'ngu_van';
  return null;
}

/**
 * Matches any roadmap task to an authentic MetaLearn curriculum lesson (`/learn?lesson=...`),
 * practice exam room (`/exams`), or mistake notebook (`/mistakes`).
 */
export function resolveRoadmapTaskLink(
  task: Pick<WeeklyRoadmapTask, 'action_type' | 'lesson_id' | 'subject_id' | 'subject' | 'topic' | 'title' | 'route'>,
  lessons: readonly CurriculumLesson[] = ALL_CURRICULUM_LESSONS
): ResolvedRoadmapAction {
  if (task.action_type === 'exam') {
    return {
      route: '/exams',
      ctaLabel: 'Luyện đề ngay',
      matchedLesson: null,
    };
  }
  if (task.action_type === 'mistake_review') {
    return {
      route: '/mistakes',
      ctaLabel: 'Mở Sổ tay câu sai',
      matchedLesson: null,
    };
  }

  // 1. Direct match by exact authentic `lesson_id`
  if (task.lesson_id) {
    const exact = lessons.find((l) => l.id === task.lesson_id);
    if (exact) {
      return {
        route: `/learn?lesson=${encodeURIComponent(exact.id)}`,
        ctaLabel: 'Học bài ngay',
        matchedLesson: exact,
      };
    }
  }

  // 2. Smart Vietnamese normalized matching across subject + topic/title/tags
  const subjectId =
    normalizeSubjectIdForCurriculum(task.subject_id) ??
    normalizeSubjectIdForCurriculum(task.subject);
  const queryTokens = normalizeVietnameseText(`${task.topic} ${task.title}`)
    .split(' ')
    .filter((tok) => tok.length >= 2);

  const candidates = subjectId
    ? lessons.filter((l) => l.subject === subjectId)
    : lessons;

  let bestLesson: CurriculumLesson | null = null;
  let bestScore = -1;

  for (const lesson of candidates) {
    const haystack = normalizeVietnameseText(
      [lesson.title, lesson.subtitle, lesson.chapter, ...lesson.tags].join(' ')
    );
    let score = subjectId ? 2 : 0;
    for (const tok of queryTokens) {
      if (haystack.includes(tok)) {
        score += 4;
      }
    }
    // Prefer higher grade slightly when tie-breaking for THPT career prep
    const tieWeight = score * 20 + lesson.grade;
    if (tieWeight > bestScore) {
      bestScore = tieWeight;
      bestLesson = lesson;
    }
  }

  if (bestLesson) {
    return {
      route: `/learn?lesson=${encodeURIComponent(bestLesson.id)}`,
      ctaLabel: 'Học bài ngay',
      matchedLesson: bestLesson,
    };
  }

  return {
    route: '/learn',
    ctaLabel: 'Mở Góc Học Tập',
    matchedLesson: null,
  };
}
