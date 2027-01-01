import katex from 'katex';
import { describe, expect, it } from 'vitest';
import {
  ALL_CURRICULUM_LESSONS,
  CURRICULUM_SUBJECTS,
  getCurriculumSubjectTree,
  getCurriculumTree,
  getLessonById,
  getLessonsBySubject,
  normalizeVietnameseText,
  searchCurriculumLessons,
} from '@/curriculum';
import type {
  CurriculumLesson,
  CurriculumSubjectId,
  PedagogicalCallout,
} from '@/curriculum/types';
import { loadAllLabsCatalog } from '@/labs-catalog/manifest';

// =========================================================================
// HELPERS: KaTeX Extraction, Brace Check, Stoichiometry Parser, Copy Walker
// =========================================================================

interface ExtractedString {
  path: string;
  text: string;
}

function collectLessonStrings(lesson: CurriculumLesson): ExtractedString[] {
  const out: ExtractedString[] = [];
  const push = (path: string, text?: string) => {
    if (typeof text === 'string' && text.length > 0) {
      out.push({ path: `${lesson.id}.${path}`, text });
    }
  };

  push('title', lesson.title);
  push('subtitle', lesson.subtitle);
  push('chapter', lesson.chapter);
  push('warmup.hookQuestion', lesson.warmup.hookQuestion);
  push('warmup.realWorldContext', lesson.warmup.realWorldContext);
  push('warmup.quickTakeaway', lesson.warmup.quickTakeaway);

  lesson.sections.forEach((sec, si) => {
    push(`sections[${si}].heading`, sec.heading);
    push(`sections[${si}].body`, sec.body);
    sec.callouts?.forEach((c, ci) => {
      push(`sections[${si}].callouts[${ci}].title`, c.title);
      push(`sections[${si}].callouts[${ci}].content`, c.content);
    });
    sec.comparisonTable?.headers.forEach((h, hi) => {
      push(`sections[${si}].table.headers[${hi}]`, h);
    });
    sec.comparisonTable?.rows.forEach((row, ri) => {
      row.forEach((cell, ci) => {
        push(`sections[${si}].table.rows[${ri}][${ci}]`, cell);
      });
    });
    if (sec.embeddedWidget) {
      const w = sec.embeddedWidget;
      push(`sections[${si}].widget.title`, w.title);
      if (w.kind === 'function_plotter') {
        push(`sections[${si}].widget.note`, w.note);
      } else if (w.kind === 'chem_balancer') {
        push(`sections[${si}].widget.explanation`, w.explanation);
      } else if (w.kind === 'concept_matcher') {
        w.pairs.forEach((p, pi) => {
          push(`sections[${si}].widget.pairs[${pi}].left`, p.left);
          push(`sections[${si}].widget.pairs[${pi}].right`, p.right);
        });
      } else if (w.kind === 'sequence_order') {
        push(`sections[${si}].widget.prompt`, w.prompt);
        w.correctOrder.forEach((step, idx) => {
          push(`sections[${si}].widget.correctOrder[${idx}]`, step);
        });
      } else if (w.kind === 'cloze_fill') {
        push(`sections[${si}].widget.template`, w.template);
        w.blanks.forEach((b, bi) => {
          push(`sections[${si}].widget.blanks[${bi}].hint`, b.hint);
        });
      }
    }
  });

  lesson.workedExamples.forEach((ex, ei) => {
    push(`workedExamples[${ei}].title`, ex.title);
    push(`workedExamples[${ei}].problem`, ex.problem);
    ex.steps.forEach((st, sti) => {
      push(`workedExamples[${ei}].steps[${sti}].title`, st.title);
      push(`workedExamples[${ei}].steps[${sti}].hint`, st.hint);
      push(`workedExamples[${ei}].steps[${sti}].detail`, st.detail);
    });
    push(`workedExamples[${ei}].finalAnswer`, ex.finalAnswer);
  });

  lesson.checkpoints.forEach((cp, ci) => {
    push(`checkpoints[${ci}].question`, cp.question);
    if (cp.kind === 'single_choice') {
      cp.options.forEach((opt, oi) => push(`checkpoints[${ci}].options[${oi}]`, opt));
      cp.optionExplanations.forEach((exp, ei) =>
        push(`checkpoints[${ci}].optionExplanations[${ei}]`, exp)
      );
    } else if (cp.kind === 'true_false_4') {
      cp.statements.forEach((st, si) => {
        push(`checkpoints[${ci}].statements[${si}].text`, st.text);
        push(`checkpoints[${ci}].statements[${si}].explanation`, st.explanation);
      });
    } else if (cp.kind === 'short_answer') {
      push(`checkpoints[${ci}].explanation`, cp.explanation);
    } else if (cp.kind === 'matching') {
      cp.pairs.forEach((p, pi) => {
        push(`checkpoints[${ci}].pairs[${pi}].left`, p.left);
        push(`checkpoints[${ci}].pairs[${pi}].right`, p.right);
      });
      push(`checkpoints[${ci}].explanation`, cp.explanation);
    }
  });

  lesson.flashcards.forEach((fc, fi) => {
    push(`flashcards[${fi}].front`, fc.front);
    push(`flashcards[${fi}].back`, fc.back);
  });

  lesson.keyTakeaways.forEach((kt, ki) => {
    push(`keyTakeaways[${ki}]`, kt);
  });

  return out;
}

