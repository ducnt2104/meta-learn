import React, { useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  Crown,
  Flame,
  GraduationCap,
  Heart,
  Loader2,
  Plus,
  Shield,
  Sparkles,
  Star,
  Target,
  Trash2,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import {
  createTeacherBadge,
  deleteTeacherBadge,
  listTeacherBadges,
  type TeacherBadgeBorderStyle,
  type TeacherBadgeShape,
  type TeacherCustomBadge,
} from '@/lib/apiV7TeacherAdmin';
import { useToast } from '@/contexts/ToastContext';

const SHAPE_OPTIONS: Array<{ id: TeacherBadgeShape; label: string }> = [
  { id: 'shield', label: 'Khiên' },
  { id: 'star', label: 'Ngôi sao' },
  { id: 'hexagon', label: 'Lục giác' },
  { id: 'crown', label: 'Vương miện' },
  { id: 'medal', label: 'Huy chương' },
];

const ICON_OPTIONS: Array<{
  id: string;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'trophy', label: 'Cúp vàng', Icon: Trophy },
  { id: 'star', label: 'Ngôi sao', Icon: Star },
  { id: 'crown', label: 'Vương miện', Icon: Crown },
  { id: 'flame', label: 'Ngọn lửa', Icon: Flame },
  { id: 'zap', label: 'Tia chớp', Icon: Zap },
  { id: 'sparkles', label: 'Ánh sao', Icon: Sparkles },
  { id: 'shield', label: 'Khiên', Icon: Shield },
  { id: 'award', label: 'Huy chương', Icon: Award },
  { id: 'graduation', label: 'Học thuật', Icon: GraduationCap },
  { id: 'book', label: 'Sách tri thức', Icon: BookOpen },
  { id: 'target', label: 'Mục tiêu', Icon: Target },
  { id: 'heart', label: 'Tâm huyết', Icon: Heart },
];

const GRADIENT_PRESETS: Array<{ label: string; from: string; to: string }> = [
  { label: 'Hoàng Kim', from: '#f59e0b', to: '#ea580c' },
  { label: 'Thiên Hà', from: '#4f46e5', to: '#a855f7' },
  { label: 'Ngọc Lục Bảo', from: '#10b981', to: '#06b6d4' },
  { label: 'Hồng Ngọc', from: '#ec4899', to: '#e11d48' },
  { label: 'Lam Băng', from: '#0284c7', to: '#2563eb' },
  { label: 'Hắc Diện Thạch', from: '#334155', to: '#0f172a' },
];

const BORDER_OPTIONS: Array<{ id: TeacherBadgeBorderStyle; label: string }> = [
  { id: 'solid', label: 'Viền chuẩn' },
  { id: 'glow', label: 'Hào quang phát sáng' },
  { id: 'shimmer', label: 'Ánh kim lấp lánh' },
  { id: 'rainbow', label: 'Viền cầu vồng' },
  { id: 'pulse', label: 'Nhịp sáng nổi bật' },
];

function getShapeClipPath(shape: TeacherBadgeShape): string | undefined {
  switch (shape) {
    case 'shield':
      return 'polygon(50% 0%, 95% 15%, 90% 68%, 50% 100%, 10% 68%, 5% 15%)';
    case 'star':
      return 'polygon(50% 0%, 63% 34%, 99% 35%, 70% 57%, 81% 92%, 50% 71%, 19% 92%, 30% 57%, 1% 35%, 37% 34%)';
    case 'hexagon':
      return 'polygon(25% 5%, 75% 5%, 98% 50%, 75% 95%, 25% 95%, 2% 50%)';
    case 'crown':
      return 'polygon(8% 84%, 4% 25%, 28% 52%, 50% 10%, 72% 52%, 96% 25%, 92% 84%)';
    case 'medal':
    default:
      return undefined;
  }
}

