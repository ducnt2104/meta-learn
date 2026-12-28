import { HOA_HOC_LESSONS } from './hoaHoc';
import { NGU_VAN_LESSONS } from './nguVan';
import { SINH_HOC_LESSONS } from './sinhHoc';
import { TIENG_ANH_LESSONS } from './tiengAnh';
import { TIN_HOC_LESSONS } from './tinHoc';
import { TOAN_LESSONS } from './toan';
import { VAT_LI_LESSONS } from './vatLi';
import type {
  CurriculumChapterNode,
  CurriculumGradeNode,
  CurriculumLesson,
  CurriculumSubjectId,
  CurriculumSubjectMeta,
  CurriculumSubjectTreeNode,
  LessonLevel,
} from './types';

export * from './types';

export const CURRICULUM_SUBJECTS: readonly CurriculumSubjectMeta[] = [
  {
    id: 'toan',
    label: 'Toán học',
    shortLabel: 'Toán',
    description: 'Đại số, Giải tích, Hình học không gian Oxyz và Xác suất – Thống kê GDPT 2018.',
    accentColor: '#4F46E5',
    grades: [9, 10, 11, 12],
  },
  {
    id: 'vat_li',
    label: 'Vật lí',
    shortLabel: 'Lí',
    description: 'Cơ học, Dao động – Sóng, Điện học – RLC, Nhiệt động lực học và Vật lí hạt nhân.',
    accentColor: '#0284C7',
    grades: [9, 10, 11, 12],
  },
  {
    id: 'hoa_hoc',
    label: 'Hóa học',
    shortLabel: 'Hóa',
    description: 'Cấu tạo nguyên tử VSEPR, Tốc độ – Cân bằng, pH – Chuẩn độ, Điện hóa và Hữu cơ 12.',
    accentColor: '#059669',
    grades: [9, 10, 11, 12],
  },
  {
    id: 'sinh_hoc',
    label: 'Sinh học',
    shortLabel: 'Sinh',
    description: 'Tế bào nhân thực, Phân bào, Cơ chế phân tử ADN – Protein và Di truyền học quần thể.',
    accentColor: '#16A34A',
    grades: [10, 12],
  },
  {
    id: 'tin_hoc',
    label: 'Tin học',
    shortLabel: 'Tin',
    description: 'Hệ nhị phân – Cổng logic – Kiến trúc CPU, Tìm kiếm, Sắp xếp, Quy hoạch động và Đồ thị.',
    accentColor: '#7C3AED',
    grades: [10, 11, 12],
  },
  {
    id: 'tieng_anh',
    label: 'Tiếng Anh',
    shortLabel: 'Anh',
    description: '12 thì, Câu điều kiện – Đảo ngữ, Bị động – Mệnh đề quan hệ, IPA & Đọc hiểu học thuật.',
    accentColor: '#EA580C',
    grades: [9, 10, 11, 12],
  },
  {
    id: 'ngu_van',
    label: 'Ngữ văn',
    shortLabel: 'Văn',
    description: 'Biện pháp tu từ – Thơ hiện đại, Nghệ thuật tự sự truyện ngắn, NLXH 4 bước & NLVH so sánh.',
    accentColor: '#DB2777',
    grades: [9, 10, 11, 12],
  },
] as const;

const SUBJECT_META_MAP = new Map<CurriculumSubjectId, CurriculumSubjectMeta>(
  CURRICULUM_SUBJECTS.map((s) => [s.id, s])
);

export const ALL_CURRICULUM_LESSONS: readonly CurriculumLesson[] = [
  ...TOAN_LESSONS,
  ...VAT_LI_LESSONS,
  ...HOA_HOC_LESSONS,
  ...SINH_HOC_LESSONS,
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
export function getCurriculumSubjectMeta(subject: CurriculumSubjectId): CurriculumSubjectMeta | undefined {
  return SUBJECT_META_MAP.get(subject);
}

/**
 * Build the hierarchical Curriculum Roadmap Tree: Subject -> Grade -> Chapter -> Lessons.
 */
export function getCurriculumTree(): CurriculumSubjectTreeNode[] {
  return CURRICULUM_SUBJECTS.map((subjectMeta) => {
    const lessons = getLessonsBySubject(subjectMeta.id);
    const gradeMap = new Map<number, CurriculumLesson[]>();

    for (const lesson of lessons) {
      const bucket = gradeMap.get(lesson.grade) ?? [];
      bucket.push(lesson);
      gradeMap.set(lesson.grade, bucket);
    }

    const grades: CurriculumGradeNode[] = [...gradeMap.entries()]
      .sort(([gA], [gB]) => gA - gB)
      .map(([grade, gradeLessons]) => {
        const chapterMap = new Map<string, { order: number; items: CurriculumLesson[] }>();
        for (const lesson of gradeLessons) {
          const existing = chapterMap.get(lesson.chapter);
          if (existing) {
            existing.items.push(lesson);
          } else {
            chapterMap.set(lesson.chapter, { order: lesson.chapterOrder, items: [lesson] });
          }
        }

        const chapters: CurriculumChapterNode[] = [...chapterMap.entries()]
          .sort(([, a], [, b]) => a.order - b.order)
          .map(([chapter, data]) => ({
            chapter,
            chapterOrder: data.order,
            lessons: [...data.items].sort((a, b) => a.lessonOrder - b.lessonOrder),
          }));

        return {
          grade,
          educationLevel: grade <= 9 ? 'THCS' : 'THPT',
          chapters,
        };
      });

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
  grade?: number | 'THCS' | 'THPT' | 'all';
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
  TIN_HOC_LESSONS,
  TIENG_ANH_LESSONS,
  NGU_VAN_LESSONS,
};
