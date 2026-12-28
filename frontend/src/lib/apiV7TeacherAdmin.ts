import { api, getAuthToken } from '@/lib/api';
import type { ExamBountyPoolV6 } from '@/lib/apiV6ExamAi';
import type { UserWallet } from '@/types';

// =========================================================================
// 1. STUDENT-ACCESSIBLE CLASS LEADERBOARD (P0.3 FIX)
// =========================================================================

export type RankEffectTier = 'top1' | 'top2' | 'top3' | 'top10' | null;

export interface ClassLeaderboardEntry {
  rank: number;
  user_id: string;
  username: string;
  full_name: string;
  avatar?: string | null;
  avatar_frame?: string | null;
  badge?: string | null;
  title?: string | null;
  avg_score: number;
  total_score: number;
  completed: number;
  total_assignments: number;
  rank_effect_tier?: RankEffectTier;
  is_me?: boolean;
}

export interface ClassLeaderboardResponse {
  class_id: string;
  class_name?: string;
  show_leaderboard: boolean;
  total_students: number;
  total_assignments: number;
  entries: ClassLeaderboardEntry[];
  my_rank?: number | null;
  my_entry?: ClassLeaderboardEntry | null;
}

function deriveRankEffectTier(rank: number): RankEffectTier {
  if (rank === 1) return 'top1';
  if (rank === 2) return 'top2';
  if (rank === 3) return 'top3';
  if (rank >= 4 && rank <= 10) return 'top10';
  return null;
}

function normalizeLeaderboardEntry(
  raw: Record<string, unknown>,
  idx: number,
  fallbackTotalAssignments: number
): ClassLeaderboardEntry {
  const rank =
    typeof raw.rank === 'number' && raw.rank > 0 ? Math.floor(raw.rank) : idx + 1;
  const studentObj =
    raw.student && typeof raw.student === 'object'
      ? (raw.student as Record<string, unknown>)
      : null;
  const userId = String(
    raw.user_id || raw.student_id || raw.id || studentObj?.id || ''
  );
  const username = String(raw.username || studentObj?.username || '');
  const fullName = String(
    raw.full_name || raw.display_name || studentObj?.full_name || username || 'Học sinh'
  );
  const avgRaw =
    typeof raw.avg_score === 'number'
      ? raw.avg_score
      : typeof raw.average_score === 'number'
      ? raw.average_score
      : typeof raw.score === 'number'
      ? raw.score
      : 0;
  const totalRaw =
    typeof raw.total_score === 'number' ? raw.total_score : avgRaw;
  const completed =
    typeof raw.completed === 'number'
      ? raw.completed
      : typeof raw.completed_count === 'number'
      ? raw.completed_count
      : typeof raw.submissions_count === 'number'
      ? raw.submissions_count
      : 0;
  const totalAssignments =
    typeof raw.total_assignments === 'number'
      ? raw.total_assignments
      : fallbackTotalAssignments;
  const tierRaw = raw.rank_effect_tier;
  const rankEffectTier: RankEffectTier =
    tierRaw === 'top1' || tierRaw === 'top2' || tierRaw === 'top3' || tierRaw === 'top10'
      ? tierRaw
      : deriveRankEffectTier(rank);

  return {
    rank,
    user_id: userId,
    username,
    full_name: fullName,
    avatar: typeof raw.avatar === 'string' ? raw.avatar : null,
    avatar_frame: typeof raw.avatar_frame === 'string' ? raw.avatar_frame : null,
    badge: typeof raw.badge === 'string' ? raw.badge : null,
    title: typeof raw.title === 'string' ? raw.title : null,
    avg_score: Number.isFinite(avgRaw) ? avgRaw : 0,
    total_score: Number.isFinite(totalRaw) ? totalRaw : 0,
    completed,
    total_assignments: totalAssignments,
    rank_effect_tier: rankEffectTier,
    is_me: Boolean(raw.is_me),
  };
}

