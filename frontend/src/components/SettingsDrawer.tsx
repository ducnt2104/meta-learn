import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BookMarked,
  Check,
  ChevronDown,
  Cpu,
  Lock,
  Music2,
  Palette,
  PlayCircle,
  RotateCcw,
  ShoppingBag,
  SlidersHorizontal,
  Square,
  Type,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { useEconomy } from '@/contexts/EconomyContext';
import { useGraphics } from '@/contexts/GraphicsContext';
import {
  BORDER_RADIUS_OPTIONS,
  CURATED_LEARNING_THEMES,
  FONT_SCALE_OPTIONS,
  PERFORMANCE_MODE_OPTIONS,
  THEME_CATALOG,
  isCuratedThemeActive,
  useTheme,
  type FontFamilyOption,
} from '@/contexts/ThemeContext';
import { openHandbook } from './HandbookCornerWidget';
import { launchOnboardingTour } from './OnboardingTour';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
}

const FONT_OPTIONS: Array<{ id: FontFamilyOption; label: string; sample: string }> = [
  { id: 'inter', label: 'Inter', sample: 'Hiện đại, rõ dấu' },
  { id: 'lexend', label: 'Lexend', sample: 'Tối ưu đọc nhanh' },
  { id: 'serif', label: 'Merriweather', sample: 'Sách giáo khoa' },
  { id: 'mono', label: 'JetBrains Mono', sample: 'Công thức & mã' },
];

export const AUDIO_MIXER_STORAGE_KEY = 'metalearn_audio_mixer_v3';

export interface LocalAudioMixerPrefs {
  bgmVolume: number;
  voiceVolume: number;
}

export function readAudioMixerPrefs(): LocalAudioMixerPrefs {
  try {
    const raw = localStorage.getItem(AUDIO_MIXER_STORAGE_KEY);
    if (!raw) return { bgmVolume: 0.35, voiceVolume: 0.7 };
    const parsed = JSON.parse(raw) as Partial<LocalAudioMixerPrefs>;
    return {
      bgmVolume:
        typeof parsed.bgmVolume === 'number' && Number.isFinite(parsed.bgmVolume)
          ? Math.max(0, Math.min(1, parsed.bgmVolume))
          : 0.35,
      voiceVolume:
        typeof parsed.voiceVolume === 'number' && Number.isFinite(parsed.voiceVolume)
          ? Math.max(0, Math.min(1, parsed.voiceVolume))
          : 0.7,
    };
  } catch {
    return { bgmVolume: 0.35, voiceVolume: 0.7 };
  }
}

export function writeAudioMixerPrefs(prefs: LocalAudioMixerPrefs): void {
  try {
    localStorage.setItem(AUDIO_MIXER_STORAGE_KEY, JSON.stringify(prefs));
    window.dispatchEvent(new CustomEvent('metalearn:audio-mixer-changed', { detail: prefs }));
  } catch {
    // ignore storage quota errors
  }
}

