import { api, ApiError, getAuthToken, toFriendlyErrorMessage } from '@/lib/api';
import type {
  InteractiveExerciseSpec,
  LearningRoadmapV8,
  RoadmapMilestoneV8,
  RoadmapStreamEventV8,
  SelfLevelV8,
  UserWallet,
} from '@/types';

export type LessonCompletionStatus = 'not_started' | 'in_progress' | 'completed' | 'mastered';

export interface CurriculumLessonProgressRecord {
  lesson_id: string;
  status: LessonCompletionStatus;
  progress_pct: number;
  last_section_id?: string | null;
  checkpoint_score_pct?: number | null;
  completed_at?: string | null;
  updated_at: string;
  bookmarked: boolean;
  note: string;
  reward_claimed: boolean;
}

export interface CurriculumProgressResponse {
  items: Record<string, CurriculumLessonProgressRecord>;
  resume_lesson: CurriculumLessonProgressRecord | null;
}

export interface SaveCurriculumStatePatch {
  last_section_id?: string | null;
  progress_pct?: number;
  bookmarked?: boolean;
  note?: string;
  study_seconds_delta?: number;
}

export interface CompleteCurriculumLessonResponse {
  ok: boolean;
  lesson_id: string;
  status: LessonCompletionStatus;
  score_pct: number;
  passed: boolean;
  already_rewarded: boolean;
  mlc_awarded: number;
  xp_awarded: number;
  progress?: CurriculumLessonProgressRecord;
  wallet?: UserWallet;
  message?: string;
}

const LOCAL_PROGRESS_STORAGE_KEY = 'metalearn_curriculum_progress_v2';

function readLocalProgressMap(): Record<string, CurriculumLessonProgressRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, CurriculumLessonProgressRecord>;
  } catch {
    return {};
  }
}

function writeLocalProgressMap(map: Record<string, CurriculumLessonProgressRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_PROGRESS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore private-browsing quota errors
  }
}

function pickResumeLesson(
  map: Record<string, CurriculumLessonProgressRecord>
): CurriculumLessonProgressRecord | null {
  const all = Object.values(map);
  if (all.length === 0) return null;
  const inProgress = all
    .filter((r) => r.status === 'in_progress')
    .sort((a, b) => Date.parse(b.updated_at || '') - Date.parse(a.updated_at || ''));
  if (inProgress.length > 0) return inProgress[0];
  const anyStarted = all
    .filter((r) => r.status !== 'not_started')
    .sort((a, b) => Date.parse(b.updated_at || '') - Date.parse(a.updated_at || ''));
  return anyStarted[0] || null;
}

function normalizeRecord(
  lessonId: string,
  raw: Record<string, unknown>
): CurriculumLessonProgressRecord {
  const statusRaw = String(raw.status || 'not_started');
  const status: LessonCompletionStatus =
    statusRaw === 'in_progress' || statusRaw === 'completed' || statusRaw === 'mastered'
      ? statusRaw
      : 'not_started';
  return {
    lesson_id: String(raw.lesson_id || lessonId),
    status,
    progress_pct: Math.max(0, Math.min(100, Math.round(Number(raw.progress_pct ?? 0) || 0))),
    last_section_id: typeof raw.last_section_id === 'string' ? raw.last_section_id : null,
    checkpoint_score_pct:
      typeof raw.checkpoint_score_pct === 'number' ? raw.checkpoint_score_pct : null,
    completed_at: typeof raw.completed_at === 'string' ? raw.completed_at : null,
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : new Date().toISOString(),
    bookmarked: Boolean(raw.bookmarked),
    note: typeof raw.note === 'string' ? raw.note : '',
    reward_claimed: Boolean(raw.reward_claimed),
  };
}