export async function getClassLeaderboardV7(
  classId: string
): Promise<ClassLeaderboardResponse> {
  const res = await api.get<Record<string, unknown>>(
    `/api/classes/${encodeURIComponent(classId)}/leaderboard`
  );
  const rawList = Array.isArray(res.entries)
    ? res.entries
    : Array.isArray(res.items)
    ? res.items
    : Array.isArray(res.leaderboard)
    ? res.leaderboard
    : [];
  const totalAssignments =
    typeof res.total_assignments === 'number' ? res.total_assignments : 0;
  const entries = rawList
    .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
    .map((item, idx) => normalizeLeaderboardEntry(item, idx, totalAssignments));

  const myEntryRaw =
    res.my_entry && typeof res.my_entry === 'object'
      ? normalizeLeaderboardEntry(
          res.my_entry as Record<string, unknown>,
          typeof res.my_rank === 'number' && res.my_rank > 0 ? res.my_rank - 1 : entries.length,
          totalAssignments
        )
      : entries.find((e) => e.is_me) ?? null;

  return {
    class_id: String(res.class_id || classId),
    class_name: typeof res.class_name === 'string' ? res.class_name : undefined,
    show_leaderboard: res.show_leaderboard !== false,
    total_students:
      typeof res.total_students === 'number' ? res.total_students : entries.length,
    total_assignments: totalAssignments,
    entries,
    my_rank:
      typeof res.my_rank === 'number'
        ? res.my_rank
        : myEntryRaw
        ? myEntryRaw.rank
        : null,
    my_entry: myEntryRaw,
  };
}

// =========================================================================
// 2. CLASS / COMMUNITY FUND & CHAT ROOM SKINS
// =========================================================================

export type FundScope = 'class' | 'community';

export interface RoomSkinCatalogOption {
  id: string;
  name: string;
  description: string;
  cost_mlc: number;
  cost_mld: number;
  preview_gradient: string;
  accent_hex: string;
}

export interface FundLedgerEntry {
  id: string;
  actor_id?: string;
  actor_name: string;
  kind: 'contribute' | 'unlock_skin' | 'activate_buff' | string;
  amount_mlc: number;
  amount_mld: number;
  note: string;
  created_at: string;
}

export interface GroupFundBuffState {
  active: boolean;
  label: string;
  bonus_pct: number;
  expires_at?: string | null;
  expires_at_ms?: number | null;
  activated_by?: string | null;
}

export interface GroupFundResponse {
  scope: FundScope;
  target_id: string;
  balance_mlc: number;
  balance_mld: number;
  active_skin_id: string;
  unlocked_skin_ids: string[];
  active_buff?: GroupFundBuffState | null;
  buff_cost_mlc: number;
  buff_cost_mld: number;
  ledger: FundLedgerEntry[];
  available_skins: RoomSkinCatalogOption[];
}

export const DEFAULT_CLASS_ROOM_SKINS: RoomSkinCatalogOption[] = [
  {
    id: 'skin_classic_paper',
    name: 'Giấy Học Đường Cổ Điển',
    description: 'Giao diện phòng chat lớp học tinh gọn, dễ đọc.',
    cost_mlc: 0,
    cost_mld: 0,
    preview_gradient: 'linear-gradient(135deg, #334155, #475569)',
    accent_hex: '#475569',
  },
  {
    id: 'skin_aurora_library',
    name: 'Thư Viện Cực Quang',
    description: 'Hiệu ứng bầu trời cực quang xanh lục bảo dịu mắt cho cả lớp.',
    cost_mlc: 1200,
    cost_mld: 5,
    preview_gradient: 'linear-gradient(135deg, #064E3B, #059669, #22D3EE)',
    accent_hex: '#10B981',
  },
  {
    id: 'skin_cyber_academy',
    name: 'Học Viện Ánh Sao',
    description: 'Nền vũ trụ chòm sao lấp lánh kết hợp viền phát sáng cho phòng chat.',
    cost_mlc: 2400,
    cost_mld: 12,
    preview_gradient: 'linear-gradient(135deg, #1E1B4B, #4F46E5, #A855F7)',
    accent_hex: '#6366F1',
  },
  {
    id: 'skin_golden_hall',
    name: 'Đại Sảnh Hoàng Kim',
    description: 'Phòng chat danh giá ánh vàng hổ phách dành cho tập thể xuất sắc.',
    cost_mlc: 4000,
    cost_mld: 25,
    preview_gradient: 'linear-gradient(135deg, #78350F, #D97706, #FBBF24)',
    accent_hex: '#F59E0B',
  },
];

