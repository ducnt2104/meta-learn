import { getWasmSync } from '@/lib/wasmRuntime';
import type {
  ExamMasterKeyRow,
  ExamReadingPassageSummary,
  ExamVariantCode,
  ExamVariantsPreviewResponse,
  ExamVariantsResult,
} from '@/types';

export function escapeHtml(input: unknown): string {
  return getWasmSync().escape_html_wasm(String(input ?? ''));
}

export interface NormalizedVariantsPreview {
  exam_id: string;
  title: string;
  organization: string;
  school_year: string;
  subject: string;
  duration_minutes: number;
  codes: string[];
  variants: ExamVariantCode[];
  master_answer_key_matrix: ExamMasterKeyRow[];
  passages: ExamReadingPassageSummary[];
}

export function normalizeVariantsPreview(
  raw: ExamVariantsPreviewResponse | ExamVariantsResult,
  fallbackMeta?: {
    title?: string;
    organization?: string;
    school_year?: string;
    subject?: string;
    duration_minutes?: number;
    passages?: ExamReadingPassageSummary[];
  }
): NormalizedVariantsPreview {
  return JSON.parse(
    getWasmSync().exam_normalize_variants_preview_json(
      JSON.stringify(raw || {}),
      JSON.stringify(fallbackMeta || {})
    )
  ) as NormalizedVariantsPreview;
}

export interface PrintableVariantsInput {
  title: string;
  organization?: string;
  schoolYear?: string;
  subject?: string;
  durationMinutes?: number;
  codes: string[];
  variants: ExamVariantCode[];
  masterMatrix: ExamMasterKeyRow[];
  passages?: Array<{ id: string; title?: string; content: string }>;
}

export function buildPrintableVariantsHtml(input: PrintableVariantsInput): string {
  return getWasmSync().export_printable_variants_html(JSON.stringify(input));
}
