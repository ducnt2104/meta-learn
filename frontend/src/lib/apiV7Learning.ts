import { api, getAuthToken } from '@/lib/api';
import type { UserWallet } from '@/types';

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
