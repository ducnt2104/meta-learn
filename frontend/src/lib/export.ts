import { getWasmSync } from '@/lib/wasmRuntime';
import type { ExamAnalytics } from '@/types';

/** Neutralize Excel formula injection (=, +, -, @, tab, CR) */
export function sanitizeSpreadsheetCell(value: unknown): string {
  return getWasmSync().export_sanitize_cell_wasm(String(value ?? ''));
}

export interface ScoreDistributionBucket {
  range: string;
  count: number;
  percentage: number;
}

export interface GradebookStatsSummary {
  totalCount: number;
  average: number;
  median: number;
  max: number;
  min: number;
  passCount: number;
  passRatePct: number;
  excellentCount: number;
  excellentRatePct: number;
  distribution: ScoreDistributionBucket[];
}

export function buildGradebookSummaryAndDistribution(
  rawScores: number[]
): GradebookStatsSummary {
  const finite = (Array.isArray(rawScores) ? rawScores : []).filter(
    (n) => typeof n === 'number' && Number.isFinite(n)
  );
  return JSON.parse(
    getWasmSync().export_gradebook_stats_json(JSON.stringify(finite))
  ) as GradebookStatsSummary;
}

export function exportAnalyticsToCsv(analytics: ExamAnalytics, filenameBase = 'ket-qua-thi'): void {
  const csv = getWasmSync().export_analytics_csv_wasm(JSON.stringify(analytics));
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `${filenameBase}.csv`);
}

export async function exportAnalyticsToXlsx(
  analytics: ExamAnalytics,
  filenameBase = 'ket-qua-thi'
): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const sheets = JSON.parse(
    getWasmSync().export_analytics_sheets_json(JSON.stringify(analytics))
  ) as {
    detail_rows: Record<string, unknown>[];
    summary_rows: Record<string, unknown>[];
    distribution_rows: Record<string, unknown>[];
    item_rows: Record<string, unknown>[];
  };

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheets.detail_rows || []), 'Bảng điểm chi tiết');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheets.summary_rows || []), 'Tổng quan & Thống kê');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheets.distribution_rows || []), 'Phổ điểm');
  if (Array.isArray(sheets.item_rows) && sheets.item_rows.length > 0) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheets.item_rows), 'Phân tích câu hỏi');
  }
  XLSX.writeFile(wb, `${filenameBase}.xlsx`);
}

export async function exportGradebookToXlsx(params: {
  detailRows: Array<Record<string, string | number>>;
  studentAverageScores: number[];
  totalStudents: number;
  className?: string;
  filenameBase: string;
  xlsxMod?: typeof import('xlsx');
}): Promise<void> {
  const XLSX = params.xlsxMod || (await import('xlsx'));
  const wb = XLSX.utils.book_new();
  const sheets = JSON.parse(
    getWasmSync().export_gradebook_sheets_json(
      JSON.stringify({
        detailRows: params.detailRows,
        studentAverageScores: params.studentAverageScores,
        totalStudents: params.totalStudents,
        className: params.className,
      })
    )
  ) as {
    detail_rows: Record<string, unknown>[];
    summary_rows: Record<string, unknown>[];
    distribution_rows: Record<string, unknown>[];
  };

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheets.detail_rows || []), 'Bảng điểm chi tiết');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheets.summary_rows || []), 'Tổng quan & Thống kê');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheets.distribution_rows || []), 'Phổ điểm');
  XLSX.writeFile(wb, `${params.filenameBase}.xlsx`);
}

export async function readSpreadsheetAsCsv(file: File): Promise<string> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
    return file.text();
  }
  const XLSX = await import('xlsx');
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) return '';
  return XLSX.utils.sheet_to_csv(wb.Sheets[firstSheet]);
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
