import {
  buildAiCacheKey,
  createAbortableAiRequest,
  getAiCachedValue,
  isAbortError,
  setAiCachedValue,
} from './aiLocalCache';
import { getWasmSync, isWasmMainReady } from './wasmRuntime';
import type {
  AddStudentResponse,
  AdminAuditLogEntry,
  AdminGiftcodeItem,
  AdminSendMailPayload,
  AdminSentMailRecord,
  AdminUserResourcePayload,
  AssignedExamItem,
  AuthResponse,
  ChatChannel,
  ChatMessageItem,
  ChatRoomMembersResponse,
  ChatShareCard,
  ChatUserSearchHit,
  ClaimMailResponse,
  CodeAvailabilityResponse,
  CoinLedgerResponse,
  CreateAdminGiftcodePayload,
  CreateChatRoomPayload,
  CreateFeedbackPayload,
  CreateLessonPayload,
  CreateManualMistakePayload,
  DailyCheckinPayload,
  DailyCheckinResponse,
  DashboardLayoutConfig,
  EarnCoinsPayload,
  EarnCoinsResponse,
  EquipLoadoutPayload,
  EquipLoadoutResponse,
  Exam,
  ExamAiEnrichResponse,
  ExamMatrix,
  ExamParseV2Metadata,
  ExamParseV2Response,
  ExplainQuestionPayload,
  ExplainQuestionResponse,
  FeedbackItem,
  GiftcodeRedemptionRecord,
  HealthResponse,
  ImportStudentsFileResponse,
  InboxResponse,
  InteractiveLesson,
  KnowledgeRadarResponse,
  LibraryItem,
  LoadoutPreset,
  MembershipRequestAction,
  MembershipRequestDoc,
  MembershipRequestScope,
  MembershipTargetKind,
  MindmapNode,
  MistakeListResponse,
  MistakeNotebookEntry,
  MyExamStudioItem,
  PaginatedResponse,
  PhotoToStudyResponse,
  PublicBankDetail,
  PublicClassItem,
  PublicExamCard,
  PublicExamPreview,
  PublicProfileResponse,
  PublicStudyRoomItem,
  PurchaseItemPayload,
  PurchaseItemResponse,
  QuestItem,
  QuestsResponse,
  Question,
  QuestionBank,
  RedeemGiftcodeResponse,
  RegisterV2Payload,
  RequestOtpPayload,
  RequestOtpResponse,
  ResetPasswordPayload,
  RestrictMemberPayload,
  RoomAuditLogEntry,
  SharedMistakeDeck,
  ShareMistakeDeckPayload,
  SocraticHintPayload,
  SocraticHintResponse,
  SpacedRepetitionSessionResponse,
  StudentSearchHit,
  SubmissionResult,
  SubmissionReviewResponse,
  SyncMistakesResponse,
  SyncOutboxPayload,
  SyncOutboxResponse,
  UpdateChatRoomSettingsPayload,
  UpdateFeedbackPayload,
  UpdateProfilePayload,
  UpdateRoomRolePayload,
  User,
  UserWallet,
  Visibility,
} from '@/types';

const TOKEN_KEY = 'metalearn_auth_token';
const LEGACY_TOKEN_STORAGE = ['metalearn', 'j' + 'wt', 'token'].join('_');

export class ApiError extends Error {
  status: number;
  code: string;
  retryAfterSec?: number;

  constructor(message: string, status: number, code = 'API_ERROR', retryAfterSec?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.retryAfterSec = retryAfterSec;
  }
}

function formatFriendlyErrorJsFallback(
  raw: string,
  status: number,
  retryAfterSec: number,
  isApi: boolean,
  fallback: string
): string {
  const clean = (raw || '').trim();
  if (status === 404) {
    return clean || 'Không tìm thấy nội dung hoặc mã đề yêu cầu.';
  }
  if (status === 429) {
    return retryAfterSec > 0
      ? `Thao tác quá nhanh. Vui lòng thử lại sau ${retryAfterSec} giây.`
      : 'Bạn thao tác quá nhanh. Vui lòng thử lại sau giây lát.';
  }
  if (status === 502 || status === 503 || status === 504) {
    return 'Máy chủ đang khởi động lại hoặc quá tải tạm thời. Vui lòng chờ vài giây rồi thử lại.';
  }
  if (isApi && status === 0) {
    return 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra mạng hoặc thử lại sau vài giây.';
  }
  if (clean && !/^<!doctype|<html/i.test(clean)) {
    return clean;
  }
  return fallback || 'Đã xảy ra sự cố tạm thời. Vui lòng thử lại sau.';
}

function resolveFriendlyError(
  raw: string,
  status: number,
  retryAfterSec: number,
  isApi: boolean,
  fallback: string
): string {
  if (isWasmMainReady()) {
    try {
      return getWasmSync().friendly_error_message_wasm(
        raw,
        status,
        retryAfterSec,
        isApi,
        fallback
      );
    } catch {
      // fall through
    }
  }
  return formatFriendlyErrorJsFallback(raw, status, retryAfterSec, isApi, fallback);
}

export function toFriendlyErrorMessage(
  err: unknown,
  fallback = 'Đã xảy ra sự cố tạm thời. Vui lòng thử lại sau.'
): string {
  const isApi = err instanceof ApiError;
  const raw =
    err instanceof Error ? err.message || '' : typeof err === 'string' ? err : '';
  return resolveFriendlyError(
    raw,
    isApi ? err.status : 0,
    isApi ? err.retryAfterSec ?? 0 : 0,
    isApi,
    fallback
  );
}

export function getAuthToken(): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(TOKEN_KEY) || localStorage.getItem(LEGACY_TOKEN_STORAGE);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
      localStorage.removeItem(LEGACY_TOKEN_STORAGE);
    } else {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(LEGACY_TOKEN_STORAGE);
    }
  } catch {
    // ignore storage errors
  }
}

const EXAM_GUEST_TOKEN_PREFIX = 'ml_exam_guest_tok_';

export function saveGuestExamToken(examKey: string, token: string | null): void {
  const norm = (examKey || '').trim().toUpperCase();
  if (!norm) return;
  try {
    if (typeof localStorage === 'undefined') return;
    const key = `${EXAM_GUEST_TOKEN_PREFIX}${norm}`;
    if (token && token.trim()) {
      localStorage.setItem(key, token.trim());
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

export function loadGuestExamToken(examKey: string): string | null {
  const norm = (examKey || '').trim().toUpperCase();
  if (!norm) return null;
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(`${EXAM_GUEST_TOKEN_PREFIX}${norm}`);
  } catch {
    return null;
  }
}

export function clearGuestExamToken(examKey: string): void {
  saveGuestExamToken(examKey, null);
}

export function buildExamGuestHeaders(guestToken?: string | null): Record<string, string> {
  return guestToken && guestToken.trim() ? { 'X-Exam-Guest-Token': guestToken.trim() } : {};
}

interface RequestOptions extends RequestInit {
  skipAuth?: boolean;
  isBlob?: boolean;
  /** Marks public GET responses as browser ETag/304-cacheable without per-session headers. */
  publicCacheable?: boolean;
  /** Per-request timeout in ms (defaults to 25s via AbortSignal.timeout). */
  timeoutMs?: number;
}

export interface PageResponse<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  total_pages: number;
}

export interface CursorResponse<T> {
  items: T[];
  hasMore: boolean;
  has_more: boolean;
  nextBeforeId: string | null;
  next_cursor: string | null;
}

export function normalizePageResponse<T>(
  raw: unknown,
  fallbackLimit = 24,
  fallbackPage = 1
): PageResponse<T> {
  if (isWasmMainReady()) {
    try {
      return JSON.parse(
        getWasmSync().normalize_page_envelope_json(
          JSON.stringify(raw ?? null),
          fallbackPage,
          fallbackLimit
        )
      ) as PageResponse<T>;
    } catch {
      // fall through
    }
  }
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const items = Array.isArray(raw)
    ? (raw as T[])
    : Array.isArray(obj.items)
    ? (obj.items as T[])
    : [];
  const limit = Number(obj.limit) || fallbackLimit;
  const page = Number(obj.page) || fallbackPage;
  const total = Number(obj.total) || items.length;
  const totalPages = Math.max(1, Number(obj.totalPages ?? obj.total_pages) || Math.ceil(total / Math.max(1, limit)));
  return { items, page, limit, total, totalPages, total_pages: totalPages };
}

export function normalizeCursorResponse<T>(raw: unknown): CursorResponse<T> {
  if (isWasmMainReady()) {
    try {
      return JSON.parse(
        getWasmSync().normalize_cursor_envelope_json(JSON.stringify(raw ?? null))
      ) as CursorResponse<T>;
    } catch {
      // fall through
    }
  }
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const items = Array.isArray(raw)
    ? (raw as T[])
    : Array.isArray(obj.items)
    ? (obj.items as T[])
    : Array.isArray(obj.messages)
    ? (obj.messages as T[])
    : [];
  const nextBeforeId =
    typeof obj.nextBeforeId === 'string'
      ? obj.nextBeforeId
      : typeof obj.next_cursor === 'string'
      ? obj.next_cursor
      : null;
  const hasMore = Boolean(obj.hasMore ?? obj.has_more ?? nextBeforeId);
  return { items, hasMore, has_more: hasMore, nextBeforeId, next_cursor: nextBeforeId };
}

export interface AiRequestOptions {
  signal?: AbortSignal;
  channelKey?: string;
  bypassCache?: boolean;
  ttlMs?: number;
}

const DEFAULT_API_TIMEOUT_MS = 25_000;

function isTimeoutErrorLike(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: string }).name;
  return name === 'TimeoutError';
}

function buildRequestSignal(
  callerSignal: AbortSignal | null | undefined,
  timeoutMs: number
): { signal: AbortSignal | undefined; cleanup: () => void; didTimeout: () => boolean } {
  let timedOut = false;
  if (!(timeoutMs > 0) || typeof AbortController === 'undefined') {
    return { signal: callerSignal ?? undefined, cleanup: () => {}, didTimeout: () => false };
  }

  const supportsNativeTimeout = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function';
  if (supportsNativeTimeout && !callerSignal) {
    const ts = AbortSignal.timeout(timeoutMs);
    return {
      signal: ts,
      cleanup: () => {},
      didTimeout: () => ts.aborted && isTimeoutErrorLike(ts.reason),
    };
  }
  if (
    supportsNativeTimeout &&
    callerSignal &&
    typeof AbortSignal.any === 'function'
  ) {
    const ts = AbortSignal.timeout(timeoutMs);
    return {
      signal: AbortSignal.any([callerSignal, ts]),
      cleanup: () => {},
      didTimeout: () => ts.aborted && !callerSignal.aborted,
    };
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, timeoutMs);
  const onCallerAbort = () => ctrl.abort();
  if (callerSignal) {
    if (callerSignal.aborted) {
      clearTimeout(timer);
      ctrl.abort();
    } else {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }
  }
  return {
    signal: ctrl.signal,
    cleanup: () => {
      clearTimeout(timer);
      callerSignal?.removeEventListener('abort', onCallerAbort);
    },
    didTimeout: () => timedOut,
  };
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { skipAuth, isBlob, publicCacheable, timeoutMs = DEFAULT_API_TIMEOUT_MS, ...fetchInit } = options;
  const method = (fetchInit.method || 'GET').toUpperCase();
  const isGet = method === 'GET';
  const headers = new Headers(fetchInit.headers || {});
  const token = skipAuth || publicCacheable ? null : getAuthToken();

  if (publicCacheable || skipAuth) {
    // Strip caller-supplied auth headers to guarantee zero private-token leak on public/cached GETs
    headers.delete('Authorization');
  } else if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  headers.delete('X-Guest-Session-Id');

  const isFormData = typeof FormData !== 'undefined' && fetchInit.body instanceof FormData;
  if (!isFormData && fetchInit.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const { signal, cleanup, didTimeout } = buildRequestSignal(fetchInit.signal, timeoutMs);

  let res: Response;
  try {
    res = await fetch(path, {
      ...fetchInit,
      signal,
      cache: fetchInit.cache ?? (isGet ? 'default' : undefined),
      headers,
    });
  } catch (err) {
    if (didTimeout() || isTimeoutErrorLike(err)) {
      throw new ApiError(
        'Máy chủ phản hồi quá lâu (hết thời gian chờ). Vui lòng thử lại.',
        408,
        'TIMEOUT'
      );
    }
    if (isAbortError(err)) {
      throw err;
    }
    throw new ApiError('Không thể kết nối đến máy chủ. Vui lòng kiểm tra mạng hoặc thử lại sau.', 0, 'NETWORK_ERROR');
  } finally {
    cleanup();
  }

  if (isBlob) {
    if (!res.ok) {
      throw new ApiError(
        resolveFriendlyError('', res.status, 0, true, ''),
        res.status
      );
    }
    return (await res.blob()) as unknown as T;
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!res.ok) {
    const errObj = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>;
    const rawRetry = errObj.retry_after_sec ?? errObj.retryAfterSec;
    const headerRetry = Number(res.headers.get('Retry-After'));
    const retryAfterSec =
      typeof rawRetry === 'number' && Number.isFinite(rawRetry)
        ? rawRetry
        : Number.isFinite(headerRetry) && headerRetry > 0
        ? headerRetry
        : undefined;
    const rawServerMsg =
      (typeof errObj.error === 'string' && errObj.error.trim()) ||
      (typeof errObj.message === 'string' && errObj.message.trim()) ||
      '';
    const message = resolveFriendlyError(
      rawServerMsg,
      res.status,
      retryAfterSec ?? 0,
      true,
      ''
    );
    const code = typeof errObj.code === 'string' ? errObj.code : `HTTP_${res.status}`;
    if (res.status === 503 && code === 'SYSTEM_MAINTENANCE' && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('metalearn:maintenance', {
          detail: {
            enabled: true,
            scope: typeof errObj.scope === 'string' ? errObj.scope : 'global',
            reason:
              (typeof errObj.reason === 'string' && errObj.reason.trim()) ||
              rawServerMsg ||
              'Hệ thống đang bảo trì nâng cấp.',
            estimated_end_at:
              typeof errObj.estimated_end_at === 'string' ? errObj.estimated_end_at : null,
            allow_active_exam_grace_minutes:
              typeof errObj.allow_active_exam_grace_minutes === 'number'
                ? errObj.allow_active_exam_grace_minutes
                : 10,
          },
        })
      );
    }
    throw new ApiError(message, res.status, code, retryAfterSec);
  }

  return data as T;
}

