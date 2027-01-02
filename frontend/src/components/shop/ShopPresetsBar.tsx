import React, { useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Gem,
  Layers,
  Loader2,
  Pencil,
  PlusCircle,
  Trash2,
  Wand2,
} from 'lucide-react';
import { PRESET_SLOT_UNLOCK_COSTS_MLD } from '@/catalog/v9CuratedCatalog';
import { useEconomy } from '@/contexts/EconomyContext';
import { useToast } from '@/contexts/ToastContext';
import { api, getAuthToken } from '@/lib/api';
import { playSfx } from '@/effects/soundEngine';
import type { LoadoutPreset } from '@/types';
import type { PresetSlotUnlockResponse } from '@/types/v9';

export interface ShopPresetsBarProps {
  presets: LoadoutPreset[];
  /** Current unlocked slot cap (default 3, expandable up to 5 with MLD). */
  maxPresets?: number;
  onSavePreset: (name: string) => Promise<LoadoutPreset | null>;
  onApplyPreset: (presetId: string) => Promise<boolean>;
  onRenamePreset: (presetId: string, newName: string) => Promise<boolean>;
  onDeletePreset: (presetId: string) => Promise<void>;
  onMaxPresetsChange?: (nextMax: number) => void;
}

const HARD_MAX_PRESET_SLOTS = 5;

