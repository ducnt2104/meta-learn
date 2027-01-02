import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Crown,
  Flame,
  Gem,
  Mic,
  MousePointerClick,
  Music2,
  Pause,
  Play,
  Shield,
  Sparkles,
  Volume2,
} from 'lucide-react';
import {
  getAvatarById,
  getAvatarFrameById,
  getBadgeById,
  getChatBubbleById,
  getPetById,
  getStickerPackById,
  getTitleById,
} from '@/catalog';
import { V9_AVATARS_CATALOG, V9_PETS_CATALOG, V9_STICKERS_CATALOG } from '@/catalog/v9CuratedCatalog';
import { observeVfxViewport } from '@/effects/vfxScheduler';
import { isPhase2ItemId } from '@/catalog/phase2ExpansionLoader';
import { normalizeCanonicalShopCategory } from '@/catalog/shopTaxonomy';
import { getRarityMeta, type Rarity } from '@/catalog/types';
import {
  AvatarRenderer,
  BadgeRenderer,
  CuratedBannerArtwork,
  TitleRenderer,
  UserAvatarWithFrame,
  getCuratedChatFrameAppearance,
} from '@/effects/AvatarRenderer';
import {
  getCuratedBadgeById,
  getCuratedBannerById,
  getCuratedFrameById,
  getCuratedTitleById,
} from '@/catalog/curatedV8Catalog';
import {
  ProceduralAvatarFrameRing,
  ProceduralTierAura,
  ProceduralVfxBackdrop,
  resolveVfxPreset,
} from '@/effects/ProceduralVfxEngine';
import { StudyPetRenderer } from '@/effects/StudyPetRenderer';
import {
  getTierBadgeClasses,
  getTierMotifLabelVi,
  resolveTierVisualSpec,
  resolveTranscendentMotif,
} from '@/effects/tierEvolutionEngine';

export interface CategoryPreviewRendererProps {
  itemId: string;
  name: string;
  category: string;
  underlyingCategory?: string | null;
  rarity?: Rarity;
  colors?: [string, string, string];
  vfxPreset?: string | null;
  tier?: number;
  active?: boolean;
  reduceMotion?: boolean;
  graphicsTier?: number;
  /** Real user context for authentic circular avatar_frame & panoramic banner previews */
  currentUserAvatarId?: string | null;
  currentUserCustomAvatarUrl?: string | null;
  currentUserDisplayName?: string | null;
  /** Audio / Voice pack metadata */
  bpm?: number;
  moodLabel?: string;
  voicePersona?: string;
  voiceLanguage?: string;
  isPlayingAudio?: boolean;
  onPlayVoiceSample?: () => void;
  onPlayAudioSample?: () => void;
  /** Limited item live stock & countdown */
  stockRemaining?: number | null;
  stockTotal?: number | null;
  saleEndsAt?: string | null;
  /** Sticker entries if already resolved */
  stickers?: Array<{ code: string; label: string; glyph: string; bg: string; accent: string }>;
  /** Compact vs expanded modal sizing */
  size?: 'card' | 'modal';
  badgeLabel?: string | null;
  className?: string;
}

const PROCEDURAL_STICKER_THEMES: Array<Array<{ glyph: string; label: string; bg: string; accent: string }>> = [
  [
    { glyph: '🎯', label: 'Điểm 10', bg: '#161C42', accent: '#818CF8' },
    { glyph: '⚡', label: 'Siêu tốc', bg: '#30220A', accent: '#FBBF24' },
    { glyph: '🌟', label: 'Xuất sắc', bg: '#082E22', accent: '#34D399' },
    { glyph: '🔥', label: 'Chuỗi cháy', bg: '#3B1117', accent: '#FB7185' },
    { glyph: '📚', label: 'Chăm chỉ', bg: '#0C2642', accent: '#38BDF8' },
    { glyph: '🏆', label: 'Quán quân', bg: '#2C1242', accent: '#E879F9' },
  ],
  [
    { glyph: '🌸', label: 'Dịu dàng', bg: '#3B112B', accent: '#F472B6' },
    { glyph: '✨', label: 'Tỏa sáng', bg: '#2E250B', accent: '#FDE047' },
    { glyph: '🚀', label: 'Bứt phá', bg: '#0E2447', accent: '#60A5FA' },
    { glyph: '💡', label: 'Sáng kiến', bg: '#331F0B', accent: '#FB923C' },
    { glyph: '🎵', label: 'Thư giãn', bg: '#201447', accent: '#C084FC' },
    { glyph: '💎', label: 'Đẳng cấp', bg: '#082D38', accent: '#22D3EE' },
  ],
  [
    { glyph: '🦉', label: 'Cú đêm', bg: '#1B1A44', accent: '#A5B4FC' },
    { glyph: '🦊', label: 'Nhanh trí', bg: '#381B0C', accent: '#FDBA74' },
    { glyph: '🐉', label: 'Thủ khoa', bg: '#082D1F', accent: '#4ADE80' },
    { glyph: '🌙', label: 'Học khuya', bg: '#261445', accent: '#C4B5FD' },
    { glyph: '🍀', label: 'May mắn', bg: '#142E12', accent: '#A3E635' },
    { glyph: '🎓', label: 'Tốt nghiệp', bg: '#172033', accent: '#94A3B8' },
  ],
];

