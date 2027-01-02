import type {
  DocxLocalExtractResult,
  ExamAnalytics,
  ExamAstParseResult,
  ExamScoringValidationResult,
  ExamSection,
  ExamShuffleInput,
  ExamVariantsResult,
  FsrsBatchPrioritizeResult,
  FsrsCardInput,
  FsrsParams,
  FsrsScheduleResult,
  FuzzySearchResult,
  JsonCompressResult,
  NormalizeKeywordsResult,
  OcrLayoutAnalysis,
  OcrPreprocOptions,
  Question,
  ScoreLibraryMatchResult,
  SearchIndexBuildResult,
  SearchIndexFilters,
  SearchIndexQueryResult,
  SectionScoringMode,
  ShuffledExamResult,
  ShuffleExamOptions,
  SubmissionResult,
  TimingAnalysisResult,
  WasmCompressResult,
  WasmCsvUsersResult,
  WasmGuessFlag,
  WasmParseResult,
  WasmScoreDraftResult,
  WasmScoreExamSectionsResult,
} from '@/types';
import { getWasmSync, initWasmMain, isWasmMainReady } from './wasmRuntime';

type BinaryMode = boolean | 'f32' | 'u8' | 'u32' | 'raw' | 'number' | 'void';

let engineMode: 'wasm' | 'js' = 'wasm';
let initPromise: Promise<'wasm' | 'js'> | null = null;
const listeners = new Set<(mode: 'wasm' | 'js') => void>();

let workerInstance: Worker | null = null;
let workerFailed = false;
let nextRpcId = 1;
const pendingRpcs = new Map<
  number,
  { resolve: (val: unknown) => void; reject: (err: Error) => void }
>();

function setMode(mode: 'wasm' | 'js'): void {
  if (engineMode !== mode) {
    engineMode = mode;
    listeners.forEach((fn) => fn(mode));
  }
}

export function getEngineMode(): 'wasm' | 'js' {
  return engineMode;
}

export function subscribeEngineMode(cb: (mode: 'wasm' | 'js') => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function getWorker(): Worker | null {
  if (workerFailed || typeof Worker === 'undefined') return null;
  if (workerInstance) return workerInstance;
  try {
    const w = new Worker(new URL('../workers/wasm.worker.ts', import.meta.url), {
      type: 'module',
    });
    w.onmessage = (
      ev: MessageEvent<{
        id: number;
        ok: boolean;
        mode?: 'wasm' | 'js';
        data?: unknown;
        error?: string;
      }>
    ) => {
      const { id, ok, mode, data, error } = ev.data;
      if (mode) setMode(mode);
      const entry = pendingRpcs.get(id);
      if (!entry) return;
      pendingRpcs.delete(id);
      if (ok) entry.resolve(data);
      else entry.reject(new Error(error || 'WORKER_RPC_FAILED'));
    };
    w.onerror = () => {
      workerFailed = true;
      workerInstance = null;
      pendingRpcs.forEach((p) => p.reject(new Error('WORKER_CRASHED')));
      pendingRpcs.clear();
    };
    workerInstance = w;
    return w;
  } catch {
    workerFailed = true;
    return null;
  }
}

async function callWorker<T>(
  fn: string,
  args: unknown[],
  options?: { binary?: BinaryMode; transfer?: Transferable[]; timeoutMs?: number }
): Promise<T | null> {
  const w = getWorker();
  if (!w) return null;
  const id = nextRpcId++;
  return new Promise<T | null>((resolve) => {
    const timer = setTimeout(() => {
      pendingRpcs.delete(id);
      resolve(null);
    }, options?.timeoutMs ?? 12000);
    pendingRpcs.set(id, {
      resolve: (val) => {
        clearTimeout(timer);
        resolve(val as T);
      },
      reject: () => {
        clearTimeout(timer);
        resolve(null);
      },
    });
    const payload = { id, fn, args, binary: options?.binary };
    if (options?.transfer && options.transfer.length > 0) {
      w.postMessage(payload, options.transfer);
    } else {
      w.postMessage(payload);
    }
  });
}

async function invokeJson<T>(fn: string, args: unknown[], transfer?: Transferable[]): Promise<T> {
  const fromWorker = await callWorker<T>(fn, args, transfer ? { transfer } : undefined);
  if (fromWorker !== null) return fromWorker;
  const mod = await initWasmMain();
  setMode('wasm');
  const target = (mod as unknown as Record<string, (...a: unknown[]) => string>)[fn];
  return JSON.parse(target(...args)) as T;
}

export async function initWasm(): Promise<'wasm' | 'js'> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const workerRes = await callWorker<{ mode: 'wasm' | 'js' }>('__init__', []);
    if (workerRes?.mode === 'wasm') {
      setMode('wasm');
      return 'wasm';
    }
    try {
      await initWasmMain();
      setMode('wasm');
      return 'wasm';
    } catch {
      setMode('js');
      return 'js';
    }
  })();
  return initPromise;
}

// ============================================================
// Core Exam, Analytics, Search, FSRS & Sim Exports (100% Rust WASM)
// ============================================================

export async function parseExamText(raw: string): Promise<WasmParseResult> {
  return invokeJson<WasmParseResult>('parse_exam_text', [raw]);
}

export async function scoreDraft(
  answers: Record<string, number | null>,
  questions: Question[]
): Promise<WasmScoreDraftResult> {
  return invokeJson<WasmScoreDraftResult>('score_draft', [
    JSON.stringify(answers),
    JSON.stringify(questions),
  ]);
}

export async function computeExamAnalytics(
  submissions: SubmissionResult[],
  questions: Question[]
): Promise<ExamAnalytics> {
  return invokeJson<ExamAnalytics>('compute_exam_analytics', [
    JSON.stringify(submissions),
    JSON.stringify(questions),
  ]);
}

export async function compressText(input: string): Promise<WasmCompressResult> {
  return invokeJson<WasmCompressResult>('compress_text', [input]);
}

