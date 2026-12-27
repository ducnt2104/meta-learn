import { getWasmSync } from './wasmRuntime';
import type {
  CanonicalExamVisibility,
  ExamPreviewSampleQuestion,
  MyExamStudioItem,
  SpacedRepetitionCard,
} from '@/types';

export type DurationBucketId = 'all' | 'under_15' | '15_45' | '45_90' | 'over_90';

export interface DurationBucketBounds {
  durationMin?: number;
  durationMax?: number;
}

export const DURATION_BUCKET_OPTIONS: Array<{ id: DurationBucketId; label: string }> = [
  { id: 'all', label: 'Mọi thời lượng' },
  { id: 'under_15', label: 'Dưới 15 phút' },
  { id: '15_45', label: '15 – 45 phút' },
  { id: '45_90', label: '45 – 90 phút' },
  { id: 'over_90', label: 'Trên 90 phút' },
];

const studioOp = <T,>(op: string, payload: unknown): T =>
  JSON.parse(getWasmSync().exam_studio_op_json(op, JSON.stringify(payload))) as T;

export function resolveDurationBucketBounds(bucket: DurationBucketId): DurationBucketBounds {
  return studioOp<DurationBucketBounds>('resolve_duration_bounds', { bucket });
}

export function matchesDurationBucket(durationMinutes: number, bucket: DurationBucketId): boolean {
  return studioOp<boolean>('matches_duration_bucket', { durationMinutes, bucket });
}

export function normalizeExamVisibility(raw?: string | null): CanonicalExamVisibility {
  return studioOp<CanonicalExamVisibility>('normalize_visibility', { raw: raw ?? '' });
}

export function examVisibilityLabel(raw?: string | null): string {
  return studioOp<string>('visibility_label', { raw: raw ?? '' });
}

export function examDifficultyLabel(raw?: string | null): string {
  return studioOp<string>('difficulty_label', { raw: raw ?? '' });
}

export function sanitizePreviewSampleQuestion(
  raw: Record<string, unknown>,
  fallbackIndex = 0
): ExamPreviewSampleQuestion {
  return studioOp<ExamPreviewSampleQuestion>('sanitize_preview_question', {
    question: raw,
    fallbackIndex,
  });
}

export function extractExamCodeFromInput(raw: string): string {
  return studioOp<string>('extract_exam_code', { raw });
}

export function removeExamFromList(items: MyExamStudioItem[], examId: string): MyExamStudioItem[] {
  return items.filter((it) => it.id !== examId);
}

export function markExamSoftDeleted(
  items: MyExamStudioItem[],
  examId: string,
  deletedAtIso: string
): MyExamStudioItem[] {
  return items.map((it) => (it.id === examId ? { ...it, deleted_at: deletedAtIso } : it));
}

export function markExamRestored(items: MyExamStudioItem[], examId: string): MyExamStudioItem[] {
  return items.map((it) => (it.id === examId ? { ...it, deleted_at: null } : it));
}

export function isExamInTrash(item: Pick<MyExamStudioItem, 'deleted_at'>): boolean {
  return Boolean(item.deleted_at && item.deleted_at.trim().length > 0);
}

export interface SpacedSessionState {
  cards: SpacedRepetitionCard[];
  currentIndex: number;
  revealed: boolean;
  reviewedCount: number;
  recalledCount: number;
  againCount: number;
  completed: boolean;
}

export function createSpacedSession(cards: SpacedRepetitionCard[]): SpacedSessionState {
  return studioOp<SpacedSessionState>('spaced_create', { cards });
}

export function revealSpacedCard(state: SpacedSessionState): SpacedSessionState {
  return studioOp<SpacedSessionState>('spaced_reveal', { state });
}

export function advanceSpacedSession(
  state: SpacedSessionState,
  quality: number
): SpacedSessionState {
  return studioOp<SpacedSessionState>('spaced_advance', { state, quality });
}

export function formatReviewAnswer(value: unknown, options?: string[]): string {
  return studioOp<string>('format_review_answer', {
    value: value === undefined ? null : value,
    options: options ?? [],
  });
}