function hashCode(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) {
    h = (h * 31 + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function getInitials(displayName?: string | null): string {
  const clean = (displayName || '').trim();
  if (!clean) return 'ML';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatCountdown(endsAtIso?: string | null, nowMs = Date.now()): string | null {
  if (!endsAtIso) return null;
  const endMs = Date.parse(endsAtIso);
  if (!Number.isFinite(endMs)) return null;
  const diff = Math.max(0, Math.floor((endMs - nowMs) / 1000));
  if (diff <= 0) return 'Đã kết thúc';
  const days = Math.floor(diff / 86400);
  const hrs = Math.floor((diff % 86400) / 3600);
  const mins = Math.floor((diff % 3600) / 60);
  const secs = diff % 60;
  if (days > 0) return `${days}n ${String(hrs).padStart(2, '0')}g ${String(mins).padStart(2, '0')}p`;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function inferVaultSubCategory(itemId: string, name: string): string {
  const s = `${itemId} ${name}`.toLowerCase();
  if (s.includes('frame') || s.includes('khung')) return 'avatar_frames';
  if (s.includes('title') || s.includes('danh hiệu') || s.includes('vương miện')) return 'titles';
  if (s.includes('avatar') || s.includes('chân dung') || s.includes('emperor') || s.includes('phượng hoàng')) {
    return 'avatars';
  }
  if (s.includes('soundscape') || s.includes('nhạc') || s.includes('bgm')) return 'bgm_packs';
  if (s.includes('sfx') || s.includes('thanh âm')) return 'sound_packs';
  if (s.includes('badge') || s.includes('huy hiệu')) return 'badges';
  if (s.includes('banner') || s.includes('ảnh bìa')) return 'banners';
  return 'backgrounds';
}

const CircularProceduralPortrait: React.FC<{
  itemId: string;
  name: string;
  colors: [string, string, string];
  size: number;
  animate: boolean;
}> = ({ itemId, name, colors, size, animate }) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [c0, c1, c2] = colors;
  const h = hashCode(itemId);
  const symbolIdx = h % 5;

  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      role="img"
      aria-label={name}
      className="h-full w-full rounded-full"
    >
      <defs>
        <radialGradient id={`ava_bg_${uid}`} cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor={c2} />
          <stop offset="52%" stopColor={c1} />
          <stop offset="100%" stopColor={c0} />
        </radialGradient>
        <linearGradient id={`ava_hi_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
          <stop offset="100%" stopColor={c2} stopOpacity="0.88" />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="50" fill={`url(#ava_bg_${uid})`} />
      <circle cx="50" cy="50" r="44" fill="none" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="1.5" />

      {/* Stylized Circular Character / Celestial Portrait Emblem */}
      <circle cx="50" cy="40" r="17" fill={`url(#ava_hi_${uid})`} />
      <path d="M22 86 C26 65, 36 58, 50 58 C64 58, 74 65, 78 86 Z" fill="#0F172A" fillOpacity="0.48" />
      <path d="M28 84 C32 68, 40 62, 50 62 C60 62, 68 68, 72 84 Z" fill={c2} fillOpacity="0.45" />

      {/* Expressive eyes / visor */}
      <circle cx="43.5" cy="40" r="2.3" fill="#0F172A" />
      <circle cx="56.5" cy="40" r="2.3" fill="#0F172A" />
      <path d="M45 47 Q50 51 55 47" fill="none" stroke="#0F172A" strokeWidth="1.8" strokeLinecap="round" />

      {/* Distinct crown / halo / headset / wings accent */}
      {symbolIdx === 0 && (
        <path d="M36 25 L43 16 L50 22 L57 16 L64 25 Z" fill="#FDE047" stroke="#0F172A" strokeWidth="1" />
      )}
      {symbolIdx === 1 && (
        <ellipse
          cx="50"
          cy="18"
          rx="16"
          ry="4.2"
          fill="none"
          stroke="#FEF08A"
          strokeWidth="2.4"
          className={animate ? 'ml-vfx-breathe-svg' : ''}
        />
      )}
      {symbolIdx === 2 && (
        <path d="M32 39 A18 18 0 0 1 68 39" fill="none" stroke="#E0F2FE" strokeWidth="3.2" strokeLinecap="round" />
      )}
      {symbolIdx === 3 && (
        <polygon points="50,11 54,20 63,20 56,25 58,33 50,28 42,33 44,25 37,20 46,20" fill="#FEF08A" opacity="0.9" />
      )}
      {symbolIdx === 4 && (
        <rect x="36" y="36" width="28" height="8" rx="4" fill="#38BDF8" fillOpacity="0.72" stroke="#FFFFFF" strokeWidth="1" />
      )}
    </svg>
  );
};

const OrnateBadgeEmblem: React.FC<{
  itemId: string;
  name: string;
  colors: [string, string, string];
  size: number;
  animate: boolean;
}> = ({ itemId, name, colors, size, animate }) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [c0, c1, c2] = colors;
  const variant = hashCode(itemId) % 3;

  return (
    <div
      className={`relative inline-flex items-center justify-center ${animate ? 'ml-badge-shimmer' : ''}`}
      style={{ width: size, height: size }}
      aria-label={name}
    >
      <svg viewBox="0 0 88 88" width={size} height={size} className="h-full w-full drop-shadow-md">
        <defs>
          <linearGradient id={`bdg_${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={c2} />
            <stop offset="52%" stopColor={c1} />
            <stop offset="100%" stopColor={c0} />
          </linearGradient>
        </defs>
        {variant === 0 ? (
          <path
            d="M44 6 L74 18 V44 C74 63 59 76 44 82 C29 76 14 63 14 44 V18 Z"
            fill={`url(#bdg_${uid})`}
            stroke="#FEF08A"
            strokeWidth="2.4"
          />
        ) : variant === 1 ? (
          <polygon
            points="44,6 76,25 76,63 44,82 12,63 12,25"
            fill={`url(#bdg_${uid})`}
            stroke="#FFFFFF"
            strokeOpacity="0.85"
            strokeWidth="2.4"
          />
        ) : (
          <circle
            cx="44"
            cy="44"
            r="36"
            fill={`url(#bdg_${uid})`}
            stroke="#FEF08A"
            strokeWidth="2.6"
          />
        )}
        <polygon
          points="44,22 50,36 65,37 53,47 57,62 44,54 31,62 35,47 23,37 38,36"
          fill="#FEF9C3"
          opacity="0.95"
        />
      </svg>
    </div>
  );
};

/**
 * P0.1 Strict Category Preview Renderer:
 * Guarantees authentic aspect ratio & visual anatomy for EVERY canonical shop category:
 * - `avatars`: strict 1:1 circular portrait (`rounded-full aspect-square`) — NEVER a 16:9 banner!
 * - `avatar_frames`: strict 1:1 circular glowing animated frame wrapped around the real user's current avatar!
 * - `banners`: true 16:9 panoramic animated profile cover with mini user-header preview!
 * - `titles`: luminous shimmering animated title pill!
 * - `badges`: ornate circular/shield crest with metallic glint & rarity halo!
 * - `chat_bubbles`: realistic chat message bubble preview with sender style!
 * - `stickers`: crisp 3x2 animated sticker pack grid!
 * - `pets`: expressive animated study pet via `StudyPetRenderer`!
 * - `backgrounds` / `animated_themes` / `themes`: lush themed atmosphere card!
 * - `ui_effects` / `cursor_trails` / `click_effects` / `task_effects`: interactive mini-card!
 * - `bgm_packs` / `sound_packs`: vinyl + animated frequency bars + BPM & mood!
 * - `voice_packs`: warm studio voice wave + persona + "Nghe thử giọng" button!
 * - `limited`: delegates to underlying item type + live countdown + stock remaining badge!
 */
export const CategoryPreviewRenderer: React.FC<CategoryPreviewRendererProps> = ({
  itemId,
  name,
  category,
  underlyingCategory,
  rarity = 'common',
  colors = ['#1E1B4B', '#6366F1', '#38BDF8'],
  vfxPreset,
  tier = 1,
  active = true,
  reduceMotion = false,
  graphicsTier = 4,
  currentUserAvatarId,
  currentUserCustomAvatarUrl,
  currentUserDisplayName,
  bpm,
  moodLabel,
  voicePersona,
  voiceLanguage,
  isPlayingAudio = false,
  onPlayVoiceSample,
  onPlayAudioSample,
  stockRemaining,
  stockTotal,
  saleEndsAt,
  stickers,
  size = 'card',
  badgeLabel,
  className = '',
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [inViewport, setInViewport] = useState<boolean>(true);
  const canonical = normalizeCanonicalShopCategory(category);
  const isLimited = canonical === 'limited' || rarity === 'limited' || Boolean(saleEndsAt) || typeof stockRemaining === 'number';

  useEffect(() => observeVfxViewport(containerRef.current, setInViewport), []);

  // Live 1-second tick ONLY when countdown is visible and active
  useEffect(() => {
    if (!saleEndsAt || !active || !inViewport) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [saleEndsAt, active, inViewport]);

  const effectiveCategory = useMemo(() => {
    if (canonical === 'limited') {
      return normalizeCanonicalShopCategory(underlyingCategory || inferVaultSubCategory(itemId, name));
    }
    if (canonical === 'mld_exclusive' || canonical === 'mld_vault_exclusive') {
      return inferVaultSubCategory(itemId, name);
    }
    return canonical;
  }, [canonical, underlyingCategory, itemId, name]);

  const rarityMeta = getRarityMeta(rarity);
  const animate = active && inViewport && !reduceMotion && graphicsTier >= 2;
  const resolvedPreset = useMemo(
    () => resolveVfxPreset(itemId, effectiveCategory, name, vfxPreset),
    [itemId, effectiveCategory, name, vfxPreset]
  );
  const [c0, c1, c2] = colors;
  const isModal = size === 'modal';
  const countdownText = formatCountdown(saleEndsAt, nowMs);

  const limitedOverlay = isLimited ? (
    <>
      {typeof stockRemaining === 'number' && (
        <span className="pointer-events-none absolute left-2 top-2 z-20 inline-flex items-center gap-1 rounded-full bg-rose-600/90 px-2 py-0.5 text-[10px] font-bold text-white shadow">
          <Flame className="h-3 w-3 text-amber-200" />
          {stockRemaining > 0
            ? `Còn ${stockRemaining}${stockTotal ? `/${stockTotal}` : ''} bản`
            : 'Đã hết bản'}
        </span>
      )}
      {countdownText && (
        <span className="pointer-events-none absolute bottom-2 left-2 z-20 inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300 shadow">
          <Clock className="h-3 w-3" />
          {countdownText}
        </span>
      )}
    </>
  ) : null;

  // 1. AVATARS — STRICT 1:1 CIRCULAR PORTRAIT (NEVER 16:9!)
  if (effectiveCategory === 'avatars') {
    const useNativeSvg = Boolean(
      V9_AVATARS_CATALOG.some((a) => a.id === itemId) ||
        getAvatarById(itemId) ||
        isPhase2ItemId(itemId),
    );
    const portraitSize = isModal ? 124 : 84;
    return (
      <div
        ref={containerRef}
        className={`relative flex w-full items-center justify-center overflow-hidden rounded-xl border border-line/80 ${
          isModal ? 'h-52' : 'h-28'
        } ${className}`}
        style={{
          background: `radial-gradient(circle at 50% 48%, ${c1}30, ${c0}22 65%, transparent 100%)`,
        }}
      >
        <div
          className="relative flex aspect-square items-center justify-center rounded-full shadow-lg ring-2 ring-white/30"
          style={{
            width: portraitSize,
            height: portraitSize,
            boxShadow: `0 0 24px -4px ${rarityMeta.glowColor}`,
          }}
        >
          {useNativeSvg ? (
            <AvatarRenderer
              avatarId={itemId}
              size={portraitSize}
              showFrame={false}
              alt={name}
              className="aspect-square rounded-full"
            />
          ) : (
            <CircularProceduralPortrait
              itemId={itemId}
              name={name}
              colors={colors}
              size={portraitSize}
              animate={animate}
            />
          )}
          <ProceduralTierAura
            tier={tier}
            rarity={rarity}
            colors={colors}
            active={active}
            reduceMotion={reduceMotion}
            graphicsTier={graphicsTier}
            circular
          />
        </div>
        <span className="pointer-events-none absolute bottom-1.5 right-2 rounded-full bg-black/55 px-2 py-0.5 text-[9px] font-semibold text-white/95">
          Chân dung 1:1
        </span>
        {limitedOverlay}
      </div>
    );
  }

  // 2. AVATAR FRAMES — STRICT 1:1 CIRCULAR HAND-CRAFTED v8 SVG FRAME AROUND REAL USER'S AVATAR
  if (effectiveCategory === 'avatar_frames') {
    const curatedFrame = getCuratedFrameById(itemId);
    const frameSize = isModal ? 112 : 76;

    return (
      <div
        className={`relative flex w-full items-center justify-center overflow-hidden rounded-xl border border-line/80 ${
          isModal ? 'h-52' : 'h-28'
        } ${className}`}
        style={{
          background: `radial-gradient(circle at 50% 50%, ${c1}26, #0b1120 84%)`,
        }}
      >
        <UserAvatarWithFrame
          avatarId={currentUserAvatarId}
          customAvatarUrl={currentUserCustomAvatarUrl}
          frameId={itemId}
          frameTier={tier}
          name={currentUserDisplayName || name}
          alt={name}
          size={frameSize}
          showFrame
        />
        <span className="pointer-events-none absolute bottom-1.5 right-2 rounded-full bg-black/65 px-2 py-0.5 text-[9px] font-semibold text-white/95">
          {curatedFrame ? curatedFrame.material : 'Khung tròn 1:1'}
        </span>
        {limitedOverlay}
      </div>
    );
  }

  // 3. BANNERS — TRUE 16:9 ARCHITECTURAL SVG PROFILE COVER WITH MINI USER HEADER
  if (effectiveCategory === 'banners') {
    const curatedBanner = getCuratedBannerById(itemId);
    return (
      <div
        className={`relative w-full overflow-hidden rounded-xl border border-black/15 ${
          isModal ? 'aspect-[16/9] max-h-56' : 'aspect-[16/9] max-h-28'
        } ${className}`}
      >
        {curatedBanner ? (
          <CuratedBannerArtwork bannerId={itemId} tier={tier} />
        ) : (
          <ProceduralVfxBackdrop
            itemId={itemId}
            name={name}
            category="banners"
            colors={colors}
            preset={resolvedPreset}
            rarity={rarity}
            tier={tier}
            active={active}
            reduceMotion={reduceMotion}
            graphicsTier={graphicsTier}
          />
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-black/75 via-black/35 to-transparent px-3 pb-2 pt-4">
          <div className="h-7 w-7 shrink-0 overflow-hidden rounded-full border-2 border-white/80 bg-slate-800 shadow">
            {currentUserAvatarId || currentUserCustomAvatarUrl ? (
              <AvatarRenderer
                avatarId={currentUserAvatarId}
                customAvatarUrl={currentUserCustomAvatarUrl}
                size={24}
                showFrame={false}
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-[10px] font-bold text-white">
                {getInitials(currentUserDisplayName)}
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-bold text-white drop-shadow">
              {currentUserDisplayName || 'Học giả MetaLearn'}
            </p>
            <span className="block h-1.5 w-16 rounded-full bg-white/60" />
          </div>
          <span className="rounded-full bg-black/60 px-2 py-0.5 text-[9px] font-semibold text-white">
            Ảnh bìa 16:9
          </span>
        </div>
        {limitedOverlay}
      </div>
    );
  }

  // 4. TITLES — REFINED TYPOGRAPHIC / METALLIC TITLE PILL (Unified v8 Engine)
  if (effectiveCategory === 'titles') {
    const hasCuratedTitle = Boolean(getCuratedTitleById(itemId) || getTitleById(itemId));
    return (
      <div
        className={`relative flex w-full items-center justify-center overflow-hidden rounded-xl border border-line/80 px-3 ${
          isModal ? 'h-44' : 'h-28'
        } ${className}`}
        style={{
          background: `radial-gradient(circle at 50% 50%, ${c1}24, #090d1a 88%)`,
        }}
      >
        <div className="relative z-10 flex flex-col items-center gap-1.5">
          {hasCuratedTitle ? (
            <TitleRenderer titleId={itemId} tier={tier} size={isModal ? 'lg' : 'md'} />
          ) : (
            <span
              className={`ml-title-pill ml-title-neon inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-extrabold shadow-md ${
                isModal ? 'text-base' : 'text-xs'
              }`}
              style={
                {
                  '--ml-title-c0': c1,
                  '--ml-title-c1': c2,
                  '--ml-title-c2': tier >= 4 ? '#FEF08A' : c1,
                  '--ml-title-glow': rarityMeta.glowColor,
                  '--ml-title-speed': tier >= 3 ? '2.6s' : '4s',
                } as React.CSSProperties
              }
            >
              <Crown className="h-3.5 w-3.5 shrink-0 text-amber-300" />
              <span className="ml-title-text truncate max-w-[190px]">{name}</span>
            </span>
          )}
          <span className="text-[10px] font-medium text-white/65">
            Hiển thị cạnh tên & bảng xếp hạng
          </span>
        </div>
        {limitedOverlay}
      </div>
    );
  }

  // 5. BADGES — BESPOKE CUSTOM VECTOR EMBLEM (Unified v8 Engine)
  if (effectiveCategory === 'badges') {
    const hasCuratedBadge = Boolean(getCuratedBadgeById(itemId) || getBadgeById(itemId) || isPhase2ItemId(itemId));
    const badgeSize = isModal ? 92 : 64;
    return (
      <div
        className={`relative flex w-full items-center justify-center overflow-hidden rounded-xl border border-line/80 ${
          isModal ? 'h-48' : 'h-28'
        } ${className}`}
        style={{
          background: `radial-gradient(circle at 50% 48%, ${c1}30, #0b1120 84%)`,
        }}
      >
        <div
          className="relative z-10 flex items-center justify-center rounded-full p-2"
          style={{
            boxShadow: `0 0 24px -4px ${rarityMeta.glowColor}`,
          }}
        >
          {hasCuratedBadge ? (
            <BadgeRenderer badgeId={itemId} tier={tier} size={badgeSize} />
          ) : (
            <OrnateBadgeEmblem
              itemId={itemId}
              name={name}
              colors={colors}
              size={badgeSize}
              animate={animate}
            />
          )}
        </div>
        <span className="pointer-events-none absolute bottom-1.5 right-2 rounded-full bg-black/55 px-2 py-0.5 text-[9px] font-semibold text-white/90">
          Huy hiệu danh dự
        </span>
        {limitedOverlay}
      </div>
    );
  }

  // 6. CHAT BUBBLES — REALISTIC CHAT MESSAGE BUBBLE WITH CURATED SURFACE PATTERN
  if (effectiveCategory === 'chat_bubbles') {
    const curatedChat = getCuratedChatFrameAppearance(itemId, tier);
    const coreBubble = getChatBubbleById(itemId);
    const bubbleStyle: React.CSSProperties = curatedChat
      ? curatedChat.style
      : coreBubble
      ? {
          background: `linear-gradient(135deg, ${coreBubble.config.bgGradient[0]}, ${coreBubble.config.bgGradient[1]})`,
          borderColor: coreBubble.config.borderColor,
          color: coreBubble.config.textColor,
          boxShadow: coreBubble.config.glowColor
            ? `0 4px 16px -4px ${coreBubble.config.glowColor}`
            : undefined,
        }
      : {
          background: `linear-gradient(135deg, ${c0}, ${c1})`,
          borderColor: c2,
          color: '#FFFFFF',
        };

    return (
      <div
        className={`relative flex w-full items-center justify-center overflow-hidden rounded-xl border border-line/80 bg-surface-muted/45 px-3 ${
          isModal ? 'h-44' : 'h-28'
        } ${className}`}
      >
        <div className="flex w-full max-w-[260px] items-end gap-2">
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/60 text-[10px] font-bold text-white shadow"
            style={{ background: `linear-gradient(135deg, ${c0}, ${c1})` }}
          >
            {getInitials(currentUserDisplayName)}
          </span>
          <div className="min-w-0 flex-1 space-y-0.5">
            <span className="block text-[9px] font-semibold text-ink-muted">
              {currentUserDisplayName || 'Bạn'} · Vừa xong
            </span>
            <div
              className={`rounded-2xl rounded-bl-sm border-2 px-3 py-1.5 text-[11px] font-semibold shadow-sm ${
                curatedChat ? curatedChat.className : animate && tier >= 3 ? 'ml-vip-shimmer-layer' : ''
              }`}
              style={bubbleStyle}
            >
              Cùng chinh phục điểm 10 hôm nay nhé! ✨
            </div>
          </div>
        </div>
        {limitedOverlay}
      </div>
    );
  }

  // 7. STICKERS — DARK/GLASSMORPHIC 3x2 ANIMATED STICKER PACK GRID (ZERO HARSH WHITE BOXES)
  if (effectiveCategory === 'stickers') {
    const v9Pack = V9_STICKERS_CATALOG.find((p) => p.id === itemId);
    const corePack = v9Pack ?? getStickerPackById(itemId);
    const list =
      stickers && stickers.length > 0
        ? stickers.slice(0, 6)
        : corePack?.config.stickers.slice(0, 6) ||
          PROCEDURAL_STICKER_THEMES[hashCode(itemId) % PROCEDURAL_STICKER_THEMES.length].map(
            (st, idx) => ({ ...st, code: `${itemId}_${idx}` })
          );

    const hasTierGlow = tier >= 2;
    return (
      <div
        ref={containerRef}
        className={`relative grid w-full grid-cols-3 gap-1.5 overflow-hidden rounded-xl border p-2 ${
          isModal ? 'h-48' : 'h-28'
        } ${className}`}
        style={{
          background: `radial-gradient(circle at 50% 0%, ${c1}24, rgba(9, 13, 26, 0.92) 78%)`,
          borderColor: hasTierGlow ? `${c2}88` : 'rgba(148, 163, 184, 0.22)',
          boxShadow: hasTierGlow ? `inset 0 0 18px -6px ${c1}55` : undefined,
        }}
      >
        {list.map((st, idx) => (
          <div
            key={st.code || idx}
            title={st.label}
            className={`group ml-sticker-tile flex flex-col items-center justify-center rounded-lg border px-1 py-0.5 text-center backdrop-blur-sm transition-transform duration-150 hover:-translate-y-0.5 hover:scale-105 ${
              animate && hasTierGlow ? 'ml-sticker-tile-glow' : ''
            }`}
            style={{
              background: `linear-gradient(145deg, ${st.bg}ee, rgba(11, 15, 29, 0.88))`,
              borderColor: `${st.accent}48`,
              color: st.accent,
              boxShadow: hasTierGlow ? `0 0 10px -4px ${st.accent}77` : undefined,
            }}
          >
            <span
              className={`${
                isModal ? 'text-2xl leading-none' : 'text-base leading-none'
              } transition-transform duration-200 group-hover:scale-125 group-hover:-rotate-6`}
            >
              {st.glyph}
            </span>
            <span className="mt-0.5 max-w-full truncate text-[9px] font-bold tracking-tight text-slate-100/95">
              {st.label}
            </span>
          </div>
        ))}
        {limitedOverlay}
      </div>
    );
  }

  // 8. PETS — EXPRESSIVE ANIMATED STUDY PET
  if (effectiveCategory === 'pets') {
    const petData = V9_PETS_CATALOG.find((p) => p.id === itemId) ?? getPetById(itemId);
    return (
      <div
        ref={containerRef}
        className={`relative flex w-full items-center justify-center overflow-hidden rounded-xl border border-line/80 ${
          isModal ? 'h-52' : 'h-28'
        } ${className}`}
        style={{
          background: `radial-gradient(circle at 50% 56%, ${c1}26, transparent 70%)`,
        }}
      >
        <StudyPetRenderer
          petId={petData ? petData.id : isPhase2ItemId(itemId) ? itemId : itemId}
          xp={tier >= 4 ? 1400 : tier === 3 ? 700 : 300}
          mood={animate ? 'happy' : 'focused'}
          size={isModal ? 120 : 84}
          reduceMotion={!animate}
          breakthroughRank={Math.max(1, Math.min(5, tier))}
        />
        <span className="pointer-events-none absolute bottom-1.5 right-2 rounded-full bg-emerald-600/85 px-2 py-0.5 text-[9px] font-bold text-white">
          Đồng hành học tập
        </span>
        {limitedOverlay}
      </div>
    );
  }

  // 9. VOICE PACKS — STUDIO VOICE WAVE + PERSONA + "NGHE THỬ GIỌNG"
  if (effectiveCategory === 'voice_packs') {
    return (
      <div
        className={`relative flex w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-xl border border-white/15 p-3 ${
          isModal ? 'h-48' : 'h-28'
        } ${className}`}
        style={{
          background: `radial-gradient(circle at 24% 25%, ${c1}55, transparent 62%), linear-gradient(135deg, ${c0}, #090d1a)`,
        }}
      >
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white shadow">
            <Mic className="h-4 w-4 text-cyan-300" />
          </span>
          <div className="flex h-7 items-center gap-1" aria-hidden="true">
            {[10, 22, 16, 28, 18, 26, 14, 20, 12].map((h, i) => (
              <span
                key={i}
                className={`w-1 rounded-full ${animate || isPlayingAudio ? 'ml-vfx-eq-bar' : ''}`}
                style={{
                  height: `${h}px`,
                  backgroundColor: i % 2 === 0 ? c2 : '#FFFFFF',
                  animationDelay: `${i * 0.11}s`,
                }}
              />
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {voiceLanguage && (
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[9px] font-bold text-white">
              {voiceLanguage}
            </span>
          )}
          <span className="rounded-full bg-black/50 px-2 py-0.5 text-[10px] font-semibold text-cyan-200">
            {voicePersona || 'Giọng đọc tự nhiên'}
          </span>
          {onPlayVoiceSample && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPlayVoiceSample();
              }}
              className="inline-flex items-center gap-1 rounded-full bg-cyan-500 px-2.5 py-0.5 text-[10px] font-bold text-slate-950 shadow hover:bg-cyan-400"
            >
              {isPlayingAudio ? <Pause className="h-2.5 w-2.5" /> : <Play className="h-2.5 w-2.5" />}
              Nghe thử giọng
            </button>
          )}
        </div>
        {limitedOverlay}
      </div>
    );
  }

  // 10. BGM PACKS & SOUND PACKS — VINYL DISC + FREQUENCY BARS + BPM/MOOD
  if (effectiveCategory === 'bgm_packs' || effectiveCategory === 'sound_packs') {
    const isBgm = effectiveCategory === 'bgm_packs';
    return (
      <div
        className={`relative flex w-full items-center justify-center gap-3 overflow-hidden rounded-xl border border-white/15 px-3 ${
          isModal ? 'h-48' : 'h-28'
        } ${className}`}
        style={{
          background: `radial-gradient(circle at 25% 25%, ${c1}55, transparent 62%), linear-gradient(135deg, #0b1120, ${c0}cc)`,
        }}
      >
        {/* Stylized Vinyl Record */}
        <div
          className={`relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-white/25 bg-zinc-950 shadow-lg ${
            (animate && isBgm) || isPlayingAudio ? 'ml-vfx-vinyl-spin' : ''
          }`}
        >
          <span className="h-9 w-9 rounded-full border border-white/15" />
          <span
            className="absolute h-5 w-5 rounded-full border border-white/70"
            style={{ background: `linear-gradient(135deg, ${c1}, ${c2})` }}
          />
          <span className="absolute h-1.5 w-1.5 rounded-full bg-zinc-950" />
        </div>

        <div className="flex min-w-0 flex-col items-start gap-1.5">
          <div className="flex h-6 items-end gap-1" aria-hidden="true">
            {[10, 20, 14, 24, 16, 22, 12, 18].map((h, i) => (
              <span
                key={i}
                className={`w-1.5 rounded-full ${animate || isPlayingAudio ? 'ml-vfx-eq-bar' : ''}`}
                style={{
                  height: `${h}px`,
                  backgroundColor: i % 2 === 0 ? c1 : c2,
                  animationDelay: `${i * 0.13}s`,
                }}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-semibold text-white">
              {isBgm ? <Music2 className="h-3 w-3 text-cyan-300" /> : <Volume2 className="h-3 w-3 text-amber-300" />}
              {isBgm ? `${bpm || 82} BPM` : 'Âm tương tác'}
            </span>
            {moodLabel && (
              <span className="rounded-full bg-white/15 px-2 py-0.5 text-[9px] font-semibold text-white/90">
                {moodLabel}
              </span>
            )}
            {onPlayAudioSample && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPlayAudioSample();
                }}
                className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[9px] font-bold text-white hover:bg-white/30"
              >
                {isPlayingAudio ? <Pause className="h-2.5 w-2.5" /> : <Play className="h-2.5 w-2.5" />}
                Nghe thử
              </button>
            )}
          </div>
        </div>
        {limitedOverlay}
      </div>
    );
  }

  // 11. UI EFFECTS / CURSOR TRAILS / CLICK EFFECTS / TASK EFFECTS — INTERACTIVE MINI-DEMO CARD
  if (
    effectiveCategory === 'ui_effects' ||
    effectiveCategory === 'cursor_trails' ||
    effectiveCategory === 'click_effects' ||
    effectiveCategory === 'task_effects'
  ) {
    return (
      <div
        className={`relative flex w-full items-center justify-center overflow-hidden rounded-xl border border-white/15 ${
          isModal ? 'h-48' : 'h-28'
        } ${className}`}
        style={{
          background: `radial-gradient(circle at 30% 25%, ${c1}35, transparent 60%), linear-gradient(135deg, #090d1a, ${c0}dd)`,
        }}
      >
        {effectiveCategory === 'ui_effects' && (
          <div
            className={`relative flex w-4/5 flex-col gap-1.5 rounded-xl border-2 bg-slate-900/80 p-2.5 shadow-lg ${
              animate ? 'ml-vip-shimmer-layer' : ''
            }`}
            style={{
              borderColor: c1,
              boxShadow: `0 0 18px -4px ${c2}`,
            }}
          >
            <div className="flex items-center justify-between">
              <span className="h-2 w-16 rounded-full" style={{ backgroundColor: c2 }} />
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            </div>
            <span className="h-1.5 w-full rounded-full bg-white/25" />
            <span className="h-1.5 w-2/3 rounded-full bg-white/15" />
          </div>
        )}

        {effectiveCategory === 'cursor_trails' && (
          <svg viewBox="0 0 220 90" className="h-full w-full" aria-hidden="true">
            <path
              d="M24 66 Q80 18 136 52 T196 26"
              fill="none"
              stroke={c1}
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray="10 6"
              opacity="0.85"
              className={animate ? 'ml-vfx-aurora-svg' : ''}
            />
            {[
              [48, 48, 3],
              [86, 32, 4],
              [126, 48, 4.5],
              [162, 40, 5],
              [194, 26, 6],
            ].map(([cx, cy, r], i) => (
              <circle
                key={i}
                cx={cx}
                cy={cy}
                r={r}
                fill={i % 2 === 0 ? c2 : '#FFFFFF'}
                opacity={0.4 + i * 0.14}
                className={animate ? 'ml-vfx-spark-twinkle' : ''}
              />
            ))}
          </svg>
        )}

        {effectiveCategory === 'click_effects' && (
          <div className="relative flex items-center justify-center">
            <span
              className={`absolute h-16 w-16 rounded-full border-2 ${animate ? 'ml-vfx-ripple-ring' : ''}`}
              style={{ borderColor: c2 }}
            />
            <span
              className={`absolute h-10 w-10 rounded-full border-2 ${animate ? 'ml-vfx-ripple-ring' : ''}`}
              style={{ borderColor: c1, animationDelay: '0.55s' }}
            />
            <span
              className="relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-white shadow"
              style={{ background: `linear-gradient(135deg, ${c1}, ${c2})` }}
            >
              <MousePointerClick className="h-4 w-4" />
            </span>
          </div>
        )}

        {effectiveCategory === 'task_effects' && (
          <div className="relative flex items-center justify-center">
            <span
              className={`absolute h-20 w-20 rounded-full opacity-35 blur-md ${
                animate ? 'ml-vfx-breathe-svg' : ''
              }`}
              style={{ background: `radial-gradient(circle, ${c2}, ${c1}, transparent)` }}
            />
            <span className="relative z-10 inline-flex items-center gap-1.5 rounded-full border border-white/35 bg-black/60 px-3 py-1 text-xs font-extrabold text-white shadow">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              Hoàn thành · +100%
            </span>
          </div>
        )}

        <ProceduralTierAura
          tier={tier}
          rarity={rarity}
          colors={colors}
          active={active}
          reduceMotion={reduceMotion}
          graphicsTier={graphicsTier}
        />
        <span className="pointer-events-none absolute bottom-1.5 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[9px] font-semibold text-white">
          {effectiveCategory === 'ui_effects'
            ? 'Hiệu ứng viền thẻ'
            : effectiveCategory === 'cursor_trails'
            ? 'Vệt con trỏ'
            : effectiveCategory === 'click_effects'
            ? 'Sóng bấm chạm'
            : 'Ăn mừng hoàn thành'}
        </span>
        {limitedOverlay}
      </div>
    );
  }

  // 12. UPGRADE STONES & VIP PRIVILEGES
  if (effectiveCategory === 'upgrade_stones' || effectiveCategory === 'vip_privileges') {
    const isStone = effectiveCategory === 'upgrade_stones';
    return (
      <div
        className={`relative flex w-full items-center justify-center overflow-hidden rounded-xl border border-white/15 ${
          isModal ? 'h-48' : 'h-28'
        } ${className}`}
        style={{
          background: `radial-gradient(circle at 50% 45%, ${c1}50, #090d1a 82%)`,
        }}
      >
        <div
          className={`relative z-10 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/40 shadow-xl ${
            animate ? 'ml-vfx-float-a' : ''
          }`}
          style={{
            background: `linear-gradient(135deg, ${c0}, ${c1}, ${c2})`,
            boxShadow: `0 0 24px -4px ${c2}`,
          }}
        >
          {isStone ? (
            <Gem className="h-8 w-8 text-white drop-shadow" />
          ) : (
            <Shield className="h-8 w-8 text-amber-200 drop-shadow" />
          )}
        </div>
        <ProceduralTierAura
          tier={Math.max(tier, 3)}
          rarity={rarity}
          colors={colors}
          active={active}
          reduceMotion={reduceMotion}
          graphicsTier={graphicsTier}
        />
        {tier >= 5 && (
          <span
            className={`pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-extrabold shadow ${
              tier >= 7
                ? 'ml-tier-badge-7'
                : tier === 6
                ? 'ml-tier-badge-6 text-white'
                : 'ml-tier-badge-5 text-white'
            }`}
          >
            <Crown className="h-2.5 w-2.5" />
            {tier >= 7 ? 'Bậc 7 SSS' : tier === 6 ? 'Bậc 6 SS' : 'Bậc 5 S'}
          </span>
        )}
        {badgeLabel && (
          <span className="pointer-events-none absolute bottom-1.5 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[9px] font-semibold text-white">
            {badgeLabel}
          </span>
        )}
        {limitedOverlay}
      </div>
    );
  }

  const effectiveTierSpec = useMemo(
    () => resolveTierVisualSpec(itemId, tier),
    [itemId, tier],
  );
  const transcendentMotif = useMemo(
    () => resolveTranscendentMotif({ id: itemId, name, category: effectiveCategory, vfxPreset }),
    [itemId, name, effectiveCategory, vfxPreset],
  );

  const tierEscalationOverlay =
    effectiveTierSpec.tier >= 2 ? (
      <>
        {effectiveTierSpec.hasRotatingConicBorder && (
          <div
            aria-hidden="true"
            className="ml-tier-conic-7 pointer-events-none absolute inset-0 rounded-[inherit]"
            style={{ ['--ml-tier-conic-speed' as string]: `${effectiveTierSpec.conicSpeedSec}s` }}
          />
        )}
        <span
          className={`pointer-events-none absolute left-2 top-2 z-20 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-extrabold shadow ${getTierBadgeClasses(
            effectiveTierSpec.tier,
          )}`}
          title={
            effectiveTierSpec.hasTranscendentMotif
              ? `${effectiveTierSpec.badgeText} · ${getTierMotifLabelVi(transcendentMotif)}`
              : effectiveTierSpec.badgeText
          }
        >
          {effectiveTierSpec.tier >= 7 && <Crown className="h-2.5 w-2.5" />}
          {effectiveTierSpec.tier >= 7 ? 'Bậc 7 • Siêu Việt' : effectiveTierSpec.shortLabel}
        </span>
      </>
    ) : null;

  // 13. BACKGROUNDS / ANIMATED THEMES / THEMES / DEFAULT — LUSH ATMOSPHERE CARD
  return (
    <div
      ref={containerRef}
      data-tier-level={effectiveTierSpec.tier}
      className={`relative w-full overflow-hidden rounded-xl border border-black/15 ${
        isModal ? 'h-52' : 'h-28'
      } ${effectiveTierSpec.hasShimmer ? 'ml-tier-shimmer' : ''} ${
        effectiveTierSpec.hasBreathingAura ? 'ml-tier-breathing' : ''
      } ${className}`}
      style={
        effectiveTierSpec.glowRadiusPx > 0
          ? {
              boxShadow: `0 0 ${effectiveTierSpec.glowRadiusPx}px -8px ${colors[1]}`,
            }
          : undefined
      }
    >
      <ProceduralVfxBackdrop
        itemId={itemId}
        name={name}
        category={effectiveCategory}
        colors={colors}
        preset={resolvedPreset}
        rarity={rarity}
        tier={effectiveTierSpec.tier}
        active={active}
        reduceMotion={reduceMotion}
        graphicsTier={graphicsTier}
      />
      {tierEscalationOverlay}
      <div className="pointer-events-none absolute bottom-2 left-2.5 flex items-center gap-1">
        {colors.map((hex, i) => (
          <span
            key={i}
            className="h-3.5 w-3.5 rounded-full border border-white/75 shadow-sm"
            style={{ backgroundColor: hex }}
          />
        ))}
      </div>
      <span className="pointer-events-none absolute bottom-1.5 right-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[9px] font-semibold text-white">
        <Sparkles className="h-2.5 w-2.5 text-amber-300" />
        {badgeLabel ||
          (effectiveCategory === 'themes'
            ? 'Chủ đề ứng dụng'
            : effectiveCategory === 'animated_themes'
            ? 'Hiệu ứng nền'
            : 'Hình nền động')}
      </span>
      {limitedOverlay}
    </div>
  );
};

export default CategoryPreviewRenderer;
