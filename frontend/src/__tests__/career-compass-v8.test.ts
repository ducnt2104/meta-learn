import { describe, expect, it } from 'vitest';
import { ALL_CURRICULUM_LESSONS } from '@/curriculum';
import {
  LIKERT_SCALE_OPTIONS,
  RIASEC_DIMENSION_META,
  RIASEC_DIMENSION_ORDER,
  computeLocalRiasecPreview,
  hasRealCompetencyData,
  isZeroMockEmptyState,
  resolveRoadmapTaskLink,
  validateRiasecAnswers,
  type CareerProfileResponse,
  type RiasecQuestionItem,
} from '@/lib/apiCareer';
import { ROUTE_PREFETCH_KEYS } from '@/lib/routePrefetch';

type NodeFsModule = {
  readFileSync(filePath: string, encoding: 'utf-8'): string;
};
type NodePathModule = {
  resolve(...paths: string[]): string;
  dirname(filePath: string): string;
};
type NodeUrlModule = {
  fileURLToPath(url: string): string;
};

const loadNodeBuiltin = async <T>(specifier: string): Promise<T> =>
  (await import(/* @vite-ignore */ specifier)) as T;

const fs = await loadNodeBuiltin<NodeFsModule>('node:fs');
const path = await loadNodeBuiltin<NodePathModule>('node:path');
const { fileURLToPath } = await loadNodeBuiltin<NodeUrlModule>('node:url');

const SRC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO_ROOT = path.resolve(SRC_DIR, '..', '..');

const SAMPLE_18_QUESTIONS: RiasecQuestionItem[] = [
  { id: 'r1', dimension: 'R', text: 'R1' },
  { id: 'r2', dimension: 'R', text: 'R2' },
  { id: 'r3', dimension: 'R', text: 'R3' },
  { id: 'i1', dimension: 'I', text: 'I1' },
  { id: 'i2', dimension: 'I', text: 'I2' },
  { id: 'i3', dimension: 'I', text: 'I3' },
  { id: 'a1', dimension: 'A', text: 'A1' },
  { id: 'a2', dimension: 'A', text: 'A2' },
  { id: 'a3', dimension: 'A', text: 'A3' },
  { id: 's1', dimension: 'S', text: 'S1' },
  { id: 's2', dimension: 'S', text: 'S2' },
  { id: 's3', dimension: 'S', text: 'S3' },
  { id: 'e1', dimension: 'E', text: 'E1' },
  { id: 'e2', dimension: 'E', text: 'E2' },
  { id: 'e3', dimension: 'E', text: 'E3' },
  { id: 'c1', dimension: 'C', text: 'C1' },
  { id: 'c2', dimension: 'C', text: 'C2' },
  { id: 'c3', dimension: 'C', text: 'C3' },
];

function makeAnswers(byDim: Record<'R' | 'I' | 'A' | 'S' | 'E' | 'C', number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const q of SAMPLE_18_QUESTIONS) {
    out[q.id] = byDim[q.dimension];
  }
  return out;
}

