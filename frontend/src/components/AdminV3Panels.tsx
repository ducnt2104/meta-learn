import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Ban,
  BarChart3,
  BellRing,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  Cpu,
  Database,
  Eye,
  EyeOff,
  Flame,
  Gauge,
  Gem,
  Globe,
  History,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Megaphone,
  MessageSquareOff,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Save,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Unlock,
  UserCheck,
  UserRound,
  Users,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import {
  broadcastMaintenanceWarning,
  createAdminBroadcast,
  createAdminShopItem,
  deleteAdminBroadcast,
  deleteAdminShopItem,
  getAdminBroadcasts,
  getAdminContentModeration,
  getAdminUserSnapshots,
  getAdminUserWalletLedger,
  getModerationFilterConfig,
  getModerationReports,
  listAdminShopItems,
  modBulkDeleteChatMessages,
  modDeleteChatMessage,
  modMuteUser,
  modRoomAction,
  patchAdminContentModeration,
  resolveModerationReport,
  restoreAdminUserSnapshot,
  revokeAdminUserSessions,
  setMaintenanceMode,
  updateAdminShopItem,
  updateModerationFilterConfig,
} from '@/lib/api';
import {
  connectAdminTelemetryWs,
  createAdminEvent,
  deleteAdminEvent,
  flushAdminCacheV8,
  getAdminEconomyHealth,
  getAdminTelemetryV6,
  listAdminEvents,
  runAdminEconomyRebaseV9,
  triggerAdminCleanupBase64,
  updateAdminEvent,
  type AdminCacheNamespaceV8,
  type AdminTelemetryV6Snapshot,
  type LiveAuditEntry,
  type ServerEventDoc,
  type ServerEventType,
} from '@/lib/apiV6Admin';
import type {
  AdminEconomyHealthV9,
  DualCurrencyDailyPoint,
  EconomyBreakdownItem,
  EconomyPolicyRecommendation,
  EconomyWindowDays,
  RebaseSimulationComparison,
} from '@/types/v9';
import {
  getAdminOnlineInspector,
  listAdminModerationRooms,
  performAdminRoomModerationAction,
  type AdminModeratedRoom,
  type AdminOnlineInspectorResponse,
  type ModerationRoomAction,
  type ModerationRoomScope,
  type OnlineSessionEntry,
} from '@/lib/apiV7TeacherAdmin';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useTheme } from '@/contexts/ThemeContext';
import { getWasmSync } from '@/lib/wasmRuntime';
import { formatCompactNumber, formatDateTime, formatExactNumber, roleLabel } from '@/lib/format';
import type {
  AdminShopItemRecord,
  MaintenanceScope,
  ProfileSnapshotItem,
  RewardLedgerEntry,
  SystemBroadcastItem,
  User,
  UserWallet,
} from '@/types';

// =========================================================================
// 1. MODERATION CENTER PANEL (Delete, Bulk Delete, Timed Mute, Reports, Filter)
// =========================================================================

export const AdminModerationPanel: React.FC<{ users: User[] }> = ({ users }) => {
  const toast = useToast();
  const [reports, setReports] = useState<
    Array<{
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
    }>
  >([]);
  const [loadingReports, setLoadingReports] = useState(true);
  const [reportFilter, setReportFilter] = useState<'open' | 'all'>('open');

  // Direct moderation controls
  const [muteUserId, setMuteUserId] = useState('');
  const [muteDuration, setMuteDuration] = useState<'15m' | '1h' | '24h' | '7d' | 'permanent' | 'unmute'>('15m');
  const [muteReason, setMuteReason] = useState('');

  const [singleMsgId, setSingleMsgId] = useState('');
  const [singleMsgReason, setSingleMsgReason] = useState('');

  const [bulkUserId, setBulkUserId] = useState('');
  const [bulkChannelId, setBulkChannelId] = useState('');
  const [bulkReason, setBulkReason] = useState('');

  const [roomId, setRoomId] = useState('');
  const [roomKind, setRoomKind] = useState<'chat_channel' | 'private_group'>('chat_channel');
  const [roomAction, setRoomAction] = useState<'lock' | 'unlock' | 'disband'>('lock');
  const [roomReason, setRoomReason] = useState('');

  const [bannedWordsRaw, setBannedWordsRaw] = useState('');
  const [blockSpamLinks, setBlockSpamLinks] = useState(true);
  const [savingFilter, setSavingFilter] = useState(false);

  const loadModeration = useCallback(async () => {
    setLoadingReports(true);
    try {
      const [repRes, cfgRes] = await Promise.all([
        getModerationReports(reportFilter === 'all' ? undefined : 'open'),
        getModerationFilterConfig().catch(() => null),
      ]);
      setReports(repRes.items || []);
      if (cfgRes) {
        setBannedWordsRaw((cfgRes.custom_banned_words || []).join(', '));
        setBlockSpamLinks(Boolean(cfgRes.block_spam_links));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được dữ liệu kiểm duyệt.');
    } finally {
      setLoadingReports(false);
    }
  }, [reportFilter, toast]);

  useEffect(() => {
    void loadModeration();
  }, [loadModeration]);

  const handleMute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!muteUserId || !muteReason.trim()) {
      toast.warning('Chọn người dùng và nhập lý do cấm chat.');
      return;
    }
    try {
      await modMuteUser({ user_id: muteUserId, duration: muteDuration, reason: muteReason.trim() });
      toast.success(muteDuration === 'unmute' ? 'Đã gỡ cấm chat.' : `Đã áp dụng cấm chat (${muteDuration}).`);
      setMuteReason('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể cập nhật cấm chat.');
    }
  };

  const handleDeleteSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleMsgId.trim()) return;
    try {
      await modDeleteChatMessage(singleMsgId.trim(), singleMsgReason.trim() || 'Vi phạm quy tắc');
      toast.success('Đã gỡ bỏ tin nhắn và đồng bộ tức thời.');
      setSingleMsgId('');
      setSingleMsgReason('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể gỡ tin nhắn.');
    }
  };

  const handleBulkDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkReason.trim() || (!bulkUserId && !bulkChannelId.trim())) {
      toast.warning('Chọn người dùng hoặc mã phòng và nhập lý do.');
      return;
    }
    try {
      const res = await modBulkDeleteChatMessages({
        user_id: bulkUserId || undefined,
        channel_id: bulkChannelId.trim() || undefined,
        reason: bulkReason.trim(),
      });
      toast.success(`Đã gỡ hàng loạt ${res.deleted_count} tin nhắn.`);
      setBulkReason('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi xóa hàng loạt.');
    }
  };

  const handleRoomAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomId.trim() || !roomReason.trim()) return;
    try {
      await modRoomAction(roomId.trim(), { kind: roomKind, action: roomAction, reason: roomReason.trim() });
      toast.success('Đã thực thi lệnh quản lý phòng/nhóm.');
      setRoomId('');
      setRoomReason('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không xử lý được phòng/nhóm.');
    }
  };

  const handleResolveReport = async (
    reportId: string,
    action: 'dismiss' | 'delete_message' | 'mute_15m' | 'mute_24h' | 'lock_room'
  ) => {
    try {
      await resolveModerationReport(reportId, { action });
      toast.success('Đã xử lý báo cáo vi phạm.');
      void loadModeration();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi xử lý báo cáo.');
    }
  };

  const handleSaveFilter = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingFilter(true);
    try {
      const words = bannedWordsRaw
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      await updateModerationFilterConfig({ custom_banned_words: words, block_spam_links: blockSpamLinks });
      toast.success('Đã lưu bộ lọc từ cấm & chống spam liên kết.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không lưu được cấu hình bộ lọc.');
    } finally {
      setSavingFilter(false);
    }
  };

  return (
    <div className="space-y-5 text-xs">
      {/* Reports Queue */}
      <section className="card space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-rose-500" />
            <h2 className="text-sm font-bold text-ink">Hàng đợi Báo cáo Vi phạm ({reports.length})</h2>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={reportFilter}
              onChange={(e) => setReportFilter(e.target.value as 'open' | 'all')}
              className="input h-8 text-xs"
            >
              <option value="open">Đang chờ xử lý</option>
              <option value="all">Tất cả báo cáo</option>
            </select>
            <button type="button" onClick={() => void loadModeration()} className="btn-secondary h-8 px-2.5 text-xs">
              <RefreshCw className={`h-3.5 w-3.5 ${loadingReports ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {reports.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line py-8 text-center text-ink-muted">
            Không có báo cáo vi phạm nào trong danh sách.
          </div>
        ) : (
          <div className="space-y-2">
            {reports.map((rep) => (
              <div key={rep.id} className="rounded-xl border border-line bg-surface-muted/35 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          rep.status === 'open'
                            ? 'bg-rose-500/15 text-rose-600'
                            : 'bg-emerald-500/15 text-emerald-600'
                        }`}
                      >
                        {rep.status === 'open' ? 'Chờ xử lý' : 'Đã xử lý'}
                      </span>
                      <span className="font-semibold text-ink">
                        Người bị báo cáo: {rep.sender_name || 'Chưa rõ'}
                      </span>
                      <span className="text-ink-muted">• Báo cáo bởi {rep.reporter_name}</span>
                      <span className="text-ink-muted">• {formatDateTime(rep.created_at)}</span>
                    </div>
                    {rep.message_preview && (
                      <p className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-ink">
                        “{rep.message_preview}”
                      </p>
                    )}
                    <p className="text-ink-secondary">Lý do: {rep.reason}</p>
                  </div>
                  {rep.status === 'open' && (
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleResolveReport(rep.id, 'delete_message')}
                        className="btn-secondary px-2 py-1 text-[11px]"
                      >
                        Gỡ tin
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleResolveReport(rep.id, 'mute_15m')}
                        className="btn-secondary px-2 py-1 text-[11px] text-amber-600"
                      >
                        Gỡ + Cấm 15p
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleResolveReport(rep.id, 'mute_24h')}
                        className="btn-secondary px-2 py-1 text-[11px] text-rose-600"
                      >
                        Gỡ + Cấm 24h
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleResolveReport(rep.id, 'dismiss')}
                        className="btn-ghost px-2 py-1 text-[11px]"
                      >
                        Bỏ qua
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Moderation Actions Grid */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Timed Mute */}
        <form onSubmit={handleMute} className="card space-y-3 p-4">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-ink">
            <VolumeX className="h-4 w-4 text-amber-500" />
            Cấm chat có thời hạn (Mute)
          </h3>
          <div className="grid gap-2 sm:grid-cols-2">
            <select
              value={muteUserId}
              onChange={(e) => setMuteUserId(e.target.value)}
              className="input text-xs"
              required
            >
              <option value="">Chọn tài khoản...</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name} (@{u.username})
                </option>
              ))}
            </select>
            <select
              value={muteDuration}
              onChange={(e) =>
                setMuteDuration(
                  e.target.value as '15m' | '1h' | '24h' | '7d' | 'permanent' | 'unmute'
                )
              }
              className="input text-xs"
            >
              <option value="15m">15 phút</option>
              <option value="1h">1 giờ</option>
              <option value="24h">24 giờ</option>
              <option value="7d">7 ngày</option>
              <option value="permanent">Vĩnh viễn</option>
              <option value="unmute">Gỡ cấm chat</option>
            </select>
          </div>
          <input
            className="input text-xs"
            placeholder="Lý do bắt buộc (ghi vào Nhật ký quản trị)..."
            value={muteReason}
            onChange={(e) => setMuteReason(e.target.value)}
            required
          />
          <button type="submit" className="btn-accent text-xs">
            Áp dụng chế tài chat
          </button>
        </form>

        {/* Delete Single / Bulk Messages */}
        <div className="card space-y-4 p-4">
          <form onSubmit={handleDeleteSingle} className="space-y-2">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-ink">
              <MessageSquareOff className="h-4 w-4 text-rose-500" />
              Gỡ tin nhắn đơn lẻ (kèm lý do)
            </h3>
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                className="input text-xs"
                placeholder="Mã tin nhắn cần gỡ..."
                value={singleMsgId}
                onChange={(e) => setSingleMsgId(e.target.value)}
              />
              <input
                className="input text-xs"
                placeholder="Lý do hiển thị..."
                value={singleMsgReason}
                onChange={(e) => setSingleMsgReason(e.target.value)}
              />
            </div>
            <button type="submit" className="btn-secondary text-xs text-rose-600">
              <Trash2 className="h-3.5 w-3.5" /> Gỡ tin nhắn
            </button>
          </form>

          <form onSubmit={handleBulkDelete} className="space-y-2 border-t border-line pt-3">
            <h4 className="font-bold text-ink">Xóa hàng loạt theo người dùng / phòng</h4>
            <div className="grid gap-2 sm:grid-cols-2">
              <select
                value={bulkUserId}
                onChange={(e) => setBulkUserId(e.target.value)}
                className="input text-xs"
              >
                <option value="">Tất cả người dùng</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name} (@{u.username})
                  </option>
                ))}
              </select>
              <input
                className="input text-xs"
                placeholder="Mã phòng chat (tùy chọn)..."
                value={bulkChannelId}
                onChange={(e) => setBulkChannelId(e.target.value)}
              />
            </div>
            <input
              className="input text-xs"
              placeholder="Lý do xóa hàng loạt..."
              value={bulkReason}
              onChange={(e) => setBulkReason(e.target.value)}
            />
            <button type="submit" className="btn-secondary text-xs text-rose-600">
              Xóa hàng loạt
            </button>
          </form>
        </div>

        {/* Lock/Disband Room */}
        <form onSubmit={handleRoomAction} className="card space-y-3 p-4">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-ink">
            <Lock className="h-4 w-4 text-indigo-500" />
            Khóa / Giải tán Phòng chat hoặc Nhóm kín
          </h3>
          <div className="grid gap-2 sm:grid-cols-3">
            <select
              value={roomKind}
              onChange={(e) => setRoomKind(e.target.value as 'chat_channel' | 'private_group')}
              className="input text-xs"
            >
              <option value="chat_channel">Phòng chat cộng đồng</option>
              <option value="private_group">Nhóm kín GV/HS</option>
            </select>
            <input
              className="input text-xs"
              placeholder="Mã phòng / nhóm..."
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              required
            />
            <select
              value={roomAction}
              onChange={(e) => setRoomAction(e.target.value as 'lock' | 'unlock' | 'disband')}
              className="input text-xs"
            >
              <option value="lock">Khóa phòng</option>
              <option value="unlock">Mở khóa phòng</option>
              <option value="disband">Giải tán vĩnh viễn</option>
            </select>
          </div>
          <input
            className="input text-xs"
            placeholder="Lý do xử lý..."
            value={roomReason}
            onChange={(e) => setRoomReason(e.target.value)}
            required
          />
          <button type="submit" className="btn-accent text-xs">
            Thực thi lệnh phòng
          </button>
        </form>

        {/* Profanity & Anti-Spam Link Filter */}
        <form onSubmit={handleSaveFilter} className="card space-y-3 p-4">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-ink">
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
            Bộ lọc từ cấm & Chống spam liên kết
          </h3>
          <textarea
            rows={3}
            className="input text-xs"
            placeholder="Nhập các từ cấm bổ sung, phân cách bằng dấu phẩy..."
            value={bannedWordsRaw}
            onChange={(e) => setBannedWordsRaw(e.target.value)}
          />
          <label className="flex items-center gap-2 text-xs text-ink-secondary">
            <input
              type="checkbox"
              checked={blockSpamLinks}
              onChange={(e) => setBlockSpamLinks(e.target.checked)}
              className="rounded border-line"
            />
            Tự động chặn liên kết ngoài lạ để chống spam lừa đảo
          </label>
          <button type="submit" disabled={savingFilter} className="btn-accent min-h-[44px] text-xs md:min-h-[36px]">
            {savingFilter ? 'Đang lưu...' : 'Lưu bộ lọc tự động'}
          </button>
        </form>
      </div>

      {/* Phase 6.1: Admin/SuperAdmin Chat Rooms, Class Chats & Communities Governance */}
      <AdminRoomGovernancePanel />
    </div>
  );
};

// =========================================================================
// 1B. ADMIN / SUPER_ADMIN ROOM & COMMUNITY MODERATION PANEL (PHASE 6.1)
// =========================================================================

const ROOM_SCOPE_LABELS: Record<ModerationRoomScope, string> = {
  private: 'Phòng chat riêng / Nhóm kín',
  class: 'Phòng chat Lớp học',
  community: 'Cộng đồng công khai',
};

