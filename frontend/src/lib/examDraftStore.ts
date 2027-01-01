import { createId } from './id';
import type {
  AntiCheatConfigV8,
  Exam,
  ExamPassageGroup,
  ExamSectionDef,
  Question,
  ReadingPassage,
} from '@/types';
import type {
  ExamMode,
  ExamParseV2Metadata,
  ExamSection,
  LeaderboardConfig,
  RankingCriterion,
  ReviewPolicy,
  ScoringRule,
  SectionScoringConfig,
  SubExamConfig,
  Visibility,
} from '@/types/v2';
import {
  DEFAULT_ANTI_CHEAT,
  DEFAULT_LEADERBOARD_CONFIG,
  DEFAULT_RANKING_CRITERIA,
  DEFAULT_SCORING_RULE,
  DEFAULT_SECTION_SCORING_CONFIG,
  DEFAULT_SUB_EXAM_CONFIG,
  normalizeRankingCriteria,
  rankingCriteriaToLegacyPriority,
} from '@/types/v2';

export type ExamStudioStep = 1 | 2 | 3;

export type ImportMergeMode = 'append' | 'replace';

export interface ExamDraftConfig {
  title: string;
  subject: string;
  grade: string;
  organization: string;
  schoolYear: string;
  originalCode: string;
  description: string;
  customSlug: string;
  durationMinutes: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  shuffleTfItems: boolean;
  requireLogin: boolean;
  askClassName: boolean;
  maxAttempts: number;
  visibility: Visibility;
  examMode: ExamMode;
  reviewPolicy: ReviewPolicy;
  leaderboardConfig: LeaderboardConfig;
  rankingCriteria: RankingCriterion[];
  subExamConfig: SubExamConfig;
  accessPassword: string;
  availableFrom: string;
  availableTo: string;
  antiCheat: AntiCheatConfigV8;
  scoringRule: ScoringRule;
  sectionScoring: SectionScoringConfig;
  examThemeId: string;
  allowStudentTheme: boolean;
}

export interface ExamDraftState {
  config: ExamDraftConfig;
  sections: ExamSectionDef[];
  passageGroups: ExamPassageGroup[];
  passages: ReadingPassage[];
  questions: Question[];
  /** Tracks fields explicitly edited by the teacher in Step 1 so imports NEVER clobber them! */
  userEditedFields: Record<string, boolean>;
}

export interface ImportedExamPayload {
  metadata?: {
    title?: string | null;
    subject?: string | null;
    grade?: string | null;
    grade_level?: string | null;
    organization?: string | null;
    school_year?: string | null;
    original_code?: string | null;
    description?: string | null;
    duration_minutes?: number | null;
    shuffle_questions?: boolean | null;
    shuffle_options?: boolean | null;
    custom_slug?: string | null;
  };
  sections?: ExamSectionDef[];
  passage_groups?: ExamPassageGroup[];
  passages?: ReadingPassage[];
  questions: Question[];
}

export const DEFAULT_ANTI_CHEAT_V8: AntiCheatConfigV8 = {
  ...DEFAULT_ANTI_CHEAT,
  detect_devtools_shortcuts: true,
  show_watermark: true,
  enforce_single_session: true,
  grace_buffer_seconds: 15,
  strict_timer_reject_late: false,
};

export function createInitialExamDraft(initial?: Partial<ExamDraftConfig>): ExamDraftState {
  return {
    config: {
      title: '',
      subject: '',
      grade: '',
      organization: '',
      schoolYear: '',
      originalCode: '',
      description: '',
      customSlug: '',
      durationMinutes: 45,
      shuffleQuestions: true,
      shuffleOptions: true,
      shuffleTfItems: false,
      requireLogin: false,
      askClassName: true,
      maxAttempts: 0,
      visibility: 'LINK_ONLY',
      examMode: 'EXAM',
      reviewPolicy: 'IMMEDIATE_FULL',
      leaderboardConfig: { ...DEFAULT_LEADERBOARD_CONFIG },
      rankingCriteria: [...DEFAULT_RANKING_CRITERIA],
      subExamConfig: { ...DEFAULT_SUB_EXAM_CONFIG },
      accessPassword: '',
      availableFrom: '',
      availableTo: '',
      antiCheat: { ...DEFAULT_ANTI_CHEAT_V8 },
      scoringRule: { ...DEFAULT_SCORING_RULE },
      sectionScoring: { ...DEFAULT_SECTION_SCORING_CONFIG },
      examThemeId: 'exam_theme_default',
      allowStudentTheme: true,
      ...initial,
    },
    sections: [],
    passageGroups: [],
    passages: [],
    questions: [],
    userEditedFields: {},
  };
}