export async function getGroupFund(
  scope: FundScope,
  targetId: string
): Promise<GroupFundResponse> {
  const res = await api.get<Record<string, unknown>>(
    `/api/funds/${scope}/${encodeURIComponent(targetId)}`
  );
  const rawLedger = Array.isArray(res.ledger)
    ? res.ledger
    : Array.isArray(res.transactions)
    ? res.transactions
    : [];
  const rawSkins = Array.isArray(res.available_skins)
    ? (res.available_skins as RoomSkinCatalogOption[])
    : DEFAULT_CLASS_ROOM_SKINS;
  const unlocked = Array.isArray(res.unlocked_skin_ids)
    ? (res.unlocked_skin_ids as string[])
    : Array.isArray(res.unlocked_skins)
    ? (res.unlocked_skins as string[])
    : ['skin_classic_paper'];

  const buffRaw =
    res.active_buff && typeof res.active_buff === 'object'
      ? (res.active_buff as Record<string, unknown>)
      : null;

  return {
    scope,
    target_id: String(res.target_id || targetId),
    balance_mlc: Number(res.balance_mlc ?? res.mlc_balance ?? 0) || 0,
    balance_mld: Number(res.balance_mld ?? res.mld_balance ?? 0) || 0,
    active_skin_id: String(res.active_skin_id || res.chat_skin_id || 'skin_classic_paper'),
    unlocked_skin_ids: unlocked.length > 0 ? unlocked : ['skin_classic_paper'],
    active_buff: buffRaw
      ? {
          active: Boolean(buffRaw.active ?? true),
          label: String(buffRaw.label || '+20% Thưởng Học Tập Toàn Lớp'),
          bonus_pct: Number(buffRaw.bonus_pct ?? 20) || 20,
          expires_at: typeof buffRaw.expires_at === 'string' ? buffRaw.expires_at : null,
          expires_at_ms:
            typeof buffRaw.expires_at_ms === 'number' ? buffRaw.expires_at_ms : null,
          activated_by:
            typeof buffRaw.activated_by === 'string' ? buffRaw.activated_by : null,
        }
      : null,
    buff_cost_mlc: Number(res.buff_cost_mlc ?? 800) || 800,
    buff_cost_mld: Number(res.buff_cost_mld ?? 4) || 4,
    ledger: rawLedger
      .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
      .map((row, idx) => ({
        id: String(row.id || `ledger_${idx}`),
        actor_id: typeof row.actor_id === 'string' ? row.actor_id : undefined,
        actor_name: String(row.actor_name || row.user_name || 'Thành viên'),
        kind: String(row.kind || row.action || 'contribute'),
        amount_mlc: Number(row.amount_mlc ?? row.mlc ?? 0) || 0,
        amount_mld: Number(row.amount_mld ?? row.mld ?? 0) || 0,
        note: String(row.note || row.description || ''),
        created_at: String(row.created_at || new Date().toISOString()),
      })),
    available_skins: rawSkins.length > 0 ? rawSkins : DEFAULT_CLASS_ROOM_SKINS,
  };
}

export async function contributeGroupFund(
  scope: FundScope,
  targetId: string,
  payload: { amount_mlc: number; amount_mld: number; note?: string }
): Promise<{ ok: boolean; fund?: GroupFundResponse; wallet?: UserWallet }> {
  return api.post<{ ok: boolean; fund?: GroupFundResponse; wallet?: UserWallet }>(
    `/api/funds/${scope}/${encodeURIComponent(targetId)}/contribute`,
    payload
  );
}

export async function unlockGroupRoomSkin(
  scope: FundScope,
  targetId: string,
  skinId: string
): Promise<{ ok: boolean; fund?: GroupFundResponse }> {
  return api.post<{ ok: boolean; fund?: GroupFundResponse }>(
    `/api/funds/${scope}/${encodeURIComponent(targetId)}/unlock-skin`,
    { skin_id: skinId }
  );
}

