import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  GripVertical,
  Hand,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Target,
  XCircle,
  Zap,
} from 'lucide-react';
import { MathText } from '@/components/MathText';
import { playSfx } from '@/effects/soundEngine';
import { awardMetaLearnCoin } from '@/contexts/EconomyContext';
import { getAuthToken, saveManualMistake } from '@/lib/api';
import type { CurriculumLesson } from '@/curriculum/types';
import type {
  ClozeSequenceExerciseSpec,
  DragMatchBucketsExerciseSpec,
  GeometryGraphSandboxExerciseSpec,
  InteractiveExerciseSpec,
} from '@/types';

// =========================================================================
// PUBLIC TYPES & PURE GRADING ENGINE (CLIENT-SIDE <1ms, UNIT-TESTABLE)
// =========================================================================

export interface DragMatchAnswerState {
  kind: 'drag_match_buckets';
  /** Map cardId -> bucketId (unassigned omitted or null). */
  placements: Record<string, string | null>;
}

export interface ClozeSequenceAnswerState {
  kind: 'cloze_sequence';
  /** Ordered list of placed tileIds (null when a cloze blank is still empty). */
  order: Array<string | null>;
}

export interface GeometrySandboxAnswerState {
  kind: 'geometry_graph_sandbox';
  /** Current user-manipulated numeric parameters. */
  params: Record<string, number>;
}

export type InteractiveExerciseAnswerState =
  | DragMatchAnswerState
  | ClozeSequenceAnswerState
  | GeometrySandboxAnswerState;

export interface InteractiveGradeResult {
  passed: boolean;
  scorePct: number;
  correctCount: number;
  totalCount: number;
  itemStatus: Record<string, 'correct' | 'wrong' | 'missing'>;
  feedback: string;
}

export interface PolygonMetrics {
  vertices: Array<{ label: string; x: number; y: number }>;
  edges: Array<{ name: string; length: number }>;
  anglesDeg: Array<{ label: string; deg: number }>;
  perimeter: number;
  area: number;
}

function roundTo(val: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

function snapValue(val: number, step: number, min: number, max: number): number {
  const safeStep = step > 0 ? step : 0.5;
  const snapped = Math.round(val / safeStep) * safeStep;
  return Math.max(min, Math.min(max, roundTo(snapped, 2)));
}

function triggerHaptic(pattern: number | number[] = 12): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore unsupported browsers
  }
}

function safePlaySfx(event: 'click' | 'correct' | 'error'): void {
  try {
    playSfx(event);
  } catch {
    // Ignore restricted audio context
  }
}

export function computePolygonMetrics(params: Record<string, number>): PolygonMetrics {
  const vertices: Array<{ label: string; x: number; y: number }> = [
    { label: 'A', x: Number(params.ax ?? 0), y: Number(params.ay ?? 0) },
    { label: 'B', x: Number(params.bx ?? 4), y: Number(params.by ?? 0) },
    { label: 'C', x: Number(params.cx ?? 1), y: Number(params.cy ?? 3) },
  ];
  if (typeof params.dx === 'number' && typeof params.dy === 'number') {
    vertices.push({ label: 'D', x: params.dx, y: params.dy });
  }

  const n = vertices.length;
  const edges: Array<{ name: string; length: number }> = [];
  let perimeter = 0;
  let shoelace = 0;

  for (let i = 0; i < n; i += 1) {
    const p1 = vertices[i];
    const p2 = vertices[(i + 1) % n];
    const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    edges.push({ name: `${p1.label}${p2.label}`, length: roundTo(len, 2) });
    perimeter += len;
    shoelace += p1.x * p2.y - p2.x * p1.y;
  }

  const anglesDeg: Array<{ label: string; deg: number }> = [];
  for (let i = 0; i < n; i += 1) {
    const prev = vertices[(i - 1 + n) % n];
    const curr = vertices[i];
    const next = vertices[(i + 1) % n];
    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const mag = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
    let deg = 0;
    if (mag > 1e-6) {
      const cosVal = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / mag));
      deg = (Math.acos(cosVal) * 180) / Math.PI;
    }
    anglesDeg.push({ label: curr.label, deg: roundTo(deg, 1) });
  }

  return {
    vertices,
    edges,
    anglesDeg,
    perimeter: roundTo(perimeter, 2),
    area: roundTo(Math.abs(shoelace) / 2, 2),
  };
}

/**
 * Pure deterministic evaluator for all 3 modes of `InteractiveExerciseSpec`.
 */
export function gradeInteractiveExercise(
  spec: InteractiveExerciseSpec,
  state: InteractiveExerciseAnswerState
): InteractiveGradeResult {
  if (spec.kind === 'drag_match_buckets') {
    const placements = state.kind === 'drag_match_buckets' ? state.placements : {};
    const itemStatus: Record<string, 'correct' | 'wrong' | 'missing'> = {};
    let correctCount = 0;
    const totalCount = spec.cards.length;

    for (const card of spec.cards) {
      const chosen = placements[card.id];
      if (!chosen) {
        itemStatus[card.id] = 'missing';
      } else if (chosen === card.target_bucket_id) {
        itemStatus[card.id] = 'correct';
        correctCount += 1;
      } else {
        itemStatus[card.id] = 'wrong';
      }
    }

    const scorePct = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
    const passed = totalCount > 0 && correctCount === totalCount;
    const missingCount = Object.values(itemStatus).filter((s) => s === 'missing').length;
    const feedback = passed
      ? 'Tuyệt vời! Bạn đã phân loại chính xác toàn bộ các thẻ kiến thức.'
      : missingCount > 0
      ? `Còn ${missingCount} thẻ chưa đặt vào nhóm. Bạn đã ghép đúng ${correctCount}/${totalCount} thẻ.`
      : `Bạn đã ghép đúng ${correctCount}/${totalCount} thẻ. Hãy kiểm tra lại các thẻ viền đỏ nhé!`;

    return { passed, scorePct, correctCount, totalCount, itemStatus, feedback };
  }

  if (spec.kind === 'cloze_sequence') {
    const order = state.kind === 'cloze_sequence' ? state.order : [];
    const tileTextById = new Map(spec.tiles.map((t) => [t.id, t.text.trim()]));
    const itemStatus: Record<string, 'correct' | 'wrong' | 'missing'> = {};
    let correctCount = 0;
    const totalCount = spec.correct_order.length;

    for (let i = 0; i < totalCount; i += 1) {
      const expectedId = spec.correct_order[i];
      const actualId = order[i];
      if (!actualId) {
        itemStatus[String(i)] = 'missing';
        continue;
      }
      const sameId = actualId === expectedId;
      const sameText =
        tileTextById.has(actualId) &&
        tileTextById.has(expectedId) &&
        tileTextById.get(actualId) === tileTextById.get(expectedId);
      if (sameId || sameText) {
        itemStatus[String(i)] = 'correct';
        itemStatus[actualId] = 'correct';
        correctCount += 1;
      } else {
        itemStatus[String(i)] = 'wrong';
        itemStatus[actualId] = 'wrong';
      }
    }

    const scorePct = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
    const passed = totalCount > 0 && correctCount === totalCount;
    const feedback = passed
      ? spec.mode === 'cloze'
        ? 'Chính xác tuyệt đối! Công thức và câu kiến thức đã khớp hoàn toàn.'
        : 'Xuất sắc! Toàn bộ các bước đã đúng trình tự logic.'
      : `Bạn đã đúng ${correctCount}/${totalCount} vị trí. Hãy điều chỉnh lại những ô đang đánh dấu đỏ nhé!`;

    return { passed, scorePct, correctCount, totalCount, itemStatus, feedback };
  }

  // geometry_graph_sandbox
  const params = state.kind === 'geometry_graph_sandbox' ? state.params : {};
  const mergedParams: Record<string, number> = { ...spec.initial_params, ...params };
  const tol = Math.max(0.05, Number(spec.tolerance) || 0.35);
  const itemStatus: Record<string, 'correct' | 'wrong' | 'missing'> = {};
  let correctCount = 0;
  let totalCount = 0;

  if (spec.sandbox_type === 'parabola_target') {
    const a = Number(mergedParams.a ?? 1);
    const h = Number(mergedParams.h ?? 0);
    const k = Number(mergedParams.k ?? 0);

    if (Array.isArray(spec.target_points) && spec.target_points.length > 0) {
      totalCount = spec.target_points.length;
      spec.target_points.forEach(([tx, ty], idx) => {
        const yEval = a * (tx - h) * (tx - h) + k;
        const ok = Math.abs(yEval - ty) <= tol;
        itemStatus[`pt_${idx}`] = ok ? 'correct' : 'wrong';
        if (ok) correctCount += 1;
      });
    } else {
      const entries = Object.entries(spec.target_params);
      totalCount = entries.length;
      for (const [key, targetVal] of entries) {
        const actual = Number(mergedParams[key] ?? 0);
        const ok = Math.abs(actual - targetVal) <= tol;
        itemStatus[key] = ok ? 'correct' : 'wrong';
        if (ok) correctCount += 1;
      }
    }
  } else if (spec.sandbox_type === 'polygon_transform') {
    const metrics = computePolygonMetrics(mergedParams);
    const targetEntries = Object.entries(spec.target_params);
    totalCount = targetEntries.length;

    for (const [key, targetVal] of targetEntries) {
      let actualVal: number;
      if (key === 'area') {
        actualVal = metrics.area;
      } else if (key === 'perimeter') {
        actualVal = metrics.perimeter;
      } else if (key === 'side_ab' || key === 'ab') {
        actualVal = metrics.edges[0]?.length ?? 0;
      } else if (key === 'side_bc' || key === 'bc') {
        actualVal = metrics.edges[1]?.length ?? 0;
      } else if (key === 'side_ca' || key === 'side_ac' || key === 'ac') {
        actualVal = metrics.edges[2]?.length ?? 0;
      } else if (key === 'angle_a') {
        actualVal = metrics.anglesDeg[0]?.deg ?? 0;
      } else if (key === 'angle_b') {
        actualVal = metrics.anglesDeg[1]?.deg ?? 0;
      } else if (key === 'angle_c') {
        actualVal = metrics.anglesDeg[2]?.deg ?? 0;
      } else {
        actualVal = Number(mergedParams[key] ?? 0);
      }

      const keyTol = key.startsWith('angle_') ? Math.max(tol, 2.5) : tol;
      const ok = Math.abs(actualVal - targetVal) <= keyTol;
      itemStatus[key] = ok ? 'correct' : 'wrong';
      if (ok) correctCount += 1;
    }
  } else if (spec.sandbox_type === 'vector_balance') {
    const fx = Number(mergedParams.fx ?? 0);
    const fy = Number(mergedParams.fy ?? 0);
    const f1x = Number(mergedParams.f1x ?? 0);
    const f1y = Number(mergedParams.f1y ?? 0);
    const f2x = Number(mergedParams.f2x ?? 0);
    const f2y = Number(mergedParams.f2y ?? 0);
    const netX = fx + f1x + f2x;
    const netY = fy + f1y + f2y;

    if ('net_x' in spec.target_params || 'net_y' in spec.target_params) {
      const targetNetX = Number(spec.target_params.net_x ?? 0);
      const targetNetY = Number(spec.target_params.net_y ?? 0);
      const okX = Math.abs(netX - targetNetX) <= tol;
      const okY = Math.abs(netY - targetNetY) <= tol;
      itemStatus.net_x = okX ? 'correct' : 'wrong';
      itemStatus.net_y = okY ? 'correct' : 'wrong';
      totalCount = 2;
      correctCount = (okX ? 1 : 0) + (okY ? 1 : 0);
    } else if ('fx' in spec.target_params && 'fy' in spec.target_params) {
      const okX = Math.abs(fx - spec.target_params.fx) <= tol;
      const okY = Math.abs(fy - spec.target_params.fy) <= tol;
      itemStatus.fx = okX ? 'correct' : 'wrong';
      itemStatus.fy = okY ? 'correct' : 'wrong';
      totalCount = 2;
      correctCount = (okX ? 1 : 0) + (okY ? 1 : 0);
    } else {
      const entries = Object.entries(spec.target_params);
      totalCount = entries.length;
      for (const [key, targetVal] of entries) {
        const actual = Number(mergedParams[key] ?? 0);
        const ok = Math.abs(actual - targetVal) <= tol;
        itemStatus[key] = ok ? 'correct' : 'wrong';
        if (ok) correctCount += 1;
      }
    }
  } else {
    // wave_match
    const entries = Object.entries(spec.target_params);
    totalCount = entries.length;
    for (const [key, targetVal] of entries) {
      let actual = Number(mergedParams[key] ?? 0);
      if (key === 'period' && !('period' in mergedParams)) {
        const freq = Number(mergedParams.frequency ?? mergedParams.f ?? 1);
        actual = freq > 0 ? 1 / freq : 0;
      }
      const ok = Math.abs(actual - targetVal) <= tol;
      itemStatus[key] = ok ? 'correct' : 'wrong';
      if (ok) correctCount += 1;
    }
  }

  const scorePct = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
  const passed = totalCount > 0 && correctCount === totalCount;
  const feedback = passed
    ? 'Chuẩn xác! Hình ảnh và thông số bạn kéo chỉnh đã khớp hoàn hảo với mục tiêu.'
    : 'Gần đúng rồi! Hãy kéo nhẹ các điểm điều khiển màu xanh trên khung hình để khớp mục tiêu hơn nữa.';

  return { passed, scorePct, correctCount, totalCount, itemStatus, feedback };
}