function makeEmptyProfile(): CareerProfileResponse {
  return {
    readiness: {
      has_exam_data: false,
      has_riasec: false,
      has_curriculum_data: false,
      has_sufficient_data: false,
      full_profile_ready: false,
      exam_count: 0,
      completed_lessons: 0,
      active_mistakes: 0,
      focus_minutes: 0,
      missing_steps: [
        {
          key: 'exam_data',
          title: 'Làm ít nhất 1 đề thi đánh giá năng lực',
          description: 'Cần dữ liệu điểm thật.',
          cta_label: 'Vào phòng thi ngay',
          cta_route: '/exams',
        },
        {
          key: 'riasec',
          title: 'Hoàn thành trắc nghiệm thiên hướng Holland (2 phút)',
          description: '18 câu hỏi ngắn.',
          cta_label: 'Làm trắc nghiệm ngay',
          cta_route: '#riasec-section',
        },
      ],
    },
    subject_competencies: [],
    cognitive_breakdown: [
      { level: 'REMEMBER', label: 'Nhận biết', total_questions: 0, correct_questions: 0, accuracy_pct: null },
      { level: 'UNDERSTAND', label: 'Thông hiểu', total_questions: 0, correct_questions: 0, accuracy_pct: null },
      { level: 'APPLY', label: 'Vận dụng', total_questions: 0, correct_questions: 0, accuracy_pct: null },
      { level: 'HIGH_APPLY', label: 'Vận dụng cao', total_questions: 0, correct_questions: 0, accuracy_pct: null },
    ],
    weak_topics: [],
    study_habits: {
      total_focus_minutes: 0,
      total_focus_sessions: 0,
      avg_focus_purity_pct: null,
      active_study_days_30d: 0,
      focus_streak_days: 0,
      avg_seconds_per_question: null,
    },
    riasec: null,
    riasec_questions: SAMPLE_18_QUESTIONS,
    exam_block_recommendations: [],
    career_group_recommendations: [],
    data_version_hash: '000000000000000000000000',
    advisor_report: null,
    advisor_cache_fresh: false,
    ai_advisor_available: true,
  };
}

describe('Wave 4 Track 4A — Holland RIASEC UI Helpers', () => {
  it('validates 18 Likert statements (1..5) and computes exact 0..100 scores + top-3 Holland code', () => {
    expect(RIASEC_DIMENSION_ORDER).toEqual(['R', 'I', 'A', 'S', 'E', 'C']);
    expect(LIKERT_SCALE_OPTIONS).toHaveLength(5);
    for (const dim of RIASEC_DIMENSION_ORDER) {
      expect(RIASEC_DIMENSION_META[dim].name.length).toBeGreaterThan(3);
      expect(RIASEC_DIMENSION_META[dim].summary.length).toBeGreaterThan(15);
    }

    const valid = makeAnswers({ R: 4, I: 5, A: 3, S: 1, E: 1, C: 2 });
    const check = validateRiasecAnswers(valid, SAMPLE_18_QUESTIONS);
    expect(check.isComplete).toBe(true);
    expect(check.answeredCount).toBe(18);
    expect(check.missingIds).toEqual([]);
    expect(check.invalidIds).toEqual([]);

    const preview = computeLocalRiasecPreview(valid, SAMPLE_18_QUESTIONS);
    expect(preview).not.toBeNull();
    expect(preview!.scores).toEqual({
      R: 75,
      I: 100,
      A: 50,
      S: 0,
      E: 0,
      C: 25,
    });
    expect(preview!.hollandCode).toBe('I-R-A');
    expect(preview!.topDimensions).toEqual(['I', 'R', 'A']);

    // Out-of-range & missing answers rejected cleanly
    const withInvalid = { ...valid, i1: 6, r2: 0 };
    const invalidCheck = validateRiasecAnswers(withInvalid, SAMPLE_18_QUESTIONS);
    expect(invalidCheck.isComplete).toBe(false);
    expect(invalidCheck.invalidIds).toContain('i1');
    expect(invalidCheck.invalidIds).toContain('r2');
    expect(computeLocalRiasecPreview(withInvalid, SAMPLE_18_QUESTIONS)).toBeNull();

    const incomplete = { ...valid };
    delete incomplete.c3;
    const missingCheck = validateRiasecAnswers(incomplete, SAMPLE_18_QUESTIONS);
    expect(missingCheck.isComplete).toBe(false);
    expect(missingCheck.missingIds).toEqual(['c3']);
  });
});