export async function activateGroupFundBuff(
  scope: FundScope,
  targetId: string,
  payload?: { buff_id?: string; duration_hours?: number }
): Promise<{ ok: boolean; fund?: GroupFundResponse }> {
  return api.post<{ ok: boolean; fund?: GroupFundResponse }>(
    `/api/funds/${scope}/${encodeURIComponent(targetId)}/activate-buff`,
    payload || { buff_id: 'class_boost_20', duration_hours: 24 }
  );
}

// =========================================================================
// 3. TEACHER BADGE STUDIO & MULTI-TIER EXAM REWARDS (PHASE 5.2)
// =========================================================================

export type TeacherBadgeShape = 'shield' | 'star' | 'hexagon' | 'crown' | 'medal';
export type TeacherBadgeBorderStyle = 'solid' | 'glow' | 'shimmer' | 'rainbow' | 'pulse';

export interface TeacherCustomBadge {
  id: string;
  name: string;
  description: string;
  shape: TeacherBadgeShape;
  icon: string;
  gradient_from: string;
  gradient_to: string;
  border_style: TeacherBadgeBorderStyle;
  created_by?: string;
  created_at?: string;
}

export interface CreateTeacherBadgePayload {
  name: string;
  description: string;
  shape: TeacherBadgeShape;
  icon: string;
  gradient_from: string;
  gradient_to: string;
  border_style: TeacherBadgeBorderStyle;
}

export type ExamRewardTierMode = 'exact_rank' | 'rank_range' | 'score_threshold';

export interface ExamRewardTierRule {
  id: string;
  mode: ExamRewardTierMode;
  rank_from?: number;
  rank_to?: number;
  min_score?: number; // 0..10 scale
  max_winners?: number; // applies to score_threshold
  mlc: number;
  mld: number;
  item_ids: string[];
  custom_badge_id?: string | null;
  label?: string;
}

export interface ExamBountyPoolV7 extends ExamBountyPoolV6 {
  reward_tiers?: ExamRewardTierRule[];
  attached_badge_ids?: string[];
}

export function calculateTierRuleMaxSlots(rule: ExamRewardTierRule): number {
  if (rule.mode === 'exact_rank') return 1;
  if (rule.mode === 'rank_range') {
    const from = Math.max(1, Math.floor(Number(rule.rank_from || 1)));
    const to = Math.max(from, Math.floor(Number(rule.rank_to || from)));
    return to - from + 1;
  }
  return Math.max(1, Math.floor(Number(rule.max_winners || 1)));
}

export function calculateRewardTiersEscrowTotals(rules: ExamRewardTierRule[]): {
  totalMlc: number;
  totalMld: number;
  totalSlots: number;
} {
  let totalMlc = 0;
  let totalMld = 0;
  let totalSlots = 0;
  for (const r of rules) {
    const slots = calculateTierRuleMaxSlots(r);
    totalSlots += slots;
    totalMlc += Math.max(0, Math.floor(Number(r.mlc || 0))) * slots;
    totalMld += Math.max(0, Math.floor(Number(r.mld || 0))) * slots;
  }
  return { totalMlc, totalMld, totalSlots };
}

export async function listTeacherBadges(): Promise<TeacherCustomBadge[]> {
  const res = await api.get<{ items?: TeacherCustomBadge[]; badges?: TeacherCustomBadge[] }>(
    '/api/teacher/badges'
  );
  if (Array.isArray(res)) return res as unknown as TeacherCustomBadge[];
  return Array.isArray(res?.items)
    ? res.items
    : Array.isArray(res?.badges)
    ? res.badges
    : [];
}

export async function createTeacherBadge(
  payload: CreateTeacherBadgePayload
): Promise<{ ok: boolean; badge: TeacherCustomBadge }> {
  const res = await api.post<Record<string, unknown>>('/api/teacher/badges', payload);
  const badge = (res.badge || res.item || res) as TeacherCustomBadge;
  return { ok: true, badge };
}

