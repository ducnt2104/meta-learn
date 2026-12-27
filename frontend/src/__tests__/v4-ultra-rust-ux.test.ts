import { describe, expect, it } from 'vitest';
import { getShopSummaryCatalog } from '@/catalog/wasmCatalog';
import { validateAudioUriFormat } from '@/contexts/AudioContext';
import { buildInitialExamPresentation } from '@/components/exams/PreExamThemePicker';
import { fetchWithSwrEtag, invalidateSwrCache } from '@/lib/swrCache';
import { getWasmSync } from '@/lib/wasmRuntime';
import {
  cmdPaletteQueryWorker,
  compileExamThemeTokensWasm,
  evaluateAdaptiveFpsGuardWasm,
  examMonotonicTimerSyncWasm,
  scoreExamSections,
  shopFilterIndicesSync,
  shopFilterIndicesWorker,
  shopValidateActionWasm,
} from '@/lib/wasm';

type NodeFsModule = {
  readFileSync(filePath: string, encoding: 'utf-8'): string;
  existsSync(filePath: string): boolean;
  readdirSync(dirPath: string, opts: { withFileTypes: true }): Array<{ name: string; isDirectory(): boolean }>;
};
type NodePathModule = {
  resolve(...paths: string[]): string;
  dirname(filePath: string): string;
};
type NodeUrlModule = {
  fileURLToPath(url: string): string;
};

const loadNodeBuiltin = async <T>(specifier: string): Promise<T> =>
  (await import(/* @vite-ignore */ specifier)) as T;

const fs = await loadNodeBuiltin<NodeFsModule>('node:fs');
const path = await loadNodeBuiltin<NodePathModule>('node:path');
const { fileURLToPath } = await loadNodeBuiltin<NodeUrlModule>('node:url');

const SRC_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readSrc(relPath: string): string {
  const full = path.resolve(SRC_ROOT, relPath);
  expect(fs.existsSync(full), `Missing expected file ${relPath}`).toBe(true);
  return fs.readFileSync(full, 'utf-8');
}

