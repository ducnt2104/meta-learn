import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Lock,
  Palette,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useEconomy } from '@/contexts/EconomyContext';
import { useToast } from '@/contexts/ToastContext';
import { equipExamShopItem, getUnifiedShopCatalogWithEtag } from '@/lib/api';
import { fetchWithSwrEtag } from '@/lib/swrCache';
import {
  EXAM_THEME_PRESETS,
  normalizeAnswerFxKey,
  normalizeCelebrationFxKey,
  normalizeExamThemeSkinKey,
  normalizeTimerSkinKey,
  normalizeTransitionFxKey,
  resolveExamThemePreset,
  type ExamShopItem,
  type ExamThemePresetMeta,
} from '@/types';

export interface ActiveExamPresentation {
  mode: 'teacher' | 'personal';
  themeId: string;
  themeSkinKey: ExamThemePresetMeta['skinKey'];
  answerFx: 'default' | 'ripple' | 'neon-pulse' | 'starlight';
  transitionFx: 'default' | 'smooth-slide' | 'spotlight';
  timerSkin: 'default' | 'minimal' | 'flip' | 'neon-ring';
  celebrationFx: 'default' | 'gold-confetti' | 'aurora' | 'galaxy-fireworks';
}

interface PreExamThemePickerProps {
  teacherThemeId?: string | null;
  allowStudentTheme?: boolean;
  value: ActiveExamPresentation;
  onChange: (next: ActiveExamPresentation) => void;
}

const PREF_MODE_KEY = 'metalearn_pre_exam_theme_mode_v1';

export function buildInitialExamPresentation(
  teacherThemeId: string | null | undefined,
  allowStudentTheme: boolean | undefined,
  examEquipped: {
    exam_theme?: string | null;
    answer_effect?: string | null;
    transition_effect?: string | null;
    timer_skin?: string | null;
    timer_style?: string | null;
    celebration_effect?: string | null;
  } | null | undefined
): ActiveExamPresentation {
  const allowed = allowStudentTheme !== false;
  const teacherPreset = resolveExamThemePreset(teacherThemeId);
  let savedMode: string | null = null;
  try {
    savedMode = typeof localStorage !== 'undefined' ? localStorage.getItem(PREF_MODE_KEY) : null;
  } catch {
    savedMode = null;
  }
  const hasPersonalTheme = Boolean(
    examEquipped?.exam_theme && examEquipped.exam_theme !== 'exam_theme_default'
  );
  const usePersonal = allowed && (savedMode === 'personal' || (savedMode !== 'teacher' && hasPersonalTheme));

  const chosenThemeId = usePersonal
    ? examEquipped?.exam_theme || 'exam_theme_default'
    : teacherPreset.id;

  return {
    mode: usePersonal ? 'personal' : 'teacher',
    themeId: chosenThemeId,
    themeSkinKey: normalizeExamThemeSkinKey(chosenThemeId),
    answerFx: usePersonal ? normalizeAnswerFxKey(examEquipped?.answer_effect) : 'default',
    transitionFx: usePersonal ? normalizeTransitionFxKey(examEquipped?.transition_effect) : 'default',
    timerSkin: usePersonal
      ? normalizeTimerSkinKey(examEquipped?.timer_skin ?? examEquipped?.timer_style)
      : 'default',
    celebrationFx: usePersonal
      ? normalizeCelebrationFxKey(examEquipped?.celebration_effect)
      : 'default',
  };
}