export async function extractCsvUsers(csv: string): Promise<WasmCsvUsersResult> {
  return invokeJson<WasmCsvUsersResult>('extract_csv_users', [csv]);
}

export async function detectGuesses(
  timings: Record<string, number>,
  questions: Question[],
  answers: Record<string, number | null>
): Promise<WasmGuessFlag[]> {
  const res = await invokeJson<{ flagged?: WasmGuessFlag[] }>('detect_guesses', [
    JSON.stringify(timings),
    JSON.stringify(questions),
    JSON.stringify(answers),
  ]);
  return Array.isArray(res.flagged) ? res.flagged : [];
}

export async function fuzzySearchLibrary(
  items: Array<Record<string, unknown>>,
  query: string,
  subjectFilter = '',
  gradeFilter = ''
): Promise<FuzzySearchResult> {
  return invokeJson<FuzzySearchResult>('fuzzy_search_library', [
    JSON.stringify(items),
    query,
    subjectFilter,
    gradeFilter,
  ]);
}

export async function compressJsonPayload(jsonStr: string): Promise<JsonCompressResult> {
  return invokeJson<JsonCompressResult>('compress_json_payload', [jsonStr]);
}

export async function analyzeTimingLocal(
  timings: Record<string, number> | Array<{ question_id: string; time_ms: number }> | number[],
  totalQuestions: number
): Promise<TimingAnalysisResult> {
  return invokeJson<TimingAnalysisResult>('analyze_timing_local', [
    JSON.stringify(timings),
    totalQuestions,
  ]);
}

export async function normalizeVnKeywords(text: string): Promise<NormalizeKeywordsResult> {
  return invokeJson<NormalizeKeywordsResult>('normalize_vn_keywords', [text]);
}

export async function scoreLibraryMatch(
  query: string,
  candidate: Record<string, unknown>
): Promise<ScoreLibraryMatchResult> {
  return invokeJson<ScoreLibraryMatchResult>('score_library_match', [
    query,
    JSON.stringify(candidate),
  ]);
}

export interface ValidateExamScoringInput {
  mode: SectionScoringMode;
  target_total_milli?: number;
  strict_target?: boolean;
  section_counts?: Partial<Record<ExamSection, number>>;
  questions?: Array<{
    id: string;
    section?: ExamSection;
    question_type?: string;
    points_milli?: number | null;
    points_centi?: number | null;
  }>;
  section_totals_milli?: Partial<Record<ExamSection, number>>;
  per_question_milli?: Partial<Record<ExamSection, number>>;
  tf_tiers_milli?: [number, number, number, number, number];
  rounding_step_milli?: number;
}

export async function validateExamScoring(
  config: ValidateExamScoringInput
): Promise<ExamScoringValidationResult> {
  return invokeJson<ExamScoringValidationResult>('validate_exam_scoring', [
    JSON.stringify(config),
  ]);
}

export async function scoreExamSections(
  snapshot: Record<string, unknown> | Question[],
  answers: Record<string, unknown> | Array<Record<string, unknown>>
): Promise<WasmScoreExamSectionsResult> {
  const normalizedSnap = Array.isArray(snapshot) ? { questions: snapshot } : snapshot;
  return invokeJson<WasmScoreExamSectionsResult>('score_exam_sections', [
    JSON.stringify(normalizedSnap),
    JSON.stringify(answers),
  ]);
}

export async function searchIndexBuild(
  namespace: string,
  docs: Array<Record<string, unknown>>
): Promise<SearchIndexBuildResult> {
  return invokeJson<SearchIndexBuildResult>('search_index_build', [
    namespace,
    JSON.stringify(docs),
  ]);
}

export async function searchIndexQuery(
  namespace: string,
  query: string,
  filters: SearchIndexFilters = {},
  limit = 50
): Promise<SearchIndexQueryResult> {
  return invokeJson<SearchIndexQueryResult>('search_index_query', [
    namespace,
    query,
    JSON.stringify(filters),
    limit,
  ]);
}

export async function searchIndexClear(
  namespace: string
): Promise<{ namespace: string; removed: boolean }> {
  return invokeJson<{ namespace: string; removed: boolean }>('search_index_clear', [namespace]);
}

export async function fsrsSchedule(
  card: FsrsCardInput,
  rating: 1 | 2 | 3 | 4,
  nowMs = Date.now(),
  params: FsrsParams = {}
): Promise<FsrsScheduleResult> {
  return invokeJson<FsrsScheduleResult>('fsrs_schedule', [
    JSON.stringify(card),
    rating,
    nowMs,
    JSON.stringify(params),
  ]);
}

export async function fsrsBatchPrioritize(
  cards: FsrsCardInput[],
  nowMs = Date.now(),
  limit = 50
): Promise<FsrsBatchPrioritizeResult> {
  return invokeJson<FsrsBatchPrioritizeResult>('fsrs_batch_prioritize', [
    JSON.stringify(cards),
    nowMs,
    limit,
  ]);
}

export async function simCompute<T = Record<string, unknown>>(
  engineId: string,
  params: Record<string, unknown>
): Promise<T | null> {
  try {
    const res = await invokeJson<T & { error?: string }>('sim_compute', [
      engineId,
      JSON.stringify(params),
    ]);
    return res && !res.error ? res : null;
  } catch {
    return null;
  }
}

export async function simEvalF32(
  engineId: string,
  params: Record<string, unknown>
): Promise<Float32Array | null> {
  const paramsJson = JSON.stringify(params);
  const fromWorker = await callWorker<Float32Array>('sim_eval_f32', [engineId, paramsJson], {
    binary: 'f32',
  });
  if (fromWorker && fromWorker.length > 0) return fromWorker;
  const mod = await initWasmMain();
  const out = mod.sim_eval_f32(engineId, paramsJson);
  return out && out.length > 0 ? out : null;
}