/**
 * Hydrates an `ExamDraftState` cleanly from an existing backend `Exam` document,
 * seamlessly supporting BOTH legacy flat exams and v8 multi-section / passage-grouped exams.
 */
export function hydrateDraftFromExam(exam: Exam): ExamDraftState {
  const base = createInitialExamDraft();
  const resolvedCriteria =
    Array.isArray(exam.ranking_criteria) && exam.ranking_criteria.length > 0
      ? normalizeRankingCriteria(exam.ranking_criteria)
      : Array.isArray(exam.leaderboard_config?.ranking_criteria) &&
          exam.leaderboard_config.ranking_criteria.length > 0
        ? normalizeRankingCriteria(exam.leaderboard_config.ranking_criteria)
        : [...DEFAULT_RANKING_CRITERIA];

  const subCfgRaw = exam.sub_exam_config as
    | (SubExamConfig & { sections?: ExamSectionDef[]; passage_groups?: ExamPassageGroup[] })
    | null
    | undefined;

  const passages = Array.isArray(exam.passages) ? exam.passages : [];
  const questions = Array.isArray(exam.questions) ? exam.questions : [];
  const sections: ExamSectionDef[] = Array.isArray(subCfgRaw?.sections)
    ? subCfgRaw.sections
    : [];
  const passageGroups: ExamPassageGroup[] =
    Array.isArray(subCfgRaw?.passage_groups) && subCfgRaw.passage_groups.length > 0
      ? subCfgRaw.passage_groups
      : passages.map((p) => ({
          id: p.id,
          section_id: null,
          title: p.title || 'Ngữ liệu đọc hiểu',
          passage_content: p.content,
          media_urls: p.media_urls || [],
          shuffle_inner_questions: false,
          question_ids: questions
            .filter((q) => q.passage_id === p.id)
            .map((q) => q.id),
        }));

  const rawAc = (exam.anti_cheat_config || {}) as Partial<AntiCheatConfigV8>;
  const sectionScoring = exam.section_scoring
    ? exam.section_scoring
    : exam.scoring_rule?.true_false_points_centi?.length === 5
      ? {
          ...DEFAULT_SECTION_SCORING_CONFIG,
          tf_tiers_milli: exam.scoring_rule.true_false_points_centi.map((c) =>
            Math.round(c * 10)
          ) as [number, number, number, number, number],
        }
      : { ...DEFAULT_SECTION_SCORING_CONFIG };

  return {
    config: {
      ...base.config,
      title: exam.title || '',
      subject: exam.subject || '',
      grade: exam.grade_level || exam.grade || '',
      organization: exam.organization || '',
      schoolYear: exam.school_year || '',
      originalCode: exam.original_code || '',
      description: exam.description || '',
      customSlug: exam.custom_slug || exam.share_code || '',
      durationMinutes: exam.duration_minutes ?? 45,
      shuffleQuestions: exam.shuffle_questions ?? true,
      shuffleOptions: exam.shuffle_options ?? true,
      shuffleTfItems: exam.shuffle_true_false_items ?? false,
      requireLogin: exam.require_login ?? false,
      askClassName: exam.ask_class_name ?? true,
      maxAttempts: exam.max_attempts ?? 0,
      visibility: exam.visibility || 'LINK_ONLY',
      examMode: exam.exam_mode || 'EXAM',
      reviewPolicy:
        exam.review_policy ||
        (exam.show_result_immediately === false ? 'SCORE_ONLY' : 'IMMEDIATE_FULL'),
      rankingCriteria: resolvedCriteria,
      leaderboardConfig: {
        enabled: exam.leaderboard_config?.enabled ?? exam.leaderboard_public ?? true,
        priority_order: rankingCriteriaToLegacyPriority(resolvedCriteria),
        tie_breaker:
          resolvedCriteria.includes('earliest_submit') &&
          !resolvedCriteria.includes('fastest_time')
            ? 'submitted_asc'
            : 'duration_asc',
        ranking_criteria: resolvedCriteria,
      },
      subExamConfig: subCfgRaw
        ? {
            ...DEFAULT_SUB_EXAM_CONFIG,
            ...subCfgRaw,
            group_counts: subCfgRaw.group_counts || [],
            fixed_question_ids: subCfgRaw.fixed_question_ids || [],
          }
        : { ...DEFAULT_SUB_EXAM_CONFIG },
      availableFrom: exam.available_from ? exam.available_from.slice(0, 16) : '',
      availableTo: exam.available_to ? exam.available_to.slice(0, 16) : '',
      antiCheat: { ...DEFAULT_ANTI_CHEAT_V8, ...rawAc },
      scoringRule: exam.scoring_rule || { ...DEFAULT_SCORING_RULE },
      sectionScoring,
      examThemeId: exam.exam_theme_id || 'exam_theme_default',
      allowStudentTheme: exam.allow_student_theme !== false,
    },
    sections,
    passageGroups,
    passages,
    questions,
    userEditedFields: {
      title: Boolean(exam.title),
      subject: Boolean(exam.subject),
      grade: Boolean(exam.grade_level || exam.grade),
      durationMinutes: true,
      shuffleQuestions: true,
      shuffleOptions: true,
      antiCheat: true,
      visibility: true,
      reviewPolicy: true,
      rankingCriteria: true,
      examMode: true,
    },
  };
}

