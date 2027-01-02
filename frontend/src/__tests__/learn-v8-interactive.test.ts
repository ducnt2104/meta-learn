import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildFallbackLessonExercises,
  computePolygonMetrics,
  gradeInteractiveExercise,
} from '@/components/learning/InteractiveBlockV2';
import { ALL_CURRICULUM_LESSONS, CURRICULUM_SUBJECTS } from '@/curriculum';
import type {
  ClozeSequenceExerciseSpec,
  DragMatchBucketsExerciseSpec,
  GeometryGraphSandboxExerciseSpec,
} from '@/types';

const SRC_ROOT = path.resolve(__dirname, '..');

function extractVisibleUiStrings(source: string): string[] {
  const withoutComments = source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|\s)\/\/.*$/gm, ' ');

  const collected: string[] = [];

  // 1. JSX text between > and < (ignoring pure JS expressions or whitespace)
  const jsxTextRegex = />([^<>{}]+)</g;
  let m: RegExpExecArray | null;
  while ((m = jsxTextRegex.exec(withoutComments)) !== null) {
    const txt = m[1].trim();
    if (txt.length >= 2) collected.push(txt);
  }

  // 2. User-facing JSX string attributes (placeholder, aria-label, title)
  const attrRegex = /\b(?:placeholder|aria-label|title)=["']([^"']+)["']/g;
  while ((m = attrRegex.exec(withoutComments)) !== null) {
    const txt = m[1].trim();
    if (txt.length >= 2) collected.push(txt);
  }

  // 3. Vietnamese toast / feedback string literals (containing Vietnamese diacritics)
  const viStringRegex = /['"`]([^'"`\n]*[àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđĐ][^'"`\n]*)['"`]/g;
  while ((m = viStringRegex.exec(withoutComments)) !== null) {
    const txt = m[1].trim();
    if (txt.length >= 2) collected.push(txt);
  }

  return collected;
}

describe('InteractiveBlockV2 — gradeInteractiveExercise (drag_match_buckets)', () => {
  const dragSpec: DragMatchBucketsExerciseSpec = {
    id: 'test-drag-1',
    kind: 'drag_match_buckets',
    title: 'Phân loại đại lượng Vật lí',
    prompt: 'Kéo thả từng đại lượng vào đúng nhóm.',
    buckets: [
      { id: 'vec', label: 'Đại lượng vectơ' },
      { id: 'sca', label: 'Đại lượng vô hướng' },
    ],
    cards: [
      { id: 'c1', text: 'Vận tốc $\\vec{v}$', target_bucket_id: 'vec' },
      { id: 'c2', text: 'Lực $\\vec{F}$', target_bucket_id: 'vec' },
      { id: 'c3', text: 'Khối lượng $m$', target_bucket_id: 'sca' },
      { id: 'c4', text: 'Thời gian $t$', target_bucket_id: 'sca' },
    ],
    explanation: 'Vectơ có cả độ lớn và hướng; đại lượng vô hướng chỉ có độ lớn.',
  };

  it('passes with 100% when every card is placed in its target bucket', () => {
    const res = gradeInteractiveExercise(dragSpec, {
      kind: 'drag_match_buckets',
      placements: { c1: 'vec', c2: 'vec', c3: 'sca', c4: 'sca' },
    });
    expect(res.passed).toBe(true);
    expect(res.scorePct).toBe(100);
    expect(res.correctCount).toBe(4);
    expect(res.totalCount).toBe(4);
    expect(res.itemStatus).toEqual({
      c1: 'correct',
      c2: 'correct',
      c3: 'correct',
      c4: 'correct',
    });
  });

  it('identifies partial wrong and missing placements accurately', () => {
    const res = gradeInteractiveExercise(dragSpec, {
      kind: 'drag_match_buckets',
      placements: { c1: 'vec', c2: 'sca', c3: 'sca', c4: null },
    });
    expect(res.passed).toBe(false);
    expect(res.scorePct).toBe(50);
    expect(res.correctCount).toBe(2);
    expect(res.itemStatus.c1).toBe('correct');
    expect(res.itemStatus.c2).toBe('wrong');
    expect(res.itemStatus.c3).toBe('correct');
    expect(res.itemStatus.c4).toBe('missing');
  });
});