export async function getCurriculumProgress(): Promise<CurriculumProgressResponse> {
  const localMap = readLocalProgressMap();
  if (!getAuthToken()) {
    return {
      items: localMap,
      resume_lesson: pickResumeLesson(localMap),
    };
  }
  try {
    const res = await api.get<Record<string, unknown>>('/api/learning/curriculum/progress');
    const itemsRaw =
      res.items && typeof res.items === 'object' && !Array.isArray(res.items)
        ? (res.items as Record<string, Record<string, unknown>>)
        : {};
    const merged: Record<string, CurriculumLessonProgressRecord> = {};
    for (const [k, v] of Object.entries(itemsRaw)) {
      if (v && typeof v === 'object') {
        merged[k] = normalizeRecord(k, v);
      }
    }
    const resumeRaw =
      res.resume_lesson && typeof res.resume_lesson === 'object'
        ? normalizeRecord(
            String((res.resume_lesson as Record<string, unknown>).lesson_id || ''),
            res.resume_lesson as Record<string, unknown>
          )
        : pickResumeLesson(merged);
    writeLocalProgressMap(merged);
    return {
      items: merged,
      resume_lesson: resumeRaw,
    };
  } catch {
    return {
      items: localMap,
      resume_lesson: pickResumeLesson(localMap),
    };
  }
}

export async function saveCurriculumLessonState(
  lessonId: string,
  patch: SaveCurriculumStatePatch
): Promise<CurriculumLessonProgressRecord> {
  const localMap = readLocalProgressMap();
  const prev = localMap[lessonId] || {
    lesson_id: lessonId,
    status: 'in_progress' as LessonCompletionStatus,
    progress_pct: 0,
    last_section_id: null,
    checkpoint_score_pct: null,
    completed_at: null,
    updated_at: new Date().toISOString(),
    bookmarked: false,
    note: '',
    reward_claimed: false,
  };

  const nextStatus: LessonCompletionStatus =
    prev.status === 'completed' || prev.status === 'mastered' ? prev.status : 'in_progress';
  const nextLocal: CurriculumLessonProgressRecord = {
    ...prev,
    status: nextStatus,
    progress_pct:
      typeof patch.progress_pct === 'number'
        ? Math.max(prev.progress_pct, Math.min(100, Math.round(patch.progress_pct)))
        : prev.progress_pct,
    last_section_id:
      patch.last_section_id !== undefined ? patch.last_section_id : prev.last_section_id,
    bookmarked: typeof patch.bookmarked === 'boolean' ? patch.bookmarked : prev.bookmarked,
    note: typeof patch.note === 'string' ? patch.note : prev.note,
    updated_at: new Date().toISOString(),
  };

  localMap[lessonId] = nextLocal;
  writeLocalProgressMap(localMap);

  if (!getAuthToken()) {
    return nextLocal;
  }

  try {
    const res = await api.put<Record<string, unknown>>(
      `/api/learning/curriculum/${encodeURIComponent(lessonId)}/state`,
      patch
    );
    const serverRecRaw =
      res.progress && typeof res.progress === 'object'
        ? (res.progress as Record<string, unknown>)
        : res;
    const normalized = normalizeRecord(lessonId, { ...nextLocal, ...serverRecRaw });
    localMap[lessonId] = normalized;
    writeLocalProgressMap(localMap);
    return normalized;
  } catch {
    return nextLocal;
  }
}