export const ShopPresetsBar: React.FC<ShopPresetsBarProps> = React.memo(
  ({
    presets,
    maxPresets: propMaxPresets,
    onSavePreset,
    onApplyPreset,
    onRenamePreset,
    onDeletePreset,
    onMaxPresetsChange,
  }) => {
    const { wallet, refreshWallet } = useEconomy();
    const toast = useToast();
    const [collapsed, setCollapsed] = useState(false);
    const [draftName, setDraftName] = useState('');
    const [saving, setSaving] = useState(false);
    const [unlockingSlot, setUnlockingSlot] = useState(false);
    const [unlockedCapOverride, setUnlockedCapOverride] = useState<number | null>(null);
    const [applyingId, setApplyingId] = useState<string | null>(null);
    const [appliedId, setAppliedId] = useState<string | null>(null);
    const [renamingId, setRenamingId] = useState<string | null>(null);
    const [renameDraft, setRenameDraft] = useState('');

    const walletMaxPresets = (wallet as unknown as { max_presets?: number })?.max_presets;
    const baseCap =
      unlockedCapOverride ??
      (typeof walletMaxPresets === 'number' && walletMaxPresets >= 3
        ? Math.min(HARD_MAX_PRESET_SLOTS, walletMaxPresets)
        : typeof propMaxPresets === 'number' && propMaxPresets >= 3
        ? Math.min(HARD_MAX_PRESET_SLOTS, propMaxPresets)
        : 3);
    const effectiveMaxPresets = Math.max(baseCap, Math.min(HARD_MAX_PRESET_SLOTS, presets.length));
    const visiblePresets = presets.slice(0, effectiveMaxPresets);
    const nextSlotCostMld =
      effectiveMaxPresets < HARD_MAX_PRESET_SLOTS
        ? PRESET_SLOT_UNLOCK_COSTS_MLD[effectiveMaxPresets] ?? (effectiveMaxPresets === 3 ? 45 : 95)
        : null;

    const handleUnlockSlot = async () => {
      if (unlockingSlot || nextSlotCostMld === null) return;
      if (!getAuthToken()) {
        toast.info('Vui lòng đăng nhập để mở thêm Slot Bộ trang bị bằng MLD.');
        return;
      }
      const userMld = wallet.mld_balance ?? wallet.mlg_balance ?? 0;
      if (userMld < nextSlotCostMld) {
        toast.error(`Cần ${nextSlotCostMld} MLD để mở khóa Slot ${effectiveMaxPresets + 1}.`);
        return;
      }
      setUnlockingSlot(true);
      try {
        const res = await api.post<PresetSlotUnlockResponse>('/api/economy/presets/unlock-slot', {});
        const nextMax = Math.min(
          HARD_MAX_PRESET_SLOTS,
          Math.max(effectiveMaxPresets + 1, res?.max_presets ?? effectiveMaxPresets + 1)
        );
        setUnlockedCapOverride(nextMax);
        onMaxPresetsChange?.(nextMax);
        playSfx('purchase_mlc');
        await refreshWallet();
        toast.success(`Đã mở khóa Slot ${nextMax}/${HARD_MAX_PRESET_SLOTS} cho Bộ trang bị nhanh!`);
      } catch (err) {
        toast.error(
          err instanceof Error && err.message
            ? err.message
            : 'Không thể mở thêm Slot lúc này. Vui lòng thử lại sau.'
        );
      } finally {
        setUnlockingSlot(false);
      }
    };

    const handleSave = async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = draftName.trim();
      if (!trimmed || saving) return;
      setSaving(true);
      try {
        const res = await onSavePreset(trimmed);
        if (res) setDraftName('');
      } finally {
        setSaving(false);
      }
    };

    const handleApply = async (id: string) => {
      if (applyingId) return;
      setApplyingId(id);
      try {
        const ok = await onApplyPreset(id);
        if (ok) {
          setAppliedId(id);
          window.setTimeout(() => setAppliedId((cur) => (cur === id ? null : cur)), 2400);
        }
      } finally {
        setApplyingId(null);
      }
    };

    const handleRename = async (id: string) => {
      const next = renameDraft.trim();
      setRenamingId(null);
      if (!next) return;
      await onRenamePreset(id, next);
    };

    return (
      <section className="card border-accent-500/25 bg-surface p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent-600/15 text-accent-600">
              <Layers className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-xs font-bold text-ink">
                Bộ trang bị nhanh ({visiblePresets.length}/{effectiveMaxPresets})
              </h2>
              <p className="hidden truncate text-[11px] text-ink-muted sm:block">
                Lưu tối đa {effectiveMaxPresets} bộ (mở rộng đến {HARD_MAX_PRESET_SLOTS} slot bằng MLD) & đổi phong cách 1 chạm
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!collapsed && nextSlotCostMld !== null && (
              <button
                type="button"
                disabled={unlockingSlot}
                onClick={() => void handleUnlockSlot()}
                title={`Mở khóa Slot ${effectiveMaxPresets + 1}/${HARD_MAX_PRESET_SLOTS} với ${nextSlotCostMld} MLD`}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 text-[11px] font-bold text-sky-700 transition-colors hover:bg-sky-500/20 disabled:opacity-50 dark:text-cyan-300"
              >
                {unlockingSlot ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <PlusCircle className="h-3.5 w-3.5" />
                )}
                <span>Mở Slot +1</span>
                <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] tabular-nums">
                  <Gem className="h-2.5 w-2.5" />
                  {nextSlotCostMld} MLD
                </span>
              </button>
            )}
            {!collapsed && (
              <form onSubmit={(e) => void handleSave(e)} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  maxLength={40}
                  placeholder="Đặt tên bộ hiện tại..."
                  className="input h-8 w-36 px-2.5 text-xs sm:w-44"
                />
                <button
                  type="submit"
                  disabled={!draftName.trim() || saving || visiblePresets.length >= effectiveMaxPresets}
                  className="btn-accent h-8 shrink-0 px-2.5 text-[11px] font-bold disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <BookmarkPlus className="h-3.5 w-3.5" />
                  )}
                  Lưu bộ
                </button>
              </form>
            )}
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-surface-muted/60 px-2 text-[11px] font-semibold text-ink-secondary hover:bg-surface-muted hover:text-ink"
            >
              {collapsed ? (
                <>
                  Mở <ChevronDown className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Thu gọn <ChevronUp className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        </div>

        {!collapsed && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {visiblePresets.length === 0 ? (
              <p className="text-[11px] text-ink-muted">
                Chưa có Bộ trang bị nhanh nào. Hãy nhập tên ở góc phải để lưu ngay bộ trang bị hiện tại (không lo mất đồ khi đổi phong cách).
              </p>
            ) : (
              visiblePresets.map((preset) => {
                const isApplying = applyingId === preset.id;
                const isApplied = appliedId === preset.id;
                return (
                  <div
                    key={preset.id}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs transition-all ${
                      isApplied
                        ? 'border-status-success bg-status-success/10'
                        : 'border-line bg-surface-muted/45 hover:border-accent-500/50'
                    }`}
                  >
                    {renamingId === preset.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleRename(preset.id);
                        }}
                        className="flex items-center gap-1"
                      >
                        <input
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          autoFocus
                          className="input h-7 w-28 px-2 text-xs"
                        />
                        <button type="submit" className="btn-accent h-7 px-2 text-[11px]">
                          Lưu
                        </button>
                      </form>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={Boolean(applyingId)}
                          onClick={() => void handleApply(preset.id)}
                          className="inline-flex items-center gap-1.5 font-semibold text-ink hover:text-accent-600"
                          title={`Áp dụng nhanh bộ "${preset.name}"`}
                        >
                          {isApplying ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-600" />
                          ) : isApplied ? (
                            <Check className="h-3.5 w-3.5 text-status-success" />
                          ) : (
                            <Wand2 className="h-3.5 w-3.5 text-accent-600" />
                          )}
                          <span>{preset.name}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(preset.id);
                            setRenameDraft(preset.name);
                          }}
                          className="rounded p-1 text-ink-muted hover:text-ink"
                          aria-label={`Đổi tên ${preset.name}`}
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeletePreset(preset.id)}
                          className="rounded p-1 text-ink-muted hover:text-status-danger"
                          aria-label={`Xóa ${preset.name}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </section>
    );
  }
);

ShopPresetsBar.displayName = 'ShopPresetsBar';

export default ShopPresetsBar;