export function normalizeVi(input: string | null | undefined): string {
  const raw = String(input ?? '');
  if (!raw.trim()) return '';
  if (isWasmMainReady()) {
    try {
      const res = JSON.parse(getWasmSync().normalize_vn_keywords(raw)) as {
        normalized_text?: string;
      };
      if (typeof res.normalized_text === 'string') {
        return res.normalized_text
          .replace(/[^a-z0-9\s]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
      }
    } catch {
      // minimal safe fallback
    }
  }
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface CatalogSearchableItem {
  id: string;
  name?: string;
  title?: string;
  description?: string;
  category?: string;
  categoryLabel?: string;
  rarity?: string;
  rarityLabel?: string;
  tags?: string[] | string;
}

export interface CatalogSearchFilters {
  category?: string;
  rarity?: string;
  tag?: string;
  limit?: number;
}

export interface CatalogSearchWorkerResult {
  ids: string[];
  total: number;
  elapsed_us: number;
}

export async function searchCatalogItemsWorker(
  items: readonly CatalogSearchableItem[],
  query: string,
  filters: CatalogSearchFilters = {}
): Promise<CatalogSearchWorkerResult> {
  return invokeJson<CatalogSearchWorkerResult>('search_catalog_items', [
    JSON.stringify(items),
    query,
    JSON.stringify(filters),
  ]);
}

export async function extractDocxLocal(
  bytes: Uint8Array | ArrayBuffer
): Promise<DocxLocalExtractResult> {
  const u8 = bytes instanceof Uint8Array ? new Uint8Array(bytes) : new Uint8Array(bytes);
  return invokeJson<DocxLocalExtractResult>('extract_docx_local', [u8], [u8.buffer]);
}

export async function preprocessOcrRgba(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  opts: OcrPreprocOptions = {}
): Promise<Uint8ClampedArray> {
  const copy = new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength).slice();
  const optsJson = JSON.stringify(opts);
  const fromWorker = await callWorker<Uint8Array>(
    'preprocess_ocr_rgba',
    [copy, width, height, optsJson],
    { binary: 'u8', transfer: [copy.buffer] }
  );
  if (fromWorker && fromWorker.length > 0) {
    return new Uint8ClampedArray(fromWorker.buffer, fromWorker.byteOffset, fromWorker.byteLength);
  }
  const mod = await initWasmMain();
  const out = mod.preprocess_ocr_rgba(new Uint8Array(rgba), width, height, optsJson);
  return new Uint8ClampedArray(out.buffer, out.byteOffset, out.byteLength);
}

export async function detectOcrLayoutRgba(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number
): Promise<OcrLayoutAnalysis> {
  const copy = new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength).slice();
  return invokeJson<OcrLayoutAnalysis>('detect_ocr_layout_rgba', [copy, width, height], [copy.buffer]);
}

export async function parseExamAst(input: string): Promise<ExamAstParseResult> {
  return invokeJson<ExamAstParseResult>('parse_exam_ast', [input]);
}

export async function shuffleExamDeterministic(
  exam: ExamShuffleInput,
  examId: string,
  userId: string,
  opts: ShuffleExamOptions = {}
): Promise<ShuffledExamResult> {
  return invokeJson<ShuffledExamResult>('shuffle_exam_deterministic', [
    JSON.stringify(exam),
    examId,
    userId,
    JSON.stringify(opts),
  ]);
}

export async function generateExamVariants(
  exam: ExamShuffleInput,
  count: number,
  startCode = 101,
  opts: ShuffleExamOptions = {}
): Promise<ExamVariantsResult> {
  const safeCount = Math.max(1, Math.min(12, Math.floor(count || 4)));
  const safeStart = Math.max(1, Math.floor(startCode || 101));
  return invokeJson<ExamVariantsResult>('generate_exam_variants', [
    JSON.stringify(exam),
    safeCount,
    safeStart,
    JSON.stringify(opts),
  ]);
}

// ============================================================
// MetaLearn AI v4 — TypedArray Worker & Rust Core Wrappers
// ============================================================

export interface ShopFilterWorkerParams {
  mainTab?: string;
  subCat?: string;
  rarity?: string;
  style?: string;
  status?: string;
  sort?: string;
  query?: string;
  ownedIds?: readonly string[];
  equippedIds?: readonly string[];
}

export async function shopFilterIndicesWorker(
  params: ShopFilterWorkerParams
): Promise<Uint32Array> {
  const args = [
    params.mainTab || 'all',
    params.subCat || 'all',
    params.rarity || 'all',
    params.style || 'all',
    params.status || 'all',
    params.sort || 'popular',
    params.query || '',
    (params.ownedIds || []).join(','),
    (params.equippedIds || []).join(','),
  ];
  const fromWorker = await callWorker<Uint32Array>('shop_filter_indices_u32', args, {
    binary: 'u32',
  });
  if (fromWorker) return fromWorker;
  const mod = await initWasmMain();
  return mod.shop_filter_indices_u32(
    args[0],
    args[1],
    args[2],
    args[3],
    args[4],
    args[5],
    args[6],
    args[7],
    args[8]
  );
}

export function shopFilterIndicesSync(params: ShopFilterWorkerParams): Uint32Array {
  if (!isWasmMainReady()) return new Uint32Array(0);
  try {
    return getWasmSync().shop_filter_indices_u32(
      params.mainTab || 'all',
      params.subCat || 'all',
      params.rarity || 'all',
      params.style || 'all',
      params.status || 'all',
      params.sort || 'popular',
      params.query || '',
      (params.ownedIds || []).join(','),
      (params.equippedIds || []).join(',')
    );
  } catch {
    return new Uint32Array(0);
  }
}

export interface CompiledExamThemeResult {
  skin_key: string;
  data_exam_skin: string;
  is_dark: boolean;
  answer_fx: string;
  transition_fx: string;
  timer_skin: string;
  celebration_fx: string;
  graphics_tier: number;
  ultra_smooth: boolean;
  particle_budget: number;
  enable_blur: boolean;
  enable_transitions: boolean;
  enable_ambient: boolean;
  css_vars: Record<string, string>;
}