export async function completeCurriculumLesson(
  lessonId: string,
  payload: { score_pct: number; correct_count: number; total_count: number }
): Promise<CompleteCurriculumLessonResponse> {
  const scorePct = Math.max(0, Math.min(100, Math.round(payload.score_pct)));
  const passed = scorePct >= 70;
  const localMap = readLocalProgressMap();
  const prev = localMap[lessonId];

  const nextLocalStatus: LessonCompletionStatus = passed
    ? scorePct >= 90 || prev?.status === 'mastered'
      ? 'mastered'
      : 'completed'
    : prev?.status === 'completed' || prev?.status === 'mastered'
    ? prev.status
    : 'in_progress';

  if (!getAuthToken()) {
    const alreadyRewarded = Boolean(prev?.reward_claimed);
    const updatedRec: CurriculumLessonProgressRecord = {
      lesson_id: lessonId,
      status: nextLocalStatus,
      progress_pct: passed ? 100 : Math.max(prev?.progress_pct ?? 60, 60),
      last_section_id: prev?.last_section_id ?? null,
      checkpoint_score_pct: Math.max(prev?.checkpoint_score_pct ?? 0, scorePct),
      completed_at: passed ? prev?.completed_at || new Date().toISOString() : prev?.completed_at ?? null,
      updated_at: new Date().toISOString(),
      bookmarked: Boolean(prev?.bookmarked),
      note: prev?.note || '',
      reward_claimed: alreadyRewarded,
    };
    localMap[lessonId] = updatedRec;
    writeLocalProgressMap(localMap);
    return {
      ok: true,
      lesson_id: lessonId,
      status: nextLocalStatus,
      score_pct: scorePct,
      passed,
      already_rewarded: alreadyRewarded,
      mlc_awarded: 0,
      xp_awarded: 0,
      progress: updatedRec,
      message: passed
        ? 'Hoàn thành xuất sắc! Đăng nhập tài khoản để nhận thưởng +45 MLC và +60 XP lần đầu.'
        : 'Bạn cần đạt từ 70% trở lên để hoàn thành bài học này.',
    };
  }

  const res = await api.post<CompleteCurriculumLessonResponse>(
    `/api/learning/curriculum/${encodeURIComponent(lessonId)}/complete`,
    {
      score_pct: scorePct,
      correct_count: payload.correct_count,
      total_count: payload.total_count,
    }
  );
  const updatedRec: CurriculumLessonProgressRecord = res.progress
    ? normalizeRecord(lessonId, res.progress as unknown as Record<string, unknown>)
    : {
        lesson_id: lessonId,
        status: res.status || nextLocalStatus,
        progress_pct: passed ? 100 : Math.max(prev?.progress_pct ?? 60, 60),
        last_section_id: prev?.last_section_id ?? null,
        checkpoint_score_pct: Math.max(prev?.checkpoint_score_pct ?? 0, scorePct),
        completed_at: passed ? prev?.completed_at || new Date().toISOString() : prev?.completed_at ?? null,
        updated_at: new Date().toISOString(),
        bookmarked: Boolean(prev?.bookmarked),
        note: prev?.note || '',
        reward_claimed: Boolean(prev?.reward_claimed || res.mlc_awarded > 0 || res.already_rewarded),
      };
  localMap[lessonId] = updatedRec;
  writeLocalProgressMap(localMap);
  return {
    ...res,
    progress: updatedRec,
  };
}

// =========================================================================
// MetaLearn AI v8.0 — AI Mastery Roadmaps & Document Extraction Client
// =========================================================================

export interface ExtractedDocumentV8 {
  file_name: string;
  file_type: string;
  text: string;
  image_base64?: string | null;
  mime_type: string;
  char_count: number;
  warnings: string[];
}

export interface CreateRoadmapStreamPayloadV8 {
  goal: string;
  subject?: string;
  grade?: string;
  self_level: SelfLevelV8;
  daily_minutes: number;
  document_text?: string;
  source_file_name?: string | null;
  source_type?: string | null;
  image_base64?: string | null;
  image_mime_type?: string | null;
}

export interface CompleteRoadmapMilestoneResponseV8 {
  ok: boolean;
  roadmap?: LearningRoadmapV8;
  milestone?: RoadmapMilestoneV8;
  mlc_awarded?: number;
  already_rewarded?: boolean;
  next_review_at?: string | null;
  message?: string;
}

export interface MoreMilestoneExercisesResponseV8 {
  ok: boolean;
  roadmap?: LearningRoadmapV8;
  milestone?: RoadmapMilestoneV8;
  added_exercises?: InteractiveExerciseSpec[];
  exercises?: InteractiveExerciseSpec[];
  message?: string;
}

const LOCAL_ROADMAPS_V8_KEY = 'metalearn_ai_roadmaps_v8';
const SUPPORTED_DOC_EXTENSIONS = [
  '.pdf',
  '.docx',
  '.pptx',
  '.txt',
  '.md',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
] as const;
const MAX_UPLOAD_BYTES_V8 = 10 * 1024 * 1024;

function isRoadmapV8Like(raw: unknown): raw is LearningRoadmapV8 {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    obj.id.length > 0 &&
    typeof obj.title === 'string' &&
    Array.isArray(obj.milestones)
  );
}

