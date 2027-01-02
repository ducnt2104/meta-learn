import { api, getAuthToken } from '@/lib/api';
import type { AdminTelemetryResponse, UserWallet } from '@/types';
import type {
  AdminEconomyHealthV9,
  AdminInfraCloudinaryStatus,
  EconomyWindowDays,
  RebaseSimulationComparison,
} from '@/types/v9';

// =========================================================================
// 1. ADMIN REALTIME TELEMETRY (WS + HTTP FALLBACK) & LIVE AUDIT STREAM
// =========================================================================

export interface LiveAuditEntry {
  id: string;
  actor_id: string;
  actor_name: string;
  action: string;
  target_type: string;
  target_id?: string | null;
  reason: string;
  created_at: string;
  created_at_ms: number;
}

export interface AdminTelemetryV6Snapshot extends AdminTelemetryResponse {
  cpu_percent?: number;
  error_rate_pct?: number;
  active_exam_takers?: number;
  active_pomodoro_users?: number;
  mongodb_storage_mb?: number | null;
  mongodb_data_mb?: number | null;
  mongodb_index_mb?: number | null;
  mongodb_limit_mb?: number;
  cloudinary?: AdminInfraCloudinaryStatus;
  recent_audit_logs?: LiveAuditEntry[];
  counters?: {
    total_requests: number;
    error_4xx_count?: number;
    error_5xx_count: number;
    rate_limited_429_count: number;
    maintenance_blocked_503_count: number;
    in_flight_requests: number;
  };
}

export async function getAdminTelemetryV6(): Promise<AdminTelemetryV6Snapshot> {
  return api.get<AdminTelemetryV6Snapshot>('/api/admin/telemetry');
}

export async function getAdminEconomyHealth(
  days: EconomyWindowDays = 14
): Promise<AdminEconomyHealthV9> {
  const safeDays: EconomyWindowDays = days === 7 || days === 30 ? days : 14;
  return api.get<AdminEconomyHealthV9>(`/api/admin/economy/health?days=${safeDays}`);
}

export async function runAdminEconomyRebaseV9(payload: {
  threshold_mlc: number;
  scale_ratio: number;
  hard_cap_mlc?: number | null;
  dry_run: boolean;
  reason: string;
}): Promise<RebaseSimulationComparison & { ok: boolean; dry_run: boolean }> {
  return api.post<RebaseSimulationComparison & { ok: boolean; dry_run: boolean }>(
    '/api/admin/economy/rebase',
    payload
  );
}

export async function triggerAdminCleanupBase64(): Promise<{
  ok: boolean;
  cleaned_count?: number;
  freed_mb?: number;
  message?: string;
}> {
  return api.post<{
    ok: boolean;
    cleaned_count?: number;
    freed_mb?: number;
    message?: string;
  }>('/api/admin/storage/cleanup-base64', {});
}

export interface AdminTelemetryWsHandlers {
  onStatus?: (status: 'connecting' | 'connected' | 'disconnected' | 'forbidden') => void;
  onSnapshot?: (snapshot: AdminTelemetryV6Snapshot, auditHistory?: LiveAuditEntry[]) => void;
  onAuditLog?: (entry: LiveAuditEntry) => void;
}

export interface AdminTelemetryWsConnection {
  close: () => void;
}

/**
 * Connects to `GET /api/ws/admin/telemetry?token=<jwt>` with automatic exponential backoff.
 * Strictly RBAC-enforced server-side (Admin / SuperAdmin only).
 */