// =========================================================================
// DETERMINISTIC SUBJECT-TAILORED FALLBACK EXERCISES FOR EVERY GDPT 2018 LESSON
// =========================================================================

function truncateChip(text: string, maxLen = 68): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export function buildFallbackLessonExercises(lesson: CurriculumLesson): InteractiveExerciseSpec[] {
  const lowerContext = `${lesson.title} ${lesson.chapter} ${lesson.tags.join(' ')}`.toLowerCase();

  // Exercise 1: Drag & Match Buckets tailored to this lesson's own content
  const formulaCallouts = lesson.sections.flatMap((s) =>
    (s.callouts || []).filter((c) => c.kind === 'formula' || c.kind === 'tip')
  );
  const trapCallouts = lesson.sections.flatMap((s) =>
    (s.callouts || []).filter((c) => c.kind === 'trap' || c.kind === 'intuition')
  );

  const cards: DragMatchBucketsExerciseSpec['cards'] = [];
  if (formulaCallouts.length > 0 && trapCallouts.length > 0) {
    formulaCallouts.slice(0, 2).forEach((c, i) => {
      cards.push({
        id: `${lesson.id}_c_f_${i}`,
        text: truncateChip(c.title),
        target_bucket_id: 'b_core',
      });
    });
    trapCallouts.slice(0, 2).forEach((c, i) => {
      cards.push({
        id: `${lesson.id}_c_t_${i}`,
        text: truncateChip(c.title),
        target_bucket_id: 'b_notice',
      });
    });
  }

  if (cards.length < 4 && lesson.flashcards.length >= 2) {
    lesson.flashcards.slice(0, 2).forEach((fc, idx) => {
      if (!cards.some((c) => c.id === `${lesson.id}_fc_q_${idx}`)) {
        cards.push({
          id: `${lesson.id}_fc_q_${idx}`,
          text: truncateChip(fc.front),
          target_bucket_id: 'b_core',
        });
      }
    });
    lesson.keyTakeaways.slice(0, 2).forEach((tk, idx) => {
      if (cards.length < 4) {
        cards.push({
          id: `${lesson.id}_tk_${idx}`,
          text: truncateChip(tk),
          target_bucket_id: 'b_notice',
        });
      }
    });
  }

  while (cards.length < 4) {
    const idx = cards.length;
    const isCore = idx % 2 === 0;
    const fallbackLabel = isCore
      ? truncateChip(lesson.sections[idx % Math.max(1, lesson.sections.length)]?.heading || lesson.title)
      : truncateChip(lesson.keyTakeaways[idx % Math.max(1, lesson.keyTakeaways.length)] || lesson.warmup.quickTakeaway);
    cards.push({
      id: `${lesson.id}_fb_${idx}`,
      text: fallbackLabel,
      target_bucket_id: isCore ? 'b_core' : 'b_notice',
    });
  }

  const dragExercise: DragMatchBucketsExerciseSpec = {
    id: `${lesson.id}__v8_drag_match`,
    kind: 'drag_match_buckets',
    title: `Phân loại nhanh trọng tâm: ${lesson.title}`,
    prompt: 'Kéo thả (hoặc chạm để chọn) từng thẻ kiến thức vào đúng nhóm tương ứng bên dưới.',
    buckets: [
      { id: 'b_core', label: 'Công thức & Kiến thức cốt lõi' },
      { id: 'b_notice', label: 'Bản chất & Lưu ý tránh mất điểm' },
    ],
    cards: cards.slice(0, 4),
    explanation: `Phân biệt rõ phần kiến thức nền tảng và các điểm dễ nhầm giúp bạn làm chủ bài "${lesson.title}" nhanh hơn.`,
  };

  // Exercise 2: Subject-tailored Geometry/Graph Sandbox OR Sequence/Cloze
  let secondExercise: InteractiveExerciseSpec;

  if (lesson.subject === 'toan') {
    const isGeometry =
      /hình|tam giác|đa giác|đường tròn|vectơ|góc|diện tích|tọa độ|không gian|lượng giác|thales|pythagore/.test(
        lowerContext
      );
    if (isGeometry) {
      secondExercise = {
        id: `${lesson.id}__v8_geo_polygon`,
        kind: 'geometry_graph_sandbox',
        sandbox_type: 'polygon_transform',
        title: 'Kéo đỉnh biến đổi hình tam giác đúng diện tích mục tiêu',
        prompt:
          'Di chuyển đỉnh $C$ trên lưới tọa độ để tạo tam giác vuông tại $A(0;0)$ có đáy $AB = 4$ và diện tích đúng bằng $6$ đơn vị vuông.',
        initial_params: { ax: 0, ay: 0, bx: 4, by: 0, cx: 2, cy: 1 },
        target_params: { area: 6, angle_a: 90 },
        tolerance: 0.35,
        grid_snap: 0.5,
        explanation:
          'Với đáy $AB = 4$, diện tích $S = \\frac{1}{2} \\cdot AB \\cdot h = 6 \\Rightarrow h = 3$. Đặt $C(0; 3)$ để vừa có góc $\\widehat{A} = 90^\\circ$ vừa đạt diện tích $6$.',
      };
    } else {
      secondExercise = {
        id: `${lesson.id}__v8_geo_parabola`,
        kind: 'geometry_graph_sandbox',
        sandbox_type: 'parabola_target',
        title: 'Kéo đỉnh & độ cong Parabol đi qua các điểm mục tiêu',
        prompt:
          'Kéo đỉnh $I(h; k)$ và tay nắm độ cong $a$ để đồ thị $y = a(x - h)^2 + k$ đi qua đồng thời cả 3 điểm phát sáng.',
        initial_params: { a: 1, h: -2, k: -2 },
        target_params: { a: 1, h: 1, k: -1 },
        target_points: [
          [1, -1],
          [2, 0],
          [0, 0],
        ],
        tolerance: 0.35,
        grid_snap: 0.5,
        explanation:
          'Đồ thị có đỉnh $I(1; -1)$ và hệ số $a = 1$, tức là $y = (x - 1)^2 - 1 = x^2 - 2x$, đi qua $(0; 0)$, $(1; -1)$ và $(2; 0)$.',
      };
    }
  } else if (lesson.subject === 'vat_li') {
    const isWave =
      /sóng|dao động|âm|ánh sáng|giao thoa|tần số|chu kì|quang|điện xoay chiều|từ trường/.test(
        lowerContext
      );
    if (isWave) {
      secondExercise = {
        id: `${lesson.id}__v8_phys_wave`,
        kind: 'geometry_graph_sandbox',
        sandbox_type: 'wave_match',
        title: 'Điều chỉnh biên độ & tần số khớp sóng mẫu',
        prompt:
          'Kéo tay nắm biên độ $A$ và tần số $f$ để đường sóng thực nghiệm trùng khớp hoàn toàn với đường sóng mẫu nét đứt.',
        initial_params: { amplitude: 1.0, frequency: 1.0 },
        target_params: { amplitude: 2.0, frequency: 1.5 },
        tolerance: 0.25,
        grid_snap: 0.25,
        explanation:
          'Biên độ $A = 2.0$ quyết định chiều cao cực đại của đỉnh sóng, còn tần số $f = 1.5$ quyết định số chu kì sóng trong một khoảng không gian.',
      };
    } else {
      secondExercise = {
        id: `${lesson.id}__v8_phys_vector`,
        kind: 'geometry_graph_sandbox',
        sandbox_type: 'vector_balance',
        title: 'Kéo mũi tên lực để đạt trạng thái cân bằng lực',
        prompt:
          'Vật đang chịu hai lực $\\vec{F}_1 = (3; 1)$ và $\\vec{F}_2 = (-1; 2)$. Hãy kéo đầu vectơ $\\vec{F}$ sao cho hợp lực $\\sum \\vec{F} = \\vec{0}$.',
        initial_params: { f1x: 3, f1y: 1, f2x: -1, f2y: 2, fx: 1, fy: -1 },
        target_params: { net_x: 0, net_y: 0 },
        tolerance: 0.35,
        grid_snap: 0.5,
        explanation:
          'Tổng hai lực đã cho là $\\vec{F}_1 + \\vec{F}_2 = (2; 3)$. Để vật cân bằng, lực thứ ba phải triệt tiêu tổng này: $\\vec{F} = (-2; -3)$.',
      };
    }
  } else {
    // Sequence ordering from workedExample steps or keyTakeaways
    const exampleSteps = lesson.workedExamples[0]?.steps || [];
    const rawSteps =
      exampleSteps.length >= 3
        ? exampleSteps.slice(0, 4).map((s) => truncateChip(s.title, 72))
        : lesson.sections.slice(0, 4).map((s) => truncateChip(s.heading, 72));

    const safeSteps =
      rawSteps.length >= 3
        ? rawSteps
        : [
            'Đọc kỹ yêu cầu và xác định dữ kiện cốt lõi',
            'Áp dụng định luật / quy tắc phù hợp với dạng bài',
            'Kiểm tra lại kết quả, đơn vị và điều kiện biên',
          ];

    const tiles = safeSteps.map((stepText, idx) => ({
      id: `${lesson.id}_seq_${idx}`,
      text: stepText,
    }));

    secondExercise = {
      id: `${lesson.id}__v8_sequence`,
      kind: 'cloze_sequence',
      mode: 'sequence',
      title: `Sắp xếp trình tự giải chuẩn: ${lesson.title}`,
      prompt: 'Kéo thả (hoặc bấm mũi tên lên/xuống) để sắp xếp các bước sau theo đúng trình tự hợp lý nhất.',
      tiles,
      correct_order: tiles.map((t) => t.id),
      explanation: `Làm theo đúng trình tự ${safeSteps.length} bước giúp bạn hạn chế tối đa nhầm lẫn khi giải bài tập "${lesson.title}".`,
    };
  }

  return [dragExercise, secondExercise];
}