function normalizeRoadmapV8(raw: Record<string, unknown>): LearningRoadmapV8 {
  const milestonesRaw = Array.isArray(raw.milestones) ? raw.milestones : [];
  const milestones: RoadmapMilestoneV8[] = milestonesRaw
    .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
    .map((m, idx) => ({
      id: typeof m.id === 'string' && m.id ? m.id : `ms_${idx + 1}`,
      order: typeof m.order === 'number' ? m.order : idx + 1,
      title: typeof m.title === 'string' && m.title ? m.title : `Chặng ${idx + 1}`,
      duration_minutes: Math.max(3, Math.min(30, Number(m.duration_minutes) || 7)),
      summary_markdown: typeof m.summary_markdown === 'string' ? m.summary_markdown : '',
      key_formulas: Array.isArray(m.key_formulas)
        ? m.key_formulas.filter((f): f is string => typeof f === 'string')
        : [],
      interactive_exercises: Array.isArray(m.interactive_exercises)
        ? (m.interactive_exercises as InteractiveExerciseSpec[])
        : [],
      socratic_hints: Array.isArray(m.socratic_hints)
        ? m.socratic_hints.filter((h): h is string => typeof h === 'string')
        : [],
      review_intervals_days:
        Array.isArray(m.review_intervals_days) && m.review_intervals_days.length > 0
          ? m.review_intervals_days.map((d) => Number(d) || 1)
          : [1, 3, 7],
      completed: Boolean(m.completed),
      mastered_score: typeof m.mastered_score === 'number' ? m.mastered_score : null,
      completed_at: typeof m.completed_at === 'string' ? m.completed_at : null,
    }));

  const levelRaw = String(raw.self_level || 'medium');
  const selfLevel: SelfLevelV8 =
    levelRaw === 'lost_root' || levelRaw === 'advanced' ? levelRaw : 'medium';

  return {
    id: String(raw.id || ''),
    user_id: String(raw.user_id || ''),
    title: String(raw.title || raw.goal || 'Lộ trình học cá nhân hóa'),
    goal: String(raw.goal || raw.title || ''),
    subject: String(raw.subject || 'Tổng hợp'),
    grade: String(raw.grade || 'THPT'),
    self_level: selfLevel,
    daily_minutes: Math.max(10, Math.min(180, Number(raw.daily_minutes) || 30)),
    source_file_name: typeof raw.source_file_name === 'string' ? raw.source_file_name : null,
    source_type: typeof raw.source_type === 'string' ? raw.source_type : null,
    entry_check_questions: Array.isArray(raw.entry_check_questions)
      ? (raw.entry_check_questions as LearningRoadmapV8['entry_check_questions'])
      : [],
    entry_check_completed: Boolean(raw.entry_check_completed),
    skipped_milestone_ids: Array.isArray(raw.skipped_milestone_ids)
      ? raw.skipped_milestone_ids.filter((id): id is string => typeof id === 'string')
      : [],
    milestones,
    next_review_at: typeof raw.next_review_at === 'string' ? raw.next_review_at : null,
    created_at: typeof raw.created_at === 'string' ? raw.created_at : new Date().toISOString(),
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : new Date().toISOString(),
  };
}

export function readLocalRoadmapsV8(): LearningRoadmapV8[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_ROADMAPS_V8_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => isRoadmapV8Like(item))
      .map(normalizeRoadmapV8)
      .sort((a, b) => Date.parse(b.updated_at || '') - Date.parse(a.updated_at || ''));
  } catch {
    return [];
  }
}

export function saveLocalRoadmapV8(roadmap: LearningRoadmapV8): void {
  if (typeof window === 'undefined' || !roadmap?.id) return;
  try {
    const existing = readLocalRoadmapsV8();
    const filtered = existing.filter((r) => r.id !== roadmap.id);
    const next = [roadmap, ...filtered].slice(0, 30);
    window.localStorage.setItem(LOCAL_ROADMAPS_V8_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function getLocalRoadmapV8(id: string): LearningRoadmapV8 | null {
  return readLocalRoadmapsV8().find((r) => r.id === id) || null;
}

function mergeRoadmapsV8(
  remote: LearningRoadmapV8[],
  local: LearningRoadmapV8[]
): LearningRoadmapV8[] {
  const byId = new Map<string, LearningRoadmapV8>();
  for (const item of local) {
    byId.set(item.id, item);
  }
  for (const item of remote) {
    byId.set(item.id, item);
  }
  return Array.from(byId.values()).sort(
    (a, b) => Date.parse(b.updated_at || b.created_at || '') - Date.parse(a.updated_at || a.created_at || '')
  );
}

export async function listLearningRoadmapsV8(): Promise<LearningRoadmapV8[]> {
  const local = readLocalRoadmapsV8();
  if (!getAuthToken()) {
    return local;
  }
  try {
    const res = await api.get<
      LearningRoadmapV8[] | { roadmaps?: LearningRoadmapV8[]; items?: LearningRoadmapV8[] }
    >('/api/learning/roadmaps');
    const rawList: unknown[] = Array.isArray(res)
      ? res
      : Array.isArray(res?.roadmaps)
      ? res.roadmaps
      : Array.isArray(res?.items)
      ? res.items
      : [];
    const normalized = rawList
      .filter((item): item is Record<string, unknown> => isRoadmapV8Like(item))
      .map(normalizeRoadmapV8);
    const merged = mergeRoadmapsV8(normalized, local);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LOCAL_ROADMAPS_V8_KEY, JSON.stringify(merged.slice(0, 30)));
      } catch {
        // ignore quota errors
      }
    }
    return merged;
  } catch {
    return local;
  }
}

