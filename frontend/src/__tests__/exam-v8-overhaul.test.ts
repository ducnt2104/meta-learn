import { describe, expect, it } from 'vitest';
import {
  addPassageGroupToDraft,
  addSectionToDraft,
  assignQuestionToPassageGroup,
  assignQuestionToSection,
  createInitialExamDraft,
  hydrateDraftFromExam,
  mergeImportedIntoDraft,
  parseExplicitSectionsAndPassagesFromText,
  updateDraftConfig,
} from '@/lib/examDraftStore';
import type { Exam, Question } from '@/types';

function makeMcq(id: string, content: string, passageId: string | null = null): Question {
  return {
    id,
    content,
    options: ['Opt A', 'Opt B', 'Opt C', 'Opt D'],
    correct_index: 1,
    question_type: 'MCQ_SINGLE',
    section: 'PART_I',
    points_centi: 25,
    passage_id: passageId,
  };
}

describe('Exam v8 Overhaul — Unified ExamDraftStore & Passage Grouping', () => {
  it('preserves Step 1 exam settings when importing .docx/text in both append and replace modes', () => {
    let draft = createInitialExamDraft();
    // Teacher configures Step 1 settings BEFORE uploading file in Step 2
    draft = updateDraftConfig(draft, {
      title: 'Đề kiểm tra Giữa kỳ Tiếng Anh 12',
      subject: 'Tiếng Anh',
      durationMinutes: 60,
      shuffleQuestions: true,
      shuffleOptions: false,
      visibility: 'CLASS_ASSIGNED',
      accessPassword: 'secret-room-password',
      reviewPolicy: 'AFTER_DEADLINE',
      rankingCriteria: ['first_score', 'fastest_time'],
      antiCheat: {
        enabled: true,
        track_tab_switch: true,
        track_blur: true,
        require_fullscreen: true,
        block_copy_context: true,
        max_violations: 3,
        auto_submit_on_max: true,
        detect_devtools_shortcuts: true,
        show_watermark: true,
        enforce_single_session: true,
        grace_buffer_seconds: 20,
        strict_timer_reject_late: true,
      },
    });

    // Step 2: Import a file whose metadata tries to suggest different title/duration/shuffle settings
    const importedDraft = mergeImportedIntoDraft(
      draft,
      {
        metadata: {
          title: 'File Upload Auto Title (MUST NOT OVERWRITE)',
          subject: 'Toán học',
          duration_minutes: 90,
          shuffle_questions: false,
          shuffle_options: true,
          grade_level: '12', // empty in Step 1 -> allowed gentle backfill
        },
        sections: [
          {
            id: 'sec_1',
            title: 'Phần 1 — Đọc hiểu',
            description: '',
            order: 0,
            shuffle_items: true,
            question_ids: ['q1', 'q2'],
            passage_group_ids: ['p1'],
          },
        ],
        passage_groups: [
          {
            id: 'p1',
            section_id: 'sec_1',
            title: 'Bài đọc Cloze Test',
            passage_content: 'She goes to (1) ___ every (2) ___.',
            media_urls: [],
            shuffle_inner_questions: false,
            question_ids: ['q1', 'q2'],
          },
        ],
        questions: [makeMcq('q1', 'Blank (1)', 'p1'), makeMcq('q2', 'Blank (2)', 'p1')],
      },
      'append'
    );

    // Every Step 1 setting MUST remain 100% preserved!
    expect(importedDraft.config.title).toBe('Đề kiểm tra Giữa kỳ Tiếng Anh 12');
    expect(importedDraft.config.subject).toBe('Tiếng Anh');
    expect(importedDraft.config.durationMinutes).toBe(60);
    expect(importedDraft.config.shuffleQuestions).toBe(true);
    expect(importedDraft.config.shuffleOptions).toBe(false);
    expect(importedDraft.config.visibility).toBe('CLASS_ASSIGNED');
    expect(importedDraft.config.accessPassword).toBe('secret-room-password');
    expect(importedDraft.config.reviewPolicy).toBe('AFTER_DEADLINE');
    expect(importedDraft.config.rankingCriteria).toEqual(['first_score', 'fastest_time']);
    expect(importedDraft.config.antiCheat.require_fullscreen).toBe(true);
    expect(importedDraft.config.antiCheat.max_violations).toBe(3);
    expect(importedDraft.config.antiCheat.auto_submit_on_max).toBe(true);
    expect(importedDraft.config.antiCheat.strict_timer_reject_late).toBe(true);
    // Empty grade was gently filled
    expect(importedDraft.config.grade).toBe('12');

    expect(importedDraft.questions).toHaveLength(2);
    expect(importedDraft.sections).toHaveLength(1);
    expect(importedDraft.passageGroups).toHaveLength(1);
    expect(importedDraft.passageGroups[0].shuffle_inner_questions).toBe(false);
    expect(importedDraft.passages).toHaveLength(1);
    expect(importedDraft.passages[0].question_indices).toEqual([0, 1]);

    // Importing a second batch in APPEND mode avoids ID collisions & keeps all settings
    const appended = mergeImportedIntoDraft(
      importedDraft,
      {
        metadata: { title: 'Second Batch Title', duration_minutes: 15 },
        questions: [makeMcq('q1', 'New Q3 standalone')],
      },
      'append'
    );
    expect(appended.questions).toHaveLength(3);
    expect(appended.questions[2].id).not.toBe(appended.questions[0].id);
    expect(appended.config.durationMinutes).toBe(60);
    expect(appended.config.accessPassword).toBe('secret-room-password');

    // Importing in REPLACE mode replaces ONLY questions/sections/passages — Step 1 settings stay intact!
    const replaced = mergeImportedIntoDraft(
      appended,
      {
        metadata: { title: 'Replaced Title', duration_minutes: 20 },
        questions: [makeMcq('q_fresh', 'Fresh replaced question')],
      },
      'replace'
    );
    expect(replaced.questions).toHaveLength(1);
    expect(replaced.questions[0].id).toBe('q_fresh');
    expect(replaced.sections).toHaveLength(0);
    expect(replaced.passageGroups).toHaveLength(0);
    expect(replaced.config.title).toBe('Đề kiểm tra Giữa kỳ Tiếng Anh 12');
    expect(replaced.config.durationMinutes).toBe(60);
    expect(replaced.config.antiCheat.require_fullscreen).toBe(true);
  });

  it('parses [PHAN: ...] and [DOAN_VAN]...[/DOAN_VAN] markers with shuffle=true vs khoa_thu_tu', () => {
    const rawText = `
[PHAN: Phần 1 — Ngữ pháp]
Câu 1: Choose correct tense.
A. go
*B. goes
C. going
D. gone

[PHAN: Phần 2 — Đọc hiểu & Cloze]
[DOAN_VAN: Bài đọc 1 — Main Idea | shuffle=true]
Solar energy powers modern classrooms reliably.
[/DOAN_VAN]
Câu 2: What is the main idea?
*A. Solar classrooms
B. Rain
C. Cars
D. Trains
Câu 3: What does solar power?
*A. Classrooms
B. Boats
C. Planes
D. Bikes

[DOAN_VAN: Bài đọc 2 — Cloze Test | khoa_thu_tu]
Students need (1) ___ focus and (2) ___ practice.
[/DOAN_VAN]
Câu 4: Blank (1):
*A. deep
B. loud
C. tall
D. cold
Câu 5: Blank (2):
*A. daily
B. tiny
C. blue
D. wet
[/NHOM_CAU]

Câu 6: Standalone final question.
*A. Yes
B. No
C. Maybe
D. Never
`;

    const qs = [
      makeMcq('q1', 'Choose correct tense.'),
      makeMcq('q2', 'What is the main idea?'),
      makeMcq('q3', 'What does solar power?'),
      makeMcq('q4', 'Blank (1):'),
      makeMcq('q5', 'Blank (2):'),
      makeMcq('q6', 'Standalone final question.'),
    ];

    const parsed = parseExplicitSectionsAndPassagesFromText(rawText, qs);
    expect(parsed.sections).toHaveLength(2);
    expect(parsed.sections[0].title).toBe('Phần 1 — Ngữ pháp');
    expect(parsed.sections[0].question_ids).toEqual(['q1']);
    expect(parsed.sections[1].title).toBe('Phần 2 — Đọc hiểu & Cloze');
    expect(parsed.sections[1].question_ids).toEqual(['q2', 'q3', 'q4', 'q5', 'q6']);
    expect(parsed.sections[1].passage_group_ids).toEqual(['p1', 'p2']);

    expect(parsed.passageGroups).toHaveLength(2);
    expect(parsed.passageGroups[0].shuffle_inner_questions).toBe(true);
    expect(parsed.passageGroups[0].question_ids).toEqual(['q2', 'q3']);
    expect(parsed.passageGroups[0].passage_content).toContain('Solar energy');

    expect(parsed.passageGroups[1].shuffle_inner_questions).toBe(false);
    expect(parsed.passageGroups[1].question_ids).toEqual(['q4', 'q5']);

    // Question 6 after [/NHOM_CAU] stays standalone
    expect(parsed.questions[0].passage_id).toBeNull();
    expect(parsed.questions[1].passage_id).toBe('p1');
    expect(parsed.questions[2].passage_id).toBe('p1');
    expect(parsed.questions[3].passage_id).toBe('p2');
    expect(parsed.questions[4].passage_id).toBe('p2');
    expect(parsed.questions[5].passage_id).toBeNull();
  });

  it('supports manual section & passage group creation, question binding, and legacy Exam hydration', () => {
    let draft = createInitialExamDraft();
    draft = addSectionToDraft(draft, 'Phần Đọc hiểu', 'Đoạn văn tiếng Anh', true);
    const secId = draft.sections[0].id;
    const addedPg = addPassageGroupToDraft(draft, {
      title: 'Bài đọc Cloze',
      passageContent: 'Fill (1) ___ and (2) ___.',
      sectionId: secId,
      shuffleInnerQuestions: false,
    });
    draft = addedPg.state;
    const pgId = addedPg.passageGroup.id;

    draft = {
      ...draft,
      questions: [makeMcq('qa', 'Blank 1'), makeMcq('qb', 'Blank 2')],
    };
    draft = assignQuestionToSection(draft, 'qa', secId);
    draft = assignQuestionToSection(draft, 'qb', secId);
    draft = assignQuestionToPassageGroup(draft, 'qa', pgId);
    draft = assignQuestionToPassageGroup(draft, 'qb', pgId);

    expect(draft.sections[0].question_ids).toEqual(['qa', 'qb']);
    expect(draft.passageGroups[0].question_ids).toEqual(['qa', 'qb']);
    expect(draft.passages[0].question_indices).toEqual([0, 1]);
    expect(draft.questions[0].passage_id).toBe(pgId);

    // Legacy MongoDB exam (no sections / no passage_groups, only legacy passages) hydrates cleanly
    const legacyExam: Exam = {
      id: 'legacy-1',
      title: 'Đề cũ tương thích ngược',
      share_code: 'OLD12345',
      duration_minutes: 45,
      questions: [makeMcq('lq1', 'Câu 1', 'lp1')],
      passages: [{ id: 'lp1', title: 'Ngữ liệu cũ', content: 'Nội dung cũ', question_indices: [0] }],
    };
    const hydrated = hydrateDraftFromExam(legacyExam);
    expect(hydrated.config.title).toBe('Đề cũ tương thích ngược');
    expect(hydrated.passageGroups).toHaveLength(1);
    expect(hydrated.passageGroups[0].id).toBe('lp1');
    expect(hydrated.passageGroups[0].question_ids).toEqual(['lq1']);
    expect(hydrated.config.antiCheat.show_watermark).toBe(true);
    expect(hydrated.config.antiCheat.enforce_single_session).toBe(true);
  });
});
