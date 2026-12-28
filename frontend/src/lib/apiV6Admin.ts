import { api, getAuthToken } from '@/lib/api';
import type { AdminTelemetryResponse, UserWallet } from '@/types';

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
