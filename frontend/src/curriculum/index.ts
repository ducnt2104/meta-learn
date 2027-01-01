import { CONG_NGHE_LESSONS } from './congNghe';
import { HOA_HOC_LESSONS } from './hoaHoc';
import { NGU_VAN_LESSONS } from './nguVan';
import { SINH_HOC_LESSONS } from './sinhHoc';
import { TIENG_ANH_LESSONS } from './tiengAnh';
import { TIN_HOC_LESSONS } from './tinHoc';
import { TOAN_LESSONS } from './toan';
import { VAT_LI_LESSONS } from './vatLi';
import type {
  CurriculumChapterNode,
  CurriculumGrade,
  CurriculumGradeNode,
  CurriculumGradeSubjectNode,
  CurriculumLesson,
  CurriculumLevelGradeNode,
  CurriculumLevelTreeNode,
  CurriculumSubjectId,
  CurriculumSubjectMeta,
  CurriculumSubjectTreeNode,
  EducationLevel,
  LessonLevel,
} from './types';

export * from './types';

export const ALL_CURRICULUM_GRADES: readonly CurriculumGrade[] = [6, 7, 8, 9, 10, 11, 12] as const;

export const EDUCATION_LEVEL_META: Record<
  EducationLevel,
  {
    educationLevel: EducationLevel;
    label: string;
    shortLabel: string;
    grades: readonly CurriculumGrade[];
  }
> = {
  THCS: {
    educationLevel: 'THCS',
    label: 'Trung học cơ sở (Lớp 6–9)',
    shortLabel: 'THCS (Lớp 6–9)',
    grades: [6, 7, 8, 9],
  },
  THPT: {
    educationLevel: 'THPT',
    label: 'Trung học phổ thông (Lớp 10–12)',
    shortLabel: 'THPT (Lớp 10–12)',
    grades: [10, 11, 12],
  },
};

export const CURRICULUM_SUBJECTS: readonly CurriculumSubjectMeta[] = [
  {
    id: 'toan',
    label: 'Toán học',
    shortLabel: 'Toán',
    icon: 'calculator',
    description: 'Đại số, Giải tích, Hình học không gian Oxyz và Xác suất – Thống kê GDPT 2018.',
    accentColor: '#4F46E5',
    grades: [9, 10, 11, 12],
  },
  {
    id: 'vat_li',
    label: 'Vật lí',
    shortLabel: 'Lí',
    icon: 'atom',
    description: 'Lực – Năng lượng, Quang – Âm – Từ THCS đến Dao động – Sóng, Điện RLC, Nhiệt và Hạt nhân THPT.',
    accentColor: '#0284C7',
    grades: [6, 7, 8, 9, 10, 11, 12],
  },
  {
    id: 'hoa_hoc',
    label: 'Hóa học',
    shortLabel: 'Hóa',
    icon: 'flask',
    description: 'Từ Chất – Nguyên tử – Acid/Base THCS đến Bảng tuần hoàn, Cân bằng, Điện hóa và Hữu cơ 12.',
    accentColor: '#059669',
    grades: [6, 7, 8, 9, 10, 11, 12],
  },
  {
    id: 'sinh_hoc',
    label: 'Sinh học',
    shortLabel: 'Sinh',
    icon: 'dna',
    description: 'Tế bào nhân thực, Phân bào, Cơ chế phân tử ADN – Protein và Di truyền học quần thể.',
    accentColor: '#16A34A',
    grades: [10, 12],
  },
  {
    id: 'cong_nghe',
    label: 'Công nghệ',
    shortLabel: 'Công nghệ',
    icon: 'wrench',
    description: 'Nhà ở thông minh, Nông – Lâm – Thủy sản, Vẽ kĩ thuật, Cơ khí, An toàn điện, Cảm biến & Thiết kế.',
    accentColor: '#0D9488',
    grades: [6, 7, 8, 9],
  },
  {
    id: 'tin_hoc',
    label: 'Tin học',
    shortLabel: 'Tin',
    icon: 'cpu',
    description: 'Python cơ bản, Nhập môn AI & Prompt Engineering, Hệ nhị phân, Cấu trúc dữ liệu, Quy hoạch động và Đồ thị.',
    accentColor: '#7C3AED',
    grades: [8, 9, 10, 11, 12],
  },
  {
    id: 'tieng_anh',
    label: 'Tiếng Anh',
    shortLabel: 'Anh',
    icon: 'languages',
    description: '12 thì, Câu điều kiện – Đảo ngữ, Bị động – Mệnh đề quan hệ, IPA & Đọc hiểu học thuật.',
    accentColor: '#EA580C',
    grades: [9, 10, 11, 12],
  },
  {
    id: 'ngu_van',
    label: 'Ngữ văn',
    shortLabel: 'Văn',
    icon: 'book-open',
    description: 'Biện pháp tu từ – Thơ hiện đại, Nghệ thuật tự sự truyện ngắn, NLXH 4 bước & NLVH so sánh.',
    accentColor: '#DB2777',
    grades: [9, 10, 11, 12],
  },
] as const;

