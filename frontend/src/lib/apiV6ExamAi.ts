import {
  api,
  buildExamGuestHeaders,
  getAuthToken,
  loadGuestExamToken,
  toFriendlyErrorMessage,
} from '@/lib/api';
import type {
  BountyPayoutRecord,
  ExamBountyPool,
  PublicProfileResponse,
  SubmissionReviewResponse,
} from '@/types';
import { formatNumber } from '@/lib/format';
import type { QuestionType, TrueFalseSubItem } from '@/types/v2';

// =========================================================================
// P0.4 — Shuffled Exam vs Original Exam Variant Snapshot Types
// =========================================================================

export interface SubmissionVariantSelection {
  selected_orig_index: number | null;
  display_index: number | null;
  display_label: string | null;
  orig_label: string | null;
}

export interface SubmissionVariantSnapshot {
  is_shuffled: boolean;
  question_order: string[];
  option_order_map: Record<string, number[]>;
  selections: Record<string, SubmissionVariantSelection>;
}

export type BaseSubmissionReviewQuestion = SubmissionReviewResponse['question_results'][number];

export interface SubmissionReviewQuestionV6 extends BaseSubmissionReviewQuestion {
  question_type?: QuestionType;
  display_question_number?: number;
  orig_question_number?: number;
  display_option_order?: number[];
  selected_orig_index?: number | null;
  correct_orig_index?: number | null;
  selected_display_index?: number | null;
  correct_display_index?: number | null;
  selected_display_label?: string | null;
  correct_display_label?: string | null;
  selected_orig_label?: string | null;
  correct_orig_label?: string | null;
  true_false_items?: TrueFalseSubItem[];
  tf_answers?: Record<string, boolean> | null;
  tf_correct_map?: Record<string, boolean> | null;
  short_answer?: string | null;
  accepted_answers?: string[];
  essay_text?: string | null;
  sample_answer?: string | null;
}

export interface SubmissionReviewResponseV6
  extends Omit<SubmissionReviewResponse, 'question_results'> {
  subject?: string;
  variant_snapshot?: SubmissionVariantSnapshot | null;
  original_question_order?: string[];
  question_results: SubmissionReviewQuestionV6[];
}

export function optionIndexToLetter(idx: number): string {
  if (idx >= 0 && idx < 26) {
    return String.fromCharCode(65 + idx);
  }
  return `#${idx + 1}`;
}

export async function getSubmissionReviewV6(
  submissionId: string,
  guestToken?: string | null
): Promise<SubmissionReviewResponseV6> {
  return api.get<SubmissionReviewResponseV6>(
    `/api/submissions/${encodeURIComponent(submissionId)}/review`,
    { headers: buildExamGuestHeaders(guestToken) }
  );
}

// =========================================================================
// P0.5 — Real-Time SSE AI Wrong-Answer Explanation
// =========================================================================

export interface ExplainWrongAnswerRequestV6 {
  exam_id?: string;
  question_id?: string;
  wrong_option_id?: string;
  question_content: string;
  question_type?: QuestionType;
  options?: string[];
  selected_index?: number | null;
  correct_index?: number | null;
  selected_display_label?: string | null;
  correct_display_label?: string | null;
  statements?: TrueFalseSubItem[];
  true_false_items?: TrueFalseSubItem[];
  selected_statements?: Record<string, boolean> | null;
  tf_answers?: Record<string, boolean> | null;
  accepted_answers?: string[];
  user_short_answer?: string | null;
  short_answer?: string | null;
  essay_text?: string | null;
  sample_answer?: string | null;
  user_answer?: string | null;
  correct_answer?: string | null;
  subject?: string;
  context?: string;
  follow_up?: string;
  existing_text?: string;
  continue_from_truncated?: boolean;
}

export interface ExplainWrongStreamDoneMeta {
  text: string;
  cached: boolean;
  truncated: boolean;
  finishReason: string;
  source: string;
  elapsedMs: number;
}

export interface ExplainWrongStreamCallbacks {
  onDelta: (delta: string, accumulated: string) => void;
  onMeta?: (meta: { cached?: boolean; source?: string; elapsedMs?: number }) => void;
}