export async function getLearningRoadmapV8(id: string): Promise<LearningRoadmapV8> {
  const local = getLocalRoadmapV8(id);
  if (!getAuthToken()) {
    if (local) return local;
    throw new ApiError('Vui lòng đăng nhập để xem lộ trình học này.', 401, 'AUTH_REQUIRED');
  }
  try {
    const res = await api.get<LearningRoadmapV8 | { roadmap?: LearningRoadmapV8 }>(
      `/api/learning/roadmaps/${encodeURIComponent(id)}`
    );
    const candidate =
      res && typeof res === 'object' && 'roadmap' in res && res.roadmap
        ? res.roadmap
        : res;
    if (!isRoadmapV8Like(candidate)) {
      throw new ApiError('Không tìm thấy lộ trình học này.', 404, 'ROADMAP_NOT_FOUND');
    }
    const normalized = normalizeRoadmapV8(candidate as unknown as Record<string, unknown>);
    saveLocalRoadmapV8(normalized);
    return normalized;
  } catch (err) {
    if (local) return local;
    throw err;
  }
}

export async function extractDocumentFileV8(file: File): Promise<ExtractedDocumentV8> {
  if (!file) {
    throw new Error('Vui lòng chọn một tệp tài liệu hoặc hình ảnh.');
  }
  if (file.size === 0) {
    throw new Error('Tệp tải lên đang trống, vui lòng chọn tệp khác.');
  }
  if (file.size > MAX_UPLOAD_BYTES_V8) {
    throw new Error('Tệp vượt quá giới hạn 10 MB. Vui lòng chọn tệp nhẹ hơn.');
  }
  const lowerName = file.name.toLowerCase();
  const isAcceptedExt = SUPPORTED_DOC_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  const isAcceptedMime =
    file.type.startsWith('image/') ||
    file.type.startsWith('text/') ||
    file.type === 'application/pdf' ||
    file.type.includes('wordprocessingml') ||
    file.type.includes('presentationml');
  if (!isAcceptedExt && !isAcceptedMime) {
    throw new Error(
      'Định dạng tệp chưa được hỗ trợ. Hãy chọn tệp PDF, Word, PowerPoint, văn bản hoặc ảnh chụp.'
    );
  }

  const fd = new FormData();
  fd.append('file', file);
  const raw = await api.post<Record<string, unknown>>('/api/learning/extract-document', fd, {
    timeoutMs: 45_000,
  });

  const text = typeof raw.text === 'string' ? raw.text : '';
  return {
    file_name: typeof raw.file_name === 'string' && raw.file_name ? raw.file_name : file.name,
    file_type: typeof raw.file_type === 'string' && raw.file_type ? raw.file_type : 'file',
    text,
    image_base64: typeof raw.image_base64 === 'string' ? raw.image_base64 : null,
    mime_type: typeof raw.mime_type === 'string' && raw.mime_type ? raw.mime_type : file.type || 'application/octet-stream',
    char_count: typeof raw.char_count === 'number' ? raw.char_count : text.length,
    warnings: Array.isArray(raw.warnings)
      ? raw.warnings.filter((w): w is string => typeof w === 'string')
      : [],
  };
}