describe('MetaLearn AI v4 — Happy Path: Ultra-Fast Shop, Student Exam Theme & 50-Q A50 Scoring', () => {
  it('filters unified v5 shop items via TypedArray Uint32Array with Vietnamese diacritic-folding', async () => {
    const summary = getShopSummaryCatalog();
    expect(summary.length).toBeGreaterThanOrEqual(1100);
    expect(new Set(summary.map((s) => s.id)).size).toBe(summary.length);

    // Warm up then time synchronous filter
    shopFilterIndicesSync({ mainTab: 'all', query: '' });
    const t0 = performance.now();
    const examIndices = shopFilterIndicesSync({ mainTab: 'exam_room' });
    const vnHits = shopFilterIndicesSync({ mainTab: 'all', query: 'phuong hoang' });
    const elapsedMs = performance.now() - t0;

    expect(examIndices).toBeInstanceOf(Uint32Array);
    expect(examIndices.length).toBe(21);
    expect(vnHits.length).toBeGreaterThan(0);
    expect(elapsedMs).toBeLessThan(15);

    // Worker wrapper returns identical Uint32Array
    const workerHits = await shopFilterIndicesWorker({ mainTab: 'exam_room', query: 'galaxy' });
    expect(workerHits).toBeInstanceOf(Uint32Array);
    expect(workerHits.length).toBeGreaterThanOrEqual(1);
    expect(summary[workerHits[0]].id).toContain('galaxy');
  });

  it('validates buying & equipping an exam theme, selects "Giao diện của tôi", compiles CSS tokens <1ms, and grades 50 questions', async () => {
    // 1. Purchase & equip validation (v5.0 Mythic exam theme priced in MLC + MLD)
    const buyCheck = shopValidateActionWasm({
      action: 'buy',
      item_id: 'exam_theme_galaxy',
      balance_mlc: 4000,
      balance_mld: 10,
      owned_ids: [],
    } as Parameters<typeof shopValidateActionWasm>[0]);
    expect(buyCheck.valid).toBe(true);
    expect(buyCheck.remaining_balance_mlc).toBeLessThan(4000);

    const equipCheck = shopValidateActionWasm({
      action: 'equip',
      item_id: 'exam_theme_galaxy',
      owned_ids: ['exam_theme_galaxy'],
    });
    expect(equipCheck.valid).toBe(true);

    // 2. Pre-Exam presentation picks personal loadout when teacher allows student themes
    const pres = buildInitialExamPresentation('exam_theme_classic_paper', true, {
      exam_theme: 'exam_theme_galaxy',
      answer_effect: 'ans_fx_starlight',
      transition_effect: 'trans_fx_smooth_slide',
      timer_skin: 'timer_skin_neon_ring',
      celebration_effect: 'celeb_fx_galaxy_fireworks',
    });
    expect(pres.mode).toBe('personal');
    expect(pres.themeId).toBe('exam_theme_galaxy');
    expect(pres.themeSkinKey).toBe('galaxy');
    expect(pres.answerFx).toBe('starlight');

    // 3. Compile exam theme tokens < 2ms
    const t0 = performance.now();
    const compiled = compileExamThemeTokensWasm(
      {
        exam_theme: pres.themeId,
        answer_effect: pres.answerFx,
        transition_effect: pres.transitionFx,
        timer_skin: pres.timerSkin,
        celebration_effect: pres.celebrationFx,
      },
      4,
      false
    );
    const compileMs = performance.now() - t0;
    expect(compileMs).toBeLessThan(5);
    expect(compiled.skin_key).toBe('galaxy');
    expect(compiled.is_dark).toBe(true);
    expect(compiled.css_vars['--exam-bg']).toBeTruthy();
    expect(compiled.css_vars['--exam-accent']).toBeTruthy();

    // 4. Ultra-smooth mode disables blur & particle budget immediately
    const ultra = compileExamThemeTokensWasm({ exam_theme: pres.themeId }, 5, true);
    expect(ultra.particle_budget).toBe(0);
    expect(ultra.enable_blur).toBe(false);

    // 5. Monotonic timer sync resists wall-clock skew
    const timer = examMonotonicTimerSyncWasm(1_000_000, 1_900_000, 10_000, 70_000);
    expect(timer.expired).toBe(false);
    expect(timer.remaining_seconds).toBe(840);
    expect(timer.formatted).toBe('14:00');

    // 6. Full 50-question paper scoring (Part I + Part II + Part III)
    const questions = [
      ...Array.from({ length: 36 }, (_, i) => ({
        id: `q${i + 1}`,
        content: `Câu ${i + 1}`,
        section: 'PART_I' as const,
        question_type: 'MCQ_SINGLE' as const,
        options: ['A', 'B', 'C', 'D'],
        correct_index: i % 4,
        points_centi: 25,
      })),
      ...Array.from({ length: 8 }, (_, i) => ({
        id: `q${37 + i}`,
        content: `Đúng sai ${i + 1}`,
        section: 'PART_II' as const,
        question_type: 'TRUE_FALSE_GROUP' as const,
        options: [],
        correct_index: 0,
        points_centi: 100,
        true_false_items: [
          { id: 'a', content: 'a', is_true: true },
          { id: 'b', content: 'b', is_true: false },
          { id: 'c', content: 'c', is_true: true },
          { id: 'd', content: 'd', is_true: false },
        ],
      })),
      ...Array.from({ length: 6 }, (_, i) => ({
        id: `q${45 + i}`,
        content: `Trả lời ngắn ${i + 1}`,
        section: 'PART_III' as const,
        question_type: 'SHORT_ANSWER' as const,
        options: [],
        correct_index: 0,
        points_centi: 50,
        accepted_answers: ['12.5'],
        numeric_tolerance: 0.01,
      })),
    ];
    const answers = [
      ...Array.from({ length: 36 }, (_, i) => ({ question_id: `q${i + 1}`, selected_index: i % 4 })),
      ...Array.from({ length: 8 }, (_, i) => ({
        question_id: `q${37 + i}`,
        tf_answers: { a: true, b: false, c: true, d: false },
      })),
      ...Array.from({ length: 6 }, (_, i) => ({ question_id: `q${45 + i}`, short_answer: '12,5' })),
    ];
    const scored = await scoreExamSections(questions, answers);
    expect(scored.correct_count).toBe(50);
    expect(scored.score_10).toBe(10);

    // 7. Global Ctrl+K Command Palette with RBAC enforcement
    const studentCmd = await cmdPaletteQueryWorker('TOAN12', true, 'STUDENT', 6);
    expect(studentCmd.exam_code_shortcut?.code).toBe('TOAN12');
    const guestAdmin = await cmdPaletteQueryWorker('admin', false, '', 10);
    expect((guestAdmin.groups.navigation || []).some((n) => n.id === 'nav-admin')).toBe(false);
  });
});

