import type { TierVisualSpec } from '@/types/v8';

// =========================================================================
// MetaLearn AI v8.0 — Tier 1 -> Tier 7 Visual Escalation Engine
// Single Source of Truth powering VisualFXProvider, canvasEngine,
// AvatarRenderer, CategoryPreviewRenderer, ShopPage & DirectUpgradeModal.
// =========================================================================

export type TierLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type TranscendentMotifId =
  | 'sovereign_dragon'
  | 'spiral_galaxy'
  | 'lightning_arc'
  | 'celestial_prism';

export interface TierMetaHint {
  id?: string | null;
  name?: string | null;
  category?: string | null;
  rarity?: string | null;
  vfxPreset?: string | null;
}

const TIER_SPEC_TABLE: Readonly<Record<TierLevel, TierVisualSpec>> = {
  1: {
    tier: 1,
    label: 'Bậc 1 • Cơ bản',
    shortLabel: 'Bậc 1',
    badgeText: 'Bậc 1 • Cơ bản',
    particleMultiplier: 1.0,
    speedMultiplier: 1.0,
    glowRadiusPx: 0,
    glowAlpha: 0,
    borderWidthPx: 1,
    hasMultiStopDepth: false,
    hasShimmer: false,
    hasSecondaryParticles: false,
    hasParallaxOrbit: false,
    hasPointerReaction: false,
    hasBreathingAura: false,
    hasHolographicPrism: false,
    hasEntranceBurst: false,
    hasTranscendentMotif: false,
    hasRotatingConicBorder: false,
    conicSpeedSec: 0,
  },
  2: {
    tier: 2,
    label: 'Bậc 2 • Tinh Anh',
    shortLabel: 'Bậc 2',
    badgeText: 'Bậc 2 • Tinh Anh',
    particleMultiplier: 1.15,
    speedMultiplier: 1.08,
    glowRadiusPx: 6,
    glowAlpha: 0.26,
    borderWidthPx: 1.25,
    hasMultiStopDepth: true,
    hasShimmer: true,
    hasSecondaryParticles: false,
    hasParallaxOrbit: false,
    hasPointerReaction: false,
    hasBreathingAura: false,
    hasHolographicPrism: false,
    hasEntranceBurst: false,
    hasTranscendentMotif: false,
    hasRotatingConicBorder: false,
    conicSpeedSec: 0,
  },
  3: {
    tier: 3,
    label: 'Bậc 3 • Hiếm',
    shortLabel: 'Bậc 3',
    badgeText: 'Bậc 3 • Hiếm',
    particleMultiplier: 1.32,
    speedMultiplier: 1.16,
    glowRadiusPx: 12,
    glowAlpha: 0.42,
    borderWidthPx: 1.5,
    hasMultiStopDepth: true,
    hasShimmer: true,
    hasSecondaryParticles: true,
    hasParallaxOrbit: false,
    hasPointerReaction: false,
    hasBreathingAura: false,
    hasHolographicPrism: false,
    hasEntranceBurst: false,
    hasTranscendentMotif: false,
    hasRotatingConicBorder: false,
    conicSpeedSec: 0,
  },
  4: {
    tier: 4,
    label: 'Bậc 4 • Sử Thi',
    shortLabel: 'Bậc 4',
    badgeText: 'Bậc 4 • Sử Thi',
    particleMultiplier: 1.5,
    speedMultiplier: 1.24,
    glowRadiusPx: 18,
    glowAlpha: 0.56,
    borderWidthPx: 1.75,
    hasMultiStopDepth: true,
    hasShimmer: true,
    hasSecondaryParticles: true,
    hasParallaxOrbit: true,
    hasPointerReaction: true,
    hasBreathingAura: false,
    hasHolographicPrism: false,
    hasEntranceBurst: false,
    hasTranscendentMotif: false,
    hasRotatingConicBorder: false,
    conicSpeedSec: 0,
  },
  5: {
    tier: 5,
    label: 'Bậc 5 • Huyền Thoại',
    shortLabel: 'Bậc 5 (S)',
    badgeText: 'Bậc 5 • Huyền Thoại',
    particleMultiplier: 1.65,
    speedMultiplier: 1.32,
    glowRadiusPx: 24,
    glowAlpha: 0.7,
    borderWidthPx: 2.0,
    hasMultiStopDepth: true,
    hasShimmer: true,
    hasSecondaryParticles: true,
    hasParallaxOrbit: true,
    hasPointerReaction: true,
    hasBreathingAura: true,
    hasHolographicPrism: false,
    hasEntranceBurst: false,
    hasTranscendentMotif: false,
    hasRotatingConicBorder: false,
    conicSpeedSec: 0,
  },
  6: {
    tier: 6,
    label: 'Bậc 6 • Thần Thoại',
    shortLabel: 'Bậc 6 (SS)',
    badgeText: 'Bậc 6 • Thần Thoại',
    particleMultiplier: 1.85,
    speedMultiplier: 1.42,
    glowRadiusPx: 30,
    glowAlpha: 0.82,
    borderWidthPx: 2.25,
    hasMultiStopDepth: true,
    hasShimmer: true,
    hasSecondaryParticles: true,
    hasParallaxOrbit: true,
    hasPointerReaction: true,
    hasBreathingAura: true,
    hasHolographicPrism: true,
    hasEntranceBurst: true,
    hasTranscendentMotif: false,
    hasRotatingConicBorder: false,
    conicSpeedSec: 0,
  },
  7: {
    tier: 7,
    label: 'Bậc 7 • Siêu Việt',
    shortLabel: 'Bậc 7 (SSS)',
    badgeText: 'Bậc 7 • Siêu Việt',
    particleMultiplier: 2.15,
    speedMultiplier: 1.55,
    glowRadiusPx: 38,
    glowAlpha: 0.95,
    borderWidthPx: 2.5,
    hasMultiStopDepth: true,
    hasShimmer: true,
    hasSecondaryParticles: true,
    hasParallaxOrbit: true,
    hasPointerReaction: true,
    hasBreathingAura: true,
    hasHolographicPrism: true,
    hasEntranceBurst: true,
    hasTranscendentMotif: true,
    hasRotatingConicBorder: true,
    conicSpeedSec: 3.2,
  },
};