export async function streamCreateRoadmapV8(
  payload: CreateRoadmapStreamPayloadV8,
  onEvent: (ev: RoadmapStreamEventV8) => void,
  signal?: AbortSignal
): Promise<LearningRoadmapV8> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  };
  const token = getAuthToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch('/api/learning/roadmaps/stream', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal,
    });
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      throw err;
    }
    throw new Error('Không thể kết nối máy chủ để tạo lộ trình. Vui lòng kiểm tra mạng và thử lại.');
  }

  if (!res.ok) {
    let rawMsg = '';
    try {
      const txt = await res.text();
      const parsed = JSON.parse(txt) as Record<string, unknown>;
      rawMsg =
        (typeof parsed.error === 'string' && parsed.error.trim()) ||
        (typeof parsed.message === 'string' && parsed.message.trim()) ||
        '';
    } catch {
      // ignore non-structured error body
    }
    if (res.status === 401) {
      throw new ApiError('Vui lòng đăng nhập tài khoản để tạo và lưu lộ trình học cá nhân.', 401, 'AUTH_REQUIRED');
    }
    throw new ApiError(
      toFriendlyErrorMessage(
        new ApiError(rawMsg || 'Chưa thể tạo lộ trình lúc này. Vui lòng thử lại sau giây lát.', res.status),
        'Chưa thể tạo lộ trình lúc này. Vui lòng thử lại sau giây lát.'
      ),
      res.status
    );
  }

  if (!res.body) {
    throw new Error('Luồng phản hồi bị gián đoạn. Vui lòng thử tạo lại lộ trình.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalRoadmap: LearningRoadmapV8 | null = null;
  let streamErrorMsg: string | null = null;

  const dispatchFrame = (rawFrame: string) => {
    let eventName = 'message';
    const dataLines: string[] = [];
    for (const line of rawFrame.split(/\r?\n/)) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    if (dataLines.length === 0) return;
    const rawData = dataLines.join('\n').trim();
    if (!rawData || rawData === '[DONE]') return;

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawData) as Record<string, unknown>;
    } catch {
      return;
    }

    const resolvedKind = (
      typeof parsed.event === 'string' ? parsed.event : eventName
    ) as RoadmapStreamEventV8['event'];

    if (resolvedKind === 'error') {
      const msg =
        (typeof parsed.message === 'string' && parsed.message.trim()) ||
        (typeof parsed.error === 'string' && parsed.error.trim()) ||
        'Không thể hoàn tất tạo lộ trình. Vui lòng thử lại.';
      streamErrorMsg = msg;
      onEvent({ event: 'error', message: msg });
      return;
    }

    if (resolvedKind === 'complete') {
      const candidate = parsed.roadmap ?? parsed;
      if (isRoadmapV8Like(candidate)) {
        const normalized = normalizeRoadmapV8(candidate as unknown as Record<string, unknown>);
        finalRoadmap = normalized;
        saveLocalRoadmapV8(normalized);
        onEvent({
          event: 'complete',
          progress_pct: 100,
          message: typeof parsed.message === 'string' ? parsed.message : 'Lộ trình học đã sẵn sàng!',
          roadmap: normalized,
        });
      }
      return;
    }

    if (resolvedKind === 'milestone_ready') {
      onEvent({
        event: 'milestone_ready',
        step: typeof parsed.step === 'string' ? parsed.step : undefined,
        progress_pct: typeof parsed.progress_pct === 'number' ? parsed.progress_pct : undefined,
        message: typeof parsed.message === 'string' ? parsed.message : undefined,
        milestone: parsed.milestone as RoadmapMilestoneV8 | undefined,
      });
      return;
    }

    onEvent({
      event: 'step',
      step: typeof parsed.step === 'string' ? parsed.step : undefined,
      progress_pct: typeof parsed.progress_pct === 'number' ? parsed.progress_pct : undefined,
      message: typeof parsed.message === 'string' ? parsed.message : undefined,
    });
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop() || '';
      for (const frame of frames) {
        if (frame.trim()) dispatchFrame(frame);
      }
    }
    if (buffer.trim()) {
      dispatchFrame(buffer);
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      throw err;
    }
    throw new Error('Kết nối bị ngắt trong lúc tạo lộ trình. Vui lòng thử lại.');
  }

  if (streamErrorMsg) {
    throw new Error(streamErrorMsg);
  }
  if (!finalRoadmap) {
    throw new Error('Chưa nhận đủ dữ liệu lộ trình học. Vui lòng thử lại.');
  }
  return finalRoadmap;
}