export function compileExamThemeTokensWasm(
  loadout: {
    exam_theme?: string | null;
    answer_effect?: string | null;
    transition_effect?: string | null;
    timer_skin?: string | null;
    celebration_effect?: string | null;
  },
  graphicsTier: number,
  ultraSmooth: boolean
): CompiledExamThemeResult {
  if (isWasmMainReady()) {
    try {
      const raw = getWasmSync().compile_exam_theme_tokens(
        JSON.stringify(loadout),
        graphicsTier,
        ultraSmooth
      );
      return JSON.parse(raw) as CompiledExamThemeResult;
    } catch {
      // fall through to JS fallback
    }
  }
  const themeId = (loadout.exam_theme || 'exam_theme_default').trim() || 'exam_theme_default';
  const skinKey = themeId.replace(/^exam_theme_/, '') || 'default';
  return {
    skin_key: skinKey,
    data_exam_skin: skinKey,
    is_dark: skinKey === 'cyberpunk' || skinKey === 'galaxy',
    answer_fx: loadout.answer_effect || 'default',
    transition_fx: loadout.transition_effect || 'default',
    timer_skin: loadout.timer_skin || 'default',
    celebration_fx: loadout.celebration_effect || 'default',
    graphics_tier: ultraSmooth ? 2 : graphicsTier,
    ultra_smooth: ultraSmooth,
    particle_budget: ultraSmooth ? 0 : 40,
    enable_blur: false,
    enable_transitions: !ultraSmooth,
    enable_ambient: false,
    css_vars: {},
  };
}

export interface AdaptiveFpsGuardResult {
  recommended_tier: number;
  hardware_baseline_tier: number;
  mode: 'eco' | 'balanced' | 'high';
  should_downgrade: boolean;
  should_upgrade: boolean;
  sample_count: number;
  avg_delta_ms: number;
  p95_delta_ms: number;
  estimated_hz: number;
  jank_ratio: number;
  severe_jank_ratio: number;
  particle_budget: number;
  enable_blur: boolean;
  enable_transitions: boolean;
  enable_ambient: boolean;
  reason_vi: string;
}

export function evaluateAdaptiveFpsGuardWasm(
  frameDeltas: Float32Array | number[],
  cores: number,
  memoryGb: number,
  reducedMotion: boolean,
  ultraSmooth: boolean
): AdaptiveFpsGuardResult {
  if (isWasmMainReady()) {
    try {
      const raw = getWasmSync().evaluate_adaptive_fps_guard(
        frameDeltas instanceof Float32Array ? frameDeltas : Float32Array.from(frameDeltas),
        cores,
        memoryGb,
        reducedMotion,
        ultraSmooth
      );
      return JSON.parse(raw) as AdaptiveFpsGuardResult;
    } catch {
      // fall through
    }
  }
  const tier = ultraSmooth || reducedMotion ? 2 : 3;
  return {
    recommended_tier: tier,
    hardware_baseline_tier: tier,
    mode: tier <= 2 ? 'eco' : 'balanced',
    should_downgrade: false,
    should_upgrade: false,
    sample_count: frameDeltas.length,
    avg_delta_ms: 16.6,
    p95_delta_ms: 16.6,
    estimated_hz: 60,
    jank_ratio: 0,
    severe_jank_ratio: 0,
    particle_budget: tier <= 2 ? 0 : 45,
    enable_blur: false,
    enable_transitions: true,
    enable_ambient: false,
    reason_vi: 'Cấu hình ổn định mặc định.',
  };
}

export function particlesSpawnBurstWasm(
  preset: string,
  x: number,
  y: number,
  count: number,
  palette: readonly string[]
): number {
  if (!isWasmMainReady()) return 0;
  try {
    return getWasmSync().particles_spawn_burst(preset, x, y, count, palette.join(','));
  } catch {
    return 0;
  }
}

export function particlesStepF32Wasm(dtMs: number, width: number, height: number): Float32Array {
  if (!isWasmMainReady()) return new Float32Array(0);
  try {
    return getWasmSync().particles_step_f32(dtMs, width, height);
  } catch {
    return new Float32Array(0);
  }
}

export function particlesClearWasm(): void {
  if (!isWasmMainReady()) return;
  try {
    getWasmSync().particles_clear();
  } catch {
    // ignore
  }
}

export interface MonotonicTimerSyncResult {
  is_unlimited: boolean;
  expired: boolean;
  remaining_ms: number;
  remaining_seconds: number;
  elapsed_monotonic_ms: number;
  initial_remaining_ms: number;
  estimated_server_now_ms: number;
  urgency: 'unlimited' | 'expired' | 'critical' | 'warning' | 'normal';
  formatted: string;
}

