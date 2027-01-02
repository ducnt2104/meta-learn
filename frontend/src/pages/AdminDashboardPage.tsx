import { useCallback, useEffect, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  Activity,
  BarChart3,
  BookOpen,
  Cpu,
  Edit3,
  FileText,
  Flame,
  Gift,
  History,
  KeyRound,
  Layers,
  Lock,
  Mail,
  Megaphone,
  MessageSquareText,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { Layout } from '@/components/Layout';
import { SkeletonDashboard } from '@/components/Skeleton';
import { ConfirmModal } from '@/components/ConfirmModal';
import { EmptyState } from '@/components/EmptyState';
import {
  AdminAuditLogsPanel,
  AdminGiftcodesPanel,
  AdminMailComposerPanel,
  AdminUserResourceModal,
} from '@/components/AdminV2Panels';
import {
  AdminEconomyHealthPanel,
  AdminEventsManagerPanel,
  AdminInfrastructureHud,
  AdminLiveTelemetryPanel,
  AdminModerationPanel,
  AdminShopCrudPanel,
  AdminSystemOpsPanel,
  AdminUserSecurityModal,
} from '@/components/AdminV3Panels';
import { AdminGeminiGatewayPanel } from '@/components/admin/AdminGeminiGatewayPanel';
import { AdminCurriculumCmsPanel } from '@/components/admin/AdminCurriculumCmsPanel';
import { AdminExamsAntiCheatPanel } from '@/components/admin/AdminExamsAntiCheatPanel';
import { useToast } from '@/contexts/ToastContext';
import { api, getAdminFeedback, updateAdminFeedback } from '@/lib/api';
import { readSpreadsheetAsCsv } from '@/lib/export';
import { extractCsvUsers } from '@/lib/wasm';
import { formatDateTime, formatNumber, roleLabel } from '@/lib/format';
import {
  FEEDBACK_CATEGORY_LABELS,
  FEEDBACK_STATUS_LABELS,
  type AdminStats,
  type FeedbackCategory,
  type FeedbackItem,
  type FeedbackStatus,
  type User,
  type UserRole,
  type WasmCsvUserRow,
} from '@/types';

export type AdminSuiteId =
  | 'ops'
  | 'gemini'
  | 'curriculum'
  | 'exams'
  | 'shop_economy'
  | 'users_rbac';

export interface AdminSuiteSubTabSpec {
  id: string;
  label: string;
}

export interface AdminSuiteSpec {
  id: AdminSuiteId;
  label: string;
  shortLabel: string;
  description: string;
  subTabs: readonly AdminSuiteSubTabSpec[];
}

export const ADMIN_SUITES: readonly AdminSuiteSpec[] = [
  {
    id: 'ops',
    label: 'Tổng quan & Giám sát',
    shortLabel: 'Tổng quan Ops',
    description:
      'Giám sát RAM/CPU, P50/P95, MongoDB RTT, L1 Cache Namespace Flush, Bảo trì cứng & Thông báo.',
    subTabs: [
      { id: 'telemetry', label: 'Giám sát trực tiếp & L1 Cache' },
      { id: 'maintenance', label: 'Bảo trì cứng & Thông báo' },
    ],
  },
  {
    id: 'gemini',
    label: 'Gemini AI Gateway',
    shortLabel: 'Gemini AI',
    description:
      'Quản lý nhóm API Key, cấu hình Model chính/dự phòng và kiểm tra kết nối phân tích thử trực tiếp.',
    subTabs: [],
  },
  {
    id: 'curriculum',
    label: 'Học liệu & CMS Bài học',
    shortLabel: 'Học liệu CMS',
    description:
      'Quản trị 100 bài học GDPT 2018 (Lớp 6–12, 8 môn), bài giảng tùy chỉnh, kiểm định KaTeX & Thư viện.',
    subTabs: [
      { id: 'cms', label: 'CMS Bài học & Kiểm định KaTeX' },
      { id: 'library', label: 'Thư viện Mô phỏng' },
    ],
  },
  {
    id: 'exams',
    label: 'Đề thi & Chống gian lận',
    shortLabel: 'Đề thi & Anti-Cheat',
    description:
      'Duyệt/ẩn/gỡ đề thi công khai và giám sát trực tiếp cảnh báo gian lận phòng thi.',
    subTabs: [],
  },
  {
    id: 'shop_economy',
    label: 'Cửa hàng & Kinh tế',
    shortLabel: 'Cửa hàng & Kinh tế',
    description:
      'Quản trị danh mục Cửa hàng v8, giá MLC/MLD, sức khỏe kinh tế chống lạm phát, Sự kiện & Giftcode.',
    subTabs: [
      { id: 'shop_crud', label: 'Cửa hàng v8 (CRUD)' },
      { id: 'economy', label: 'Sức khỏe Kinh tế & Rebase' },
      { id: 'events', label: 'Sự kiện Server' },
      { id: 'giftcodes', label: 'Giftcode' },
    ],
  },
  {
    id: 'users_rbac',
    label: 'Người dùng, RBAC & Nhật ký',
    shortLabel: 'Người dùng & RBAC',
    description:
      'Quản lý tài khoản, phân quyền 5 cấp, khóa/mở khóa, thu hồi phiên, cộng đồng, hòm thư, góp ý & Audit Log.',
    subTabs: [
      { id: 'users', label: 'Người dùng & RBAC' },
      { id: 'audit', label: 'Nhật ký Bất biến' },
      { id: 'moderation', label: 'Kiểm duyệt & Phòng' },
      { id: 'mail', label: 'Hòm thư & Quà tặng' },
      { id: 'feedback', label: 'Góp ý Người dùng' },
    ],
  },
] as const;

const ADMIN_SUITE_STORAGE_KEY = 'metalearn_admin_suite_v8';
const FEEDBACK_STATUSES: FeedbackStatus[] = ['open', 'in_progress', 'resolved', 'closed'];
const ALL_RBAC_ROLES: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'TEACHER', 'STUDENT'];