function toQueryString(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      sp.set(k, String(v));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export interface SseEvent {
  event: string;
  data: string;
}

/**
 * Streams Server-Sent Events from a POST endpoint (supports both JSON and multipart FormData).
 */
export async function apiStreamPost(
  path: string,
  body: unknown,
  onEvent: (ev: SseEvent) => void,
  signal?: AbortSignal,
  extraHeaders?: Record<string, string>
): Promise<void> {
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const headers = new Headers({
    Accept: 'text/event-stream',
    ...(extraHeaders || {}),
  });
  if (!isFormData) {
    headers.set('Content-Type', 'application/json');
  }
  const token = getAuthToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(path, {
    method: 'POST',
    headers,
    body: body === undefined ? undefined : isFormData ? (body as FormData) : JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    let rawMsg = '';
    let code = `HTTP_${res.status}`;
    let rawRetry: unknown;
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      rawMsg =
        (typeof parsed.error === 'string' && parsed.error.trim()) ||
        (typeof parsed.message === 'string' && parsed.message.trim()) ||
        '';
      if (typeof parsed.code === 'string' && parsed.code) {
        code = parsed.code;
      }
      rawRetry = parsed.retry_after_sec ?? parsed.retryAfterSec;
    } catch {
      rawMsg = text.trim();
    }
    const headerRetry = Number(res.headers.get('Retry-After'));
    const retryAfterSec =
      typeof rawRetry === 'number' && Number.isFinite(rawRetry)
        ? rawRetry
        : Number.isFinite(headerRetry) && headerRetry > 0
        ? headerRetry
        : undefined;
    const msg = resolveFriendlyError(
      rawMsg,
      res.status,
      retryAfterSec ?? 0,
      true,
      ''
    );
    throw new ApiError(msg, res.status, code, retryAfterSec);
  }

  if (!res.body) return;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split('\n\n');
    buffer = chunks.pop() || '';
    for (const chunk of chunks) {
      let eventName = 'message';
      const dataLines: string[] = [];
      for (const line of chunk.split(/\r?\n/)) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trimStart());
        }
      }
      if (dataLines.length > 0) {
        onEvent({ event: eventName, data: dataLines.join('\n') });
      }
    }
  }
}