export async function deleteTeacherBadge(badgeId: string): Promise<{ ok: boolean }> {
  return api.delete<{ ok: boolean }>(
    `/api/teacher/badges/${encodeURIComponent(badgeId)}`
  );
}

// =========================================================================
// 4. EVENTS CENTER & INTERACTIVE LEARNING MINIGAMES (PHASE 5.1)
// =========================================================================

export interface SpeedBlitzQuestionItem {
  id: string;
  subject: string;
  prompt: string;
  options: string[];
  correct_index: number;
}

export interface SpeedBlitzHubState {
  daily_attempts_used: number;
  daily_attempts_max: number;
  best_score: number;
  best_combo: number;
  reward_per_correct_mlc: number;
  questions?: SpeedBlitzQuestionItem[];
}

export interface SpeedBlitzSubmitResponse {
  ok: boolean;
  score: number;
  combo_multiplier: number;
  awarded_mlc: number;
  awarded_mld: number;
  daily_attempts_left?: number;
  message?: string;
  wallet?: UserWallet;
}

export interface BossRaidAttackerRow {
  rank: number;
  user_id: string;
  display_name: string;
  username?: string;
  damage: number;
  attacks: number;
}

export interface BossRaidState {
  boss_id: string;
  boss_name: string;
  boss_title: string;
  subject: string;
  hp_current: number;
  hp_max: number;
  status: 'active' | 'defeated' | string;
  total_participants: number;
  my_damage: number;
  my_attacks_today: number;
  max_attacks_today: number;
  reward_chest_name: string;
  reward_mlc: number;
  reward_mld: number;
  ends_at?: string | null;
  top_attackers: BossRaidAttackerRow[];
}

export interface BossRaidAttackResponse {
  ok: boolean;
  damage_dealt: number;
  critical: boolean;
  awarded_mlc: number;
  awarded_mld: number;
  chest_dropped?: string | null;
  boss: BossRaidState;
  message?: string;
  wallet?: UserWallet;
}

export interface StreakSurvivalMilestone {
  day: number;
  label: string;
  reward_mlc: number;
  reward_mld: number;
  reward_item_label?: string | null;
  claimed: boolean;
  unlocked: boolean;
}

export interface StreakSurvivalState {
  current_day: number;
  max_days: number;
  checked_in_today: boolean;
  next_reset_at?: string | null;
  milestones: StreakSurvivalMilestone[];
}

export interface StreakSurvivalCheckinResponse {
  ok: boolean;
  current_day: number;
  awarded_mlc: number;
  awarded_mld: number;
  awarded_item_label?: string | null;
  streak_survival?: StreakSurvivalState;
  message?: string;
  wallet?: UserWallet;
}

export interface EventsHubV7Response {
  server_now_ms?: number;
  speed_blitz: SpeedBlitzHubState;
  boss_raid: BossRaidState;
  streak_survival: StreakSurvivalState;
}

export async function getEventsHubV7(): Promise<EventsHubV7Response> {
  return api.get<EventsHubV7Response>('/api/events/hub');
}

export async function submitSpeedBlitzResult(payload: {
  correct_count: number;
  total_questions: number;
  max_combo: number;
  duration_ms: number;
  subject?: string;
}): Promise<SpeedBlitzSubmitResponse> {
  return api.post<SpeedBlitzSubmitResponse>(
    '/api/events/minigames/speed-blitz/submit',
    payload
  );
}

export async function getBossRaidState(): Promise<BossRaidState> {
  const res = await api.get<Record<string, unknown>>('/api/events/boss-raid');
  return ((res.boss || res.boss_raid || res) as unknown) as BossRaidState;
}

export async function attackBossRaid(payload: {
  damage_source: 'quiz' | 'exam' | 'quick_strike';
  correct_count?: number;
  exam_id?: string;
  score?: number;
}): Promise<BossRaidAttackResponse> {
  return api.post<BossRaidAttackResponse>('/api/events/boss-raid/attack', payload);
}

export async function checkinStreakSurvival(): Promise<StreakSurvivalCheckinResponse> {
  return api.post<StreakSurvivalCheckinResponse>('/api/events/streak-survival/checkin', {});
}