describe('InteractiveBlockV2 — gradeInteractiveExercise (cloze_sequence)', () => {
  const clozeSpec: ClozeSequenceExerciseSpec = {
    id: 'test-cloze-1',
    kind: 'cloze_sequence',
    mode: 'cloze',
    title: 'Lắp ghép công thức nghiệm bậc hai',
    prompt: 'Điền đúng các mảnh ghép vào công thức tính biệt thức Delta.',
    template_segments: ['Biệt thức $\\Delta =$ ', ' $-$ ', '.'],
    tiles: [
      { id: 't1', text: '$b^2$' },
      { id: 't2', text: '$4ac$' },
      { id: 't3', text: '$2a$' },
    ],
    correct_order: ['t1', 't2'],
    explanation: 'Công thức chuẩn là $\\Delta = b^2 - 4ac$.',
  };

  const sequenceSpec: ClozeSequenceExerciseSpec = {
    id: 'test-seq-1',
    kind: 'cloze_sequence',
    mode: 'sequence',
    title: 'Trình tự khảo sát hàm số',
    prompt: 'Sắp xếp 3 bước khảo sát theo đúng thứ tự.',
    tiles: [
      { id: 's1', text: 'Tìm tập xác định' },
      { id: 's2', text: 'Tính đạo hàm và lập bảng biến thiên' },
      { id: 's3', text: 'Vẽ đồ thị hàm số' },
    ],
    correct_order: ['s1', 's2', 's3'],
    explanation: 'Cần xác định tập xác định trước khi tính đạo hàm và vẽ đồ thị.',
  };

  it('grades cloze mode correctly for full match and partial blanks', () => {
    const pass = gradeInteractiveExercise(clozeSpec, {
      kind: 'cloze_sequence',
      order: ['t1', 't2'],
    });
    expect(pass.passed).toBe(true);
    expect(pass.scorePct).toBe(100);

    const partial = gradeInteractiveExercise(clozeSpec, {
      kind: 'cloze_sequence',
      order: ['t1', null],
    });
    expect(partial.passed).toBe(false);
    expect(partial.scorePct).toBe(50);
    expect(partial.itemStatus['0']).toBe('correct');
    expect(partial.itemStatus['1']).toBe('missing');
  });

  it('grades sequence mode correctly for exact order vs swapped steps', () => {
    const pass = gradeInteractiveExercise(sequenceSpec, {
      kind: 'cloze_sequence',
      order: ['s1', 's2', 's3'],
    });
    expect(pass.passed).toBe(true);
    expect(pass.scorePct).toBe(100);

    const wrong = gradeInteractiveExercise(sequenceSpec, {
      kind: 'cloze_sequence',
      order: ['s2', 's1', 's3'],
    });
    expect(wrong.passed).toBe(false);
    expect(wrong.correctCount).toBe(1);
    expect(wrong.itemStatus['0']).toBe('wrong');
    expect(wrong.itemStatus['1']).toBe('wrong');
    expect(wrong.itemStatus['2']).toBe('correct');
  });
});