export const api = {
  get: <T>(path: string, options?: RequestOptions) => apiRequest<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    apiRequest<T>(path, {
      ...options,
      method: 'POST',
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    }),
  put: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    apiRequest<T>(path, {
      ...options,
      method: 'PUT',
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    apiRequest<T>(path, {
      ...options,
      method: 'PATCH',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  delete: <T>(path: string, options?: RequestOptions) => apiRequest<T>(path, { ...options, method: 'DELETE' }),
  downloadBlob: (path: string) => apiRequest<Blob>(path, { method: 'GET', isBlob: true }),
};

// ============================================================
// v2.0 Canonical API Methods (Contract #8)
// ============================================================

// 1. Auth (Real Email OTP) & Health
export const requestOtp = (payload: RequestOtpPayload) =>
  api.post<RequestOtpResponse>('/api/auth/request-otp', payload, { skipAuth: true });

export const registerWithOtp = (payload: RegisterV2Payload) =>
  api.post<AuthResponse>('/api/auth/register', payload, { skipAuth: true });

export const resetPasswordWithOtp = (payload: ResetPasswordPayload) =>
  api.post<{ ok: boolean; message: string }>('/api/auth/reset-password', payload, { skipAuth: true });

export const updateProfile = (payload: UpdateProfilePayload) =>
  api.patch<User>('/api/auth/profile', payload);

export const getHealth = () => api.get<HealthResponse>('/api/health', { skipAuth: true });

// 2. Exams, Custom Codes, Templates, Importer v2, Print, AI Explain & Proctor WS
export interface ExamsListResult {
  items: Exam[];
  next_cursor?: string | null;
  total?: number;
}

export async function getExamsSummary(params?: {
  cursor?: string;
  limit?: number;
  search?: string;
  include_questions?: boolean;
}): Promise<ExamsListResult> {
  const qs = toQueryString({
    cursor: params?.cursor,
    limit: params?.limit ?? 40,
    search: params?.search,
    include_questions: params?.include_questions ?? false,
  });
  const res = await api.get<
    Exam[] | { items?: Exam[]; exams?: Exam[]; next_cursor?: string | null; total?: number }
  >(`/api/exams${qs}`);
  if (Array.isArray(res)) {
    return { items: res, next_cursor: null, total: res.length };
  }
  const items = Array.isArray(res?.items)
    ? res.items
    : Array.isArray(res?.exams)
    ? res.exams
    : [];
  return {
    items,
    next_cursor: res?.next_cursor ?? null,
    total: typeof res?.total === 'number' ? res.total : items.length,
  };
}

export const checkExamCode = (code: string, excludeId?: string) =>
  api.get<CodeAvailabilityResponse>(
    `/api/exams/check-code${toQueryString({ code, exclude_id: excludeId })}`
  );

export const downloadExamTemplate = (format: 'docx' | 'xlsx' | 'json' | 'md') =>
  api.downloadBlob(`/api/exams/templates/${format}`);

export const parseExamFileV2 = (file: File, autoEnrich = false) => {
  const form = new FormData();
  form.append('file', file);
  if (autoEnrich) form.append('auto_enrich', 'true');
  return api.post<ExamParseV2Response>('/api/exams/parse-file-v2', form);
};

export const aiEnrichExam = (payload: { metadata: ExamParseV2Metadata; questions: Question[] }) =>
  api.post<ExamAiEnrichResponse>('/api/exams/ai-enrich', payload);

export interface AiEnrichStreamEvent {
  event: 'progress' | 'question_enriched' | 'question' | 'done' | 'error' | string;
  data: Record<string, unknown>;
}

/**
 * Streams per-question AI enrichment (detailed explanations, Bloom level, topic tag, missing key)
 * via SSE (`POST /api/exams/ai-enrich/stream`).
 */
export async function aiEnrichExamStream(
  payload: { metadata?: ExamParseV2Metadata; questions: Question[]; force?: boolean },
  onEvent: (ev: AiEnrichStreamEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  await apiStreamPost(
    '/api/exams/ai-enrich/stream',
    payload,
    (raw) => {
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(raw.data) as Record<string, unknown>;
      } catch {
        parsed = { text: raw.data };
      }
      onEvent({ event: raw.event || 'message', data: parsed });
    },
    signal
  );
}

/**
 * Streams progressive Socratic hints via SSE (`POST /api/ai/hint/stream`).
 */
export async function socraticHintStream(
  payload: SocraticHintPayload,
  onEvent: (ev: SseEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  await apiStreamPost('/api/ai/hint/stream', payload, onEvent, signal);
}

export interface OcrFixStreamPayload {
  text: string;
  subject?: string;
  is_two_column?: boolean;
  deep?: boolean;
}

/**
 * Normalizes noisy OCR text & math/chemistry formulas into clean LaTeX via SSE (`POST /api/ai/ocr-fix/stream`).
 */
export async function ocrFixStream(
  payload: OcrFixStreamPayload,
  onEvent: (ev: SseEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  await apiStreamPost('/api/ai/ocr-fix/stream', payload, onEvent, signal);
}

export interface ParseExamFileStreamPayload {
  text?: string;
  filename?: string;
  use_ai?: boolean;
  auto_enrich?: boolean;
}

/**
 * Streams exam parsing progress & structured result via SSE (`POST /api/exams/parse-file-v2/stream`).
 * Accepts either a `File` (sent as multipart FormData) or a JSON text payload.
 */
export async function parseExamFileV2Stream(
  input: File | ParseExamFileStreamPayload,
  onEvent: (ev: SseEvent) => void,
  options?: { useAi?: boolean; signal?: AbortSignal }
): Promise<void> {
  if (typeof File !== 'undefined' && input instanceof File) {
    const fd = new FormData();
    fd.append('file', input);
    if (options?.useAi) fd.append('use_ai', 'true');
    await apiStreamPost('/api/exams/parse-file-v2/stream', fd, onEvent, options?.signal);
    return;
  }
  await apiStreamPost('/api/exams/parse-file-v2/stream', input, onEvent, options?.signal);
}

export const exportExamPrint = (examId: string, format: 'docx' | 'html' = 'docx') =>
  api.downloadBlob(`/api/exams/${encodeURIComponent(examId)}/export-print${toQueryString({ format })}`);

/**
 * Downloads multi-code BLAKE3-shuffled printable exam variants (`docx` | `html` | `zip`)
 * with Master Cross-Code Answer Key Matrix.
 */
export const exportExamVariantsBlob = (
  examId: string,
  count = 4,
  startCode = 101,
  format: 'docx' | 'html' | 'zip' = 'docx'
) => {
  const safeCount = Math.max(1, Math.min(8, Math.floor(count || 4)));
  const safeStart = Math.max(1, Math.floor(startCode || 101));
  return api.downloadBlob(
    `/api/exams/${encodeURIComponent(examId)}/export-variants${toQueryString({
      count: safeCount,
      start_code: safeStart,
      format,
    })}`
  );
};

/**
 * Fetches JSON preview of multi-code shuffled variants and Master Answer Key Matrix.
 */
export const previewExamVariantsJson = (examId: string, count = 4, startCode = 101) => {
  const safeCount = Math.max(1, Math.min(8, Math.floor(count || 4)));
  const safeStart = Math.max(1, Math.floor(startCode || 101));
  return api.get<import('@/types').ExamVariantsPreviewResponse>(
    `/api/exams/${encodeURIComponent(examId)}/export-variants${toQueryString({
      count: safeCount,
      start_code: safeStart,
      format: 'json',
    })}`
  );
};

/**
 * Fetches paginated exam proctoring violation logs & per-student summaries (Owner/Admin only).
 */
export const getExamProctorLogs = (
  examId: string,
  params?: { page?: number; limit?: number; studentId?: string }
) =>
  api.get<import('@/types').ProctorLogsResponse>(
    `/api/exams/${encodeURIComponent(examId)}/proctor-logs${toQueryString({
      page: params?.page ?? 1,
      limit: params?.limit ?? 30,
      student_id: params?.studentId || undefined,
    })}`
  );

/**
 * Creates a private practice remedial exam containing the student's wrong questions from a submission.
 */
export const createRemedialExamFromSubmission = (submissionId: string) =>
  api.post<import('@/types').CreateRemedialExamResponse>(
    `/api/submissions/${encodeURIComponent(submissionId)}/create-remedial-exam`
  );

/**
 * Creates a teacher remedial exam from the exam's top most-missed questions.
 */
export const createRemedialExamFromAnalytics = (examId: string, topN = 15) => {
  const safeTopN = Math.max(1, Math.min(50, Math.floor(topN || 15)));
  return api.post<import('@/types').CreateRemedialExamResponse>(
    `/api/exams/${encodeURIComponent(examId)}/create-remedial-exam`,
    { top_n: safeTopN }
  );
};

export interface ExamMediaUploadResponse {
  ok: boolean;
  id: string;
  url: string;
  mime?: string;
  size_bytes?: number;
}

/**
 * Uploads an exam figure (WebP/PNG/JPEG, <= 5MB) either as multipart FormData or JSON `{ data_url, filename }`.
 */
export async function uploadExamMedia(
  input: File | { data_url: string; filename?: string }
): Promise<ExamMediaUploadResponse> {
  if (typeof File !== 'undefined' && input instanceof File) {
    const fd = new FormData();
    fd.append('file', input);
    return api.post<ExamMediaUploadResponse>('/api/exams/media/upload', fd);
  }
  return api.post<ExamMediaUploadResponse>('/api/exams/media/upload', input);
}

function buildExplainCacheKey(payload: ExplainQuestionPayload): string {
  return buildAiCacheKey('explain_question', {
    question_content: payload.question_content,
    question_type: payload.question_type || 'MCQ_SINGLE',
    options: payload.options,
    statements: payload.statements?.map((s) => ({ id: s.id, content: s.content, is_true: s.is_true })),
    selected_index: payload.selected_index ?? null,
    correct_index: payload.correct_index ?? null,
    selected_statements: payload.selected_statements ?? payload.tf_answers ?? null,
    user_short_answer: payload.user_short_answer ?? null,
    accepted_answers: payload.accepted_answers,
    essay_text: payload.essay_text ?? null,
    user_answer: payload.user_answer ?? null,
    correct_answer: payload.correct_answer ?? null,
    subject: payload.subject || '',
    grade_level: payload.grade_level || '',
  });
}

function extractStreamTextFromSseData(raw: string): { chunk: string; full?: string } {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '[DONE]') return { chunk: '' };
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    if (typeof parsed.delta === 'string') return { chunk: parsed.delta };
    if (typeof parsed.chunk === 'string') return { chunk: parsed.chunk };
    if (typeof parsed.token === 'string') return { chunk: parsed.token };
    if (typeof parsed.text === 'string') return { chunk: parsed.text };
    if (typeof parsed.explanation_markdown === 'string') {
      return { chunk: '', full: parsed.explanation_markdown };
    }
    if (typeof parsed.explanation === 'string') {
      return { chunk: '', full: parsed.explanation };
    }
    return { chunk: '' };
  } catch {
    return { chunk: raw };
  }
}

export async function explainQuestion(
  payload: ExplainQuestionPayload,
  options?: AiRequestOptions & { guestToken?: string | null }
): Promise<ExplainQuestionResponse> {
  const cacheKey = buildExplainCacheKey(payload);

  if (!options?.bypassCache) {
    const cached = await getAiCachedValue<ExplainQuestionResponse>(cacheKey);
    if (cached && (cached.explanation || cached.explanation_markdown)) {
      return { ...cached, cached: true };
    }
  }

  const channelKey = options?.channelKey || `explain:${payload.question_id || cacheKey}`;
  const { signal, cleanup } = createAbortableAiRequest(channelKey, options?.signal);

  try {
    const res = await api.post<ExplainQuestionResponse>('/api/ai/explain-question', payload, {
      signal,
      headers: buildExamGuestHeaders(options?.guestToken),
    });
    const text = res.explanation || res.explanation_markdown || '';
    if (text.trim()) {
      void setAiCachedValue(cacheKey, 'explain_question', res, options?.ttlMs);
    }
    return res;
  } finally {
    cleanup();
  }
}

export async function explainQuestionStream(
  payload: ExplainQuestionPayload,
  onEvent: (ev: SseEvent) => void,
  signal?: AbortSignal,
  options?: Omit<AiRequestOptions, 'signal'> & { guestToken?: string | null }
): Promise<void> {
  const cacheKey = buildExplainCacheKey(payload);

  if (!options?.bypassCache && !signal?.aborted) {
    const cached = await getAiCachedValue<ExplainQuestionResponse>(cacheKey);
    const cachedText = cached?.explanation_markdown || cached?.explanation || '';
    if (cachedText.trim()) {
      onEvent({
        event: 'message',
        data: JSON.stringify({
          explanation: cachedText,
          explanation_markdown: cachedText,
          cached: true,
          source: 'local_cache',
        }),
      });
      return;
    }
  }

  const channelKey = options?.channelKey || `explain_stream:${payload.question_id || cacheKey}`;
  const managed = createAbortableAiRequest(channelKey, signal);
  let accumulated = '';
  let fullOverride = '';

  try {
    await apiStreamPost(
      '/api/ai/explain-question/stream',
      payload,
      (ev) => {
        const extracted = extractStreamTextFromSseData(ev.data);
        if (extracted.full) {
          fullOverride = extracted.full;
        } else if (extracted.chunk) {
          accumulated += extracted.chunk;
        }
        onEvent(ev);
      },
      managed.signal,
      buildExamGuestHeaders(options?.guestToken)
    );

    const finalText = (fullOverride || accumulated).trim();
    if (finalText && !managed.signal.aborted) {
      void setAiCachedValue<ExplainQuestionResponse>(
        cacheKey,
        'explain_question',
        {
          explanation: finalText,
          explanation_markdown: finalText,
          source: 'local_cache',
          cached: true,
        },
        options?.ttlMs
      );
    }
  } finally {
    managed.cleanup();
  }
}

export interface ProctorWsOptions {
  role?: 'teacher' | 'student';
  attemptId?: string;
  studentName?: string;
}

export function buildProctorWsUrl(examId: string, opts?: ProctorWsOptions): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const token = getAuthToken();
  return `${proto}//${window.location.host}/api/ws/proctor/${encodeURIComponent(examId)}${toQueryString({
    role: opts?.role,
    attempt_id: opts?.attemptId,
    student_name: opts?.studentName,
    token: token || undefined,
  })}`;
}

// 3. Public Banks, Matrices & Mistake Notebook v2
export const getPublicBanks = (params?: { q?: string; subject?: string; grade?: string; page?: number; limit?: number }) =>
  api.get<PaginatedResponse<QuestionBank>>(`/api/public/banks${toQueryString(params || {})}`);

export const getPublicBankDetail = (slug: string) =>
  api.get<PublicBankDetail>(`/api/public/banks/${encodeURIComponent(slug)}`);

export const clonePublicBank = (slug: string) =>
  api.post<QuestionBank>(`/api/public/banks/${encodeURIComponent(slug)}/clone`);

export const checkBankSlug = (slug: string, excludeId?: string) =>
  api.get<CodeAvailabilityResponse>(`/api/banks/check-slug${toQueryString({ slug, exclude_id: excludeId })}`);

export const getPublicMatrices = (params?: { q?: string; subject?: string; grade?: string; page?: number; limit?: number }) =>
  api.get<PaginatedResponse<ExamMatrix>>(`/api/public/matrices${toQueryString(params || {})}`);

export const getPublicMatrixDetail = (slug: string) =>
  api.get<ExamMatrix>(`/api/public/matrices/${encodeURIComponent(slug)}`);

export const clonePublicMatrix = (slug: string) =>
  api.post<ExamMatrix>(`/api/public/matrices/${encodeURIComponent(slug)}/clone`);

export const createExamFromPublicMatrix = (slug: string, payload?: Record<string, unknown>) =>
  api.post<Exam>(`/api/public/matrices/${encodeURIComponent(slug)}/create-exam`, payload || {});

export const getMatrixById = (id: string) =>
  api.get<ExamMatrix>(`/api/matrices/${encodeURIComponent(id)}`);

export const updateMatrix = (
  id: string,
  payload: Partial<{
    name: string;
    description: string;
    visibility: Visibility;
    share_slug: string;
    allow_clone: boolean;
    subject: string;
    grade_level: string;
  }>
) => api.patch<ExamMatrix>(`/api/matrices/${encodeURIComponent(id)}`, payload);

export const getMistakesV2 = (params?: {
  page?: number;
  limit?: number;
  subject?: string;
  due_only?: boolean;
  mastered?: boolean;
}) => api.get<MistakeListResponse>(`/api/mistakes${toQueryString(params || {})}`);

export const saveManualMistake = (payload: CreateManualMistakePayload) =>
  api.post<MistakeNotebookEntry>('/api/mistakes', payload);

export const reviewMistake = (
  id: string,
  quality: number,
  fsrs?: {
    fsrs_stability?: number;
    fsrs_difficulty?: number;
    fsrs_state?: string;
    fsrs_reps?: number;
    fsrs_lapses?: number;
    fsrs_last_review_ms?: number;
    next_review_at_ms?: number;
  }
) =>
  api.post<MistakeNotebookEntry>(`/api/mistakes/${encodeURIComponent(id)}/review`, {
    quality,
    ...(fsrs || {}),
  });

export const shareMistakeDeck = (payload: ShareMistakeDeckPayload) =>
  api.post<SharedMistakeDeck>('/api/mistakes/share-deck', payload);

export const getPublicMistakeDecks = (params?: { q?: string; subject?: string }) =>
  api.get<SharedMistakeDeck[] | PaginatedResponse<SharedMistakeDeck>>(
    `/api/public/mistake-decks${toQueryString(params || {})}`,
    { skipAuth: true }
  );

export const getPublicMistakeDeckDetail = (slug: string) =>
  api.get<SharedMistakeDeck>(`/api/public/mistake-decks/${encodeURIComponent(slug)}`, { skipAuth: true });

// 4. Knowledge Flywheel, Mindmap, Socratic, Photo-to-Study & Library 2D/3D
export const generateModulesStream = (
  pathId: string,
  payload: Record<string, unknown> | undefined,
  onEvent: (ev: SseEvent) => void,
  signal?: AbortSignal
) =>
  apiStreamPost(
    `/api/learning/paths/${encodeURIComponent(pathId)}/generate-modules/stream`,
    payload || {},
    onEvent,
    signal
  );

export const generateModuleMindmap = (pathId: string, moduleId: string) =>
  api.post<{ mindmap_tree: MindmapNode }>(
    `/api/learning/paths/${encodeURIComponent(pathId)}/modules/${encodeURIComponent(moduleId)}/mindmap`
  );

export async function getSocraticHint(
  payload: SocraticHintPayload,
  options?: AiRequestOptions
): Promise<SocraticHintResponse> {
  const cacheKey = buildAiCacheKey('socratic_hint', {
    question_content: payload.question_content,
    options: payload.options,
    subject: payload.subject || '',
    grade_level: payload.grade_level || '',
    hint_step: payload.hint_step,
  });

  if (!options?.bypassCache) {
    const cached = await getAiCachedValue<SocraticHintResponse>(cacheKey);
    if (cached && cached.hint) {
      return cached;
    }
  }

  const channelKey = options?.channelKey || `socratic:${cacheKey}`;
  const { signal, cleanup } = createAbortableAiRequest(channelKey, options?.signal);

  try {
    const res = await api.post<SocraticHintResponse>('/api/learning/socratic-hint', payload, { signal });
    if (res.hint && res.hint.trim()) {
      void setAiCachedValue(cacheKey, 'socratic_hint', res, options?.ttlMs);
    }
    return res;
  } finally {
    cleanup();
  }
}

export const photoToStudy = (image: File, subject?: string, gradeLevel?: string) => {
  const form = new FormData();
  form.append('image', image);
  if (subject) form.append('subject', subject);
  if (gradeLevel) form.append('grade_level', gradeLevel);
  return api.post<PhotoToStudyResponse>('/api/learning/photo-to-study', form);
};

export interface LabProgressSummary {
  lab_id: string;
  completed: boolean;
  quiz_passed: boolean;
  quiz_score?: number;
  quiz_total?: number;
  runs_count?: number;
  updated_at?: string;
}

export interface MyLabProgressResponse {
  completed_ids: string[];
  progress_by_id: Record<string, LabProgressSummary>;
  completed_count: number;
  total_exp_earned: number;
  total_mlc_earned: number;
}

export interface SaveLabProgressPayload {
  lab_id: string;
  subject?: string;
  completed_steps?: number[];
  quiz_passed: boolean;
  quiz_score: number;
  quiz_total?: number;
}

export interface SaveLabProgressResponse {
  ok: boolean;
  lab_id?: string;
  completed?: boolean;
  quiz_passed?: boolean;
  rewarded?: boolean;
  already_rewarded?: boolean;
  mlc_awarded?: number;
  exp_awarded?: number;
  awarded_mlc?: number;
  coins_awarded?: number;
}

export const getLibraryV2 = (params?: {
  education_level?: string;
  grade_level?: string;
  subject?: string;
  chapter?: string;
  content_type?: string;
  status?: 'all' | 'completed' | 'uncompleted';
  q?: string;
  page?: number;
  limit?: number;
}) => {
  const isAnon = !getAuthToken();
  const query = {
    ...(params || {}),
    status: params?.status && params.status !== 'all' ? params.status : undefined,
  };
  return api.get<PaginatedResponse<LibraryItem>>(`/api/library${toQueryString(query)}`, {
    publicCacheable: isAnon,
    skipAuth: isAnon,
  });
};

export const getLibrary = getLibraryV2;

export const getMyLabProgress = () =>
  api.get<MyLabProgressResponse>('/api/library/progress/mine');

export const saveLabProgress = (payload: SaveLabProgressPayload) =>
  api.post<SaveLabProgressResponse>('/api/library/progress', payload);

// 5. Classroom 2.0 & Interactive Lesson Studio
export const checkClassCode = (code: string, excludeId?: string) =>
  api.get<CodeAvailabilityResponse>(`/api/classes/check-code${toQueryString({ code, exclude_id: excludeId })}`);

export const searchStudentsForClass = (q: string) =>
  api.get<StudentSearchHit[]>(`/api/classes/search-students${toQueryString({ q })}`);

export const addStudentToClass = (classId: string, identifier: string) =>
  api.post<AddStudentResponse>(`/api/classes/${encodeURIComponent(classId)}/add-student`, { identifier });

export const importClassStudentsFile = async (classId: string, file: File): Promise<ImportStudentsFileResponse> => {
  const form = new FormData();
  form.append('file', file);
  const raw = await api.post<
    Omit<ImportStudentsFileResponse, 'skipped'> & {
      skipped?: number | Array<{ row?: number; identifier?: string; reason?: string }>;
      skipped_count?: number;
    }
  >(`/api/classes/${encodeURIComponent(classId)}/students/import-file`, form);

  const skippedDetails = Array.isArray(raw.skipped) ? raw.skipped : [];
  const skippedCount =
    typeof raw.skipped_count === 'number'
      ? raw.skipped_count
      : typeof raw.skipped === 'number'
      ? raw.skipped
      : skippedDetails.length;

  return {
    ...raw,
    skipped: skippedCount,
    skipped_count: skippedCount,
    skipped_details: skippedDetails,
  };
};

export const unbanClassStudent = (classId: string, studentId: string) =>
  api.post<{ ok: boolean }>(
    `/api/classes/${encodeURIComponent(classId)}/students/${encodeURIComponent(studentId)}/unban`
  );

export const listLessons = () => api.get<InteractiveLesson[] | { items?: InteractiveLesson[] }>('/api/lessons');

export const getLesson = (id: string) =>
  api.get<InteractiveLesson>(`/api/lessons/${encodeURIComponent(id)}`);

export const createLesson = (payload: CreateLessonPayload) =>
  api.post<InteractiveLesson>('/api/lessons', payload);

export const updateLesson = (id: string, payload: Partial<CreateLessonPayload>) =>
  api.patch<InteractiveLesson>(`/api/lessons/${encodeURIComponent(id)}`, payload);

export const deleteLesson = (id: string) =>
  api.delete<{ ok?: boolean }>(`/api/lessons/${encodeURIComponent(id)}`);

export const assignLessonToClasses = (id: string, classIds: string[]) =>
  api.post<{ ok?: boolean; assigned_count?: number }>(
    `/api/lessons/${encodeURIComponent(id)}/assign`,
    { class_ids: classIds }
  );

export const publishLessonToLibrary = (id: string, anonymous = false) =>
  api.post<{ ok?: boolean; library_item_id?: string }>(
    `/api/lessons/${encodeURIComponent(id)}/publish-library`,
    { anonymous }
  );

// 6. Feedback (Đội ngũ DNT)
export const submitFeedback = (payload: CreateFeedbackPayload) =>
  api.post<FeedbackItem>('/api/feedback', payload);

export const getAdminFeedback = (params?: { status?: string; page?: number; limit?: number }) =>
  api.get<FeedbackItem[] | PaginatedResponse<FeedbackItem>>(`/api/admin/feedback${toQueryString(params || {})}`);

export const updateAdminFeedback = (id: string, payload: UpdateFeedbackPayload) =>
  api.patch<FeedbackItem>(`/api/admin/feedback/${encodeURIComponent(id)}`, payload);

// ============================================================
// 7. v3.0 Ultra — Economy, MetaLearn Coin & Outbox Sync API
// ============================================================

export const getEconomyWallet = () => api.get<UserWallet>('/api/economy/wallet');

export const earnEconomyCoins = (payload: EarnCoinsPayload) =>
  api.post<EarnCoinsResponse>('/api/economy/earn', payload);

export const checkinEconomyDaily = (payload?: DailyCheckinPayload) =>
  api.post<DailyCheckinResponse>('/api/economy/checkin', payload || {});

export const purchaseEconomyItem = (payload: PurchaseItemPayload) =>
  api.post<PurchaseItemResponse>('/api/economy/purchase', payload);

export const equipEconomyLoadout = (payload: EquipLoadoutPayload) =>
  api.put<EquipLoadoutResponse>('/api/economy/equip', payload);

export const getEconomyLedger = (params?: { page?: number; limit?: number }) =>
  api.get<CoinLedgerResponse>(`/api/economy/ledger${toQueryString(params || {})}`);

export const syncEconomyOutbox = (payload: SyncOutboxPayload) =>
  api.post<SyncOutboxResponse>('/api/economy/sync-outbox', payload);

// ============================================================
// 8. Phase 2 — User Inbox, Giftcode Redemption & Admin v2 APIs
// ============================================================

export const getInbox = () => api.get<InboxResponse>('/api/inbox');

export const markMailRead = (id: string) =>
  api.post<{ ok: boolean }>(`/api/inbox/${encodeURIComponent(id)}/read`);

export const claimMail = (id: string) =>
  api.post<ClaimMailResponse>(`/api/inbox/${encodeURIComponent(id)}/claim`);

export const claimAllMail = () =>
  api.post<ClaimMailResponse>('/api/inbox/claim-all');

export const deleteMail = (id: string) =>
  api.delete<{ ok: boolean }>(`/api/inbox/${encodeURIComponent(id)}`);

export const redeemGiftcode = (code: string) =>
  api.post<RedeemGiftcodeResponse>('/api/giftcodes/redeem', { code: code.trim() });

export const getAdminGiftcodes = () =>
  api.get<AdminGiftcodeItem[] | { items?: AdminGiftcodeItem[] }>('/api/admin/giftcodes');

export const createAdminGiftcode = (payload: CreateAdminGiftcodePayload) =>
  api.post<AdminGiftcodeItem | { items: AdminGiftcodeItem[] }>('/api/admin/giftcodes', payload);

export const updateAdminGiftcode = (
  id: string,
  payload: Partial<CreateAdminGiftcodePayload>
) => api.patch<AdminGiftcodeItem>(`/api/admin/giftcodes/${encodeURIComponent(id)}`, payload);

export const deleteAdminGiftcode = (id: string) =>
  api.delete<{ ok: boolean }>(`/api/admin/giftcodes/${encodeURIComponent(id)}`);

export const getAdminGiftcodeRedemptions = (id: string) =>
  api.get<GiftcodeRedemptionRecord[] | { items?: GiftcodeRedemptionRecord[] }>(
    `/api/admin/giftcodes/${encodeURIComponent(id)}/redemptions`
  );

export const updateAdminUserResources = (
  userId: string,
  payload: AdminUserResourcePayload
) =>
  api.post<{ ok: boolean; user?: User; wallet?: UserWallet }>(
    `/api/admin/users/${encodeURIComponent(userId)}/resources`,
    payload
  );

export const sendAdminMail = (payload: AdminSendMailPayload) =>
  api.post<{ ok: boolean; sent_count?: number; mail?: AdminSentMailRecord }>(
    '/api/admin/mail/send',
    payload
  );

export const getAdminSentMail = () =>
  api.get<AdminSentMailRecord[] | { items?: AdminSentMailRecord[] }>('/api/admin/mail/sent');

export const getAdminAuditLogs = (params?: {
  page?: number;
  limit?: number;
  action?: string;
}) =>
  api.get<PaginatedResponse<AdminAuditLogEntry> | AdminAuditLogEntry[]>(
    `/api/admin/audit-logs${toQueryString(params || {})}`
  );

// ============================================================
// 9. Phase 3 & 5 — Chat, Quests, Economy Gifts, Knowledge Radar & Profile
// ============================================================

export const getChatChannels = () =>
  api.get<ChatChannel[] | { channels?: ChatChannel[]; items?: ChatChannel[] }>('/api/chat/channels');

export function buildChatMessagesQuery(params?: {
  beforeId?: string;
  before?: string;
  limit?: number;
}): string {
  // Keep `beforeId` and legacy epoch-ms `before` strictly separate so backend cursor fallback works
  return toQueryString({
    beforeId: params?.beforeId,
    before: params?.before,
    limit: params?.limit,
  });
}

export const getChatMessages = (
  channelId: string,
  params?: { beforeId?: string; before?: string; limit?: number }
) => {
  const qs = buildChatMessagesQuery(params);
  return api.get<
    | ChatMessageItem[]
    | (CursorResponse<ChatMessageItem> & { messages?: ChatMessageItem[] })
    | { messages?: ChatMessageItem[]; items?: ChatMessageItem[]; next_cursor?: string | null; hasMore?: boolean; nextBeforeId?: string | null }
  >(`/api/chat/channels/${encodeURIComponent(channelId)}/messages${qs}`);
};

export interface EconomyCatalogQuery {
  page?: number;
  limit?: number;
  category?: string;
  megaGroup?: string;
  style?: string;
  status?: 'all' | 'owned' | 'unowned' | 'equipped';
  rarity?: string;
  q?: string;
  sort?: string;
}

export async function getEconomyCatalogPage<T = Record<string, unknown>>(
  params: EconomyCatalogQuery = {}
): Promise<PageResponse<T> & { mega_counts?: Record<string, number>; category_counts?: Record<string, number> }> {
  const qs = toQueryString({
    page: params.page ?? 1,
    limit: params.limit ?? 24,
    category: params.category,
    megaGroup: params.megaGroup,
    style: params.style,
    status: params.status && params.status !== 'all' ? params.status : undefined,
    rarity: params.rarity,
    q: params.q,
    sort: params.sort,
  });
  const isUserScoped = Boolean(params.status && params.status !== 'all');
  const raw = await api.get<Record<string, unknown>>(`/api/economy/catalog${qs}`, {
    skipAuth: !isUserScoped,
    publicCacheable: !isUserScoped,
  });
  const page = normalizePageResponse<T>(raw, params.limit ?? 24, params.page ?? 1);
  return {
    ...page,
    mega_counts:
      raw && typeof raw.mega_counts === 'object' && raw.mega_counts !== null
        ? (raw.mega_counts as Record<string, number>)
        : undefined,
    category_counts:
      raw && typeof raw.category_counts === 'object' && raw.category_counts !== null
        ? (raw.category_counts as Record<string, number>)
        : undefined,
  };
}

export interface EconomyPresetPayload {
  name: string;
  equipped?: Record<string, unknown>;
}

export const getEconomyPresets = () =>
  api.get<{ presets?: LoadoutPreset[]; max_presets?: number; maxPresets?: number }>(
    '/api/economy/presets'
  );

export const createEconomyPreset = (payload: EconomyPresetPayload) =>
  api.post<{ ok?: boolean; preset?: LoadoutPreset; presets?: LoadoutPreset[]; max_presets?: number }>(
    '/api/economy/presets',
    payload
  );

export const updateEconomyPreset = (id: string, payload: Partial<EconomyPresetPayload>) =>
  api.put<{ ok?: boolean; preset?: LoadoutPreset; presets?: LoadoutPreset[] }>(
    `/api/economy/presets/${encodeURIComponent(id)}`,
    payload
  );

export const deleteEconomyPreset = (id: string) =>
  api.delete<{ ok?: boolean; presets?: LoadoutPreset[] }>(
    `/api/economy/presets/${encodeURIComponent(id)}`
  );

export const equipEconomyPreset = (id: string) =>
  api.post<EquipLoadoutResponse>(`/api/economy/presets/${encodeURIComponent(id)}/equip`, {});

export const sendChatMessage = (
  channelId: string,
  payload: {
    content: string;
    client_msg_id?: string;
    sticker_id?: string | null;
    share_card?: ChatShareCard | null;
    lucky_mlc?: { amount: number; recipient_id?: string; note?: string } | null;
  }
) => api.post<ChatMessageItem>(`/api/chat/channels/${encodeURIComponent(channelId)}/messages`, payload);

// ============================================================
// 10. Phase 3 — Public Classrooms, Two-Way Consent & Room RBAC
// ============================================================

export interface PublicClassesQuery {
  q?: string;
  subject?: string;
  grade?: string;
  joinMode?: string;
  sort?: 'popular' | 'newest';
  page?: number;
  limit?: number;
}

export async function getPublicClasses(
  params: PublicClassesQuery = {}
): Promise<PageResponse<PublicClassItem>> {
  const qs = toQueryString({
    q: params.q,
    subject: params.subject,
    grade: params.grade,
    joinMode: params.joinMode,
    sort: params.sort,
    page: params.page ?? 1,
    limit: params.limit ?? 12,
  });
  const isAnon = !getAuthToken();
  const raw = await api.get<unknown>(`/api/public/classes${qs}`, {
    publicCacheable: isAnon,
    skipAuth: isAnon,
  });
  return normalizePageResponse<PublicClassItem>(raw, params.limit ?? 12, params.page ?? 1);
}

export const disbandClass = (classId: string, confirmName: string) =>
  api.post<{ ok: boolean; disbanded?: boolean }>(
    `/api/classes/${encodeURIComponent(classId)}/disband`,
    { confirm_name: confirmName }
  );

export const sendCommunityInvite = (payload: {
  target_kind: MembershipTargetKind;
  target_id: string;
  identifier: string;
  message?: string;
}) =>
  api.post<{ ok?: boolean; invited?: boolean; request?: MembershipRequestDoc }>(
    '/api/community/invites',
    payload
  );

export const submitJoinRequest = (payload: {
  target_kind: MembershipTargetKind;
  target_id: string;
  message?: string;
}) =>
  api.post<{
    ok?: boolean;
    joined?: boolean;
    status?: string;
    request?: MembershipRequestDoc;
  }>('/api/community/join-requests', payload);

export interface CommunityRequestsQuery {
  scope?: MembershipRequestScope;
  status?: string;
  target_kind?: MembershipTargetKind | '';
  page?: number;
  limit?: number;
}

export async function getCommunityRequests(
  params: CommunityRequestsQuery = {}
): Promise<PageResponse<MembershipRequestDoc> & { pending_count: number }> {
  const qs = toQueryString({
    scope: params.scope ?? 'all',
    status: params.status || undefined,
    target_kind: params.target_kind || undefined,
    page: params.page ?? 1,
    limit: params.limit ?? 20,
  });
  const raw = await api.get<Record<string, unknown>>(`/api/community/requests${qs}`);
  const page = normalizePageResponse<MembershipRequestDoc>(raw, params.limit ?? 20, params.page ?? 1);
  const pendingCount =
    raw && typeof raw.pending_count === 'number' && Number.isFinite(raw.pending_count)
      ? raw.pending_count
      : 0;
  return { ...page, pending_count: pendingCount };
}

export const respondCommunityRequest = (
  requestId: string,
  action: MembershipRequestAction
) =>
  api.post<{ ok?: boolean; status?: string; request?: MembershipRequestDoc }>(
    `/api/community/requests/${encodeURIComponent(requestId)}/respond`,
    { action }
  );

export const createChatRoom = (payload: CreateChatRoomPayload) =>
  api.post<{
    ok?: boolean;
    channel?: ChatChannel;
    invited_count?: number;
    invites?: MembershipRequestDoc[];
    invite_errors?: Array<{ identifier: string; error: string }>;
    id?: string;
  } & Partial<ChatChannel>>('/api/chat/rooms', payload);

export interface PublicStudyRoomsQuery {
  q?: string;
  subject?: string;
  grade?: string;
  joinMode?: string;
  page?: number;
  limit?: number;
}

export async function getPublicStudyRooms(
  params: PublicStudyRoomsQuery = {}
): Promise<PageResponse<PublicStudyRoomItem>> {
  const qs = toQueryString({
    q: params.q,
    subject: params.subject,
    grade: params.grade,
    joinMode: params.joinMode,
    page: params.page ?? 1,
    limit: params.limit ?? 12,
  });
  const isAnon = !getAuthToken();
  const raw = await api.get<unknown>(`/api/public/study-rooms${qs}`, {
    publicCacheable: isAnon,
    skipAuth: isAnon,
  });
  return normalizePageResponse<PublicStudyRoomItem>(raw, params.limit ?? 12, params.page ?? 1);
}

export const updateChatRoomSettings = (
  channelId: string,
  payload: UpdateChatRoomSettingsPayload
) =>
  api.patch<{ ok?: boolean; channel?: ChatChannel } & Partial<ChatChannel>>(
    `/api/chat/channels/${encodeURIComponent(channelId)}/settings`,
    payload
  );

export const getChatRoomMembers = (channelId: string) =>
  api.get<ChatRoomMembersResponse>(
    `/api/chat/channels/${encodeURIComponent(channelId)}/members`
  );

export const updateChatRoomRole = (
  channelId: string,
  payload: UpdateRoomRolePayload
) =>
  api.post<{ ok?: boolean; channel?: ChatChannel }>(
    `/api/chat/channels/${encodeURIComponent(channelId)}/members/role`,
    payload
  );

export const restrictChatRoomMember = (
  channelId: string,
  payload: RestrictMemberPayload
) =>
  api.post<{ ok?: boolean }>(
    `/api/chat/channels/${encodeURIComponent(channelId)}/members/restrict`,
    payload
  );

export const kickChatRoomMember = (
  channelId: string,
  payload: { user_id: string; reason?: string }
) =>
  api.post<{ ok?: boolean }>(
    `/api/chat/channels/${encodeURIComponent(channelId)}/members/kick`,
    payload
  );

export const banChatRoomMember = (
  channelId: string,
  payload: { user_id: string; reason: string; unban?: boolean }
) =>
  api.post<{ ok?: boolean }>(
    `/api/chat/channels/${encodeURIComponent(channelId)}/members/ban`,
    payload
  );

export const disbandChatRoom = (channelId: string, confirmName: string) =>
  api.post<{ ok?: boolean; disbanded?: boolean }>(
    `/api/chat/channels/${encodeURIComponent(channelId)}/disband`,
    { confirm_name: confirmName }
  );

export async function getChatRoomAuditLogs(
  channelId: string,
  params: { page?: number; limit?: number } = {}
): Promise<PageResponse<RoomAuditLogEntry>> {
  const qs = toQueryString({
    page: params.page ?? 1,
    limit: params.limit ?? 20,
  });
  const raw = await api.get<unknown>(
    `/api/chat/channels/${encodeURIComponent(channelId)}/audit-logs${qs}`
  );
  return normalizePageResponse<RoomAuditLogEntry>(raw, params.limit ?? 20, params.page ?? 1);
}

// ============================================================
// 11. Phase 4 — Public Exam Library, My Exam Studio & Spaced Rep
// ============================================================

export interface PublicExamsQuery {
  q?: string;
  subject?: string;
  grade?: string;
  chapter?: string;
  difficulty?: string;
  durationMin?: number;
  durationMax?: number;
  bookmarkedOnly?: boolean;
  sort?: 'popular' | 'newest' | 'rating' | 'duration_asc' | 'duration_desc';
  page?: number;
  limit?: number;
}

export async function getPublicExams(
  params: PublicExamsQuery = {}
): Promise<PageResponse<PublicExamCard>> {
  const qs = toQueryString({
    q: params.q,
    subject: params.subject,
    grade: params.grade,
    chapter: params.chapter,
    difficulty: params.difficulty,
    durationMin: params.durationMin,
    durationMax: params.durationMax,
    bookmarkedOnly: params.bookmarkedOnly ? 'true' : undefined,
    sort: params.sort,
    page: params.page ?? 1,
    limit: params.limit ?? 12,
  });
  const isAnon = !getAuthToken();
  const raw = await api.get<unknown>(`/api/public/exams${qs}`, {
    publicCacheable: isAnon,
    skipAuth: isAnon,
  });
  return normalizePageResponse<PublicExamCard>(raw, params.limit ?? 12, params.page ?? 1);
}

export const getPublicExamPreview = (examId: string) =>
  api.get<PublicExamPreview>(`/api/public/exams/${encodeURIComponent(examId)}/preview`);

export const toggleExamBookmark = (examId: string, bookmarked?: boolean) =>
  api.post<{ ok: boolean; is_bookmarked: boolean; bookmark_count: number }>(
    `/api/exams/${encodeURIComponent(examId)}/bookmark`,
    bookmarked === undefined ? {} : { bookmarked }
  );

export const rateExam = (examId: string, rating: number) =>
  api.post<{ ok: boolean; my_rating: number; rating_avg: number; rating_count: number }>(
    `/api/exams/${encodeURIComponent(examId)}/rate`,
    { rating }
  );

export interface MyExamsStudioQuery {
  q?: string;
  subject?: string;
  grade?: string;
  visibility?: string;
  status?: 'active' | 'trash';
  sort?: 'updated_desc' | 'created_desc' | 'attempts_desc' | 'title_asc';
  page?: number;
  limit?: number;
}

export async function getMyExamsStudio(
  params: MyExamsStudioQuery = {}
): Promise<PageResponse<MyExamStudioItem>> {
  const qs = toQueryString({
    q: params.q,
    subject: params.subject,
    grade: params.grade,
    visibility: params.visibility,
    status: params.status ?? 'active',
    sort: params.sort ?? 'updated_desc',
    page: params.page ?? 1,
    limit: params.limit ?? 12,
  });
  const raw = await api.get<unknown>(`/api/exams/mine${qs}`);
  return normalizePageResponse<MyExamStudioItem>(raw, params.limit ?? 12, params.page ?? 1);
}

export const updateExamVisibility = (
  examId: string,
  payload: {
    visibility: string;
    class_ids?: string[];
    is_published?: boolean;
  }
) =>
  api.patch<{
    ok?: boolean;
    visibility?: string;
    class_ids?: string[];
    is_published?: boolean;
  }>(`/api/exams/${encodeURIComponent(examId)}/visibility`, payload);

export const patchExamRankingConfig = (
  examId: string,
  payload: {
    ranking_criteria: import('@/types/v2').RankingCriterion[];
    enabled?: boolean;
    class?: string;
    q?: string;
    limit?: number;
  }
) =>
  api.patch<import('@/types/v2').UpdateRankingConfigResponse>(
    `/api/exams/${encodeURIComponent(examId)}/ranking-config`,
    payload
  );

export const softDeleteExam = (examId: string, permanent = false) =>
  api.delete<{ ok: boolean; soft_deleted?: boolean; permanent?: boolean; deleted_at?: string }>(
    `/api/exams/${encodeURIComponent(examId)}${permanent ? '?permanent=true' : ''}`
  );

export const restoreExam = (examId: string) =>
  api.post<{ ok: boolean; restored?: boolean }>(
    `/api/exams/${encodeURIComponent(examId)}/restore`,
    {}
  );

export const duplicateExam = (examId: string) =>
  api.post<Exam>(`/api/exams/${encodeURIComponent(examId)}/duplicate`, {});

export async function getAssignedExams(
  page = 1,
  limit = 12
): Promise<PageResponse<AssignedExamItem>> {
  const qs = toQueryString({ page, limit });
  const raw = await api.get<unknown>(`/api/exams/assigned${qs}`);
  return normalizePageResponse<AssignedExamItem>(raw, limit, page);
}

export async function getMySubmissionsPage(
  page = 1,
  limit = 12
): Promise<PageResponse<SubmissionResult>> {
  const qs = toQueryString({ page, limit, summary: 'true' });
  const raw = await api.get<unknown>(`/api/submissions/me${qs}`);
  return normalizePageResponse<SubmissionResult>(raw, limit, page);
}

export const getSubmissionReview = (submissionId: string, guestToken?: string | null) =>
  api.get<SubmissionReviewResponse>(
    `/api/submissions/${encodeURIComponent(submissionId)}/review`,
    { headers: buildExamGuestHeaders(guestToken) }
  );

export const syncSubmissionMistakes = (
  submissionId: string,
  questionIndices?: number[]
) =>
  api.post<SyncMistakesResponse>(
    `/api/submissions/${encodeURIComponent(submissionId)}/sync-mistakes`,
    questionIndices && questionIndices.length > 0
      ? { question_indices: questionIndices }
      : {}
  );

export const getSpacedRepetitionSession = (limit = 15, subject?: string) =>
  api.get<SpacedRepetitionSessionResponse>(
    `/api/mistakes/spaced-session${toQueryString({ limit, subject })}`
  );

export const submitMistakeReview = (mistakeId: string, quality: number) =>
  api.post<MistakeNotebookEntry>(
    `/api/mistakes/${encodeURIComponent(mistakeId)}/review`,
    { quality }
  );

export const openDmChannel = (userId: string) =>
  api.post<ChatChannel>(`/api/chat/dm/${encodeURIComponent(userId)}`, {});

export const searchChatUsers = (q: string) =>
  api.get<ChatUserSearchHit[] | { users?: ChatUserSearchHit[]; items?: ChatUserSearchHit[] }>(
    `/api/chat/users/search${toQueryString({ q })}`
  );

export const reactChatMessage = (messageId: string, emoji: string) =>
  api.post<{ ok: boolean; reactions?: Record<string, string[]> }>(
    `/api/chat/messages/${encodeURIComponent(messageId)}/react`,
    { emoji }
  );

export const deleteChatMessage = (messageId: string) =>
  api.delete<{ ok: boolean }>(`/api/chat/messages/${encodeURIComponent(messageId)}`);

export const reportChatMessage = (messageId: string, reason: string) =>
  api.post<{ ok: boolean }>('/api/chat/report', { message_id: messageId, reason });

export const muteChatUser = (
  userId: string,
  durationMinutes: number,
  reason: string,
  channelId?: string
) =>
  api.post<{ ok: boolean }>('/api/chat/mute', {
    user_id: userId,
    duration_minutes: durationMinutes,
    reason,
    ...(channelId ? { channel_id: channelId } : {}),
  });

export const giftMlcToPeer = (payload: {
  recipient_id: string;
  amount: number;
  note?: string;
  channel_id?: string;
}) => api.post<{ ok: boolean; wallet?: UserWallet; message?: string }>('/api/economy/gift-mlc', payload);

export const getQuests = () => api.get<QuestsResponse>('/api/quests');

export const trackQuestProgress = (code: string, delta = 1) =>
  api.post<{ ok: boolean; quests?: QuestItem[] }>('/api/quests/track', { code, delta });

export const claimQuest = (id: string) =>
  api.post<{ ok: boolean; awarded_mlc?: number; wallet?: UserWallet }>(
    `/api/quests/${encodeURIComponent(id)}/claim`,
    {}
  );

export const claimAllQuests = () =>
  api.post<{ ok: boolean; claimed_count?: number; total_mlc?: number; wallet?: UserWallet }>(
    '/api/quests/claim-all',
    {}
  );

export const claimQuestMilestone = (pct: number) =>
  api.post<{ ok: boolean; awarded_mlc?: number; wallet?: UserWallet }>(
    `/api/quests/milestone/${pct}/claim`,
    {}
  );

// =========================================================================
// Phase 6: Global Command Palette Search & Unified Motivation Loop Summary
// =========================================================================

export interface GlobalSearchLessonItem {
  id: string;
  slug?: string;
  title: string;
  subject?: string;
  kind: 'lab' | 'lesson' | string;
  url: string;
}

export interface GlobalSearchPublicExamItem {
  id: string;
  code: string;
  title: string;
  subject?: string;
  grade?: string;
  duration_minutes?: number;
  url: string;
}

export interface GlobalSearchMyExamItem {
  id: string;
  code: string;
  title: string;
  subject?: string;
  visibility?: string;
  url: string;
}

export interface GlobalSearchClassItem {
  id: string;
  name: string;
  subject?: string;
  grade?: string;
  member_count?: number;
  is_member?: boolean;
  url: string;
}

export interface GlobalSearchShopItem {
  id: string;
  name: string;
  category?: string;
  mega_group?: string;
  rarity?: string;
  price?: number;
  url: string;
}

export interface GlobalSearchChatRoomItem {
  id: string;
  name: string;
  kind?: string;
  subject?: string;
  member_count?: number;
  url: string;
}

export interface GlobalSearchResponse {
  lessons: GlobalSearchLessonItem[];
  public_exams: GlobalSearchPublicExamItem[];
  my_exams: GlobalSearchMyExamItem[];
  classes: GlobalSearchClassItem[];
  shop_items: GlobalSearchShopItem[];
  chat_rooms: GlobalSearchChatRoomItem[];
}

export async function globalSearch(
  q: string,
  limit = 6,
  signal?: AbortSignal
): Promise<GlobalSearchResponse> {
  const trimmed = q.trim();
  if (!trimmed) {
    return {
      lessons: [],
      public_exams: [],
      my_exams: [],
      classes: [],
      shop_items: [],
      chat_rooms: [],
    };
  }
  const safeLimit = Math.max(1, Math.min(12, Math.floor(limit || 6)));
  const isAuthed = Boolean(getAuthToken());
  const qs = toQueryString({ q: trimmed.slice(0, 100), limit: safeLimit });
  const raw = await api.get<Partial<GlobalSearchResponse>>(
    `/api/search/global${qs}`,
    {
      signal,
      publicCacheable: !isAuthed,
      skipAuth: !isAuthed,
    }
  );
  return {
    lessons: Array.isArray(raw?.lessons) ? raw.lessons : [],
    public_exams: Array.isArray(raw?.public_exams) ? raw.public_exams : [],
    my_exams: Array.isArray(raw?.my_exams) ? raw.my_exams : [],
    classes: Array.isArray(raw?.classes) ? raw.classes : [],
    shop_items: Array.isArray(raw?.shop_items) ? raw.shop_items : [],
    chat_rooms: Array.isArray(raw?.chat_rooms) ? raw.chat_rooms : [],
  };
}

export interface MotivationLevelInfo {
  level: number;
  exp: number;
  level_exp_start?: number;
  next_level_exp?: number;
  exp_in_level?: number;
  exp_needed_in_level?: number;
  progress_pct?: number;
}

export interface MotivationPetBuffs {
  pet_id?: string;
  stage?: number;
  rarity?: string;
  mlc_bonus_pct?: number;
  exp_bonus_pct?: number;
  streak_shield?: boolean;
  wrong_review_reminder?: boolean;
}

export interface MotivationNextAction {
  id: string;
  label: string;
  reward_hint?: string;
  href: string;
  category?: string;
}

export interface MotivationSummaryResponse {
  streak_days: number;
  level_info?: MotivationLevelInfo;
  exp: number;
  mlc_balance: number;
  owned_items_count: number;
  total_catalog_count: number;
  pet_id?: string | null;
  pet_stage?: number;
  pet_buffs?: MotivationPetBuffs;
  quests_claimable_count: number;
  quests_completed_today: number;
  quests_total_today: number;
  labs_completed_count: number;
  exams_completed_count: number;
  mistakes_due_count: number;
  joined_classes_count: number;
  next_actions?: MotivationNextAction[];
}

export const getMotivationSummary = () =>
  api.get<MotivationSummaryResponse>('/api/quests/motivation-summary');

export const getKnowledgeRadar = () =>
  api.get<KnowledgeRadarResponse>('/api/analytics/knowledge-radar');

export const getPublicProfile = (userId: string) =>
  api.get<PublicProfileResponse>(`/api/users/${encodeURIComponent(userId)}/public-profile`);

export const saveDashboardLayout = (layout: DashboardLayoutConfig) =>
  api.put<{ ok: boolean; layout?: DashboardLayoutConfig }>('/api/auth/dashboard-layout', layout);

// ============================================================
// 10. v3.0 Ultra — Economy Info/Rotation, Admin Center v3 & Private Groups
// ============================================================

export const getEconomyInfo = () =>
  api.get<import('@/types').EconomyInfoResponse>('/api/economy/info');

export const getWeeklyShopRotation = () =>
  api.get<{
    week_key: string;
    resets_at_ms: number;
    items: Array<{
      id: string;
      name: string;
      category: string;
      rarity: string;
      original_price_mlc: number;
      rotation_price_mlc: number;
      mld_cost?: number;
      mlg_cost: number;
      limited_tag: string;
    }>;
  }>('/api/economy/rotation', { publicCacheable: true });

export const upgradeCosmeticTier = (itemId: string, targetTier?: number) =>
  api.post<{
    ok: boolean;
    item_id: string;
    tier: number;
    mlc_cost?: number;
    mld_cost?: number;
    wallet?: UserWallet;
  }>('/api/economy/upgrade-cosmetic', { item_id: itemId, ...(targetTier ? { target_tier: targetTier } : {}) });

export const getPublicSystemStatus = () =>
  api.get<{
    maintenance_mode: boolean;
    maintenance_message: string;
    maintenance?: import('@/types').MaintenanceStatusState;
    scope?: string;
    reason?: string;
    estimated_end_at?: string | null;
    allow_active_exam_grace_minutes?: number;
    broadcasts: import('@/types').SystemBroadcastItem[];
  }>('/api/system/status', { publicCacheable: true, skipAuth: true });

// Admin v3 Moderation, Security, Economy Health & Rebase
export const modDeleteChatMessage = (messageId: string, reason: string) =>
  api.post<{ ok: boolean; tombstone: string }>(
    `/api/admin/moderation/messages/${encodeURIComponent(messageId)}/delete`,
    { reason }
  );

export const modBulkDeleteChatMessages = (payload: {
  user_id?: string;
  channel_id?: string;
  since_ms?: number;
  until_ms?: number;
  reason: string;
}) => api.post<{ ok: boolean; deleted_count: number }>('/api/admin/moderation/messages/bulk-delete', payload);

export const modMuteUser = (payload: {
  user_id: string;
  duration: '15m' | '1h' | '24h' | '7d' | 'permanent' | 'unmute';
  channel_id?: string;
  reason: string;
}) => api.post<{ ok: boolean; muted_until_ms?: number | null }>('/api/admin/moderation/mute', payload);

export const modRoomAction = (
  roomId: string,
  payload: { kind?: 'chat_channel' | 'private_group'; action: 'lock' | 'unlock' | 'disband'; reason: string }
) => api.post<{ ok: boolean }>(`/api/admin/moderation/rooms/${encodeURIComponent(roomId)}/action`, payload);

export const getModerationReports = (status?: string) =>
  api.get<{
    items: Array<{
      id: string;
      message_id: string;
      channel_id: string;
      reporter_name: string;
      sender_id?: string;
      sender_name?: string;
      message_preview?: string;
      reason: string;
      status: string;
      resolution_action?: string;
      created_at: string;
    }>;
    open_count: number;
  }>(`/api/admin/moderation/reports${toQueryString({ status })}`);

export const resolveModerationReport = (
  reportId: string,
  payload: { action: 'dismiss' | 'delete_message' | 'mute_15m' | 'mute_24h' | 'lock_room'; note?: string }
) => api.post<{ ok: boolean }>(`/api/admin/moderation/reports/${encodeURIComponent(reportId)}/resolve`, payload);

export const getModerationFilterConfig = () =>
  api.get<{ custom_banned_words: string[]; block_spam_links: boolean }>('/api/admin/moderation/filter-config');

export const updateModerationFilterConfig = (payload: {
  custom_banned_words: string[];
  block_spam_links: boolean;
}) => api.put<{ custom_banned_words: string[]; block_spam_links: boolean }>('/api/admin/moderation/filter-config', payload);

export const revokeAdminUserSessions = (userId: string, reason?: string) =>
  api.post<{ ok: boolean; message: string }>(
    `/api/admin/users/${encodeURIComponent(userId)}/revoke-sessions`,
    { reason: reason || '' }
  );

export const getAdminUserWalletLedger = (userId: string) =>
  api.get<{ wallet: UserWallet; ledger: import('@/types').RewardLedgerEntry[] }>(
    `/api/admin/users/${encodeURIComponent(userId)}/wallet-ledger`
  );

export const getAdminUserSnapshots = (userId: string) =>
  api.get<{ items: import('@/types').ProfileSnapshotItem[] }>(
    `/api/admin/users/${encodeURIComponent(userId)}/snapshots`
  );

export const restoreAdminUserSnapshot = (userId: string, snapId: string) =>
  api.post<{ ok: boolean; message: string; wallet?: UserWallet }>(
    `/api/admin/users/${encodeURIComponent(userId)}/snapshots/${encodeURIComponent(snapId)}/restore`
  );

export const getAdminEconomyHealth = () =>
  api.get<{
    wallet_count: number;
    total_mlc_supply: number;
    total_mld_supply?: number;
    total_mlg_supply: number;
    total_faucet_14d: number;
    total_sink_14d: number;
    sink_to_faucet_ratio: number;
    inflation_threshold_mlc: number;
    anomaly_count: number;
    top_accounts: Array<{
      user_id: string;
      username: string;
      full_name: string;
      role: string;
      mlc_balance: number;
      mld_balance?: number;
      mlg_balance: number;
      total_earned: number;
      is_anomaly: boolean;
    }>;
    daily_series: Array<{
      date: string;
      faucet_mlc: number;
      sink_mlc: number;
      net_mlc: number;
      mld_minted?: number;
      mlg_minted: number;
    }>;
  }>('/api/admin/economy/health');

export const runAdminEconomyRebase = (payload: {
  threshold_mlc: number;
  scale_ratio: number;
  hard_cap_mlc?: number | null;
  dry_run: boolean;
  reason: string;
}) =>
  api.post<{
    ok: boolean;
    dry_run: boolean;
    affected_count: number;
    total_removed_mlc: number;
    preview: Array<{ user_id: string; before_mlc: number; after_mlc: number; delta_mlc: number }>;
  }>('/api/admin/economy/rebase', payload);

export const getAdminBroadcasts = () =>
  api.get<{
    items: import('@/types').SystemBroadcastItem[];
    maintenance_mode: boolean;
    maintenance_message: string;
  }>('/api/admin/broadcasts');

export const createAdminBroadcast = (payload: {
  level: 'info' | 'maintenance' | 'event';
  title: string;
  message: string;
  link_url?: string;
}) => api.post<import('@/types').SystemBroadcastItem>('/api/admin/broadcasts', payload);

export const deleteAdminBroadcast = (id: string) =>
  api.delete<{ ok: boolean }>(`/api/admin/broadcasts/${encodeURIComponent(id)}`);

export const setMaintenanceMode = (payload: {
  enabled: boolean;
  scope?: import('@/types').MaintenanceScope | string;
  reason?: string;
  message?: string;
  estimated_end_at?: string | null;
  allow_active_exam_grace_minutes?: number;
}) => {
  const normalizedScope =
    !payload.scope || payload.scope === 'global' ? 'all' : payload.scope;
  return api.put<{
    ok: boolean;
    maintenance_mode: boolean;
    maintenance_message: string;
    maintenance?: import('@/types').MaintenanceStatusState;
  }>('/api/admin/maintenance', {
    enabled: payload.enabled,
    scope: normalizedScope,
    reason: payload.reason ?? payload.message ?? '',
    message: payload.reason ?? payload.message ?? '',
    estimated_end_at: payload.estimated_end_at ?? null,
    allow_active_exam_grace_minutes: payload.allow_active_exam_grace_minutes ?? 15,
  });
};

export const setAdminMaintenanceMode = (enabled: boolean, message?: string) =>
  setMaintenanceMode({ enabled, reason: message, message });

export const broadcastMaintenanceWarning = (payload: {
  minutes?: number;
  reason?: string;
  scope?: import('@/types').MaintenanceScope | string;
}) =>
  api.post<{ ok: boolean; message?: string }>('/api/admin/maintenance/warning', {
    minutes: payload.minutes ?? 5,
    reason:
      payload.reason ||
      'Hệ thống chuẩn bị bảo trì trong 5 phút. Học sinh vui lòng nộp bài thi đang làm.',
    scope: !payload.scope || payload.scope === 'global' ? 'all' : payload.scope,
  });

export const getAdminTelemetry = async (): Promise<import('@/types').AdminTelemetryResponse> => {
  const raw = await api.get<Record<string, unknown>>('/api/admin/telemetry');
  const apiLat = (raw.api_latency as Record<string, unknown> | undefined) || {};
  const examLat = (raw.exam_submit_latency as Record<string, unknown> | undefined) || {};
  const cacheObj = (raw.cache as Record<string, unknown> | undefined) || {};
  const rawHitRate =
    typeof raw.l1_cache_hit_rate_pct === 'number'
      ? raw.l1_cache_hit_rate_pct
      : typeof cacheObj.hit_rate === 'number'
      ? cacheObj.hit_rate <= 1
        ? cacheObj.hit_rate * 100
        : cacheObj.hit_rate
      : null;
  const sseCount =
    typeof raw.sse_connections === 'number'
      ? raw.sse_connections
      : typeof raw.online_sse_clients === 'number'
      ? raw.online_sse_clients
      : 0;
  const wsCount =
    typeof raw.ws_connections === 'number'
      ? raw.ws_connections
      : typeof raw.online_ws_users === 'number'
      ? raw.online_ws_users
      : 0;
  const poolRaw = (raw.gemini_pool as Record<string, unknown> | undefined) || {};
  const countersRaw = (raw.counters as Record<string, unknown> | undefined) || {};
  return {
    rss_mb: typeof raw.rss_mb === 'number' ? raw.rss_mb : null,
    memory_limit_mb: typeof raw.memory_limit_mb === 'number' ? raw.memory_limit_mb : 256,
    uptime_seconds: typeof raw.uptime_seconds === 'number' ? raw.uptime_seconds : 0,
    req_per_sec: typeof raw.req_per_sec === 'number' ? raw.req_per_sec : 0,
    requests_last_60s: typeof raw.requests_last_60s === 'number' ? raw.requests_last_60s : 0,
    in_flight_requests:
      typeof raw.in_flight_requests === 'number'
        ? raw.in_flight_requests
        : typeof countersRaw.in_flight_requests === 'number'
        ? countersRaw.in_flight_requests
        : 0,
    api_avg_ms:
      typeof raw.api_avg_ms === 'number'
        ? raw.api_avg_ms
        : typeof apiLat.avg_ms === 'number'
        ? apiLat.avg_ms
        : null,
    api_p50_ms:
      typeof raw.api_p50_ms === 'number'
        ? raw.api_p50_ms
        : typeof apiLat.p50_ms === 'number'
        ? apiLat.p50_ms
        : null,
    api_p95_ms:
      typeof raw.api_p95_ms === 'number'
        ? raw.api_p95_ms
        : typeof apiLat.p95_ms === 'number'
        ? apiLat.p95_ms
        : null,
    exam_submit_p50_ms:
      typeof raw.exam_submit_p50_ms === 'number'
        ? raw.exam_submit_p50_ms
        : typeof examLat.p50_ms === 'number'
        ? examLat.p50_ms
        : null,
    exam_submit_p95_ms:
      typeof raw.exam_submit_p95_ms === 'number'
        ? raw.exam_submit_p95_ms
        : typeof examLat.p95_ms === 'number'
        ? examLat.p95_ms
        : null,
    l1_cache_hit_rate_pct: rawHitRate,
    l1_cache_entries:
      typeof raw.l1_cache_entries === 'number'
        ? raw.l1_cache_entries
        : typeof cacheObj.hits === 'number' && typeof cacheObj.misses === 'number'
        ? cacheObj.hits + cacheObj.misses
        : null,
    l1_cache_hits: typeof cacheObj.hits === 'number' ? cacheObj.hits : undefined,
    l1_cache_misses: typeof cacheObj.misses === 'number' ? cacheObj.misses : undefined,
    online_users:
      typeof raw.online_users === 'number' ? raw.online_users : wsCount + sseCount,
    sse_connections: sseCount,
    ws_connections: wsCount,
    gemini_pool: {
      total: typeof poolRaw.total === 'number' ? poolRaw.total : 0,
      healthy: typeof poolRaw.healthy === 'number' ? poolRaw.healthy : 0,
      cooldown: typeof poolRaw.cooldown === 'number' ? poolRaw.cooldown : 0,
      dead: typeof poolRaw.dead === 'number' ? poolRaw.dead : 0,
    },
    db_connected: typeof raw.db_connected === 'boolean' ? raw.db_connected : true,
    timestamp_ms: typeof raw.timestamp_ms === 'number' ? raw.timestamp_ms : Date.now(),
  };
};

export const flushAdminCache = (
  namespace?: import('@/types').CacheNamespaceKey
) =>
  api.post<{
    ok: boolean;
    namespace?: string;
    flushed_entries?: number;
    message?: string;
  }>(
    '/api/admin/cache/flush',
    namespace && namespace !== 'all' ? { namespace } : {}
  );

export const exportAdminAuditLogsCsvUrl = (params?: { action?: string }) =>
  `/api/admin/audit-logs/export.csv${toQueryString({ action: params?.action })}`;

export const downloadAdminAuditLogsCsv = (params?: { action?: string }) =>
  apiRequest<Blob>(exportAdminAuditLogsCsvUrl(params), { method: 'GET', isBlob: true });

export const listAdminShopItems = async (params?: {
  q?: string;
  section?: string;
  category?: string;
}): Promise<{ items: import('@/types').AdminShopItemRecord[]; total?: number }> => {
  const res = await api.get<{
    items?: Array<Record<string, unknown>>;
    catalog?: { items?: Array<Record<string, unknown>>; total?: number };
    total?: number;
  }>(
    `/api/admin/shop/items${toQueryString({
      q: params?.q,
      shop_section: params?.section,
      category: params?.category,
    })}`
  );
  const rawList = Array.isArray(res?.catalog?.items)
    ? res.catalog!.items!
    : Array.isArray(res?.items)
    ? res.items!
    : [];
  const items: import('@/types').AdminShopItemRecord[] = rawList.map((it) => ({
    id: String(it.id || ''),
    name: String(it.name || it.id || ''),
    description: typeof it.description === 'string' ? it.description : '',
    category: String(it.category || 'titles'),
    shop_section: String(it.shop_section || 'profile_prestige'),
    rarity: String(it.rarity || 'common'),
    price_mlc:
      typeof it.price_mlc === 'number'
        ? it.price_mlc
        : typeof it.price === 'number'
        ? it.price
        : 0,
    price_mld: typeof it.price_mld === 'number' ? it.price_mld : 0,
    max_tier: typeof it.max_tier === 'number' ? it.max_tier : 4,
    is_active: it.is_active !== false,
    preview_colors: Array.isArray(it.preview_colors) ? (it.preview_colors as string[]) : undefined,
    updated_at: typeof it.updated_at === 'string' ? it.updated_at : undefined,
  }));
  return { items, total: res?.catalog?.total ?? res?.total ?? items.length };
};

export const createAdminShopItem = (
  payload: Omit<import('@/types').AdminShopItemRecord, 'updated_at'>
) => api.post<{ ok: boolean; item: import('@/types').AdminShopItemRecord }>('/api/admin/shop/items', payload);

export const updateAdminShopItem = async (
  itemId: string,
  payload: Partial<import('@/types').AdminShopItemRecord>
) => {
  try {
    return await api.patch<{ ok: boolean; item?: import('@/types').AdminShopItemRecord }>(
      `/api/admin/shop/items/${encodeURIComponent(itemId)}`,
      payload
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 405) {
      return api.put<{ ok: boolean; item?: import('@/types').AdminShopItemRecord }>(
        `/api/admin/shop/items/${encodeURIComponent(itemId)}`,
        payload
      );
    }
    throw err;
  }
};

export const deleteAdminShopItem = (itemId: string) =>
  api.delete<{ ok: boolean }>(`/api/admin/shop/items/${encodeURIComponent(itemId)}`);

export const getAdminContentModeration = (kind: 'exams' | 'library', q?: string) =>
  api.get<{ kind: string; items: Array<Record<string, unknown>> }>(
    `/api/admin/content${toQueryString({ kind, q })}`
  );

export const patchAdminContentModeration = (
  kind: 'exams' | 'library',
  id: string,
  payload: { is_published?: boolean; is_verified?: boolean; is_hidden?: boolean; title?: string; reason?: string }
) => api.patch<{ ok: boolean }>(`/api/admin/content/${encodeURIComponent(kind)}/${encodeURIComponent(id)}`, payload);

// Pillar 5: Private Groups (Teacher Exam Studio & Student Study Group)
export const listMyPrivateGroups = (kind?: string) =>
  api.get<{ items: import('@/types').PrivateGroup[] }>(`/api/groups${toQueryString({ kind })}`);

export const createPrivateGroup = (payload: {
  kind: 'teacher_exam_studio' | 'student_study_group';
  name: string;
  description?: string;
  subject?: string;
  grade?: string;
  join_policy?: 'auto' | 'approval';
  max_members?: number;
}) => api.post<import('@/types').PrivateGroup>('/api/groups', payload);

export const joinPrivateGroupByCode = (invite_code: string, note?: string) =>
  api.post<{ ok: boolean; status: 'joined' | 'pending'; group?: import('@/types').PrivateGroup; message: string }>(
    '/api/groups/join',
    { invite_code, note: note || '' }
  );

export const getPrivateGroupDetail = (groupId: string) =>
  api.get<{ group: import('@/types').PrivateGroup; my_group_role: string }>(
    `/api/groups/${encodeURIComponent(groupId)}`
  );

export const updatePrivateGroupSettings = (
  groupId: string,
  payload: {
    name?: string;
    description?: string;
    join_policy?: 'auto' | 'approval';
    admin_only_chat?: boolean;
    max_members?: number;
    rotate_invite_code?: boolean;
  }
) => api.patch<import('@/types').PrivateGroup>(`/api/groups/${encodeURIComponent(groupId)}/settings`, payload);

export const managePrivateGroupMember = (
  groupId: string,
  userId: string,
  action: 'approve' | 'reject' | 'kick' | 'promote_deputy' | 'demote_member'
) =>
  api.post<import('@/types').PrivateGroup>(
    `/api/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(userId)}`,
    { action }
  );

export const listGroupExamDrafts = (groupId: string) =>
  api.get<{ items: import('@/types').GroupExamDraft[] }>(
    `/api/groups/${encodeURIComponent(groupId)}/drafts`
  );

export const createGroupExamDraft = (
  groupId: string,
  payload: {
    title: string;
    description?: string;
    subject?: string;
    grade?: string;
    duration_minutes?: number;
    questions?: import('@/types').Question[];
  }
) =>
  api.post<import('@/types').GroupExamDraft>(
    `/api/groups/${encodeURIComponent(groupId)}/drafts`,
    payload
  );

export const updateGroupExamDraft = (
  groupId: string,
  draftId: string,
  payload: {
    title?: string;
    description?: string;
    duration_minutes?: number;
    questions?: import('@/types').Question[];
    change_summary?: string;
  }
) =>
  api.patch<import('@/types').GroupExamDraft>(
    `/api/groups/${encodeURIComponent(groupId)}/drafts/${encodeURIComponent(draftId)}`,
    payload
  );

export const addGroupDraftComment = (
  groupId: string,
  draftId: string,
  payload: { question_id: string; content: string }
) =>
  api.post<{ id: string; question_id: string; author_name: string; content: string; created_at: string }>(
    `/api/groups/${encodeURIComponent(groupId)}/drafts/${encodeURIComponent(draftId)}/comments`,
    payload
  );

export const transitionGroupDraftStatus = (
  groupId: string,
  draftId: string,
  status: 'draft' | 'pending_review' | 'approved' | 'published'
) =>
  api.post<{
    ok: boolean;
    draft?: import('@/types').GroupExamDraft;
    published_exam_id?: string | null;
    published_share_code?: string | null;
  }>(`/api/groups/${encodeURIComponent(groupId)}/drafts/${encodeURIComponent(draftId)}/status`, {
    status,
  });

export const listGroupMessages = (groupId: string) =>
  api.get<{ items: import('@/types').GroupMessageItem[] }>(
    `/api/groups/${encodeURIComponent(groupId)}/messages`
  );

export const postGroupMessage = (
  groupId: string,
  payload: {
    content: string;
    attachments?: Array<{ kind: string; title?: string; subtitle?: string; url?: string; ref_id?: string; data?: Record<string, unknown> }>;
  }
) =>
  api.post<import('@/types').GroupMessageItem>(
    `/api/groups/${encodeURIComponent(groupId)}/messages`,
    payload
  );

export const pinGroupMessage = (groupId: string, msgId: string) =>
  api.post<{ ok: boolean }>(`/api/groups/${encodeURIComponent(groupId)}/messages/${encodeURIComponent(msgId)}/pin`);

export const groupPomodoroAction = (
  groupId: string,
  payload: { action: 'start' | 'join' | 'leave' | 'stop' | 'complete'; duration_minutes?: number; topic?: string }
) => api.post<import('@/types').GroupPomodoroState>(`/api/groups/${encodeURIComponent(groupId)}/pomodoro`, payload);

export const listGroupMiniQuizzes = (groupId: string) =>
  api.get<{ items: import('@/types').GroupMiniQuizItem[] }>(
    `/api/groups/${encodeURIComponent(groupId)}/mini-quizzes`
  );

export const createGroupMiniQuiz = (
  groupId: string,
  payload: {
    title: string;
    subject?: string;
    questions: Array<{ id?: string; content: string; options: string[]; correct_index: number; explanation?: string }>;
  }
) =>
  api.post<import('@/types').GroupMiniQuizItem>(
    `/api/groups/${encodeURIComponent(groupId)}/mini-quizzes`,
    payload
  );

export const submitGroupMiniQuiz = (
  groupId: string,
  quizId: string,
  payload: { answers: Array<number | null>; duration_sec?: number }
) =>
  api.post<{ ok: boolean; score: number; total: number; earned_weekly_points: number }>(
    `/api/groups/${encodeURIComponent(groupId)}/mini-quizzes/${encodeURIComponent(quizId)}/submit`,
    payload
  );

export const getGroupLeaderboard = (groupId: string) =>
  api.get<{
    group_id: string;
    space_level: number;
    space_mlc_pool: number;
    items: import('@/types').GroupMemberEntry[];
  }>(`/api/groups/${encodeURIComponent(groupId)}/leaderboard`);

export const contributeGroupSpace = (groupId: string, amount_mlc: number) =>
  api.post<{ ok: boolean; space_level: number; space_mlc_pool: number; wallet?: UserWallet }>(
    `/api/groups/${encodeURIComponent(groupId)}/contribute`,
    { amount_mlc }
  );

// ============================================================
// 12. Phase 3 & 4 — Exam Bounty Pool Escrow, Exam Room Shop & Unified MLC Ledger
// ============================================================

export const fundExamBounty = (
  examId: string,
  payload: import('@/types').ExamBountyPool
) =>
  api.post<{ ok: boolean; bounty_pool: import('@/types').ExamBountyPool }>(
    `/api/exams/${encodeURIComponent(examId)}/bounty/fund`,
    payload
  );

export const settleExamBounty = (examId: string, closeExamNow = true) =>
  api.post<{
    ok: boolean;
    settled: boolean;
    already_settled: boolean;
    total_disbursed_mlc: number;
    refunded_to_creator_mlc: number;
    payouts: import('@/types').BountyPayoutRecord[];
  }>(`/api/exams/${encodeURIComponent(examId)}/bounty/settle`, {
    close_exam_now: closeExamNow,
  });

export interface ExamShopResponse {
  items: import('@/types').ExamShopItem[];
  owned_items?: string[];
  exam_equipped: import('@/types').ExamEquippedLoadout;
  balance: number;
}

export function normalizeExamEquipped(
  raw?: import('@/types').ExamEquippedLoadout | null
): import('@/types').ExamEquippedLoadout {
  if (!raw) return {};
  const timer = raw.timer_skin ?? raw.timer_style ?? null;
  return {
    exam_theme: raw.exam_theme ?? null,
    answer_effect: raw.answer_effect ?? null,
    transition_effect: raw.transition_effect ?? null,
    timer_skin: timer,
    timer_style: timer,
    celebration_effect: raw.celebration_effect ?? null,
  };
}

function normalizeExamShopPayload(raw: ExamShopResponse): ExamShopResponse {
  const items = Array.isArray(raw?.items)
    ? raw.items.map((it) => ({
        ...it,
        preview_colors: it.preview_colors || it.preview_tokens || [],
        preview_tokens: it.preview_tokens || it.preview_colors || [],
        skin_key: it.skin_key || it.css_key || 'default',
        css_key: it.css_key || it.skin_key || 'default',
      }))
    : [];
  const ownedFromFlags = items.filter((it) => it.owned).map((it) => it.id);
  const ownedCombined = Array.from(
    new Set([...(Array.isArray(raw?.owned_items) ? raw.owned_items : []), ...ownedFromFlags])
  );
  return {
    items,
    owned_items: ownedCombined,
    exam_equipped: normalizeExamEquipped(raw?.exam_equipped),
    balance: typeof raw?.balance === 'number' ? raw.balance : 0,
  };
}

export const getExamShop = async (): Promise<ExamShopResponse> => {
  const raw = await api.get<ExamShopResponse>('/api/economy/exam-shop');
  return normalizeExamShopPayload(raw);
};

/**
 * Fetches Unified Shop Catalog (`/api/shop/catalog?tab=exam_room`) with `If-None-Match` ETag support
 * and automatic fallback to `/api/economy/exam-shop`.
 */
export async function getUnifiedShopCatalogWithEtag(
  etag?: string | null
): Promise<{ notModified: boolean; data?: ExamShopResponse; etag?: string | null }> {
  const token = getAuthToken();
  const buildHeaders = (withEtag: boolean): HeadersInit => {
    const h: Record<string, string> = { Accept: 'application/json' };
    if (token) h.Authorization = `Bearer ${token}`;
    if (withEtag && etag) h['If-None-Match'] = etag;
    return h;
  };

  try {
    const res = await fetch('/api/shop/catalog?tab=exam_room', {
      method: 'GET',
      headers: buildHeaders(true),
    });
    if (res.status === 304) {
      return { notModified: true, etag: res.headers.get('etag') || etag || null };
    }
    if (res.ok) {
      const json = (await res.json()) as ExamShopResponse & {
        exam_items?: import('@/types').ExamShopItem[];
        equipped_exam_loadout?: import('@/types').ExamEquippedLoadout;
      };
      const normalized = normalizeExamShopPayload({
        items: Array.isArray(json.exam_items)
          ? json.exam_items
          : Array.isArray(json.items)
          ? json.items
          : [],
        owned_items: json.owned_items,
        exam_equipped: json.exam_equipped || json.equipped_exam_loadout || {},
        balance: json.balance ?? 0,
      });
      return {
        notModified: false,
        data: normalized,
        etag: res.headers.get('etag') || null,
      };
    }
  } catch {
    // Fallback to /api/economy/exam-shop below
  }

  const fallbackRes = await fetch('/api/economy/exam-shop', {
    method: 'GET',
    headers: buildHeaders(true),
  });
  if (fallbackRes.status === 304) {
    return { notModified: true, etag: fallbackRes.headers.get('etag') || etag || null };
  }
  if (!fallbackRes.ok) {
    throw new ApiError('Không thể tải danh mục cửa hàng lúc này.', fallbackRes.status);
  }
  const fallbackJson = (await fallbackRes.json()) as ExamShopResponse;
  return {
    notModified: false,
    data: normalizeExamShopPayload(fallbackJson),
    etag: fallbackRes.headers.get('etag') || null,
  };
}

export const purchaseExamShopItem = async (itemId: string, idempotencyKey?: string) => {
  const payload = {
    item_id: itemId,
    idempotency_key: idempotencyKey,
  };
  try {
    const res = await api.post<{
      ok: boolean;
      purchased: boolean;
      already_owned: boolean;
      balance: number;
      owned_items?: string[];
      exam_equipped?: import('@/types').ExamEquippedLoadout;
      item_id: string;
    }>('/api/shop/purchase', payload);
    return {
      ...res,
      exam_equipped: normalizeExamEquipped(res.exam_equipped),
    };
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
      const res = await api.post<{
        ok: boolean;
        purchased: boolean;
        already_owned: boolean;
        balance: number;
        owned_items?: string[];
        exam_equipped?: import('@/types').ExamEquippedLoadout;
        item_id: string;
      }>('/api/economy/exam-shop/purchase', payload);
      return {
        ...res,
        exam_equipped: normalizeExamEquipped(res.exam_equipped),
      };
    }
    throw err;
  }
};

export const equipExamShopItem = async (itemId: string, category?: string) => {
  const payload = { item_id: itemId, category };
  try {
    const res = await api.put<{
      ok: boolean;
      exam_equipped?: import('@/types').ExamEquippedLoadout;
      balance?: number;
    }>('/api/shop/equip', payload);
    return {
      ...res,
      exam_equipped: normalizeExamEquipped(res.exam_equipped),
    };
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
      const res = await api.put<{
        ok: boolean;
        exam_equipped?: import('@/types').ExamEquippedLoadout;
        balance?: number;
      }>('/api/economy/exam-shop/equip', payload);
      return {
        ...res,
        exam_equipped: normalizeExamEquipped(res.exam_equipped),
      };
    }
    throw err;
  }
};

export interface MlcLedgerPageResponse {
  items: import('@/types').MlcLedgerItem[];
  next_cursor: string | null;
  has_more: boolean;
}

export const getMlcLedger = (params?: { cursor?: string | null; limit?: number; kind?: string }) =>
  api.get<MlcLedgerPageResponse>(
    `/api/economy/mlc-ledger${toQueryString({
      cursor: params?.cursor || undefined,
      limit: params?.limit ?? 20,
      kind: params?.kind || undefined,
    })}`
  );

export const economyApi = {
  getEconomyWallet,
  earnEconomyCoins,
  checkinEconomyDaily,
  purchaseEconomyItem,
  equipEconomyLoadout,
  getEconomyLedger,
  syncEconomyOutbox,
};

export const v2Api = {
  requestOtp,
  registerWithOtp,
  resetPasswordWithOtp,
  updateProfile,
  getHealth,
  checkExamCode,
  downloadExamTemplate,
  parseExamFileV2,
  aiEnrichExam,
  exportExamPrint,
  exportExamVariantsBlob,
  previewExamVariantsJson,
  getExamProctorLogs,
  createRemedialExamFromSubmission,
  createRemedialExamFromAnalytics,
  explainQuestion,
  explainQuestionStream,
  buildProctorWsUrl,
  getPublicBanks,
  getPublicBankDetail,
  clonePublicBank,
  checkBankSlug,
  getPublicMatrices,
  getPublicMatrixDetail,
  clonePublicMatrix,
  createExamFromPublicMatrix,
  getMatrixById,
  updateMatrix,
  getMistakesV2,
  saveManualMistake,
  reviewMistake,
  shareMistakeDeck,
  getPublicMistakeDecks,
  getPublicMistakeDeckDetail,
  generateModulesStream,
  generateModuleMindmap,
  getSocraticHint,
  photoToStudy,
  getLibraryV2,
  checkClassCode,
  searchStudentsForClass,
  addStudentToClass,
  importClassStudentsFile,
  unbanClassStudent,
  listLessons,
  getLesson,
  createLesson,
  updateLesson,
  deleteLesson,
  assignLessonToClasses,
  publishLessonToLibrary,
  submitFeedback,
  getAdminFeedback,
  updateAdminFeedback,
  getEconomyWallet,
  earnEconomyCoins,
  checkinEconomyDaily,
  purchaseEconomyItem,
  equipEconomyLoadout,
  getEconomyLedger,
  syncEconomyOutbox,
};