describe('Wave 4 Track 4A — Lesson-to-Roadmap Linking against ALL_CURRICULUM_LESSONS', () => {
  it('resolves exact lesson_ids, fuzzy Vietnamese topics, exam links, and mistake links accurately', () => {
    expect(ALL_CURRICULUM_LESSONS.length).toBeGreaterThan(30);

    // 1. Exact authentic lesson_id
    const exactRes = resolveRoadmapTaskLink({
      action_type: 'lesson',
      lesson_id: 'cur-toan-12-dao-ham-khao-sat-cuc-tri',
      subject_id: 'toan',
      subject: 'Toán học',
      topic: 'Đạo hàm',
      title: 'Ôn Đạo hàm & Cực trị',
      route: '/learn?lesson=cur-toan-12-dao-ham-khao-sat-cuc-tri',
    });
    expect(exactRes.route).toBe('/learn?lesson=cur-toan-12-dao-ham-khao-sat-cuc-tri');
    expect(exactRes.matchedLesson?.id).toBe('cur-toan-12-dao-ham-khao-sat-cuc-tri');

    // 2. Fuzzy Vietnamese matching when lesson_id is missing or stale
    const fuzzyPhys = resolveRoadmapTaskLink({
      action_type: 'lesson',
      lesson_id: null,
      subject_id: 'vat_li',
      subject: 'Vật lí',
      topic: 'Dao động điều hòa và cộng hưởng',
      title: 'Củng cố Dao động điều hòa',
      route: '/learn',
    });
    expect(fuzzyPhys.matchedLesson?.id).toBe('cur-vatli-11-dao-dong-dieu-hoa-cong-huong');
    expect(fuzzyPhys.route).toBe('/learn?lesson=cur-vatli-11-dao-dong-dieu-hoa-cong-huong');

    const fuzzyCs = resolveRoadmapTaskLink({
      action_type: 'lesson',
      lesson_id: 'non-existent-slug',
      subject_id: 'tin_hoc',
      subject: 'Tin học',
      topic: 'Thuật toán đồ thị BFS DFS',
      title: 'Luyện đồ thị',
      route: '/learn',
    });
    expect(fuzzyCs.matchedLesson?.id).toBe('cur-tinhoc-12-do-thi-bfs-dfs-dijkstra');
    expect(fuzzyCs.route).toBe('/learn?lesson=cur-tinhoc-12-do-thi-bfs-dfs-dijkstra');

    // 3. Exam and Mistake review actions route directly to /exams and /mistakes
    const examLink = resolveRoadmapTaskLink({
      action_type: 'exam',
      lesson_id: null,
      subject_id: 'toan',
      subject: 'Toán học',
      topic: 'Đề tổng hợp',
      title: 'Luyện đề Toán 12',
      route: '/exams',
    });
    expect(examLink.route).toBe('/exams');
    expect(examLink.matchedLesson).toBeNull();

    const mistakeLink = resolveRoadmapTaskLink({
      action_type: 'mistake_review',
      lesson_id: null,
      subject_id: 'hoa_hoc',
      subject: 'Hóa học',
      topic: 'Ester',
      title: 'Ôn sổ tay câu sai',
      route: '/mistakes',
    });
    expect(mistakeLink.route).toBe('/mistakes');
    expect(mistakeLink.matchedLesson).toBeNull();
  });

  it('verifies every lesson_id referenced by backend-rs/src/routes/career.rs exists in ALL_CURRICULUM_LESSONS', () => {
    const backendSrc = fs.readFileSync(
      path.resolve(REPO_ROOT, 'backend-rs', 'src', 'routes', 'career.rs'),
      'utf-8'
    );
    const matches = [...backendSrc.matchAll(/lesson_id:\s*"(cur-[a-z0-9-]+)"/g)].map((m) => m[1]);
    expect(matches.length).toBeGreaterThanOrEqual(20);

    const curriculumIdSet = new Set(ALL_CURRICULUM_LESSONS.map((l) => l.id));
    for (const id of matches) {
      expect(
        curriculumIdSet.has(id),
        `Backend career.rs references lesson_id "${id}" which does not exist in ALL_CURRICULUM_LESSONS`
      ).toBe(true);
    }
  });
});