function hasBalancedBraces(latex: string): boolean {
  let depth = 0;
  for (let i = 0; i < latex.length; i += 1) {
    const ch = latex[i];
    if (ch === '\\') {
      i += 1; // skip escaped brace like \{ or \}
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

/**
 * Extracts all $$...$$ and $...$ math segments and confirms no orphan/unbalanced `$` remains.
 */
function extractAndValidateMathBlocks(
  text: string,
  sourcePath: string
): Array<{ expr: string; displayMode: boolean }> {
  const blocks: Array<{ expr: string; displayMode: boolean }> = [];
  const mathRegex = /\$\$([\s\S]+?)\$\$|\$(?!\s)([^$\n]+?)(?<!\s)\$/g;

  let stripped = '';
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = mathRegex.exec(text)) !== null) {
    stripped += text.slice(lastIndex, match.index);
    if (match[1] !== undefined) {
      blocks.push({ expr: match[1], displayMode: true });
    } else if (match[2] !== undefined) {
      blocks.push({ expr: match[2], displayMode: false });
    }
    lastIndex = match.index + match[0].length;
  }
  stripped += text.slice(lastIndex);

  // After removing all valid $$...$$ and $...$, there must be ZERO stray `$` characters
  expect(
    stripped.includes('$'),
    `Unbalanced or orphan "$" delimiter in ${sourcePath}:\n${text}`
  ).toBe(false);

  return blocks;
}

/**
 * Parses a standard chemical formula (supporting parentheses and repeated elements,
 * e.g. "H2SO4", "Ca(OH)2", "CH3COOC2H5", "CuSO4") into an element -> atom count map.
 */
function parseChemicalFormula(rawFormula: string): Record<string, number> {
  // Strip optional KaTeX wrapper if present
  const formula = rawFormula
    .replace(/^\$+/, '')
    .replace(/\$+$/, '')
    .replace(/\\text\{([^}]+)\}/g, '$1')
    .replace(/[_{}\s]/g, '');

  const stack: Array<Record<string, number>> = [{}];
  let i = 0;

  while (i < formula.length) {
    const ch = formula[i];
    if (ch === '(' || ch === '[') {
      stack.push({});
      i += 1;
    } else if (ch === ')' || ch === ']') {
      i += 1;
      let numStr = '';
      while (i < formula.length && /\d/.test(formula[i])) {
        numStr += formula[i];
        i += 1;
      }
      const mult = numStr ? Number(numStr) : 1;
      const top = stack.pop();
      if (!top || stack.length === 0) {
        throw new Error(`Unbalanced parentheses in formula "${rawFormula}"`);
      }
      const target = stack[stack.length - 1];
      for (const [el, cnt] of Object.entries(top)) {
        target[el] = (target[el] ?? 0) + cnt * mult;
      }
    } else if (/[A-Z]/.test(ch)) {
      let el = ch;
      i += 1;
      while (i < formula.length && /[a-z]/.test(formula[i])) {
        el += formula[i];
        i += 1;
      }
      let numStr = '';
      while (i < formula.length && /\d/.test(formula[i])) {
        numStr += formula[i];
        i += 1;
      }
      const cnt = numStr ? Number(numStr) : 1;
      const target = stack[stack.length - 1];
      target[el] = (target[el] ?? 0) + cnt;
    } else {
      throw new Error(`Unexpected character "${ch}" in chemical formula "${rawFormula}"`);
    }
  }

  if (stack.length !== 1) {
    throw new Error(`Unclosed parenthesis in chemical formula "${rawFormula}"`);
  }
  return stack[0];
}