// =========================================================================
// DETERMINISTIC SHUFFLE FOR DISPLAY ORDER
// =========================================================================

function deterministicShuffle<T>(arr: T[], seedStr: string): T[] {
  const copy = [...arr];
  let seed = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    seed ^= seedStr.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  for (let i = copy.length - 1; i > 0; i -= 1) {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822519);
    const j = Math.abs(seed) % (i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  // Ensure sequence order isn't accidentally already identical when length >= 2
  if (copy.length >= 2 && copy.every((item, idx) => item === arr[idx])) {
    const first = copy.shift()!;
    copy.push(first);
  }
  return copy;
}

// =========================================================================
// SUB-ENGINE 1: DRAG MATCH BUCKETS (60FPS POINTER GHOST + TAP FALLBACK)
// =========================================================================

interface DragGhostPayload {
  id: string;
  label: string;
  width: number;
}

const DragMatchBucketsEngine: React.FC<{
  spec: DragMatchBucketsExerciseSpec;
  placements: Record<string, string | null>;
  gradeResult: InteractiveGradeResult | null;
  onChange: (next: Record<string, string | null>) => void;
}> = ({ spec, placements, gradeResult, onChange }) => {
  const shuffledCards = useMemo(
    () => deterministicShuffle(spec.cards, spec.id),
    [spec.cards, spec.id]
  );

  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [draggingCard, setDraggingCard] = useState<DragGhostPayload | null>(null);
  const [hoveredBucketId, setHoveredBucketId] = useState<string | null>(null);

  const ghostRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const dragPosRef = useRef<{ x: number; y: number; offsetX: number; offsetY: number }>({
    x: 0,
    y: 0,
    offsetX: 0,
    offsetY: 0,
  });
  const startPointRef = useRef<{ x: number; y: number; moved: boolean; cardId: string | null }>({
    x: 0,
    y: 0,
    moved: false,
    cardId: null,
  });

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const syncGhostTransform = useCallback(() => {
    rafRef.current = null;
    if (!ghostRef.current) return;
    const { x, y, offsetX, offsetY } = dragPosRef.current;
    ghostRef.current.style.transform = `translate3d(${Math.round(x - offsetX)}px, ${Math.round(
      y - offsetY
    )}px, 0) scale(1.03)`;
  }, []);

  const findBucketAtPoint = (clientX: number, clientY: number): string | null => {
    if (typeof document === 'undefined' || typeof document.elementsFromPoint !== 'function') {
      return null;
    }
    const elements = document.elementsFromPoint(clientX, clientY);
    for (const el of elements) {
      const target = (el as HTMLElement).closest?.('[data-drop-bucket]');
      if (target) {
        return target.getAttribute('data-drop-bucket');
      }
    }
    return null;
  };

  const assignCardToBucket = useCallback(
    (cardId: string, bucketId: string | null) => {
      safePlaySfx('click');
      triggerHaptic(12);
      onChange({ ...placements, [cardId]: bucketId });
      setSelectedCardId(null);
    },
    [onChange, placements]
  );

  const handleChipPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    cardId: string,
    cardText: string
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    startPointRef.current = {
      x: e.clientX,
      y: e.clientY,
      moved: false,
      cardId,
    };
    dragPosRef.current = {
      x: e.clientX,
      y: e.clientY,
      offsetX: Math.min(rect.width / 2, Math.max(20, e.clientX - rect.left)),
      offsetY: Math.min(rect.height / 2, Math.max(16, e.clientY - rect.top)),
    };
    setDraggingCard({ id: cardId, label: cardText, width: Math.min(280, Math.max(140, rect.width)) });
    triggerHaptic(10);
  };

  const handleChipPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!startPointRef.current.cardId) return;
    const dx = e.clientX - startPointRef.current.x;
    const dy = e.clientY - startPointRef.current.y;
    if (Math.hypot(dx, dy) > 6) {
      startPointRef.current.moved = true;
    }
    dragPosRef.current.x = e.clientX;
    dragPosRef.current.y = e.clientY;
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(syncGhostTransform);
    }
    const overBucket = findBucketAtPoint(e.clientX, e.clientY);
    if (overBucket !== hoveredBucketId) {
      setHoveredBucketId(overBucket);
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLButtonElement>, cardId: string) => {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    const wasMoved = startPointRef.current.moved;
    startPointRef.current.cardId = null;
    setDraggingCard(null);
    setHoveredBucketId(null);

    if (wasMoved) {
      const targetBucket = findBucketAtPoint(e.clientX, e.clientY);
      if (targetBucket === '__tray__') {
        assignCardToBucket(cardId, null);
      } else if (targetBucket) {
        assignCardToBucket(cardId, targetBucket);
      }
    } else {
      // Tap-to-Select fallback!
      safePlaySfx('click');
      setSelectedCardId((prev) => (prev === cardId ? null : cardId));
    }
  };

  const unassignedCards = shuffledCards.filter((c) => !placements[c.id]);
  const selectedCardObj = spec.cards.find((c) => c.id === selectedCardId) || null;

  return (
    <div className="space-y-4">
      {/* Selected helper banner for Tap-to-Select */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-muted/50 px-3 py-2 text-xs text-ink-secondary">
        <span className="inline-flex items-center gap-1.5">
          <Hand className="h-3.5 w-3.5 shrink-0 text-accent-600" />
          {selectedCardObj ? (
            <span>
              Đang chọn: <strong className="text-ink"><MathText text={selectedCardObj.text} /></strong> — chạm vào nhóm bên dưới để thả vào.
            </span>
          ) : (
            <span>Kéo thả từng thẻ vào nhóm đúng, hoặc chạm để chọn rồi chạm vào nhóm.</span>
          )}
        </span>
        {selectedCardObj && (
          <button
            type="button"
            onClick={() => setSelectedCardId(null)}
            className="font-semibold text-accent-600 hover:underline"
          >
            Bỏ chọn
          </button>
        )}
      </div>

      {/* Unassigned Card Pool */}
      <div
        data-drop-bucket="__tray__"
        onClick={() => {
          if (selectedCardId && placements[selectedCardId]) {
            assignCardToBucket(selectedCardId, null);
          }
        }}
        className={`min-h-[64px] rounded-2xl border border-dashed p-3 transition-colors ${
          hoveredBucketId === '__tray__'
            ? 'border-accent-500 bg-accent-500/10'
            : 'border-line-strong bg-surface-muted/35'
        }`}
      >
        <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-ink-muted">
          Thẻ cần phân loại ({unassignedCards.length})
        </p>
        {unassignedCards.length === 0 ? (
          <p className="text-xs italic text-ink-muted">
            Bạn đã xếp toàn bộ thẻ vào các nhóm — nhấn &ldquo;Kiểm tra đáp án&rdquo; để chấm ngay!
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {unassignedCards.map((card) => {
              const isSelected = selectedCardId === card.id;
              const isBeingDragged = draggingCard?.id === card.id;
              const status = gradeResult?.itemStatus[card.id];
              return (
                <button
                  key={card.id}
                  type="button"
                  style={{ touchAction: 'none' }}
                  onPointerDown={(e) => handleChipPointerDown(e, card.id, card.text)}
                  onPointerMove={handleChipPointerMove}
                  onPointerUp={(e) => finishDrag(e, card.id)}
                  onPointerCancel={(e) => finishDrag(e, card.id)}
                  className={`inline-flex min-h-[44px] max-w-full cursor-grab select-none items-center gap-1.5 rounded-xl border px-3 py-2 text-left text-xs font-semibold shadow-sm transition-transform active:cursor-grabbing ${
                    isBeingDragged
                      ? 'opacity-40'
                      : isSelected
                      ? 'border-accent-600 bg-accent-600 text-white ring-2 ring-accent-400/50'
                      : status === 'missing'
                      ? 'border-amber-500 bg-amber-500/10 text-ink'
                      : 'border-line bg-surface text-ink hover:border-accent-500'
                  }`}
                >
                  <GripVertical className="h-3.5 w-3.5 shrink-0 opacity-60" />
                  <span className="break-words">
                    <MathText text={card.text} />
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Drop Target Buckets */}
      <div
        className={`grid grid-cols-1 gap-3 ${
          spec.buckets.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'
        }`}
      >
        {spec.buckets.map((bucket) => {
          const cardsInBucket = spec.cards.filter((c) => placements[c.id] === bucket.id);
          const isHovered = hoveredBucketId === bucket.id;
          return (
            <div
              key={bucket.id}
              data-drop-bucket={bucket.id}
              role="button"
              tabIndex={0}
              onClick={() => {
                if (selectedCardId) {
                  assignCardToBucket(selectedCardId, bucket.id);
                }
              }}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && selectedCardId) {
                  e.preventDefault();
                  assignCardToBucket(selectedCardId, bucket.id);
                }
              }}
              className={`min-h-[120px] rounded-2xl border-2 p-3.5 transition-all ${
                isHovered
                  ? 'scale-[1.01] border-accent-500 bg-accent-500/10 ring-2 ring-accent-500/30'
                  : selectedCardId
                  ? 'cursor-pointer border-accent-400/70 bg-surface hover:border-accent-600 hover:bg-accent-500/5'
                  : 'border-line bg-surface'
              }`}
            >
              <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-line/70 pb-2">
                <h5 className="text-xs font-extrabold text-ink">
                  <MathText text={bucket.label} />
                </h5>
                <span className="rounded-full bg-surface-muted px-2 py-0.5 font-mono text-[10px] font-bold text-ink-muted">
                  {cardsInBucket.length}
                </span>
              </div>

              {cardsInBucket.length === 0 ? (
                <p className="py-4 text-center text-xs text-ink-muted">
                  {selectedCardId ? 'Chạm vào đây để thả thẻ đang chọn' : 'Thả thẻ vào nhóm này'}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {cardsInBucket.map((card) => {
                    const status = gradeResult?.itemStatus[card.id];
                    const isSelected = selectedCardId === card.id;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        style={{ touchAction: 'none' }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          handleChipPointerDown(e, card.id, card.text);
                        }}
                        onPointerMove={handleChipPointerMove}
                        onPointerUp={(e) => {
                          e.stopPropagation();
                          finishDrag(e, card.id);
                        }}
                        onPointerCancel={(e) => {
                          e.stopPropagation();
                          finishDrag(e, card.id);
                        }}
                        className={`inline-flex min-h-[40px] max-w-full cursor-grab select-none items-center gap-1.5 rounded-xl border px-3 py-1.5 text-left text-xs font-semibold transition-colors ${
                          status === 'correct'
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-900 dark:text-emerald-200'
                            : status === 'wrong'
                            ? 'border-rose-500 bg-rose-500/15 text-rose-900 dark:text-rose-200'
                            : isSelected
                            ? 'border-accent-600 bg-accent-600 text-white'
                            : 'border-accent-500/40 bg-accent-500/10 text-ink'
                        }`}
                      >
                        {status === 'correct' && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
                        {status === 'wrong' && <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-600" />}
                        <span className="break-words">
                          <MathText text={card.text} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 60FPS Floating Drag Ghost */}
      {draggingCard && (
        <div
          ref={ghostRef}
          style={{
            width: draggingCard.width,
            transform: `translate3d(${Math.round(
              dragPosRef.current.x - dragPosRef.current.offsetX
            )}px, ${Math.round(dragPosRef.current.y - dragPosRef.current.offsetY)}px, 0) scale(1.03)`,
            willChange: 'transform',
          }}
          className="pointer-events-none fixed left-0 top-0 z-[120] flex items-center gap-1.5 rounded-xl border-2 border-accent-500 bg-surface px-3 py-2 text-xs font-bold text-ink shadow-xl"
        >
          <GripVertical className="h-3.5 w-3.5 shrink-0 text-accent-600" />
          <span className="truncate">
            <MathText text={draggingCard.label} />
          </span>
        </div>
      )}
    </div>
  );
};

// =========================================================================
// SUB-ENGINE 2: CLOZE & SEQUENCE ENGINE (DRAG + TAP + UP/DOWN)
// =========================================================================

const ClozeSequenceEngine: React.FC<{
  spec: ClozeSequenceExerciseSpec;
  order: Array<string | null>;
  gradeResult: InteractiveGradeResult | null;
  onChange: (next: Array<string | null>) => void;
}> = ({ spec, order, gradeResult, onChange }) => {
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [hoveredSlotIdx, setHoveredSlotIdx] = useState<number | null>(null);
  const ghostRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const posRef = useRef({ x: 0, y: 0, offsetX: 60, offsetY: 20 });
  const startRef = useRef({ x: 0, y: 0, moved: false, tileId: null as string | null });

  const tileById = useMemo(() => new Map(spec.tiles.map((t) => [t.id, t])), [spec.tiles]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const syncGhost = useCallback(() => {
    rafRef.current = null;
    if (!ghostRef.current) return;
    const { x, y, offsetX, offsetY } = posRef.current;
    ghostRef.current.style.transform = `translate3d(${Math.round(x - offsetX)}px, ${Math.round(
      y - offsetY
    )}px, 0) scale(1.03)`;
  }, []);

  const findSlotAtPoint = (clientX: number, clientY: number): number | null => {
    if (typeof document === 'undefined' || typeof document.elementsFromPoint !== 'function') {
      return null;
    }
    const els = document.elementsFromPoint(clientX, clientY);
    for (const el of els) {
      const target = (el as HTMLElement).closest?.('[data-drop-slot]');
      if (target) {
        const idx = Number(target.getAttribute('data-drop-slot'));
        if (Number.isInteger(idx)) return idx;
      }
    }
    return null;
  };

  if (spec.mode === 'sequence') {
    const seqIds = order.filter((id): id is string => Boolean(id));

    const moveItem = (fromIdx: number, toIdx: number) => {
      if (toIdx < 0 || toIdx >= seqIds.length || fromIdx === toIdx) return;
      safePlaySfx('click');
      triggerHaptic(10);
      const next = [...seqIds];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      onChange(next);
    };

    const handleSeqPointerDown = (
      e: React.PointerEvent<HTMLDivElement>,
      tileId: string
    ) => {
      const rect = e.currentTarget.getBoundingClientRect();
      e.currentTarget.setPointerCapture(e.pointerId);
      startRef.current = { x: e.clientX, y: e.clientY, moved: false, tileId };
      posRef.current = {
        x: e.clientX,
        y: e.clientY,
        offsetX: Math.min(rect.width / 2, 80),
        offsetY: rect.height / 2,
      };
      setDraggingId(tileId);
      triggerHaptic(10);
    };

    const handleSeqPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (!startRef.current.tileId) return;
      if (Math.hypot(e.clientX - startRef.current.x, e.clientY - startRef.current.y) > 5) {
        startRef.current.moved = true;
      }
      posRef.current.x = e.clientX;
      posRef.current.y = e.clientY;
      if (rafRef.current === null) rafRef.current = requestAnimationFrame(syncGhost);
      const idx = findSlotAtPoint(e.clientX, e.clientY);
      if (idx !== hoveredSlotIdx) setHoveredSlotIdx(idx);
    };

    const handleSeqPointerUp = (e: React.PointerEvent<HTMLDivElement>, fromIdx: number) => {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      const moved = startRef.current.moved;
      startRef.current.tileId = null;
      setDraggingId(null);
      setHoveredSlotIdx(null);
      if (moved) {
        const dropIdx = findSlotAtPoint(e.clientX, e.clientY);
        if (dropIdx !== null && dropIdx !== fromIdx) {
          moveItem(fromIdx, dropIdx);
        }
      }
    };

    const draggedTile = draggingId ? tileById.get(draggingId) : null;

    return (
      <div className="space-y-2.5">
        {seqIds.map((tileId, idx) => {
          const tile = tileById.get(tileId);
          if (!tile) return null;
          const st = gradeResult?.itemStatus[String(idx)];
          const isHovered = hoveredSlotIdx === idx && draggingId && draggingId !== tileId;
          return (
            <div
              key={tileId}
              data-drop-slot={idx}
              className={`flex items-center justify-between gap-2.5 rounded-xl border p-2.5 transition-all ${
                isHovered
                  ? 'border-accent-500 bg-accent-500/10 ring-2 ring-accent-500/30'
                  : st === 'correct'
                  ? 'border-emerald-500 bg-emerald-500/10'
                  : st === 'wrong'
                  ? 'border-rose-500 bg-rose-500/10'
                  : 'border-line bg-surface'
              }`}
            >
              <div
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => handleSeqPointerDown(e, tileId)}
                onPointerMove={handleSeqPointerMove}
                onPointerUp={(e) => handleSeqPointerUp(e, idx)}
                onPointerCancel={(e) => handleSeqPointerUp(e, idx)}
                className="flex min-h-[44px] min-w-0 flex-1 cursor-grab select-none items-center gap-2.5 active:cursor-grabbing"
              >
                <GripVertical className="h-4 w-4 shrink-0 text-ink-muted" />
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-accent-600/15 font-mono text-xs font-extrabold text-accent-700 dark:text-accent-300">
                  {idx + 1}
                </span>
                <span className="min-w-0 flex-1 break-words text-xs font-semibold text-ink sm:text-sm">
                  <MathText text={tile.text} />
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveItem(idx, idx - 1)}
                  aria-label="Chuyển bước này lên trên"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-surface-muted text-ink transition-colors hover:border-accent-500 disabled:opacity-35"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={idx === seqIds.length - 1}
                  onClick={() => moveItem(idx, idx + 1)}
                  aria-label="Chuyển bước này xuống dưới"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-surface-muted text-ink transition-colors hover:border-accent-500 disabled:opacity-35"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        })}

        {draggedTile && (
          <div
            ref={ghostRef}
            style={{
              transform: `translate3d(${Math.round(posRef.current.x - 80)}px, ${Math.round(
                posRef.current.y - 20
              )}px, 0) scale(1.03)`,
              willChange: 'transform',
            }}
            className="pointer-events-none fixed left-0 top-0 z-[120] max-w-[300px] rounded-xl border-2 border-accent-500 bg-surface px-3 py-2 text-xs font-bold text-ink shadow-xl"
          >
            <MathText text={draggedTile.text} />
          </div>
        )}
      </div>
    );
  }

  // CLOZE MODE
  const placedSet = new Set(order.filter((id): id is string => Boolean(id)));
  const availableTiles = spec.tiles.filter((t) => !placedSet.has(t.id));
  const segments =
    spec.template_segments && spec.template_segments.length >= spec.correct_order.length + 1
      ? spec.template_segments
      : Array.from({ length: spec.correct_order.length + 1 }, (_, i) =>
          i === 0 ? 'Hoàn thiện biểu thức: ' : i === spec.correct_order.length ? '.' : ' '
        );

  const placeTileInSlot = (slotIdx: number, tileId: string) => {
    safePlaySfx('click');
    triggerHaptic(12);
    const next = [...order];
    // Remove tile from any previous slot
    for (let i = 0; i < next.length; i += 1) {
      if (next[i] === tileId) next[i] = null;
    }
    next[slotIdx] = tileId;
    onChange(next);
    setSelectedTileId(null);
  };

  const clearSlot = (slotIdx: number) => {
    if (!order[slotIdx]) return;
    safePlaySfx('click');
    const next = [...order];
    next[slotIdx] = null;
    onChange(next);
  };

  const handleClozeChipDown = (e: React.PointerEvent<HTMLButtonElement>, tileId: string) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    startRef.current = { x: e.clientX, y: e.clientY, moved: false, tileId };
    posRef.current = {
      x: e.clientX,
      y: e.clientY,
      offsetX: rect.width / 2,
      offsetY: rect.height / 2,
    };
    setDraggingId(tileId);
  };

  const handleClozeChipMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!startRef.current.tileId) return;
    if (Math.hypot(e.clientX - startRef.current.x, e.clientY - startRef.current.y) > 6) {
      startRef.current.moved = true;
    }
    posRef.current.x = e.clientX;
    posRef.current.y = e.clientY;
    if (rafRef.current === null) rafRef.current = requestAnimationFrame(syncGhost);
    const idx = findSlotAtPoint(e.clientX, e.clientY);
    if (idx !== hoveredSlotIdx) setHoveredSlotIdx(idx);
  };

  const handleClozeChipUp = (e: React.PointerEvent<HTMLButtonElement>, tileId: string) => {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    const moved = startRef.current.moved;
    startRef.current.tileId = null;
    setDraggingId(null);
    setHoveredSlotIdx(null);

    if (moved) {
      const slotIdx = findSlotAtPoint(e.clientX, e.clientY);
      if (slotIdx !== null) {
        placeTileInSlot(slotIdx, tileId);
      }
    } else {
      // Tap-to-Select OR quick-fill first empty slot if double-tapped
      if (selectedTileId === tileId) {
        const firstEmpty = order.findIndex((v) => !v);
        if (firstEmpty >= 0) {
          placeTileInSlot(firstEmpty, tileId);
        } else {
          setSelectedTileId(null);
        }
      } else {
        safePlaySfx('click');
        setSelectedTileId(tileId);
      }
    }
  };

  const draggedTile = draggingId ? tileById.get(draggingId) : null;

  return (
    <div className="space-y-4">
      {/* Inline Formula / Sentence with interactive blanks */}
      <div className="rounded-2xl border border-line bg-surface p-4 text-sm leading-loose text-ink">
        <div className="flex flex-wrap items-center gap-y-2">
          {spec.correct_order.map((_, slotIdx) => {
            const placedId = order[slotIdx];
            const placedTile = placedId ? tileById.get(placedId) : null;
            const st = gradeResult?.itemStatus[String(slotIdx)];
            const isHover = hoveredSlotIdx === slotIdx;
            return (
              <React.Fragment key={slotIdx}>
                {segments[slotIdx] && (
                  <span className="mr-1.5">
                    <MathText text={segments[slotIdx]} />
                  </span>
                )}
                <button
                  type="button"
                  data-drop-slot={slotIdx}
                  onClick={() => {
                    if (selectedTileId) {
                      placeTileInSlot(slotIdx, selectedTileId);
                    } else if (placedId) {
                      clearSlot(slotIdx);
                    }
                  }}
                  className={`mx-1 inline-flex min-h-[40px] min-w-[84px] items-center justify-center rounded-xl border-2 px-3 py-1 text-xs font-bold transition-all ${
                    isHover
                      ? 'scale-105 border-accent-500 bg-accent-500/15 ring-2 ring-accent-400/40'
                      : st === 'correct'
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                      : st === 'wrong'
                      ? 'border-rose-500 bg-rose-500/15 text-rose-800 dark:text-rose-200'
                      : placedTile
                      ? 'border-accent-500 bg-accent-500/10 text-ink hover:bg-rose-500/10'
                      : selectedTileId
                      ? 'border-dashed border-accent-500 bg-accent-500/5 text-accent-600'
                      : 'border-dashed border-line-strong bg-surface-muted/60 text-ink-muted'
                  }`}
                >
                  {placedTile ? (
                    <MathText text={placedTile.text} />
                  ) : (
                    <span>Ô trống #{slotIdx + 1}</span>
                  )}
                </button>
              </React.Fragment>
            );
          })}
          {segments[spec.correct_order.length] && (
            <span className="ml-1">
              <MathText text={segments[spec.correct_order.length]} />
            </span>
          )}
        </div>
      </div>

      {/* Tile Tray */}
      <div className="rounded-2xl border border-dashed border-line-strong bg-surface-muted/35 p-3">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-ink-muted">
          Kho mảnh ghép ({availableTiles.length}) — kéo vào ô trống hoặc chạm chọn
        </p>
        <div className="flex flex-wrap gap-2">
          {availableTiles.map((tile) => {
            const isSel = selectedTileId === tile.id;
            return (
              <button
                key={tile.id}
                type="button"
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => handleClozeChipDown(e, tile.id)}
                onPointerMove={handleClozeChipMove}
                onPointerUp={(e) => handleClozeChipUp(e, tile.id)}
                onPointerCancel={(e) => handleClozeChipUp(e, tile.id)}
                className={`inline-flex min-h-[44px] cursor-grab select-none items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold shadow-sm transition-colors active:cursor-grabbing ${
                  isSel
                    ? 'border-accent-600 bg-accent-600 text-white ring-2 ring-accent-400/50'
                    : 'border-line bg-surface text-ink hover:border-accent-500'
                }`}
              >
                <GripVertical className="h-3.5 w-3.5 opacity-60" />
                <MathText text={tile.text} />
              </button>
            );
          })}
          {availableTiles.length === 0 && (
            <span className="text-xs italic text-ink-muted">
              Chạm vào bất kỳ ô đã điền để rút mảnh ghép ra nếu muốn đổi.
            </span>
          )}
        </div>
      </div>

      {draggedTile && (
        <div
          ref={ghostRef}
          style={{
            transform: `translate3d(${Math.round(posRef.current.x - 50)}px, ${Math.round(
              posRef.current.y - 20
            )}px, 0) scale(1.03)`,
            willChange: 'transform',
          }}
          className="pointer-events-none fixed left-0 top-0 z-[120] rounded-xl border-2 border-accent-500 bg-surface px-3 py-2 text-xs font-bold text-ink shadow-xl"
        >
          <MathText text={draggedTile.text} />
        </div>
      )}
    </div>
  );
};

// =========================================================================
// SUB-ENGINE 3: 60FPS INTERACTIVE GEOMETRY & GRAPH SANDBOX CANVAS
// =========================================================================

const CANVAS_W = 420;
const CANVAS_H = 280;

const GeometryGraphSandboxEngine: React.FC<{
  spec: GeometryGraphSandboxExerciseSpec;
  params: Record<string, number>;
  gradeResult: InteractiveGradeResult | null;
  onChange: (next: Record<string, number>) => void;
}> = ({ spec, params, gradeResult, onChange }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const activeHandleRef = useRef<string | null>(null);
  const [draggingHandle, setDraggingHandle] = useState<string | null>(null);

  const snap = spec.grid_snap ?? (spec.sandbox_type === 'wave_match' ? 0.25 : 0.5);
  const tol = Math.max(0.05, Number(spec.tolerance) || 0.35);

  // Coordinate bounds by sandbox mode
  const bounds = useMemo(() => {
    if (spec.sandbox_type === 'wave_match') {
      return { xMin: 0, xMax: 4, yMin: -3.5, yMax: 3.5 };
    }
    if (spec.sandbox_type === 'polygon_transform') {
      return { xMin: -2, xMax: 7, yMin: -1, yMax: 6 };
    }
    return { xMin: -6, xMax: 6, yMin: -5, yMax: 5 };
  }, [spec.sandbox_type]);

  const toPxX = useCallback(
    (x: number) => ((x - bounds.xMin) / (bounds.xMax - bounds.xMin)) * CANVAS_W,
    [bounds]
  );
  const toPxY = useCallback(
    (y: number) => CANVAS_H - ((y - bounds.yMin) / (bounds.yMax - bounds.yMin)) * CANVAS_H,
    [bounds]
  );
  const fromClientPoint = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const vx = ((clientX - rect.left) / rect.width) * CANVAS_W;
      const vy = ((clientY - rect.top) / rect.height) * CANVAS_H;
      const x = bounds.xMin + (vx / CANVAS_W) * (bounds.xMax - bounds.xMin);
      const y = bounds.yMin + ((CANVAS_H - vy) / CANVAS_H) * (bounds.yMax - bounds.yMin);
      return { x, y };
    },
    [bounds]
  );

  const startHandleDrag = (e: React.PointerEvent<SVGGElement>, handleId: string) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    activeHandleRef.current = handleId;
    setDraggingHandle(handleId);
    triggerHaptic(10);
  };

  const moveHandleDrag = (e: React.PointerEvent<SVGGElement>) => {
    const handle = activeHandleRef.current;
    if (!handle) return;
    const pt = fromClientPoint(e.clientX, e.clientY);
    if (!pt) return;

    if (spec.sandbox_type === 'parabola_target') {
      if (handle === 'vertex') {
        const nextH = snapValue(pt.x, snap, -5, 5);
        const nextK = snapValue(pt.y, snap, -4, 4);
        onChange({ ...params, h: nextH, k: nextK });
      } else if (handle === 'curvature') {
        const h = Number(params.h ?? 0);
        const k = Number(params.k ?? 0);
        const rawA = pt.y - k;
        let nextA = snapValue(rawA, 0.25, -2.5, 2.5);
        if (Math.abs(nextA) < 0.25) nextA = rawA >= 0 ? 0.25 : -0.25;
        onChange({ ...params, h, k, a: nextA });
      }
    } else if (spec.sandbox_type === 'polygon_transform') {
      const nextX = snapValue(pt.x, snap, bounds.xMin + 0.5, bounds.xMax - 0.5);
      const nextY = snapValue(pt.y, snap, bounds.yMin + 0.5, bounds.yMax - 0.5);
      if (handle === 'A') onChange({ ...params, ax: nextX, ay: nextY });
      if (handle === 'B') onChange({ ...params, bx: nextX, by: nextY });
      if (handle === 'C') onChange({ ...params, cx: nextX, cy: nextY });
      if (handle === 'D') onChange({ ...params, dx: nextX, dy: nextY });
    } else if (spec.sandbox_type === 'vector_balance') {
      const nextFx = snapValue(pt.x, snap, -5.5, 5.5);
      const nextFy = snapValue(pt.y, snap, -4.5, 4.5);
      onChange({ ...params, fx: nextFx, fy: nextFy });
    } else if (spec.sandbox_type === 'wave_match') {
      if (handle === 'amp') {
        const nextAmp = snapValue(Math.abs(pt.y), 0.25, 0.25, 3.0);
        onChange({ ...params, amplitude: nextAmp });
      } else if (handle === 'freq') {
        // Handle sits at x = 1 / frequency (one full wavelength)
        const safeX = Math.max(0.4, Math.min(3.6, pt.x));
        const rawFreq = 1 / safeX;
        const nextFreq = snapValue(rawFreq, 0.25, 0.5, 2.5);
        onChange({ ...params, frequency: nextFreq });
      }
    }
  };

  const endHandleDrag = (e: React.PointerEvent<SVGGElement>) => {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    if (activeHandleRef.current) {
      safePlaySfx('click');
    }
    activeHandleRef.current = null;
    setDraggingHandle(null);
  };

  // Grid lines
  const xTicks = useMemo(() => {
    const arr: number[] = [];
    for (let x = Math.ceil(bounds.xMin); x <= Math.floor(bounds.xMax); x += 1) arr.push(x);
    return arr;
  }, [bounds]);
  const yTicks = useMemo(() => {
    const arr: number[] = [];
    for (let y = Math.ceil(bounds.yMin); y <= Math.floor(bounds.yMax); y += 1) arr.push(y);
    return arr;
  }, [bounds]);

  // Mode-specific live HUD & SVG paths
  const parabolaData = useMemo(() => {
    if (spec.sandbox_type !== 'parabola_target') return null;
    const a = Number(params.a ?? 1);
    const h = Number(params.h ?? 0);
    const k = Number(params.k ?? 0);
    const pts: string[] = [];
    let pen = false;
    for (let i = 0; i <= 140; i += 1) {
      const x = bounds.xMin + ((bounds.xMax - bounds.xMin) * i) / 140;
      const y = a * (x - h) * (x - h) + k;
      if (y < bounds.yMin - 3 || y > bounds.yMax + 3) {
        pen = false;
        continue;
      }
      pts.push(`${pen ? 'L' : 'M'}${toPxX(x).toFixed(1)},${toPxY(y).toFixed(1)}`);
      pen = true;
    }
    const b = roundTo(-2 * a * h, 2);
    const c = roundTo(a * h * h + k, 2);
    const formatSigned = (n: number, suffix: string) =>
      n === 0 ? '' : n > 0 ? ` + ${n}${suffix}` : ` - ${Math.abs(n)}${suffix}`;
    const expandedEq = `y = ${roundTo(a, 2)}x^2${formatSigned(b, 'x')}${formatSigned(c, '')}`;
    const targetPts = (spec.target_points || []).map(([tx, ty]) => ({
      tx,
      ty,
      hit: Math.abs(a * (tx - h) * (tx - h) + k - ty) <= tol,
    }));
    return { a, h, k, pathD: pts.join(' '), expandedEq, targetPts };
  }, [spec, params, bounds, toPxX, toPxY, tol]);

  const polygonData = useMemo(() => {
    if (spec.sandbox_type !== 'polygon_transform') return null;
    return computePolygonMetrics(params);
  }, [spec.sandbox_type, params]);

  const vectorData = useMemo(() => {
    if (spec.sandbox_type !== 'vector_balance') return null;
    const f1x = Number(params.f1x ?? spec.initial_params.f1x ?? 3);
    const f1y = Number(params.f1y ?? spec.initial_params.f1y ?? 1);
    const f2x = Number(params.f2x ?? spec.initial_params.f2x ?? -1);
    const f2y = Number(params.f2y ?? spec.initial_params.f2y ?? 2);
    const fx = Number(params.fx ?? 0);
    const fy = Number(params.fy ?? 0);
    const netX = roundTo(f1x + f2x + fx, 2);
    const netY = roundTo(f1y + f2y + fy, 2);
    const netMag = roundTo(Math.hypot(netX, netY), 2);
    const balanced = netMag <= tol;
    return { f1x, f1y, f2x, f2y, fx, fy, netX, netY, netMag, balanced };
  }, [spec, params, tol]);

  const waveData = useMemo(() => {
    if (spec.sandbox_type !== 'wave_match') return null;
    const amp = Number(params.amplitude ?? 1);
    const freq = Number(params.frequency ?? 1);
    const tAmp = Number(spec.target_params.amplitude ?? 2);
    const tFreq = Number(spec.target_params.frequency ?? 1.5);

    const buildWavePath = (A: number, f: number) => {
      const pts: string[] = [];
      for (let i = 0; i <= 160; i += 1) {
        const x = bounds.xMin + ((bounds.xMax - bounds.xMin) * i) / 160;
        const y = A * Math.sin(2 * Math.PI * f * x);
        pts.push(`${i === 0 ? 'M' : 'L'}${toPxX(x).toFixed(1)},${toPxY(y).toFixed(1)}`);
      }
      return pts.join(' ');
    };

    const crestX = 1 / (4 * Math.max(0.25, freq));
    const periodX = Math.min(bounds.xMax - 0.2, 1 / Math.max(0.25, freq));
    return {
      amp,
      freq,
      period: roundTo(1 / Math.max(0.1, freq), 2),
      tAmp,
      tFreq,
      userPath: buildWavePath(amp, freq),
      targetPath: buildWavePath(tAmp, tFreq),
      crestX,
      periodX,
      matched: Math.abs(amp - tAmp) <= tol && Math.abs(freq - tFreq) <= tol,
    };
  }, [spec, params, bounds, toPxX, toPxY, tol]);

  const renderControlHandle = (
    id: string,
    cx: number,
    cy: number,
    label: string,
    color = '#4f46e5'
  ) => {
    const isActive = draggingHandle === id;
    return (
      <g
        key={id}
        style={{ touchAction: 'none', cursor: isActive ? 'grabbing' : 'grab' }}
        onPointerDown={(e) => startHandleDrag(e, id)}
        onPointerMove={moveHandleDrag}
        onPointerUp={endHandleDrag}
        onPointerCancel={endHandleDrag}
      >
        {/* Invisible >=44px touch hit target */}
        <circle cx={cx} cy={cy} r={24} fill="transparent" />
        {/* Soft focus halo */}
        <circle
          cx={cx}
          cy={cy}
          r={isActive ? 16 : 13}
          fill={color}
          fillOpacity={isActive ? 0.26 : 0.14}
        />
        {/* Crisp draggable handle */}
        <circle cx={cx} cy={cy} r={8.5} fill={color} stroke="#ffffff" strokeWidth={2.5} />
        {/* Coordinate/handle tag */}
        <text
          x={cx}
          y={cy - 14}
          textAnchor="middle"
          className="select-none fill-current text-[11px] font-extrabold text-ink"
        >
          {label}
        </text>
      </g>
    );
  };

  return (
    <div className="space-y-3">
      {/* Live Vietnamese HUD */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface-muted/50 px-3 py-2 text-xs">
        {parabolaData && (
          <>
            <span className="rounded-lg bg-surface px-2.5 py-1 font-bold text-accent-700 dark:text-accent-300">
              <MathText text={`$${parabolaData.expandedEq}$`} />
            </span>
            <span className="rounded-lg bg-surface px-2 py-1 font-mono text-[11px] text-ink">
              Đỉnh I({parabolaData.h}; {parabolaData.k})
            </span>
            <span className="rounded-lg bg-surface px-2 py-1 font-mono text-[11px] text-ink">
              Hệ số a = {parabolaData.a}
            </span>
            {parabolaData.targetPts.length > 0 && (
              <span className="ml-auto font-bold text-emerald-600 dark:text-emerald-400">
                Đi qua {parabolaData.targetPts.filter((p) => p.hit).length}/{parabolaData.targetPts.length} điểm mục tiêu
              </span>
            )}
          </>
        )}

        {polygonData && (
          <>
            <span className="rounded-lg bg-surface px-2.5 py-1 font-bold text-accent-700 dark:text-accent-300">
              Diện tích S = {polygonData.area}
            </span>
            <span className="rounded-lg bg-surface px-2 py-1 font-mono text-[11px] text-ink">
              Chu vi P = {polygonData.perimeter}
            </span>
            {polygonData.edges.map((ed) => (
              <span key={ed.name} className="rounded-lg bg-surface px-2 py-1 font-mono text-[11px] text-ink-secondary">
                {ed.name}={ed.length}
              </span>
            ))}
            {polygonData.anglesDeg.map((an) => (
              <span key={an.label} className="rounded-lg bg-surface px-2 py-1 font-mono text-[11px] text-ink-secondary">
                ∠{an.label}={an.deg}°
              </span>
            ))}
          </>
        )}

        {vectorData && (
          <>
            <span className="rounded-lg bg-surface px-2.5 py-1 font-mono text-[11px] font-bold text-accent-700 dark:text-accent-300">
              Lực kéo F = ({vectorData.fx}; {vectorData.fy})
            </span>
            <span
              className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-bold ${
                vectorData.balanced
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
              }`}
            >
              Hợp lực ΣF = ({vectorData.netX}; {vectorData.netY}) · |ΣF| = {vectorData.netMag}
            </span>
          </>
        )}

        {waveData && (
          <>
            <span className="rounded-lg bg-surface px-2.5 py-1 font-mono text-[11px] font-bold text-accent-700 dark:text-accent-300">
              Biên độ A = {waveData.amp}
            </span>
            <span className="rounded-lg bg-surface px-2.5 py-1 font-mono text-[11px] font-bold text-sky-700 dark:text-sky-300">
              Tần số f = {waveData.freq} Hz (T = {waveData.period}s)
            </span>
            {waveData.matched && (
              <span className="ml-auto rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-bold text-emerald-700 dark:text-emerald-300">
                Đã khớp sóng mẫu!
              </span>
            )}
          </>
        )}
      </div>

      {/* Interactive Responsive Coordinate Canvas */}
      <div
        className={`overflow-hidden rounded-2xl border bg-surface p-2 transition-colors ${
          gradeResult?.passed
            ? 'border-emerald-500 ring-2 ring-emerald-500/20'
            : gradeResult && !gradeResult.passed
            ? 'border-rose-400 ring-2 ring-rose-500/15'
            : 'border-line'
        }`}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
          className="h-60 w-full select-none sm:h-72"
          role="img"
          aria-label={spec.title}
        >
          <defs>
            <marker id="arrow-muted" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
              <path d="M0,0 L7,3 L0,6 Z" fill="#64748b" />
            </marker>
            <marker id="arrow-accent" markerWidth="9" markerHeight="9" refX="7" refY="3.5" orient="auto">
              <path d="M0,0 L8,3.5 L0,7 Z" fill="#4f46e5" />
            </marker>
            <marker id="arrow-net" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
              <path d="M0,0 L7,3 L0,6 Z" fill="#f59e0b" />
            </marker>
          </defs>

          {/* Grid */}
          {xTicks.map((x) => {
            const px = toPxX(x);
            const isAxis = x === 0;
            return (
              <g key={`gx_${x}`}>
                <line
                  x1={px}
                  y1={0}
                  x2={px}
                  y2={CANVAS_H}
                  stroke="currentColor"
                  className={isAxis ? 'text-ink-muted/70' : 'text-line/70'}
                  strokeWidth={isAxis ? 1.5 : 0.7}
                />
                {x !== 0 && (
                  <text
                    x={px + 2}
                    y={Math.min(CANVAS_H - 6, Math.max(12, toPxY(0) + 12))}
                    className="fill-current text-[9px] text-ink-muted"
                  >
                    {x}
                  </text>
                )}
              </g>
            );
          })}
          {yTicks.map((y) => {
            const py = toPxY(y);
            const isAxis = y === 0;
            return (
              <g key={`gy_${y}`}>
                <line
                  x1={0}
                  y1={py}
                  x2={CANVAS_W}
                  y2={py}
                  stroke="currentColor"
                  className={isAxis ? 'text-ink-muted/70' : 'text-line/70'}
                  strokeWidth={isAxis ? 1.5 : 0.7}
                />
                {y !== 0 && (
                  <text
                    x={Math.min(CANVAS_W - 14, Math.max(4, toPxX(0) + 4))}
                    y={py - 3}
                    className="fill-current text-[9px] text-ink-muted"
                  >
                    {y}
                  </text>
                )}
              </g>
            );
          })}

          {/* MODE A: PARABOLA TARGET */}
          {parabolaData && (
            <>
              <path
                d={parabolaData.pathD}
                fill="none"
                stroke="#4f46e5"
                strokeWidth={3}
                strokeLinecap="round"
              />
              {parabolaData.targetPts.map((pt, idx) => (
                <g key={`tpt_${idx}`}>
                  <circle
                    cx={toPxX(pt.tx)}
                    cy={toPxY(pt.ty)}
                    r={11}
                    fill={pt.hit ? '#10b981' : '#f59e0b'}
                    fillOpacity={0.22}
                  />
                  <circle
                    cx={toPxX(pt.tx)}
                    cy={toPxY(pt.ty)}
                    r={5.5}
                    fill={pt.hit ? '#10b981' : '#f59e0b'}
                    stroke="#ffffff"
                    strokeWidth={2}
                  />
                </g>
              ))}
              {renderControlHandle(
                'vertex',
                toPxX(parabolaData.h),
                toPxY(parabolaData.k),
                `I(${parabolaData.h};${parabolaData.k})`,
                '#4f46e5'
              )}
              {renderControlHandle(
                'curvature',
                toPxX(parabolaData.h + 1),
                toPxY(parabolaData.k + parabolaData.a),
                `a=${parabolaData.a}`,
                '#0ea5e9'
              )}
            </>
          )}

          {/* MODE B: POLYGON TRANSFORM */}
          {polygonData && (
            <>
              <polygon
                points={polygonData.vertices
                  .map((v) => `${toPxX(v.x).toFixed(1)},${toPxY(v.y).toFixed(1)}`)
                  .join(' ')}
                fill="#4f46e5"
                fillOpacity={0.14}
                stroke="#4f46e5"
                strokeWidth={2.5}
              />
              {polygonData.vertices.map((v) =>
                renderControlHandle(
                  v.label,
                  toPxX(v.x),
                  toPxY(v.y),
                  `${v.label}(${v.x};${v.y})`,
                  v.label === 'C' ? '#0ea5e9' : '#4f46e5'
                )
              )}
            </>
          )}

          {/* MODE C: VECTOR BALANCE */}
          {vectorData && (
            <>
              {/* Fixed forces F1, F2 */}
              <line
                x1={toPxX(0)}
                y1={toPxY(0)}
                x2={toPxX(vectorData.f1x)}
                y2={toPxY(vectorData.f1y)}
                stroke="#64748b"
                strokeWidth={2.5}
                markerEnd="url(#arrow-muted)"
              />
              <text
                x={toPxX(vectorData.f1x) + 6}
                y={toPxY(vectorData.f1y) - 6}
                className="fill-current text-[10px] font-bold text-ink-secondary"
              >
                F₁({vectorData.f1x};{vectorData.f1y})
              </text>

              <line
                x1={toPxX(0)}
                y1={toPxY(0)}
                x2={toPxX(vectorData.f2x)}
                y2={toPxY(vectorData.f2y)}
                stroke="#64748b"
                strokeWidth={2.5}
                markerEnd="url(#arrow-muted)"
              />
              <text
                x={toPxX(vectorData.f2x) + 6}
                y={toPxY(vectorData.f2y) - 6}
                className="fill-current text-[10px] font-bold text-ink-secondary"
              >
                F₂({vectorData.f2x};{vectorData.f2y})
              </text>

              {/* Live Net Force Vector */}
              {!vectorData.balanced && (
                <line
                  x1={toPxX(0)}
                  y1={toPxY(0)}
                  x2={toPxX(vectorData.netX)}
                  y2={toPxY(vectorData.netY)}
                  stroke="#f59e0b"
                  strokeWidth={2.2}
                  strokeDasharray="5 4"
                  markerEnd="url(#arrow-net)"
                />
              )}

              {/* User draggable force F */}
              <line
                x1={toPxX(0)}
                y1={toPxY(0)}
                x2={toPxX(vectorData.fx)}
                y2={toPxY(vectorData.fy)}
                stroke="#4f46e5"
                strokeWidth={3}
                markerEnd="url(#arrow-accent)"
              />
              {renderControlHandle(
                'force',
                toPxX(vectorData.fx),
                toPxY(vectorData.fy),
                `F(${vectorData.fx};${vectorData.fy})`,
                vectorData.balanced ? '#10b981' : '#4f46e5'
              )}
            </>
          )}

          {/* MODE D: WAVE MATCH */}
          {waveData && (
            <>
              <path
                d={waveData.targetPath}
                fill="none"
                stroke="#f59e0b"
                strokeWidth={2.4}
                strokeDasharray="7 5"
              />
              <path
                d={waveData.userPath}
                fill="none"
                stroke={waveData.matched ? '#10b981' : '#4f46e5'}
                strokeWidth={3}
                strokeLinecap="round"
              />
              {renderControlHandle(
                'amp',
                toPxX(waveData.crestX),
                toPxY(waveData.amp),
                `A=${waveData.amp}`,
                '#4f46e5'
              )}
              {renderControlHandle(
                'freq',
                toPxX(waveData.periodX),
                toPxY(0),
                `f=${waveData.freq}`,
                '#0ea5e9'
              )}
            </>
          )}
        </svg>
      </div>

      {/* Accessibility & Precision Quick Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
        <span className="inline-flex items-center gap-1">
          <Target className="h-3.5 w-3.5 text-accent-600" />
          Chạm và kéo các điểm tròn trên khung hình để thay đổi trực tiếp.
        </span>
        {spec.sandbox_type === 'parabola_target' && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onChange({ ...params, a: snapValue((params.a ?? 1) - 0.25, 0.25, -2.5, 2.5) })}
              className="rounded-lg border border-line bg-surface px-2 py-1 font-mono font-bold text-ink hover:border-accent-500"
            >
              a -
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...params, a: snapValue((params.a ?? 1) + 0.25, 0.25, -2.5, 2.5) })}
              className="rounded-lg border border-line bg-surface px-2 py-1 font-mono font-bold text-ink hover:border-accent-500"
            >
              a +
            </button>
          </div>
        )}
        {spec.sandbox_type === 'wave_match' && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onChange({ ...params, amplitude: snapValue((params.amplitude ?? 1) + 0.25, 0.25, 0.25, 3) })
              }
              className="rounded-lg border border-line bg-surface px-2 py-1 font-mono font-bold text-ink hover:border-accent-500"
            >
              A +
            </button>
            <button
              type="button"
              onClick={() =>
                onChange({ ...params, frequency: snapValue((params.frequency ?? 1) + 0.25, 0.25, 0.5, 2.5) })
              }
              className="rounded-lg border border-line bg-surface px-2 py-1 font-mono font-bold text-ink hover:border-accent-500"
            >
              f +
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

// =========================================================================
// MAIN EXPORTED COMPONENT: InteractiveBlockV2
// =========================================================================

export interface InteractiveBlockV2Props {
  spec: InteractiveExerciseSpec;
  subjectLabel?: string;
  topicLabel?: string;
  onGraded?: (result: InteractiveGradeResult) => void;
  className?: string;
}

function createInitialAnswerState(spec: InteractiveExerciseSpec): InteractiveExerciseAnswerState {
  if (spec.kind === 'drag_match_buckets') {
    return { kind: 'drag_match_buckets', placements: {} };
  }
  if (spec.kind === 'cloze_sequence') {
    if (spec.mode === 'sequence') {
      const shuffled = deterministicShuffle(
        spec.tiles.map((t) => t.id),
        spec.id
      );
      return { kind: 'cloze_sequence', order: shuffled };
    }
    return {
      kind: 'cloze_sequence',
      order: Array.from({ length: spec.correct_order.length }, () => null),
    };
  }
  return {
    kind: 'geometry_graph_sandbox',
    params: { ...spec.initial_params },
  };
}

export const InteractiveBlockV2: React.FC<InteractiveBlockV2Props> = ({
  spec,
  subjectLabel = 'Tổng hợp',
  topicLabel,
  onGraded,
  className = '',
}) => {
  const [answerState, setAnswerState] = useState<InteractiveExerciseAnswerState>(() =>
    createInitialAnswerState(spec)
  );
  const [gradeResult, setGradeResult] = useState<InteractiveGradeResult | null>(null);
  const [rewarded, setRewarded] = useState(false);
  const [savedMistake, setSavedMistake] = useState(false);
  const mistakeLoggedRef = useRef(false);

  useEffect(() => {
    setAnswerState(createInitialAnswerState(spec));
    setGradeResult(null);
    setSavedMistake(false);
    mistakeLoggedRef.current = false;
  }, [spec]);

  const kindBadge =
    spec.kind === 'drag_match_buckets'
      ? 'Kéo thả phân loại'
      : spec.kind === 'cloze_sequence'
      ? spec.mode === 'cloze'
        ? 'Lắp ghép công thức'
        : 'Sắp xếp quy trình'
      : 'Tương tác hình khối & đồ thị';

  const handleReset = () => {
    safePlaySfx('click');
    setAnswerState(createInitialAnswerState(spec));
    setGradeResult(null);
  };

  const handleCheck = () => {
    const result = gradeInteractiveExercise(spec, answerState);
    setGradeResult(result);
    onGraded?.(result);

    if (result.passed) {
      safePlaySfx('correct');
      triggerHaptic([15, 30, 20]);
      if (!rewarded) {
        setRewarded(true);
        awardMetaLearnCoin({
          reason: 'practice_combo',
          amount: 15,
          idempotencyKey: `interactive_v2_${spec.id}`,
          label: `Hoàn thành bài tương tác: ${spec.title}`,
        });
      }
    } else {
      safePlaySfx('error');
      triggerHaptic([25, 40, 25]);
      if (!mistakeLoggedRef.current && getAuthToken()) {
        mistakeLoggedRef.current = true;
        saveManualMistake({
          subject: subjectLabel,
          topic: topicLabel || spec.title,
          question_content: `${spec.title}\n${spec.prompt}`,
          correct_answer_display: spec.explanation,
          explanation_snapshot: spec.explanation,
        })
          .then(() => {
            setSavedMistake(true);
          })
          .catch(() => {
            // Non-blocking fallback
          });
      }
    }
  };

  return (
    <div
      className={`space-y-4 rounded-2xl border border-line bg-surface-muted/25 p-4 sm:p-5 ${className}`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-accent-600/15 px-2.5 py-0.5 text-[11px] font-bold text-accent-700 dark:text-accent-300">
              <Sparkles className="h-3 w-3" /> {kindBadge}
            </span>
            {rewarded && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 font-mono text-[11px] font-extrabold text-amber-800 dark:text-amber-300">
                <Zap className="h-3 w-3" /> +15 MLC
              </span>
            )}
          </div>
          <h4 className="break-words text-sm font-extrabold text-ink sm:text-base">
            <MathText text={spec.title} />
          </h4>
          <p className="text-xs leading-relaxed text-ink-secondary">
            <MathText text={spec.prompt} />
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="btn-ghost min-h-[38px] shrink-0 px-2.5 text-xs text-ink-muted hover:text-ink"
          title="Làm mới bài tập này"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Đặt lại
        </button>
      </div>

      {/* Mode Body */}
      {spec.kind === 'drag_match_buckets' && answerState.kind === 'drag_match_buckets' && (
        <DragMatchBucketsEngine
          spec={spec}
          placements={answerState.placements}
          gradeResult={gradeResult}
          onChange={(placements) => {
            setGradeResult(null);
            setAnswerState({ kind: 'drag_match_buckets', placements });
          }}
        />
      )}

      {spec.kind === 'cloze_sequence' && answerState.kind === 'cloze_sequence' && (
        <ClozeSequenceEngine
          spec={spec}
          order={answerState.order}
          gradeResult={gradeResult}
          onChange={(order) => {
            setGradeResult(null);
            setAnswerState({ kind: 'cloze_sequence', order });
          }}
        />
      )}

      {spec.kind === 'geometry_graph_sandbox' && answerState.kind === 'geometry_graph_sandbox' && (
        <GeometryGraphSandboxEngine
          spec={spec}
          params={answerState.params}
          gradeResult={gradeResult}
          onChange={(params) => {
            setGradeResult(null);
            setAnswerState({ kind: 'geometry_graph_sandbox', params });
          }}
        />
      )}

      {/* Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-line/70 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCheck}
            className="btn-accent min-h-[44px] px-5 text-xs font-bold shadow-sm md:min-h-[40px]"
          >
            <CheckCircle2 className="h-4 w-4" />
            Kiểm tra đáp án
          </button>
          {gradeResult && !gradeResult.passed && (
            <button
              type="button"
              onClick={handleReset}
              className="btn-secondary min-h-[44px] px-4 text-xs font-semibold md:min-h-[40px]"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Thử lại
            </button>
          )}
        </div>

        {gradeResult && (
          <span
            className={`font-mono text-xs font-extrabold ${
              gradeResult.passed
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {gradeResult.scorePct}% ({gradeResult.correctCount}/{gradeResult.totalCount})
          </span>
        )}
      </div>

      {/* Instant Feedback & Explanation Banner */}
      {gradeResult && (
        <div
          className={`space-y-2 rounded-xl border p-3.5 text-xs ${
            gradeResult.passed
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-950 dark:text-rose-100'
          }`}
        >
          <div className="flex items-start gap-2 font-bold">
            {gradeResult.passed ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{gradeResult.feedback}</span>
          </div>
          {spec.explanation && (
            <div className="flex items-start gap-2 rounded-lg bg-surface/80 p-2.5 text-ink-secondary">
              <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
              <div className="min-w-0 flex-1 leading-relaxed">
                <strong className="text-ink">Giải thích nhanh: </strong>
                <MathText text={spec.explanation} />
              </div>
            </div>
          )}
          {!gradeResult.passed && savedMistake && (
            <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
              Đã tự động lưu vào Sổ tay câu sai để bạn ôn lại sau 1–3–7 ngày.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
