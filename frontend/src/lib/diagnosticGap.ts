import { getWasmSync } from '@/lib/wasmRuntime';
import type { DiagnosticGapReport } from '@/types/exams';

export interface LocalDiagnosticQuestionInput {
  question_id?: string;
  question_index?: number;
  is_correct: boolean;
  question_type?: string | null;
  topic_tag?: string | null;
  cognitive_level?: string | null;
  time_spent_ms?: number | null;
}

export function computeLocalDiagnosticReport(
  items: LocalDiagnosticQuestionInput[],
  timingsMs?: Record<string, number>,
  totalDurationMs?: number
): DiagnosticGapReport {
  const list = Array.isArray(items) ? items : [];
  const report = JSON.parse(
    getWasmSync().exam_diagnostic_gap_json(JSON.stringify(list), JSON.stringify(timingsMs || {}))
  ) as DiagnosticGapReport;

  if (report.total_time_ms === 0 && typeof totalDurationMs === 'number' && Number.isFinite(totalDurationMs) && totalDurationMs > 0) {
    report.total_time_ms = totalDurationMs;
    report.avg_time_ms = list.length > 0 ? Math.round(totalDurationMs / list.length) : 0;
  }
  return report;
}

export function formatAvgTimePerQuestion(ms?: number | null): string {
  const safe = typeof ms === 'number' && Number.isFinite(ms) && ms > 0 ? ms : 0;
  if (safe <= 0) return 'Chưa có dữ liệu';
  const totalSec = Math.max(1, Math.round(safe / 1000));
  if (totalSec < 60) return `${totalSec} giây / câu`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return secs > 0 ? `${mins} phút ${secs} giây / câu` : `${mins} phút / câu`;
}

export function formatProctorEventLabel(eventType: string): string {
  switch (String(eventType || '').toLowerCase()) {
    case 'visibility_hidden':
    case 'tab_switch':
      return 'Chuyển tab / Ẩn trình duyệt';
    case 'window_blur':
    case 'blur':
      return 'Rời cửa sổ làm bài';
    case 'copy_attempt':
    case 'copy':
      return 'Cố sao chép đề thi';
    case 'fullscreen_exit':
      return 'Thoát toàn màn hình';
    case 'devtools':
      return 'Mở công cụ kiểm tra';
    default:
      return 'Cảnh báo giám sát';
  }
}