/**
 * Updates Step 1 config fields and marks them as explicitly chosen by the teacher so that
 * subsequent `.docx` / PDF / text imports in Step 2 NEVER overwrite or reset them!
 */
export function updateDraftConfig(
  state: ExamDraftState,
  patch: Partial<ExamDraftConfig>
): ExamDraftState {
  const edited = { ...state.userEditedFields };
  for (const key of Object.keys(patch)) {
    edited[key] = true;
  }
  return {
    ...state,
    config: {
      ...state.config,
      ...patch,
    },
    userEditedFields: edited,
  };
}

/**
 * Keeps legacy `passages[]` 100% synchronized with `passageGroups[]` & `questions[]`.
 */
export function syncLegacyPassages(
  passageGroups: ExamPassageGroup[],
  questions: Question[]
): ReadingPassage[] {
  return passageGroups.map((pg) => {
    const qIndices: number[] = [];
    questions.forEach((q, idx) => {
      if (q.passage_id === pg.id || pg.question_ids.includes(q.id)) {
        qIndices.push(idx);
      }
    });
    return {
      id: pg.id,
      title: pg.title,
      content: pg.passage_content,
      media_urls: pg.media_urls || [],
      question_indices: qIndices,
    };
  });
}

/**
 * Imports questions, sections, and passage groups (from `.docx`, PDF, Excel, or pasted text)
 * directly into the open `ExamDraftState`:
 * - **STRICT SETTING PRESERVATION**: NEVER resets or overwrites already-configured Step 1 settings
 *   (`durationMinutes`, `shuffleQuestions`, `shuffleOptions`, `antiCheat`, `visibility`, `accessPassword`,
 *   `rankingCriteria`, `scoringRule`, `sectionScoring`, `examThemeId`, `reviewPolicy`, etc.)!
 * - Only gently backfills EMPTY metadata text fields (`title`, `subject`, `grade`, `organization`,
 *   `schoolYear`, `originalCode`, `description`) when the teacher hasn't typed them yet.
 * - Supports BOTH `append` (preserves existing questions/sections/passages with collision-free IDs)
 *   and `replace` (replaces ONLY content items while keeping 100% of Step 1 settings intact!).
 */
