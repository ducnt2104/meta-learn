import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALL_CURRICULUM_LESSONS } from '@/curriculum';
import type { CurriculumLesson } from '@/curriculum/types';
import { ADMIN_SUITES } from '@/pages/AdminDashboardPage';
import {
  formatGeminiDiagnosticRow,
  formatGeminiTestSummary,
  parseFallbackModelInput,
} from '@/components/admin/AdminGeminiGatewayPanel';
import {
  auditAllCurriculumLessons,
  auditCurriculumLesson,
} from '@/components/admin/AdminCurriculumCmsPanel';
import {
  CHEAT_SEVERITY_META,
  formatCheatEventLabel,
  summarizeAntiCheatFlags,
} from '@/components/admin/AdminExamsAntiCheatPanel';

describe('Wave 4B — Production Admin Suite (6 Modules)', () => {
  it('defines exactly 6 top-level Admin Suites starting with Ops Command Center and preserving all legacy features', () => {
    expect(ADMIN_SUITES).toHaveLength(6);
    expect(ADMIN_SUITES.map((s) => s.id)).toEqual([
      'ops',
      'gemini',
      'curriculum',
      'exams',
      'shop_economy',
      'users_rbac',
    ]);

    const ops = ADMIN_SUITES[0];
    expect(ops.subTabs.map((t) => t.id)).toEqual(['telemetry', 'maintenance']);

    const curriculum = ADMIN_SUITES.find((s) => s.id === 'curriculum');
    expect(curriculum?.subTabs.map((t) => t.id)).toEqual(['cms', 'library']);

    const shopEco = ADMIN_SUITES.find((s) => s.id === 'shop_economy');
    expect(shopEco?.subTabs.map((t) => t.id)).toEqual([
      'shop_crud',
      'economy',
      'events',
      'giftcodes',
    ]);

    const usersRbac = ADMIN_SUITES.find((s) => s.id === 'users_rbac');
    expect(usersRbac?.subTabs.map((t) => t.id)).toEqual([
      'users',
      'audit',
      'moderation',
      'mail',
      'feedback',
    ]);
  });

  it('formats Gemini AI Gateway live test diagnostics and fallback chain cleanly', () => {
    const parsedChain = parseFallbackModelInput(
      'models/gemini-2.5-flash, "gemini-2.0-flash"; gemini-2.5-flash\ngemini-2.5-pro'
    );
    expect(parsedChain).toEqual(['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.5-pro']);

    const okRow = formatGeminiDiagnosticRow({
      id: 'k1',
      label: 'Primary',
      masked_key: 'AIza...99aa',
      status: 'HEALTHY',
      ok: true,
      status_code: 200,
      model_used: 'gemini-2.5-flash',
      latency_ms: 412,
      error: null,
    });
    expect(okRow.tone).toBe('success');
    expect(okRow.httpBadge).toBe('HTTP 200');
    expect(okRow.latencyLabel).toContain('412');

    const rateLimitedRow = formatGeminiDiagnosticRow({
      id: 'k2',
      label: 'Backup',
      masked_key: 'AIza...42bb',
      status: 'COOLDOWN',
      ok: false,
      status_code: 429,
      model_used: null,
      latency_ms: 195,
      error: 'RESOURCE_EXHAUSTED: Quota exceeded',
    });
    expect(rateLimitedRow.tone).toBe('warning');
    expect(rateLimitedRow.httpBadge).toBe('HTTP 429');
    expect(rateLimitedRow.errorReason).toContain('RESOURCE_EXHAUSTED');

    const deadRow = formatGeminiDiagnosticRow({
      id: 'k3',
      masked_key: 'AIza...00cc',
      status: 'DEAD',
      ok: false,
      status_code: 401,
      latency_ms: 120,
      error: 'API_KEY_INVALID',
    });
    expect(deadRow.tone).toBe('danger');
    expect(deadRow.httpBadge).toBe('HTTP 401');

    const summary = formatGeminiTestSummary({
      ok: true,
      model_used: 'gemini-2.5-flash',
      primary_model: 'gemini-2.5-flash',
      latency_ms: 1250,
      sample_reply: "Đạo hàm của sin(2x) là 2cos(2x).",
      keys: [
        {
          id: 'k1',
          masked_key: 'AIza...99aa',
          status: 'HEALTHY',
          ok: true,
          status_code: 200,
          latency_ms: 412,
        },
        {
          id: 'k2',
          masked_key: 'AIza...42bb',
          status: 'COOLDOWN',
          ok: false,
          status_code: 429,
          latency_ms: 195,
          error: 'Quota exceeded',
        },
      ],
    });
    expect(summary.passedKeys).toBe(1);
    expect(summary.failedKeys).toBe(1);
    expect(summary.modelUsed).toBe('gemini-2.5-flash');
    expect(summary.headline).toContain('gemini-2.5-flash');
  });

  it('audits all 100 real built-in curriculum lessons cleanly with zero KaTeX or structure errors', () => {
    expect(ALL_CURRICULUM_LESSONS.length).toBe(100);
    const report = auditAllCurriculumLessons(ALL_CURRICULUM_LESSONS);
    expect(report.totalLessons).toBe(100);
    expect(report.lessonsWithErrors).toBe(0);
    expect(report.lessonsWithWarnings).toBe(0);
    expect(report.passedLessons).toBe(100);
    expect(report.totalMathBlocksChecked).toBeGreaterThan(200);
    expect(report.issues).toHaveLength(0);
  });

  it('detects broken KaTeX syntax, orphan $, unbalanced braces, and missing lesson sections', () => {
    const brokenLesson: CurriculumLesson = {
      id: 'test-broken-lesson',
      subject: 'toan',
      subjectLabel: 'Toán học',
      grade: 12,
      educationLevel: 'THPT',
      chapter: 'Chương kiểm thử',
      chapterOrder: 1,
      lessonOrder: 1,
      title: 'Bài kiểm thử lỗi',
      subtitle: '',
      level: 'co_ban',
      estimatedMinutes: 10,
      tags: [],
      warmup: {
        hookQuestion: '',
        realWorldContext: 'TODO viết nội dung thật',
        quickTakeaway: '',
      },
      sections: [
        {
          id: 'sec-1',
          heading: 'Công thức lỗi',
          body: 'Xét biểu thức $\\frac{1{x}$ và một dấu $ lẻ cùng $\\invalidcommandxyz{1}$',
        },
      ],
      workedExamples: [],
      checkpoints: [],
      flashcards: [],
      keyTakeaways: [],
      practiceExamTopic: 'Test',
      relatedLabIds: [],
    };

    const result = auditCurriculumLesson(brokenLesson);
    const codes = new Set(result.issues.map((i) => i.code));
    expect(codes.has('MISSING_WARMUP')).toBe(true);
    expect(codes.has('MISSING_EXAMPLES')).toBe(true);
    expect(codes.has('MISSING_CHECKPOINTS')).toBe(true);
    expect(codes.has('PLACEHOLDER_TEXT')).toBe(true);
    expect(codes.has('UNBALANCED_BRACES') || codes.has('KATEX_SYNTAX_ERROR')).toBe(true);
    expect(codes.has('ORPHAN_DOLLAR')).toBe(true);
  });

  it('formats anti-cheat violation labels and protection flags accurately', () => {
    expect(CHEAT_SEVERITY_META.high.badgeClass).toBe('badge-danger');
    expect(CHEAT_SEVERITY_META.medium.badgeClass).toBe('badge-warning');
    expect(formatCheatEventLabel('devtools_shortcut')).toContain('DevTools');
    expect(formatCheatEventLabel('session_conflict')).toContain('Xung đột');
    expect(formatCheatEventLabel('tab_switch')).toContain('tab');

    const flags = summarizeAntiCheatFlags({
      enabled: true,
      track_tab_switch: true,
      track_blur: true,
      require_fullscreen: true,
      block_copy_context: false,
      detect_devtools_shortcuts: true,
      show_watermark: true,
      enforce_single_session: true,
      strict_timer_reject_late: false,
      auto_submit_on_max: false,
    });
    expect(flags).toEqual([
      'Chuyển tab',
      'Toàn màn hình',
      'Chặn DevTools',
      'Watermark',
      '1 Phiên',
    ]);
  });

  it('contains ZERO raw .toLocaleString( calls across all Admin Suite files', () => {
    const adminFiles = [
      'src/pages/AdminDashboardPage.tsx',
      'src/components/AdminV2Panels.tsx',
      'src/components/AdminV3Panels.tsx',
      'src/components/admin/AdminGeminiGatewayPanel.tsx',
      'src/components/admin/AdminCurriculumCmsPanel.tsx',
      'src/components/admin/AdminExamsAntiCheatPanel.tsx',
      'src/lib/apiV6Admin.ts',
    ];

    for (const relPath of adminFiles) {
      const fullPath = resolve(process.cwd(), relPath);
      const src = readFileSync(fullPath, 'utf8');
      expect(src, `${relPath} must not call .toLocaleString(`).not.toMatch(/\.toLocaleString\(/);
    }
  });
});