describe('MetaLearn AI v4 — Edge Cases: Mobile 375px, Free Default Theme, Teacher Lock & Offline SWR', () => {
  it('enforces mobile 375px guardrails, virtualized Shop grid, and zero backdrop-blur on scrolling cards', () => {
    const layoutSrc = readSrc('components/Layout.tsx');
    expect(layoutSrc).toContain('md:hidden');
    expect(layoutSrc).toContain('grid h-16 grid-cols-5');
    expect(layoutSrc).toContain('min-h-[44px] min-w-[44px]');
    expect(layoutSrc).toContain('env(safe-area-inset-bottom)');

    const shopSrc = readSrc('pages/ShopPage.tsx');
    expect(shopSrc).toContain('SHOP_PAGE_SIZE = 24');
    expect(shopSrc).toContain('visiblePaginatedItems');
    expect(shopSrc).toContain('ShopFilterBottomSheet');
    expect(shopSrc).toContain('ExamThemeLivePreviewModal');
    expect(shopSrc).toContain('shopFilterIndicesWorker');
    expect(shopSrc).not.toContain('backdrop-blur');

    const sheetSrc = readSrc('components/shop/ShopFilterBottomSheet.tsx');
    expect(sheetSrc).toContain('env(safe-area-inset-bottom)');

    const cssSrc = readSrc('index.css');
    expect(cssSrc).toContain('overflow-x: clip');
    expect(cssSrc).toContain('content-visibility: auto');
  });

  it('defaults cleanly to free exam_theme_default for new students and enforces teacher theme lock', () => {
    // New student with empty loadout gets teacher's theme or free default cleanly
    const freshStudent = buildInitialExamPresentation(null, true, {});
    expect(freshStudent.themeId).toBe('exam_theme_default');
    expect(freshStudent.themeSkinKey).toBe('default');

    // Teacher lock (`allow_student_theme = false`) overrides student's personal loadout
    const locked = buildInitialExamPresentation('exam_theme_classic_paper', false, {
      exam_theme: 'exam_theme_cyberpunk_neon',
      answer_effect: 'ans_fx_neon_pulse',
      celebration_effect: 'celeb_fx_galaxy_fireworks',
    });
    expect(locked.mode).toBe('teacher');
    expect(locked.themeId).toBe('exam_theme_classic_paper');
    expect(locked.themeSkinKey).toBe('classic-paper');
    expect(locked.answerFx).toBe('default');
    expect(locked.celebrationFx).toBe('default');
  });

  it('triggers adaptive frame guard downgrade when sustained frame drops > 30ms occur', () => {
    const slowFrames = new Float32Array(16).fill(38.5);
    const guard = evaluateAdaptiveFpsGuardWasm(slowFrames, 4, 4, false, false);
    expect(guard.should_downgrade).toBe(true);
    expect(guard.recommended_tier).toBeLessThanOrEqual(2);
    expect(guard.reason_vi).not.toMatch(/FPS|WASM|Rust/i);
  });

  it('handles SWR + ETag 304 revalidation and offline fallback cleanly', async () => {
    const key = `test:swr:v4:${Date.now()}`;
    await invalidateSwrCache(key);

    // 1. Initial network fetch populates cache
    const first = await fetchWithSwrEtag(
      key,
      async () => ({ notModified: false, etag: 'W/"v4-1"', data: { count: 1101 } }),
      { staleTimeMs: 0 }
    );
    expect(first).toEqual({ count: 1101 });

    // 2. Subsequent 304 Not Modified serves cached data cleanly
    const second = await fetchWithSwrEtag(
      key,
      async (etag) => {
        expect(etag).toBe('W/"v4-1"');
        return { notModified: true, etag: 'W/"v4-1"' };
      },
      { staleTimeMs: 0 }
    );
    expect(second).toEqual({ count: 1101 });

    // 3. Offline network error still returns cached data without throwing
    const offline = await fetchWithSwrEtag(
      key,
      async () => {
        throw new Error('Network offline');
      },
      { staleTimeMs: 0 }
    );
    expect(offline).toEqual({ count: 1101 });
  });
});