export function mergeImportedIntoDraft(
  state: ExamDraftState,
  imported: ImportedExamPayload,
  mode: ImportMergeMode = 'append',
  options?: { fillEmptyMetadata?: boolean }
): ExamDraftState {
  const fillMeta = options?.fillEmptyMetadata !== false;
  const meta = imported.metadata;
  const nextConfig: ExamDraftConfig = { ...state.config };

  if (fillMeta && meta) {
    if (!nextConfig.title.trim() && !state.userEditedFields.title && meta.title?.trim()) {
      nextConfig.title = meta.title.trim();
    }
    if (!nextConfig.subject.trim() && !state.userEditedFields.subject && meta.subject?.trim()) {
      nextConfig.subject = meta.subject.trim();
    }
    const importedGrade = meta.grade_level || meta.grade;
    if (!nextConfig.grade.trim() && !state.userEditedFields.grade && importedGrade?.trim()) {
      nextConfig.grade = importedGrade.trim();
    }
    if (
      !nextConfig.organization.trim() &&
      !state.userEditedFields.organization &&
      meta.organization?.trim()
    ) {
      nextConfig.organization = meta.organization.trim();
    }
    if (
      !nextConfig.schoolYear.trim() &&
      !state.userEditedFields.schoolYear &&
      meta.school_year?.trim()
    ) {
      nextConfig.schoolYear = meta.school_year.trim();
    }
    if (
      !nextConfig.originalCode.trim() &&
      !state.userEditedFields.originalCode &&
      meta.original_code?.trim()
    ) {
      nextConfig.originalCode = meta.original_code.trim();
    }
    if (
      !nextConfig.description.trim() &&
      !state.userEditedFields.description &&
      meta.description?.trim()
    ) {
      nextConfig.description = meta.description.trim();
    }
    // NEVER overwrite durationMinutes, shuffleQuestions, shuffleOptions, antiCheat, visibility,
    // accessPassword, rankingCriteria, reviewPolicy, or examMode when the user has touched Step 1!
    if (
      !state.userEditedFields.durationMinutes &&
      state.questions.length === 0 &&
      typeof meta.duration_minutes === 'number' &&
      meta.duration_minutes >= 0 &&
      nextConfig.durationMinutes === 45
    ) {
      nextConfig.durationMinutes = Math.min(600, meta.duration_minutes);
    }
  }

  const existingQIds = new Set(mode === 'append' ? state.questions.map((q) => q.id) : []);
  const existingPgIds = new Set(mode === 'append' ? state.passageGroups.map((p) => p.id) : []);
  const existingSecIds = new Set(mode === 'append' ? state.sections.map((s) => s.id) : []);

  const qIdMap = new Map<string, string>();
  const pgIdMap = new Map<string, string>();
  const secIdMap = new Map<string, string>();

  // 1. Normalize passage groups (prefer explicit `passage_groups`, else build from `passages`)
  const rawPassageGroups: ExamPassageGroup[] =
    Array.isArray(imported.passage_groups) && imported.passage_groups.length > 0
      ? imported.passage_groups
      : (imported.passages || []).map((p) => ({
          id: p.id || createId('pg'),
          section_id: null,
          title: p.title || 'Ngữ liệu đọc hiểu',
          passage_content: p.content || '',
          media_urls: p.media_urls || [],
          shuffle_inner_questions: false,
          question_ids: (p.question_indices || [])
            .map((qi) => imported.questions[qi]?.id)
            .filter((qid): qid is string => Boolean(qid)),
        }));

  const normalizedIncomingSections: ExamSectionDef[] = (imported.sections || []).map((s, idx) => {
    const rawId = s.id || `sec_${idx + 1}`;
    const finalId = existingSecIds.has(rawId) ? createId('sec') : rawId;
    secIdMap.set(rawId, finalId);
    existingSecIds.add(finalId);
    return {
      ...s,
      id: finalId,
      title: s.title || `Phần ${idx + 1}`,
      description: s.description || '',
      order: idx,
      shuffle_items: s.shuffle_items !== false,
      question_ids: [...(s.question_ids || [])],
      passage_group_ids: [...(s.passage_group_ids || [])],
    };
  });

  const normalizedIncomingPgs: ExamPassageGroup[] = rawPassageGroups.map((pg, idx) => {
    const rawId = pg.id || `p${idx + 1}`;
    const finalId = existingPgIds.has(rawId) ? createId('pg') : rawId;
    pgIdMap.set(rawId, finalId);
    existingPgIds.add(finalId);
    return {
      ...pg,
      id: finalId,
      section_id: pg.section_id ? secIdMap.get(pg.section_id) ?? pg.section_id : null,
      title: pg.title || `Đoạn đọc hiểu ${idx + 1}`,
      passage_content: pg.passage_content || '',
      media_urls: [...(pg.media_urls || [])],
      shuffle_inner_questions: Boolean(pg.shuffle_inner_questions),
      question_ids: [...(pg.question_ids || [])],
    };
  });

  const normalizedIncomingQuestions: Question[] = (imported.questions || []).map((q) => {
    const rawId = q.id || createId('q');
    const finalId = existingQIds.has(rawId) ? createId('q') : rawId;
    qIdMap.set(rawId, finalId);
    existingQIds.add(finalId);
    const remappedPid = q.passage_id ? pgIdMap.get(q.passage_id) ?? q.passage_id : null;
    return {
      ...q,
      id: finalId,
      passage_id: remappedPid,
      question_type: q.question_type || 'MCQ_SINGLE',
      section: q.section || 'PART_I',
      points_centi: q.points_centi ?? 25,
    };
  });

  // Remap question_ids & passage_group_ids inside sections and passage groups
  for (const pg of normalizedIncomingPgs) {
    const mappedIds = pg.question_ids.map((id) => qIdMap.get(id) ?? id);
    const linkedFromQuestions = normalizedIncomingQuestions
      .filter((q) => q.passage_id === pg.id)
      .map((q) => q.id);
    const mergedIds = Array.from(new Set([...mappedIds, ...linkedFromQuestions]));
    pg.question_ids = mergedIds;
    // Ensure every question listed in pg.question_ids also carries `passage_id = pg.id`
    for (const q of normalizedIncomingQuestions) {
      if (mergedIds.includes(q.id) && !q.passage_id) {
        q.passage_id = pg.id;
      }
    }
  }

  for (const sec of normalizedIncomingSections) {
    sec.question_ids = sec.question_ids.map((id) => qIdMap.get(id) ?? id);
    sec.passage_group_ids = sec.passage_group_ids.map((id) => pgIdMap.get(id) ?? id);
  }

  const nextQuestions =
    mode === 'append'
      ? [...state.questions, ...normalizedIncomingQuestions]
      : normalizedIncomingQuestions;
  const nextPassageGroups =
    mode === 'append'
      ? [...state.passageGroups, ...normalizedIncomingPgs]
      : normalizedIncomingPgs;
  const nextSections = (
    mode === 'append'
      ? [...state.sections, ...normalizedIncomingSections]
      : normalizedIncomingSections
  ).map((s, i) => ({ ...s, order: i }));

  const nextPassages = syncLegacyPassages(nextPassageGroups, nextQuestions);

  return {
    config: nextConfig,
    sections: nextSections,
    passageGroups: nextPassageGroups,
    passages: nextPassages,
    questions: nextQuestions,
    userEditedFields: state.userEditedFields,
  };
}