describe('InteractiveBlockV2 — gradeInteractiveExercise (geometry_graph_sandbox)', () => {
  it('evaluates parabola_target against target_points within tolerance', () => {
    const spec: GeometryGraphSandboxExerciseSpec = {
      id: 'geo-parabola',
      kind: 'geometry_graph_sandbox',
      sandbox_type: 'parabola_target',
      title: 'Kéo Parabol qua 3 điểm',
      prompt: 'Chỉnh đỉnh và độ cong.',
      initial_params: { a: 1, h: -2, k: -2 },
      target_params: { a: 1, h: 1, k: -1 },
      target_points: [
        [1, -1],
        [2, 0],
        [0, 0],
      ],
      tolerance: 0.35,
      explanation: 'Đỉnh tại I(1; -1), hệ số a = 1.',
    };

    const ok = gradeInteractiveExercise(spec, {
      kind: 'geometry_graph_sandbox',
      params: { a: 1, h: 1, k: -1 },
    });
    expect(ok.passed).toBe(true);
    expect(ok.scorePct).toBe(100);

    const fail = gradeInteractiveExercise(spec, {
      kind: 'geometry_graph_sandbox',
      params: { a: 1, h: -2, k: -2 },
    });
    expect(fail.passed).toBe(false);
    expect(fail.scorePct).toBe(0);
  });

  it('evaluates polygon_transform using live area & interior angle metrics', () => {
    const spec: GeometryGraphSandboxExerciseSpec = {
      id: 'geo-polygon',
      kind: 'geometry_graph_sandbox',
      sandbox_type: 'polygon_transform',
      title: 'Tam giác vuông diện tích 6',
      prompt: 'Kéo đỉnh C tạo tam giác vuông tại A có diện tích bằng 6.',
      initial_params: { ax: 0, ay: 0, bx: 4, by: 0, cx: 2, cy: 1 },
      target_params: { area: 6, angle_a: 90 },
      tolerance: 0.35,
      explanation: 'Đặt C(0; 3) được tam giác vuông tại A với diện tích 6.',
    };

    const metrics = computePolygonMetrics({ ax: 0, ay: 0, bx: 4, by: 0, cx: 0, cy: 3 });
    expect(metrics.area).toBe(6);
    expect(metrics.perimeter).toBe(12);
    expect(metrics.anglesDeg[0].deg).toBe(90);

    const pass = gradeInteractiveExercise(spec, {
      kind: 'geometry_graph_sandbox',
      params: { ax: 0, ay: 0, bx: 4, by: 0, cx: 0, cy: 3 },
    });
    expect(pass.passed).toBe(true);
    expect(pass.scorePct).toBe(100);

    const fail = gradeInteractiveExercise(spec, {
      kind: 'geometry_graph_sandbox',
      params: { ax: 0, ay: 0, bx: 4, by: 0, cx: 2, cy: 1 },
    });
    expect(fail.passed).toBe(false);
  });

  it('evaluates vector_balance net force equilibrium accurately', () => {
    const spec: GeometryGraphSandboxExerciseSpec = {
      id: 'geo-vector',
      kind: 'geometry_graph_sandbox',
      sandbox_type: 'vector_balance',
      title: 'Cân bằng 3 lực đồng quy',
      prompt: 'Kéo vectơ lực thứ ba sao cho hợp lực bằng 0.',
      initial_params: { f1x: 3, f1y: 1, f2x: -1, f2y: 2, fx: 0, fy: 0 },
      target_params: { net_x: 0, net_y: 0 },
      tolerance: 0.3,
      explanation: 'F = -(F1 + F2) = (-2; -3).',
    };

    const balanced = gradeInteractiveExercise(spec, {
      kind: 'geometry_graph_sandbox',
      params: { f1x: 3, f1y: 1, f2x: -1, f2y: 2, fx: -2, fy: -3 },
    });
    expect(balanced.passed).toBe(true);
    expect(balanced.scorePct).toBe(100);

    const unbalanced = gradeInteractiveExercise(spec, {
      kind: 'geometry_graph_sandbox',
      params: { f1x: 3, f1y: 1, f2x: -1, f2y: 2, fx: 1, fy: 1 },
    });
    expect(unbalanced.passed).toBe(false);
  });

  it('evaluates wave_match amplitude and frequency within tolerance', () => {
    const spec: GeometryGraphSandboxExerciseSpec = {
      id: 'geo-wave',
      kind: 'geometry_graph_sandbox',
      sandbox_type: 'wave_match',
      title: 'Khớp sóng điều hòa',
      prompt: 'Kéo biên độ A và tần số f khớp sóng mẫu.',
      initial_params: { amplitude: 1, frequency: 1 },
      target_params: { amplitude: 2, frequency: 1.5 },
      tolerance: 0.25,
      explanation: 'A = 2 và f = 1.5 Hz.',
    };

    const pass = gradeInteractiveExercise(spec, {
      kind: 'geometry_graph_sandbox',
      params: { amplitude: 2.0, frequency: 1.5 },
    });
    expect(pass.passed).toBe(true);
    expect(pass.scorePct).toBe(100);

    const fail = gradeInteractiveExercise(spec, {
      kind: 'geometry_graph_sandbox',
      params: { amplitude: 1.0, frequency: 0.75 },
    });
    expect(fail.passed).toBe(false);
  });
});