const SUBJECT_META_MAP = new Map<CurriculumSubjectId, CurriculumSubjectMeta>(
  CURRICULUM_SUBJECTS.map((s) => [s.id, s])
);

const SUBJECT_ORDER_MAP = new Map<CurriculumSubjectId, number>(
  CURRICULUM_SUBJECTS.map((s, idx) => [s.id, idx])
);

export const ALL_CURRICULUM_LESSONS: readonly CurriculumLesson[] = [
  ...TOAN_LESSONS,
  ...VAT_LI_LESSONS,
  ...HOA_HOC_LESSONS,
  ...SINH_HOC_LESSONS,
  ...CONG_NGHE_LESSONS,
  ...TIN_HOC_LESSONS,
  ...TIENG_ANH_LESSONS,
  ...NGU_VAN_LESSONS,
];

const LESSON_BY_ID = new Map<string, CurriculumLesson>(
  ALL_CURRICULUM_LESSONS.map((lesson) => [lesson.id, lesson])
);

const LESSONS_BY_SUBJECT = new Map<CurriculumSubjectId, CurriculumLesson[]>();
for (const subject of CURRICULUM_SUBJECTS) {
  LESSONS_BY_SUBJECT.set(
    subject.id,
    ALL_CURRICULUM_LESSONS.filter((l) => l.subject === subject.id).sort((a, b) => {
      if (a.grade !== b.grade) return a.grade - b.grade;
      if (a.chapterOrder !== b.chapterOrder) return a.chapterOrder - b.chapterOrder;
      return a.lessonOrder - b.lessonOrder;
    })
  );
}

/**
 * Retrieve a single interactive curriculum lesson by its unique ID.
 */
export function getLessonById(id: string): CurriculumLesson | undefined {
  return LESSON_BY_ID.get(id);
}

/**
 * Retrieve all curriculum lessons for a given subject, ordered by grade -> chapter -> lesson.
 */
export function getLessonsBySubject(subject: CurriculumSubjectId): CurriculumLesson[] {
  return [...(LESSONS_BY_SUBJECT.get(subject) ?? [])];
}

/**
 * Get subject metadata by ID.
 */
export function getCurriculumSubjectMeta(
  subject: CurriculumSubjectId
): CurriculumSubjectMeta | undefined {
  return SUBJECT_META_MAP.get(subject);
}

function groupLessonsIntoChapters(lessons: readonly CurriculumLesson[]): CurriculumChapterNode[] {
  const chapterMap = new Map<string, { order: number; items: CurriculumLesson[] }>();
  for (const lesson of lessons) {
    const existing = chapterMap.get(lesson.chapter);
    if (existing) {
      existing.items.push(lesson);
    } else {
      chapterMap.set(lesson.chapter, { order: lesson.chapterOrder, items: [lesson] });
    }
  }

  return [...chapterMap.entries()]
    .sort(([nameA, a], [nameB, b]) => a.order - b.order || nameA.localeCompare(nameB, 'vi'))
    .map(([chapter, data]) => ({
      chapter,
      chapterOrder: data.order,
      lessons: [...data.items].sort(
        (a, b) => a.lessonOrder - b.lessonOrder || a.title.localeCompare(b.title, 'vi')
      ),
    }));
}

/**
 * Build the hierarchical Curriculum Tree from any lesson subset:
 * Level (THCS G6–9 / THPT G10–12) -> Grade (6..12) -> Subject -> Chapter -> Lessons.
 */
export function getCurriculumTreeForLessons(
  lessons: readonly CurriculumLesson[]
): CurriculumLevelTreeNode[] {
  const levels: EducationLevel[] = ['THCS', 'THPT'];
  const result: CurriculumLevelTreeNode[] = [];

  for (const level of levels) {
    const meta = EDUCATION_LEVEL_META[level];
    const levelLessons = lessons.filter((l) =>
      level === 'THCS' ? l.grade <= 9 : l.grade >= 10
    );
    if (levelLessons.length === 0) continue;

    const grades: CurriculumLevelGradeNode[] = [];
    for (const grade of meta.grades) {
      const gradeLessons = levelLessons.filter((l) => l.grade === grade);
      if (gradeLessons.length === 0) continue;

      const bySubject = new Map<CurriculumSubjectId, CurriculumLesson[]>();
      for (const lesson of gradeLessons) {
        const bucket = bySubject.get(lesson.subject) ?? [];
        bucket.push(lesson);
        bySubject.set(lesson.subject, bucket);
      }

      const subjects: CurriculumGradeSubjectNode[] = [...bySubject.entries()]
        .sort(
          ([subA], [subB]) =>
            (SUBJECT_ORDER_MAP.get(subA) ?? 99) - (SUBJECT_ORDER_MAP.get(subB) ?? 99)
        )
        .map(([subjectId, subjectLessons]) => {
          const subjectMeta = SUBJECT_META_MAP.get(subjectId) ?? {
            id: subjectId,
            label: subjectLessons[0]?.subjectLabel || subjectId,
            shortLabel: subjectLessons[0]?.subjectLabel || subjectId,
            icon: 'book-open',
            description: '',
            accentColor: '#4F46E5',
            grades: [grade],
          };
          return {
            subject: subjectMeta,
            totalLessons: subjectLessons.length,
            chapters: groupLessonsIntoChapters(subjectLessons),
          };
        });

      grades.push({
        grade,
        educationLevel: level,
        totalLessons: gradeLessons.length,
        subjects,
      });
    }

    if (grades.length > 0) {
      result.push({
        educationLevel: level,
        label: meta.label,
        shortLabel: meta.shortLabel,
        totalLessons: levelLessons.length,
        grades,
      });
    }
  }

  return result;
}