/**
 * Adds a new custom Exam Section (`[PHAN: ...]`) directly inside Step 2.
 */
export function addSectionToDraft(
  state: ExamDraftState,
  title: string,
  description = '',
  shuffleItems = true,
  part?: ExamSection | null
): ExamDraftState {
  const sec: ExamSectionDef = {
    id: createId('sec'),
    title: title.trim() || `Phần ${state.sections.length + 1}`,
    description: description.trim(),
    order: state.sections.length,
    shuffle_items: shuffleItems,
    part: part ?? null,
    question_ids: [],
    passage_group_ids: [],
  };
  return {
    ...state,
    sections: [...state.sections, sec],
  };
}

/**
 * Adds a new Reading / Cloze Passage Group (`[DOAN_VAN]...[/DOAN_VAN]`) directly inside Step 2.
 */
export function addPassageGroupToDraft(
  state: ExamDraftState,
  input: {
    title: string;
    passageContent: string;
    sectionId?: string | null;
    shuffleInnerQuestions?: boolean;
    mediaUrls?: string[];
  }
): { state: ExamDraftState; passageGroup: ExamPassageGroup } {
  const pg: ExamPassageGroup = {
    id: createId('pg'),
    section_id: input.sectionId ?? null,
    title: input.title.trim() || `Bài đọc ${state.passageGroups.length + 1}`,
    passage_content: input.passageContent,
    media_urls: input.mediaUrls || [],
    shuffle_inner_questions: Boolean(input.shuffleInnerQuestions),
    question_ids: [],
  };
  const nextPassageGroups = [...state.passageGroups, pg];
  const nextSections = state.sections.map((s) =>
    s.id === pg.section_id
      ? { ...s, passage_group_ids: Array.from(new Set([...s.passage_group_ids, pg.id])) }
      : s
  );
  return {
    passageGroup: pg,
    state: {
      ...state,
      sections: nextSections,
      passageGroups: nextPassageGroups,
      passages: syncLegacyPassages(nextPassageGroups, state.questions),
    },
  };
}