function sumSideAtoms(formulas: string[], coeffs: number[]): Record<string, number> {
  const totals: Record<string, number> = {};
  formulas.forEach((f, idx) => {
    const c = coeffs[idx];
    const counts = parseChemicalFormula(f);
    for (const [el, cnt] of Object.entries(counts)) {
      totals[el] = (totals[el] ?? 0) + cnt * c;
    }
  });
  return totals;
}

const FORBIDDEN_INTERNAL_JARGON_RE =
  /\b(MongoDB|WASM|WebGL|IndexedDB|JWT|Render|Canvas|API|P50|P95|localStorage|JSON|Axum|TypeScript)\b/i;

const FORBIDDEN_STUB_RE = /\b(TODO|FIXME|PLACEHOLDER|LOREM IPSUM)\b/i;

// Built from fragments so this test file itself never triggers repo-wide legacy-branding grep.
const FORBIDDEN_LEGACY_BRANDING_RE = new RegExp(
  [
    'edu' + 'matter',
    'edu' + 'chem',
    'edu' + 'phys',
    'edu' + 'tech',
    'edu' + 'oj',
    'chem' + 'study',
    'phys' + 'study',
    'tech' + 'study',
    'oj' + 'study',
    'ducnt' + '2104',
  ].join('|'),
  'i'
);

// =========================================================================
// AUTOMATED CONTENT, KATEX, STOICHIOMETRY & LABS AUDIT SUITE
// =========================================================================