export function TeacherBadgePreview({
  badge,
  size = 56,
}: {
  badge: {
    shape: TeacherBadgeShape;
    icon: string;
    gradient_from: string;
    gradient_to: string;
    border_style: TeacherBadgeBorderStyle;
    name?: string;
  };
  size?: number;
}) {
  const iconEntry =
    ICON_OPTIONS.find((i) => i.id === badge.icon) || ICON_OPTIONS[0];
  const IconComp = iconEntry.Icon;
  const clipPath = getShapeClipPath(badge.shape);

  const ringClass =
    badge.border_style === 'pulse'
      ? 'animate-pulse ring-2 ring-amber-400/80'
      : badge.border_style === 'glow'
      ? 'shadow-[0_0_20px_rgba(245,158,11,0.55)] ring-2 ring-white/80'
      : badge.border_style === 'rainbow'
      ? 'ring-2 ring-fuchsia-400 shadow-[0_0_18px_rgba(168,85,247,0.55)]'
      : badge.border_style === 'shimmer'
      ? 'ring-2 ring-amber-200 shadow-lg'
      : 'ring-1 ring-white/50 shadow';

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center text-white ${
        badge.shape === 'medal' ? 'rounded-full' : 'rounded-xl'
      } ${ringClass}`}
      style={{
        width: size,
        height: size,
        background: `linear-gradient(135deg, ${badge.gradient_from}, ${badge.gradient_to})`,
        clipPath,
      }}
      title={badge.name || 'Phù hiệu giáo viên'}
    >
      <IconComp
        className={size >= 56 ? 'h-6 w-6 drop-shadow' : size >= 36 ? 'h-4 w-4' : 'h-3.5 w-3.5'}
      />
    </div>
  );
}

interface TeacherBadgeStudioModalProps {
  open: boolean;
  onClose: () => void;
  onBadgeCreated?: (badge: TeacherCustomBadge) => void;
  onBadgesChanged?: (badges: TeacherCustomBadge[]) => void;
  selectedBadgeId?: string | null;
  onSelectBadge?: (badge: TeacherCustomBadge) => void;
}

export const TeacherBadgeStudioModal: React.FC<TeacherBadgeStudioModalProps> = ({
  open,
  onClose,
  onBadgeCreated,
  onBadgesChanged,
  selectedBadgeId,
  onSelectBadge,
}) => {
  const toast = useToast();
  const [badges, setBadges] = useState<TeacherCustomBadge[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [shape, setShape] = useState<TeacherBadgeShape>('shield');
  const [icon, setIcon] = useState('trophy');
  const [gradientFrom, setGradientFrom] = useState('#f59e0b');
  const [gradientTo, setGradientTo] = useState('#ea580c');
  const [borderStyle, setBorderStyle] = useState<TeacherBadgeBorderStyle>('glow');

  const fetchBadges = async () => {
    setLoading(true);
    try {
      const list = await listTeacherBadges();
      setBadges(list);
      onBadgesChanged?.(list);
    } catch {
      setBadges([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    void fetchBadges();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      toast.warning('Vui lòng nhập tên phù hiệu (tối thiểu 2 ký tự).');
      return;
    }
    setSaving(true);
    try {
      const res = await createTeacherBadge({
        name: trimmedName,
        description: description.trim() || 'Phù hiệu khen thưởng do giáo viên thiết kế.',
        shape,
        icon,
        gradient_from: gradientFrom,
        gradient_to: gradientTo,
        border_style: borderStyle,
      });
      const nextList = [res.badge, ...badges];
      setBadges(nextList);
      onBadgesChanged?.(nextList);
      onBadgeCreated?.(res.badge);
      setName('');
      setDescription('');
      toast.success(`Đã tạo phù hiệu "${res.badge.name}" thành công!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể lưu phù hiệu lúc này.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (badge: TeacherCustomBadge) => {
    setDeletingId(badge.id);
    try {
      await deleteTeacherBadge(badge.id);
      const nextList = badges.filter((b) => b.id !== badge.id);
      setBadges(nextList);
      onBadgesChanged?.(nextList);
      toast.info(`Đã xóa phù hiệu "${badge.name}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể xóa phù hiệu này.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/65 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Xưởng Thiết Kế Phù Hiệu Giáo Viên"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl border border-line bg-surface shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <Award className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-ink">Xưởng Thiết Kế Phù Hiệu</h2>
              <p className="text-[11px] text-ink-muted">
                Tự thiết kế phù hiệu khen thưởng độc quyền để đính kèm vào mốc thưởng đề thi hoặc bài học.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted hover:text-ink sm:h-9 sm:w-9"
            aria-label="Đóng xưởng phù hiệu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid flex-1 gap-5 overflow-y-auto p-5 lg:grid-cols-12">
          {/* Left: Visual Designer Form */}
          <form onSubmit={handleCreate} className="space-y-4 text-xs lg:col-span-7">
            {/* Live Preview Card */}
            <div className="flex items-center gap-4 rounded-2xl border border-line bg-surface-muted/40 p-4">
              <TeacherBadgePreview
                badge={{
                  shape,
                  icon,
                  gradient_from: gradientFrom,
                  gradient_to: gradientTo,
                  border_style: borderStyle,
                  name: name || 'Xem trước phù hiệu',
                }}
                size={72}
              />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Xem trước trực tiếp
                </p>
                <p className="mt-0.5 truncate text-base font-bold text-ink">
                  {name.trim() || 'Thủ Khoa Xuất Sắc'}
                </p>
                <p className="mt-0.5 line-clamp-2 text-[11px] text-ink-muted">
                  {description.trim() || 'Dành tặng học sinh đạt thành tích vượt trội trong kỳ thi.'}
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">Tên phù hiệu *</label>
                <input
                  className="input min-h-[44px] text-xs sm:min-h-[38px]"
                  maxLength={50}
                  placeholder="Vd: Thủ Khoa Giải Tích, Kiện Tướng 10 Điểm..."
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="label">Kiểu viền hiệu ứng</label>
                <select
                  className="input min-h-[44px] text-xs sm:min-h-[38px]"
                  value={borderStyle}
                  onChange={(e) => setBorderStyle(e.target.value as TeacherBadgeBorderStyle)}
                >
                  {BORDER_OPTIONS.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="label">Mô tả ý nghĩa</label>
              <input
                className="input min-h-[44px] text-xs sm:min-h-[38px]"
                maxLength={140}
                placeholder="Ghi chú ngắn gọn khi học sinh nhận được phù hiệu này..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            {/* Shape Picker */}
            <div className="space-y-1.5">
              <label className="block font-semibold text-ink">Hình khối phù hiệu</label>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {SHAPE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setShape(opt.id)}
                    className={`min-h-[44px] rounded-xl border px-2 py-2 text-center font-semibold transition-colors sm:min-h-[36px] ${
                      shape === opt.id
                        ? 'border-accent-500 bg-accent-500/15 text-accent-700 dark:text-accent-300'
                        : 'border-line bg-surface text-ink-secondary hover:border-line-strong'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Icon Picker */}
            <div className="space-y-1.5">
              <label className="block font-semibold text-ink">Biểu tượng trung tâm</label>
              <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                {ICON_OPTIONS.map((opt) => {
                  const IconComp = opt.Icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setIcon(opt.id)}
                      className={`flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl border p-2 text-[10px] font-medium transition-colors ${
                        icon === opt.id
                          ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'border-line bg-surface text-ink-secondary hover:border-line-strong'
                      }`}
                    >
                      <IconComp className="h-4 w-4" />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Gradient Colors */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-semibold text-ink">Màu sắc chuyển sắc</label>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                    Từ
                    <input
                      type="color"
                      value={gradientFrom}
                      onChange={(e) => setGradientFrom(e.target.value)}
                      className="h-7 w-7 cursor-pointer rounded border border-line bg-transparent"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                    Đến
                    <input
                      type="color"
                      value={gradientTo}
                      onChange={(e) => setGradientTo(e.target.value)}
                      className="h-7 w-7 cursor-pointer rounded border border-line bg-transparent"
                    />
                  </label>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {GRADIENT_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setGradientFrom(p.from);
                      setGradientTo(p.to);
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-ink hover:border-accent-500"
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full"
                      style={{ background: `linear-gradient(135deg, ${p.from}, ${p.to})` }}
                    />
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="btn-accent min-h-[44px] w-full text-xs font-semibold"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              {saving ? 'Đang lưu phù hiệu...' : 'Lưu vào Bộ sưu tập Phù hiệu của tôi'}
            </button>
          </form>

          {/* Right: Saved Badges Library */}
          <div className="flex flex-col space-y-3 border-t border-line pt-4 text-xs lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink">
                Phù hiệu đã tạo ({badges.length})
              </h3>
            </div>
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-ink-muted">
                <Loader2 className="h-4 w-4 animate-spin" /> Đang tải...
              </div>
            ) : badges.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line p-6 text-center text-ink-muted">
                Bạn chưa thiết kế phù hiệu nào. Hãy tạo mẫu đầu tiên ở bên trái để đính kèm làm phần thưởng đề thi!
              </div>
            ) : (
              <div className="max-h-[440px] space-y-2.5 overflow-y-auto pr-1">
                {badges.map((b) => {
                  const isSelected = selectedBadgeId === b.id;
                  return (
                    <div
                      key={b.id}
                      className={`flex items-center gap-3 rounded-xl border p-3 transition-colors ${
                        isSelected
                          ? 'border-accent-500 bg-accent-500/10'
                          : 'border-line bg-surface-muted/30'
                      }`}
                    >
                      <TeacherBadgePreview badge={b} size={44} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bold text-ink">{b.name}</p>
                        <p className="line-clamp-2 text-[11px] text-ink-muted">{b.description}</p>
                      </div>
                      <div className="flex shrink-0 flex-col gap-1">
                        {onSelectBadge && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectBadge(b);
                              onClose();
                            }}
                            className="btn-accent min-h-[34px] px-2.5 text-[11px]"
                          >
                            {isSelected ? 'Đã chọn' : 'Chọn'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={deletingId === b.id}
                          onClick={() => void handleDelete(b)}
                          className="btn-ghost min-h-[32px] justify-center px-2 text-rose-600"
                          title="Xóa phù hiệu"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