// =========================================================================
// 5. REAL-TIME PRESENCE HEARTBEAT (MEMBERS + GUESTS)
// =========================================================================

const GUEST_SID_STORAGE_KEY = 'metalearn_guest_sid_v7';
const SESSION_STARTED_KEY = 'metalearn_presence_started_ms_v7';

export function getOrCreateGuestSid(): string {
  if (typeof window === 'undefined') return 'guest_ssr';
  try {
    const existing = window.localStorage.getItem(GUEST_SID_STORAGE_KEY);
    if (existing && existing.length >= 8) return existing;
    const rand =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    const next = `g_${rand}`;
    window.localStorage.setItem(GUEST_SID_STORAGE_KEY, next);
    return next;
  } catch {
    return `g_${Date.now().toString(36)}`;
  }
}

export function getPresenceSessionStartedMs(): number {
  if (typeof window === 'undefined') return Date.now();
  try {
    const raw = window.sessionStorage.getItem(SESSION_STARTED_KEY);
    const parsed = raw ? Number(raw) : NaN;
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
    const now = Date.now();
    window.sessionStorage.setItem(SESSION_STARTED_KEY, String(now));
    return now;
  } catch {
    return Date.now();
  }
}

export interface PresenceHeartbeatPayload {
  guest_sid?: string;
  page: string;
  page_label: string;
  activity_label: string;
  detail?: string;
  started_at_ms: number;
}

export async function sendPresenceHeartbeat(
  payload: PresenceHeartbeatPayload
): Promise<void> {
  if (typeof fetch === 'undefined') return;
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const body = token
    ? payload
    : { ...payload, guest_sid: payload.guest_sid || getOrCreateGuestSid() };

  try {
    await fetch('/api/presence/heartbeat', {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      keepalive: true,
    });
  } catch {
    // Non-blocking background telemetry; ignore offline transient failures
  }
}

// =========================================================================
// 6. ADMIN REAL-TIME ONLINE INSPECTOR & ROOM MODERATION (PHASE 6.1)
// =========================================================================

export interface OnlineSessionEntry {
  session_id: string;
  user_id?: string | null;
  display_name: string;
  username?: string | null;
  role: string;
  kind: 'member' | 'guest';
  page: string;
  page_label: string;
  activity_label: string;
  detail?: string | null;
  started_at_ms: number;
  last_seen_ms: number;
  online_seconds: number;
}

export interface AdminOnlineInspectorResponse {
  total_online: number;
  members_count: number;
  guests_count: number;
  sessions: OnlineSessionEntry[];
  server_now_ms: number;
}

export async function getAdminOnlineInspector(): Promise<AdminOnlineInspectorResponse> {
  const res = await api.get<Record<string, unknown>>('/api/admin/v3/online-inspector');
  const nowMs =
    typeof res.server_now_ms === 'number' && res.server_now_ms > 0
      ? res.server_now_ms
      : Date.now();
  const rawSessions = Array.isArray(res.sessions)
    ? res.sessions
    : Array.isArray(res.items)
    ? res.items
    : [];

  const sessions: OnlineSessionEntry[] = rawSessions
    .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
    .map((s, idx) => {
      const kind: 'member' | 'guest' =
        s.kind === 'guest' || s.is_guest === true || !s.user_id ? 'guest' : 'member';
      const startedMs =
        typeof s.started_at_ms === 'number' && s.started_at_ms > 0
          ? s.started_at_ms
          : nowMs;
      const lastSeenMs =
        typeof s.last_seen_ms === 'number' && s.last_seen_ms > 0
          ? s.last_seen_ms
          : nowMs;
      const onlineSeconds =
        typeof s.online_seconds === 'number' && s.online_seconds >= 0
          ? Math.floor(s.online_seconds)
          : Math.max(0, Math.floor((nowMs - startedMs) / 1000));
      return {
        session_id: String(s.session_id || s.guest_sid || s.user_id || `sess_${idx}`),
        user_id: typeof s.user_id === 'string' ? s.user_id : null,
        display_name: String(
          s.display_name ||
            s.full_name ||
            s.username ||
            (kind === 'guest' ? `Khách #${String(s.session_id || idx).slice(-4)}` : 'Thành viên')
        ),
        username: typeof s.username === 'string' ? s.username : null,
        role: String(s.role || (kind === 'guest' ? 'GUEST' : 'STUDENT')),
        kind,
        page: String(s.page || '/'),
        page_label: String(s.page_label || s.page || 'Trang chủ'),
        activity_label: String(s.activity_label || 'Đang trực tuyến'),
        detail: typeof s.detail === 'string' ? s.detail : null,
        started_at_ms: startedMs,
        last_seen_ms: lastSeenMs,
        online_seconds: onlineSeconds,
      };
    });

  const membersCount =
    typeof res.members_count === 'number'
      ? res.members_count
      : sessions.filter((s) => s.kind === 'member').length;
  const guestsCount =
    typeof res.guests_count === 'number'
      ? res.guests_count
      : sessions.filter((s) => s.kind === 'guest').length;
  const totalOnline =
    typeof res.total_online === 'number'
      ? res.total_online
      : membersCount + guestsCount;

  return {
    total_online: totalOnline,
    members_count: membersCount,
    guests_count: guestsCount,
    sessions,
    server_now_ms: nowMs,
  };
}

