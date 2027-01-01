/**
 * MetaLearn AI — Interactive GDPT 2018 Curriculum Schema (Grades 6–12, 8 Subjects).
 *
 * Every lesson follows the 6-Step Pedagogical Architecture:
 *   1. Warmup (real-world hook & 30s intuition)
 *   2. Core Knowledge Sections (with all 4 pedagogical callout types & tables)
 *   3. Embedded 2D/3D Labs & Domain Interactive Widgets
 *   4. Progressive Worked Examples (co_ban + van_dung)
 *   5. Interactive Checkpoints (single_choice, true_false_4, short_answer, matching) & Active Recall Flashcards
 *   6. Key Takeaways & Practice Exam / Related Labs Links
 */

export type CurriculumSubjectId =
  | 'toan'
  | 'vat_li'
  | 'hoa_hoc'
  | 'sinh_hoc'
  | 'cong_nghe'
  | 'tin_hoc'
  | 'tieng_anh'
  | 'ngu_van';

export type CurriculumGrade = 6 | 7 | 8 | 9 | 10 | 11 | 12;
export type EducationLevel = 'THCS' | 'THPT';
export type LessonLevel = 'co_ban' | 'nang_cao' | 'luyen_thi';
export type LessonCompletionStatus = 'not_started' | 'in_progress' | 'completed' | 'mastered';

export type LearnWorkspaceMode = 'theory' | 'examples' | 'practice' | 'mistakes';

export interface PedagogicalCallout {
  kind: 'formula' | 'intuition' | 'trap' | 'tip';
  title: string;
  content: string; // Hỗ trợ chuẩn KaTeX $...$ và $$...$$
  copyableFormula?: string; // Nếu kind === 'formula'
}

export type LessonEmbeddedWidget =
  | { kind: 'function_plotter'; title: string; defaultExpr: string; note: string }
  | {
      kind: 'chem_balancer';
      title: string;
      reactants: string[];
      products: string[];
      solution: number[];
      explanation: string;
    }
  | {
      kind: 'algo_tracer';
      title: string;
      algorithm: 'binary_search' | 'bubble_sort' | 'bfs' | 'dp_fib';
      initialData: number[];
      target?: number;
    }
  | { kind: 'concept_matcher'; title: string; pairs: Array<{ left: string; right: string }> }
  | { kind: 'sequence_order'; title: string; prompt: string; correctOrder: string[] }
  | {
      kind: 'cloze_fill';
      title: string;
      template: string;
      blanks: Array<{ id: string; answer: string; hint: string }>;
    };

export interface LessonSectionBlock {
  id: string;
  heading: string;
  body: string;
  callouts?: PedagogicalCallout[];
  comparisonTable?: { headers: string[]; rows: string[][] };
  embeddedLabId?: string; // Liên kết trực tiếp ID mô phỏng trong labs-catalog
  embeddedWidget?: LessonEmbeddedWidget;
}

export interface WorkedExample {
  id: string;
  level: 'co_ban' | 'van_dung';
  title: string;
  problem: string;
  steps: Array<{ title: string; hint: string; detail: string }>;
  finalAnswer: string;
}

export type CheckpointQuestion =
  | {
      id: string;
      kind: 'single_choice';
      question: string;
      options: string[];
      answerIndex: number;
      optionExplanations: string[]; // Giải thích vì sao từng đáp án đúng/sai
    }
  | {
      id: string;
      kind: 'true_false_4';
      question: string;
      statements: Array<{ label: string; text: string; isTrue: boolean; explanation: string }>;
    }
  | {
      id: string;
      kind: 'short_answer';
      question: string;
      acceptedAnswers: string[];
      unit?: string;
      explanation: string;
    }
  | {
      id: string;
      kind: 'matching';
      question: string;
      pairs: Array<{ left: string; right: string }>;
      explanation: string;
    };

export interface ActiveRecallCard {
  id: string;
  front: string;
  back: string;
  tag?: string;
}

export interface CurriculumLesson {
  id: string; // e.g. "cur-toan-12-khao-sat-ham-so"
  subject: CurriculumSubjectId;
  subjectLabel: string;
  grade: CurriculumGrade; // 6, 7, 8, 9 (THCS) | 10, 11, 12 (THPT)
  educationLevel: EducationLevel;
  chapter: string;
  chapterOrder: number;
  lessonOrder: number;
  title: string;
  subtitle: string;
  level: LessonLevel;
  estimatedMinutes: number;
  tags: string[];
  prerequisites?: string[];
  // Bước 1: Khởi động & Bản chất thực tế
  warmup: { hookQuestion: string; realWorldContext: string; quickTakeaway: string };
  // Bước 2 & 3: Kiến thức cốt lõi + Callouts + Mô phỏng 2D/3D / Widget nhúng
  sections: LessonSectionBlock[];
  // Bước 4: >= 2 Ví dụ mẫu giải từng bước
  workedExamples: WorkedExample[];
  // Bước 5: 3-5 Trạm kiểm tra tương tác + Flashcard
  checkpoints: CheckpointQuestion[];
  flashcards: ActiveRecallCard[];
  // Bước 6: Tổng kết & liên kết luyện thi
  keyTakeaways: string[];
  practiceExamTopic: string;
  relatedLabIds: string[];
}

export interface CurriculumSubjectMeta {
  id: CurriculumSubjectId;
  label: string;
  shortLabel: string;
  icon: string;
  description: string;
  accentColor: string;
  grades: CurriculumGrade[];
}

export interface CurriculumChapterNode {
  chapter: string;
  chapterOrder: number;
  lessons: CurriculumLesson[];
}

export interface CurriculumGradeNode {
  grade: CurriculumGrade;
  educationLevel: EducationLevel;
  chapters: CurriculumChapterNode[];
}

export interface CurriculumSubjectTreeNode {
  subject: CurriculumSubjectMeta;
  totalLessons: number;
  grades: CurriculumGradeNode[];
}

export interface CurriculumGradeSubjectNode {
  subject: CurriculumSubjectMeta;
  totalLessons: number;
  chapters: CurriculumChapterNode[];
}

export interface CurriculumLevelGradeNode {
  grade: CurriculumGrade;
  educationLevel: EducationLevel;
  totalLessons: number;
  subjects: CurriculumGradeSubjectNode[];
}

export interface CurriculumLevelTreeNode {
  educationLevel: EducationLevel;
  label: string;
  shortLabel: string;
  totalLessons: number;
  grades: CurriculumLevelGradeNode[];
}