export const AdminRoomGovernancePanel: React.FC = () => {
  const { user } = useAuth();
  const toast = useToast();
  const canModerateRooms = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';

  const [scopeFilter, setScopeFilter] = useState<'all' | ModerationRoomScope>('all');
  const [query, setQuery] = useState('');
  const [rooms, setRooms] = useState<AdminModeratedRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedRoomId, setExpandedRoomId] = useState<string | null>(null);
  const [actionTarget, setActionTarget] = useState<{
    room: AdminModeratedRoom;
    action: ModerationRoomAction;
  } | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadRooms = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listAdminModerationRooms({
        scope: scopeFilter,
        q: query,
      });
      setRooms(res.items);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Chưa thể tải danh sách phòng chat & cộng đồng.'
      );
    } finally {
      setLoading(false);
    }
  }, [scopeFilter, query, toast]);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms]);

  const executeRoomAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionTarget) return;
    if (actionReason.trim().length < 5) {
      toast.warning('Vui lòng nhập lý do kiểm duyệt tối thiểu 5 ký tự để ghi Nhật ký Bất biến.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await performAdminRoomModerationAction(
        actionTarget.room.scope,
        actionTarget.room.id,
        {
          action: actionTarget.action,
          reason: actionReason.trim(),
        }
      );
      toast.success(
        res.message ||
          `Đã thực hiện thao tác "${actionTarget.action}" đối với "${actionTarget.room.name}" và ghi Audit Log!`
      );
      setActionTarget(null);
      setActionReason('');
      await loadRooms();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể thực hiện thao tác kiểm duyệt phòng.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="card space-y-4 p-4 sm:p-5 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
            <ShieldAlert className="h-4 w-4 text-rose-500" />
            Quản lý Kiểm duyệt Phòng Chat & Cộng đồng ({rooms.length})
          </h3>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            Xem, khóa, cấm hoạt động hoặc xóa vĩnh viễn các phòng chat riêng, chat lớp và cộng đồng vi phạm (chỉ ADMIN / SUPER_ADMIN, mọi thao tác bắt buộc ghi lý do & lưu Nhật ký Bất biến).
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadRooms()}
          disabled={loading}
          className="btn-secondary min-h-[44px] px-3 text-xs md:min-h-[34px]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Tải lại
        </button>
      </div>

      {!canModerateRooms && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-amber-800 dark:text-amber-300">
          Tài khoản hiện tại chỉ có quyền xem danh sách. Chỉ Quản trị viên (ADMIN) và Quản trị cấp cao (SUPER_ADMIN) mới được phép khóa, cấm hoặc xóa vĩnh viễn phòng/cộng đồng.
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-ink-muted md:top-2.5" />
          <input
            className="input min-h-[44px] pl-9 text-xs md:min-h-[36px]"
            placeholder="Tìm theo tên phòng, lớp, cộng đồng hoặc chủ sở hữu..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          value={scopeFilter}
          onChange={(e) => setScopeFilter(e.target.value as 'all' | ModerationRoomScope)}
          className="input min-h-[44px] w-full text-xs sm:w-52 md:min-h-[36px]"
        >
          <option value="all">Tất cả loại phòng</option>
          <option value="private">Phòng chat riêng / Nhóm kín</option>
          <option value="class">Phòng chat Lớp học</option>
          <option value="community">Cộng đồng</option>
        </select>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-ink-muted">
          <Loader2 className="h-4 w-4 animate-spin" /> Đang tải danh sách phòng...
        </div>
      ) : rooms.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line py-8 text-center text-ink-muted">
          Không tìm thấy phòng chat hoặc cộng đồng nào phù hợp bộ lọc.
        </div>
      ) : (
        <>
          {/* Mobile Expandable Accordion Cards (< 768px) */}
          <div className="space-y-2.5 md:hidden">
            {rooms.map((r) => {
              const expanded = expandedRoomId === `${r.scope}:${r.id}`;
              const isLocked = r.status === 'locked';
              const isBanned = r.status === 'banned';
              return (
                <div
                  key={`${r.scope}:${r.id}`}
                  className="overflow-hidden rounded-xl border border-line bg-surface-muted/30"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedRoomId(expanded ? null : `${r.scope}:${r.id}`)
                    }
                    className="flex min-h-[52px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-ink">{r.name}</p>
                      <p className="truncate text-[11px] text-ink-muted">
                        {ROOM_SCOPE_LABELS[r.scope]} · {r.members_count} TV · {r.messages_count} tin
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={
                          isBanned
                            ? 'badge-danger'
                            : isLocked
                            ? 'badge-warning'
                            : 'badge-success'
                        }
                      >
                        {isBanned ? 'Đã cấm' : isLocked ? 'Đã khóa' : 'Hoạt động'}
                      </span>
                      {expanded ? (
                        <ChevronUp className="h-4 w-4 text-ink-muted" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-ink-muted" />
                      )}
                    </div>
                  </button>
                  {expanded && (
                    <div className="space-y-2.5 border-t border-line bg-surface px-3.5 py-3">
                      <p className="text-[11px] text-ink-secondary">
                        Chủ phòng: <strong className="text-ink">{r.owner_name}</strong>
                      </p>
                      {r.moderation_reason && (
                        <p className="rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                          Ghi chú kiểm duyệt: {r.moderation_reason}
                        </p>
                      )}
                      {canModerateRooms && (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setActionReason('');
                              setActionTarget({ room: r, action: isLocked ? 'unlock' : 'lock' });
                            }}
                            className="btn-secondary min-h-[44px] text-xs"
                          >
                            {isLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                            {isLocked ? 'Mở khóa' : 'Khóa phòng'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActionReason('');
                              setActionTarget({ room: r, action: 'ban' });
                            }}
                            className="btn-secondary min-h-[44px] text-xs text-amber-600"
                          >
                            <Ban className="h-3.5 w-3.5" /> Cấm phòng
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActionReason('');
                              setActionTarget({ room: r, action: 'delete' });
                            }}
                            className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Xóa vĩnh viễn
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop Table (>= 768px) */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-surface-muted/60 text-ink-muted">
                <tr>
                  <th className="px-3 py-2.5 font-medium">Tên phòng / Cộng đồng</th>
                  <th className="px-3 py-2.5 font-medium">Phân loại</th>
                  <th className="px-3 py-2.5 font-medium">Quản lý / Tạo bởi</th>
                  <th className="px-3 py-2.5 text-right font-medium">Thành viên / Tin</th>
                  <th className="px-3 py-2.5 font-medium">Trạng thái</th>
                  <th className="px-3 py-2.5 text-right font-medium">Thao tác kiểm duyệt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rooms.map((r) => {
                  const isLocked = r.status === 'locked';
                  const isBanned = r.status === 'banned';
                  return (
                    <tr key={`${r.scope}:${r.id}`} className="hover:bg-surface-muted/25">
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-ink">{r.name}</p>
                        {r.moderation_reason && (
                          <p className="text-[10px] text-amber-600 dark:text-amber-400">
                            Lý do gần nhất: {r.moderation_reason}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="badge-neutral">{ROOM_SCOPE_LABELS[r.scope]}</span>
                      </td>
                      <td className="px-3 py-2.5 text-ink-secondary">{r.owner_name}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-ink-secondary">
                        {r.members_count} TV · {r.messages_count} tin
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={
                            isBanned
                              ? 'badge-danger'
                              : isLocked
                              ? 'badge-warning'
                              : 'badge-success'
                          }
                        >
                          {isBanned ? 'Đã cấm' : isLocked ? 'Đã khóa' : 'Hoạt động'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {canModerateRooms ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setActionReason('');
                                setActionTarget({
                                  room: r,
                                  action: isLocked ? 'unlock' : 'lock',
                                });
                              }}
                              className="btn-secondary min-h-[30px] px-2 py-1 text-[11px]"
                            >
                              {isLocked ? 'Mở khóa' : 'Khóa'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActionReason('');
                                setActionTarget({ room: r, action: 'ban' });
                              }}
                              className="btn-secondary min-h-[30px] px-2 py-1 text-[11px] text-amber-600"
                            >
                              Cấm
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActionReason('');
                                setActionTarget({ room: r, action: 'delete' });
                              }}
                              className="btn-ghost min-h-[30px] px-2 py-1 text-[11px] text-rose-600"
                              title="Xóa vĩnh viễn phòng/cộng đồng"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-ink-muted">Chỉ xem</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Mandatory Reason + Audit Log Confirmation Modal / Bottom-Sheet */}
      {actionTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/65 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Xác nhận kiểm duyệt phòng"
          onClick={() => setActionTarget(null)}
        >
          <form
            onSubmit={executeRoomAction}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-t-3xl border border-line bg-surface p-5 shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-base font-bold text-ink">
                  {actionTarget.action === 'delete'
                    ? 'Xóa vĩnh viễn phòng / cộng đồng'
                    : actionTarget.action === 'ban'
                    ? 'Cấm hoạt động phòng / cộng đồng'
                    : actionTarget.action === 'lock'
                    ? 'Khóa phòng trò chuyện'
                    : 'Mở khóa phòng trò chuyện'}
                </h4>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Đối tượng: <strong className="text-ink">{actionTarget.room.name}</strong> (
                  {ROOM_SCOPE_LABELS[actionTarget.room.scope]})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActionTarget(null)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="label">Lý do kiểm duyệt (Bắt buộc ghi Nhật ký Bất biến) *</label>
              <textarea
                rows={3}
                required
                className="input text-xs"
                placeholder="Nhập rõ căn cứ vi phạm hoặc lý do xử lý..."
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActionTarget(null)}
                className="btn-secondary min-h-[44px] px-4 text-xs md:min-h-[38px]"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={`min-h-[44px] rounded-xl px-4 text-xs font-semibold text-white md:min-h-[38px] ${
                  actionTarget.action === 'delete' || actionTarget.action === 'ban'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-accent-600 hover:bg-accent-700'
                }`}
              >
                {submitting ? 'Đang thực thi...' : 'Xác nhận & Ghi Audit Log'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};

// =========================================================================
// 2. ECONOMY HEALTH DASHBOARD & SUPER ADMIN REBASE PANEL
// =========================================================================
// 2A. ADMIN INFRASTRUCTURE HUD (5 REALTIME TELEMETRY CARDS + BASE64 CLEANUP)
// =========================================================================

export const AdminInfrastructureHud: React.FC<{
  compact?: boolean;
  externalTelemetry?: AdminTelemetryV6Snapshot | null;
  onRefreshed?: (snap: AdminTelemetryV6Snapshot) => void;
}> = ({ compact = false, externalTelemetry, onRefreshed }) => {
  const toast = useToast();
  const [snap, setSnap] = useState<AdminTelemetryV6Snapshot | null>(externalTelemetry ?? null);
  const [loading, setLoading] = useState(!externalTelemetry);
  const [cleaningBase64, setCleaningBase64] = useState(false);

  useEffect(() => {
    if (externalTelemetry) {
      setSnap(externalTelemetry);
      setLoading(false);
    }
  }, [externalTelemetry]);

  const loadSelf = useCallback(async () => {
    try {
      const res = await getAdminTelemetryV6();
      setSnap(res);
      onRefreshed?.(res);
    } catch {
      // non-fatal; keep last snapshot
    } finally {
      setLoading(false);
    }
  }, [onRefreshed]);

  useEffect(() => {
    if (externalTelemetry) return;
    void loadSelf();
    const t = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void loadSelf();
    }, 10_000);
    return () => window.clearInterval(t);
  }, [externalTelemetry, loadSelf]);

  const handleCleanupBase64 = async () => {
    if (cleaningBase64) return;
    setCleaningBase64(true);
    try {
      const res = await triggerAdminCleanupBase64();
      toast.success(
        res.message ||
          `Đã dọn dẹp ${res.cleaned_count ?? 0} ảnh base64 cũ (giải phóng ${(res.freed_mb ?? 0).toFixed(2)} MB)!`
      );
      await loadSelf();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể dọn ảnh base64 lúc này.');
    } finally {
      setCleaningBase64(false);
    }
  };

  const rssMb = snap?.rss_mb ?? null;
  const memLimit =
    typeof snap?.memory_limit_mb === 'number' && snap.memory_limit_mb >= 512
      ? snap.memory_limit_mb
      : 512;
  const rssPct = rssMb !== null ? Math.min(100, Math.round((rssMb / memLimit) * 100)) : 0;
  const rssTargetPct = Math.min(100, Math.round((220 / memLimit) * 100));
  const rssTone =
    rssMb !== null && rssMb > 380
      ? 'bg-rose-500'
      : rssMb !== null && rssMb > 220
      ? 'bg-amber-500'
      : 'bg-emerald-500';

  const cacheHitRate = snap?.l1_cache_hit_rate_pct ?? null;
  const cacheUsedMb =
    snap?.l1_cache_bytes_used_mb ??
    (typeof snap?.cache?.bytes_used === 'number'
      ? Math.round((snap.cache.bytes_used / (1024 * 1024)) * 100) / 100
      : 0);
  const cacheCapMb =
    snap?.l1_cache_bytes_cap_mb ??
    (typeof snap?.cache?.bytes_cap === 'number' && snap.cache.bytes_cap > 0
      ? Math.round((snap.cache.bytes_cap / (1024 * 1024)) * 100) / 100
      : 56);

  const dbStorageMb = snap?.mongodb_storage_mb ?? null;
  const dbLimitMb = snap?.mongodb_limit_mb ?? 512;
  const dbPct =
    dbStorageMb !== null ? Math.min(100, Math.round((dbStorageMb / Math.max(1, dbLimitMb)) * 100)) : 0;
  const dbTone =
    dbStorageMb !== null && dbStorageMb > 400
      ? 'bg-rose-500'
      : dbStorageMb !== null && dbStorageMb > 250
      ? 'bg-amber-500'
      : 'bg-emerald-500';

  const onlineCcu = snap?.online_users ?? Math.max(snap?.ws_connections ?? 0, snap?.sse_connections ?? 0);
  const wsCcu = snap?.ws_connections ?? 0;
  const examCcu = snap?.active_exam_takers ?? 0;
  const pomoCcu = snap?.active_pomodoro_users ?? 0;

  const cloud = snap?.cloudinary;
  const cloudUsedMb = cloud?.used_mb ?? 0;
  const cloudLimitGb = cloud?.limit_gb ?? 25;
  const cloudMediaCount = cloud?.media_count ?? 0;
  const legacyBase64Count = cloud?.base64_legacy_count ?? 0;
  const legacyBase64Mb = cloud?.base64_legacy_mb ?? 0;

  return (
    <section className="card space-y-3 border-accent-500/25 bg-surface p-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-accent-600" />
          <h2 className="text-xs font-extrabold uppercase tracking-wide text-ink">
            Giám sát Hạ tầng Thời gian thực (Infrastructure HUD)
          </h2>
        </div>
        <div className="flex items-center gap-2">
          {legacyBase64Count > 0 && (
            <button
              type="button"
              disabled={cleaningBase64}
              onClick={() => void handleCleanupBase64()}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-amber-500/45 bg-amber-500/15 px-2.5 text-[11px] font-bold text-amber-700 hover:bg-amber-500/25 disabled:opacity-50 dark:text-amber-300"
            >
              {cleaningBase64 ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Trash2 className="h-3 w-3" />
              )}
              Dọn {legacyBase64Count} ảnh base64 cũ ({legacyBase64Mb.toFixed(1)} MB)
            </button>
          )}
          {!externalTelemetry && (
            <button
              type="button"
              onClick={() => void loadSelf()}
              className="btn-ghost h-7 px-2 text-[11px]"
              aria-label="Làm mới HUD hạ tầng"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      </div>

      <div className={`grid gap-2.5 ${compact ? 'grid-cols-2 lg:grid-cols-5' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-5'}`}>
        {/* 1. RAM Máy chủ */}
        <div className="rounded-xl border border-line bg-surface-muted/35 p-3">
          <div className="flex items-center justify-between gap-1 text-[11px] text-ink-muted">
            <span className="font-semibold text-ink">RAM Máy chủ</span>
            <span className="text-[10px] text-emerald-600 dark:text-emerald-400">&lt;220 MB</span>
          </div>
          <p className="mt-1 font-mono text-sm font-extrabold tabular-nums text-ink">
            {rssMb !== null ? rssMb.toFixed(1) : '—'} / {memLimit} MB
          </p>
          <div className="relative mt-2 h-2 w-full overflow-hidden rounded-full bg-surface-muted">
            <div className={`h-full rounded-full transition-all ${rssTone}`} style={{ width: `${Math.max(2, rssPct)}%` }} />
            <span
              aria-hidden="true"
              title="Ngưỡng mục tiêu 220 MB"
              style={{ left: `${rssTargetPct}%` }}
              className="absolute inset-y-0 w-0.5 bg-ink/70"
            />
          </div>
          <p className="mt-1 text-[10px] text-ink-muted">Sử dụng {rssPct}% · Mục tiêu &lt; 220 MB</p>
        </div>

        {/* 2. Tỷ lệ L1 Cache Hit */}
        <div className="rounded-xl border border-line bg-surface-muted/35 p-3">
          <div className="flex items-center justify-between gap-1 text-[11px] text-ink-muted">
            <span className="font-semibold text-ink">Tỷ lệ L1 Cache Hit</span>
            <Database className="h-3.5 w-3.5 text-amber-500" />
          </div>
          <p className="mt-1 font-mono text-sm font-extrabold tabular-nums text-ink">
            {cacheHitRate !== null ? `${cacheHitRate.toFixed(1)}%` : '—'}
          </p>
          <p className="mt-2 font-mono text-[10.5px] tabular-nums text-ink-secondary">
            {cacheUsedMb.toFixed(1)} / {cacheCapMb} MB
          </p>
          <p className="mt-0.5 text-[10px] text-ink-muted">Bộ đệm RAM siêu tốc</p>
        </div>

        {/* 3. Dung lượng Cơ sở dữ liệu */}
        <div className="rounded-xl border border-line bg-surface-muted/35 p-3">
          <div className="flex items-center justify-between gap-1 text-[11px] text-ink-muted">
            <span className="font-semibold text-ink">Dung lượng Cơ sở dữ liệu</span>
            <span className="text-[10px] text-emerald-600 dark:text-emerald-400">&lt;250 MB</span>
          </div>
          <p className="mt-1 font-mono text-sm font-extrabold tabular-nums text-ink">
            {dbStorageMb !== null ? dbStorageMb.toFixed(1) : '—'} / {dbLimitMb} MB
          </p>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-surface-muted">
            <div className={`h-full rounded-full transition-all ${dbTone}`} style={{ width: `${Math.max(2, dbPct)}%` }} />
          </div>
          <p className="mt-1 text-[10px] text-ink-muted">
            {typeof snap?.mongodb_data_mb === 'number'
              ? `Dữ liệu ${snap.mongodb_data_mb.toFixed(1)} MB · Index ${(snap.mongodb_index_mb ?? 0).toFixed(1)} MB`
              : 'Mục tiêu lưu trữ < 250 MB'}
          </p>
        </div>

        {/* 4. Người online / Kết nối CCU */}
        <div className="rounded-xl border border-line bg-surface-muted/35 p-3">
          <div className="flex items-center justify-between gap-1 text-[11px] text-ink-muted">
            <span className="font-semibold text-ink">Người online / CCU</span>
            <Radio className="h-3.5 w-3.5 text-emerald-500" />
          </div>
          <p className="mt-1 font-mono text-sm font-extrabold tabular-nums text-ink">
            {formatExactNumber(onlineCcu)}
          </p>
          <p className="mt-1.5 text-[10px] leading-snug text-ink-secondary">
            <strong className="font-mono text-ink">{wsCcu}</strong> trực tuyến ·{' '}
            <strong className="font-mono text-ink">{examCcu}</strong> đang thi ·{' '}
            <strong className="font-mono text-ink">{pomoCcu}</strong> tập trung
          </p>
        </div>

        {/* 5. Kho Media Đám mây */}
        <div className="rounded-xl border border-line bg-surface-muted/35 p-3">
          <div className="flex items-center justify-between gap-1 text-[11px] text-ink-muted">
            <span className="font-semibold text-ink">Kho Media Đám mây</span>
            <Globe className="h-3.5 w-3.5 text-sky-500" />
          </div>
          <p className="mt-1 font-mono text-sm font-extrabold tabular-nums text-ink">
            {cloudUsedMb.toFixed(1)} MB / {cloudLimitGb} GB
          </p>
          <p className="mt-1.5 text-[10px] text-ink-secondary">
            <strong className="font-mono text-ink">{formatExactNumber(cloudMediaCount)}</strong> tệp tối ưu CDN
          </p>
          <p className="mt-0.5 text-[10px] text-ink-muted">
            {cloud?.configured ? 'Cloudinary sẵn sàng' : 'Chế độ lưu trữ dự phòng'}
          </p>
        </div>
      </div>
    </section>
  );
};

// =========================================================================
// 2. DUAL-CURRENCY ECONOMY HEALTH, SYMLOG CHART & POLICY ADVISOR (v9.0)
// =========================================================================

type EconomyChartCurrencyMode = 'mlc' | 'mld' | 'dual';
type EconomyChartScaleMode = 'linear' | 'symlog';

const DualCurrencyBarChartSvg: React.FC<{
  series: DualCurrencyDailyPoint[];
  currencyMode: EconomyChartCurrencyMode;
  scaleMode: EconomyChartScaleMode;
  isDark: boolean;
}> = ({ series, currencyMode, scaleMode, isDark }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!series || series.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-line bg-surface-muted/20 text-xs text-ink-muted">
        Chưa có dữ liệu giao dịch trong khung thời gian này.
      </div>
    );
  }

  const transformVal = (v: number) => {
    const safe = Math.max(0, Number.isFinite(v) ? v : 0);
    return scaleMode === 'symlog' ? Math.log10(1 + safe) : safe;
  };

  const barsPerDay: Array<{ key: string; label: string; color: string; getVal: (p: DualCurrencyDailyPoint) => number }> =
    currencyMode === 'mlc'
      ? [
          { key: 'faucet_mlc', label: 'Tạo ra MLC', color: '#10B981', getVal: (p) => p.faucet_mlc },
          { key: 'sink_mlc', label: 'Tiêu hủy MLC', color: '#F43F5E', getVal: (p) => p.sink_mlc },
        ]
      : currencyMode === 'mld'
      ? [
          { key: 'faucet_mld', label: 'Tạo ra MLD', color: '#38BDF8', getVal: (p) => p.faucet_mld ?? p.mld_minted ?? 0 },
          { key: 'sink_mld', label: 'Tiêu hủy MLD', color: '#A855F7', getVal: (p) => p.sink_mld ?? 0 },
        ]
      : [
          { key: 'faucet_mlc', label: 'Tạo MLC', color: '#10B981', getVal: (p) => p.faucet_mlc },
          { key: 'sink_mlc', label: 'Tiêu MLC', color: '#F43F5E', getVal: (p) => p.sink_mlc },
          { key: 'faucet_mld', label: 'Tạo MLD', color: '#38BDF8', getVal: (p) => p.faucet_mld ?? p.mld_minted ?? 0 },
          { key: 'sink_mld', label: 'Tiêu MLD', color: '#A855F7', getVal: (p) => p.sink_mld ?? 0 },
        ];

  const maxRaw = Math.max(
    1,
    ...series.flatMap((pt) => barsPerDay.map((b) => Math.max(0, b.getVal(pt))))
  );
  const maxScaled = Math.max(1e-6, transformVal(maxRaw));

  // Outlier spike detection (flag days > 3.5x median or explicit server flag)
  const mlcMagnitudes = series.map((p) => Math.max(p.faucet_mlc, p.sink_mlc)).sort((a, b) => a - b);
  const medianMlcDay = mlcMagnitudes[Math.floor(mlcMagnitudes.length / 2)] || 0;
  const mldMagnitudes = series
    .map((p) => Math.max(p.faucet_mld ?? p.mld_minted ?? 0, p.sink_mld ?? 0))
    .sort((a, b) => a - b);
  const medianMldDay = mldMagnitudes[Math.floor(mldMagnitudes.length / 2)] || 0;

  const isSpikePoint = (pt: DualCurrencyDailyPoint) => {
    if (currencyMode !== 'mld' && (pt.is_outlier_mlc || (medianMlcDay > 0 && Math.max(pt.faucet_mlc, pt.sink_mlc) > medianMlcDay * 4))) {
      return true;
    }
    if (currencyMode !== 'mlc' && (pt.is_outlier_mld || (medianMldDay > 0 && Math.max(pt.faucet_mld ?? pt.mld_minted ?? 0, pt.sink_mld ?? 0) > medianMldDay * 4))) {
      return true;
    }
    return false;
  };

  const W = 760;
  const H = 264;
  const padL = 56;
  const padR = 16;
  const padT = 26;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const groupW = plotW / series.length;
  const barGap = 2;
  const innerGroupW = Math.max(10, groupW * 0.78);
  const singleBarW = Math.max(3, (innerGroupW - barGap * (barsPerDay.length - 1)) / barsPerDay.length);

  const gridTicks = [0, 0.25, 0.5, 0.75, 1];
  const gridStroke = isDark ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.10)';
  const axisText = isDark ? '#94A3B8' : '#475569';
  const hoveredPoint = hoveredIdx !== null ? series[hoveredIdx] : null;

  return (
    <div className="relative space-y-2">
      {/* Legend + Hover Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-3">
          {barsPerDay.map((b) => (
            <span key={b.key} className="inline-flex items-center gap-1.5 font-semibold text-ink-secondary">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: b.color }} />
              {b.label}
            </span>
          ))}
        </div>
        {hoveredPoint && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface-muted/80 px-2.5 py-1 font-mono text-[10.5px] tabular-nums">
            <strong className="text-ink">{hoveredPoint.date}</strong>
            <span className="text-emerald-600 dark:text-emerald-400">
              +{formatCompactNumber(hoveredPoint.faucet_mlc)} MLC
            </span>
            <span className="text-rose-600 dark:text-rose-400">
              -{formatCompactNumber(hoveredPoint.sink_mlc)} MLC
            </span>
            <span className="text-sky-600 dark:text-cyan-400">
              +{formatCompactNumber(hoveredPoint.faucet_mld ?? hoveredPoint.mld_minted ?? 0)} MLD
            </span>
            <span className="text-fuchsia-600 dark:text-fuchsia-400">
              -{formatCompactNumber(hoveredPoint.sink_mld ?? 0)} MLD
            </span>
          </div>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-64 w-full min-w-[560px] select-none"
          role="img"
          aria-label="Biểu đồ Faucet vs Sink Song tiền tệ"
        >
          {/* Horizontal gridlines + Y-axis labels */}
          {gridTicks.map((t, i) => {
            const y = padT + plotH * (1 - t);
            const scaledVal = maxScaled * t;
            const labelVal = scaleMode === 'symlog' ? Math.max(0, Math.pow(10, scaledVal) - 1) : scaledVal;
            return (
              <g key={i}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} stroke={gridStroke} strokeDasharray="3 3" />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fill={axisText}
                  fontSize="10"
                  fontFamily="ui-monospace, SFMono-Regular, monospace"
                >
                  {formatCompactNumber(Math.round(labelVal))}
                </text>
              </g>
            );
          })}

          {/* Grouped Day Columns */}
          {series.map((pt, idx) => {
            const gx = padL + idx * groupW + (groupW - innerGroupW) / 2;
            const isHovered = hoveredIdx === idx;
            const spike = isSpikePoint(pt);
            let tallestY = padT + plotH;

            const rects = barsPerDay.map((b, bIdx) => {
              const raw = Math.max(0, b.getVal(pt));
              const hRatio = raw > 0 ? Math.max(0.02, transformVal(raw) / maxScaled) : 0;
              const barH = hRatio * plotH;
              const bx = gx + bIdx * (singleBarW + barGap);
              const by = padT + plotH - barH;
              if (by < tallestY) tallestY = by;
              return (
                <rect
                  key={b.key}
                  x={bx}
                  y={by}
                  width={singleBarW}
                  height={barH}
                  rx={2}
                  fill={b.color}
                  fillOpacity={hoveredIdx === null || isHovered ? 0.92 : 0.45}
                />
              );
            });

            const showDateTick =
              series.length <= 14 || idx === 0 || idx === series.length - 1 || idx % 3 === 0;
            const shortDate = pt.date.length >= 10 ? pt.date.slice(5) : pt.date;

            return (
              <g
                key={pt.date}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={padL + idx * groupW}
                  y={padT}
                  width={groupW}
                  height={plotH}
                  fill={isHovered ? (isDark ? 'rgba(99,102,241,0.12)' : 'rgba(99,102,241,0.08)') : 'transparent'}
                />
                {rects}
                {spike && (
                  <g>
                    <rect
                      x={Math.max(padL, Math.min(W - padR - 58, gx + innerGroupW / 2 - 29))}
                      y={Math.max(2, tallestY - 19)}
                      width="58"
                      height="15"
                      rx="7"
                      fill="#F59E0B"
                    />
                    <text
                      x={Math.max(padL + 29, Math.min(W - padR - 29, gx + innerGroupW / 2))}
                      y={Math.max(12.5, tallestY - 8.5)}
                      textAnchor="middle"
                      fill="#0F172A"
                      fontSize="8.5"
                      fontWeight="700"
                    >
                      ⚡ Đột biến
                    </text>
                  </g>
                )}
                {showDateTick && (
                  <text
                    x={gx + innerGroupW / 2}
                    y={H - 12}
                    textAnchor="middle"
                    fill={axisText}
                    fontSize="9.5"
                    fontFamily="ui-monospace, SFMono-Regular, monospace"
                  >
                    {shortDate}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

const BreakdownDistributionCard: React.FC<{
  title: string;
  subtitle: string;
  items: EconomyBreakdownItem[];
  accentColor: string;
}> = ({ title, subtitle, items, accentColor }) => (
  <div className="card space-y-2.5 p-4">
    <div>
      <h3 className="text-xs font-bold text-ink">{title}</h3>
      <p className="text-[11px] text-ink-muted">{subtitle}</p>
    </div>
    {!items || items.length === 0 ? (
      <p className="py-4 text-center text-[11px] text-ink-muted">
        Chưa ghi nhận phân bổ giao dịch trong khoảng thời gian chọn.
      </p>
    ) : (
      <div className="space-y-2">
        {items.slice(0, 6).map((item) => {
          const pct = Math.max(0, Math.min(100, Math.round(item.share_mlc_pct || item.share_mld_pct || 0)));
          return (
            <div key={item.category} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate font-semibold text-ink">{item.label || item.category}</span>
                <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-ink-secondary">
                  {formatCompactNumber(item.mlc)} MLC
                  {item.mld > 0 ? ` · ${formatCompactNumber(item.mld)} MLD` : ''} ({pct}%)
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${Math.max(3, pct)}%`, backgroundColor: accentColor }}
                />
              </div>
            </div>
          );
        })}
      </div>
    )}
  </div>
);

export const AdminEconomyHealthPanel: React.FC = () => {
  const toast = useToast();
  const { isDark } = useTheme();
  const [windowDays, setWindowDays] = useState<EconomyWindowDays>(14);
  const [currencyMode, setCurrencyMode] = useState<EconomyChartCurrencyMode>('dual');
  const [scaleMode, setScaleMode] = useState<EconomyChartScaleMode>('symlog');
  const [loading, setLoading] = useState(true);
  const [health, setHealth] = useState<AdminEconomyHealthV9 | null>(null);

  const [thresholdMlc, setThresholdMlc] = useState(50000);
  const [scaleRatio, setScaleRatio] = useState(0.01);
  const [hardCapMlc, setHardCapMlc] = useState(100000);
  const [rebaseReason, setRebaseReason] = useState('');
  const [previewResult, setPreviewResult] = useState<RebaseSimulationComparison | null>(null);
  const [runningRebase, setRunningRebase] = useState(false);

  const loadHealth = useCallback(
    async (days: EconomyWindowDays = windowDays) => {
      setLoading(true);
      try {
        const res = await getAdminEconomyHealth(days);
        setHealth(res);
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : 'Không tải được dữ liệu sức khỏe kinh tế.',
          { id: 'admin-economy-health-error' }
        );
      } finally {
        setLoading(false);
      }
    },
    [toast, windowDays]
  );

  useEffect(() => {
    void loadHealth(windowDays);
  }, [loadHealth, windowDays]);

  const handleRunRebase = async (dryRun: boolean) => {
    if (!rebaseReason.trim()) {
      toast.warning('Vui lòng nhập lý do chuẩn hóa số dư.');
      return;
    }
    setRunningRebase(true);
    try {
      const res = await runAdminEconomyRebaseV9({
        threshold_mlc: thresholdMlc,
        scale_ratio: scaleRatio,
        hard_cap_mlc: hardCapMlc > 0 ? hardCapMlc : null,
        dry_run: dryRun,
        reason: rebaseReason.trim(),
      });
      setPreviewResult(res);
      if (dryRun) {
        toast.info(
          `Mô phỏng: ${res.affected_count} tài khoản vượt ngưỡng, thu hồi ${formatExactNumber(
            res.total_removed_mlc
          )} MLC.`
        );
      } else {
        toast.success(
          `Đã chuẩn hóa số dư cho ${res.affected_count} tài khoản kèm thông báo minh bạch!`
        );
        void loadHealth(windowDays);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể thực hiện tái cân bằng kinh tế.');
    } finally {
      setRunningRebase(false);
    }
  };

  const applyPolicyPresetToRebase = (rec: EconomyPolicyRecommendation) => {
    const preset = rec.dry_run_preset;
    if (preset?.threshold_mlc) setThresholdMlc(preset.threshold_mlc);
    if (preset?.scale_ratio) setScaleRatio(preset.scale_ratio);
    if (typeof preset?.hard_cap_mlc === 'number') setHardCapMlc(preset.hard_cap_mlc);
    setRebaseReason(
      preset?.reason_template || `Chuẩn hóa kinh tế theo khuyến nghị: ${rec.title}`
    );
    toast.info(`Đã nạp thông số "${rec.title}" vào khung Mô phỏng (Dry Run).`);
  };

  const healthScore = Math.max(0, Math.min(100, Math.round(health?.health_score ?? 75)));
  const healthStatus = health?.health_status ?? (healthScore >= 75 ? 'healthy' : healthScore >= 45 ? 'inflation_warning' : 'critical_imbalance');
  const healthStatusMeta =
    healthStatus === 'healthy'
      ? {
          label: health?.health_label_vi || 'Khỏe mạnh',
          cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
        }
      : healthStatus === 'inflation_warning'
      ? {
          label: health?.health_label_vi || 'Cảnh báo lạm phát',
          cls: 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300',
        }
      : {
          label: health?.health_label_vi || 'Mất cân bằng nghiêm trọng',
          cls: 'border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300',
        };

  const mlcBurnPct = Math.round(((health?.mlc_burn_ratio ?? health?.sink_to_faucet_ratio ?? 0) * 100));
  const mldBurnPct = Math.round(((health?.mld_burn_ratio ?? 0) * 100));
  const giniMlc = typeof health?.gini_mlc === 'number' ? health.gini_mlc : 0;
  const top10MlcPct = typeof health?.top10_pct_share_mlc === 'number' ? health.top10_pct_share_mlc : 0;
  const velocityMlc = typeof health?.velocity_mlc === 'number' ? health.velocity_mlc : 0;
  const netInf7d = typeof health?.net_inflation_7d_pct === 'number' ? health.net_inflation_7d_pct : 0;
  const netInf30d = typeof health?.net_inflation_30d_pct === 'number' ? health.net_inflation_30d_pct : 0;

  const beforeSupply = previewResult?.before_total_supply_mlc ?? health?.total_mlc_supply ?? 0;
  const afterSupply =
    previewResult?.after_total_supply_mlc ??
    Math.max(0, beforeSupply - (previewResult?.total_removed_mlc ?? 0));
  const beforeGini = previewResult?.before_gini_mlc ?? giniMlc;
  const afterGini =
    previewResult?.after_gini_mlc ??
    Math.max(0, Number((beforeGini * (beforeSupply > 0 ? afterSupply / beforeSupply : 1)).toFixed(3)));

  return (
    <div className="space-y-5 text-xs">
      {/* Compact Infrastructure HUD Strip */}
      <AdminInfrastructureHud compact />

      {/* 5 Deep Economic KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="card p-4">
          <div className="flex items-center justify-between gap-1">
            <p className="text-ink-muted">Điểm Sức khỏe Kinh tế</p>
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${healthStatusMeta.cls}`}>
              {healthStatusMeta.label}
            </span>
          </div>
          <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-ink">
            {loading ? '...' : `${healthScore}/100`}
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
            <div
              className={`h-full rounded-full ${
                healthStatus === 'healthy'
                  ? 'bg-emerald-500'
                  : healthStatus === 'inflation_warning'
                  ? 'bg-amber-500'
                  : 'bg-rose-500'
              }`}
              style={{ width: `${healthScore}%` }}
            />
          </div>
        </div>

        <div className="card p-4">
          <p className="flex items-center gap-1.5 text-ink-muted">
            <Coins className="h-4 w-4 text-amber-500" /> Tổng cung & Burn MLC
          </p>
          <p className="mt-1 font-mono text-xl font-extrabold tabular-nums text-ink">
            {loading ? '...' : formatCompactNumber(health?.total_mlc_supply ?? 0)}
          </p>
          <p className="mt-1 text-[11px] text-ink-secondary">
            Burn Ratio: <strong className="font-mono text-emerald-600 dark:text-emerald-400">{mlcBurnPct}%</strong> ·{' '}
            {health?.wallet_count ?? 0} ví
          </p>
        </div>

        <div className="card p-4">
          <p className="flex items-center gap-1.5 text-ink-muted">
            <Gem className="h-4 w-4 text-sky-500" /> Tổng cung & Burn MLD
          </p>
          <p className="mt-1 font-mono text-xl font-extrabold tabular-nums text-sky-600 dark:text-cyan-400">
            {loading ? '...' : formatExactNumber(health?.total_mld_supply ?? health?.total_mlg_supply ?? 0)}
          </p>
          <p className="mt-1 text-[11px] text-ink-secondary">
            Burn Ratio: <strong className="font-mono text-fuchsia-600 dark:text-fuchsia-400">{mldBurnPct}%</strong> · Thành tựu hiếm
          </p>
        </div>

        <div className="card p-4">
          <p className="flex items-center gap-1.5 text-ink-muted">
            <Scale className="h-4 w-4 text-indigo-500" /> Chỉ số Gini & Top 10%
          </p>
          <p className="mt-1 font-mono text-xl font-extrabold tabular-nums text-ink">
            {giniMlc.toFixed(2)}
            <span className="ml-1.5 text-xs font-semibold text-ink-muted">Gini</span>
          </p>
          <p className="mt-1 text-[11px] text-ink-secondary">
            Top 10% giàu nhất nắm <strong className="font-mono text-amber-600">{top10MlcPct.toFixed(1)}%</strong>
          </p>
        </div>

        <div className="card p-4">
          <p className="flex items-center gap-1.5 text-ink-muted">
            <Activity className="h-4 w-4 text-emerald-500" /> Vòng quay & Lạm phát ròng
          </p>
          <p className="mt-1 font-mono text-xl font-extrabold tabular-nums text-ink">
            {velocityMlc.toFixed(2)}x
          </p>
          <p className="mt-1 font-mono text-[11px] tabular-nums text-ink-secondary">
            7d: <strong className={netInf7d > 10 ? 'text-rose-500' : 'text-emerald-600'}>{netInf7d >= 0 ? '+' : ''}{netInf7d.toFixed(1)}%</strong> · 30d:{' '}
            <strong className={netInf30d > 25 ? 'text-rose-500' : 'text-emerald-600'}>{netInf30d >= 0 ? '+' : ''}{netInf30d.toFixed(1)}%</strong>
          </p>
        </div>
      </div>

      {/* Dual-Currency Faucet vs Sink Interactive SVG Chart */}
      <section className="card space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-ink">
              Biểu đồ Faucet vs Sink Song tiền tệ ({windowDays} ngày)
            </h2>
            <p className="text-[11px] text-ink-muted">
              Theo dõi cân bằng cung cầu MLC & MLD; dùng thang Logarit (Symlog) để ngày đột biến không đè bẹp ngày thường
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Currency Mode Toggle */}
            <div className="inline-flex rounded-xl border border-line bg-surface-muted/60 p-0.5 text-[11px] font-bold">
              {(
                [
                  { id: 'mlc', label: 'MLC (Xu)' },
                  { id: 'mld', label: 'MLD (Kim Cương)' },
                  { id: 'dual', label: 'Song song' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCurrencyMode(opt.id)}
                  className={`rounded-lg px-2.5 py-1 transition-colors ${
                    currencyMode === opt.id
                      ? 'bg-accent-600 text-white shadow-sm'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Window Days Selector */}
            <div className="inline-flex rounded-xl border border-line bg-surface-muted/60 p-0.5 font-mono text-[11px] font-bold">
              {([7, 14, 30] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setWindowDays(d)}
                  className={`rounded-lg px-2 py-1 transition-colors ${
                    windowDays === d
                      ? 'bg-accent-600 text-white shadow-sm'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {d}d
                </button>
              ))}
            </div>

            {/* Scale Mode Toggle */}
            <div className="inline-flex rounded-xl border border-line bg-surface-muted/60 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setScaleMode('linear')}
                className={`rounded-lg px-2 py-1 transition-colors ${
                  scaleMode === 'linear'
                    ? 'bg-accent-600 text-white shadow-sm'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                Tuyến tính
              </button>
              <button
                type="button"
                onClick={() => setScaleMode('symlog')}
                className={`rounded-lg px-2 py-1 transition-colors ${
                  scaleMode === 'symlog'
                    ? 'bg-accent-600 text-white shadow-sm'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                Logarit (Symlog)
              </button>
            </div>

            <button
              type="button"
              onClick={() => void loadHealth(windowDays)}
              className="btn-secondary h-8 px-2.5 text-xs"
              aria-label="Làm mới biểu đồ kinh tế"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <DualCurrencyBarChartSvg
          series={health?.daily_series || []}
          currencyMode={currencyMode}
          scaleMode={scaleMode}
          isDark={isDark}
        />
      </section>

      {/* Faucet & Sink Breakdown Bars */}
      <div className="grid gap-4 lg:grid-cols-2">
        <BreakdownDistributionCard
          title="Cơ cấu Nguồn tạo tiền (Faucet Breakdown)"
          subtitle="Tỷ trọng tạo MLC & MLD từ điểm danh, bài thi, nhiệm vụ và học tập"
          items={health?.faucet_breakdown || []}
          accentColor="#10B981"
        />
        <BreakdownDistributionCard
          title="Cơ cấu Nguồn tiêu hủy (Sink Breakdown)"
          subtitle="Tỷ trọng tiêu MLC & MLD vào Cửa hàng, Nâng bậc, Đột phá thú cưng & mở Slot"
          items={health?.sink_breakdown || []}
          accentColor="#F43F5E"
        />
      </div>

      {/* Actionable Policy Advisor Box */}
      <section className="card space-y-3 border-amber-500/35 bg-amber-500/[0.03] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-500" />
            <h3 className="text-sm font-bold text-ink">
              Đề xuất Hướng đi Tự động (Actionable Policy Advisor)
            </h3>
          </div>
          <span className="text-[11px] text-ink-muted">
            Phân tích tự động dựa trên dữ liệu thực tế {windowDays} ngày
          </span>
        </div>

        {!health?.policy_recommendations || health.policy_recommendations.length === 0 ? (
          <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            Kinh tế song tiền tệ hiện đang cân bằng ổn định — chưa cần can thiệp khẩn cấp.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {health.policy_recommendations.map((rec) => {
              const sevCls =
                rec.severity === 'critical'
                  ? 'border-rose-500/45 bg-rose-500/[0.06]'
                  : rec.severity === 'warning'
                  ? 'border-amber-500/45 bg-amber-500/[0.06]'
                  : 'border-sky-500/35 bg-sky-500/[0.05]';
              const badgeCls =
                rec.severity === 'critical'
                  ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                  : rec.severity === 'warning'
                  ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                  : 'bg-sky-500/20 text-sky-700 dark:text-cyan-300';
              const sevLabel =
                rec.severity === 'critical'
                  ? 'Nghiêm trọng'
                  : rec.severity === 'warning'
                  ? 'Cảnh báo'
                  : 'Đề xuất tối ưu';

              return (
                <div key={rec.id} className={`flex flex-col justify-between gap-2.5 rounded-2xl border p-3.5 ${sevCls}`}>
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${badgeCls}`}>
                        {sevLabel}
                      </span>
                    </div>
                    <h4 className="text-xs font-extrabold text-ink">{rec.title}</h4>
                    <p className="text-[11px] leading-relaxed text-ink-secondary">{rec.evidence}</p>
                    {Array.isArray(rec.suggested_actions) && rec.suggested_actions.length > 0 && (
                      <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-ink-muted">
                        {rec.suggested_actions.map((act, i) => (
                          <li key={i}>{act}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => applyPolicyPresetToRebase(rec)}
                      className="btn-secondary min-h-[34px] w-full text-[11px] font-bold"
                    >
                      <Scale className="h-3.5 w-3.5 text-amber-500" />
                      Nạp vào Mô phỏng (Dry Run)
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Top Accounts + Rebase Simulation Tool (with Before vs After Comparison Table) */}
      <div className="grid gap-4 lg:grid-cols-12">
        <section className="card space-y-3 p-4 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-ink">Top tài khoản giàu nhất & Cảnh báo lạm phát</h3>
            <span className="rounded-full bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-600">
              {health?.anomaly_count ?? 0} bất thường (&gt;{formatCompactNumber(health?.inflation_threshold_mlc ?? 50000)})
            </span>
          </div>
          {/* Mobile Cards (< 768px) */}
          <div className="space-y-2 md:hidden">
            {(health?.top_accounts || []).map((acc) => (
              <div
                key={acc.user_id}
                className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-muted/30 p-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">
                    {acc.full_name}
                    {acc.is_anomaly && (
                      <span className="ml-1 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-600">
                        Dư bất thường
                      </span>
                    )}
                  </p>
                  <p className="truncate text-[11px] text-ink-muted">
                    @{acc.username} · {roleLabel(acc.role)}
                  </p>
                </div>
                <div className="shrink-0 text-right font-mono">
                  <p className="font-bold text-amber-600">{formatExactNumber(acc.mlc_balance)} MLC</p>
                  <p className="text-[11px] font-bold text-sky-600 dark:text-cyan-400">
                    {formatExactNumber(acc.mld_balance ?? acc.mlg_balance ?? 0)} MLD
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table (>= 768px) */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line text-[11px] text-ink-muted">
                <tr>
                  <th className="py-2 pr-2">Tài khoản</th>
                  <th className="py-2 pr-2">Vai trò</th>
                  <th className="py-2 pr-2 text-right">MLC</th>
                  <th className="py-2 text-right">MLD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(health?.top_accounts || []).map((acc) => (
                  <tr key={acc.user_id}>
                    <td className="py-2 pr-2">
                      <p className="font-semibold text-ink">
                        {acc.full_name}{' '}
                        {acc.is_anomaly && (
                          <span className="ml-1 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-600">
                            Dư bất thường
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-ink-muted">@{acc.username}</p>
                    </td>
                    <td className="py-2 pr-2 text-ink-secondary">{roleLabel(acc.role)}</td>
                    <td className="py-2 pr-2 text-right font-mono font-bold tabular-nums text-amber-600">
                      {formatExactNumber(acc.mlc_balance)}
                    </td>
                    <td className="py-2 text-right font-mono font-bold tabular-nums text-sky-600 dark:text-cyan-400">
                      {formatExactNumber(acc.mld_balance ?? acc.mlg_balance ?? 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card space-y-3 p-4 lg:col-span-5">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-ink">
            <Scale className="h-4 w-4 text-amber-500" />
            Tái cân bằng Lạm phát (Admin Rebase)
          </h3>
          <p className="text-[11px] text-ink-muted">
            Quy đổi các tài khoản có số dư lạm phát cũ vượt ngưỡng về mặt bằng giá trị mới, tự động sao lưu Snapshot và gửi thư thông báo minh bạch.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">Ngưỡng ảnh hưởng (MLC)</label>
              <input
                type="number"
                className="input text-xs"
                value={thresholdMlc}
                onChange={(e) => setThresholdMlc(Number(e.target.value) || 50000)}
              />
            </div>
            <div>
              <label className="label">Tỷ lệ quy đổi phần vượt</label>
              <input
                type="number"
                step="0.005"
                min="0.001"
                max="1"
                className="input text-xs"
                value={scaleRatio}
                onChange={(e) => setScaleRatio(Number(e.target.value) || 0.01)}
              />
            </div>
          </div>
          <div>
            <label className="label">Trần tối đa sau quy đổi (MLC)</label>
            <input
              type="number"
              className="input text-xs"
              value={hardCapMlc}
              onChange={(e) => setHardCapMlc(Number(e.target.value) || 0)}
            />
          </div>
          <div>
            <label className="label">Lý do công khai gửi tới người dùng</label>
            <input
              className="input text-xs"
              placeholder="VD: Chuẩn hóa kinh tế v9.0 theo mốc cân bằng MLC/MLD"
              value={rebaseReason}
              onChange={(e) => setRebaseReason(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={runningRebase}
              onClick={() => void handleRunRebase(true)}
              className="btn-secondary flex-1 text-xs"
            >
              Xem trước (Dry Run)
            </button>
            <button
              type="button"
              disabled={runningRebase}
              onClick={() => void handleRunRebase(false)}
              className="btn-accent flex-1 text-xs"
            >
              Thực thi Chuẩn hóa
            </button>
          </div>
          {previewResult && (
            <div className="space-y-2.5 rounded-xl border border-amber-300/70 bg-amber-50/60 p-3 text-[11px] dark:border-amber-800/60 dark:bg-amber-950/30">
              <p className="font-bold text-ink">
                Mô phỏng tác động: {previewResult.affected_count} tài khoản · Thu hồi{' '}
                {formatExactNumber(previewResult.total_removed_mlc)} MLC
              </p>

              {/* Before vs After Comparison Table */}
              <table className="w-full overflow-hidden rounded-lg border border-line/70 bg-surface text-left text-[10.5px]">
                <thead className="border-b border-line bg-surface-muted/60 text-ink-muted">
                  <tr>
                    <th className="px-2 py-1">Chỉ số</th>
                    <th className="px-2 py-1 text-right">Trước</th>
                    <th className="px-2 py-1 text-right">Sau</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line font-mono tabular-nums">
                  <tr>
                    <td className="px-2 py-1 font-sans font-semibold text-ink">Tổng cung MLC</td>
                    <td className="px-2 py-1 text-right text-ink-secondary">{formatCompactNumber(beforeSupply)}</td>
                    <td className="px-2 py-1 text-right font-bold text-emerald-600 dark:text-emerald-400">
                      {formatCompactNumber(afterSupply)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-2 py-1 font-sans font-semibold text-ink">Chỉ số Gini</td>
                    <td className="px-2 py-1 text-right text-ink-secondary">{beforeGini.toFixed(3)}</td>
                    <td className="px-2 py-1 text-right font-bold text-emerald-600 dark:text-emerald-400">
                      {afterGini.toFixed(3)}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="space-y-0.5">
                {previewResult.preview.slice(0, 4).map((p) => (
                  <p key={p.user_id} className="font-mono text-ink-secondary">
                    {formatExactNumber(p.before_mlc)} → {formatExactNumber(p.after_mlc)} MLC
                  </p>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

// =========================================================================
// 2B. LIVE REALTIME ADMIN COMMAND CENTER (WS 2s + HTTP FALLBACK + LIVE AUDIT)
// =========================================================================

function formatOnlineDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  if (s < 60) return `${s} giây`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} phút ${s % 60}s`;
  const h = Math.floor(m / 60);
  return `${h} giờ ${m % 60} phút`;
}

type SlaLevel = 'good' | 'warn' | 'bad' | 'idle';

function slaBadgeClasses(level: SlaLevel): string {
  switch (level) {
    case 'good':
      return 'border-emerald-500/35 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300';
    case 'warn':
      return 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300';
    case 'bad':
      return 'border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300';
    default:
      return 'border-line bg-surface-muted/70 text-ink-muted';
  }
}

function slaCardBorderClasses(level: SlaLevel): string {
  switch (level) {
    case 'good':
      return 'border-emerald-500/30 bg-surface';
    case 'warn':
      return 'border-amber-500/45 bg-amber-500/[0.04]';
    case 'bad':
      return 'border-rose-500/50 bg-rose-500/[0.06]';
    default:
      return 'border-line bg-surface';
  }
}

function slaStrokeHex(level: SlaLevel): string {
  switch (level) {
    case 'good':
      return '#10b981';
    case 'warn':
      return '#f59e0b';
    case 'bad':
      return '#f43f5e';
    default:
      return '#6366f1';
  }
}

function slaLabelVi(level: SlaLevel): string {
  switch (level) {
    case 'good':
      return 'Tối ưu';
    case 'warn':
      return 'Cảnh báo';
    case 'bad':
      return 'Vượt ngưỡng';
    default:
      return 'Chờ mẫu';
  }
}

const MiniSparkline: React.FC<{
  values: number[];
  stroke: string;
  unit?: string;
  ariaLabel: string;
}> = ({ values, stroke, unit = '', ariaLabel }) => {
  const clean = values.filter((v) => Number.isFinite(v) && v >= 0);
  if (clean.length < 2) {
    return (
      <div className="mt-2 flex h-9 items-center justify-between rounded-lg border border-dashed border-line/70 bg-surface-muted/25 px-2.5 text-[10px] text-ink-muted">
        <span>Biểu đồ 60 điểm đang tích lũy...</span>
        <span className="font-mono tabular-nums">{clean.length}/60</span>
      </div>
    );
  }

  const w = 180;
  const h = 34;
  const pad = 3;
  const minVal = Math.min(...clean);
  const maxVal = Math.max(...clean);
  const span = Math.max(maxVal - minVal, maxVal > 0 ? maxVal * 0.12 : 1);
  const baseMin = Math.max(0, minVal - span * 0.1);
  const baseMax = maxVal + span * 0.1;
  const range = Math.max(baseMax - baseMin, 0.01);

  const coords = clean.map((v, i) => {
    const x = pad + (i / (clean.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - baseMin) / range) * (h - pad * 2);
    return { x, y };
  });
  const linePts = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPts = `${pad},${h - pad} ${linePts} ${(w - pad).toFixed(1)},${h - pad}`;
  const last = coords[coords.length - 1];
  const gradId = `spark-${ariaLabel.replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <div className="mt-2 space-y-0.5">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-9 w-full overflow-visible"
        role="img"
        aria-label={ariaLabel}
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
            <stop offset="100%" stopColor={stroke} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <polygon points={areaPts} fill={`url(#${gradId})`} />
        <polyline
          fill="none"
          stroke={stroke}
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={linePts}
        />
        <circle cx={last.x} cy={last.y} r="2.6" fill={stroke} />
      </svg>
      <div className="flex items-center justify-between font-mono text-[9px] tabular-nums text-ink-muted">
        <span>
          Thấp: {minVal.toFixed(1)}
          {unit}
        </span>
        <span>{clean.length} mẫu thực</span>
        <span>
          Đỉnh: {maxVal.toFixed(1)}
          {unit}
        </span>
      </div>
    </div>
  );
};

const CACHE_NAMESPACE_ACTIONS: Array<{
  key: AdminCacheNamespaceV8;
  label: string;
}> = [
  { key: 'auth', label: 'Auth' },
  { key: 'exams', label: 'Đề thi' },
  { key: 'shop', label: 'Cửa hàng' },
  { key: 'leaderboard', label: 'BXH' },
  { key: 'learning', label: 'Học liệu' },
  { key: 'system', label: 'Hệ thống' },
  { key: 'all', label: 'Tất cả' },
];

export const AdminLiveTelemetryPanel: React.FC = () => {
  const toast = useToast();
  const [telemetry, setTelemetry] = useState<AdminTelemetryV6Snapshot | null>(null);
  const [liveAudits, setLiveAudits] = useState<LiveAuditEntry[]>([]);
  const [wsState, setWsState] = useState<'connecting' | 'connected' | 'disconnected' | 'forbidden'>('connecting');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [flushingNs, setFlushingNs] = useState<string | null>(null);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(true);

  // Phase 6.1 Real-Time Online Inspector (Members vs Guests + Live Activity)
  const [inspector, setInspector] = useState<AdminOnlineInspectorResponse | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorKindFilter, setInspectorKindFilter] = useState<'all' | 'member' | 'guest'>('all');
  const [inspectorSearch, setInspectorSearch] = useState('');
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [mobileDetailSession, setMobileDetailSession] = useState<OnlineSessionEntry | null>(null);

  const loadOnlineInspector = useCallback(async () => {
    try {
      const data = await getAdminOnlineInspector();
      setInspector(data);
    } catch {
      // Non-fatal fallback; telemetry card still displays
    }
  }, []);

  useEffect(() => {
    void loadOnlineInspector();
    const t = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void loadOnlineInspector();
    }, 5_000);
    return () => window.clearInterval(t);
  }, [loadOnlineInspector]);

  const loadTelemetryHttp = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const res = await getAdminTelemetryV6();
      setTelemetry(res);
      if (Array.isArray(res.recent_audit_logs) && res.recent_audit_logs.length > 0) {
        setLiveAudits((prev) => (prev.length > 0 ? prev : res.recent_audit_logs!));
      }
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Không thể kết nối máy chủ để đọc số liệu vận hành thực tế.'
      );
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  // Connect live to /api/ws/admin/telemetry (2s push + live audit entries)
  useEffect(() => {
    const conn = connectAdminTelemetryWs({
      onStatus: (st) => {
        setWsState(st);
        if (st === 'forbidden') {
          setErrorMsg('Tài khoản của bạn không có quyền Quản trị viên để xem kênh giám sát trực tiếp.');
          setLoading(false);
        }
      },
      onSnapshot: (snap, auditHistory) => {
        setTelemetry(snap);
        setErrorMsg(null);
        setLoading(false);
        if (auditHistory && auditHistory.length > 0) {
          setLiveAudits(auditHistory.slice(0, 30));
        }
      },
      onAuditLog: (entry) => {
        setLiveAudits((prev) => {
          if (prev.some((a) => a.id === entry.id)) return prev;
          return [entry, ...prev].slice(0, 30);
        });
      },
    });

    // Immediate HTTP warm load so UI never waits even if WS handshake takes a moment
    void loadTelemetryHttp(false);

    return () => conn.close();
  }, [loadTelemetryHttp]);

  // Automatic HTTP fallback poll every 6s ONLY while WS is disconnected
  useEffect(() => {
    if (wsState === 'connected' || wsState === 'forbidden') return;
    const t = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void loadTelemetryHttp(true);
    }, 6_000);
    return () => window.clearInterval(t);
  }, [wsState, loadTelemetryHttp]);

  const handleFlushCache = async (namespace: AdminCacheNamespaceV8 = 'all') => {
    setFlushingNs(namespace);
    try {
      const res = await flushAdminCacheV8(namespace);
      toast.success(res.message || 'Đã làm mới bộ nhớ đệm L1 thành công!');
      await loadTelemetryHttp(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể làm mới bộ nhớ đệm lúc này.');
    } finally {
      setFlushingNs(null);
    }
  };

  const rssMb = telemetry?.rss_mb ?? null;
  const memLimit = telemetry?.memory_limit_mb && telemetry.memory_limit_mb >= 512 ? telemetry.memory_limit_mb : 512;
  const rssPct = rssMb !== null ? Math.min(100, Math.round((rssMb / memLimit) * 100)) : 0;
  const rssSla: SlaLevel =
    rssMb === null ? 'idle' : rssMb > 380 ? 'bad' : rssMb > 220 ? 'warn' : 'good';
  const rssTone =
    rssSla === 'bad' ? 'bg-rose-500' : rssSla === 'warn' ? 'bg-amber-500' : 'bg-emerald-500';

  const cpuPct =
    typeof telemetry?.cpu_percent === 'number'
      ? Math.min(100, Math.max(0, telemetry.cpu_percent))
      : null;
  const cpuTone =
    (cpuPct ?? 0) >= 85 ? 'bg-rose-500' : (cpuPct ?? 0) >= 60 ? 'bg-amber-500' : 'bg-sky-500';

  const apiSamples = telemetry?.api_latency?.count ?? 0;
  const apiP95 = telemetry?.api_p95_ms ?? null;
  const apiSla: SlaLevel =
    apiP95 === null || (apiSamples === 0 && apiP95 === 0)
      ? 'idle'
      : apiP95 > 450
      ? 'bad'
      : apiP95 > 180
      ? 'warn'
      : 'good';

  const submitSamples = telemetry?.exam_submit_latency?.count ?? 0;
  const submitP95 = telemetry?.exam_submit_p95_ms ?? null;
  const submitSla: SlaLevel =
    submitP95 === null || (submitSamples === 0 && submitP95 === 0)
      ? 'idle'
      : submitP95 > 900
      ? 'bad'
      : submitP95 > 450
      ? 'warn'
      : 'good';

  const cacheHits = telemetry?.l1_cache_hits ?? telemetry?.cache?.hits ?? 0;
  const cacheMisses = telemetry?.l1_cache_misses ?? telemetry?.cache?.misses ?? 0;
  const cacheSwr = telemetry?.l1_cache_swr_hits ?? telemetry?.cache?.swr_hits ?? 0;
  const cacheCoalesced =
    telemetry?.l1_cache_coalesced_hits ?? telemetry?.cache?.coalesced_hits ?? 0;
  const cacheEvictions = telemetry?.l1_cache_evictions ?? telemetry?.cache?.evictions ?? 0;
  const cacheInFlight = telemetry?.l1_cache_in_flight ?? telemetry?.cache?.in_flight ?? 0;
  const cacheTotalLookups = cacheHits + cacheSwr + cacheCoalesced + cacheMisses;
  const cacheHitRate = telemetry?.l1_cache_hit_rate_pct ?? null;
  const cacheSla: SlaLevel =
    cacheHitRate === null || cacheTotalLookups === 0
      ? 'idle'
      : cacheHitRate < 80
      ? 'bad'
      : cacheHitRate < 93
      ? 'warn'
      : 'good';

  const cacheBytesUsedMb =
    telemetry?.l1_cache_bytes_used_mb ??
    (typeof telemetry?.cache?.bytes_used === 'number'
      ? Math.round((telemetry.cache.bytes_used / (1024 * 1024)) * 100) / 100
      : 0);
  const cacheBytesCapMb =
    telemetry?.l1_cache_bytes_cap_mb ??
    (typeof telemetry?.cache?.bytes_cap === 'number' && telemetry.cache.bytes_cap > 0
      ? Math.round((telemetry.cache.bytes_cap / (1024 * 1024)) * 100) / 100
      : 56);
  const cacheMemPct = Math.min(
    100,
    cacheBytesCapMb > 0 ? Math.round((cacheBytesUsedMb / cacheBytesCapMb) * 100) : 0
  );

  const history60 = Array.isArray(telemetry?.history_60) ? telemetry.history_60 : [];
  const rssSeries = history60.map((pt) => pt.rss_mb);
  const apiP95Series = history60.map((pt) => pt.api_p95_ms);
  const submitP95Series = history60.map((pt) => pt.submit_p95_ms);
  const slowEndpoints = Array.isArray(telemetry?.top_slow_endpoints)
    ? telemetry.top_slow_endpoints
    : [];
  const dbRtt = telemetry?.db_rtt;
  const submitQueue = telemetry?.submit_queue;

  const fmtMs = (val: number | null | undefined) =>
    typeof val === 'number' && Number.isFinite(val) ? `${val.toFixed(1)} ms` : '—';

  const onlineTotal =
    inspector?.total_online ??
    telemetry?.online_users ??
    Math.max(telemetry?.sse_connections ?? 0, telemetry?.ws_connections ?? 0);
  const membersOnlineCount = inspector?.members_count ?? 0;
  const guestsOnlineCount = inspector?.guests_count ?? 0;
  const filteredSessions = (inspector?.sessions || []).filter((s) => {
    if (inspectorKindFilter !== 'all' && s.kind !== inspectorKindFilter) return false;
    const q = inspectorSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      s.display_name.toLowerCase().includes(q) ||
      (s.username || '').toLowerCase().includes(q) ||
      s.page_label.toLowerCase().includes(q) ||
      s.activity_label.toLowerCase().includes(q) ||
      (s.detail || '').toLowerCase().includes(q)
    );
  });

  const geminiKeys =
    (telemetry?.gemini_pool as unknown as {
      keys?: Array<{
        id: string;
        label?: string;
        masked_key: string;
        status: string;
        success_count: number;
        error_count: number;
        total_calls?: number;
        avg_latency_ms: number;
      }>;
    })?.keys || [];

  return (
    <section className="card space-y-4 p-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <Cpu className="h-4 w-4" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-ink">
                Trung tâm Giám sát Trực tiếp (Admin Command Center)
              </h2>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  wsState === 'connected'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : wsState === 'forbidden'
                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    wsState === 'connected'
                      ? 'animate-pulse bg-emerald-500'
                      : wsState === 'forbidden'
                      ? 'bg-rose-500'
                      : 'bg-amber-500'
                  }`}
                />
                {wsState === 'connected'
                  ? 'Trực tiếp WS · 2s'
                  : wsState === 'forbidden'
                  ? 'Không đủ quyền'
                  : 'HTTP dự phòng'}
              </span>
            </div>
            <p className="text-[11px] text-ink-muted">
              Số liệu đo thực tế từ máy chủ (RAM, CPU, P50/P95, thí sinh đang thi, nhóm khóa Gemini & nhật ký trực tiếp)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={flushingNs !== null}
            onClick={() => void handleFlushCache('all')}
            className="btn-secondary min-h-[34px] px-3 text-xs font-semibold"
          >
            {flushingNs === 'all' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Database className="h-3.5 w-3.5 text-amber-500" />
            )}
            Xóa & Làm mới L1 Cache
          </button>
          <button
            type="button"
            onClick={() => void loadTelemetryHttp(false)}
            className="btn-ghost h-8 px-2"
            title="Cập nhật ngay"
            aria-label="Cập nhật số liệu vận hành"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {errorMsg && !telemetry ? (
        <div className="rounded-xl border border-amber-400/50 bg-amber-500/10 p-3 text-amber-800 dark:text-amber-300">
          {errorMsg}
        </div>
      ) : (
        <>
          {/* RAM RSS (with Sparkline & Dynamic SLA) & CPU Usage */}
          <div className="grid gap-3 md:grid-cols-2">
            <div className={`min-w-0 rounded-xl border p-3.5 ${slaCardBorderClasses(rssSla)}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-ink">RAM Máy chủ (RSS)</span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${slaBadgeClasses(
                      rssSla
                    )}`}
                  >
                    {slaLabelVi(rssSla)} · &lt;220 MB
                  </span>
                </div>
                <span className="font-mono font-bold tabular-nums text-ink">
                  {rssMb !== null ? `${rssMb.toFixed(1)} MB` : '—'} / {memLimit} MB ({rssPct}%)
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${rssTone}`}
                  style={{ width: `${rssPct}%` }}
                />
              </div>
              <MiniSparkline
                values={rssSeries}
                stroke={slaStrokeHex(rssSla)}
                unit=" MB"
                ariaLabel="Xu hướng RAM RSS 60 điểm gần nhất"
              />
            </div>

            <div className="flex min-w-0 flex-col justify-between rounded-xl border border-line bg-surface-muted/40 p-3.5">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-ink">Tải CPU Tiến trình & MongoDB Atlas</span>
                  <span className="font-mono font-bold tabular-nums text-ink">
                    {cpuPct !== null ? `${cpuPct.toFixed(1)}%` : '—'}
                    {typeof telemetry?.uptime_seconds === 'number' && (
                      <span className="ml-2 text-[11px] font-normal text-ink-muted">
                        Uptime {Math.floor(telemetry.uptime_seconds / 60)}p
                      </span>
                    )}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${cpuTone}`}
                    style={{ width: `${Math.max(2, Math.round(cpuPct ?? 0))}%` }}
                  />
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line/70 bg-surface px-2.5 py-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-medium text-ink-secondary">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      telemetry?.db_connected ? 'bg-emerald-500' : 'bg-rose-500'
                    }`}
                  />
                  MongoDB RTT (P50 / P95):
                </span>
                <span className="font-mono font-bold tabular-nums text-ink">
                  {dbRtt && dbRtt.count > 0
                    ? `${dbRtt.p50_ms.toFixed(1)} ms / ${dbRtt.p95_ms.toFixed(1)} ms`
                    : 'Chưa có mẫu DB'}
                </span>
              </div>
            </div>
          </div>

          {/* 6 Real-Time Telemetry KPI Cards with Dynamic SLA + Sparklines */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="min-w-0 rounded-xl border border-emerald-500/35 bg-emerald-500/5 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-muted">
                  <Radio className="h-3.5 w-3.5 text-emerald-500" /> Người đang online
                </p>
                <button
                  type="button"
                  onClick={() => setInspectorOpen((v) => !v)}
                  className="text-[10px] font-bold text-accent-600 hover:underline"
                >
                  {inspectorOpen ? 'Thu gọn' : 'Xem chi tiết'}
                </button>
              </div>
              <p className="mt-1 font-mono text-base font-extrabold tabular-nums text-ink">
                {formatExactNumber(onlineTotal)}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
                  <UserCheck className="h-3 w-3" /> Thành viên: {formatExactNumber(membersOnlineCount)}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-sky-700 dark:text-sky-300">
                  <Globe className="h-3 w-3" /> Khách: {formatExactNumber(guestsOnlineCount)}
                </span>
              </div>
            </div>

            <div className="min-w-0 rounded-xl border border-line bg-surface p-3">
              <p className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                <Users className="h-3.5 w-3.5 text-accent-600" /> Đang làm đề thi
              </p>
              <p className="mt-1 font-mono text-base font-extrabold tabular-nums text-ink">
                {typeof telemetry?.active_exam_takers === 'number'
                  ? formatExactNumber(telemetry.active_exam_takers)
                  : '0'}
                <span className="ml-1.5 text-[11px] font-normal text-ink-muted">
                  thí sinh (trực tiếp / 30p)
                </span>
              </p>
              <p className="mt-1.5 text-[10px] text-ink-muted">
                Pomodoro đang chạy:{' '}
                <strong className="font-mono text-ink">
                  {telemetry?.active_pomodoro_users ?? 0}
                </strong>
              </p>
            </div>

            <div className={`min-w-0 rounded-xl border p-3 ${slaCardBorderClasses(apiSla)}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                  <Gauge className="h-3.5 w-3.5 text-indigo-500" /> Độ trễ API (P50 / P95)
                </p>
                <span
                  className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-bold ${slaBadgeClasses(
                    apiSla
                  )}`}
                >
                  {slaLabelVi(apiSla)}
                </span>
              </div>
              <p className="mt-1 font-mono text-base font-extrabold tabular-nums text-ink">
                {fmtMs(telemetry?.api_p50_ms)} / {fmtMs(telemetry?.api_p95_ms)}
              </p>
              <MiniSparkline
                values={apiP95Series}
                stroke={slaStrokeHex(apiSla)}
                unit=" ms"
                ariaLabel="Xu hướng độ trễ API P95 60 điểm gần nhất"
              />
            </div>

            <div className="min-w-0 rounded-xl border border-line bg-surface p-3">
              <p className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                <Activity className="h-3.5 w-3.5 text-cyan-500" /> Lưu lượng & Tỷ lệ lỗi 5xx
              </p>
              <p className="mt-1 font-mono text-sm font-extrabold tabular-nums text-ink">
                {typeof telemetry?.req_per_sec === 'number'
                  ? `${telemetry.req_per_sec.toFixed(2)} req/s`
                  : '—'}
                <span
                  className={`ml-2 text-[11px] font-bold ${
                    (telemetry?.error_rate_pct ?? 0) > 2 ? 'text-rose-500' : 'text-emerald-500'
                  }`}
                >
                  · Lỗi {(telemetry?.error_rate_pct ?? 0).toFixed(2)}%
                </span>
              </p>
              <p className="mt-1.5 font-mono text-[10px] tabular-nums text-ink-muted">
                60s gần nhất: {formatExactNumber(telemetry?.requests_last_60s ?? 0)} req ·{' '}
                {telemetry?.in_flight_requests ?? 0} đang xử lý
              </p>
            </div>

            <div className={`min-w-0 rounded-xl border p-3 ${slaCardBorderClasses(submitSla)}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                  <Activity className="h-3.5 w-3.5 text-emerald-500" /> Nộp bài thi (P50 / P95)
                </p>
                <span
                  className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-bold ${slaBadgeClasses(
                    submitSla
                  )}`}
                >
                  {slaLabelVi(submitSla)}
                </span>
              </div>
              <p className="mt-1 font-mono text-sm font-extrabold tabular-nums text-ink">
                {submitSamples > 0
                  ? `${fmtMs(telemetry?.exam_submit_p50_ms)} / ${fmtMs(
                      telemetry?.exam_submit_p95_ms
                    )}`
                  : 'Chưa có bài nộp'}
              </p>
              <MiniSparkline
                values={submitP95Series}
                stroke={slaStrokeHex(submitSla)}
                unit=" ms"
                ariaLabel="Xu hướng độ trễ nộp bài P95 60 điểm gần nhất"
              />
            </div>

            <div className={`min-w-0 rounded-xl border p-3 ${slaCardBorderClasses(cacheSla)}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                  <Database className="h-3.5 w-3.5 text-amber-500" /> L1 Cache & In-Flight
                </p>
                <span
                  className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-bold ${slaBadgeClasses(
                    cacheSla
                  )}`}
                >
                  {slaLabelVi(cacheSla)}
                </span>
              </div>
              <p className="mt-1 font-mono text-base font-extrabold tabular-nums text-ink">
                {typeof cacheHitRate === 'number' ? `${cacheHitRate.toFixed(1)}%` : '—'}
                <span className="ml-1.5 text-[11px] font-normal text-ink-muted">
                  · {cacheInFlight} nạp nền · {cacheBytesUsedMb.toFixed(1)}/{cacheBytesCapMb} MB
                </span>
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    cacheMemPct >= 90 ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.max(2, cacheMemPct)}%` }}
                />
              </div>
              <p className="mt-1 font-mono text-[10px] tabular-nums text-ink-muted">
                SWR: {formatExactNumber(cacheSwr)} · Coalesced: {formatExactNumber(cacheCoalesced)}
              </p>
            </div>
          </div>

          {/* Collapsible Deep Diagnostics Panel (Top 5 Slow Endpoints, L1 Cache Breakdown & Namespaces, Async Submit Queue & DB RTT) */}
          <div className="overflow-hidden rounded-xl border border-line bg-surface-muted/25">
            <button
              type="button"
              onClick={() => setDiagnosticsOpen((v) => !v)}
              className="flex min-h-[42px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-surface-muted/50"
            >
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-indigo-500" />
                <span className="text-xs font-bold text-ink">
                  Chẩn đoán Sâu Hiệu năng (Top Slow Endpoints · L1 Cache · Hàng đợi Nộp bài & DB)
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink-muted">
                {diagnosticsOpen ? (
                  <>
                    Thu gọn <ChevronUp className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    Mở rộng <ChevronDown className="h-3.5 w-3.5" />
                  </>
                )}
              </span>
            </button>

            {diagnosticsOpen && (
              <div className="space-y-3 border-t border-line p-3.5">
                {/* 1. Top 5 Slow Endpoints */}
                <div className="rounded-xl border border-line bg-surface p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-ink">
                      Top 5 Endpoint có P95 cao nhất (Đo thực tế)
                    </h3>
                    <span className="text-[10px] text-ink-muted">
                      Ngưỡng SLA: Xanh &le; 180ms · Vàng &le; 450ms · Đỏ &gt; 450ms
                    </span>
                  </div>
                  {slowEndpoints.length === 0 ? (
                    <p className="py-3 text-center text-[11px] text-ink-muted">
                      Chưa ghi nhận đủ mẫu API kể từ lúc khởi động máy chủ.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[480px] text-left text-xs">
                        <thead className="border-b border-line text-[10px] uppercase tracking-wider text-ink-muted">
                          <tr>
                            <th className="py-1.5 pr-2 font-semibold">Endpoint</th>
                            <th className="px-2 py-1.5 text-right font-semibold">Lượt gọi</th>
                            <th className="px-2 py-1.5 text-right font-semibold">P50</th>
                            <th className="px-2 py-1.5 text-right font-semibold">P95</th>
                            <th className="pl-2 py-1.5 text-right font-semibold">Cache Hit</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line/60 font-mono text-[11px]">
                          {slowEndpoints.map((ep) => {
                            const epTone: SlaLevel =
                              ep.p95_ms > 450 ? 'bad' : ep.p95_ms > 180 ? 'warn' : 'good';
                            return (
                              <tr key={ep.endpoint} className="hover:bg-surface-muted/30">
                                <td className="max-w-[260px] truncate py-1.5 pr-2 font-semibold text-ink">
                                  {ep.endpoint}
                                </td>
                                <td className="px-2 py-1.5 text-right tabular-nums text-ink-secondary">
                                  {formatExactNumber(ep.count)}
                                </td>
                                <td className="px-2 py-1.5 text-right tabular-nums text-ink-secondary">
                                  {ep.p50_ms.toFixed(1)} ms
                                </td>
                                <td className="px-2 py-1.5 text-right tabular-nums">
                                  <span
                                    className={`inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${slaBadgeClasses(
                                      epTone
                                    )}`}
                                  >
                                    {ep.p95_ms.toFixed(1)} ms
                                  </span>
                                </td>
                                <td className="pl-2 py-1.5 text-right tabular-nums text-ink-secondary">
                                  {typeof ep.cache_hit_rate_pct === 'number'
                                    ? `${ep.cache_hit_rate_pct.toFixed(1)}%`
                                    : '—'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* 2. L1 Cache Detailed Breakdown + Namespace Flush + Async Submit Queue & DB RTT */}
                <div className="grid gap-3 lg:grid-cols-2">
                  {/* L1 Cache Breakdown */}
                  <div className="space-y-2.5 rounded-xl border border-line bg-surface p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold text-ink">
                        Chi tiết Bộ nhớ đệm L1 (Byte-Weighted)
                      </h3>
                      <span className="font-mono text-[11px] font-bold tabular-nums text-ink">
                        {cacheBytesUsedMb.toFixed(2)} MB / {cacheBytesCapMb} MB ({cacheMemPct}%)
                      </span>
                    </div>

                    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          cacheMemPct >= 90 ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.max(2, cacheMemPct)}%` }}
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 text-center sm:grid-cols-5">
                      <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-2 py-1.5">
                        <p className="text-[10px] text-ink-muted">Hit</p>
                        <p className="font-mono text-xs font-bold tabular-nums text-emerald-600 dark:text-emerald-300">
                          {formatExactNumber(cacheHits)}
                        </p>
                      </div>
                      <div className="rounded-lg border border-cyan-500/25 bg-cyan-500/5 px-2 py-1.5">
                        <p className="text-[10px] text-ink-muted">SWR</p>
                        <p className="font-mono text-xs font-bold tabular-nums text-cyan-600 dark:text-cyan-300">
                          {formatExactNumber(cacheSwr)}
                        </p>
                      </div>
                      <div className="rounded-lg border border-indigo-500/25 bg-indigo-500/5 px-2 py-1.5">
                        <p className="text-[10px] text-ink-muted">Coalesced</p>
                        <p className="font-mono text-xs font-bold tabular-nums text-indigo-600 dark:text-indigo-300">
                          {formatExactNumber(cacheCoalesced)}
                        </p>
                      </div>
                      <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 px-2 py-1.5">
                        <p className="text-[10px] text-ink-muted">Miss</p>
                        <p className="font-mono text-xs font-bold tabular-nums text-amber-600 dark:text-amber-300">
                          {formatExactNumber(cacheMisses)}
                        </p>
                      </div>
                      <div className="rounded-lg border border-line bg-surface-muted/40 px-2 py-1.5">
                        <p className="text-[10px] text-ink-muted">Evicted</p>
                        <p className="font-mono text-xs font-bold tabular-nums text-ink">
                          {formatExactNumber(cacheEvictions)}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-1">
                      <p className="text-[10px] font-semibold text-ink-muted">
                        Làm mới nhanh theo nhóm (Namespace Invalidation):
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {CACHE_NAMESPACE_ACTIONS.map((ns) => (
                          <button
                            key={ns.key}
                            type="button"
                            disabled={flushingNs !== null}
                            onClick={() => void handleFlushCache(ns.key)}
                            className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-line bg-surface-muted/60 px-2.5 py-1 text-[11px] font-semibold text-ink transition hover:border-amber-500/50 hover:bg-amber-500/10 disabled:opacity-50"
                          >
                            {flushingNs === ns.key ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <RotateCcw className="h-3 w-3 text-amber-500" />
                            )}
                            {ns.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Async Submit Pipeline & MongoDB RTT */}
                  <div className="space-y-2.5 rounded-xl border border-line bg-surface p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold text-ink">
                        Hàng đợi Nộp bài nền & MongoDB Atlas RTT
                      </h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          telemetry?.db_connected
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {telemetry?.db_connected ? 'MongoDB Trực tuyến' : 'MongoDB Gián đoạn'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      <div className="rounded-lg border border-line bg-surface-muted/40 px-2.5 py-1.5">
                        <p className="text-[10px] text-ink-muted">Đang chờ</p>
                        <p className="font-mono text-xs font-bold tabular-nums text-ink">
                          {formatExactNumber(submitQueue?.pending ?? 0)}
                          <span className="ml-1 text-[9px] font-normal text-ink-muted">
                            /{submitQueue?.capacity ?? 2048}
                          </span>
                        </p>
                      </div>
                      <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-2.5 py-1.5">
                        <p className="text-[10px] text-ink-muted">Đã xử lý</p>
                        <p className="font-mono text-xs font-bold tabular-nums text-emerald-600 dark:text-emerald-300">
                          {formatExactNumber(submitQueue?.processed ?? 0)}
                        </p>
                      </div>
                      <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 px-2.5 py-1.5">
                        <p className="text-[10px] text-ink-muted">Thử lại</p>
                        <p className="font-mono text-xs font-bold tabular-nums text-amber-600 dark:text-amber-300">
                          {formatExactNumber(submitQueue?.retried ?? 0)}
                        </p>
                      </div>
                      <div
                        className={`rounded-lg border px-2.5 py-1.5 ${
                          (submitQueue?.failed ?? 0) > 0
                            ? 'border-rose-500/40 bg-rose-500/10'
                            : 'border-line bg-surface-muted/40'
                        }`}
                      >
                        <p className="text-[10px] text-ink-muted">Lỗi</p>
                        <p
                          className={`font-mono text-xs font-bold tabular-nums ${
                            (submitQueue?.failed ?? 0) > 0 ? 'text-rose-500' : 'text-ink'
                          }`}
                        >
                          {formatExactNumber(submitQueue?.failed ?? 0)}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-lg border border-line/80 bg-surface-muted/30 p-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-ink">Độ trễ vòng lặp MongoDB (RTT)</span>
                        <span className="font-mono text-[10px] text-ink-muted">
                          {formatExactNumber(dbRtt?.count ?? 0)} truy vấn gần nhất
                        </span>
                      </div>
                      <div className="mt-1.5 grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums">
                        <div>
                          <span className="block text-[10px] text-ink-muted">P50</span>
                          <strong className="text-ink">
                            {dbRtt && dbRtt.count > 0 ? `${dbRtt.p50_ms.toFixed(1)} ms` : '—'}
                          </strong>
                        </div>
                        <div>
                          <span className="block text-[10px] text-ink-muted">P95</span>
                          <strong className="text-ink">
                            {dbRtt && dbRtt.count > 0 ? `${dbRtt.p95_ms.toFixed(1)} ms` : '—'}
                          </strong>
                        </div>
                        <div>
                          <span className="block text-[10px] text-ink-muted">Trung bình</span>
                          <strong className="text-ink">
                            {dbRtt && dbRtt.count > 0 ? `${dbRtt.avg_ms.toFixed(1)} ms` : '—'}
                          </strong>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Phase 6.1: Live Online Inspector (Members vs Guests + Live Activity Table & Mobile Accordion Cards) */}
          {inspectorOpen && (
            <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-surface p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-1.5 text-xs font-bold text-ink">
                    <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-500" />
                    Trình Quan Sát Người Dùng Trực Tuyến ({filteredSessions.length} phiên)
                  </h3>
                  <p className="text-[11px] text-ink-muted">
                    Tách bạch Thành viên đã đăng nhập ({membersOnlineCount}) và Khách chưa đăng nhập ({guestsOnlineCount}) cùng trang đang mở & hành động theo thời gian thực.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['all', 'member', 'guest'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setInspectorKindFilter(k)}
                      className={`min-h-[36px] rounded-lg px-2.5 text-[11px] font-semibold md:min-h-[30px] ${
                        inspectorKindFilter === k
                          ? 'bg-accent-600 text-white'
                          : 'bg-surface-muted text-ink-secondary hover:text-ink'
                      }`}
                    >
                      {k === 'all'
                        ? `Tất cả (${onlineTotal})`
                        : k === 'member'
                        ? `Thành viên (${membersOnlineCount})`
                        : `Khách (${guestsOnlineCount})`}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => void loadOnlineInspector()}
                    className="btn-ghost min-h-[36px] px-2 md:min-h-[30px]"
                    title="Làm mới danh sách trực tuyến"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-ink-muted" />
                <input
                  className="input min-h-[40px] pl-8 text-xs md:min-h-[34px]"
                  placeholder="Lọc theo tên, trang đang mở hoặc hành động (Vd: Đang làm đề, Pomodoro, Cửa hàng)..."
                  value={inspectorSearch}
                  onChange={(e) => setInspectorSearch(e.target.value)}
                />
              </div>

              {filteredSessions.length === 0 ? (
                <p className="py-4 text-center text-[11px] text-ink-muted">
                  Hiện chưa có phiên truy cập nào khớp bộ lọc.
                </p>
              ) : (
                <>
                  {/* Mobile Expandable Accordion Cards (< 768px) */}
                  <div className="space-y-2 md:hidden">
                    {filteredSessions.map((sess) => {
                      const isExpanded = expandedSessionId === sess.session_id;
                      return (
                        <div
                          key={sess.session_id}
                          className="overflow-hidden rounded-xl border border-line bg-surface-muted/30"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSessionId(isExpanded ? null : sess.session_id)
                            }
                            className="flex min-h-[52px] w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                                    sess.kind === 'member' ? 'bg-emerald-500' : 'bg-sky-500'
                                  }`}
                                />
                                <p className="truncate font-bold text-ink">{sess.display_name}</p>
                                <span
                                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                                    sess.kind === 'member'
                                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                  }`}
                                >
                                  {sess.kind === 'member' ? 'Thành viên' : 'Khách'}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-[11px] text-ink-secondary">
                                {sess.activity_label}
                                {sess.detail ? ` · ${sess.detail}` : ''}
                              </p>
                            </div>
                            <span className="shrink-0 font-mono text-[10px] text-ink-muted">
                              {formatOnlineDuration(sess.online_seconds)}
                            </span>
                          </button>
                          {isExpanded && (
                            <div className="space-y-1.5 border-t border-line bg-surface px-3 py-2.5 text-[11px]">
                              <p className="text-ink-secondary">
                                Vai trò:{' '}
                                <strong className="text-ink">
                                  {sess.kind === 'guest' ? 'Khách vãng lai' : roleLabel(sess.role)}
                                </strong>
                              </p>
                              <p className="text-ink-secondary">
                                Trang đang mở: <strong className="text-ink">{sess.page_label}</strong>{' '}
                                <span className="font-mono text-[10px] text-ink-muted">({sess.page})</span>
                              </p>
                              <button
                                type="button"
                                onClick={() => setMobileDetailSession(sess)}
                                className="btn-secondary mt-1 min-h-[40px] w-full text-xs"
                              >
                                Mở thẻ chi tiết phiên
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Real-Time Table (>= 768px) */}
                  <div className="hidden max-h-72 overflow-auto md:block">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 z-10 border-b border-line bg-surface-muted/95 text-[11px] text-ink-muted">
                        <tr>
                          <th className="px-2.5 py-2 font-medium">Tên hiển thị / Vai trò</th>
                          <th className="px-2.5 py-2 font-medium">Trạng thái</th>
                          <th className="px-2.5 py-2 font-medium">Trang đang mở</th>
                          <th className="px-2.5 py-2 font-medium">Hành động cụ thể</th>
                          <th className="px-2.5 py-2 text-right font-medium">Thời lượng online</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {filteredSessions.map((sess) => (
                          <tr key={sess.session_id} className="hover:bg-surface-muted/25">
                            <td className="px-2.5 py-2">
                              <div className="flex items-center gap-1.5">
                                <UserRound className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                                <div className="min-w-0">
                                  <p className="truncate font-semibold text-ink">{sess.display_name}</p>
                                  <p className="text-[10px] text-ink-muted">
                                    {sess.kind === 'guest'
                                      ? 'Khách chưa đăng nhập'
                                      : `${roleLabel(sess.role)}${sess.username ? ` · @${sess.username}` : ''}`}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-2.5 py-2">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  sess.kind === 'member'
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    sess.kind === 'member' ? 'bg-emerald-500' : 'bg-sky-500'
                                  }`}
                                />
                                {sess.kind === 'member' ? 'Thành viên' : 'Khách'}
                              </span>
                            </td>
                            <td className="px-2.5 py-2">
                              <p className="font-medium text-ink">{sess.page_label}</p>
                              <p className="font-mono text-[10px] text-ink-muted">{sess.page}</p>
                            </td>
                            <td className="px-2.5 py-2 text-ink-secondary">
                              <span className="font-medium text-ink">{sess.activity_label}</span>
                              {sess.detail && (
                                <span className="ml-1 text-accent-600 dark:text-accent-400">
                                  · {sess.detail}
                                </span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-2.5 py-2 text-right font-mono tabular-nums text-ink-secondary">
                              {formatOnlineDuration(sess.online_seconds)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Mobile Bottom-Sheet Drawer for Online Session Detail */}
          {mobileDetailSession && (
            <div
              className="fixed inset-0 z-50 flex items-end bg-zinc-950/60 md:hidden"
              onClick={() => setMobileDetailSession(null)}
            >
              <div
                className="w-full space-y-3 rounded-t-3xl border-t border-line bg-surface p-5 pb-8 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-base font-bold text-ink">{mobileDetailSession.display_name}</h4>
                  <button
                    type="button"
                    onClick={() => setMobileDetailSession(null)}
                    className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <div className="space-y-1.5 text-xs text-ink-secondary">
                  <p>
                    Loại phiên:{' '}
                    <strong className="text-ink">
                      {mobileDetailSession.kind === 'member' ? 'Thành viên đã đăng nhập' : 'Khách chưa đăng nhập'}
                    </strong>
                  </p>
                  <p>
                    Vai trò:{' '}
                    <strong className="text-ink">
                      {mobileDetailSession.kind === 'guest'
                        ? 'Khách'
                        : roleLabel(mobileDetailSession.role)}
                    </strong>
                  </p>
                  <p>
                    Trang đang mở:{' '}
                    <strong className="text-ink">{mobileDetailSession.page_label}</strong> (
                    {mobileDetailSession.page})
                  </p>
                  <p>
                    Hành động cụ thể:{' '}
                    <strong className="text-ink">
                      {mobileDetailSession.activity_label}
                      {mobileDetailSession.detail ? ` · ${mobileDetailSession.detail}` : ''}
                    </strong>
                  </p>
                  <p>
                    Thời lượng online:{' '}
                    <strong className="font-mono text-ink">
                      {formatOnlineDuration(mobileDetailSession.online_seconds)}
                    </strong>
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Per-Key Gemini API Pool Health Grid */}
          {telemetry?.gemini_pool && (
            <div className="space-y-2 rounded-xl border border-line bg-surface-muted/35 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                  <KeyRound className="h-3.5 w-3.5 text-accent-600" />
                  Trạng thái từng Gemini API Key ({telemetry.gemini_pool.total} khóa)
                </span>
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-bold text-emerald-700 dark:text-emerald-300">
                    Khỏe: {telemetry.gemini_pool.healthy}
                  </span>
                  <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 font-bold text-amber-700 dark:text-amber-300">
                    Tạm nghỉ: {telemetry.gemini_pool.cooldown}
                  </span>
                  <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 font-bold text-rose-700 dark:text-rose-300">
                    Lỗi: {telemetry.gemini_pool.dead}
                  </span>
                </div>
              </div>
              {geminiKeys.length > 0 && (
                <div className="grid gap-2 pt-1 sm:grid-cols-2 lg:grid-cols-3">
                  {geminiKeys.map((k) => {
                    const st = (k.status || '').toUpperCase();
                    const pillCls =
                      st === 'HEALTHY'
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : st === 'COOLDOWN'
                        ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                        : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300';
                    return (
                      <div
                        key={k.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-mono text-[11px] font-bold text-ink">
                            {k.masked_key}
                          </p>
                          <p className="text-[10px] text-ink-muted">
                            {k.success_count} OK · {k.error_count} lỗi ·{' '}
                            {k.avg_latency_ms > 0 ? `${Math.round(k.avg_latency_ms)}ms` : '—'}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[9px] font-bold ${pillCls}`}
                        >
                          {st === 'HEALTHY' ? 'TỐT' : st === 'COOLDOWN' ? 'NGHỈ' : 'LỖI'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Live Audit Log Stream */}
          <div className="space-y-2 rounded-xl border border-line bg-surface p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                <History className="h-3.5 w-3.5 text-accent-600" />
                Luồng Nhật ký Quản trị Trực tiếp ({liveAudits.length})
              </span>
              <span className="text-[10px] text-ink-muted">Tự động cập nhật thời gian thực</span>
            </div>
            {liveAudits.length === 0 ? (
              <p className="py-3 text-center text-[11px] text-ink-muted">
                Chưa có sự kiện quản trị nào được ghi nhận gần đây.
              </p>
            ) : (
              <div className="max-h-44 space-y-1 overflow-y-auto pr-1">
                {liveAudits.slice(0, 12).map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line/70 bg-surface-muted/35 px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="rounded bg-accent-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-accent-700 dark:text-accent-300">
                        {a.action}
                      </span>{' '}
                      <span className="font-semibold text-ink">{a.actor_name}</span>
                      <span className="text-ink-muted"> — {a.reason}</span>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-ink-muted">
                      {formatDateTime(a.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
};

// =========================================================================
// 2C. LIVE SERVER EVENTS MANAGER PANEL (CREATE / SCHEDULE / MULTIPLIER / TOAST)
// =========================================================================

const EVENT_TYPE_OPTIONS: Array<{ value: ServerEventType; label: string }> = [
  { value: 'multiplier', label: 'Nhân thưởng MLC / MLD (2x Weekend)' },
  { value: 'leaderboard_race', label: 'Đua Top Bảng xếp hạng / Đề thi' },
  { value: 'limited_drop', label: 'Mở bán Kho báu Hữu hạn SSS' },
  { value: 'seasonal_quest', label: 'Sự kiện Nhiệm vụ theo mùa' },
  { value: 'reward_gift', label: 'Quà tặng Sự kiện (Nhận trực tiếp)' },
];

export const AdminEventsManagerPanel: React.FC = () => {
  const toast = useToast();
  const [events, setEvents] = useState<ServerEventDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [eventType, setEventType] = useState<ServerEventType>('multiplier');
  const [badgeLabel, setBadgeLabel] = useState('SỰ KIỆN HOT');
  const [bannerTheme, setBannerTheme] = useState('aurora');
  const [mlcMultiplier, setMlcMultiplier] = useState(2);
  const [mldMultiplier, setMldMultiplier] = useState(1);
  const [rewardMlc, setRewardMlc] = useState(200);
  const [rewardMld, setRewardMld] = useState(2);
  const [rewardItemsRaw, setRewardItemsRaw] = useState('');
  const [startsAtLocal, setStartsAtLocal] = useState('');
  const [endsAtLocal, setEndsAtLocal] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [broadcastToast, setBroadcastToast] = useState(true);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listAdminEvents();
      setEvents(res.items || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được danh sách Sự kiện Server.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const applySchedulePreset = (durationHours: number) => {
    const now = new Date();
    const end = new Date(now.getTime() + durationHours * 3600_000);
    const toLocal = (d: Date) =>
      new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
    setStartsAtLocal(toLocal(now));
    setEndsAtLocal(toLocal(end));
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      toast.warning('Vui lòng nhập tiêu đề và mô tả sự kiện.');
      return;
    }
    setSubmitting(true);
    try {
      const startsMs = startsAtLocal ? new Date(startsAtLocal).getTime() : Date.now();
      const endsMs = endsAtLocal
        ? new Date(endsAtLocal).getTime()
        : startsMs + 72 * 3600_000;
      const rewardItems = rewardItemsRaw
        .split(/[,\n;]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      await createAdminEvent({
        title: title.trim(),
        description: description.trim(),
        event_type: eventType,
        badge_label: badgeLabel.trim() || 'SỰ KIỆN',
        banner_theme: bannerTheme,
        mlc_multiplier: Math.max(1, Math.min(5, Number(mlcMultiplier) || 1)),
        mld_multiplier: Math.max(1, Math.min(5, Number(mldMultiplier) || 1)),
        reward_mlc: Math.max(0, Math.round(Number(rewardMlc) || 0)),
        reward_mld: Math.max(0, Math.round(Number(rewardMld) || 0)),
        reward_items: rewardItems,
        starts_at: new Date(startsMs).toISOString(),
        starts_at_ms: startsMs,
        ends_at: new Date(endsMs).toISOString(),
        ends_at_ms: endsMs,
        is_active: isActive,
        broadcast_toast: broadcastToast,
      });

      if (broadcastToast) {
        await createAdminBroadcast({
          level: 'event',
          title: title.trim(),
          message: `${description.trim()}${mlcMultiplier > 1 ? ` · x${mlcMultiplier} MLC` : ''}${
            mldMultiplier > 1 ? ` · x${mldMultiplier} MLD` : ''
          }`,
        }).catch(() => {});
      }

      toast.success('Đã khởi tạo Sự kiện Server mới thành công!');
      setTitle('');
      setDescription('');
      setRewardItemsRaw('');
      await loadEvents();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể tạo Sự kiện Server.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleEventActive = async (ev: ServerEventDoc) => {
    setBusyId(ev.id);
    try {
      const next = !ev.is_active;
      await updateAdminEvent(ev.id, { is_active: next });
      setEvents((prev) => prev.map((it) => (it.id === ev.id ? { ...it, is_active: next } : it)));
      toast.success(next ? `Đã BẬT sự kiện "${ev.title}".` : `Đã TẠM DỪNG sự kiện "${ev.title}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể đổi trạng thái sự kiện.');
    } finally {
      setBusyId(null);
    }
  };

  const handleBroadcastEventToast = async (ev: ServerEventDoc) => {
    setBusyId(ev.id);
    try {
      await createAdminBroadcast({
        level: 'event',
        title: ev.title,
        message: `${ev.description}${ev.mlc_multiplier > 1 ? ` · Nhân ${ev.mlc_multiplier}x MLC` : ''}${
          ev.mld_multiplier > 1 ? ` · Nhân ${ev.mld_multiplier}x MLD` : ''
        }`,
      });
      toast.success(`Đã phát Global Toast thông báo sự kiện "${ev.title}" tới toàn bộ người dùng!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể phát thông báo sự kiện.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteEvent = async (ev: ServerEventDoc) => {
    if (!window.confirm(`Xóa vĩnh viễn sự kiện "${ev.title}"?`)) return;
    setBusyId(ev.id);
    try {
      await deleteAdminEvent(ev.id);
      setEvents((prev) => prev.filter((it) => it.id !== ev.id));
      toast.success(`Đã xóa sự kiện "${ev.title}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể xóa sự kiện.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5 text-xs">
      <form onSubmit={handleCreateEvent} className="card space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-ink">
              <Flame className="h-4 w-4 text-amber-500" />
              Khởi tạo Sự kiện Server (Live Events Manager)
            </h2>
            <p className="text-[11px] text-ink-muted">
              Hỗ trợ nhân 2x MLC/MLD, đặt lịch bắt đầu – kết thúc, phát quà nhận trực tiếp và phát Global Toast tức thì.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: '24 giờ', h: 24 },
              { label: 'Cuối tuần 48h', h: 48 },
              { label: '7 ngày', h: 168 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => applySchedulePreset(p.h)}
                className="rounded-lg border border-line bg-surface-muted px-2.5 py-1 text-[10px] font-bold text-ink-secondary hover:bg-surface hover:text-ink"
              >
                <Calendar className="mr-1 inline h-3 w-3" />
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="label">Tiêu đề sự kiện</label>
            <input
              className="input text-xs"
              placeholder="VD: Cuối Tuần Bùng Nổ x2 MLC & Quà Kim Cương Tri Thức"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="label">Loại sự kiện</label>
            <select
              value={eventType}
              onChange={(e) => setEventType(e.target.value as ServerEventType)}
              className="input text-xs"
            >
              {EVENT_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="label">Mô tả chi tiết hiển thị tại Trang Sự kiện</label>
          <textarea
            rows={2}
            className="input text-xs"
            placeholder="Mô tả thể lệ, phần thưởng và quyền lợi cho học sinh tham gia..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label className="label">Hệ số nhân MLC</label>
            <input
              type="number"
              step="0.5"
              min={1}
              max={5}
              className="input font-mono text-xs"
              value={mlcMultiplier}
              onChange={(e) => setMlcMultiplier(Number(e.target.value) || 1)}
            />
          </div>
          <div>
            <label className="label">Hệ số nhân MLD</label>
            <input
              type="number"
              step="0.5"
              min={1}
              max={5}
              className="input font-mono text-xs"
              value={mldMultiplier}
              onChange={(e) => setMldMultiplier(Number(e.target.value) || 1)}
            />
          </div>
          <div>
            <label className="label">Quà MLC nhận ngay</label>
            <input
              type="number"
              min={0}
              className="input font-mono text-xs"
              value={rewardMlc}
              onChange={(e) => setRewardMlc(Number(e.target.value) || 0)}
            />
          </div>
          <div>
            <label className="label">Quà MLD nhận ngay</label>
            <input
              type="number"
              min={0}
              className="input font-mono text-xs"
              value={rewardMld}
              onChange={(e) => setRewardMld(Number(e.target.value) || 0)}
            />
          </div>
          <div>
            <label className="label">Nhãn nổi bật</label>
            <input
              className="input text-xs"
              value={badgeLabel}
              onChange={(e) => setBadgeLabel(e.target.value)}
              placeholder="x2 CUỐI TUẦN"
            />
          </div>
          <div>
            <label className="label">Chủ đề Banner</label>
            <select
              value={bannerTheme}
              onChange={(e) => setBannerTheme(e.target.value)}
              className="input text-xs"
            >
              <option value="aurora">Cực Quang (Aurora)</option>
              <option value="solar">Hoàng Kim (Solar)</option>
              <option value="cyber">Neon Tương Lai</option>
              <option value="sakura">Hoa Anh Đào</option>
              <option value="cosmic">Ngân Hà Vô Cực</option>
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="label">Bắt đầu</label>
            <input
              type="datetime-local"
              value={startsAtLocal}
              onChange={(e) => setStartsAtLocal(e.target.value)}
              className="input text-xs"
            />
          </div>
          <div>
            <label className="label">Kết thúc</label>
            <input
              type="datetime-local"
              value={endsAtLocal}
              onChange={(e) => setEndsAtLocal(e.target.value)}
              className="input text-xs"
            />
          </div>
          <div>
            <label className="label">Mã vật phẩm tặng kèm (tùy chọn, phân cách dấu phẩy)</label>
            <input
              className="input font-mono text-xs"
              value={rewardItemsRaw}
              onChange={(e) => setRewardItemsRaw(e.target.value)}
              placeholder="VD: badge_vuong_mien_vang"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-secondary">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded accent-accent-600"
              />
              Kích hoạt ngay sau khi tạo
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-secondary">
              <input
                type="checkbox"
                checked={broadcastToast}
                onChange={(e) => setBroadcastToast(e.target.checked)}
                className="h-4 w-4 rounded accent-amber-500"
              />
              Phát thông báo nổi (Global Toast) cho toàn bộ người dùng
            </label>
          </div>

          <button type="submit" disabled={submitting} className="btn-accent text-xs font-semibold">
            {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Tạo Sự kiện Server
          </button>
        </div>
      </form>

      {/* Active & Scheduled Events List */}
      <section className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <p className="text-sm font-bold text-ink">Danh sách Sự kiện Server ({events.length})</p>
          <button type="button" onClick={() => void loadEvents()} className="btn-ghost px-2 py-1 text-xs">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {loading ? (
          <p className="px-4 py-8 text-center text-ink-muted">Đang tải danh sách sự kiện...</p>
        ) : events.length === 0 ? (
          <p className="px-4 py-8 text-center text-ink-muted">
            Chưa có Sự kiện Server nào. Hãy tạo sự kiện mới ở biểu mẫu phía trên.
          </p>
        ) : (
          <div className="divide-y divide-line">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-surface-muted/25"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        ev.is_active
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-surface-muted text-ink-muted'
                      }`}
                    >
                      {ev.is_active ? 'ĐANG BẬT' : 'ĐÃ TẮT'}
                    </span>
                    {ev.badge_label && (
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                        {ev.badge_label}
                      </span>
                    )}
                    <p className="font-bold text-ink">{ev.title}</p>
                  </div>
                  <p className="text-[11px] text-ink-muted">{ev.description}</p>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-ink-secondary">
                    {ev.mlc_multiplier > 1 && (
                      <span className="font-bold text-amber-600">x{ev.mlc_multiplier} MLC</span>
                    )}
                    {ev.mld_multiplier > 1 && (
                      <span className="font-bold text-sky-600 dark:text-cyan-400">
                        x{ev.mld_multiplier} MLD
                      </span>
                    )}
                    {ev.reward_mlc > 0 && <span>Quà: +{formatExactNumber(ev.reward_mlc)} MLC</span>}
                    {ev.reward_mld > 0 && <span>+{ev.reward_mld} MLD</span>}
                    {ev.starts_at && <span>Từ: {formatDateTime(ev.starts_at)}</span>}
                    {ev.ends_at && <span>Đến: {formatDateTime(ev.ends_at)}</span>}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busyId === ev.id}
                    onClick={() => void handleToggleEventActive(ev)}
                    className={`min-h-[32px] rounded-lg px-3 text-[11px] font-semibold ${
                      ev.is_active
                        ? 'border border-amber-400/50 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700'
                    }`}
                  >
                    {ev.is_active ? 'Tạm dừng' : 'Kích hoạt'}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === ev.id}
                    onClick={() => void handleBroadcastEventToast(ev)}
                    className="btn-secondary min-h-[32px] px-2.5 text-[11px]"
                    title="Phát thông báo toàn hệ thống ngay"
                  >
                    <Megaphone className="h-3.5 w-3.5" /> Phát Toast
                  </button>
                  <button
                    type="button"
                    disabled={busyId === ev.id}
                    onClick={() => void handleDeleteEvent(ev)}
                    className="btn-ghost h-8 px-2 text-rose-600"
                    title="Xóa sự kiện"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

// =========================================================================
// 3. SYSTEM OPERATIONS (TELEMETRY, BROADCAST, HARD MAINTENANCE & CONTENT)
// =========================================================================

export const AdminSystemOpsPanel: React.FC<{
  hideTelemetry?: boolean;
  hideContentGovernance?: boolean;
  onlyContentKind?: 'exams' | 'library';
}> = ({ hideTelemetry = false, hideContentGovernance = false, onlyContentKind }) => {
  const toast = useToast();
  const [broadcasts, setBroadcasts] = useState<SystemBroadcastItem[]>([]);
  const [maintenance, setMaintenance] = useState(false);
  const [maintenanceScope, setMaintenanceScope] = useState<MaintenanceScope>('all');
  const [maintenanceMsg, setMaintenanceMsg] = useState('');
  const [estimatedEndAt, setEstimatedEndAt] = useState('');
  const [graceMinutes, setGraceMinutes] = useState(10);
  const [savingMaintenance, setSavingMaintenance] = useState(false);
  const [sendingWarning, setSendingWarning] = useState(false);

  const [level, setLevel] = useState<'info' | 'maintenance' | 'event'>('info');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');

  const [contentKind, setContentKind] = useState<'exams' | 'library'>(onlyContentKind || 'exams');
  const [contentQuery, setContentQuery] = useState('');
  const [contentItems, setContentItems] = useState<Array<Record<string, unknown>>>([]);

  const activeKind = onlyContentKind || contentKind;

  const loadOps = useCallback(async () => {
    try {
      const [bcRes, cntRes] = await Promise.all([
        onlyContentKind ? Promise.resolve(null) : getAdminBroadcasts(),
        hideContentGovernance
          ? Promise.resolve(null)
          : getAdminContentModeration(activeKind, contentQuery || undefined),
      ]);
      if (bcRes) {
        setBroadcasts(bcRes.items || []);
        setMaintenance(Boolean(bcRes.maintenance_mode));
        setMaintenanceMsg(bcRes.maintenance_message || '');
      }
      if (cntRes) {
        setContentItems(cntRes.items || []);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được dữ liệu vận hành.');
    }
  }, [activeKind, contentQuery, hideContentGovernance, onlyContentKind, toast]);

  useEffect(() => {
    void loadOps();
  }, [loadOps]);

  const applyDurationPreset = (minutes: number) => {
    const dt = new Date(Date.now() + minutes * 60_000);
    const localIso = new Date(dt.getTime() - dt.getTimezoneOffset() * 60_000)
      .toISOString()
      .slice(0, 16);
    setEstimatedEndAt(localIso);
  };

  const handleToggleMaintenance = async () => {
    setSavingMaintenance(true);
    try {
      const nextEnabled = !maintenance;
      const res = await setMaintenanceMode({
        enabled: nextEnabled,
        scope: maintenanceScope,
        reason: maintenanceMsg.trim(),
        estimated_end_at:
          nextEnabled && estimatedEndAt ? new Date(estimatedEndAt).toISOString() : null,
        allow_active_exam_grace_minutes: Math.max(0, Math.min(60, graceMinutes || 0)),
      });
      setMaintenance(res.maintenance_mode);
      toast.success(
        res.maintenance_mode
          ? 'Đã BẬT Chế độ Bảo trì Khóa Cứng — mọi người dùng không phải Quản trị viên đã được chuyển sang màn hình bảo trì!'
          : 'Đã TẮT Chế độ Bảo trì — hệ thống hoạt động trở lại bình thường.'
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi cập nhật bảo trì.');
    } finally {
      setSavingMaintenance(false);
    }
  };

  const handleBroadcast5MinWarning = async () => {
    setSendingWarning(true);
    try {
      await broadcastMaintenanceWarning({
        minutes: 5,
        scope: maintenanceScope,
        reason:
          maintenanceMsg.trim() ||
          'Hệ thống sẽ bảo trì nâng cấp sau 5 phút. Thí sinh đang làm bài vui lòng nộp bài trước giờ bảo trì!',
      });
      toast.success('Đã phát cảnh báo bảo trì 5 phút tới toàn bộ người dùng đang trực tuyến!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể gửi cảnh báo bảo trì lúc này.');
    } finally {
      setSendingWarning(false);
    }
  };

  const handleCreateBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    try {
      await createAdminBroadcast({ level, title: title.trim(), message: message.trim() });
      toast.success('Đã phát Thông báo toàn hệ thống!');
      setTitle('');
      setMessage('');
      void loadOps();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể phát thông báo.');
    }
  };

  const handleHideBroadcast = async (id: string) => {
    try {
      await deleteAdminBroadcast(id);
      toast.info('Đã ẩn banner thông báo.');
      void loadOps();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi ẩn thông báo.');
    }
  };

  const handleQuickContentToggle = async (
    id: string,
    patch: { is_published?: boolean; is_verified?: boolean; is_hidden?: boolean }
  ) => {
    try {
      await patchAdminContentModeration(activeKind, id, patch);
      toast.success('Đã cập nhật trạng thái nội dung.');
      void loadOps();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi cập nhật nội dung.');
    }
  };

  return (
    <div className="space-y-5 text-xs">
      {!hideTelemetry && !onlyContentKind && <AdminLiveTelemetryPanel />}

      {!onlyContentKind && (
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Global Broadcast Banner Composer */}
        <form onSubmit={handleCreateBroadcast} className="card space-y-3 p-5 lg:col-span-6">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-ink">
            <Megaphone className="h-4 w-4 text-accent-600" />
            Thông báo toàn hệ thống (Global Broadcast Banner)
          </h2>
          <div className="grid gap-2 sm:grid-cols-3">
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value as 'info' | 'maintenance' | 'event')}
              className="input text-xs"
            >
              <option value="info">Thông tin</option>
              <option value="event">Sự kiện</option>
              <option value="maintenance">Cảnh báo / Bảo trì</option>
            </select>
            <input
              className="input text-xs sm:col-span-2"
              placeholder="Tiêu đề ngắn gọn..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <input
            className="input text-xs"
            placeholder="Nội dung hiển thị trên thanh đầu trang cho toàn bộ người dùng..."
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            required
          />
          <button type="submit" className="btn-accent text-xs">
            <Sparkles className="h-3.5 w-3.5" /> Phát Banner ngay
          </button>

          {broadcasts.length > 0 && (
            <div className="space-y-1.5 border-t border-line pt-3">
              {broadcasts.slice(0, 5).map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface-muted/40 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink">
                      [{b.level.toUpperCase()}] {b.title}
                    </p>
                    <p className="truncate text-[11px] text-ink-muted">{b.message}</p>
                  </div>
                  {b.is_active ? (
                    <button
                      type="button"
                      onClick={() => void handleHideBroadcast(b.id)}
                      className="btn-ghost shrink-0 px-2 py-1 text-[11px] text-rose-600"
                    >
                      Tắt
                    </button>
                  ) : (
                    <span className="text-[10px] text-ink-muted">Đã tắt</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </form>

        {/* Hard Maintenance Lock Mode Panel */}
        <div className="card space-y-3 p-5 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-ink">
              <Wrench className="h-4 w-4 text-rose-500" />
              Chế độ Bảo trì Khóa Cứng
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                maintenance
                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {maintenance ? 'ĐANG KHÓA BẢO TRÌ' : 'Đang hoạt động'}
            </span>
          </div>

          <p className="text-[11px] text-ink-muted">
            Khóa cứng toàn bộ truy cập người dùng (trừ Quản trị viên) với màn hình đếm ngược thời gian thực qua SSE.
          </p>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <div>
              <label className="label">Phạm vi bảo trì</label>
              <select
                value={maintenanceScope}
                onChange={(e) => setMaintenanceScope(e.target.value as MaintenanceScope)}
                className="input text-xs"
              >
                <option value="all">Toàn hệ thống</option>
                <option value="exams">Phòng thi</option>
                <option value="shop">Cửa hàng</option>
                <option value="community">Cộng đồng</option>
              </select>
            </div>
            <div>
              <label className="label">Ân hạn bài thi đang làm (phút)</label>
              <input
                type="number"
                min={0}
                max={60}
                value={graceMinutes}
                onChange={(e) => setGraceMinutes(Number(e.target.value) || 0)}
                className="input font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="label m-0">Thời điểm dự kiến mở lại</label>
              <div className="flex items-center gap-1">
                {[
                  { label: '15p', mins: 15 },
                  { label: '30p', mins: 30 },
                  { label: '1h', mins: 60 },
                  { label: '2h', mins: 120 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyDurationPreset(preset.mins)}
                    className="rounded-md border border-line bg-surface-muted px-2 py-0.5 text-[10px] font-bold text-ink-secondary hover:bg-surface hover:text-ink"
                  >
                    +{preset.label}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="datetime-local"
              value={estimatedEndAt}
              onChange={(e) => setEstimatedEndAt(e.target.value)}
              className="input text-xs"
            />
          </div>

          <div>
            <label className="label">Lý do hiển thị trên Trang Bảo trì</label>
            <textarea
              rows={2}
              className="input text-xs"
              value={maintenanceMsg}
              onChange={(e) => setMaintenanceMsg(e.target.value)}
              placeholder="VD: Nâng cấp cơ sở dữ liệu & tối ưu tốc độ nộp bài thi..."
            />
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              disabled={sendingWarning}
              onClick={() => void handleBroadcast5MinWarning()}
              className="btn-secondary flex-1 justify-center py-2 text-xs font-semibold text-amber-700 dark:text-amber-300"
            >
              {sendingWarning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <BellRing className="h-3.5 w-3.5" />
              )}
              Gửi cảnh báo bảo trì 5 phút
            </button>

            <button
              type="button"
              disabled={savingMaintenance}
              onClick={() => void handleToggleMaintenance()}
              className={`flex-1 rounded-xl px-4 py-2.5 text-xs font-bold text-white transition-colors disabled:opacity-60 ${
                maintenance ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {savingMaintenance
                ? 'Đang cập nhật...'
                : maintenance
                ? 'Đang BẬT — Bấm để TẮT Bảo trì'
                : 'Bật Bảo trì Khóa Cứng'}
            </button>
          </div>
        </div>
      </div>
      )}

      {/* Quick Content Governance */}
      {!hideContentGovernance && (
      <section className="card space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-ink">
            <Activity className="h-4 w-4 text-indigo-500" />
            {onlyContentKind === 'library'
              ? 'Kiểm duyệt Thư viện Mô phỏng & Học liệu Dùng chung'
              : 'Quản trị Nội dung nhanh (Đề thi & Học liệu Mô phỏng)'}
          </h2>
          <div className="flex items-center gap-2">
            {!onlyContentKind && (
              <select
                value={contentKind}
                onChange={(e) => setContentKind(e.target.value as 'exams' | 'library')}
                className="input h-8 text-xs"
              >
                <option value="exams">Kho Đề thi</option>
                <option value="library">Thư viện Mô phỏng</option>
              </select>
            )}
            <input
              className="input h-8 w-44 text-xs"
              placeholder="Lọc theo tiêu đề..."
              value={contentQuery}
              onChange={(e) => setContentQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="divide-y divide-line">
          {contentItems.length === 0 ? (
            <p className="py-6 text-center text-ink-muted">Không có học liệu nào khớp bộ lọc.</p>
          ) : (
            contentItems.slice(0, 40).map((it) => {
              const id = String(it.id || '');
              const isPub = Boolean(it.is_published);
              const isVer = Boolean(it.is_verified);
              const isHid = Boolean(it.is_hidden);
              return (
                <div key={id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-ink">{String(it.title || 'Không tiêu đề')}</p>
                    <p className="text-[11px] text-ink-muted">
                      {String(it.subject || 'Chung')}
                      {it.share_code ? ` · Mã ${String(it.share_code)}` : ''}
                      {it.creator_name ? ` · ${String(it.creator_name)}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {activeKind === 'exams' ? (
                      <button
                        type="button"
                        onClick={() => void handleQuickContentToggle(id, { is_published: !isPub })}
                        className="btn-secondary px-2.5 py-1 text-[11px]"
                      >
                        {isPub ? (
                          <>
                            <EyeOff className="h-3 w-3" /> Ẩn đề
                          </>
                        ) : (
                          <>
                            <Eye className="h-3 w-3" /> Hiện đề
                          </>
                        )}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleQuickContentToggle(id, { is_verified: !isVer })}
                          className="btn-secondary px-2.5 py-1 text-[11px]"
                        >
                          <CheckCircle2 className="h-3 w-3" /> {isVer ? 'Bỏ duyệt' : 'Duyệt chuẩn'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleQuickContentToggle(id, { is_hidden: !isHid })}
                          className="btn-secondary px-2.5 py-1 text-[11px]"
                        >
                          {isHid ? 'Hiện lại' : 'Ẩn'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
      )}
    </div>
  );
};

// =========================================================================
// 4. USER SECURITY, WALLET INSPECTOR & 1-CLICK SNAPSHOT RESTORE MODAL
// =========================================================================

export const AdminUserSecurityModal: React.FC<{
  user: User | null;
  onClose: () => void;
}> = ({ user, onClose }) => {
  const toast = useToast();
  const [wallet, setWallet] = useState<UserWallet | null>(null);
  const [ledger, setLedger] = useState<RewardLedgerEntry[]>([]);
  const [snapshots, setSnapshots] = useState<ProfileSnapshotItem[]>([]);
  const [loading, setLoading] = useState(false);

  const loadDetails = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [wlRes, snapRes] = await Promise.all([
        getAdminUserWalletLedger(user.id),
        getAdminUserSnapshots(user.id),
      ]);
      setWallet(wlRes.wallet);
      setLedger(wlRes.ledger || []);
      setSnapshots(snapRes.items || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được hồ sơ bảo mật.');
    } finally {
      setLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    void loadDetails();
  }, [loadDetails]);

  if (!user) return null;

  const handleForceLogout = async () => {
    try {
      const res = await revokeAdminUserSessions(user.id, 'Quản trị viên thu hồi phiên đăng nhập');
      toast.success(res.message || 'Đã đăng xuất toàn bộ thiết bị.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể thu hồi phiên.');
    }
  };

  const handleRestoreSnap = async (snapId: string) => {
    try {
      const res = await restoreAdminUserSnapshot(user.id, snapId);
      toast.success(res.message || 'Đã khôi phục hồ sơ từ bản sao!');
      void loadDetails();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Khôi phục thất bại.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-zinc-950/60 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-line bg-surface text-xs text-ink shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div>
            <h3 className="text-sm font-bold text-ink">
              Ví, Nhật ký Giao dịch & Khôi phục Hồ sơ — {user.full_name}
            </h3>
            <p className="text-[11px] text-ink-muted">
              @{user.username} · {roleLabel(user.role)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleForceLogout()}
              className="btn-secondary px-2.5 py-1.5 text-[11px] text-rose-600"
            >
              <LogOut className="h-3.5 w-3.5" /> Đăng xuất mọi thiết bị
            </button>
            <button type="button" onClick={onClose} className="rounded-lg p-1.5 hover:bg-surface-muted">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {loading && !wallet ? (
            <p className="py-8 text-center text-ink-muted">Đang tải dữ liệu ví và bản sao...</p>
          ) : (
            <>
              {wallet && (
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-line bg-surface-muted/40 p-3">
                    <p className="text-[11px] text-ink-muted">Xu Học tập</p>
                    <p className="font-mono text-base font-bold text-amber-600">
                      {formatExactNumber(wallet.balance)} MLC
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-surface-muted/40 p-3">
                    <p className="text-[11px] text-ink-muted">Kim Cương Tri Thức</p>
                    <p className="font-mono text-base font-bold text-sky-600 dark:text-cyan-400">
                      {formatExactNumber(wallet.mld_balance ?? wallet.mlg_balance ?? 0)} MLD
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-surface-muted/40 p-3">
                    <p className="text-[11px] text-ink-muted">Vật phẩm / Chuỗi</p>
                    <p className="font-mono text-base font-bold text-ink">
                      {wallet.owned_items.length} đồ · {wallet.daily_streak} ngày
                    </p>
                  </div>
                </div>
              )}

              {/* Profile Snapshot 1-Click Recovery */}
              <div className="space-y-2">
                <h4 className="flex items-center gap-1.5 font-bold text-ink">
                  <RotateCcw className="h-4 w-4 text-accent-600" />
                  Bản sao dự phòng Hồ sơ ({snapshots.length})
                </h4>
                {snapshots.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line p-4 text-center text-ink-muted">
                    Chưa có bản sao tự động nào (hệ thống tự chụp trước các thay đổi lớn).
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {snapshots.slice(0, 8).map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface p-2.5"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-ink">
                            {formatDateTime(s.created_at)} · <span className="text-ink-muted">{s.trigger}</span>
                          </p>
                          <p className="text-[11px] text-ink-muted">
                            {formatExactNumber(s.wallet_balance_mlc)} MLC ·{' '}
                            {formatExactNumber(s.wallet_balance_mld ?? s.wallet_balance_mlg)} MLD ·{' '}
                            {s.owned_items.length} vật phẩm · Chuỗi {s.daily_streak} ngày
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleRestoreSnap(s.id)}
                          className="btn-accent shrink-0 px-3 py-1.5 text-[11px]"
                        >
                          Khôi phục 1-click
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Dual-Currency Ledger */}
              <div className="space-y-2">
                <h4 className="flex items-center gap-1.5 font-bold text-ink">
                  <History className="h-4 w-4 text-emerald-500" />
                  Lịch sử biến động ví ({ledger.length})
                </h4>
                <div className="max-h-56 space-y-1 overflow-y-auto">
                  {ledger.map((row) => (
                    <div
                      key={row.id}
                      className="flex items-center justify-between rounded-lg border border-line bg-surface-muted/30 px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-ink">{row.reason}</p>
                        <p className="text-[10px] text-ink-muted">{formatDateTime(row.created_at)}</p>
                      </div>
                      <div className="shrink-0 text-right font-mono font-bold">
                        {row.delta_mlc !== 0 && (
                          <span className={row.delta_mlc > 0 ? 'text-emerald-600' : 'text-rose-600'}>
                            {row.delta_mlc > 0 ? '+' : ''}
                            {formatExactNumber(row.delta_mlc)} MLC
                          </span>
                        )}
                        {(row.delta_mld ?? row.delta_mlg) !== 0 && (
                          <span className="ml-2 text-sky-600 dark:text-cyan-400">
                            {(row.delta_mld ?? row.delta_mlg) > 0 ? '+' : ''}
                            {row.delta_mld ?? row.delta_mlg} MLD
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// 5. LIVE SHOP CRUD MANAGER PANEL (PRICE MLC/MLD, RARITY, SECTION, ACTIVE, TIER)
// =========================================================================

export const AdminShopCrudPanel: React.FC = () => {
  const toast = useToast();
  const [items, setItems] = useState<AdminShopItemRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [sectionFilter, setSectionFilter] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, AdminShopItemRecord>>({});
  const [showNewForm, setShowNewForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newItem, setNewItem] = useState<Omit<AdminShopItemRecord, 'updated_at'>>({
    id: '',
    name: '',
    description: '',
    category: 'avatar_frames',
    shop_section: 'profile_prestige',
    rarity: 'epic',
    price_mlc: 350,
    price_mld: 0,
    max_tier: 4,
    is_active: true,
  });

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listAdminShopItems({
        q: query.trim() || undefined,
        section: sectionFilter || undefined,
      });
      const list = Array.isArray(res?.items) ? res.items : [];
      setItems(list);
      const map: Record<string, AdminShopItemRecord> = {};
      for (const it of list) map[it.id] = { ...it };
      setDrafts(map);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được danh mục Cửa hàng.');
    } finally {
      setLoading(false);
    }
  }, [query, sectionFilter, toast]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  const updateDraft = (id: string, patch: Partial<AdminShopItemRecord>) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || items.find((i) => i.id === id)!), ...patch },
    }));
  };

  const handleSaveRow = async (id: string) => {
    const draft = drafts[id];
    if (!draft) return;
    setSavingId(id);
    try {
      await updateAdminShopItem(id, {
        price_mlc: Math.max(0, Math.round(draft.price_mlc || 0)),
        price_mld: Math.max(0, Math.round(draft.price_mld || 0)),
        rarity: draft.rarity,
        shop_section: draft.shop_section,
        is_active: Boolean(draft.is_active),
        max_tier: Math.max(1, Math.min(4, Math.round(draft.max_tier || 1))),
      });
      setItems((prev) => prev.map((it) => (it.id === id ? { ...draft } : it)));
      toast.success(`Đã lưu thay đổi cho vật phẩm "${draft.name}"!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể lưu vật phẩm.');
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteRow = async (item: AdminShopItemRecord) => {
    if (!window.confirm(`Xóa vĩnh viễn vật phẩm "${item.name}" (${item.id}) khỏi cửa hàng?`)) {
      return;
    }
    setDeletingId(item.id);
    try {
      await deleteAdminShopItem(item.id);
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      toast.success(`Đã xóa vật phẩm "${item.name}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể xóa vật phẩm.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItem.id.trim() || !newItem.name.trim()) return;
    setCreating(true);
    try {
      await createAdminShopItem({
        ...newItem,
        id: newItem.id.trim(),
        name: newItem.name.trim(),
        price_mlc: Math.max(0, Math.round(newItem.price_mlc || 0)),
        price_mld: Math.max(0, Math.round(newItem.price_mld || 0)),
        max_tier: Math.max(1, Math.min(4, Math.round(newItem.max_tier || 1))),
      });
      toast.success(`Đã thêm vật phẩm mới "${newItem.name}" vào Cửa hàng!`);
      setShowNewForm(false);
      setNewItem({
        id: '',
        name: '',
        description: '',
        category: 'avatar_frames',
        shop_section: 'profile_prestige',
        rarity: 'epic',
        price_mlc: 350,
        price_mld: 0,
        max_tier: 4,
        is_active: true,
      });
      await loadItems();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể tạo vật phẩm mới.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-ink-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm ID hoặc tên vật phẩm cửa hàng..."
              className="input pl-8 text-xs"
            />
          </div>
          <select
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            className="input w-48 text-xs"
          >
            <option value="">Tất cả 4 khu vực</option>
            <option value="profile_prestige">Hồ sơ & Danh vọng</option>
            <option value="vip_fx_themes">Giao diện & Hiệu ứng VIP</option>
            <option value="audio_bgm">Âm thanh & Nhạc nền</option>
            <option value="mld_vault">Kho Báu Kim Cương (MLD)</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadItems()}
            className="btn-secondary h-9 px-3 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setShowNewForm((v) => !v)}
            className="btn-accent h-9 px-3.5 text-xs font-semibold"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm vật phẩm
          </button>
        </div>
      </div>

      {showNewForm && (
        <form onSubmit={handleCreateItem} className="card space-y-3 border-accent-500/40 p-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-ink">
              <ShoppingBag className="h-4 w-4 text-accent-600" />
              Tạo vật phẩm Cửa hàng mới (Live)
            </h3>
            <button type="button" onClick={() => setShowNewForm(false)} className="rounded p-1 hover:bg-surface-muted">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <input
              className="input font-mono text-xs"
              placeholder="ID duy nhất (vd: frame_vip_2026)"
              value={newItem.id}
              onChange={(e) => setNewItem({ ...newItem, id: e.target.value })}
              required
            />
            <input
              className="input text-xs"
              placeholder="Tên vật phẩm hiển thị"
              value={newItem.name}
              onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
              required
            />
            <select
              className="input text-xs"
              value={newItem.shop_section}
              onChange={(e) => setNewItem({ ...newItem, shop_section: e.target.value })}
            >
              <option value="profile_prestige">Hồ sơ & Danh vọng</option>
              <option value="vip_fx_themes">Giao diện & Hiệu ứng VIP</option>
              <option value="audio_bgm">Âm thanh & Nhạc nền</option>
              <option value="mld_vault">Kho Báu Kim Cương (MLD)</option>
            </select>
            <select
              className="input text-xs"
              value={newItem.rarity}
              onChange={(e) => setNewItem({ ...newItem, rarity: e.target.value })}
            >
              <option value="common">C · Phổ thông</option>
              <option value="rare">R · Hiếm</option>
              <option value="epic">SR · Sử thi</option>
              <option value="legendary">S · Huyền thoại</option>
              <option value="mythic">SS · Thần thoại</option>
              <option value="supreme">SSS · Chí tôn</option>
              <option value="limited">Hữu hạn · LIMITED</option>
            </select>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-4">
            <div>
              <label className="label">Giá MLC</label>
              <input
                type="number"
                min={0}
                className="input font-mono text-xs"
                value={newItem.price_mlc}
                onChange={(e) => setNewItem({ ...newItem, price_mlc: Number(e.target.value) || 0 })}
              />
            </div>
            <div>
              <label className="label">Giá MLD</label>
              <input
                type="number"
                min={0}
                className="input font-mono text-xs"
                value={newItem.price_mld}
                onChange={(e) => setNewItem({ ...newItem, price_mld: Number(e.target.value) || 0 })}
              />
            </div>
            <div>
              <label className="label">Bậc tối đa (1–4)</label>
              <input
                type="number"
                min={1}
                max={4}
                className="input font-mono text-xs"
                value={newItem.max_tier}
                onChange={(e) => setNewItem({ ...newItem, max_tier: Number(e.target.value) || 1 })}
              />
            </div>
            <div>
              <label className="label">Danh mục con</label>
              <input
                className="input font-mono text-xs"
                value={newItem.category}
                onChange={(e) => setNewItem({ ...newItem, category: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowNewForm(false)} className="btn-secondary text-xs">
              Hủy
            </button>
            <button type="submit" disabled={creating} className="btn-accent text-xs">
              {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              Lưu vật phẩm mới
            </button>
          </div>
        </form>
      )}

      <div className="card overflow-hidden">
        {/* Mobile Shop CRUD Cards (< 768px) */}
        <div className="space-y-3 p-3 md:hidden">
          {loading ? (
            <p className="py-8 text-center text-xs text-ink-muted">
              Đang tải danh sách vật phẩm Cửa hàng...
            </p>
          ) : items.length === 0 ? (
            <p className="py-8 text-center text-xs text-ink-muted">
              Chưa có vật phẩm nào khớp bộ lọc.
            </p>
          ) : (
            items.slice(0, 60).map((it) => {
              const d = drafts[it.id] || it;
              return (
                <div
                  key={it.id}
                  className="space-y-2.5 rounded-xl border border-line bg-surface-muted/30 p-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-bold text-ink">{it.name}</p>
                      <p className="truncate font-mono text-[10px] text-ink-muted">
                        {it.id} · {it.category}
                      </p>
                    </div>
                    <label className="inline-flex min-h-[36px] items-center gap-1.5 text-[11px] font-semibold">
                      <input
                        type="checkbox"
                        checked={Boolean(d.is_active)}
                        onChange={(e) => updateDraft(it.id, { is_active: e.target.checked })}
                        className="h-4 w-4 rounded accent-accent-600"
                      />
                      Mở bán
                    </label>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] text-ink-muted">MLC</label>
                      <input
                        type="number"
                        min={0}
                        value={d.price_mlc}
                        onChange={(e) =>
                          updateDraft(it.id, { price_mlc: Number(e.target.value) || 0 })
                        }
                        className="input h-10 px-2 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-ink-muted">MLD</label>
                      <input
                        type="number"
                        min={0}
                        value={d.price_mld}
                        onChange={(e) =>
                          updateDraft(it.id, { price_mld: Number(e.target.value) || 0 })
                        }
                        className="input h-10 px-2 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-ink-muted">Max Bậc</label>
                      <input
                        type="number"
                        min={1}
                        max={7}
                        value={d.max_tier}
                        onChange={(e) =>
                          updateDraft(it.id, { max_tier: Number(e.target.value) || 1 })
                        }
                        className="input h-10 px-2 font-mono text-xs"
                      />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={savingId === it.id}
                      onClick={() => void handleSaveRow(it.id)}
                      className="btn-accent min-h-[44px] flex-1 text-xs"
                    >
                      <Save className="h-3.5 w-3.5" /> Lưu thay đổi
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === it.id}
                      onClick={() => void handleDeleteRow(it)}
                      className="btn-secondary min-h-[44px] px-3 text-rose-600"
                      aria-label={`Xóa ${it.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Shop CRUD Table (>= 768px) */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-surface-muted/60 text-ink-muted">
              <tr>
                <th className="px-3 py-2.5 font-medium">Vật phẩm</th>
                <th className="px-3 py-2.5 font-medium">Khu vực</th>
                <th className="px-3 py-2.5 font-medium">Độ hiếm</th>
                <th className="px-3 py-2.5 font-medium">Giá MLC</th>
                <th className="px-3 py-2.5 font-medium">Giá MLD</th>
                <th className="px-3 py-2.5 font-medium">Max Bậc</th>
                <th className="px-3 py-2.5 font-medium">Mở bán</th>
                <th className="px-3 py-2.5 text-right font-medium">Lưu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-ink-muted">
                    Đang tải danh sách vật phẩm Cửa hàng...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-ink-muted">
                    Chưa có vật phẩm nào khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                items.slice(0, 60).map((it) => {
                  const d = drafts[it.id] || it;
                  return (
                    <tr key={it.id} className="hover:bg-surface-muted/25">
                      <td className="px-3 py-2">
                        <p className="font-semibold text-ink">{it.name}</p>
                        <p className="font-mono text-[10px] text-ink-muted">
                          {it.id} · {it.category}
                        </p>
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={d.shop_section}
                          onChange={(e) => updateDraft(it.id, { shop_section: e.target.value })}
                          className="input h-8 px-2 text-[11px]"
                        >
                          <option value="profile_prestige">Hồ sơ</option>
                          <option value="vip_fx_themes">Giao diện VIP</option>
                          <option value="audio_bgm">Âm thanh</option>
                          <option value="mld_vault">Kho Báu MLD</option>
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={d.rarity}
                          onChange={(e) => updateDraft(it.id, { rarity: e.target.value })}
                          className="input h-8 px-2 text-[11px]"
                        >
                          <option value="common">Phổ thông</option>
                          <option value="rare">Hiếm</option>
                          <option value="epic">Sử thi</option>
                          <option value="legendary">Huyền thoại</option>
                          <option value="mythic">Thần thoại</option>
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min={0}
                          value={d.price_mlc}
                          onChange={(e) =>
                            updateDraft(it.id, { price_mlc: Number(e.target.value) || 0 })
                          }
                          className="input h-8 w-20 px-2 font-mono text-[11px]"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min={0}
                          value={d.price_mld}
                          onChange={(e) =>
                            updateDraft(it.id, { price_mld: Number(e.target.value) || 0 })
                          }
                          className="input h-8 w-16 px-2 font-mono text-[11px]"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min={1}
                          max={7}
                          value={d.max_tier}
                          onChange={(e) =>
                            updateDraft(it.id, { max_tier: Number(e.target.value) || 1 })
                          }
                          className="input h-8 w-14 px-2 font-mono text-[11px]"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          checked={Boolean(d.is_active)}
                          onChange={(e) => updateDraft(it.id, { is_active: e.target.checked })}
                          aria-label={`Kích hoạt ${it.name}`}
                          className="h-4 w-4 rounded accent-accent-600"
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={savingId === it.id}
                            onClick={() => void handleSaveRow(it.id)}
                            className="btn-accent h-8 px-2.5 text-[11px]"
                          >
                            {savingId === it.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Save className="h-3 w-3" />
                            )}
                            Lưu
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === it.id}
                            onClick={() => void handleDeleteRow(it)}
                            className="btn-ghost h-8 px-2 text-rose-600"
                            title="Xóa vật phẩm"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