export type ModerationRoomScope = 'private' | 'class' | 'community';
export type ModerationRoomAction = 'lock' | 'unlock' | 'ban' | 'delete';

export interface AdminModeratedRoom {
  id: string;
  scope: ModerationRoomScope;
  name: string;
  owner_name: string;
  owner_id?: string | null;
  members_count: number;
  messages_count: number;
  status: 'active' | 'locked' | 'banned' | 'deleted' | string;
  last_activity_at?: string | null;
  created_at?: string | null;
  moderation_reason?: string | null;
}

export async function listAdminModerationRooms(params?: {
  scope?: 'all' | ModerationRoomScope;
  q?: string;
}): Promise<{ items: AdminModeratedRoom[]; total: number }> {
  const qs = new URLSearchParams();
  if (params?.scope && params.scope !== 'all') qs.set('scope', params.scope);
  if (params?.q?.trim()) qs.set('q', params.q.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await api.get<Record<string, unknown>>(
    `/api/admin/v3/moderation/rooms${suffix}`
  );
  const rawList = Array.isArray(res.items)
    ? res.items
    : Array.isArray(res.rooms)
    ? res.rooms
    : [];
  const items: AdminModeratedRoom[] = rawList
    .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
    .map((r, idx) => {
      const scopeRaw = String(r.scope || r.kind || 'private');
      const scope: ModerationRoomScope =
        scopeRaw === 'class' || scopeRaw === 'community' ? scopeRaw : 'private';
      return {
        id: String(r.id || `room_${idx}`),
        scope,
        name: String(r.name || r.title || 'Phòng không tên'),
        owner_name: String(r.owner_name || r.creator_name || 'Chưa rõ'),
        owner_id: typeof r.owner_id === 'string' ? r.owner_id : null,
        members_count: Number(r.members_count ?? r.member_count ?? 0) || 0,
        messages_count: Number(r.messages_count ?? r.message_count ?? 0) || 0,
        status: String(r.status || (r.is_banned ? 'banned' : r.is_locked ? 'locked' : 'active')),
        last_activity_at:
          typeof r.last_activity_at === 'string' ? r.last_activity_at : null,
        created_at: typeof r.created_at === 'string' ? r.created_at : null,
        moderation_reason:
          typeof r.moderation_reason === 'string' ? r.moderation_reason : null,
      };
    });
  return {
    items,
    total: typeof res.total === 'number' ? res.total : items.length,
  };
}

export async function performAdminRoomModerationAction(
  scope: ModerationRoomScope,
  roomId: string,
  payload: { action: ModerationRoomAction; reason: string }
): Promise<{ ok: boolean; message?: string; audit_log_id?: string }> {
  return api.post<{ ok: boolean; message?: string; audit_log_id?: string }>(
    `/api/admin/v3/moderation/rooms/${encodeURIComponent(scope)}/${encodeURIComponent(roomId)}/action`,
    payload
  );
}