/**
 * Build the canonical hierarchical Curriculum Knowledge Tree:
 * Level (THCS G6–9 / THPT G10–12) -> Grade (6..12) -> Subject -> Chapter -> Lessons.
 */
export function getCurriculumTree(): CurriculumLevelTreeNode[] {
  return getCurriculumTreeForLessons(ALL_CURRICULUM_LESSONS);
}

/**
 * Build a Subject-first Curriculum Roadmap Tree: Subject -> Grade -> Chapter -> Lessons.
 */
export function getCurriculumSubjectTree(): CurriculumSubjectTreeNode[] {
  return CURRICULUM_SUBJECTS.map((subjectMeta) => {
    const lessons = getLessonsBySubject(subjectMeta.id);
    const gradeMap = new Map<CurriculumGrade, CurriculumLesson[]>();

    for (const lesson of lessons) {
      const bucket = gradeMap.get(lesson.grade) ?? [];
      bucket.push(lesson);
      gradeMap.set(lesson.grade, bucket);
    }

    const grades: CurriculumGradeNode[] = [...gradeMap.entries()]
      .sort(([gA], [gB]) => gA - gB)
      .map(([grade, gradeLessons]) => ({
        grade,
        educationLevel: grade <= 9 ? 'THCS' : 'THPT',
        chapters: groupLessonsIntoChapters(gradeLessons),
      }));

    return {
      subject: subjectMeta,
      totalLessons: lessons.length,
      grades,
    };
  });
}

/**
 * Normalize Vietnamese text for diacritic-insensitive search ("đạo hàm" -> "dao ham").
 */
export function normalizeVietnameseText(input: string): string {
  return input
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface CurriculumSearchFilters {
  subject?: CurriculumSubjectId | 'all';
  grade?: CurriculumGrade | EducationLevel | 'all' | number;
  level?: LessonLevel | 'all';
  withEmbeddedLabOnly?: boolean;
}

/**
 * Vietnamese diacritic-insensitive search across lesson titles, subtitles, chapters, tags, and headings.
 */
export function searchCurriculumLessons(
  query: string,
  filters: CurriculumSearchFilters = {}
): CurriculumLesson[] {
  const normQuery = normalizeVietnameseText(query);
  const queryTokens = normQuery ? normQuery.split(' ') : [];

  return ALL_CURRICULUM_LESSONS.filter((lesson) => {
    if (filters.subject && filters.subject !== 'all' && lesson.subject !== filters.subject) {
      return false;
    }
    if (filters.grade && filters.grade !== 'all') {
      if (filters.grade === 'THCS' && lesson.educationLevel !== 'THCS') return false;
      if (filters.grade === 'THPT' && lesson.educationLevel !== 'THPT') return false;
      if (typeof filters.grade === 'number' && lesson.grade !== filters.grade) return false;
    }
    if (filters.level && filters.level !== 'all' && lesson.level !== filters.level) {
      return false;
    }
    if (
      filters.withEmbeddedLabOnly &&
      !lesson.sections.some((sec) => Boolean(sec.embeddedLabId))
    ) {
      return false;
    }

    if (queryTokens.length === 0) return true;

    const haystack = normalizeVietnameseText(
      [
        lesson.title,
        lesson.subtitle,
        lesson.chapter,
        lesson.subjectLabel,
        `lop ${lesson.grade}`,
        lesson.educationLevel,
        ...lesson.tags,
        ...lesson.sections.map((s) => s.heading),
      ].join(' ')
    );

    return queryTokens.every((token) => haystack.includes(token));
  });
}

export {
  TOAN_LESSONS,
  VAT_LI_LESSONS,
  HOA_HOC_LESSONS,
  SINH_HOC_LESSONS,
  CONG_NGHE_LESSONS,
  TIN_HOC_LESSONS,
  TIENG_ANH_LESSONS,
  NGU_VAN_LESSONS,
};