export function clampTierLevel(tier?: number | null): TierLevel {
  if (typeof tier !== 'number' || !Number.isFinite(tier)) return 1;
  const rounded = Math.round(tier);
  if (rounded <= 1) return 1;
  if (rounded >= 7) return 7;
  return rounded as TierLevel;
}

/**
 * Resolves the canonical Tier 1..7 Visual Escalation Spec for any shop item.
 * Guarantees strictly monotonic progression across particles, speed, glow, border & unlocked VFX flags.
 */
export function resolveTierVisualSpec(
  itemIdOrMeta: string | TierMetaHint | null | undefined,
  tier: number = 1,
): TierVisualSpec {
  const safeTier = clampTierLevel(tier);
  const base = TIER_SPEC_TABLE[safeTier];
  // Minor deterministic fine-tuning only on conic speed for Tier 7 motifs while keeping strict monotonicity
  if (safeTier === 7) {
    const motif = resolveTranscendentMotif(itemIdOrMeta);
    const conicSpeedSec =
      motif === 'lightning_arc'
        ? 2.6
        : motif === 'sovereign_dragon'
        ? 3.0
        : motif === 'spiral_galaxy'
        ? 3.4
        : 3.2;
    return { ...base, conicSpeedSec };
  }
  return { ...base };
}

/**
 * Maps any item to its signature Tier 7 Transcendent motif (sovereign dragon,
 * spiral galaxy, lightning arc, or celestial prism).
 */
export function resolveTranscendentMotif(
  itemIdOrMeta: string | TierMetaHint | null | undefined,
): TranscendentMotifId {
  const hint =
    typeof itemIdOrMeta === 'string'
      ? itemIdOrMeta
      : `${itemIdOrMeta?.id ?? ''} ${itemIdOrMeta?.name ?? ''} ${itemIdOrMeta?.vfxPreset ?? ''}`;
  const low = hint.toLowerCase();
  if (/hac_long|dragon|rong|phuong_hoang|phoenix|eclipse|nhat_thuc|lua|ember|fire/.test(low)) {
    return 'sovereign_dragon';
  }
  if (/loi_dien|lightning|set|sam|plasma|cyber|neon|laser|quantum|luong_tu/.test(low)) {
    return 'lightning_arc';
  }
  if (/thien_ha|ngan_ha|galaxy|nebula|tinh_van|sao_bang|vu_tru|cosmic|star/.test(low)) {
    return 'spiral_galaxy';
  }
  return 'celestial_prism';
}