export async function streamExplainWrongAnswer(
  payload: ExplainWrongAnswerRequestV6,
  callbacks: ExplainWrongStreamCallbacks,
  opts?: { signal?: AbortSignal; examCode?: string; guestToken?: string | null }
): Promise<ExplainWrongStreamDoneMeta> {
  const token = getAuthToken();
  const guestTok =
    opts?.guestToken ??
    (opts?.examCode ? loadGuestExamToken(opts.examCode) : null) ??
    (payload.exam_id ? loadGuestExamToken(payload.exam_id) : null);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
    ...buildExamGuestHeaders(guestTok),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch('/api/ai/explain-wrong/stream', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal: opts?.signal,
  });

  if (!res.ok) {
    let msg = 'Không thể kết nối trợ giảng AI lúc này. Vui lòng thử lại sau.';
    try {
      const errBody = (await res.json()) as { detail?: string; message?: string };
      msg = errBody.detail || errBody.message || msg;
    } catch {
      // ignore non-JSON error
    }
    throw new Error(toFriendlyErrorMessage(new Error(msg), msg));
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error('Không thể nhận dữ liệu giải thích lúc này.');
  }

  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let accumulated = '';
  let cached = false;
  let truncated = false;
  let finishReason = 'STOP';
  let source = 'ai';
  let elapsedMs = 0;

  const processEventBlock = (rawBlock: string) => {
    const lines = rawBlock.split(/\r?\n/);
    let eventName = 'message';
    const dataParts: string[] = [];
    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataParts.push(line.slice(5).trim());
      }
    }
    if (dataParts.length === 0) return;
    const dataStr = dataParts.join('\n');
    if (!dataStr || dataStr === '[DONE]') return;

    try {
      const parsed = JSON.parse(dataStr) as Record<string, unknown>;
      if (eventName === 'meta') {
        cached = Boolean(parsed.cached);
        if (typeof parsed.source === 'string') source = parsed.source;
        if (typeof parsed.elapsed_ms === 'number') elapsedMs = parsed.elapsed_ms;
        callbacks.onMeta?.({ cached, source, elapsedMs });
      } else if (eventName === 'chunk' || typeof parsed.delta === 'string') {
        const delta = String(parsed.delta ?? '');
        if (delta) {
          accumulated += delta;
          if (parsed.cached) cached = true;
          if (typeof parsed.source === 'string') source = parsed.source;
          callbacks.onDelta(delta, accumulated);
        }
      } else if (eventName === 'done') {
        if (typeof parsed.cached === 'boolean') cached = parsed.cached;
        if (typeof parsed.truncated === 'boolean') truncated = parsed.truncated;
        if (typeof parsed.finish_reason === 'string') finishReason = parsed.finish_reason;
        if (typeof parsed.source === 'string') source = parsed.source;
        if (typeof parsed.elapsed_ms === 'number') elapsedMs = parsed.elapsed_ms;
      }
    } catch {
      // Plain text fallback chunk
      accumulated += dataStr;
      callbacks.onDelta(dataStr, accumulated);
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let sepIdx: number;
    while ((sepIdx = buffer.search(/\r?\n\r?\n/)) !== -1) {
      const block = buffer.slice(0, sepIdx);
      const matchLen = buffer.slice(sepIdx).startsWith('\r\n\r\n') ? 4 : 2;
      buffer = buffer.slice(sepIdx + matchLen);
      if (block.trim()) processEventBlock(block);
    }
  }
  if (buffer.trim()) {
    processEventBlock(buffer);
  }

  return {
    text: accumulated,
    cached,
    truncated,
    finishReason,
    source,
    elapsedMs,
  };
}

// =========================================================================
// Phase 4.1 — Dual-Currency Exam Bounty Pool (MLC + MLD) & Refund
// =========================================================================

export type ExamBountyRewardMode = 'top_rank' | 'completion' | 'score_threshold';

export interface BountyPayoutRecordV6 extends BountyPayoutRecord {
  amount_mld?: number;
}

export interface ExamBountyPoolV6 extends Omit<ExamBountyPool, 'settlement_summary'> {
  total_funded_mld?: number;
  remaining_balance_mld?: number;
  reward_mode?: ExamBountyRewardMode | string;
  reward_mlc_per_winner?: number;
  reward_mld_per_winner?: number;
  min_score_percent?: number;
  max_winners?: number;
  winners_paid?: number;
  top1_milestone_reward_mld?: number;
  settlement_summary?: BountyPayoutRecordV6[];
}

export interface RefundExamBountyResponse {
  ok: boolean;
  refunded_mlc: number;
  refunded_mld: number;
  bounty_pool: ExamBountyPoolV6;
  wallet_balance?: number;
  wallet_mld_balance?: number;
}

export interface FundExamBountyResponseV6 {
  ok: boolean;
  bounty_pool: ExamBountyPoolV6;
  wallet_balance?: number;
  wallet_mld_balance?: number;
}

export const refundExamBounty = (examId: string) =>
  api.post<RefundExamBountyResponse>(
    `/api/exams/${encodeURIComponent(examId)}/bounty/refund`,
    {}
  );

export const fundExamBountyV6 = (examId: string, payload: ExamBountyPoolV6) =>
  api.post<FundExamBountyResponseV6>(
    `/api/exams/${encodeURIComponent(examId)}/bounty/fund`,
    payload
  );

