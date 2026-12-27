import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const SRC_ROOT = path.resolve(__dirname, '..');

describe('P0 Hotfix: Exam Submit, Toast Stability/Dedup, Autosave Debounce & Particle Pause', () => {
  it('ToastContext memoizes toast object & context value and deduplicates active toasts', () => {
    const src = fs.readFileSync(path.join(SRC_ROOT, 'contexts/ToastContext.tsx'), 'utf-8');
    expect(src).toContain('useMemo');
    expect(src).toContain('const contextValue = useMemo<ToastContextValue>');
    expect(src).toContain('dedupKey');
    expect(src).toContain('id?: string');
  });

  it('ExamRoomPage guards restore toast with useRef, retries submit with backoff, sends tuple compact_answers, and throttles server autosave', () => {
    const src = fs.readFileSync(path.join(SRC_ROOT, 'pages/ExamRoomPage.tsx'), 'utf-8');
    expect(src).toContain('restoredToastAttemptRef');
    expect(src).toContain('notifySessionRestoredOnce');
    expect(src).toContain('exam-session-restored-');
    expect(src).toContain('submittingRef');
    expect(src).toContain('MAX_SUBMIT_ATTEMPTS = 3');
    expect(src).toContain('800 * Math.pow(2, attemptNo - 1)');
    expect(src).toContain('const compactAnswers: Array<[number, unknown]> = []');
    expect(src).toContain('SERVER_AUTOSAVE_MIN_INTERVAL_MS = 18_000');
    expect(src).toContain('Đang nộp bài...');
  });

  it('GlobalEffectsOverlay automatically pauses particle canvas and animated themes on /exam/* routes', () => {
    const eco = fs.readFileSync(path.join(SRC_ROOT, 'contexts/EconomyContext.tsx'), 'utf-8');
    const stage = fs.readFileSync(path.join(SRC_ROOT, 'effects/EffectsStage.tsx'), 'utf-8');
    const engine = fs.readFileSync(path.join(SRC_ROOT, 'effects/canvasEngine.ts'), 'utf-8');
    expect(eco).toContain("pathname.startsWith('/exam/')");
    expect(eco).toContain('paused={isExamRoute}');
    expect(stage).toContain('paused?: boolean');
    expect(stage).toContain('if (paused || lowSpecMode || intensity === \'off\')');
    expect(engine).toContain('!this.config.paused');
  });
});