export async function completeRoadmapMilestoneV8(
  roadmapId: string,
  milestoneId: string,
  scorePct: number
): Promise<CompleteRoadmapMilestoneResponseV8> {
  const safeScore = Math.max(0, Math.min(100, Math.round(Number(scorePct) || 0)));
  const res = await api.post<Record<string, unknown>>(
    `/api/learning/roadmaps/${encodeURIComponent(roadmapId)}/milestones/${encodeURIComponent(
      milestoneId
    )}/complete`,
    { score_pct: safeScore }
  );

  const normalizedRoadmap =
    res.roadmap && isRoadmapV8Like(res.roadmap)
      ? normalizeRoadmapV8(res.roadmap as unknown as Record<string, unknown>)
      : undefined;

  if (normalizedRoadmap) {
    saveLocalRoadmapV8(normalizedRoadmap);
  } else {
    const local = getLocalRoadmapV8(roadmapId);
    if (local) {
      const nowIso = new Date().toISOString();
      const nextReviewIso =
        typeof res.next_review_at === 'string'
          ? res.next_review_at
          : new Date(Date.now() + 86_400_000).toISOString();
      const updated: LearningRoadmapV8 = {
        ...local,
        next_review_at: nextReviewIso,
        updated_at: nowIso,
        milestones: local.milestones.map((m) =>
          m.id === milestoneId
            ? {
                ...m,
                completed: true,
                mastered_score: Math.max(m.mastered_score ?? 0, safeScore),
                completed_at: m.completed_at || nowIso,
              }
            : m
        ),
      };
      saveLocalRoadmapV8(updated);
    }
  }

  return {
    ok: res.ok !== false,
    roadmap: normalizedRoadmap,
    milestone: res.milestone as RoadmapMilestoneV8 | undefined,
    mlc_awarded: typeof res.mlc_awarded === 'number' ? res.mlc_awarded : 0,
    already_rewarded: Boolean(res.already_rewarded),
    next_review_at: typeof res.next_review_at === 'string' ? res.next_review_at : null,
    message: typeof res.message === 'string' ? res.message : undefined,
  };
}

export async function generateMoreMilestoneExercisesV8(
  roadmapId: string,
  milestoneId: string
): Promise<MoreMilestoneExercisesResponseV8> {
  const res = await api.post<Record<string, unknown>>(
    `/api/learning/roadmaps/${encodeURIComponent(roadmapId)}/milestones/${encodeURIComponent(
      milestoneId
    )}/more-exercises`,
    {},
    { timeoutMs: 45_000 }
  );

  const normalizedRoadmap =
    res.roadmap && isRoadmapV8Like(res.roadmap)
      ? normalizeRoadmapV8(res.roadmap as unknown as Record<string, unknown>)
      : undefined;

  const updatedMilestone =
    res.milestone && typeof res.milestone === 'object'
      ? (res.milestone as RoadmapMilestoneV8)
      : normalizedRoadmap?.milestones.find((m) => m.id === milestoneId);

  const addedExercises = Array.isArray(res.added_exercises)
    ? (res.added_exercises as InteractiveExerciseSpec[])
    : Array.isArray(res.exercises)
    ? (res.exercises as InteractiveExerciseSpec[])
    : [];

  if (normalizedRoadmap) {
    saveLocalRoadmapV8(normalizedRoadmap);
  } else if (updatedMilestone) {
    const local = getLocalRoadmapV8(roadmapId);
    if (local) {
      saveLocalRoadmapV8({
        ...local,
        updated_at: new Date().toISOString(),
        milestones: local.milestones.map((m) => (m.id === milestoneId ? updatedMilestone : m)),
      });
    }
  }

  return {
    ok: res.ok !== false,
    roadmap: normalizedRoadmap,
    milestone: updatedMilestone,
    added_exercises: addedExercises,
    exercises: updatedMilestone?.interactive_exercises || addedExercises,
    message: typeof res.message === 'string' ? res.message : undefined,
  };
}