/**
 * Formats a concise, inspiring Vietnamese prize summary pill for exam lobby & header.
 * Example: `Thưởng 500 MLC + 5 MLD · Quỹ còn 18 suất`
 */
export function formatBountyPrizeSummary(
  pool?: ExamBountyPoolV6 | ExamBountyPool | null
): {
  active: boolean;
  label: string;
  detail: string;
  remainingSlots: number | null;
} | null {
  if (!pool || !pool.enabled) return null;
  const p = pool as ExamBountyPoolV6;
  const status = String(p.status || 'NONE').toUpperCase();
  const remMlc = Math.max(0, Number(p.remaining_balance || 0));
  const remMld = Math.max(0, Number(p.remaining_balance_mld || 0));
  const totMlc = Math.max(0, Number(p.total_funded || 0));
  const totMld = Math.max(0, Number(p.total_funded_mld || 0));
  if (totMlc <= 0 && totMld <= 0) return null;

  const isActive = status === 'ACTIVE' && (remMlc > 0 || remMld > 0);
  const mode = String(p.reward_mode || 'top_rank');
  const perMlc = Math.max(0, Number(p.reward_mlc_per_winner || 0));
  const perMld = Math.max(0, Number(p.reward_mld_per_winner || 0));
  const maxW = Math.max(0, Number(p.max_winners || 0));
  const paidW = Math.max(0, Number(p.winners_paid || 0));
  const remainingSlots = maxW > 0 ? Math.max(0, maxW - paidW) : null;

  const formatAmt = (mlc: number, mld: number) => {
    const parts: string[] = [];
    if (mlc > 0) parts.push(`${formatNumber(mlc)} MLC`);
    if (mld > 0) parts.push(`${formatNumber(mld)} MLD`);
    return parts.join(' + ');
  };

  if (!isActive) {
    return {
      active: false,
      label: `Quỹ thưởng ${formatAmt(totMlc, totMld)} · Đã kết thúc`,
      detail: 'Quỹ thưởng của đề thi này đã được chốt hoặc hoàn quỹ.',
      remainingSlots: 0,
    };
  }

  if (mode === 'completion' || mode === 'score_threshold') {
    const prizeText = formatAmt(perMlc || remMlc, perMld || remMld);
    const slotText =
      remainingSlots !== null
        ? `Quỹ còn ${remainingSlots} suất`
        : `Quỹ còn ${formatAmt(remMlc, remMld)}`;
    const condText =
      mode === 'score_threshold' && (p.min_score_percent ?? 0) > 0
        ? `Đạt tối thiểu ${Math.round(p.min_score_percent || 0)}% điểm`
        : 'Hoàn thành bài thi hợp lệ';
    return {
      active: true,
      label: `Thưởng ${prizeText} · ${slotText}`,
      detail: condText,
      remainingSlots,
    };
  }

  return {
    active: true,
    label: `Quỹ thưởng ${formatAmt(remMlc, remMld)} · Đua Top 1–3`,
    detail: 'Chia thưởng chung cuộc cho Top xuất sắc nhất khi đóng đề',
    remainingSlots: null,
  };
}

// =========================================================================
// Phase 4.2 — Public Profile v6 & Quick Profile Drawer
// =========================================================================

export interface PublicProfileAchievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  unlocked: boolean;
  progress: number;
  target: number;
}

export interface PublicProfileV6 extends PublicProfileResponse {
  pet?: string | null;
  bio?: string;
  profile_privacy?: 'public' | 'friends' | 'friends_only' | 'private' | 'hide_stats' | string;
  privacy_mode?: 'public' | 'friends_only' | 'hide_stats' | string;
  can_view_details?: boolean;
  showcased_badges?: string[];
  achievements?: PublicProfileAchievement[];
  elo_rating?: number;
  duel_wins?: number;
  duel_losses?: number;
  avg_score?: number;
  weekly_rank?: number | null;
  friendship_status?:
    | 'self'
    | 'none'
    | 'pending_sent'
    | 'pending_received'
    | 'accepted'
    | 'blocked'
    | string;
  friendship_id?: string | null;
  presence_status?: 'online' | 'in_exam' | 'pomodoro' | 'offline' | string;
  presence_label?: string;
  pet_level?: number;
  pet_evolution_tier?: number;
  cosmetic_tiers?: Record<string, number>;
}

export const getPublicProfileV6 = (idOrUsername: string) =>
  api.get<PublicProfileV6>(`/api/users/${encodeURIComponent(idOrUsername)}/public-profile`);

export const getPublicProfileByUsernameV6 = (username: string) =>
  api.get<PublicProfileV6>(
    `/api/users/by-username/${encodeURIComponent(username.replace(/^@/, ''))}/public-profile`
  );