/**
 * Assigns (or unassigns) a question to a passage group, keeping `passage_id`, `passageGroups`,
 * and legacy `passages` 100% consistent.
 */
export function assignQuestionToPassageGroup(
  state: ExamDraftState,
  questionId: string,
  passageGroupId: string | null
): ExamDraftState {
  const nextQuestions = state.questions.map((q) =>
    q.id === questionId ? { ...q, passage_id: passageGroupId } : q
  );
  const nextPassageGroups = state.passageGroups.map((pg) => {
    const without = pg.question_ids.filter((id) => id !== questionId);
    if (pg.id === passageGroupId) {
      return { ...pg, question_ids: [...without, questionId] };
    }
    return { ...pg, question_ids: without };
  });
  return {
    ...state,
    questions: nextQuestions,
    passageGroups: nextPassageGroups,
    passages: syncLegacyPassages(nextPassageGroups, nextQuestions),
  };
}

/**
 * Assigns (or unassigns) a question to a custom section.
 */
export function assignQuestionToSection(
  state: ExamDraftState,
  questionId: string,
  sectionId: string | null
): ExamDraftState {
  const nextSections = state.sections.map((s) => {
    const without = s.question_ids.filter((id) => id !== questionId);
    if (s.id === sectionId) {
      return { ...s, question_ids: [...without, questionId] };
    }
    return { ...s, question_ids: without };
  });
  return {
    ...state,
    sections: nextSections,
  };
}

/**
 * Parses explicit `[PHAN: ...]` and `[DOAN_VAN]...[/DOAN_VAN]` (including `khoa_thu_tu` / `shuffle=false`
 * / `shuffle=true`) markers out of plain text so client-side local ingest matches the Rust backend parser.
 */