export function PreExamThemePicker({
  teacherThemeId,
  allowStudentTheme = true,
  value,
  onChange,
}: PreExamThemePickerProps) {
  const { isAuthenticated } = useAuth();
  const { wallet, updateExamEquipped } = useEconomy();
  const toast = useToast();

  const [quickOpen, setQuickOpen] = useState(false);
  const [equippingId, setEquippingId] = useState<string | null>(null);
  const [catalogOwnedIds, setCatalogOwnedIds] = useState<string[]>([]);

  const teacherPreset = useMemo(
    () => resolveExamThemePreset(teacherThemeId),
    [teacherThemeId]
  );

  // Hydrate owned exam themes from IndexedDB SWR catalog silently
  useEffect(() => {
    let alive = true;
    void fetchWithSwrEtag(
      'shop:unified:catalog',
      (etag) => getUnifiedShopCatalogWithEtag(etag),
      {
        staleTimeMs: 120_000,
        onRevalidated: (fresh) => {
          if (!alive) return;
          setCatalogOwnedIds(fresh.owned_items || []);
          if (fresh.exam_equipped) {
            updateExamEquipped(fresh.exam_equipped, { ownedItems: fresh.owned_items });
          }
        },
      }
    )
      .then((res) => {
        if (!alive) return;
        setCatalogOwnedIds(res.owned_items || []);
        if (res.exam_equipped) {
          updateExamEquipped(res.exam_equipped, { ownedItems: res.owned_items });
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [updateExamEquipped]);

  const ownedThemePresets = useMemo<ExamThemePresetMeta[]>(() => {
    const ownedSet = new Set<string>([
      'exam_theme_default',
      ...(wallet.owned_items || []),
      ...catalogOwnedIds,
    ]);
    return EXAM_THEME_PRESETS.filter(
      (preset) => preset.priceMlc === 0 || ownedSet.has(preset.id)
    );
  }, [wallet.owned_items, catalogOwnedIds]);

  const personalThemeId =
    value.mode === 'personal'
      ? value.themeId
      : wallet.exam_equipped?.exam_theme || 'exam_theme_default';
  const personalPreset = useMemo(
    () => resolveExamThemePreset(personalThemeId),
    [personalThemeId]
  );

  const selectTeacherMode = () => {
    try {
      localStorage.setItem(PREF_MODE_KEY, 'teacher');
    } catch {
      // ignore
    }
    onChange({
      mode: 'teacher',
      themeId: teacherPreset.id,
      themeSkinKey: teacherPreset.skinKey,
      answerFx: 'default',
      transitionFx: 'default',
      timerSkin: 'default',
      celebrationFx: 'default',
    });
  };

  const selectPersonalMode = (themeOverrideId?: string) => {
    try {
      localStorage.setItem(PREF_MODE_KEY, 'personal');
    } catch {
      // ignore
    }
    const targetId = themeOverrideId || personalPreset.id;
    onChange({
      mode: 'personal',
      themeId: targetId,
      themeSkinKey: normalizeExamThemeSkinKey(targetId),
      answerFx: normalizeAnswerFxKey(wallet.exam_equipped?.answer_effect),
      transitionFx: normalizeTransitionFxKey(wallet.exam_equipped?.transition_effect),
      timerSkin: normalizeTimerSkinKey(
        wallet.exam_equipped?.timer_skin ?? wallet.exam_equipped?.timer_style
      ),
      celebrationFx: normalizeCelebrationFxKey(wallet.exam_equipped?.celebration_effect),
    });
  };

  const handleQuickSwitchTheme = async (preset: ExamThemePresetMeta) => {
    // Immediate <1ms local switch
    selectPersonalMode(preset.id);
    updateExamEquipped({ exam_theme: preset.id });
    setQuickOpen(false);

    if (isAuthenticated) {
      setEquippingId(preset.id);
      try {
        const res = await equipExamShopItem(preset.id, 'exam_theme');
        if (res.exam_equipped) updateExamEquipped(res.exam_equipped);
      } catch {
        // Local choice remains active for this exam session
      } finally {
        setEquippingId(null);
      }
    }
    toast.success(`Đã chọn giao diện "${preset.name}" cho lượt thi này.`);
  };

  // Locked by teacher
  if (allowStudentTheme === false) {
    return (
      <div className="rounded-2xl border border-line bg-surface-muted/45 p-3.5 text-xs">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface text-ink-secondary border border-line">
            <Lock className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-ink">Giao diện phòng thi: {teacherPreset.name}</p>
              <span className="flex items-center gap-1">
                {teacherPreset.colors.map((hex, i) => (
                  <span
                    key={i}
                    className="h-3.5 w-3.5 rounded-full border border-black/15"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </span>
            </div>
            <p className="text-[11px] leading-relaxed text-ink-muted">
              Kỳ thi này áp dụng giao diện chuẩn của đề do giáo viên thiết lập.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Active effects summary for Personal card
  const activeFxCount = [
    wallet.exam_equipped?.answer_effect,
    wallet.exam_equipped?.transition_effect,
    wallet.exam_equipped?.timer_skin ?? wallet.exam_equipped?.timer_style,
    wallet.exam_equipped?.celebration_effect,
  ].filter((id) => Boolean(id && !id.endsWith('_default'))).length;

  return (
    <div className="space-y-2.5 rounded-2xl border border-line bg-surface-muted/35 p-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 font-semibold text-ink">
          <Palette className="h-4 w-4 text-accent-600" />
          Chọn giao diện làm bài
        </p>
        <span className="text-[11px] text-ink-muted">Áp dụng tức thì khi vào phòng thi</span>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {/* Card 1: Teacher's Exam Theme */}
        <button
          type="button"
          onClick={selectTeacherMode}
          className={`flex min-h-[82px] flex-col justify-between rounded-xl border p-3 text-left transition-colors ${
            value.mode === 'teacher'
              ? 'border-accent-600 bg-accent-50/60 ring-1 ring-accent-500/40 dark:bg-accent-950/35'
              : 'border-line bg-surface hover:bg-surface-muted/60'
          }`}
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-ink">Giao diện đề của Giáo viên</span>
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                value.mode === 'teacher'
                  ? 'border-accent-600 bg-accent-600 text-white'
                  : 'border-line-strong bg-surface'
              }`}
            >
              {value.mode === 'teacher' && <Check className="h-3 w-3" />}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="truncate font-semibold text-ink-secondary">{teacherPreset.name}</span>
            <span className="flex shrink-0 items-center gap-1">
              {teacherPreset.colors.map((hex, idx) => (
                <span
                  key={idx}
                  className="h-3.5 w-3.5 rounded-full border border-black/15"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </span>
          </div>
        </button>

        {/* Card 2: Student's Personal Theme + Quick Switcher */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => selectPersonalMode()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              selectPersonalMode();
            }
          }}
          className={`relative flex min-h-[82px] cursor-pointer flex-col justify-between rounded-xl border p-3 text-left transition-colors ${
            value.mode === 'personal'
              ? 'border-accent-600 bg-accent-50/60 ring-1 ring-accent-500/40 dark:bg-accent-950/35'
              : 'border-line bg-surface hover:bg-surface-muted/60'
          }`}
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-ink">
              <Sparkles className="h-3.5 w-3.5 text-accent-600" />
              Giao diện của tôi
            </span>
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                value.mode === 'personal'
                  ? 'border-accent-600 bg-accent-600 text-white'
                  : 'border-line-strong bg-surface'
              }`}
            >
              {value.mode === 'personal' && <Check className="h-3 w-3" />}
            </span>
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="flex shrink-0 items-center gap-0.5">
                  {personalPreset.colors.map((hex, idx) => (
                    <span
                      key={idx}
                      className="h-3 w-3 rounded-full border border-black/15"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </span>
                <span className="truncate font-semibold text-ink-secondary">
                  {personalPreset.name}
                </span>
              </div>
              {activeFxCount > 0 && (
                <p className="mt-0.5 text-[10px] text-ink-muted">
                  +{activeFxCount} hiệu ứng đang trang bị
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setQuickOpen((v) => !v);
              }}
              className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-accent-600 hover:border-accent-500 hover:bg-accent-50 dark:hover:bg-accent-950/50"
            >
              <RefreshCw className="h-3 w-3" />
              Đổi nhanh
            </button>
          </div>
        </div>
      </div>

      {/* Quick Theme Switcher Modal / Bottom Sheet */}
      {quickOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-zinc-950/50 md:items-center md:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Đổi nhanh giao diện phòng thi đã sở hữu"
          onClick={() => setQuickOpen(false)}
        >
          <div
            className="animate-sheet-up w-full max-w-md rounded-t-3xl border border-line bg-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl md:rounded-2xl md:p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between border-b border-line pb-3">
              <div>
                <h3 className="text-sm font-bold text-ink">
                  Giao diện phòng thi của bạn ({ownedThemePresets.length})
                </h3>
                <p className="text-[11px] text-ink-muted">
                  Chọn nhanh để dùng ngay trong lượt thi này mà không rời phòng.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted"
                aria-label="Đóng chọn giao diện nhanh"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[55vh] space-y-2 overflow-y-auto pr-0.5">
              {ownedThemePresets.map((preset) => {
                const selected = value.mode === 'personal' && personalPreset.id === preset.id;
                const busy = equippingId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={busy}
                    onClick={() => void handleQuickSwitchTheme(preset)}
                    className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
                      selected
                        ? 'border-accent-600 bg-accent-50/70 dark:bg-accent-950/40'
                        : 'border-line bg-surface hover:bg-surface-muted'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div
                        className="flex h-9 w-12 shrink-0 items-end justify-end rounded-lg border border-black/15 p-1"
                        style={{
                          background: `linear-gradient(135deg, ${preset.colors[0]}, ${preset.colors[1]} 55%, ${preset.colors[2]})`,
                        }}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-white/80"
                          style={{ backgroundColor: preset.colors[2] }}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-ink">{preset.name}</p>
                        <p className="truncate text-[11px] text-ink-muted">{preset.description}</p>
                      </div>
                    </div>
                    {selected ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        <Check className="h-3 w-3" /> Đang chọn
                      </span>
                    ) : (
                      <span className="shrink-0 text-[11px] font-semibold text-accent-600">
                        Chọn
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-[11px]">
              <span className="text-ink-muted">Muốn mở khóa thêm chủ đề mới?</span>
              <Link
                to="/shop?tab=exam_room"
                className="inline-flex items-center gap-1 font-semibold text-accent-600 hover:underline"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                Ghé Cửa hàng
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Re-export ExamShopItem type convenience for callers
export type { ExamShopItem };