export function getTierMotifLabelVi(motif: TranscendentMotifId): string {
  switch (motif) {
    case 'sovereign_dragon':
      return 'Ấn Rồng Hoàng Kim Siêu Việt';
    case 'spiral_galaxy':
      return 'Vòng Xoáy Thiên Hà Vĩnh Cửu';
    case 'lightning_arc':
      return 'Hồ Quang Thanh Long Lôi Điện';
    case 'celestial_prism':
    default:
      return 'Lăng Kính Tinh Tú Siêu Việt';
  }
}

export function getTierFeatureBulletsVi(tier: number): string[] {
  const spec = resolveTierVisualSpec(null, tier);
  const bullets: string[] = [];
  if (spec.tier === 1) {
    bullets.push('Bảng màu chuẩn & chuyển động dịu nhẹ');
    return bullets;
  }
  if (spec.hasMultiStopDepth) bullets.push('Gradient đa tầng chiều sâu + ánh lướt chéo (Shimmer)');
  if (spec.hasSecondaryParticles) bullets.push('Hạt sáng phụ tầng 2 + viền phát sáng dịu');
  if (spec.hasParallaxOrbit) bullets.push('Quỹ đạo đa tầng Parallax + phản hồi gợn sóng con trỏ/chạm');
  if (spec.hasBreathingAura) bullets.push(`Vầng hào quang nhịp thở + mật độ hạt ×${spec.particleMultiplier.toFixed(2)}`);
  if (spec.hasHolographicPrism) bullets.push('Ánh phản quang Lăng kính Holographic + bung sáng khi vào trang');
  if (spec.hasTranscendentMotif) {
    bullets.push('Viền kim loại xoay 360° + Ấn ký Siêu Việt + Nổ Siêu Tân Tinh khi hoàn thành');
  }
  return bullets;
}

export function getTierCardClasses(tier: number): string {
  const t = clampTierLevel(tier);
  if (t <= 1) return '';
  if (t === 2) return 'ml-tier-card-2 ml-tier-shimmer';
  if (t === 3) return 'ml-tier-card-3 ml-card-3d-tilt';
  if (t === 4) return 'ml-tier-card-4 ml-card-3d-tilt';
  if (t === 5) return 'ml-tier-card-5 ml-tier-breathing ml-card-3d-tilt';
  if (t === 6) return 'ml-tier-card-6 ml-tier-holo ml-card-3d-tilt';
  return 'ml-tier-card-7 ml-tier-conic-7 ml-card-3d-tilt';
}

export function getTierBadgeClasses(tier: number): string {
  const t = clampTierLevel(tier);
  if (t <= 1) return 'bg-slate-600 text-white';
  if (t === 2) return 'ml-tier-badge-2 text-white';
  if (t === 3) return 'ml-tier-badge-3 text-white';
  if (t === 4) return 'ml-tier-badge-4 text-slate-950';
  if (t === 5) return 'ml-tier-badge-5 text-white';
  if (t === 6) return 'ml-tier-badge-6 text-white';
  return 'ml-tier-badge-7 text-slate-950';
}

export function buildTierCssVars(spec: TierVisualSpec): Record<string, string> {
  return {
    '--ml-tier-level': String(spec.tier),
    '--ml-tier-glow-radius': `${spec.glowRadiusPx}px`,
    '--ml-tier-glow-alpha': String(spec.glowAlpha),
    '--ml-tier-border-width': `${spec.borderWidthPx}px`,
    '--ml-tier-speed-mult': String(spec.speedMultiplier),
    '--ml-tier-conic-speed': spec.conicSpeedSec > 0 ? `${spec.conicSpeedSec}s` : '0s',
  };
}