describe('GDPT 2018 Interactive Curriculum & 2D/3D Labs Automated Auditor', () => {
  it('covers all 8 core subjects (incl. cong_nghe), grades 6..12, 100 total lessons, and both Level/Subject tree + search APIs', () => {
    expect(CURRICULUM_SUBJECTS).toHaveLength(8);
    expect(CURRICULUM_SUBJECTS.map((s) => s.id)).toContain('cong_nghe');
    expect(ALL_CURRICULUM_LESSONS).toHaveLength(100);

    const minPerSubject: Record<CurriculumSubjectId, number> = {
      toan: 7,
      vat_li: 21,
      hoa_hoc: 33,
      sinh_hoc: 4,
      cong_nghe: 15,
      tin_hoc: 12,
      tieng_anh: 4,
      ngu_van: 4,
    };

    for (const [subj, minCount] of Object.entries(minPerSubject) as Array<
      [CurriculumSubjectId, number]
    >) {
      const lessons = getLessonsBySubject(subj);
      expect(
        lessons.length,
        `Subject ${subj} must have >= ${minCount} lessons`
      ).toBeGreaterThanOrEqual(minCount);
      for (const l of lessons) {
        expect(getLessonById(l.id)).toBeDefined();
      }
    }

    // All grades 6..12 are covered
    const coveredGrades = [...new Set(ALL_CURRICULUM_LESSONS.map((l) => l.grade))].sort(
      (a, b) => a - b
    );
    expect(coveredGrades).toEqual([6, 7, 8, 9, 10, 11, 12]);

    // Canonical Level-first tree: Level (THCS/THPT) -> Grade (6..12) -> Subject -> Chapter -> Lessons
    const levelTree = getCurriculumTree();
    expect(levelTree.map((n) => n.educationLevel)).toEqual(['THCS', 'THPT']);
    expect(levelTree[0].grades.map((g) => g.grade)).toEqual([6, 7, 8, 9]);
    expect(levelTree[1].grades.map((g) => g.grade)).toEqual([10, 11, 12]);

    let totalInLevelTree = 0;
    for (const levelNode of levelTree) {
      let levelSum = 0;
      expect(levelNode.grades.length).toBeGreaterThanOrEqual(1);
      for (const gradeNode of levelNode.grades) {
        let gradeSum = 0;
        expect(gradeNode.educationLevel).toBe(levelNode.educationLevel);
        expect(gradeNode.subjects.length).toBeGreaterThanOrEqual(1);
        for (const subjNode of gradeNode.subjects) {
          let subjSum = 0;
          expect(subjNode.chapters.length).toBeGreaterThanOrEqual(1);
          for (const chapNode of subjNode.chapters) {
            expect(chapNode.lessons.length).toBeGreaterThanOrEqual(1);
            subjSum += chapNode.lessons.length;
          }
          expect(subjNode.totalLessons).toBe(subjSum);
          gradeSum += subjSum;
        }
        expect(gradeNode.totalLessons).toBe(gradeSum);
        levelSum += gradeSum;
      }
      expect(levelNode.totalLessons).toBe(levelSum);
      totalInLevelTree += levelSum;
    }
    expect(totalInLevelTree).toBe(ALL_CURRICULUM_LESSONS.length);

    // Subject-first roadmap tree: Subject (8) -> Grade -> Chapter -> Lessons
    const subjectTree = getCurriculumSubjectTree();
    expect(subjectTree).toHaveLength(8);
    const totalInSubjectTree = subjectTree.reduce((sum, s) => sum + s.totalLessons, 0);
    expect(totalInSubjectTree).toBe(ALL_CURRICULUM_LESSONS.length);

    for (const subjNode of subjectTree) {
      expect(subjNode.grades.length).toBeGreaterThanOrEqual(1);
      for (const gradeNode of subjNode.grades) {
        expect(gradeNode.chapters.length).toBeGreaterThanOrEqual(1);
        for (const chapNode of gradeNode.chapters) {
          expect(chapNode.lessons.length).toBeGreaterThanOrEqual(1);
        }
      }
    }

    // Diacritic-insensitive Vietnamese search (core + Wave 2 THCS/THPT/Công nghệ/AI/Python)
    expect(normalizeVietnameseText('Đạo hàm & Khảo sát cực trị')).toBe('dao ham khao sat cuc tri');
    expect(searchCurriculumLessons('dao ham').length).toBeGreaterThanOrEqual(1);
    expect(searchCurriculumLessons('can bang ph').length).toBeGreaterThanOrEqual(1);
    expect(searchCurriculumLessons('dijkstra').length).toBeGreaterThanOrEqual(1);
    expect(searchCurriculumLessons('cau dieu kien').length).toBeGreaterThanOrEqual(1);
    expect(searchCurriculumLessons('an du').length).toBeGreaterThanOrEqual(1);
    expect(searchCurriculumLessons('hardy weinberg').length).toBeGreaterThanOrEqual(1);
    expect(searchCurriculumLessons('cong huong co').length).toBeGreaterThanOrEqual(1);
    expect(searchCurriculumLessons('nha o thong minh').length).toBeGreaterThanOrEqual(1);
    expect(searchCurriculumLessons('prompt engineering').length).toBeGreaterThanOrEqual(1);
    expect(searchCurriculumLessons('enthalpy').length).toBeGreaterThanOrEqual(1);
    expect(searchCurriculumLessons('', { subject: 'cong_nghe' })).toHaveLength(15);
    expect(searchCurriculumLessons('', { grade: 'THCS' }).every((l) => l.grade <= 9)).toBe(true);
    expect(searchCurriculumLessons('', { grade: 'THPT' }).every((l) => l.grade >= 10)).toBe(true);
  });

  it('enforces the 6-Step Pedagogical Architecture, unique IDs, varied checkpoints, and interactive elements on EVERY lesson', () => {
    const seenLessonIds = new Set<string>();
    const allLessonIdSet = new Set(ALL_CURRICULUM_LESSONS.map((l) => l.id));
    const corpusCalloutKinds = new Set<PedagogicalCallout['kind']>();
    const singleChoiceAnswerDist: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };

    for (const lesson of ALL_CURRICULUM_LESSONS) {
      expect(seenLessonIds.has(lesson.id), `Duplicate lesson ID: ${lesson.id}`).toBe(false);
      seenLessonIds.add(lesson.id);

      expect(lesson.grade).toBeGreaterThanOrEqual(6);
      expect(lesson.grade).toBeLessThanOrEqual(12);
      expect(lesson.educationLevel).toBe(lesson.grade <= 9 ? 'THCS' : 'THPT');
      expect(lesson.estimatedMinutes).toBeGreaterThanOrEqual(10);
      expect(lesson.tags.length).toBeGreaterThanOrEqual(3);

      // Prerequisites check
      lesson.prerequisites?.forEach((preId) => {
        expect(allLessonIdSet.has(preId), `${lesson.id} unknown prerequisite ${preId}`).toBe(true);
      });

      // Step 1: Warmup
      expect(lesson.warmup.hookQuestion.trim().length).toBeGreaterThanOrEqual(20);
      expect(lesson.warmup.realWorldContext.trim().length).toBeGreaterThanOrEqual(40);
      expect(lesson.warmup.quickTakeaway.trim().length).toBeGreaterThanOrEqual(25);

      // Step 2 & 3: Sections (>= 2) + pedagogical callouts (>= 1) + embedded lab or widget (>= 1)
      expect(lesson.sections.length, `${lesson.id} needs >= 2 sections`).toBeGreaterThanOrEqual(2);
      const sectionIds = new Set<string>();
      const calloutKindsSeen = new Set<PedagogicalCallout['kind']>();
      let embeddedLabCount = 0;
      let embeddedWidgetCount = 0;

      for (const sec of lesson.sections) {
        expect(sectionIds.has(sec.id), `${lesson.id} duplicate section id ${sec.id}`).toBe(false);
        sectionIds.add(sec.id);
        expect(sec.heading.trim().length).toBeGreaterThanOrEqual(8);
        expect(sec.body.trim().length).toBeGreaterThanOrEqual(60);

        sec.callouts?.forEach((c) => {
          calloutKindsSeen.add(c.kind);
          corpusCalloutKinds.add(c.kind);
          expect(c.title.trim().length).toBeGreaterThanOrEqual(6);
          expect(c.content.trim().length).toBeGreaterThanOrEqual(20);
        });

        if (sec.comparisonTable) {
          expect(sec.comparisonTable.headers.length).toBeGreaterThanOrEqual(2);
          expect(sec.comparisonTable.rows.length).toBeGreaterThanOrEqual(2);
          for (const row of sec.comparisonTable.rows) {
            expect(row.length, `${lesson.id}.${sec.id} table row column mismatch`).toBe(
              sec.comparisonTable.headers.length
            );
          }
        }

        if (sec.embeddedLabId) embeddedLabCount += 1;
        if (sec.embeddedWidget) embeddedWidgetCount += 1;
      }

      expect(
        calloutKindsSeen.size,
        `${lesson.id} must include >= 1 pedagogical callout`
      ).toBeGreaterThanOrEqual(1);
      expect(
        embeddedLabCount + embeddedWidgetCount,
        `${lesson.id} must embed >= 1 interactive lab or widget`
      ).toBeGreaterThanOrEqual(1);

      // Step 4: Worked Examples (>= 2: at least one co_ban and one van_dung, >= 2 steps each)
      expect(
        lesson.workedExamples.length,
        `${lesson.id} needs >= 2 workedExamples`
      ).toBeGreaterThanOrEqual(2);
      const exIds = new Set<string>();
      const exLevels = new Set(lesson.workedExamples.map((e) => e.level));
      expect(exLevels.has('co_ban'), `${lesson.id} missing co_ban worked example`).toBe(true);
      expect(exLevels.has('van_dung'), `${lesson.id} missing van_dung worked example`).toBe(true);

      for (const ex of lesson.workedExamples) {
        expect(exIds.has(ex.id), `${lesson.id} duplicate workedExample id ${ex.id}`).toBe(false);
        exIds.add(ex.id);
        expect(ex.problem.trim().length).toBeGreaterThanOrEqual(20);
        expect(ex.steps.length, `${lesson.id}.${ex.id} needs >= 2 steps`).toBeGreaterThanOrEqual(2);
        for (const st of ex.steps) {
          expect(st.title.trim().length).toBeGreaterThanOrEqual(6);
          expect(st.hint.trim().length).toBeGreaterThanOrEqual(8);
          expect(st.detail.trim().length).toBeGreaterThanOrEqual(12);
        }
        expect(ex.finalAnswer.trim().length).toBeGreaterThanOrEqual(4);
      }

      // Step 5: Checkpoints (3-5) & Flashcards (>= 4)
      expect(lesson.checkpoints.length, `${lesson.id} checkpoints count`).toBeGreaterThanOrEqual(3);
      expect(lesson.checkpoints.length, `${lesson.id} checkpoints count`).toBeLessThanOrEqual(5);

      const cpIds = new Set<string>();
      for (const cp of lesson.checkpoints) {
        expect(cpIds.has(cp.id), `${lesson.id} duplicate checkpoint id ${cp.id}`).toBe(false);
        cpIds.add(cp.id);
        expect(cp.question.trim().length).toBeGreaterThanOrEqual(12);

        if (cp.kind === 'single_choice') {
          expect(cp.options.length).toBeGreaterThanOrEqual(4);
          expect(cp.answerIndex).toBeGreaterThanOrEqual(0);
          expect(cp.answerIndex).toBeLessThan(cp.options.length);
          singleChoiceAnswerDist[cp.answerIndex] =
            (singleChoiceAnswerDist[cp.answerIndex] ?? 0) + 1;
          expect(
            cp.optionExplanations.length,
            `${lesson.id}.${cp.id} optionExplanations length must match options`
          ).toBe(cp.options.length);
          for (const exp of cp.optionExplanations) {
            expect(exp.trim().length).toBeGreaterThanOrEqual(10);
          }
        } else if (cp.kind === 'true_false_4') {
          expect(cp.statements).toHaveLength(4);
          expect(cp.statements.map((s) => s.label)).toEqual(['a', 'b', 'c', 'd']);
          for (const st of cp.statements) {
            expect(typeof st.isTrue).toBe('boolean');
            expect(st.text.trim().length).toBeGreaterThanOrEqual(10);
            expect(st.explanation.trim().length).toBeGreaterThanOrEqual(10);
          }
        } else if (cp.kind === 'short_answer') {
          expect(cp.acceptedAnswers.length).toBeGreaterThanOrEqual(1);
          expect(cp.explanation.trim().length).toBeGreaterThanOrEqual(10);
        } else if (cp.kind === 'matching') {
          expect(cp.pairs.length).toBeGreaterThanOrEqual(3);
          const lefts = new Set(cp.pairs.map((p) => p.left));
          const rights = new Set(cp.pairs.map((p) => p.right));
          expect(lefts.size).toBe(cp.pairs.length);
          expect(rights.size).toBe(cp.pairs.length);
          expect(cp.explanation.trim().length).toBeGreaterThanOrEqual(10);
        }
      }

      expect(lesson.flashcards.length, `${lesson.id} needs >= 4 flashcards`).toBeGreaterThanOrEqual(
        4
      );
      const fcIds = new Set<string>();
      for (const fc of lesson.flashcards) {
        expect(fcIds.has(fc.id), `${lesson.id} duplicate flashcard id ${fc.id}`).toBe(false);
        fcIds.add(fc.id);
        expect(fc.front.trim().length).toBeGreaterThanOrEqual(10);
        expect(fc.back.trim().length).toBeGreaterThanOrEqual(10);
      }

      // Step 6: Key Takeaways (3-5) & Exam/Lab links
      expect(lesson.keyTakeaways.length).toBeGreaterThanOrEqual(3);
      expect(lesson.keyTakeaways.length).toBeLessThanOrEqual(5);
      expect(lesson.practiceExamTopic.trim().length).toBeGreaterThanOrEqual(6);
      expect(lesson.relatedLabIds.length).toBeGreaterThanOrEqual(1);
    }

    // All 4 pedagogical callout kinds are represented across the corpus
    for (const kind of ['formula', 'intuition', 'trap', 'tip'] as const) {
      expect(corpusCalloutKinds.has(kind)).toBe(true);
    }
    // Single-choice answer keys are genuinely distributed across all 4 options (no all-A bias)
    for (const idx of [0, 1, 2, 3]) {
      expect(singleChoiceAnswerDist[idx], `answerIndex=${idx} count`).toBeGreaterThanOrEqual(10);
    }
  });

  it('parses EVERY KaTeX math expression across all 100 lessons with 0 errors, 0 unescaped control chars, and balanced $ / {} delimiters', () => {
    let totalExpressionsValidated = 0;

    for (const lesson of ALL_CURRICULUM_LESSONS) {
      const strings = collectLessonStrings(lesson);
      for (const { path, text } of strings) {
        expect(
          /[\t\f\b\v\r]/.test(text),
          `Unescaped control char (likely single-backslash \\t/\\f/\\r/\\b in LaTeX) in ${path}:\n${JSON.stringify(text)}`
        ).toBe(false);

        const blocks = extractAndValidateMathBlocks(text, path);
        for (const { expr, displayMode } of blocks) {
          expect(
            hasBalancedBraces(expr),
            `Unbalanced braces in ${path}: "${expr}"`
          ).toBe(true);

          let rendered = '';
          expect(() => {
            rendered = katex.renderToString(expr, {
              throwOnError: true,
              displayMode,
              strict: 'ignore',
            });
          }, `KaTeX parse error in ${path}: "${expr}"`).not.toThrow();

          expect(rendered.length).toBeGreaterThan(0);
          totalExpressionsValidated += 1;
        }
      }

      // Also validate copyableFormula raw LaTeX on formula callouts
      lesson.sections.forEach((sec, si) => {
        sec.callouts?.forEach((c, ci) => {
          if (c.copyableFormula) {
            const path = `${lesson.id}.sections[${si}].callouts[${ci}].copyableFormula`;
            expect(
              /[\t\f\b\v\r]/.test(c.copyableFormula),
              `Unescaped control char in ${path}`
            ).toBe(false);
            expect(hasBalancedBraces(c.copyableFormula), `Unbalanced braces in ${path}`).toBe(true);
            expect(() => {
              katex.renderToString(c.copyableFormula!, {
                throwOnError: true,
                displayMode: true,
                strict: 'ignore',
              });
            }, `KaTeX error in ${path}: "${c.copyableFormula}"`).not.toThrow();
            totalExpressionsValidated += 1;
          }
        });
      });
    }

    expect(totalExpressionsValidated).toBeGreaterThan(10000);
  });

  it('validates stoichiometric atom balance for EVERY chem_balancer widget and widget integrity', () => {
    let chemWidgetsChecked = 0;

    for (const lesson of ALL_CURRICULUM_LESSONS) {
      for (const sec of lesson.sections) {
        const w = sec.embeddedWidget;
        if (!w) continue;

        if (w.kind === 'chem_balancer') {
          expect(w.solution.length).toBe(w.reactants.length + w.products.length);
          for (const coeff of w.solution) {
            expect(Number.isInteger(coeff) && coeff >= 1).toBe(true);
          }
          const lhs = sumSideAtoms(w.reactants, w.solution.slice(0, w.reactants.length));
          const rhs = sumSideAtoms(w.products, w.solution.slice(w.reactants.length));
          expect(
            lhs,
            `Unbalanced chemical equation in ${lesson.id}.${sec.id}: ${w.reactants.join(' + ')} -> ${w.products.join(' + ')}`
          ).toEqual(rhs);
          chemWidgetsChecked += 1;
        } else if (w.kind === 'cloze_fill') {
          expect(w.blanks.length).toBeGreaterThanOrEqual(2);
          for (const b of w.blanks) {
            expect(b.answer.trim().length).toBeGreaterThan(0);
            expect(b.hint.trim().length).toBeGreaterThan(0);
          }
        } else if (w.kind === 'sequence_order') {
          expect(w.correctOrder.length).toBeGreaterThanOrEqual(3);
        } else if (w.kind === 'concept_matcher') {
          expect(w.pairs.length).toBeGreaterThanOrEqual(3);
        } else if (w.kind === 'algo_tracer') {
          expect(w.initialData.length).toBeGreaterThanOrEqual(4);
        } else if (w.kind === 'function_plotter') {
          expect(w.defaultExpr.trim().length).toBeGreaterThan(0);
          // Confirm expression evaluates cleanly over sample domain using the exact grammar & default (a=1,b=0,c=0) of EmbeddedLessonWidgets
          const cleaned = w.defaultExpr
            .replace(/\s+/g, '')
            .replace(/y=/gi, '')
            .replace(/\^/g, '**')
            .replace(/(\d)([xabc(])/gi, '$1*$2')
            .replace(/([xabc)])(\d)/gi, '$1*$2')
            .replace(/([xabc)])([xabc(])/gi, '$1*$2')
            .replace(/\bsin\(/gi, 'Math.sin(')
            .replace(/\bcos\(/gi, 'Math.cos(')
            .replace(/\btan\(/gi, 'Math.tan(')
            .replace(/\babs\(/gi, 'Math.abs(')
            .replace(/\bsqrt\(/gi, 'Math.sqrt(')
            .replace(/\blog\(/gi, 'Math.log(')
            .replace(/\bexp\(/gi, 'Math.exp(')
            .replace(/\bpi\b/gi, 'Math.PI');
          const fn = new Function('x', 'a', 'b', 'c', `return (${cleaned});`) as (
            x: number,
            a: number,
            b: number,
            c: number
          ) => number;
          for (const sampleX of [-2, 0, 1, 2]) {
            const val = fn(sampleX, 1, 0, 0);
            expect(
              Number.isFinite(val),
              `function_plotter expr "${w.defaultExpr}" in ${lesson.id}.${sec.id} evaluated non-finite at x=${sampleX}`
            ).toBe(true);
          }
        }
      }
    }

    expect(chemWidgetsChecked).toBeGreaterThanOrEqual(10);
  });

  it('verifies EVERY embeddedLabId and relatedLabIds exists in the real 2D/3D Labs Catalog and audits lab KaTeX formulas', async () => {
    const allLabs = await loadAllLabsCatalog();
    expect(allLabs.length).toBeGreaterThanOrEqual(450);

    const validLabIds = new Set(allLabs.map((l) => l.id));

    for (const lesson of ALL_CURRICULUM_LESSONS) {
      for (const sec of lesson.sections) {
        if (sec.embeddedLabId) {
          expect(
            validLabIds.has(sec.embeddedLabId),
            `${lesson.id}.${sec.id} references non-existent embeddedLabId "${sec.embeddedLabId}"`
          ).toBe(true);
        }
      }
      for (const relId of lesson.relatedLabIds) {
        expect(
          validLabIds.has(relId),
          `${lesson.id} references non-existent relatedLabId "${relId}"`
        ).toBe(true);
      }
    }

    // Also validate every KaTeX formula in the 2D/3D labs catalog parses cleanly
    for (const lab of allLabs) {
      for (const f of lab.live_formulas_and_charts.formulas) {
        expect(() => {
          katex.renderToString(f.latex, {
            throwOnError: true,
            displayMode: false,
            strict: 'ignore',
          });
        }, `Lab ${lab.id} formula "${f.label}" invalid KaTeX: "${f.latex}"`).not.toThrow();
      }
    }
  });

  it('contains ZERO forbidden internal platform jargon, ZERO legacy branding strings, and ZERO TODO/placeholder stubs in student prose', () => {
    for (const lesson of ALL_CURRICULUM_LESSONS) {
      const strings = collectLessonStrings(lesson);
      for (const { path, text } of strings) {
        expect(
          FORBIDDEN_STUB_RE.test(text),
          `Forbidden stub marker found in ${path}: "${text}"`
        ).toBe(false);
        expect(
          FORBIDDEN_INTERNAL_JARGON_RE.test(text),
          `Forbidden internal platform jargon found in ${path}: "${text}"`
        ).toBe(false);
        expect(
          FORBIDDEN_LEGACY_BRANDING_RE.test(text),
          `Legacy branding string found in ${path}: "${text}"`
        ).toBe(false);
      }
    }
  });
});