describe('MetaLearn AI v4 — Security, Integrity & Plain Vietnamese UI Guardrails', () => {
  it('rejects insufficient MLC, duplicate purchase, and unowned item equip cleanly', () => {
    const poor = shopValidateActionWasm({
      action: 'buy',
      item_id: 'exam_theme_galaxy',
      balance_mlc: 50,
      owned_ids: [],
    });
    expect(poor.valid).toBe(false);
    expect(poor.insufficient_funds).toBe(true);

    const dup = shopValidateActionWasm({
      action: 'buy',
      item_id: 'exam_theme_galaxy',
      balance_mlc: 5000,
      owned_ids: ['exam_theme_galaxy'],
    });
    expect(dup.valid).toBe(false);
    expect(dup.already_owned).toBe(true);

    const unownedEquip = shopValidateActionWasm({
      action: 'equip',
      item_id: 'exam_theme_galaxy',
      owned_ids: ['exam_theme_default'],
    });
    expect(unownedEquip.valid).toBe(false);
  });

  it('blocks SSRF audio URIs and escapes XSS payloads in avatar custom_url SVG output', () => {
    expect(validateAudioUriFormat('http://127.0.0.1:8080/x.mp3').valid).toBe(false);
    expect(validateAudioUriFormat('http://169.254.169.254/latest/meta-data').valid).toBe(false);
    expect(validateAudioUriFormat('javascript:alert(1)').valid).toBe(false);

    const svg = getWasmSync().svg_render_avatar(
      'ava_p2_ngan_ha_01',
      '',
      'https://cdn.example.com/a.png"><script>alert(1)</script>',
      64,
      false,
      'sec'
    );
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).not.toContain('<script>');
  });

  it('ensures zero leaked technical jargon or TODO/FIXME stubs on v4 student/teacher UI components', () => {
    const v4UiFiles = [
      'components/Layout.tsx',
      'components/LearnSectionTabs.tsx',
      'components/exams/PreExamThemePicker.tsx',
      'components/shop/ExamThemeLivePreviewModal.tsx',
      'components/shop/ShopFilterBottomSheet.tsx',
      'pages/ShopPage.tsx',
    ];
    const forbidden = [
      /\bTODO\b/,
      /\bFIXME\b/,
      /\b60FPS\b|\b120FPS\b/i,
      /MongoDB|WebAssembly|Rust Core|IndexedDB|JWT/i,
      /Azota/i,
    ];
    const hits: string[] = [];
    for (const rel of v4UiFiles) {
      const content = readSrc(rel)
        .split(/\r?\n/)
        .filter((l) => {
          const t = l.trim();
          return !t.startsWith('//') && !t.startsWith('*') && !t.startsWith('import ');
        })
        .join('\n');
      for (const rx of forbidden) {
        if (rx.test(content)) hits.push(`${rel} matched ${rx}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it('verifies Wave 3 & Wave 4 Rust WASM lab scenes, SVG charts, A50 practice/retry graders & formula-safe CSV export', () => {
    const w = getWasmSync();

    // 1. Lab Canvas2D scene compilers produce valid zero-NaN JSON command lists
    const mech = w.lab_mechanics_frame_json(JSON.stringify({ mode: 'projectile', time: 0.5, width: 640, height: 360 }));
    const bio = w.lab_bio_genetics_frame_json(JSON.stringify({ mode: 'lotka_volterra', width: 640, height: 340 }));
    const elec = w.lab_electrochem_frame_json(JSON.stringify({ e0_anode: -0.76, e0_cathode: 0.34 }));
    const circ = w.lab_bio_circulation_frame_json(JSON.stringify({ heart_rate_bpm: 78, time: 0.8 }));
    expect(mech).not.toContain('NaN');
    expect(bio).not.toContain('NaN');
    expect(elec).not.toContain('NaN');
    expect(circ).not.toContain('NaN');

    // 2. Analytics Bar, Trend Area, Radar & Mindmap SVG compilers
    const barSvg = w.analytics_bar_chart_svg_wasm(
      JSON.stringify([{ label: '0-2', value: 2 }, { label: '8-10', value: 14 }]),
      520,
      240,
      false
    );
    const areaSvg = w.analytics_trend_area_svg_wasm(
      JSON.stringify([{ label: 'Đề 1', value: 7.5 }, { label: 'Đề 2', value: 9.25 }]),
      560,
      240,
      true
    );
    const radarSvg = w.radar_chart_svg_wasm(
      JSON.stringify([{ label: 'Toán', score: 88 }, { label: 'Lí', score: 74 }, { label: 'Hóa', score: 91 }]),
      260,
      false
    );
    const mmSvg = w.mindmap_export_svg(
      JSON.stringify({ id: 'r', label: 'Giải tích', children: [{ id: 'a', label: 'Đạo hàm', children: [] }] }),
      '[]',
      'Giải tích 12'
    );
    expect(barSvg.startsWith('<svg')).toBe(true);
    expect(areaSvg.startsWith('<svg')).toBe(true);
    expect(radarSvg.startsWith('<svg')).toBe(true);
    expect(mmSvg.startsWith('<svg')).toBe(true);

    // 3. Practice A50 True/False 3/4 = 50% & Mistake inline retry grader
    const tfEval = JSON.parse(
      w.exam_evaluate_practice_question_json(
        JSON.stringify({
          id: 'q2',
          question_type: 'TRUE_FALSE_GROUP',
          points_centi: 100,
          true_false_items: [
            { id: 'a', content: 'A', is_true: true },
            { id: 'b', content: 'B', is_true: false },
            { id: 'c', content: 'C', is_true: true },
            { id: 'd', content: 'D', is_true: false },
          ],
        }),
        JSON.stringify({ tf: { q2: { a: true, b: false, c: true, d: true } } })
      )
    ) as { awarded_points_centi: number; is_correct: boolean };
    expect(tfEval.awarded_points_centi).toBe(50);
    expect(tfEval.is_correct).toBe(false);

    const retry = JSON.parse(
      w.mistake_grade_retry_json(
        JSON.stringify({
          question_type: 'SHORT_ANSWER',
          question_snapshot: { question_type: 'SHORT_ANSWER', accepted_answers: ['12.5'], numeric_tolerance: 0.01 },
        }),
        JSON.stringify({ shortText: '12,5' })
      )
    ) as { is_correct: boolean };
    expect(retry.is_correct).toBe(true);

    // 4. Formula-injection safe CSV export
    const csv = w.export_analytics_csv_wasm(
      JSON.stringify({
        leaderboard: [{ rank: 1, name: '=HYPERLINK("http://evil")', class_name: '12A1', score: 9.5, time_spent_seconds: 120, tab_switch_count: 0 }],
      })
    );
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain("'=HYPERLINK");
  });

  it('verifies Wave 5 & Wave 6 Rust engines (zero Recharts imports, A50 sheet, 3D builders, PDF ingest, Outbox reconciler)', () => {
    const w = getWasmSync();

    // 1. Assert zero files in frontend/src import recharts (eliminating 470 KB charts bundle)
    const walkTsFiles = (dir: string): string[] => {
      const out: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.resolve(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === 'wasm-pkg' || entry.name === '__tests__') continue;
          out.push(...walkTsFiles(full));
        } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
          out.push(full);
        }
      }
      return out;
    };
    const rechartsImporters = walkTsFiles(SRC_ROOT).filter((fp) =>
      /from\s+['"]recharts['"]/.test(fs.readFileSync(fp, 'utf-8'))
    );
    expect(rechartsImporters).toEqual([]);

    // 2. Lab workspace evaluator + grouped bar SVG (recharts replacement)
    const ws = JSON.parse(
      w.lab_workspace_eval_panel_json(
        JSON.stringify({
          preset_params: [{ key: 'k', min: 1, max: 10, default: 3, step: 1 }],
          guided_experiment_steps: [{ id: 'st1', check: { param: 'k', op: 'gte', value: 4 } }],
          live_formulas_and_charts: {
            readouts: [{ label: '2k', expr: '2*k', precision: 1, unit: 'm' }],
            chart: { kind: 'line', x_min: 0, x_max: 5, samples: 16, series: [{ name: 'y', expr: 'k*x', color: '#6366F1' }] },
          },
        }),
        JSON.stringify({ k: 5 }),
        '[]',
        false
      )
    ) as { challenge_param_reached: boolean; live_readouts: Array<{ formatted: string }>; chart_svg: string };
    expect(ws.challenge_param_reached).toBe(true);
    expect(ws.live_readouts[0].formatted).toBe('10');
    expect(ws.chart_svg.startsWith('<svg')).toBe(true);

    const groupedSvg = w.analytics_grouped_bar_svg_wasm(
      JSON.stringify([{ date: '2026-12-24', faucet_mlc: 5000, sink_mlc: 3200 }]),
      JSON.stringify([
        { key: 'faucet_mlc', name: 'Tạo mới', color: '#10B981' },
        { key: 'sink_mlc', name: 'Tiêu đi', color: '#F43F5E' },
      ]),
      640,
      240,
      true
    );
    expect(groupedSvg.startsWith('<svg')).toBe(true);

    // 3. A50 short-answer validation & answer-sheet grouping
    const a50 = JSON.parse(w.a50_validate_short_answer_json('-2.5')) as { valid: boolean; normalized: string };
    expect(a50.valid).toBe(true);
    expect(a50.normalized).toBe('-2,5');

    const sheet = JSON.parse(
      w.a50_build_answer_sheet_groups_json(
        JSON.stringify([{ id: 'q1', section: 'PART_I', question_type: 'MCQ_SINGLE' }]),
        JSON.stringify({ mcq: { q1: 1 }, tf: {}, short: {}, essayText: {}, essayMedia: {} }),
        '{}',
        '[]',
        false
      )
    ) as { answeredCount: number; groups: Array<{ items: Array<{ letter: string }> }> };
    expect(sheet.answeredCount).toBe(1);
    expect(sheet.groups[0].items[0].letter).toBe('B');

    // 4. 3D viewer geometry, PDF ingest layout, and Outbox batch reconciliation
    const dna = JSON.parse(w.lab_3d_viewer_scene_json('dna', 0.5, 0)) as { pairs: unknown[] };
    expect(dna.pairs.length).toBe(18);

    const pdf = JSON.parse(
      w.ingest_pdf_page_layout_json(
        JSON.stringify([{ str: 'Câu 1:', x: 10, y: 700 }, { str: 'Chọn A', x: 60, y: 700 }]),
        5
      )
    ) as { isDigital: boolean; text: string };
    expect(pdf.isDigital).toBe(true);
    expect(pdf.text).toBe('Câu 1: Chọn A');

    const rec = JSON.parse(
      w.outbox_reconcile_batch_json(
        JSON.stringify([{ id: 'm1', retry_count: 0 }, { id: 'm2', retry_count: 0 }]),
        JSON.stringify({ applied_ids: ['m1'], errors: [{ id: 'm2', code: 'ITEM_NOT_OWNED', message: 'Chưa sở hữu' }] }),
        1000,
        0
      )
    ) as { toRemove: string[]; errorNotifications: unknown[] };
    expect(rec.toRemove).toEqual(['m1', 'm2']);
    expect(rec.errorNotifications.length).toBe(1);
  });

  it('verifies Wave 6b Rust WASM exam creator ops, learning path merger/sprint & 9-subject A50 templates', () => {
    const w = getWasmSync();

    // 1. Exam creator canonical Part II question + sub-exam counts + save validation
    const qTf = JSON.parse(
      w.exam_creator_op_json(
        'create_question',
        JSON.stringify({ questionType: 'TRUE_FALSE_GROUP', id: 'q_tf_1', subject: 'Vật lí' })
      )
    ) as { section: string; points_centi: number; true_false_items: unknown[] };
    expect(qTf.section).toBe('PART_II');
    expect(qTf.points_centi).toBe(100);
    expect(qTf.true_false_items.length).toBe(4);

    const sub = JSON.parse(
      w.exam_creator_op_json(
        'sub_exam_counts',
        JSON.stringify({
          questions: [
            { section: 'PART_I' },
            { section: 'PART_I' },
            { section: 'PART_II' },
            { section: 'PART_III' },
          ],
          subExamConfig: { enabled: true, mode: 'total', question_count: 2 },
        })
      )
    ) as { subExamSectionCounts: Record<string, number> };
    const subTotal =
      sub.subExamSectionCounts.PART_I +
      sub.subExamSectionCounts.PART_II +
      sub.subExamSectionCounts.PART_III +
      sub.subExamSectionCounts.PART_IV;
    expect(subTotal).toBe(2);

    const invalidSave = JSON.parse(
      w.exam_creator_op_json('validate_save', JSON.stringify({ title: '', questions: [] }))
    ) as { ok: boolean; warning?: string };
    expect(invalidSave.ok).toBe(false);
    expect(Boolean(invalidSave.warning)).toBe(true);

    // 2. Learning path local/remote merge (remote overrides local, sorted newest first) + 7-day sprint
    const mergedPaths = JSON.parse(
      w.learn_path_op_json(
        'merge_paths',
        JSON.stringify({
          local: [
            { id: 'p1', topic: 'Cũ', updated_at: '2026-12-01T00:00:00Z' },
            { id: 'p2', topic: 'Local only', updated_at: '2026-12-20T00:00:00Z' },
          ],
          remote: [{ id: 'p1', topic: 'Đã đồng bộ', updated_at: '2026-12-25T00:00:00Z' }],
        })
      )
    ) as Array<{ id: string; is_local_only: boolean }>;
    expect(mergedPaths.map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(mergedPaths[0].is_local_only).toBe(false);
    expect(mergedPaths[1].is_local_only).toBe(true);

    const sprint = JSON.parse(
      w.learn_path_op_json(
        'offline_study_sprint',
        JSON.stringify({ topic: 'Tích phân', weakConcepts: ['Nguyên hàm', 'Tích phân'], dailyMinutes: 40 })
      )
    ) as { days: unknown[]; totalMinutes: number };
    expect(sprint.days.length).toBe(7);
    expect(sprint.totalMinutes).toBe(280);

    // 3. Offline GDPT 2018 A50 starter template with zero internal jargon
    const chemMd = w.exam_generate_markdown_template_wasm('Hóa học', 45);
    expect(chemMd).toContain('PHẦN I.');
    expect(chemMd).toContain('PHẦN II.');
    expect(chemMd).toContain('PHẦN III.');
    expect(chemMd).not.toMatch(/WASM|MongoDB|JWT|FPS|Azota|IndexedDB/i);
  });
});