export function parseExplicitSectionsAndPassagesFromText(
  rawText: string,
  questions: Question[]
): {
  sections: ExamSectionDef[];
  passageGroups: ExamPassageGroup[];
  questions: Question[];
} {
  const lines = (rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const rePhan = /^\s*\[\s*(?:PHAN|PHẦN)\s*:\s*([^\]]+)\]\s*(.*)$/i;
  const rePassageOpen = /^\s*\[\s*(?:DOAN_VAN|ĐOẠN_VĂN|DOAN\s+VAN|ĐOẠN\s+VĂN)(?:\s*[:\-]\s*|\s+)?([^\]]*)\]\s*(.*)$/i;
  const rePassageClose = /^\s*\[\/(?:DOAN_VAN|ĐOẠN_VĂN|DOAN\s+VAN|ĐOẠN\s+VĂN|PASSAGE)\]\s*$/i;
  const reGroupEnd = /^\s*(?:\[\/(?:NHOM_CAU|NHÓM_CÂU|NHOM\s+CAU)\]|\[CAU_DON_LE\])\s*$/i;
  const reQHead = /^\s*(?:Câu|Cau|Question|Bài|Bai)\s*(\d{1,3})\s*[:.)\-]/i;

  const sections: ExamSectionDef[] = [];
  const passageGroups: ExamPassageGroup[] = [];
  const qIdxToSec = new Map<number, string>();
  const qIdxToPg = new Map<number, string>();

  let curSecId: string | null = null;
  let curPgId: string | null = null;
  let inPassageBody = false;
  let curPgLines: string[] = [];
  let qCounter = 0;

  const flushPgBody = () => {
    if (!curPgId) return;
    const pg = passageGroups.find((p) => p.id === curPgId);
    if (pg && curPgLines.length > 0 && !pg.passage_content) {
      pg.passage_content = curPgLines.join('\n').trim();
    }
    curPgLines = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (rePassageClose.test(trimmed)) {
      inPassageBody = false;
      flushPgBody();
      continue;
    }
    if (inPassageBody) {
      if (trimmed) curPgLines.push(trimmed);
      continue;
    }
    if (reGroupEnd.test(trimmed)) {
      curPgId = null;
      continue;
    }
    const phanM = trimmed.match(rePhan);
    if (phanM) {
      curPgId = null;
      const inside = phanM[1] || '';
      let shuffleItems = true;
      const titleParts: string[] = [];
      for (const seg of inside.split('|')) {
        const s = seg.trim();
        const low = s.toLowerCase();
        if (
          low.includes('khoa_thu_tu') ||
          low.includes('khóa thứ tự') ||
          low.includes('shuffle=false') ||
          low.includes('tron=false')
        ) {
          shuffleItems = false;
        } else if (low.includes('shuffle=true') || low.includes('tron=true')) {
          shuffleItems = true;
        } else if (s) {
          titleParts.push(s);
        }
      }
      const secId = `sec_${sections.length + 1}`;
      sections.push({
        id: secId,
        title: titleParts.join(' — ') || `Phần ${sections.length + 1}`,
        description: '',
        order: sections.length,
        shuffle_items: shuffleItems,
        part: null,
        question_ids: [],
        passage_group_ids: [],
      });
      curSecId = secId;
      continue;
    }

    const pgM = !trimmed.startsWith('[/') ? trimmed.match(rePassageOpen) : null;
    if (pgM) {
      const attrs = pgM[1] || '';
      const trailing = (pgM[2] || '').trim();
      let shuffleInner = false;
      const titleParts: string[] = [];
      for (const seg of attrs.split('|')) {
        const s = seg.trim();
        const low = s.toLowerCase();
        if (
          low.includes('khoa_thu_tu') ||
          low.includes('khóa thứ tự') ||
          low.includes('shuffle=false') ||
          low.includes('tron=false') ||
          low === 'cloze'
        ) {
          shuffleInner = false;
        } else if (low.includes('shuffle=true') || low.includes('tron=true')) {
          shuffleInner = true;
        } else if (s) {
          titleParts.push(s);
        }
      }
      const pgId = `p${passageGroups.length + 1}`;
      passageGroups.push({
        id: pgId,
        section_id: curSecId,
        title: titleParts.join(' — ') || `Đoạn đọc hiểu ${passageGroups.length + 1}`,
        passage_content: '',
        media_urls: [],
        shuffle_inner_questions: shuffleInner,
        question_ids: [],
      });
      if (curSecId) {
        const sec = sections.find((s) => s.id === curSecId);
        if (sec && !sec.passage_group_ids.includes(pgId)) {
          sec.passage_group_ids.push(pgId);
        }
      }
      curPgId = pgId;
      curPgLines = trailing ? [trailing] : [];
      inPassageBody = true;
      continue;
    }

    if (reQHead.test(trimmed)) {
      if (curSecId) qIdxToSec.set(qCounter, curSecId);
      if (curPgId) qIdxToPg.set(qCounter, curPgId);
      qCounter += 1;
    }
  }
  flushPgBody();

  if (sections.length === 0 && passageGroups.length === 0) {
    return { sections: [], passageGroups: [], questions };
  }

  const nextQuestions = questions.map((q, idx) => {
    const pgId = qIdxToPg.get(idx) ?? q.passage_id ?? null;
    const secId = qIdxToSec.get(idx);
    if (secId) {
      const sec = sections.find((s) => s.id === secId);
      if (sec && !sec.question_ids.includes(q.id)) {
        sec.question_ids.push(q.id);
      }
    }
    if (pgId) {
      const pg = passageGroups.find((p) => p.id === pgId);
      if (pg && !pg.question_ids.includes(q.id)) {
        pg.question_ids.push(q.id);
      }
    }
    return pgId ? { ...q, passage_id: pgId } : q;
  });

  return { sections, passageGroups, questions: nextQuestions };
}