export function connectAdminTelemetryWs(
  handlers: AdminTelemetryWsHandlers
): AdminTelemetryWsConnection {
  let socket: WebSocket | null = null;
  let closed = false;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let pingTimer: ReturnType<typeof setInterval> | null = null;
  let attempt = 0;
  const delays = [1500, 3000, 6000, 12000, 20000];

  const clearTimers = () => {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (pingTimer) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
  };

  const open = () => {
    if (closed || typeof window === 'undefined' || typeof WebSocket === 'undefined') return;
    const token = getAuthToken();
    if (!token) {
      handlers.onStatus?.('disconnected');
      return;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/api/ws/admin/telemetry?token=${encodeURIComponent(token)}`;
    handlers.onStatus?.('connecting');

    try {
      const ws = new WebSocket(url);
      socket = ws;

      ws.onopen = () => {
        if (socket !== ws || closed) return;
        attempt = 0;
        handlers.onStatus?.('connected');
        clearTimers();
        pingTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            try {
              ws.send(JSON.stringify({ type: 'ping' }));
            } catch {
              // ignore
            }
          }
        }, 20_000);
      };

      ws.onmessage = (ev: MessageEvent) => {
        if (socket !== ws || typeof ev.data !== 'string') return;
        try {
          const msg = JSON.parse(ev.data) as {
            type?: string;
            payload?: unknown;
            audit_logs?: LiveAuditEntry[];
          };
          if (msg.type === 'telemetry:snapshot' || msg.type === 'telemetry:update') {
            if (msg.payload && typeof msg.payload === 'object') {
              handlers.onSnapshot?.(
                msg.payload as AdminTelemetryV6Snapshot,
                Array.isArray(msg.audit_logs) ? msg.audit_logs : undefined
              );
            }
          } else if (msg.type === 'audit:new' && msg.payload && typeof msg.payload === 'object') {
            handlers.onAuditLog?.(msg.payload as LiveAuditEntry);
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onerror = () => {
        // onclose handles reconnect
      };

      ws.onclose = (ev) => {
        if (socket !== ws) return;
        socket = null;
        clearTimers();
        if (closed) return;
        // 1008 Policy Violation / 4403 Forbidden -> stop reconnecting
        if (ev.code === 1008 || ev.code === 4403) {
          handlers.onStatus?.('forbidden');
          return;
        }
        handlers.onStatus?.('disconnected');
        const wait = delays[Math.min(attempt, delays.length - 1)];
        attempt += 1;
        reconnectTimer = setTimeout(open, wait);
      };
    } catch {
      handlers.onStatus?.('disconnected');
    }
  };

  open();

  return {
    close: () => {
      closed = true;
      clearTimers();
      if (socket) {
        try {
          socket.onopen = null;
          socket.onmessage = null;
          socket.onerror = null;
          socket.onclose = null;
          socket.close();
        } catch {
          // ignore
        }
        socket = null;
      }
    },
  };
}

// =========================================================================
// 2. SERVER EVENTS HUB & ADMIN LIVE EVENTS MANAGER
// =========================================================================

export type ServerEventType =
  | 'multiplier'
  | 'leaderboard_race'
  | 'limited_drop'
  | 'seasonal_quest'
  | 'reward_gift';

export interface ServerEventDoc {
  id: string;
  slug?: string;
  title: string;
  description: string;
  event_type: ServerEventType | string;
  banner_theme?: string;
  badge_label?: string;
  mlc_multiplier: number;
  mld_multiplier: number;
  reward_mlc: number;
  reward_mld: number;
  reward_items?: string[];
  featured_item_ids?: string[];
  starts_at?: string;
  starts_at_ms?: number;
  ends_at?: string;
  ends_at_ms?: number;
  is_active: boolean;
  priority?: number;
  created_by?: string;
  created_at?: string;
  updated_at?: string;
  // Optional client-hydrated fields on GET /api/events
  status?: 'active' | 'upcoming' | 'ended';
  claimed?: boolean;
  can_claim?: boolean;
}

export interface PublicEventsResponse {
  events: ServerEventDoc[];
  active_multipliers?: { mlc: number; mld: number };
  server_now_ms?: number;
}

export interface CreateServerEventPayload {
  title: string;
  description: string;
  event_type: ServerEventType;
  banner_theme?: string;
  badge_label?: string;
  mlc_multiplier: number;
  mld_multiplier: number;
  reward_mlc: number;
  reward_mld: number;
  reward_items?: string[];
  starts_at?: string;
  ends_at?: string;
  starts_at_ms?: number;
  ends_at_ms?: number;
  is_active?: boolean;
  priority?: number;
  broadcast_toast?: boolean;
}

export type UpdateServerEventPayload = Partial<CreateServerEventPayload>;

export async function getPublicEvents(): Promise<PublicEventsResponse> {
  return api.get<PublicEventsResponse>('/api/events');
}

export async function listAdminEvents(): Promise<{ items: ServerEventDoc[]; total: number }> {
  const res = await api.get<{ items?: ServerEventDoc[]; events?: ServerEventDoc[]; total?: number }>(
    '/api/admin/events'
  );
  const items = Array.isArray(res?.items)
    ? res.items
    : Array.isArray(res?.events)
    ? res.events
    : [];
  return { items, total: res?.total ?? items.length };
}

export async function createAdminEvent(
  payload: CreateServerEventPayload
): Promise<{ ok: boolean; event: ServerEventDoc }> {
  return api.post<{ ok: boolean; event: ServerEventDoc }>('/api/admin/events', payload);
}

export async function updateAdminEvent(
  id: string,
  payload: UpdateServerEventPayload
): Promise<{ ok: boolean; event: ServerEventDoc }> {
  return api.patch<{ ok: boolean; event: ServerEventDoc }>(
    `/api/admin/events/${encodeURIComponent(id)}`,
    payload
  );
}

export async function deleteAdminEvent(
  id: string
): Promise<{ ok: boolean; deleted?: boolean; id: string }> {
  return api.delete<{ ok: boolean; deleted?: boolean; id: string }>(
    `/api/admin/events/${encodeURIComponent(id)}`
  );
}

// =========================================================================
// 3. STUDY PASS (10 TIERS) & AUTO ACHIEVEMENTS
// =========================================================================

export interface StudyPassTierItem {
  tier: number;
  xp_required: number;
  title: string;
  reward_mlc: number;
  reward_mld: number;
  reward_exp: number;
  reward_item_id?: string | null;
  reward_item_name?: string | null;
  highlight: boolean;
  unlocked: boolean;
  claimed: boolean;
  claimable: boolean;
}

export interface StudyPassResponse {
  season_id: string;
  season_name: string;
  total_xp: number;
  max_xp: number;
  current_tier: number;
  max_tier: number;
  next_tier?: number | null;
  next_tier_xp?: number | null;
  claimable_count: number;
  sources: {
    pomodoro_completed: number;
    exams_submitted: number;
    daily_streak: number;
    bonus_xp: number;
  };
  claimed_tiers: number[];
  tiers: StudyPassTierItem[];
}

export interface ClaimStudyPassResponse {
  ok: boolean;
  tier: number;
  title: string;
  awarded_mlc: number;
  awarded_mld: number;
  awarded_exp: number;
  awarded_items: string[];
  reward_item_name?: string | null;
  study_pass: StudyPassResponse;
  wallet?: UserWallet;
}

export async function getStudyPass(): Promise<StudyPassResponse> {
  return api.get<StudyPassResponse>('/api/quests/study-pass');
}

export async function claimStudyPassTier(tier: number): Promise<ClaimStudyPassResponse> {
  return api.post<ClaimStudyPassResponse>('/api/quests/study-pass/claim', { tier });
}

export interface AchievementItemV6 {
  id: string;
  kind?: string;
  category: 'streak' | 'exam' | 'shop' | 'focus' | string;
  title: string;
  description: string;
  progress: number;
  target: number;
  completed: boolean;
  claimed: boolean;
  unlocked: boolean;
  unlocked_at?: string | null;
  reward_mlc: number;
  reward_mld: number;
  reward_exp?: number;
  reward_item_id?: string | null;
  reward_item_name?: string | null;
}

export interface NewlyUnlockedAchievementV6 {
  id: string;
  title: string;
  description: string;
  reward_mlc: number;
  reward_mld: number;
  reward_item_id?: string | null;
  reward_item_name?: string | null;
}

export interface AchievementsMineResponse {
  items: AchievementItemV6[];
  newly_unlocked: NewlyUnlockedAchievementV6[];
  summary: {
    unlocked_count: number;
    total_count: number;
    total_mlc_earned: number;
    total_mld_earned: number;
  };
}

export async function getMyAchievements(): Promise<AchievementsMineResponse> {
  return api.get<AchievementsMineResponse>('/api/achievements/mine');
}

// =========================================================================
// 4. CO-STUDY ROOMS, STUDY GROUPS & FRIEND INVITES
// =========================================================================

export interface CoStudyParticipantV6 {
  user_id: string;
  username: string;
  full_name: string;
  avatar?: string;
  avatar_frame?: string;
  pet_id?: string;
  pet_xp?: number;
  status?: 'pomodoro' | 'break' | 'online';
  joined_at_ms?: number;
}

export interface CoStudyRoomV6 {
  id?: string;
  room_code: string;
  title: string;
  host_id?: string;
  duration_minutes: number;
  ends_at_ms: number;
  participants: CoStudyParticipantV6[];
  created_at?: string;
  created_at_ms?: number;
}

export interface StudyGroupPomodoroSummary {
  id: string;
  name: string;
  subject?: string;
  invite_code?: string;
  member_ids?: string[];
  members?: Array<{
    user_id: string;
    username: string;
    full_name: string;
    avatar?: string;
    pet_id?: string;
  }>;
  pomodoro?: {
    active: boolean;
    phase: string;
    ends_at_ms: number;
    duration_minutes?: number;
    topic?: string;
    host_name?: string;
    participant_ids?: string[];
  };
}

export interface FriendLiteItem {
  user_id: string;
  username: string;
  full_name: string;
  avatar?: string;
  avatar_frame?: string;
  pet_id?: string;
  online?: boolean;
  activity?: string;
}

export async function createCoStudyRoomV6(payload: {
  title?: string;
  duration_minutes?: number;
}): Promise<{ ok: boolean; room: CoStudyRoomV6 }> {
  return api.post<{ ok: boolean; room: CoStudyRoomV6 }>('/api/focus/rooms', payload);
}

export async function joinCoStudyRoomV6(
  code: string
): Promise<{ ok: boolean; room: CoStudyRoomV6 }> {
  return api.post<{ ok: boolean; room: CoStudyRoomV6 }>(
    `/api/focus/rooms/${encodeURIComponent(code.trim().toUpperCase())}/join`,
    {}
  );
}

export async function getCoStudyRoomV6(code: string): Promise<{ room: CoStudyRoomV6 }> {
  return api.get<{ room: CoStudyRoomV6 }>(
    `/api/focus/rooms/${encodeURIComponent(code.trim().toUpperCase())}`
  );
}

export async function listMyStudyGroups(): Promise<StudyGroupPomodoroSummary[]> {
  const res = await api.get<{ items?: StudyGroupPomodoroSummary[] }>(
    '/api/groups?kind=student_study_group'
  );
  return Array.isArray(res?.items) ? res.items : [];
}

export async function triggerGroupPomodoro(
  groupId: string,
  payload: { action: 'start' | 'join' | 'leave' | 'complete' | 'stop'; duration_minutes?: number; topic?: string }
): Promise<StudyGroupPomodoroSummary['pomodoro']> {
  return api.post<StudyGroupPomodoroSummary['pomodoro']>(
    `/api/groups/${encodeURIComponent(groupId)}/pomodoro`,
    payload
  );
}

export async function listMyFriendsLite(): Promise<FriendLiteItem[]> {
  const res = await api.get<{ items?: Array<Record<string, unknown>>; friends?: Array<Record<string, unknown>> }>(
    '/api/friends'
  );
  const raw = Array.isArray(res?.items)
    ? res.items
    : Array.isArray(res?.friends)
    ? res.friends
    : [];
  return raw.map((f) => ({
    user_id: String(f.user_id || f.id || ''),
    username: String(f.username || ''),
    full_name: String(f.full_name || f.username || 'Bạn học'),
    avatar: typeof f.avatar === 'string' ? f.avatar : undefined,
    avatar_frame: typeof f.avatar_frame === 'string' ? f.avatar_frame : undefined,
    pet_id: typeof f.pet_id === 'string' ? f.pet_id : undefined,
    online: Boolean(f.online || f.is_online),
    activity: typeof f.activity === 'string' ? f.activity : undefined,
  })).filter((f) => Boolean(f.user_id));
}

/** Opens DM channel with a friend and posts a crisp Co-Study room invitation message. */
export async function sendCoStudyInviteToFriend(
  friendUserId: string,
  roomCode: string,
  roomTitle: string,
  durationMinutes: number
): Promise<{ ok: boolean }> {
  const dmRes = await api.post<{ channel?: { id: string }; id?: string }>(
    `/api/chat/dm/${encodeURIComponent(friendUserId)}`,
    {}
  );
  const channelId = dmRes?.channel?.id || dmRes?.id;
  if (!channelId) {
    throw new Error('Không thể mở hội thoại để gửi lời mời.');
  }
  await api.post(`/api/chat/channels/${encodeURIComponent(channelId)}/messages`, {
    content: `🎯 Mời bạn vào Phòng Học Chung Pomodoro "${roomTitle}" (${durationMinutes} phút)! Nhập mã phòng: ${roomCode} tại thanh Học Tập Trung để cùng học nhé!`,
  });
  return { ok: true };
}

// =========================================================================
// 5. ADMIN V8 SUITE: CACHE NAMESPACE FLUSH, GEMINI GATEWAY, CMS & ANTI-CHEAT
// =========================================================================

export type AdminCacheNamespaceV8 =
  | 'auth'
  | 'exams'
  | 'shop'
  | 'leaderboard'
  | 'learning'
  | 'lessons'
  | 'system'
  | 'all';

export async function flushAdminCacheV8(namespace: AdminCacheNamespaceV8): Promise<{
  ok: boolean;
  namespace?: string;
  flushed_at?: string;
  message?: string;
}> {
  return api.post('/api/admin/cache/flush', namespace === 'all' ? {} : { namespace });
}

export interface GeminiPoolSummaryV8 {
  total: number;
  healthy: number;
  cooldown: number;
  dead: number;
}

export interface GeminiMaskedKeyV8 {
  id: string;
  label?: string;
  masked_key: string;
  status: 'HEALTHY' | 'COOLDOWN' | 'DEAD' | string;
  success_count: number;
  error_count: number;
  total_calls?: number;
  avg_latency_ms: number;
  last_latency_ms?: number;
  last_error?: string | null;
  last_used_at?: string | null;
  cooldown_until?: string | number | null;
  cooldown_remaining_seconds?: number;
}

export interface GeminiKeyPoolResponseV8 {
  keys: GeminiMaskedKeyV8[];
  summary?: GeminiPoolSummaryV8;
  model?: string;
  primary_model?: string;
  fast_model?: string;
  deep_model?: string;
  fallback_models?: string[];
  active_model?: string | null;
}

export interface GeminiConfigV8 {
  ok?: boolean;
  model: string;
  primary_model: string;
  fast_model: string;
  deep_model: string;
  fallback_models: string[];
  active_model?: string | null;
  summary?: GeminiPoolSummaryV8;
}

export interface GeminiKeyDiagnosticV8 {
  id: string;
  label?: string;
  masked?: string;
  masked_key: string;
  status: 'HEALTHY' | 'COOLDOWN' | 'DEAD' | string;
  ok: boolean;
  status_code?: number | null;
  model_used?: string | null;
  latency_ms: number;
  error?: string | null;
}

export interface GeminiGatewayTestReportV8 {
  ok: boolean;
  model_used?: string | null;
  primary_model?: string;
  fallback_models?: string[];
  latency_ms: number;
  sample_reply?: string | null;
  error?: string | null;
  summary?: GeminiPoolSummaryV8;
  keys: GeminiKeyDiagnosticV8[];
}

export interface GeminiSingleKeyTestResponseV8 {
  ok: boolean;
  status?: string;
  status_code?: number | null;
  model_used?: string | null;
  fallback_models?: string[];
  latency_ms: number;
  sample_reply?: string | null;
  error?: string | null;
  key?: GeminiMaskedKeyV8;
  keys?: GeminiKeyDiagnosticV8[];
  summary?: GeminiPoolSummaryV8;
}

export async function getAdminGeminiKeysV8(): Promise<GeminiKeyPoolResponseV8> {
  const res = await api.get<GeminiKeyPoolResponseV8 | GeminiMaskedKeyV8[]>('/api/admin/keys');
  if (Array.isArray(res)) {
    return { keys: res };
  }
  return {
    ...res,
    keys: Array.isArray(res?.keys) ? res.keys : [],
  };
}

export async function addAdminGeminiKeyV8(payload: {
  key: string;
  label?: string;
}): Promise<{ key?: GeminiMaskedKeyV8; summary?: GeminiPoolSummaryV8 }> {
  return api.post('/api/admin/keys', {
    key: payload.key.trim(),
    api_key: payload.key.trim(),
    label: payload.label?.trim() || undefined,
  });
}

export async function deleteAdminGeminiKeyV8(
  id: string
): Promise<{ ok?: boolean; summary?: GeminiPoolSummaryV8 }> {
  return api.delete(`/api/admin/keys/${encodeURIComponent(id)}`);
}

export async function testAdminGeminiKeyV8(id: string): Promise<GeminiSingleKeyTestResponseV8> {
  return api.post<GeminiSingleKeyTestResponseV8>(
    `/api/admin/keys/${encodeURIComponent(id)}/test`,
    {}
  );
}

export async function resetAdminGeminiKeyV8(
  id: string
): Promise<{ key?: GeminiMaskedKeyV8; summary?: GeminiPoolSummaryV8 }> {
  return api.post(`/api/admin/keys/${encodeURIComponent(id)}/reset`, {});
}

export async function getAdminGeminiConfigV8(): Promise<GeminiConfigV8> {
  return api.get<GeminiConfigV8>('/api/admin/gemini/config');
}

export async function updateAdminGeminiConfigV8(payload: {
  primary_model?: string;
  fast_model?: string;
  deep_model?: string;
  fallback_models?: string[];
  reset_unavailable_cache?: boolean;
}): Promise<GeminiConfigV8> {
  return api.put<GeminiConfigV8>('/api/admin/gemini/config', payload);
}

export async function testAdminGeminiGatewayV8(payload?: {
  prompt?: string;
  key_id?: string;
  reset_keys_before_test?: boolean;
}): Promise<GeminiGatewayTestReportV8> {
  return api.post<GeminiGatewayTestReportV8>('/api/admin/gemini/test', payload || {});
}

// --- Curriculum CMS Overrides & Custom Lessons ---

export type CurriculumReviewStatus = 'draft' | 'pending' | 'reviewed' | 'approved' | 'flagged';

export interface AdminCurriculumOverrideRecord {
  id: string;
  lesson_id: string;
  title?: string;
  is_hidden: boolean;
  is_published: boolean;
  is_verified: boolean;
  review_status: CurriculumReviewStatus | string;
  review_note: string;
  updated_by?: string;
  updated_by_name?: string;
  updated_at?: string;
}

export interface AdminCustomLessonRecord {
  id: string;
  title: string;
  description: string;
  subject: string;
  grade_level: string;
  education_level: string;
  chapter: string;
  author_id: string;
  author_name: string;
  blocks_count: number;
  blocks: Array<{
    id?: string;
    block_type?: string;
    title?: string;
    content?: string;
    simulation_id?: string;
    question?: string;
    options?: string[];
    correct_index?: number;
  }>;
  is_hidden: boolean;
  is_published: boolean;
  is_verified: boolean;
  review_status: CurriculumReviewStatus | string;
  review_note: string;
  created_at: string;
  updated_at: string;
}

function buildAdminQuery(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      sp.set(k, String(v).trim());
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export async function getAdminCurriculumOverrides(
  q?: string
): Promise<{ kind: string; items: AdminCurriculumOverrideRecord[] }> {
  const res = await api.get<{ kind?: string; items?: AdminCurriculumOverrideRecord[] }>(
    `/api/admin/content${buildAdminQuery({ kind: 'curriculum', q })}`
  );
  return {
    kind: res?.kind || 'curriculum',
    items: Array.isArray(res?.items) ? res.items : [],
  };
}

export async function patchAdminCurriculumOverride(
  lessonId: string,
  payload: {
    title?: string;
    is_hidden?: boolean;
    is_published?: boolean;
    is_verified?: boolean;
    review_status?: CurriculumReviewStatus;
    review_note?: string;
    reason?: string;
  }
): Promise<{ ok: boolean; kind?: string; id?: string }> {
  return api.patch(`/api/admin/content/curriculum/${encodeURIComponent(lessonId)}`, payload);
}

export async function getAdminCustomLessons(params?: {
  q?: string;
  subject?: string;
  grade?: string;
  limit?: number;
}): Promise<{ kind: string; items: AdminCustomLessonRecord[] }> {
  const res = await api.get<{ kind?: string; items?: AdminCustomLessonRecord[] }>(
    `/api/admin/content${buildAdminQuery({
      kind: 'lesson',
      q: params?.q,
      subject: params?.subject,
      grade: params?.grade,
      limit: params?.limit ?? 100,
    })}`
  );
  return {
    kind: res?.kind || 'lesson',
    items: Array.isArray(res?.items) ? res.items : [],
  };
}

export async function patchAdminCustomLessonMeta(
  lessonId: string,
  payload: {
    title?: string;
    is_hidden?: boolean;
    is_published?: boolean;
    is_verified?: boolean;
    review_status?: CurriculumReviewStatus;
    review_note?: string;
    reason?: string;
  }
): Promise<{ ok: boolean }> {
  return api.patch(`/api/admin/content/lesson/${encodeURIComponent(lessonId)}`, payload);
}

// --- Exams Governance & Live Anti-Cheat Monitor ---

export interface AdminExamAntiCheatSummary {
  enabled: boolean;
  track_tab_switch: boolean;
  track_blur: boolean;
  require_fullscreen: boolean;
  block_copy_context: boolean;
  detect_devtools_shortcuts: boolean;
  show_watermark: boolean;
  enforce_single_session: boolean;
  strict_timer_reject_late: boolean;
  auto_submit_on_max: boolean;
  max_violations?: number | null;
  grace_buffer_seconds?: number;
}

export interface AdminExamGovernanceItem {
  id: string;
  title: string;
  subject: string;
  grade: string;
  share_code: string;
  creator_name: string;
  visibility: string;
  is_published: boolean;
  is_verified: boolean;
  is_hidden: boolean;
  duration_minutes: number;
  attempts_count: number;
  violation_count: number;
  last_violation_at?: string | null;
  anti_cheat?: AdminExamAntiCheatSummary;
  created_at: string;
}

export type CheatLogSeverity = 'high' | 'medium' | 'low';

export interface AdminCheatLogItem {
  id: string;
  attempt_id: string;
  exam_id: string;
  exam_title: string;
  exam_share_code: string;
  exam_subject?: string;
  student_id?: string | null;
  student_name: string;
  event_type: string;
  event_label_vi: string;
  severity: CheatLogSeverity;
  detail: string;
  timestamp_ms: number;
  timestamp_iso: string;
}

export interface AdminCheatLogsResponse {
  kind: string;
  items: AdminCheatLogItem[];
  summary: {
    total: number;
    high_count: number;
    medium_count: number;
    low_count: number;
    by_event_type: Record<string, number>;
  };
}

export async function getAdminExamsGovernance(params?: {
  q?: string;
  subject?: string;
  grade?: string;
  limit?: number;
}): Promise<{ kind: string; items: AdminExamGovernanceItem[] }> {
  const res = await api.get<{ kind?: string; items?: AdminExamGovernanceItem[] }>(
    `/api/admin/content${buildAdminQuery({
      kind: 'exams',
      q: params?.q,
      subject: params?.subject,
      grade: params?.grade,
      limit: params?.limit ?? 80,
    })}`
  );
  return {
    kind: res?.kind || 'exams',
    items: Array.isArray(res?.items) ? res.items : [],
  };
}

export async function patchAdminExamGovernance(
  examId: string,
  payload: {
    is_published?: boolean;
    is_verified?: boolean;
    is_hidden?: boolean;
    visibility?: 'PUBLIC' | 'LINK_ONLY' | 'CLASS_ONLY' | 'PRIVATE';
    title?: string;
    reason?: string;
  }
): Promise<{ ok: boolean }> {
  return api.patch(`/api/admin/content/exams/${encodeURIComponent(examId)}`, payload);
}

export async function getAdminCheatLogs(params?: {
  q?: string;
  severity?: 'all' | CheatLogSeverity;
  exam_id?: string;
  limit?: number;
}): Promise<AdminCheatLogsResponse> {
  const res = await api.get<Partial<AdminCheatLogsResponse>>(
    `/api/admin/content${buildAdminQuery({
      kind: 'cheat_logs',
      q: params?.q,
      severity: params?.severity && params.severity !== 'all' ? params.severity : undefined,
      exam_id: params?.exam_id,
      limit: params?.limit ?? 100,
    })}`
  );
  const items = Array.isArray(res?.items) ? res.items : [];
  return {
    kind: res?.kind || 'cheat_logs',
    items,
    summary: res?.summary || {
      total: items.length,
      high_count: items.filter((i) => i.severity === 'high').length,
      medium_count: items.filter((i) => i.severity === 'medium').length,
      low_count: items.filter((i) => i.severity === 'low').length,
      by_event_type: {},
    },
  };
}