describe('Wave 4 Track 4A — Zero-Mock Empty State & UI/Routing Hygiene', () => {
  it('enforces zero-mock empty state for brand-new accounts and updates cleanly when real data arrives', () => {
    const empty = makeEmptyProfile();
    expect(isZeroMockEmptyState(empty)).toBe(true);
    expect(hasRealCompetencyData(empty)).toBe(false);
    expect(empty.exam_block_recommendations).toEqual([]);
    expect(empty.career_group_recommendations).toEqual([]);

    // RIASEC completed only -> exits brand-new empty onboarding, still no fake competency chart
    const riasecOnly: CareerProfileResponse = {
      ...empty,
      readiness: {
        ...empty.readiness,
        has_riasec: true,
        has_sufficient_data: true,
      },
      riasec: {
        scores: { R: 75, I: 100, A: 50, S: 25, E: 25, C: 50 },
        holland_code: 'I-R-A',
        top_dimensions: ['I', 'R', 'A'],
        answers: makeAnswers({ R: 4, I: 5, A: 3, S: 2, E: 2, C: 3 }),
        updated_at: '2026-06-15T10:00:00Z',
      },
    };
    expect(isZeroMockEmptyState(riasecOnly)).toBe(false);
    expect(hasRealCompetencyData(riasecOnly)).toBe(false);

    // Real exam submitted -> competency chart unlocks
    const withExams: CareerProfileResponse = {
      ...riasecOnly,
      readiness: {
        ...riasecOnly.readiness,
        has_exam_data: true,
        full_profile_ready: true,
        exam_count: 2,
      },
      subject_competencies: [
        {
          subject_id: 'toan',
          subject: 'Toán học',
          avg_score_10: 8.6,
          competency_score: 86,
          exam_count: 2,
          completed_lessons: 1,
          in_progress_lessons: 0,
          active_mistakes: 0,
          avg_seconds_per_question: 42,
        },
      ],
    };
    expect(isZeroMockEmptyState(withExams)).toBe(false);
    expect(hasRealCompetencyData(withExams)).toBe(true);
  });

  it('wires /career in App, Layout, and routePrefetch with semantic tokens, zero .toLocaleString(, and zero jargon', () => {
    expect(ROUTE_PREFETCH_KEYS).toContain('/career');

    const appSrc = fs.readFileSync(path.resolve(SRC_DIR, 'App.tsx'), 'utf-8');
    expect(appSrc).toContain('CareerCompassPage');
    expect(appSrc).toContain('path="/career"');

    const layoutSrc = fs.readFileSync(path.resolve(SRC_DIR, 'components', 'Layout.tsx'), 'utf-8');
    expect(layoutSrc).toContain('/career');
    expect(layoutSrc).toContain('Định hướng nghề nghiệp');

    const pageSrc = fs.readFileSync(
      path.resolve(SRC_DIR, 'pages', 'CareerCompassPage.tsx'),
      'utf-8'
    );
    const runtimeOnly = pageSrc
      .split(/\r?\n/)
      .filter((line) => {
        const t = line.trim();
        return !t.startsWith('//') && !t.startsWith('*') && !t.startsWith('import ');
      })
      .join('\n');

    // Uses semantic tokens & formatNumber, NEVER .toLocaleString(, NEVER hardcoded dark backgrounds
    expect(pageSrc).toContain('formatNumber');
    expect(pageSrc).not.toContain('.toLocaleString(');
    expect(runtimeOnly).not.toMatch(/bg-slate-9|bg-\[#/);

    // Zero internal technical jargon in student-facing UI copy
    expect(runtimeOnly).not.toMatch(
      /\bMongoDB\b|\bL1 Cache\b|\bSWR\b|\bWASM\b|\bAPI\b|\bJWT\b|\bToken\b|gemini-2\.|gemini-3\./i
    );
  });
});