export function examMonotonicTimerSyncWasm(
  serverNowMs: number,
  expiresAtMs: number,
  clientPerfAnchorMs: number,
  clientPerfNowMs: number
): MonotonicTimerSyncResult {
  if (isWasmMainReady()) {
    try {
      const raw = getWasmSync().exam_monotonic_timer_sync(
        serverNowMs,
        expiresAtMs,
        clientPerfAnchorMs,
        clientPerfNowMs
      );
      return JSON.parse(raw) as MonotonicTimerSyncResult;
    } catch {
      // fall through to JS monotonic fallback
    }
  }
  const elapsed = Math.max(0, clientPerfNowMs - clientPerfAnchorMs);
  const estServerNow = serverNowMs + elapsed;
  const remainingMs = Math.max(0, expiresAtMs - estServerNow);
  const remainingSeconds = Math.ceil(remainingMs / 1000);
  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  return {
    is_unlimited: expiresAtMs <= 0,
    expired: expiresAtMs > 0 && remainingMs <= 0,
    remaining_ms: remainingMs,
    remaining_seconds: remainingSeconds,
    elapsed_monotonic_ms: elapsed,
    initial_remaining_ms: Math.max(0, expiresAtMs - serverNowMs),
    estimated_server_now_ms: estServerNow,
    urgency: remainingSeconds <= 0 ? 'expired' : remainingSeconds <= 120 ? 'critical' : 'normal',
    formatted: `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
  };
}

export interface ShopActionValidationRequest {
  action: 'buy' | 'equip';
  item_id: string;
  balance_mlc?: number;
  owned_ids?: readonly string[];
}

export interface ShopActionValidationResult {
  valid: boolean;
  item_id: string;
  price_mlc: number;
  remaining_balance_mlc: number;
  already_owned: boolean;
  insufficient_funds: boolean;
  equip_slot?: string;
  reason?: string;
}

export function shopValidateActionWasm(
  req: ShopActionValidationRequest
): ShopActionValidationResult {
  if (isWasmMainReady()) {
    try {
      const raw = getWasmSync().shop_validate_action_json(JSON.stringify(req));
      return JSON.parse(raw) as ShopActionValidationResult;
    } catch {
      // fall through
    }
  }
  const owned = new Set(req.owned_ids ?? []);
  const alreadyOwned = owned.has(req.item_id);
  const bal = Math.max(0, Number(req.balance_mlc ?? 0));
  if (req.action === 'equip') {
    return {
      valid: alreadyOwned,
      item_id: req.item_id,
      price_mlc: 0,
      remaining_balance_mlc: bal,
      already_owned: alreadyOwned,
      insufficient_funds: false,
      reason: alreadyOwned ? undefined : 'Bạn chưa sở hữu vật phẩm này.',
    };
  }
  return {
    valid: !alreadyOwned,
    item_id: req.item_id,
    price_mlc: 0,
    remaining_balance_mlc: bal,
    already_owned: alreadyOwned,
    insufficient_funds: false,
    reason: alreadyOwned ? 'Bạn đã sở hữu vật phẩm này.' : undefined,
  };
}

export function shopWeeklyRotationWasm(isoYear: number, isoWeek: number): unknown {
  if (!isWasmMainReady()) return null;
  try {
    return JSON.parse(getWasmSync().shop_weekly_rotation_json(isoYear, isoWeek));
  } catch {
    return null;
  }
}

export interface WasmPetBuffsResult {
  pet_id: string;
  stage: number;
  mlc_bonus_pct: number;
  exp_bonus_pct: number;
  streak_shield: boolean;
  wrong_review_reminder: boolean;
}

export function shopComputePetBuffsWasm(petId: string, xp: number): WasmPetBuffsResult {
  const safeXpNum = Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0));
  if (isWasmMainReady()) {
    try {
      const safeXp = BigInt(safeXpNum);
      return JSON.parse(
        getWasmSync().shop_compute_pet_buffs_json(petId, safeXp)
      ) as WasmPetBuffsResult;
    } catch {
      // fall through
    }
  }
  const stage = safeXpNum >= 1500 ? 4 : safeXpNum >= 600 ? 3 : safeXpNum >= 200 ? 2 : 1;
  return {
    pet_id: petId,
    stage,
    mlc_bonus_pct: stage * 2,
    exp_bonus_pct: stage * 3,
    streak_shield: stage >= 3,
    wrong_review_reminder: stage >= 2,
  };
}

export interface WasmAudioUriValidation {
  valid: boolean;
  normalized_uri: string;
  reason: string;
  is_direct_audio: boolean;
}

export function audioValidateUriWasm(uri: string): WasmAudioUriValidation {
  if (isWasmMainReady()) {
    try {
      return JSON.parse(getWasmSync().audio_validate_uri_json(uri)) as WasmAudioUriValidation;
    } catch {
      // fall through to pure-TS validator
    }
  }
  const trimmed = (uri || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      normalized_uri: '',
      reason: 'Vui lòng nhập đường dẫn âm thanh hợp lệ.',
      is_direct_audio: false,
    };
  }
  try {
    const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        valid: false,
        normalized_uri: '',
        reason: 'Chỉ hỗ trợ liên kết HTTP/HTTPS an toàn.',
        is_direct_audio: false,
      };
    }
    const isDirect = /\.(mp3|ogg|wav|m4a|aac|flac|opus|webm)(\?.*)?$/i.test(parsed.pathname);
    return {
      valid: true,
      normalized_uri: parsed.toString(),
      reason: '',
      is_direct_audio: isDirect,
    };
  } catch {
    return {
      valid: false,
      normalized_uri: '',
      reason: 'Định dạng đường dẫn âm thanh chưa hợp lệ.',
      is_direct_audio: false,
    };
  }
}

export async function examProgressBitmaskWorker(
  answers: Record<string, unknown>,
  flags: Record<string, boolean>,
  questionIds: readonly string[]
): Promise<Uint32Array> {
  const args = [JSON.stringify(answers), JSON.stringify(flags), JSON.stringify(questionIds)];
  const fromWorker = await callWorker<Uint32Array>('exam_progress_bitmask_u32', args, {
    binary: 'u32',
  });
  if (fromWorker) return fromWorker;
  const mod = await initWasmMain();
  return mod.exam_progress_bitmask_u32(args[0], args[1], args[2]);
}

export interface CmdPaletteWasmResult {
  query: string;
  total: number;
  elapsed_us?: number;
  exam_code_shortcut?: { code: string; url: string } | null;
  groups: Record<
    string,
    Array<{
      id: string;
      groupId: string;
      groupLabel: string;
      label: string;
      meta?: string;
      badge?: string;
      url: string;
    }>
  >;
}

export async function cmdPaletteQueryWorker(
  query: string,
  isAuth: boolean,
  role: string,
  limit = 6
): Promise<CmdPaletteWasmResult> {
  return invokeJson<CmdPaletteWasmResult>('cmd_palette_query_json', [query, isAuth, role, limit]);
}

export async function labsFilterIndicesWorker(
  subject: string,
  grade: number,
  engineType: string,
  difficulty: string,
  query: string
): Promise<Uint32Array> {
  const args = [subject, grade, engineType, difficulty, query];
  const fromWorker = await callWorker<Uint32Array>('labs_filter_indices_u32', args, {
    binary: 'u32',
  });
  if (fromWorker) return fromWorker;
  const mod = await initWasmMain();
  return mod.labs_filter_indices_u32(subject, grade, engineType, difficulty, query);
}

// ============================================================
// v7.0 Hyper-Upgrade Exports: Shop Filter/Sort, 7-Tier Cost, FFT Bands & Engine Factories
// ============================================================

export interface ShopFilterSortItemV7 {
  id: string;
  name: string;
  description?: string;
  category?: string;
  rarity?: string;
  source?: string;
  price_mlc?: number;
  price_mld?: number;
  owned?: boolean;
  tier?: number;
  featured_rank?: number;
  tags?: string[];
}

export interface ShopFilterOptionsV7 {
  category?: string;
  rarity?: string;
  source?: string;
  owned_only?: boolean;
  unowned_only?: boolean;
  max_price_mlc?: number;
  max_price_mld?: number;
  min_tier?: number;
  sort_by?: 'featured' | 'price_asc' | 'price_desc' | 'rarity_desc' | 'tier_desc' | 'name_asc';
}

export interface ShopFilterSortResultV7 {
  ids: string[];
  indices: number[];
  scores: number[];
  total: number;
}

export interface BatchUpgradeInputV7 {
  item_id: string;
  from_tier: number;
  to_tier: number;
}

export interface BatchBuyInputV7 {
  item_id: string;
  unit_mlc: number;
  unit_mld?: number;
  quantity?: number;
  discount_pct?: number;
}

export interface ShopBatchCostPayloadV7 {
  upgrades?: BatchUpgradeInputV7[];
  buys?: BatchBuyInputV7[];
  balance_mlc?: number;
  balance_mld?: number;
}

export interface TierStepCostV7 {
  from_tier: number;
  to_tier: number;
  label: string;
  mlc: number;
  mld: number;
}

export interface ShopBatchCostResultV7 {
  total_mlc: number;
  total_mld: number;
  upgrade_mlc: number;
  upgrade_mld: number;
  buy_mlc: number;
  buy_mld: number;
  can_afford: boolean;
  shortfall_mlc: number;
  shortfall_mld: number;
  max_tier: number;
  upgrade_breakdown: Array<{
    item_id: string;
    from_tier: number;
    to_tier: number;
    from_label: string;
    to_label: string;
    total_mlc: number;
    total_mld: number;
    steps: TierStepCostV7[];
  }>;
  buy_breakdown: Array<{
    item_id: string;
    quantity: number;
    total_mlc: number;
    total_mld: number;
  }>;
}

export const V7_UPGRADE_STEPS_FALLBACK: ReadonlyArray<{
  from_tier: number;
  to_tier: number;
  mlc: number;
  mld: number;
  label: string;
}> = [
  { from_tier: 1, to_tier: 2, mlc: 600, mld: 8, label: 'Bậc 2 · Tinh Anh' },
  { from_tier: 2, to_tier: 3, mlc: 1600, mld: 20, label: 'Bậc 3 · Sử Thi' },
  { from_tier: 3, to_tier: 4, mlc: 3800, mld: 45, label: 'Bậc 4 · Tối Thượng' },
  { from_tier: 4, to_tier: 5, mlc: 8500, mld: 95, label: 'Bậc 5 · Huyền Thoại (S)' },
  { from_tier: 5, to_tier: 6, mlc: 18000, mld: 180, label: 'Bậc 6 · Thần Thoại (SS)' },
  { from_tier: 6, to_tier: 7, mlc: 36000, mld: 340, label: 'Bậc 7 · Siêu Việt (SSS)' },
];

export function getV7TierLabel(tier: number): string {
  const clamped = Math.max(1, Math.min(7, Math.round(tier || 1)));
  if (clamped <= 1) return 'Bậc 1 · Nguyên Bản';
  return V7_UPGRADE_STEPS_FALLBACK[clamped - 2]?.label ?? 'Bậc 7 · Siêu Việt (SSS)';
}

function foldVietnameseJs(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function rarityWeightJs(rarity?: string): number {
  switch ((rarity ?? '').trim().toLowerCase()) {
    case 'limited':
    case 'exclusive':
      return 7;
    case 'supreme':
    case 'sss':
      return 6;
    case 'mythic':
    case 'ss':
    case 'unique':
      return 5;
    case 'legendary':
    case 's':
      return 4;
    case 'epic':
      return 3;
    case 'rare':
      return 2;
    default:
      return 1;
  }
}

/**
 * Vietnamese diacritic-insensitive fuzzy filter & sort for Shop v7 (WASM with exact JS fallback).
 */
export function shopFilterSortWasm(
  items: readonly ShopFilterSortItemV7[],
  query = '',
  filters: ShopFilterOptionsV7 = {}
): ShopFilterSortResultV7 {
  if (isWasmMainReady()) {
    try {
      const mod = getWasmSync() as unknown as Record<string, ((...a: unknown[]) => unknown) | undefined>;
      const fn = mod.shop_filter_sort_wasm;
      if (typeof fn === 'function') {
        const raw = fn(JSON.stringify(items), query, JSON.stringify(filters));
        if (typeof raw === 'string' && raw.length > 2) {
          return JSON.parse(raw) as ShopFilterSortResultV7;
        }
      }
    } catch {
      // fall through cleanly to deterministic JS fallback
    }
  }

  const qFolded = foldVietnameseJs(query);
  const qTokens = qFolded ? qFolded.split(/\s+/).filter(Boolean) : [];
  const catFilter = filters.category && filters.category !== 'all' ? filters.category.toLowerCase() : null;
  const rarFilter = filters.rarity && filters.rarity !== 'all' ? filters.rarity.toLowerCase() : null;
  const srcFilter = filters.source && filters.source !== 'all' ? filters.source.toLowerCase() : null;

  const matched: Array<{ idx: number; score: number }> = [];
  for (let i = 0; i < items.length; i += 1) {
    const it = items[i];
    if (catFilter && (it.category ?? '').toLowerCase() !== catFilter) continue;
    if (rarFilter && (it.rarity ?? '').toLowerCase() !== rarFilter) continue;
    if (srcFilter && (it.source ?? '').toLowerCase() !== srcFilter) continue;
    if (filters.owned_only && !it.owned) continue;
    if (filters.unowned_only && it.owned) continue;
    if (typeof filters.max_price_mlc === 'number' && (it.price_mlc ?? 0) > filters.max_price_mlc) continue;
    if (typeof filters.max_price_mld === 'number' && (it.price_mld ?? 0) > filters.max_price_mld) continue;
    if (typeof filters.min_tier === 'number' && (it.tier ?? 1) < filters.min_tier) continue;

    let score = 1;
    if (qFolded) {
      const nameF = foldVietnameseJs(it.name || '');
      const idF = foldVietnameseJs(it.id || '');
      const descF = foldVietnameseJs(it.description || '');
      const tagsF = (it.tags ?? []).map(foldVietnameseJs);
      score = 0;
      if (nameF === qFolded || idF === qFolded) score += 120;
      else if (nameF.startsWith(qFolded)) score += 95;
      else if (nameF.includes(qFolded)) score += 75;
      else if (idF.includes(qFolded)) score += 65;

      let hits = 0;
      for (const tok of qTokens) {
        if (nameF.includes(tok)) {
          score += 28;
          hits += 1;
        } else if (tagsF.some((t) => t.includes(tok))) {
          score += 20;
          hits += 1;
        } else if (descF.includes(tok) || idF.includes(tok)) {
          score += 14;
          hits += 1;
        }
      }
      if (qTokens.length > 0 && hits < qTokens.length) continue;
      if (hits === qTokens.length && qTokens.length > 0) score += 22;
      if (score <= 0) continue;
    }
    matched.push({ idx: i, score });
  }

  const sortMode = filters.sort_by ?? 'featured';
  matched.sort((a, b) => {
    const ia = items[a.idx];
    const ib = items[b.idx];
    if (qFolded && sortMode === 'featured' && b.score !== a.score) return b.score - a.score;
    switch (sortMode) {
      case 'price_asc':
        return ((ia.price_mld ?? 0) * 1000 + (ia.price_mlc ?? 0)) - ((ib.price_mld ?? 0) * 1000 + (ib.price_mlc ?? 0));
      case 'price_desc':
        return ((ib.price_mld ?? 0) * 1000 + (ib.price_mlc ?? 0)) - ((ia.price_mld ?? 0) * 1000 + (ia.price_mlc ?? 0));
      case 'rarity_desc':
        return rarityWeightJs(ib.rarity) - rarityWeightJs(ia.rarity);
      case 'tier_desc':
        return (ib.tier ?? 1) - (ia.tier ?? 1);
      case 'name_asc':
        return foldVietnameseJs(ia.name || '').localeCompare(foldVietnameseJs(ib.name || ''));
      default:
        return (ia.featured_rank ?? 0) - (ib.featured_rank ?? 0);
    }
  });

  return {
    ids: matched.map((m) => items[m.idx].id),
    indices: matched.map((m) => m.idx),
    scores: matched.map((m) => m.score),
    total: matched.length,
  };
}

/**
 * Exact 7-Tier cumulative MLC/MLD upgrade & batch buy cost calculator (WASM with exact JS fallback).
 */
export function shopBatchCostWasm(payload: ShopBatchCostPayloadV7): ShopBatchCostResultV7 {
  if (isWasmMainReady()) {
    try {
      const mod = getWasmSync() as unknown as Record<string, ((...a: unknown[]) => unknown) | undefined>;
      const fn = mod.shop_batch_cost_wasm;
      if (typeof fn === 'function') {
        const raw = fn(JSON.stringify(payload));
        if (typeof raw === 'string' && raw.length > 2) {
          return JSON.parse(raw) as ShopBatchCostResultV7;
        }
      }
    } catch {
      // fall through cleanly to exact JS fallback
    }
  }

  let upgradeMlc = 0;
  let upgradeMld = 0;
  const upgradeBreakdown = (payload.upgrades ?? []).map((u) => {
    const fromT = Math.max(1, Math.min(7, Math.round(u.from_tier || 1)));
    const toT = Math.max(fromT, Math.min(7, Math.round(u.to_tier || fromT)));
    let itemMlc = 0;
    let itemMld = 0;
    const steps: TierStepCostV7[] = [];
    for (let t = fromT; t < toT; t += 1) {
      const spec = V7_UPGRADE_STEPS_FALLBACK[t - 1];
      if (spec) {
        itemMlc += spec.mlc;
        itemMld += spec.mld;
        steps.push({ ...spec });
      }
    }
    upgradeMlc += itemMlc;
    upgradeMld += itemMld;
    return {
      item_id: u.item_id,
      from_tier: fromT,
      to_tier: toT,
      from_label: getV7TierLabel(fromT),
      to_label: getV7TierLabel(toT),
      total_mlc: itemMlc,
      total_mld: itemMld,
      steps,
    };
  });

  let buyMlc = 0;
  let buyMld = 0;
  const buyBreakdown = (payload.buys ?? []).map((b) => {
    const qty = Math.max(1, Math.floor(b.quantity ?? 1));
    const disc = Math.max(0, Math.min(90, b.discount_pct ?? 0));
    const mult = (100 - disc) / 100;
    const itemMlc = Math.round((b.unit_mlc || 0) * qty * mult);
    const itemMld = Math.round((b.unit_mld || 0) * qty * mult);
    buyMlc += itemMlc;
    buyMld += itemMld;
    return {
      item_id: b.item_id,
      quantity: qty,
      total_mlc: itemMlc,
      total_mld: itemMld,
    };
  });

  const totalMlc = upgradeMlc + buyMlc;
  const totalMld = upgradeMld + buyMld;
  const shortfallMlc =
    typeof payload.balance_mlc === 'number' ? Math.max(0, totalMlc - payload.balance_mlc) : 0;
  const shortfallMld =
    typeof payload.balance_mld === 'number' ? Math.max(0, totalMld - payload.balance_mld) : 0;

  return {
    total_mlc: totalMlc,
    total_mld: totalMld,
    upgrade_mlc: upgradeMlc,
    upgrade_mld: upgradeMld,
    buy_mlc: buyMlc,
    buy_mld: buyMld,
    can_afford: shortfallMlc === 0 && shortfallMld === 0,
    shortfall_mlc: shortfallMlc,
    shortfall_mld: shortfallMld,
    max_tier: 7,
    upgrade_breakdown: upgradeBreakdown,
    buy_breakdown: buyBreakdown,
  };
}

export interface AudioFftBandsResultV7 {
  bass: number;
  mid: number;
  treble: number;
  beatEnergy: number;
  pulse: number;
}

let jsFallbackBassEma = 0;
let jsFallbackPulse = 0;

/**
 * Splits FFT frequency bins into `[bass, mid, treble, beat_energy, pulse]` via Rust WASM
 * with zero-error JS fallback.
 */
export function audioFftBandsWasm(freqBins: Uint8Array): AudioFftBandsResultV7 {
  if (freqBins.length === 0) {
    return { bass: 0, mid: 0, treble: 0, beatEnergy: 0, pulse: 0 };
  }
  if (isWasmMainReady()) {
    try {
      const mod = getWasmSync() as unknown as Record<string, ((...a: unknown[]) => unknown) | undefined>;
      const fn = mod.audio_fft_bands_wasm;
      if (typeof fn === 'function') {
        const out = fn(freqBins) as Float32Array | number[];
        if (out && out.length >= 5) {
          return {
            bass: out[0] || 0,
            mid: out[1] || 0,
            treble: out[2] || 0,
            beatEnergy: out[3] || 0,
            pulse: out[4] || 0,
          };
        }
      }
    } catch {
      // fall through cleanly to JS band split
    }
  }

  const n = freqBins.length;
  const bassEnd = Math.min(n - 1, Math.max(2, Math.floor((n * 3) / 128)));
  const midStart = Math.min(n - 1, bassEnd + 1);
  const midEnd = Math.min(n - 1, Math.max(midStart + 1, Math.floor((n * 18) / 128)));
  const trebleStart = Math.min(n - 1, midEnd + 1);
  const trebleEnd = Math.min(n - 1, Math.max(trebleStart + 1, Math.floor((n * 72) / 128)));

  const avg = (s: number, e: number) => {
    if (s > e) return 0;
    let sum = 0;
    for (let i = s; i <= e; i += 1) sum += freqBins[i];
    return sum / ((e - s + 1) * 255);
  };
  const clamp01 = (v: number) => (v <= 0 ? 0 : v >= 1 ? 1 : v);
  const bass = clamp01(avg(0, bassEnd) * 1.15);
  const mid = clamp01(avg(midStart, midEnd) * 1.25);
  const treble = clamp01(avg(trebleStart, trebleEnd) * 1.45);
  const beatEnergy = clamp01(bass * 0.62 + mid * 0.28 + treble * 0.1);
  jsFallbackBassEma = jsFallbackBassEma === 0 ? bass : jsFallbackBassEma * 0.88 + bass * 0.12;
  if (bass > 0.15 && bass > Math.max(0.18, jsFallbackBassEma * 1.18)) {
    jsFallbackPulse = Math.max(jsFallbackPulse, clamp01(0.55 + bass * 0.45));
  } else {
    jsFallbackPulse = clamp01(Math.max(bass * 0.42, jsFallbackPulse * 0.86));
  }
  return { bass, mid, treble, beatEnergy, pulse: jsFallbackPulse };
}

export interface WasmCursorTrailEngineLike {
  configure(
    graphicsTier: number,
    itemTier: number,
    shapeIdx: number,
    speed: number,
    baseSize: number
  ): void;
  push_pointer(rawX: number, rawY: number, nowMs: number, isTouch: boolean): void;
  step(dtSec: number): Float32Array;
  get_ribbon_points(): Float32Array;
  active_count(): number;
  clear(): void;
  free?(): void;
}

export interface WasmParticleBurstEngineLike {
  set_viewport(width: number, height: number): void;
  set_graphics_tier(tier: number): void;
  trigger_upgrade_vortex(fromTier: number, toTier: number, costMlc: number, costMld: number): void;
  trigger_upgrade_burst(toTier: number): void;
  trigger_chest_charge(rarityRank: number): void;
  trigger_chest_burst(rarityRank: number): void;
  step(dtSec: number): Float32Array;
  active_count(): number;
  clear(): void;
  free?(): void;
}

export function createCursorTrailEngineWasm(maxParticles = 160): WasmCursorTrailEngineLike | null {
  if (!isWasmMainReady()) return null;
  try {
    const mod = getWasmSync() as unknown as {
      CursorTrailEngine?: new (n: number) => WasmCursorTrailEngineLike;
    };
    if (typeof mod.CursorTrailEngine === 'function') {
      return new mod.CursorTrailEngine(maxParticles);
    }
  } catch {
    // caller falls back seamlessly to typed-array JS engine
  }
  return null;
}

export function createParticleBurstEngineWasm(
  maxParticles = 280
): WasmParticleBurstEngineLike | null {
  if (!isWasmMainReady()) return null;
  try {
    const mod = getWasmSync() as unknown as {
      ParticleBurstEngine?: new (n: number) => WasmParticleBurstEngineLike;
    };
    if (typeof mod.ParticleBurstEngine === 'function') {
      return new mod.ParticleBurstEngine(maxParticles);
    }
  } catch {
    // caller falls back seamlessly to JS 3D burst engine
  }
  return null;
}