export function SettingsDrawer({ open, onClose }: SettingsDrawerProps) {
  const navigate = useNavigate();
  const {
    settings,
    activeTheme,
    persistedTheme,
    setThemeId,
    updateSettings,
    setBorderRadius,
    resetSettings,
    performanceMode,
    setPerformanceMode,
  } = useTheme();
  const {
    isThemeOwned,
    equipItem,
    masterVolume,
    setMasterVolume,
    soundMuted,
    setSoundMuted,
  } = useEconomy();
  const {
    tier: graphicsTier,
    isManualDefault,
    setTierPreview,
    saveAsDefaultTier,
    reDetectDeviceTier,
    ultraSmoothMode,
    setUltraSmoothMode,
    autoThrottled,
  } = useGraphics();

  const [mixer, setMixer] = useState<LocalAudioMixerPrefs>(() => readAudioMixerPrefs());
  const [showShopThemes, setShowShopThemes] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMixer(readAudioMixerPrefs());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const extraShopThemes = THEME_CATALOG.filter(
    (t) => t.id !== 'light' && t.id !== 'dark' && (t.free || isThemeOwned(t.id))
  );
  const lockedCount = THEME_CATALOG.filter((t) => !t.free && !isThemeOwned(t.id)).length;

  const handleMixerChange = (partial: Partial<LocalAudioMixerPrefs>) => {
    const next = { ...mixer, ...partial };
    setMixer(next);
    writeAudioMixerPrefs(next);
  };

  return (
    <div
      className="no-print fixed inset-0 z-[90] flex justify-end bg-black/50"
      data-no-print="true"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Cài đặt nhanh"
    >
      <div
        className="flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-line bg-surface text-ink shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-surface px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-ink">Cài đặt nhanh</h2>
            <p className="text-xs text-ink-muted">Áp dụng tức thì cho phiên làm việc</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink"
            aria-label="Đóng cài đặt nhanh"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 p-5">
          {/* 5 Curated Learning Themes — Front and Center */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                <Palette className="h-3.5 w-3.5 text-accent-600" />
                Chủ đề học tập
              </h3>
              <span className="text-[11px] text-ink-muted">Đổi màu tức thì</span>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {CURATED_LEARNING_THEMES.map((item) => {
                const active = isCuratedThemeActive(activeTheme, item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-theme-choice={item.id}
                    onClick={() => setThemeId(item.id)}
                    aria-pressed={active}
                    className={`flex items-center gap-3 rounded-xl border p-2.5 text-left transition-colors ${
                      active
                        ? 'border-accent-600 bg-accent-500/15 ring-1 ring-accent-500/30'
                        : 'border-line bg-surface hover:border-line-strong hover:bg-surface-muted'
                    }`}
                  >
                    {/* Live Mini-Surface Preview */}
                    <div
                      className="flex h-11 w-14 shrink-0 flex-col justify-between rounded-lg border border-line-strong p-1.5"
                      style={{ backgroundColor: item.swatches[0] }}
                      aria-hidden="true"
                    >
                      <div
                        className="h-2.5 w-full rounded-sm"
                        style={{ backgroundColor: item.swatches[1] }}
                      />
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className="h-1.5 w-5 rounded-full opacity-75"
                          style={{ backgroundColor: item.isDark ? '#F8FAFC' : '#1E2430' }}
                        />
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: item.swatches[2] }}
                        />
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-semibold text-ink">{item.label}</p>
                        {active && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                            <Check className="h-3 w-3" /> Đang dùng
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-ink-muted">
                        {item.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Collapsible Extra Shop Themes */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowShopThemes((v) => !v)}
                className="flex w-full items-center justify-between rounded-xl border border-line bg-surface-muted/40 px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink"
              >
                <span>Chủ đề bổ sung & Cửa hàng ({extraShopThemes.length})</span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-150 ${
                    showShopThemes ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {showShopThemes && (
                <div className="mt-2 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    {extraShopThemes.map((item) => {
                      const active = persistedTheme === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => equipItem('themes', item.id)}
                          className={`flex flex-col items-start gap-1.5 rounded-xl border p-2.5 text-left transition-colors ${
                            active
                              ? 'border-accent-600 bg-accent-500/15'
                              : 'border-line bg-surface hover:bg-surface-muted'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-1">
                            <span className="flex items-center gap-1">
                              {item.swatches.map((hex, idx) => (
                                <span
                                  key={idx}
                                  className="h-3 w-3 rounded-full border border-line-strong"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </span>
                            {active && <Check className="h-3.5 w-3.5 text-accent-600" />}
                          </div>
                          <p className="line-clamp-1 text-xs font-semibold text-ink">
                            {item.label}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {lockedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        navigate('/shop?tab=themes');
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-dashed border-line bg-surface-muted/40 px-3 py-2 text-left text-xs text-ink-secondary transition-colors hover:border-accent-500 hover:text-ink"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Lock className="h-3.5 w-3.5 text-status-warning" />
                        <span>Còn {lockedCount} chủ đề đặc biệt trong Cửa hàng</span>
                      </span>
                      <span className="font-semibold text-accent-600">Mở khóa →</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Ultra-Smooth Battery Saver Toggle */}
          <section className="space-y-2 border-t border-line pt-5">
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-accent-500/35 bg-accent-500/10 p-3.5">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent-600/15 text-accent-600">
                  <Zap className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-bold text-ink">Chế độ Siêu mượt (Tiết kiệm pin)</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-ink-muted">
                    Giảm hiệu ứng nặng, giữ đủ màu sắc và độ tương phản để cuộn & làm bài luôn tức thì.
                  </p>
                  {autoThrottled && !ultraSmoothMode && (
                    <p className="mt-1 text-[10px] font-semibold text-accent-600">
                      Hệ thống đang tự tối ưu nhẹ hiệu ứng nền để giữ trải nghiệm mượt.
                    </p>
                  )}
                </div>
              </div>
              <input
                type="checkbox"
                checked={ultraSmoothMode}
                onChange={(e) => setUltraSmoothMode(e.target.checked)}
                aria-label="Chế độ Siêu mượt (Tiết kiệm pin)"
                className="h-5 w-5 shrink-0 accent-accent-600"
              />
            </label>
          </section>

          {/* 3-Channel Audio Controls */}
          <section className="space-y-3 border-t border-line pt-5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                <Music2 className="h-3.5 w-3.5" /> Âm lượng
              </h3>
              <button
                type="button"
                onClick={() => setSoundMuted(!soundMuted)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                  soundMuted
                    ? 'border-status-danger/40 bg-status-danger/10 text-status-danger'
                    : 'border-line bg-surface text-ink-secondary hover:text-ink'
                }`}
              >
                {soundMuted ? (
                  <VolumeX className="h-3.5 w-3.5" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 text-accent-600" />
                )}
                {soundMuted ? 'Đang tắt tiếng' : 'Đang bật'}
              </button>
            </div>

            <div className="space-y-2.5 rounded-xl border border-line bg-surface-muted/35 p-3 text-xs">
              <div>
                <div className="mb-1 flex justify-between">
                  <span className="font-medium text-ink">Âm thanh hiệu ứng</span>
                  <span className="font-mono text-ink-muted">
                    {soundMuted ? 0 : Math.round(masterVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={soundMuted ? 0 : masterVolume}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (soundMuted && v > 0) setSoundMuted(false);
                    setMasterVolume(v);
                  }}
                  aria-label="Âm lượng hiệu ứng tương tác"
                  className="w-full accent-accent-600"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between">
                  <span className="font-medium text-ink">Nhạc nền tập trung</span>
                  <span className="font-mono text-ink-muted">
                    {soundMuted ? 0 : Math.round(mixer.bgmVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={soundMuted ? 0 : mixer.bgmVolume}
                  onChange={(e) => handleMixerChange({ bgmVolume: Number(e.target.value) })}
                  aria-label="Âm lượng nhạc nền tập trung"
                  className="w-full accent-accent-600"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between">
                  <span className="font-medium text-ink">Giọng đọc & Âm thanh tùy chỉnh</span>
                  <span className="font-mono text-ink-muted">
                    {soundMuted ? 0 : Math.round(mixer.voiceVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={soundMuted ? 0 : mixer.voiceVolume}
                  onChange={(e) => handleMixerChange({ voiceVolume: Number(e.target.value) })}
                  aria-label="Âm lượng giọng đọc và nguồn tùy chỉnh"
                  className="w-full accent-accent-600"
                />
              </div>
            </div>
          </section>

          {/* Typography & Border Radius */}
          <section className="space-y-3 border-t border-line pt-5">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">
              <Type className="h-3.5 w-3.5" /> Cỡ chữ & Kiểu chữ
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {FONT_SCALE_OPTIONS.map((opt) => {
                const active = settings.fontScale === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateSettings({ fontScale: opt.id })}
                    className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                      active
                        ? 'border-accent-600 bg-accent-500/15 text-ink'
                        : 'border-line text-ink-secondary hover:bg-surface-muted'
                    }`}
                  >
                    <p className="text-xs font-semibold">{opt.label}</p>
                    <p className="font-mono text-[10px] text-ink-muted">{opt.hint}</p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {FONT_OPTIONS.map((f) => {
                const active = settings.fontFamily === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => updateSettings({ fontFamily: f.id })}
                    className={`rounded-xl border p-2.5 text-left transition-colors ${
                      active
                        ? 'border-accent-600 bg-accent-500/15'
                        : 'border-line hover:bg-surface-muted'
                    }`}
                  >
                    <p className="text-xs font-semibold text-ink">{f.label}</p>
                    <p className="text-[10px] text-ink-muted">{f.sample}</p>
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5 pt-1">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-muted">
                <Square className="h-3 w-3" /> Độ bo góc
              </p>
              <div className="grid grid-cols-3 gap-2">
                {BORDER_RADIUS_OPTIONS.map((opt) => {
                  const active = settings.borderRadius === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBorderRadius(opt.id)}
                      className={`rounded-xl border px-2.5 py-2 text-left transition-colors ${
                        active
                          ? 'border-accent-600 bg-accent-500/15 text-ink'
                          : 'border-line text-ink-secondary hover:bg-surface-muted'
                      }`}
                    >
                      <p className="text-xs font-semibold">{opt.label}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Adaptive Graphics & Live Background Glass Controls */}
          <section className="space-y-3 border-t border-line pt-5">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">
              <Cpu className="h-3.5 w-3.5" /> Đồ họa thích ứng & Nền động
            </h3>

            {/* 5-Mode Adaptive Graphics Selector: Tự động / Thấp / Trung bình / Cao / Siêu nét */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-ink-secondary">Chất lượng đồ họa</p>
              <div className="grid grid-cols-5 gap-1.5">
                {[
                  { id: 'auto', label: 'Tự động', tier: null as number | null },
                  { id: 'low', label: 'Thấp', tier: 1 },
                  { id: 'mid', label: 'Trung bình', tier: 3 },
                  { id: 'high', label: 'Cao', tier: 4 },
                  { id: 'ultra', label: 'Siêu nét', tier: 5 },
                ].map((opt) => {
                  const active =
                    opt.tier === null
                      ? !isManualDefault && !ultraSmoothMode
                      : isManualDefault && !ultraSmoothMode && graphicsTier === opt.tier;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        if (ultraSmoothMode) setUltraSmoothMode(false);
                        if (opt.tier === null) {
                          reDetectDeviceTier();
                        } else {
                          setTierPreview(opt.tier as 1 | 2 | 3 | 4 | 5);
                          void saveAsDefaultTier(opt.tier as 1 | 2 | 3 | 4 | 5);
                        }
                      }}
                      className={`rounded-lg border px-1.5 py-2 text-center text-[11px] font-semibold transition-colors ${
                        active
                          ? 'border-accent-600 bg-accent-500/15 text-ink'
                          : 'border-line text-ink-secondary hover:bg-surface-muted'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Background Visibility & Glass Opacity Sliders */}
            <div className="space-y-2.5 rounded-xl border border-line bg-surface-muted/35 p-3 text-xs">
              <div>
                <div className="mb-1 flex justify-between">
                  <span className="font-medium text-ink">Độ sáng hình nền động</span>
                  <span className="font-mono text-ink-muted">
                    {Math.round((settings.liveBgOpacity ?? 0.82) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.35}
                  max={1}
                  step={0.05}
                  value={settings.liveBgOpacity ?? 0.82}
                  onChange={(e) => updateSettings({ liveBgOpacity: Number(e.target.value) })}
                  aria-label="Độ sáng hình nền động"
                  className="w-full accent-accent-600"
                />
              </div>
              <div>
                <div className="mb-1 flex justify-between">
                  <span className="font-medium text-ink">Độ đục thẻ kính (tăng độ dễ đọc)</span>
                  <span className="font-mono text-ink-muted">
                    {Math.round((settings.glassScrimStrength ?? 0.78) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.55}
                  max={0.95}
                  step={0.05}
                  value={settings.glassScrimStrength ?? 0.78}
                  onChange={(e) => updateSettings({ glassScrimStrength: Number(e.target.value) })}
                  aria-label="Độ đục thẻ kính mờ"
                  className="w-full accent-accent-600"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-ink-secondary">Chế độ hiệu năng</p>
              <div
                className="grid grid-cols-3 gap-2"
                role="radiogroup"
                aria-label="Chế độ hiệu năng"
              >
                {PERFORMANCE_MODE_OPTIONS.map((opt) => {
                  const active = performanceMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setPerformanceMode(opt.id)}
                      className={`rounded-xl border px-2.5 py-2 text-left transition-colors ${
                        active
                          ? 'border-accent-600 bg-accent-500/15 text-ink'
                          : 'border-line text-ink-secondary hover:bg-surface-muted'
                      }`}
                    >
                      <p className="text-xs font-semibold">{opt.label}</p>
                      <p className="mt-0.5 text-[10px] leading-snug text-ink-muted">{opt.hint}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line p-3">
              <div>
                <p className="text-xs font-semibold text-ink">Giảm chuyển động</p>
                <p className="text-[11px] text-ink-muted">Dừng hoạt ảnh nền và hiệu ứng bay</p>
              </div>
              <input
                type="checkbox"
                checked={settings.reduceMotion}
                disabled={settings.lowSpecMode}
                onChange={(e) => updateSettings({ reduceMotion: e.target.checked })}
                className="h-4 w-4 shrink-0 accent-accent-600"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line p-3">
              <div className="flex items-start gap-2">
                <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-accent-600" />
                <div>
                  <p className="text-xs font-semibold text-ink">Chế độ máy cấu hình thấp</p>
                  <p className="text-[11px] text-ink-muted">Tối giản hiệu ứng để máy chạy mượt</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.lowSpecMode}
                onChange={(e) => updateSettings({ lowSpecMode: e.target.checked })}
                className="h-4 w-4 shrink-0 accent-accent-600"
              />
            </label>
          </section>

          {/* Help Actions */}
          <section className="space-y-2 border-t border-line pt-5">
            <button
              type="button"
              onClick={() => {
                onClose();
                openHandbook();
              }}
              className="btn-secondary w-full justify-start text-xs"
            >
              <BookMarked className="h-3.5 w-3.5 text-accent-600" />
              Mở Sổ tay Hướng dẫn
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                launchOnboardingTour();
              }}
              className="btn-secondary w-full justify-start text-xs"
            >
              <PlayCircle className="h-3.5 w-3.5 text-accent-600" />
              Chạy lại hướng dẫn tương tác
            </button>
          </section>
        </div>

        <div className="space-y-2 border-t border-line p-4">
          <div className="grid grid-cols-2 gap-2">
            <Link to="/shop" onClick={onClose} className="btn-secondary text-xs">
              <ShoppingBag className="h-3.5 w-3.5" />
              Cửa hàng
            </Link>
            <Link to="/settings" onClick={onClose} className="btn-accent text-xs">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Cài đặt đầy đủ
            </Link>
          </div>
          <button type="button" onClick={resetSettings} className="btn-ghost w-full text-xs">
            <RotateCcw className="h-3.5 w-3.5" /> Khôi phục mặc định
          </button>
        </div>
      </div>
    </div>
  );
}
