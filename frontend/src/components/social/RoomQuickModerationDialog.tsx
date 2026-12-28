import React, { useEffect, useState } from 'react';
import { AlertTriangle, Ban, Loader2, Lock, Trash2, Unlock, X } from 'lucide-react';

export type QuickModAction = 'lock' | 'unlock' | 'ban' | 'delete';

export interface RoomQuickModerationDialogProps {
  open: boolean;
  action: QuickModAction | null;
  roomName: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (action: QuickModAction, reason: string) => void;
}

const ACTION_META: Record<
  QuickModAction,
  { title: string; cta: string; danger: boolean; defaultReason: string }
> = {
  lock: {
    title: 'Khóa phòng trò chuyện',
    cta: 'Xác nhận khóa phòng',
    danger: false,
    defaultReason: 'Tạm khóa để ổn định trật tự phòng học',
  },
  unlock: {
    title: 'Mở khóa phòng trò chuyện',
    cta: 'Xác nhận mở khóa',
    danger: false,
    defaultReason: 'Đã xử lý xong, mở lại phòng hoạt động bình thường',
  },
  ban: {
    title: 'Cấm hoạt động phòng',
    cta: 'Xác nhận cấm phòng',
    danger: true,
    defaultReason: 'Vi phạm quy định cộng đồng',
  },
  delete: {
    title: 'Xóa vĩnh viễn phòng',
    cta: 'Xóa vĩnh viễn',
    danger: true,
    defaultReason: 'Phòng không còn phù hợp hoặc vi phạm nghiêm trọng',
  },
};

export const RoomQuickModerationDialog: React.FC<RoomQuickModerationDialogProps> = ({
  open,
  action,
  roomName,
  busy = false,
  onCancel,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (open && action) {
      setReason(ACTION_META[action].defaultReason);
    }
  }, [open, action]);

  if (!open || !action) return null;

  const meta = ACTION_META[action];
  const Icon =
    action === 'lock'
      ? Lock
      : action === 'unlock'
      ? Unlock
      : action === 'ban'
      ? Ban
      : Trash2;

  return (
    <div
      style={{ zIndex: 'var(--z-modal, 50)' }}
      className="fixed inset-0 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={meta.title}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!reason.trim() || busy) return;
          onConfirm(action, reason.trim());
        }}
        className="w-full max-w-md space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                meta.danger
                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                  : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
              }`}
            >
              <Icon className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-sm font-extrabold text-ink">{meta.title}</h3>
              <p className="text-xs text-ink-muted">Đối tượng: {roomName}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Đóng hộp thoại kiểm duyệt"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {meta.danger && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Hành động này sẽ được ghi nhận vào nhật ký kiểm duyệt quản trị.</span>
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-bold text-ink">
            Lý do kiểm duyệt (bắt buộc)
          </label>
          <textarea
            rows={2}
            maxLength={240}
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Nhập lý do cụ thể..."
            className="input text-xs"
          />
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="btn-secondary min-h-[42px] px-4 text-xs"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={busy || !reason.trim()}
            className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-white disabled:opacity-50 ${
              meta.danger
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-amber-600 hover:bg-amber-700'
            }`}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4" />}
            {meta.cta}
          </button>
        </div>
      </form>
    </div>
  );
};

export default RoomQuickModerationDialog;