function readSavedSuite(): AdminSuiteId {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return 'ops';
    const raw = window.sessionStorage.getItem(ADMIN_SUITE_STORAGE_KEY);
    if (raw && ADMIN_SUITES.some((s) => s.id === raw)) {
      return raw as AdminSuiteId;
    }
  } catch {
    // ignore storage errors
  }
  return 'ops';
}

function normalizeFeedbackStatus(raw?: string): FeedbackStatus {
  const v = (raw || '').trim().toLowerCase();
  if (v === 'in_progress' || v === 'in_review') return 'in_progress';
  if (v === 'resolved') return 'resolved';
  if (v === 'closed') return 'closed';
  return 'open';
}

function normalizeFeedbackCategory(raw?: string): FeedbackCategory {
  const v = (raw || '').trim().toLowerCase();
  if (v === 'bug') return 'bug';
  if (v === 'feature') return 'feature';
  if (v === 'content') return 'content';
  if (v === 'ui' || v === 'ux') return 'ui';
  return 'other';
}

export function AdminDashboardPage() {
  const toast = useToast();
  const [suite, setSuite] = useState<AdminSuiteId>(readSavedSuite);
  const [opsSubTab, setOpsSubTab] = useState<'telemetry' | 'maintenance'>('telemetry');
  const [curriculumSubTab, setCurriculumSubTab] = useState<'cms' | 'library'>('cms');
  const [shopSubTab, setShopSubTab] = useState<'shop_crud' | 'economy' | 'events' | 'giftcodes'>(
    'shop_crud'
  );
  const [usersSubTab, setUsersSubTab] = useState<
    'users' | 'audit' | 'moderation' | 'mail' | 'feedback'
  >('users');

  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(false);

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [feedbackItems, setFeedbackItems] = useState<FeedbackItem[]>([]);
  const [feedbackFilter, setFeedbackFilter] = useState<string>('ALL');
  const [feedbackDrafts, setFeedbackDrafts] = useState<
    Record<string, { status: FeedbackStatus; admin_note: string }>
  >({});
  const [savingFeedbackId, setSavingFeedbackId] = useState<string | null>(null);

  // User filters & modals
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [updatingRoleUserId, setUpdatingRoleUserId] = useState<string | null>(null);
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [uForm, setUForm] = useState({
    username: '',
    email: '',
    full_name: '',
    role: 'STUDENT' as UserRole,
    password: '',
  });
  const [editUserTarget, setEditUserTarget] = useState<User | null>(null);
  const [editForm, setEditForm] = useState({
    full_name: '',
    email: '',
    role: 'STUDENT' as UserRole,
    is_active: true,
  });
  const [resetUserTarget, setResetUserTarget] = useState<User | null>(null);
  const [resetPw, setResetPw] = useState('');
  const [deleteUserTarget, setDeleteUserTarget] = useState<User | null>(null);
  const [resourceUserTarget, setResourceUserTarget] = useState<User | null>(null);
  const [securityUserTarget, setSecurityUserTarget] = useState<User | null>(null);

  // Bulk import
  const [bulkPreview, setBulkPreview] = useState<WasmCsvUserRow[] | null>(null);
  const [bulkErrors, setBulkErrors] = useState<Array<{ row: number; message: string }>>([]);
  const [importingBulk, setImportingBulk] = useState(false);
  const bulkFileRef = useRef<HTMLInputElement | null>(null);

  const selectSuite = (next: AdminSuiteId) => {
    setSuite(next);
    try {
      window.sessionStorage?.setItem(ADMIN_SUITE_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const fetchAll = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const [sRes, uRes, fRes] = await Promise.allSettled([
        api.get<AdminStats>('/api/admin/stats'),
        api.get<User[] | { users?: User[] }>('/api/admin/users'),
        getAdminFeedback({ limit: 100 }),
      ]);
      if (sRes.status === 'fulfilled') setStats(sRes.value);
      if (uRes.status === 'fulfilled') {
        setUsers(Array.isArray(uRes.value) ? uRes.value : uRes.value?.users || []);
      }
      if (fRes.status === 'fulfilled') {
        const rawList = Array.isArray(fRes.value) ? fRes.value : fRes.value?.items || [];
        const list = rawList.map((item) => ({
          ...item,
          category: normalizeFeedbackCategory(item.category),
          status: normalizeFeedbackStatus(item.status),
        }));
        setFeedbackItems(list);
        setFeedbackDrafts((prev) => {
          const next = { ...prev };
          for (const item of list) {
            if (!next[item.id]) {
              next[item.id] = { status: item.status, admin_note: item.admin_note || '' };
            }
          }
          return next;
        });
      }
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAll(false);
  }, [fetchAll]);

  useEffect(() => {
    if (!autoRefresh) return;
    let timer: ReturnType<typeof setInterval> | null = null;

    const stop = () => {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    };

    const start = () => {
      if (timer !== null || (typeof document !== 'undefined' && document.hidden)) return;
      timer = setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        void fetchAll(true);
      }, 12_000);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stop();
      } else {
        void fetchAll(true);
        start();
      }
    };

    start();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [autoRefresh, fetchAll]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/api/admin/users', uForm);
      toast.success('Đã tạo tài khoản mới.');
      setShowCreateUser(false);
      setUForm({ username: '', email: '', full_name: '', role: 'STUDENT', password: '' });
      void fetchAll(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi tạo người dùng.');
    }
  };

  const handleQuickRoleChange = async (user: User, nextRole: UserRole) => {
    if (nextRole === user.role) return;
    setUpdatingRoleUserId(user.id);
    try {
      await api.patch(`/api/admin/users/${user.id}`, { role: nextRole });
      setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, role: nextRole } : u)));
      toast.success(`Đã đổi vai trò ${user.username} thành ${roleLabel(nextRole)}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể thay đổi vai trò.');
    } finally {
      setUpdatingRoleUserId(null);
    }
  };

  const handleSaveEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUserTarget) return;
    try {
      await api.patch(`/api/admin/users/${editUserTarget.id}`, {
        full_name: editForm.full_name.trim(),
        email: editForm.email.trim(),
        role: editForm.role,
        is_active: editForm.is_active,
      });
      toast.success(`Đã cập nhật tài khoản ${editUserTarget.username}.`);
      setEditUserTarget(null);
      void fetchAll(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi cập nhật người dùng.');
    }
  };

  const handleToggleLock = async (user: User) => {
    try {
      await api.patch(`/api/admin/users/${user.id}`, { is_active: !user.is_active });
      toast.success(user.is_active ? 'Đã khóa tài khoản.' : 'Đã mở khóa tài khoản.');
      void fetchAll(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi cập nhật trạng thái.');
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetUserTarget || resetPw.length < 6) return;
    try {
      await api.post(`/api/admin/users/${resetUserTarget.id}/reset-password`, {
        new_password: resetPw,
        password: resetPw,
      });
      toast.success(`Đã đặt lại mật khẩu cho ${resetUserTarget.username}.`);
      setResetUserTarget(null);
      setResetPw('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi đặt lại mật khẩu.');
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteUserTarget) return;
    try {
      await api.delete(`/api/admin/users/${deleteUserTarget.id}`);
      toast.success('Đã xóa tài khoản.');
      void fetchAll(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi xóa người dùng.');
    } finally {
      setDeleteUserTarget(null);
    }
  };

  const handleBulkFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const csvText = await readSpreadsheetAsCsv(file);
      const parsed = await extractCsvUsers(csvText);
      setBulkPreview(parsed.users || []);
      setBulkErrors(parsed.errors || []);
      selectSuite('users_rbac');
      setUsersSubTab('users');
      toast.info(
        `Đã đọc ${formatNumber(parsed.users.length)} tài khoản hợp lệ từ "${file.name}".`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể đọc tệp Excel/CSV.');
    } finally {
      if (bulkFileRef.current) bulkFileRef.current.value = '';
    }
  };

  const handleConfirmBulkImport = async () => {
    if (!bulkPreview || bulkPreview.length === 0) return;
    setImportingBulk(true);
    try {
      const res = await api.post<{ created?: number; skipped?: number }>('/api/admin/users/bulk', {
        users: bulkPreview,
      });
      toast.success(
        `Nhập hoàn tất: tạo mới ${formatNumber(res.created ?? bulkPreview.length)}, bỏ qua ${formatNumber(
          res.skipped ?? 0
        )}.`
      );
      setBulkPreview(null);
      setBulkErrors([]);
      void fetchAll(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi nhập hàng loạt.');
    } finally {
      setImportingBulk(false);
    }
  };

  const handleSaveFeedback = async (item: FeedbackItem) => {
    const draft = feedbackDrafts[item.id];
    if (!draft) return;
    setSavingFeedbackId(item.id);
    try {
      const updatedRaw = await updateAdminFeedback(item.id, {
        status: draft.status,
        admin_note: draft.admin_note.trim() || undefined,
      });
      const updated: FeedbackItem = {
        ...updatedRaw,
        category: normalizeFeedbackCategory(updatedRaw.category),
        status: normalizeFeedbackStatus(updatedRaw.status),
      };
      setFeedbackItems((prev) => prev.map((f) => (f.id === item.id ? updated : f)));
      toast.success('Đã cập nhật trạng thái góp ý.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể cập nhật góp ý.');
    } finally {
      setSavingFeedbackId(null);
    }
  };

  const filteredUsers = users.filter((u) => {
    const matchRole = roleFilter === 'ALL' || u.role === roleFilter;
    const q = search.trim().toLowerCase();
    const matchQ =
      !q ||
      u.username.toLowerCase().includes(q) ||
      (u.full_name || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q);
    return matchRole && matchQ;
  });

  const usersScrollRef = useRef<HTMLDivElement | null>(null);
  const useVirtualUsers = filteredUsers.length > 25;
  const userRowVirtualizer = useVirtualizer({
    count: useVirtualUsers ? filteredUsers.length : 0,
    getScrollElement: () => usersScrollRef.current,
    estimateSize: () => 52,
    overscan: 8,
  });
  const virtualUserItems = useVirtualUsers ? userRowVirtualizer.getVirtualItems() : [];
  const virtualPadTop = virtualUserItems.length > 0 ? virtualUserItems[0].start : 0;
  const virtualPadBottom =
    virtualUserItems.length > 0
      ? Math.max(
          0,
          userRowVirtualizer.getTotalSize() - virtualUserItems[virtualUserItems.length - 1].end
        )
      : 0;
  const visibleUsers = useVirtualUsers
    ? virtualUserItems.map((vi) => filteredUsers[vi.index]).filter(Boolean)
    : filteredUsers;

  const filteredFeedback = feedbackItems.filter(
    (f) => feedbackFilter === 'ALL' || f.status === feedbackFilter
  );
  const openFeedbackCount = feedbackItems.filter((f) => f.status === 'open').length;
  const activeSuiteMeta = ADMIN_SUITES.find((s) => s.id === suite) || ADMIN_SUITES[0];

  const suiteIcon = (id: AdminSuiteId) => {
    switch (id) {
      case 'ops':
        return Cpu;
      case 'gemini':
        return Sparkles;
      case 'curriculum':
        return BookOpen;
      case 'exams':
        return ShieldAlert;
      case 'shop_economy':
        return ShoppingBag;
      case 'users_rbac':
        return Users;
    }
  };

  if (loading) {
    return (
      <Layout>
        <SkeletonDashboard />
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6 bg-canvas text-ink">
        {/* Top Admin Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-ink">Trung tâm Quản trị MetaLearn</h1>
            <p className="mt-1 text-sm text-ink-muted">{activeSuiteMeta.description}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs text-ink-secondary">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="rounded accent-accent-600"
              />
              Tự làm mới (12s)
            </label>
            <button
              type="button"
              onClick={() => void fetchAll(true)}
              className="btn-secondary min-h-[36px] px-3 py-1.5 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Làm mới
            </button>
          </div>
        </div>

        {/* 6 Crisp Production Admin Suite Navigation Cards */}
        <nav
          aria-label="6 Phân hệ Quản trị MetaLearn"
          className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6"
        >
          {ADMIN_SUITES.map((item) => {
            const Icon = suiteIcon(item.id);
            const active = suite === item.id;
            const badgeCount =
              item.id === 'users_rbac' && openFeedbackCount > 0 ? openFeedbackCount : null;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectSuite(item.id)}
                className={`flex min-h-[56px] flex-col items-start justify-between rounded-xl border p-3 text-left transition-colors ${
                  active
                    ? 'border-accent-600 bg-accent-600/10 text-ink shadow-sm'
                    : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:bg-surface-muted/50 hover:text-ink'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1.5">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-accent-600' : 'text-ink-muted'
                    }`}
                  />
                  {badgeCount !== null && (
                    <span className="badge-danger text-[10px]">{formatNumber(badgeCount)}</span>
                  )}
                </div>
                <span
                  className={`mt-2 line-clamp-1 text-xs font-semibold ${
                    active ? 'text-accent-600' : 'text-ink'
                  }`}
                >
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </nav>

        {/* =================================================================
            SUITE 1: TỔNG QUAN & GIÁM SÁT TRỰC TIẾP (OPS COMMAND CENTER)
            ================================================================= */}
        {suite === 'ops' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-1.5 border-b border-line pb-2">
              <button
                type="button"
                onClick={() => setOpsSubTab('telemetry')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                  opsSubTab === 'telemetry'
                    ? 'bg-accent-600 text-white'
                    : 'bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink'
                }`}
              >
                <Activity className="h-3.5 w-3.5" />
                Giám sát trực tiếp & L1 Cache
              </button>
              <button
                type="button"
                onClick={() => setOpsSubTab('maintenance')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                  opsSubTab === 'maintenance'
                    ? 'bg-accent-600 text-white'
                    : 'bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink'
                }`}
              >
                <Megaphone className="h-3.5 w-3.5" />
                Bảo trì cứng & Thông báo toàn hệ thống
              </button>
            </div>

            {opsSubTab === 'telemetry' && (
              <div className="space-y-5">
                {/* 5 Real-Time Infrastructure HUD Cards at Top of Ops */}
                <AdminInfrastructureHud />

                {/* KPI Cards */}
                {stats && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      { label: 'Người dùng', value: formatNumber(stats.total_users ?? stats.users ?? 0) },
                      {
                        label: 'Giáo viên',
                        value: formatNumber(stats.teacher_count ?? stats.teachers ?? 0),
                      },
                      {
                        label: 'Học sinh',
                        value: formatNumber(stats.student_count ?? stats.students ?? 0),
                      },
                      {
                        label: 'Lớp học',
                        value: formatNumber(stats.total_classes ?? stats.classes ?? 0),
                      },
                      {
                        label: 'Đề thi',
                        value: formatNumber(stats.total_exams ?? stats.exams ?? 0),
                      },
                      {
                        label: 'Lượt nộp bài',
                        value: formatNumber(stats.total_submissions ?? stats.submissions ?? 0),
                      },
                      {
                        label: 'Lộ trình AI',
                        value: formatNumber(stats.total_learning_paths ?? stats.learning_paths ?? 0),
                      },
                      {
                        label: 'Khóa AI hoạt động',
                        value: `${formatNumber(stats.gemini_pool?.healthy ?? 0)}/${formatNumber(
                          stats.gemini_pool?.total ?? 0
                        )}`,
                      },
                    ].map((item) => (
                      <div key={item.label} className="card p-4">
                        <p className="text-xs text-ink-muted">{item.label}</p>
                        <p className="mt-1 font-mono text-xl font-bold tabular-nums text-ink">
                          {item.value}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Real Library Reuse Summary */}
                {stats &&
                  (() => {
                    const statsExt = stats as AdminStats & {
                      real_library_usage?: number;
                      real_usage_count?: number;
                    };
                    const realUsageCount = Number(
                      statsExt.real_library_usage ??
                        statsExt.real_usage_count ??
                        stats.total_library_usage ??
                        0
                    );
                    const safeRealUsage =
                      Number.isFinite(realUsageCount) && realUsageCount >= 0 ? realUsageCount : 0;
                    return (
                      <div className="card flex flex-wrap items-center justify-between gap-4 border-status-success/30 bg-status-success/5 p-4 sm:p-5">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-status-success">
                            Hiệu quả tái sử dụng học liệu dùng chung
                          </p>
                          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">
                            {formatNumber(safeRealUsage)}{' '}
                            <span className="text-sm font-medium text-ink-muted">
                              lượt sử dụng thực tế
                            </span>
                          </p>
                          <p className="mt-1 text-xs text-ink-muted">
                            Tổng {formatNumber(stats.total_library_labs ?? 0)} học liệu (
                            {formatNumber(stats.verified_library_assets ?? 0)} đã duyệt) · Ghi nhận
                            chống spam theo từng người dùng/ngày.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-5 font-mono text-xs tabular-nums">
                          <div>
                            <span className="block text-[10px] uppercase text-ink-muted">
                              Góp ý chưa xử lý
                            </span>
                            <strong className="text-lg text-accent-600">
                              {formatNumber(openFeedbackCount)}
                            </strong>
                          </div>
                          <div>
                            <span className="block text-[10px] uppercase text-ink-muted">
                              Đang ẩn
                            </span>
                            <strong className="text-lg text-status-warning">
                              {formatNumber(stats.hidden_library_assets ?? 0)}
                            </strong>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                {/* Live Rust Telemetry + Namespace Cache Flush + Online Inspector */}
                <AdminLiveTelemetryPanel />
              </div>
            )}

            {opsSubTab === 'maintenance' && (
              <AdminSystemOpsPanel hideTelemetry hideContentGovernance />
            )}
          </div>
        )}

        {/* =================================================================
            SUITE 2: QUẢN LÝ GEMINI AI GATEWAY
            ================================================================= */}
        {suite === 'gemini' && (
          <AdminGeminiGatewayPanel onPoolChanged={() => void fetchAll(true)} />
        )}

        {/* =================================================================
            SUITE 3: QUẢN LÝ HỌC LIỆU — CMS BÀI HỌC
            ================================================================= */}
        {suite === 'curriculum' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-1.5 border-b border-line pb-2">
              <button
                type="button"
                onClick={() => setCurriculumSubTab('cms')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                  curriculumSubTab === 'cms'
                    ? 'bg-accent-600 text-white'
                    : 'bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                CMS Bài học & Kiểm định KaTeX
              </button>
              <button
                type="button"
                onClick={() => setCurriculumSubTab('library')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                  curriculumSubTab === 'library'
                    ? 'bg-accent-600 text-white'
                    : 'bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                Thư viện Mô phỏng Dùng chung
              </button>
            </div>

            {curriculumSubTab === 'cms' && <AdminCurriculumCmsPanel />}
            {curriculumSubTab === 'library' && (
              <AdminSystemOpsPanel hideTelemetry onlyContentKind="library" />
            )}
          </div>
        )}

        {/* =================================================================
            SUITE 4: QUẢN LÝ ĐỀ THI & GIÁM SÁT GIAN LẬN
            ================================================================= */}
        {suite === 'exams' && <AdminExamsAntiCheatPanel />}

        {/* =================================================================
            SUITE 5: QUẢN LÝ CỬA HÀNG & KINH TẾ
            ================================================================= */}
        {suite === 'shop_economy' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-1.5 border-b border-line pb-2">
              {(
                [
                  { id: 'shop_crud', label: 'Cửa hàng v8 (CRUD)', icon: ShoppingBag },
                  { id: 'economy', label: 'Sức khỏe Kinh tế & Rebase', icon: BarChart3 },
                  { id: 'events', label: 'Sự kiện Server', icon: Flame },
                  { id: 'giftcodes', label: 'Giftcode', icon: Gift },
                ] as const
              ).map((st) => {
                const Icon = st.icon;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setShopSubTab(st.id)}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                      shopSubTab === st.id
                        ? 'bg-accent-600 text-white'
                        : 'bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {st.label}
                  </button>
                );
              })}
            </div>

            {shopSubTab === 'shop_crud' && (
              <div className="space-y-4">
                <AdminInfrastructureHud compact />
                <AdminShopCrudPanel />
              </div>
            )}
            {shopSubTab === 'economy' && <AdminEconomyHealthPanel />}
            {shopSubTab === 'events' && <AdminEventsManagerPanel />}
            {shopSubTab === 'giftcodes' && <AdminGiftcodesPanel />}
          </div>
        )}

        {/* =================================================================
            SUITE 6: QUẢN LÝ NGƯỜI DÙNG, PHÂN QUYỀN RBAC & NHẬT KÝ
            ================================================================= */}
        {suite === 'users_rbac' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-1.5 border-b border-line pb-2">
              {(
                [
                  {
                    id: 'users',
                    label: `Tài khoản & RBAC (${formatNumber(users.length)})`,
                    icon: Users,
                  },
                  { id: 'audit', label: 'Nhật ký Bất biến', icon: ShieldCheck },
                  { id: 'moderation', label: 'Kiểm duyệt & Phòng', icon: ShieldAlert },
                  { id: 'mail', label: 'Hòm thư & Broadcast', icon: Mail },
                  {
                    id: 'feedback',
                    label: `Góp ý (${formatNumber(feedbackItems.length)})`,
                    icon: MessageSquareText,
                  },
                ] as const
              ).map((st) => {
                const Icon = st.icon;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setUsersSubTab(st.id)}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                      usersSubTab === st.id
                        ? 'bg-accent-600 text-white'
                        : 'bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {st.label}
                    {st.id === 'feedback' && openFeedbackCount > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          usersSubTab === 'feedback'
                            ? 'bg-white/20 text-white'
                            : 'bg-status-danger/15 text-status-danger'
                        }`}
                      >
                        {formatNumber(openFeedbackCount)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Sub-tab: Users & RBAC */}
            {usersSubTab === 'users' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-1 flex-wrap items-center gap-2">
                    <div className="relative min-w-[220px] flex-1">
                      <Search className="absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
                      <input
                        className="input pl-9 text-xs"
                        placeholder="Tìm họ tên, tên đăng nhập hoặc email..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                    </div>
                    <select
                      className="input w-48 text-xs"
                      value={roleFilter}
                      onChange={(e) => setRoleFilter(e.target.value)}
                    >
                      <option value="ALL">Tất cả 5 cấp vai trò</option>
                      {ALL_RBAC_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {roleLabel(r)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <input
                      ref={bulkFileRef}
                      type="file"
                      accept=".csv,.xlsx,.xls"
                      onChange={handleBulkFile}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => bulkFileRef.current?.click()}
                      className="btn-secondary min-h-[38px] text-xs"
                    >
                      <Upload className="h-3.5 w-3.5" /> Nhập CSV / Excel
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCreateUser(true)}
                      className="btn-accent min-h-[38px] text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" /> Tạo người dùng
                    </button>
                  </div>
                </div>

                <div className="card overflow-hidden">
                  {/* Mobile Cards */}
                  <div className="space-y-2.5 p-3 md:hidden">
                    {filteredUsers.slice(0, 80).map((u) => (
                      <div
                        key={u.id}
                        className="space-y-2 rounded-xl border border-line bg-surface-muted/30 p-3 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-bold text-ink">{u.full_name}</p>
                            <p className="truncate font-mono text-[11px] text-ink-muted">
                              @{u.username} · {u.email}
                            </p>
                          </div>
                          <span className={u.is_active ? 'badge-success' : 'badge-warning'}>
                            {u.is_active ? 'Hoạt động' : 'Đã khóa'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            aria-label={`Vai trò ${u.username}`}
                            disabled={updatingRoleUserId === u.id}
                            value={u.role}
                            onChange={(e) =>
                              void handleQuickRoleChange(u, e.target.value as UserRole)
                            }
                            className="input h-9 flex-1 text-xs"
                          >
                            {ALL_RBAC_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {roleLabel(r)}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => setResourceUserTarget(u)}
                            className="btn-secondary min-h-[40px] text-xs"
                          >
                            <UserCog className="h-3.5 w-3.5 text-accent-600" /> Ví & Quyền
                          </button>
                          <button
                            type="button"
                            onClick={() => setSecurityUserTarget(u)}
                            className="btn-secondary min-h-[40px] text-xs"
                          >
                            <History className="h-3.5 w-3.5 text-status-success" /> Phiên & Backup
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditUserTarget(u);
                              setEditForm({
                                full_name: u.full_name || '',
                                email: u.email || '',
                                role: u.role,
                                is_active: u.is_active,
                              });
                            }}
                            className="btn-secondary min-h-[40px] text-xs"
                          >
                            <Edit3 className="h-3.5 w-3.5" /> Sửa
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleLock(u)}
                            className="btn-secondary min-h-[40px] text-xs"
                          >
                            {u.is_active ? (
                              <Lock className="h-3.5 w-3.5" />
                            ) : (
                              <Unlock className="h-3.5 w-3.5" />
                            )}
                            {u.is_active ? 'Khóa' : 'Mở khóa'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Virtualized Table */}
                  <div
                    ref={usersScrollRef}
                    className={`hidden overflow-x-auto md:block ${
                      useVirtualUsers ? 'max-h-[66vh] overflow-y-auto' : ''
                    }`}
                  >
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 z-10 border-b border-line bg-surface-muted/95 text-ink-muted">
                        <tr>
                          <th className="px-4 py-3 font-medium">Họ tên</th>
                          <th className="px-4 py-3 font-medium">Tên đăng nhập</th>
                          <th className="px-4 py-3 font-medium">Email</th>
                          <th className="px-4 py-3 font-medium">Phân quyền RBAC</th>
                          <th className="px-4 py-3 font-medium">Trạng thái</th>
                          <th className="px-4 py-3 text-right font-medium">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {virtualPadTop > 0 && (
                          <tr aria-hidden="true">
                            <td colSpan={6} style={{ height: `${virtualPadTop}px`, padding: 0 }} />
                          </tr>
                        )}
                        {visibleUsers.map((u) => (
                          <tr key={u.id} className="hover:bg-surface-muted/25">
                            <td className="px-4 py-3 font-medium text-ink">{u.full_name}</td>
                            <td className="px-4 py-3 font-mono text-ink-secondary">{u.username}</td>
                            <td className="px-4 py-3 text-ink-muted">{u.email}</td>
                            <td className="px-4 py-3">
                              <select
                                aria-label={`Phân quyền cho ${u.username}`}
                                disabled={updatingRoleUserId === u.id}
                                value={u.role}
                                onChange={(e) =>
                                  void handleQuickRoleChange(u, e.target.value as UserRole)
                                }
                                className="input h-8 w-40 px-2 text-[11px]"
                              >
                                {ALL_RBAC_ROLES.map((r) => (
                                  <option key={r} value={r}>
                                    {roleLabel(r)}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-4 py-3">
                              {u.is_active ? (
                                <span className="badge-success">Hoạt động</span>
                              ) : (
                                <span className="badge-warning">Đã khóa</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setResourceUserTarget(u)}
                                  className="btn-secondary min-h-[28px] px-2 py-1 text-[11px]"
                                  title="Điều chỉnh MLC/MLD, vật phẩm, vai trò & khóa/cấm chat"
                                >
                                  <UserCog className="h-3.5 w-3.5 text-accent-600" />
                                  Ví & Quyền
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSecurityUserTarget(u)}
                                  className="btn-ghost px-2 py-1 text-[11px]"
                                  title="Xem giao dịch, bản sao hồ sơ & đăng xuất mọi thiết bị"
                                >
                                  <History className="h-3.5 w-3.5 text-status-success" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditUserTarget(u);
                                    setEditForm({
                                      full_name: u.full_name || '',
                                      email: u.email || '',
                                      role: u.role,
                                      is_active: u.is_active,
                                    });
                                  }}
                                  className="btn-ghost px-2 py-1 text-[11px]"
                                  title="Chỉnh sửa"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleToggleLock(u)}
                                  className="btn-ghost px-2 py-1 text-[11px]"
                                  title={u.is_active ? 'Khóa tài khoản' : 'Mở khóa'}
                                >
                                  {u.is_active ? (
                                    <Lock className="h-3.5 w-3.5" />
                                  ) : (
                                    <Unlock className="h-3.5 w-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetUserTarget(u);
                                    setResetPw('');
                                  }}
                                  className="btn-ghost px-2 py-1 text-[11px]"
                                  title="Đặt lại mật khẩu"
                                >
                                  <KeyRound className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteUserTarget(u)}
                                  className="btn-ghost px-2 py-1 text-[11px] text-status-danger"
                                  title="Xóa người dùng"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                        {virtualPadBottom > 0 && (
                          <tr aria-hidden="true">
                            <td
                              colSpan={6}
                              style={{ height: `${virtualPadBottom}px`, padding: 0 }}
                            />
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {usersSubTab === 'audit' && <AdminAuditLogsPanel />}
            {usersSubTab === 'moderation' && <AdminModerationPanel users={users} />}
            {usersSubTab === 'mail' && <AdminMailComposerPanel users={users} />}

            {/* Sub-tab: DNT Feedback Management */}
            {usersSubTab === 'feedback' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-ink-muted">
                    Theo dõi báo lỗi và đề xuất tính năng do học sinh, giáo viên gửi trực tiếp về
                    Đội ngũ DNT.
                  </p>
                  <select
                    className="input w-48 text-xs"
                    value={feedbackFilter}
                    onChange={(e) => setFeedbackFilter(e.target.value)}
                    aria-label="Lọc trạng thái góp ý"
                  >
                    <option value="ALL">Tất cả trạng thái</option>
                    {FEEDBACK_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {FEEDBACK_STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </div>

                {filteredFeedback.length === 0 ? (
                  <EmptyState
                    icon={FileText}
                    title="Chưa có góp ý nào trong mục này"
                    description="Khi người dùng gửi báo lỗi hoặc đề xuất từ hộp Góp ý, danh sách sẽ hiển thị tại đây."
                  />
                ) : (
                  <div className="space-y-3">
                    {filteredFeedback.map((item) => {
                      const draft = feedbackDrafts[item.id] || {
                        status: item.status,
                        admin_note: item.admin_note || '',
                      };
                      const catLabel =
                        FEEDBACK_CATEGORY_LABELS[normalizeFeedbackCategory(item.category)] ||
                        item.category;
                      return (
                        <div key={item.id} className="card space-y-3 p-4">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="badge-accent">{catLabel}</span>
                              <span className="font-mono text-[11px] text-ink-muted">
                                {item.page_url}
                              </span>
                              <span className="text-ink-muted">
                                · {formatDateTime(item.created_at)}
                              </span>
                            </div>
                            <span
                              className={
                                item.status === 'resolved'
                                  ? 'badge-success'
                                  : item.status === 'in_progress'
                                  ? 'badge-warning'
                                  : item.status === 'closed'
                                  ? 'badge-neutral'
                                  : 'badge-danger'
                              }
                            >
                              {FEEDBACK_STATUS_LABELS[item.status] || item.status}
                            </span>
                          </div>

                          <p className="whitespace-pre-wrap text-sm text-ink">{item.message}</p>

                          {(item.user_name || item.user_email) && (
                            <p className="text-[11px] text-ink-muted">
                              Người gửi:{' '}
                              <strong className="text-ink-secondary">
                                {item.user_name || 'Khách'}
                              </strong>
                              {item.user_email ? ` (${item.user_email})` : ''}
                            </p>
                          )}

                          <div className="grid gap-2 border-t border-line pt-3 sm:grid-cols-[180px_1fr_auto]">
                            <select
                              className="input text-xs"
                              value={draft.status}
                              onChange={(e) =>
                                setFeedbackDrafts((prev) => ({
                                  ...prev,
                                  [item.id]: { ...draft, status: e.target.value as FeedbackStatus },
                                }))
                              }
                            >
                              {FEEDBACK_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {FEEDBACK_STATUS_LABELS[st]}
                                </option>
                              ))}
                            </select>
                            <input
                              className="input text-xs"
                              placeholder="Ghi chú xử lý nội bộ của Đội ngũ DNT..."
                              value={draft.admin_note}
                              onChange={(e) =>
                                setFeedbackDrafts((prev) => ({
                                  ...prev,
                                  [item.id]: { ...draft, admin_note: e.target.value },
                                }))
                              }
                            />
                            <button
                              type="button"
                              disabled={savingFeedbackId === item.id}
                              onClick={() => void handleSaveFeedback(item)}
                              className="btn-accent min-h-[38px] px-3 py-1.5 text-xs"
                            >
                              <Save className="h-3.5 w-3.5" />
                              {savingFeedbackId === item.id ? 'Đang lưu...' : 'Cập nhật'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Account Resource Adjustment Modal */}
      <AdminUserResourceModal
        user={resourceUserTarget}
        onClose={() => setResourceUserTarget(null)}
        onSaved={() => void fetchAll(true)}
      />

      {/* Bulk Preview Modal */}
      {bulkPreview && (
        <div
          className="fixed inset-0 z-[85] flex items-center justify-center bg-zinc-950/50 p-4"
          onClick={() => setBulkPreview(null)}
        >
          <div
            className="card max-h-[85vh] w-full max-w-2xl overflow-y-auto p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h3 className="text-base font-semibold text-ink">
                  Xem trước nhập hàng loạt ({formatNumber(bulkPreview.length)} tài khoản)
                </h3>
                <p className="text-xs text-ink-muted">
                  Kiểm tra nhanh danh sách trước khi xác nhận tạo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkPreview(null)}
                className="rounded p-1 text-ink-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {bulkErrors.length > 0 && (
              <div className="mb-3 rounded-lg border border-status-warning/30 bg-status-warning/10 p-3 text-xs text-status-warning">
                Có {formatNumber(bulkErrors.length)} dòng bị bỏ qua do thiếu dữ liệu (dòng{' '}
                {formatNumber(bulkErrors[0].row)}: {bulkErrors[0].message}).
              </div>
            )}
            <div className="overflow-x-auto rounded-lg border border-line">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-muted/60">
                  <tr>
                    <th className="px-3 py-2">Username</th>
                    <th className="px-3 py-2">Họ tên</th>
                    <th className="px-3 py-2">Email</th>
                    <th className="px-3 py-2">Vai trò</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {bulkPreview.slice(0, 30).map((row, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-1.5 font-mono">{row.username}</td>
                      <td className="px-3 py-1.5">{row.full_name}</td>
                      <td className="px-3 py-1.5 text-ink-muted">{row.email}</td>
                      <td className="px-3 py-1.5">{row.role}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBulkPreview(null)}
                className="btn-secondary"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmBulkImport()}
                disabled={importingBulk}
                className="btn-accent"
              >
                {importingBulk
                  ? 'Đang nhập...'
                  : `Xác nhận nhập ${formatNumber(bulkPreview.length)} tài khoản`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create User Modal */}
      {showCreateUser && (
        <div
          className="fixed inset-0 z-[85] flex items-center justify-center bg-zinc-950/50 p-4"
          onClick={() => setShowCreateUser(false)}
        >
          <div className="card w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="mb-4 text-base font-semibold text-ink">Tạo tài khoản mới</h3>
            <form onSubmit={handleCreateUser} className="space-y-3">
              <input
                className="input"
                placeholder="Họ và tên"
                value={uForm.full_name}
                onChange={(e) => setUForm({ ...uForm, full_name: e.target.value })}
                required
              />
              <input
                className="input"
                placeholder="Tên đăng nhập"
                value={uForm.username}
                onChange={(e) => setUForm({ ...uForm, username: e.target.value })}
                required
              />
              <input
                type="email"
                className="input"
                placeholder="Email"
                value={uForm.email}
                onChange={(e) => setUForm({ ...uForm, email: e.target.value })}
                required
              />
              <select
                className="input"
                value={uForm.role}
                onChange={(e) => setUForm({ ...uForm, role: e.target.value as UserRole })}
              >
                {ALL_RBAC_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {roleLabel(r)}
                  </option>
                ))}
              </select>
              <input
                type="password"
                className="input"
                placeholder="Mật khẩu (tối thiểu 6 ký tự)"
                minLength={6}
                value={uForm.password}
                onChange={(e) => setUForm({ ...uForm, password: e.target.value })}
                required
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateUser(false)}
                  className="btn-secondary"
                >
                  Hủy
                </button>
                <button type="submit" className="btn-accent">
                  Tạo tài khoản
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit User Modal */}
      {editUserTarget && (
        <div
          className="fixed inset-0 z-[85] flex items-center justify-center bg-zinc-950/50 p-4"
          onClick={() => setEditUserTarget(null)}
        >
          <div className="card w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="mb-1 text-base font-semibold text-ink">Chỉnh sửa tài khoản</h3>
            <p className="mb-4 font-mono text-xs text-ink-muted">@{editUserTarget.username}</p>
            <form onSubmit={handleSaveEditUser} className="space-y-3">
              <div>
                <label className="label">Họ và tên</label>
                <input
                  className="input"
                  value={editForm.full_name}
                  onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="label">Email</label>
                <input
                  type="email"
                  className="input"
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Vai trò</label>
                <select
                  className="input"
                  value={editForm.role}
                  onChange={(e) => setEditForm({ ...editForm, role: e.target.value as UserRole })}
                >
                  {ALL_RBAC_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {roleLabel(r)}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-secondary">
                <input
                  type="checkbox"
                  checked={editForm.is_active}
                  onChange={(e) => setEditForm({ ...editForm, is_active: e.target.checked })}
                  className="rounded accent-accent-600"
                />
                Tài khoản đang hoạt động
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditUserTarget(null)}
                  className="btn-secondary"
                >
                  Hủy
                </button>
                <button type="submit" className="btn-accent">
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetUserTarget && (
        <div
          className="fixed inset-0 z-[85] flex items-center justify-center bg-zinc-950/50 p-4"
          onClick={() => setResetUserTarget(null)}
        >
          <div className="card w-full max-w-sm p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-semibold text-ink">Đặt lại mật khẩu</h3>
            <p className="mt-1 text-xs text-ink-muted">Tài khoản: {resetUserTarget.username}</p>
            <form onSubmit={handleResetPassword} className="mt-4 space-y-3">
              <input
                type="password"
                className="input"
                placeholder="Nhập mật khẩu mới (tối thiểu 6 ký tự)"
                value={resetPw}
                onChange={(e) => setResetPw(e.target.value)}
                minLength={6}
                required
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetUserTarget(null)}
                  className="btn-secondary"
                >
                  Hủy
                </button>
                <button type="submit" className="btn-accent">
                  Lưu mật khẩu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteUserTarget)}
        title="Xóa người dùng?"
        description={`Xóa vĩnh viễn tài khoản "${deleteUserTarget?.username || ''}"?`}
        confirmLabel="Xóa tài khoản"
        destructive
        onConfirm={() => void handleDeleteUser()}
        onClose={() => setDeleteUserTarget(null)}
      />
      <AdminUserSecurityModal
        user={securityUserTarget}
        onClose={() => setSecurityUserTarget(null)}
      />
    </Layout>
  );
}