describe('buildFallbackLessonExercises — GDPT 2018 Coverage Across All 8 Subjects', () => {
  it('generates 2 valid interactive exercises for every curriculum lesson across all subjects', () => {
    expect(ALL_CURRICULUM_LESSONS.length).toBeGreaterThan(20);
    const seenSubjects = new Set<string>();

    for (const lesson of ALL_CURRICULUM_LESSONS) {
      seenSubjects.add(lesson.subject);
      const exercises = buildFallbackLessonExercises(lesson);
      expect(exercises).toHaveLength(2);

      // Exercise 1 must be drag_match_buckets with valid target bucket IDs
      const ex1 = exercises[0];
      expect(ex1.kind).toBe('drag_match_buckets');
      if (ex1.kind === 'drag_match_buckets') {
        const bucketIds = new Set(ex1.buckets.map((b) => b.id));
        expect(ex1.buckets.length).toBeGreaterThanOrEqual(2);
        expect(ex1.cards.length).toBeGreaterThanOrEqual(4);
        for (const card of ex1.cards) {
          expect(bucketIds.has(card.target_bucket_id)).toBe(true);
        }
      }

      // Exercise 2 must be subject-tailored
      const ex2 = exercises[1];
      if (lesson.subject === 'toan' || lesson.subject === 'vat_li') {
        expect(ex2.kind).toBe('geometry_graph_sandbox');
      } else {
        expect(ex2.kind).toBe('cloze_sequence');
        if (ex2.kind === 'cloze_sequence') {
          const tileIds = new Set(ex2.tiles.map((t) => t.id));
          expect(ex2.correct_order.length).toBeGreaterThanOrEqual(3);
          for (const id of ex2.correct_order) {
            expect(tileIds.has(id)).toBe(true);
          }
        }
      }
    }

    for (const subj of CURRICULUM_SUBJECTS) {
      expect(seenSubjects.has(subj.id)).toBe(true);
    }
  });
});

describe('Learn v8 UX Quality & Zero Tech Jargon Audit', () => {
  const JARGON_PATTERN = /\b(OCR|LLM|API|WASM|SSE|JSON)\b|Ctrl\s*\+\s*K/i;

  const NEW_LEARNING_FILES = [
    'components/learning/AiRoadmapBuilderCard.tsx',
    'components/learning/InteractiveBlockV2.tsx',
    'components/learning/LearningHubView.tsx',
    'pages/LearningPathPage.tsx',
  ];

  it('contains zero English tech jargon in user-facing Vietnamese UI copy', () => {
    for (const relPath of NEW_LEARNING_FILES) {
      const fullPath = path.join(SRC_ROOT, relPath);
      const src = fs.readFileSync(fullPath, 'utf8');
      const visibleStrings = extractVisibleUiStrings(src);
      expect(visibleStrings.length).toBeGreaterThan(5);

      const offending = visibleStrings.filter((s) => JARGON_PATTERN.test(s));
      expect(offending, `Tech jargon found in ${relPath}`).toEqual([]);
    }
  });

  it('enforces short search placeholder and mobile Progressive Disclosure filter toggle in LearningHubView', () => {
    const hubSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'components/learning/LearningHubView.tsx'),
      'utf8'
    );
    expect(hubSrc).toContain('placeholder="Tìm bài học, công thức..."');
    expect(hubSrc).toContain('Bộ lọc');
    expect(hubSrc).toContain('md:hidden');
  });

  it('applies touchAction: none on draggable chips/handles in InteractiveBlockV2 with Tap-to-Select fallback', () => {
    const blockSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'components/learning/InteractiveBlockV2.tsx'),
      'utf8'
    );
    expect(blockSrc).toContain("touchAction: 'none'");
    expect(blockSrc).toContain('setPointerCapture');
    expect(blockSrc).toContain('translate3d(');
    expect(blockSrc).toContain('Đang chọn:');
    expect(blockSrc).toContain('awardMetaLearnCoin');
    expect(blockSrc).toContain('saveManualMistake');
  });
});
