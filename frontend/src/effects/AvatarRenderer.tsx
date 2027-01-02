import React, { useId, useMemo } from 'react';
import {
  getCuratedBadgeById,
  getCuratedBannerById,
  getCuratedChatBubbleById,
  getCuratedFrameById,
  getCuratedTitleById,
  resolveCuratedItemId,
  type CuratedAvatarFrameSpec,
  type CuratedBadgeSpec,
  type CuratedBannerSpec,
  type CuratedChatBubbleSpec,
  type CuratedTitleSpec,
} from '@/catalog/curatedV8Catalog';
import { useEconomy } from '@/contexts/EconomyContext';
import { getWasmSync, isWasmMainReady } from '@/lib/wasmRuntime';
import { resolveTierVisualSpec } from './tierEvolutionEngine';
import './effects.css';

interface OptionalEconomySnapshot {
  cosmeticTiers?: Record<string, number>;
  inventory?: Record<string, { tier?: number }>;
  equippedFrame?: string;
  equippedBadge?: string;
  equippedTitle?: string;
  showAvatarFrames?: boolean;
}

/**
 * Safely reads current user's equipped tiers when rendered inside EconomyProvider,
 * while remaining 100% safe in standalone renders / guest pages / unit tests.
 */
function useOptionalEconomySnapshot(): OptionalEconomySnapshot {
  try {
    const eco = useEconomy();
    return {
      cosmeticTiers: eco.wallet?.cosmetic_tiers,
      inventory: eco.wallet?.inventory,
      equippedFrame: eco.wallet?.equipped?.avatar_frame ?? undefined,
      equippedBadge: eco.wallet?.equipped?.badge ?? undefined,
      equippedTitle: eco.wallet?.equipped?.title ?? undefined,
      showAvatarFrames: eco.effectToggles?.avatarFrames,
    };
  } catch {
    return {};
  }
}

function clampTier(raw?: number | null): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 1;
  return Math.max(1, Math.min(7, Math.floor(raw)));
}

function resolveAutoTier(
  explicitTier: number | undefined,
  itemId: string | null | undefined,
  resolvedId: string,
  equippedSelfId: string | undefined,
  eco: OptionalEconomySnapshot,
  categoryHint: 'avatar_frames' | 'badges' | 'titles',
): number {
  if (typeof explicitTier === 'number' && Number.isFinite(explicitTier) && explicitTier >= 1) {
    return clampTier(explicitTier);
  }
  if (!itemId || !equippedSelfId) return 1;
  const selfResolved = resolveCuratedItemId(equippedSelfId, categoryHint);
  const rawLower = itemId.trim().toLowerCase();
  const selfLower = equippedSelfId.trim().toLowerCase();
  if (rawLower !== selfLower && resolvedId !== selfResolved) {
    return 1;
  }
  const candidates = [
    eco.cosmeticTiers?.[itemId],
    eco.cosmeticTiers?.[rawLower],
    eco.cosmeticTiers?.[resolvedId],
    eco.cosmeticTiers?.[equippedSelfId],
    eco.inventory?.[rawLower]?.tier,
    eco.inventory?.[resolvedId]?.tier,
    eco.inventory?.[selfLower]?.tier,
  ].filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
  return candidates.length > 0 ? clampTier(Math.max(...candidates)) : 1;
}

function getInitials(label?: string | null): string {
  const clean = (label || '').trim();
  if (!clean) return 'ML';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getTierCraftTag(tier: number): string {
  if (tier >= 7) return 'sovereign-sss';
  if (tier === 6) return 'prismatic-twin';
  if (tier === 5) return 'celestial-aura';
  if (tier === 4) return 'luminous-crown';
  if (tier === 3) return 'orbital-dual';
  if (tier === 2) return 'brushed-metallic';
  return 'architectural';
}

// =========================================================================
// 1. 20 HAND-CRAFTED SVG FRAME GEOMETRIES + TIER 1..7 PROGRESSION ENGINE
// =========================================================================

const CuratedFrameSvg: React.FC<{
  frame: CuratedAvatarFrameSpec;
  tier: number;
  size: number;
  uid: string;
}> = ({ frame, tier, size, uid }) => {
  const tierSpec = resolveTierVisualSpec(frame.id, tier);
  const [c0, c1, c2] = frame.colors;
  const accent = frame.accent;
  const gMain = `v8fg_${uid}`;
  const gMetal = `v8fm_${uid}`;
  const gPrism = `v8fp_${uid}`;
  const strokeBase = 1.9 + tierSpec.borderWidthPx * 0.7;

  const renderBaseGeometry = () => {
    switch (frame.geometry) {
      case 'brushed_silver_ring':
        return (
          <g data-geometry-shape="brushed_silver_ring">
            <circle cx="60" cy="60" r="50.5" fill="none" stroke={`url(#${gMetal})`} strokeWidth={strokeBase + 1.4} />
            <circle cx="60" cy="60" r="46.5" fill="none" stroke={c2} strokeWidth="0.9" strokeOpacity="0.7" />
            <path d="M60 6 V13 M60 107 V114 M6 60 H13 M107 60 H114" stroke={c2} strokeWidth="2.1" strokeLinecap="round" />
          </g>
        );
      case 'ice_crystal_hex':
        return (
          <g data-geometry-shape="ice_crystal_hex">
            <polygon
              points="60,5 108,32.5 108,87.5 60,115 12,87.5 12,32.5"
              fill="none"
              stroke={`url(#${gMain})`}
              strokeWidth={strokeBase + 0.8}
              strokeLinejoin="miter"
            />
            <polygon
              points="60,11 102,35.5 102,84.5 60,109 18,84.5 18,35.5"
              fill="none"
              stroke={c2}
              strokeWidth="1"
              strokeOpacity="0.75"
            />
            {[
              [60, 5],
              [108, 32.5],
              [108, 87.5],
              [60, 115],
              [12, 87.5],
              [12, 32.5],
            ].map(([x, y], i) => (
              <polygon
                key={i}
                points={`${x},${y - 3.6} ${x + 3.2},${y} ${x},${y + 3.6} ${x - 3.2},${y}`}
                fill={c2}
                stroke={c0}
                strokeWidth="0.7"
              />
            ))}
          </g>
        );
      case 'royal_metal_shield':
        return (
          <g data-geometry-shape="royal_metal_shield">
            <path
              d="M60 6 L104 20 L108 62 C108 88 86 107 60 115 C34 107 12 88 12 62 L16 20 Z"
              fill="none"
              stroke={`url(#${gMain})`}
              strokeWidth={strokeBase + 1}
              strokeLinejoin="round"
            />
            <path d="M47 11 L54 4 L60 9 L66 4 L73 11 L69 16 L51 16 Z" fill={accent} stroke={c0} strokeWidth="0.9" />
            <circle cx="20" cy="24" r="2.2" fill={c2} />
            <circle cx="100" cy="24" r="2.2" fill={c2} />
            <circle cx="60" cy="113" r="2.5" fill={accent} />
          </g>
        );
      case 'orbital_astrolabe':
        return (
          <g data-geometry-shape="orbital_astrolabe">
            <circle cx="60" cy="60" r="49.5" fill="none" stroke={`url(#${gMain})`} strokeWidth={strokeBase} />
            <ellipse
              cx="60"
              cy="60"
              rx="56"
              ry="20"
              fill="none"
              stroke={accent}
              strokeWidth="1.6"
              transform="rotate(-28 60 60)"
            />
            <ellipse
              cx="60"
              cy="60"
              rx="55"
              ry="19"
              fill="none"
              stroke={c2}
              strokeWidth="1.2"
              strokeDasharray="5 4"
              transform="rotate(32 60 60)"
            />
            <g className="ml-v8-orbit-cw">
              <circle cx="109" cy="36" r="4.2" fill={accent} stroke="#0F172A" strokeWidth="0.9" />
              <circle cx="12" cy="84" r="2.8" fill={c2} />
            </g>
          </g>
        );
      case 'golden_laurel_wreath':
        return (
          <g data-geometry-shape="golden_laurel_wreath">
            <circle cx="60" cy="60" r="48.5" fill="none" stroke={c1} strokeWidth="1.4" strokeOpacity="0.65" />
            {/* Left & Right Sculpted Laurel Branches */}
            {[-1, 1].map((dir) => (
              <g key={dir} transform={dir === 1 ? 'translate(120 0) scale(-1 1)' : undefined}>
                <path
                  d="M54 109 C24 104 10 82 11 54 C12 34 24 19 42 12"
                  fill="none"
                  stroke={c1}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
                {[
                  [16, 82, -40],
                  [11, 66, -20],
                  [11, 50, 0],
                  [15, 35, 22],
                  [25, 22, 42],
                  [38, 14, 58],
                ].map(([lx, ly, rot], idx) => (
                  <ellipse
                    key={idx}
                    cx={lx}
                    cy={ly}
                    rx="6.2"
                    ry="2.8"
                    fill={`url(#${gMain})`}
                    stroke={c0}
                    strokeWidth="0.5"
                    transform={`rotate(${rot} ${lx} ${ly})`}
                  />
                ))}
              </g>
            ))}
            <polygon points="60,4 62.6,10 69,10.4 64,14.5 65.5,20.5 60,17.2 54.5,20.5 56,14.5 51,10.4 57.4,10" fill={c2} />
          </g>
        );
      case 'arctic_frosted_glass':
        return (
          <g data-geometry-shape="arctic_frosted_glass">
            <circle cx="60" cy="60" r="51" fill="none" stroke={c2} strokeOpacity="0.52" strokeWidth="5.2" />
            <circle cx="60" cy="60" r="53.2" fill="none" stroke="#FFFFFF" strokeOpacity="0.85" strokeWidth="1.2" />
            <circle cx="60" cy="60" r="48.5" fill="none" stroke={c1} strokeOpacity="0.8" strokeWidth="1.2" />
            <path d="M24 28 A46 46 0 0 1 92 25" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" opacity="0.78" />
            <path d="M60 4 V11 M56.5 7.5 H63.5 M60 109 V116 M56.5 112.5 H63.5" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" />
          </g>
        );
      case 'obsidian_octagon':
        return (
          <g data-geometry-shape="obsidian_octagon">
            <polygon
              points="39,8 81,8 112,39 112,81 81,112 39,112 8,81 8,39"
              fill="none"
              stroke={c0}
              strokeWidth="5.4"
              strokeLinejoin="miter"
            />
            <polygon
              points="39,8 81,8 112,39 112,81 81,112 39,112 8,81 8,39"
              fill="none"
              stroke={`url(#${gMain})`}
              strokeWidth="2.2"
              strokeLinejoin="miter"
            />
            <line x1="42" y1="12" x2="78" y2="12" stroke={accent} strokeWidth="2" strokeLinecap="round" />
            <line x1="42" y1="108" x2="78" y2="108" stroke={accent} strokeWidth="2" strokeLinecap="round" />
            <line x1="12" y1="42" x2="12" y2="78" stroke={c2} strokeWidth="1.6" strokeLinecap="round" />
            <line x1="108" y1="42" x2="108" y2="78" stroke={c2} strokeWidth="1.6" strokeLinecap="round" />
          </g>
        );
      case 'turquoise_butterfly_wings':
        return (
          <g data-geometry-shape="turquoise_butterfly_wings">
            <circle cx="60" cy="60" r="49" fill="none" stroke={`url(#${gMain})`} strokeWidth={strokeBase} />
            <g className="ml-v8-wing-glide">
              {/* Left wing */}
              <path
                d="M15 56 C2 42 2 22 18 18 C25 26 24 38 19 48 C10 58 6 72 15 84 C22 78 24 68 18 60 Z"
                fill={`url(#${gMain})`}
                fillOpacity="0.88"
                stroke={c2}
                strokeWidth="1.1"
              />
              {/* Right wing */}
              <path
                d="M105 56 C118 42 118 22 102 18 C95 26 96 38 101 48 C110 58 114 72 105 84 C98 78 96 68 102 60 Z"
                fill={`url(#${gMain})`}
                fillOpacity="0.88"
                stroke={c2}
                strokeWidth="1.1"
              />
            </g>
            <circle cx="60" cy="10" r="2.6" fill={c2} />
          </g>
        );
      case 'amber_nebula_swirl':
        return (
          <g data-geometry-shape="amber_nebula_swirl">
            <circle cx="60" cy="60" r="50" fill="none" stroke={`url(#${gMain})`} strokeWidth={strokeBase + 0.8} />
            <path
              d="M14 48 C22 18 58 4 90 18 C106 25 112 42 110 58"
              fill="none"
              stroke={c2}
              strokeWidth="2.4"
              strokeLinecap="round"
              opacity="0.85"
            />
            <path
              d="M106 72 C98 102 62 116 30 102 C14 95 8 78 10 62"
              fill="none"
              stroke={c1}
              strokeWidth="2.4"
              strokeLinecap="round"
              opacity="0.85"
            />
            <g className="ml-v8-orbit-cw">
              <circle cx="96" cy="22" r="3.4" fill={c2} />
              <circle cx="24" cy="98" r="2.6" fill={accent} />
            </g>
          </g>
        );
      case 'black_gold_eclipse':
        return (
          <g data-geometry-shape="black_gold_eclipse">
            <circle cx="60" cy="60" r="52" fill="none" stroke="#09090B" strokeWidth="5.4" />
            <circle cx="60" cy="60" r="50.5" fill="none" stroke={`url(#${gMain})`} strokeWidth="2.6" />
            <path
              d="M54 9 A51 51 0 0 1 110 66"
              fill="none"
              stroke={c2}
              strokeWidth="3.6"
              strokeLinecap="round"
            />
            {/* Signature Diamond-Ring Solar Flare at 2 o'clock */}
            <g className="ml-v8-breathe" transform="translate(97 23)">
              <circle cx="0" cy="0" r="4.8" fill={c2} />
              <path d="M0 -11 L1.8 -1.8 L11 0 L1.8 1.8 L0 11 L-1.8 1.8 L-11 0 L-1.8 -1.8 Z" fill="#FFFFFF" />
            </g>
          </g>
        );
      case 'white_jade_lotus':
        return (
          <g data-geometry-shape="white_jade_lotus">
            <circle cx="60" cy="60" r="49" fill="none" stroke={`url(#${gMain})`} strokeWidth={strokeBase} />
            {/* Bottom Sculpted Lotus Pedestal */}
            <path d="M60 118 C52 108 50 100 60 95 C70 100 68 108 60 118 Z" fill={c2} stroke={c0} strokeWidth="0.9" />
            <path d="M43 112 C34 103 36 94 49 97 C51 104 49 110 43 112 Z" fill={c1} stroke={c0} strokeWidth="0.8" />
            <path d="M77 112 C86 103 84 94 71 97 C69 104 71 110 77 112 Z" fill={c1} stroke={c0} strokeWidth="0.8" />
            {/* Top Bud Finial */}
            <path d="M60 4 C56 9 56 14 60 17 C64 14 64 9 60 4 Z" fill={accent} stroke={c0} strokeWidth="0.7" />
          </g>
        );
      case 'precision_circuit_pcb':
        return (
          <g data-geometry-shape="precision_circuit_pcb">
            <polygon
              points="37,9 83,9 111,37 111,83 83,111 37,111 9,83 9,37"
              fill="none"
              stroke={`url(#${gMain})`}
              strokeWidth={strokeBase}
            />
            {/* 45-degree PCB traces & gold solder pads */}
            <path d="M24 24 L15 15 M96 24 L105 15 M24 96 L15 105 M96 96 L105 105" stroke={c2} strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="15" cy="15" r="2.8" fill={c2} stroke={c0} strokeWidth="1" />
            <circle cx="105" cy="15" r="2.8" fill={c2} stroke={c0} strokeWidth="1" />
            <circle cx="15" cy="105" r="2.8" fill={c2} stroke={c0} strokeWidth="1" />
            <circle cx="105" cy="105" r="2.8" fill={c2} stroke={c0} strokeWidth="1" />
            <path d="M46 9 H74 M46 111 H74" stroke={accent} strokeWidth="3.2" strokeLinecap="round" />
          </g>
        );
      case 'starlight_crown':
        return (
          <g data-geometry-shape="starlight_crown">
            <circle cx="60" cy="60" r="49.5" fill="none" stroke={`url(#${gMain})`} strokeWidth={strokeBase + 0.5} />
            {/* Elevated 5-point Astral Diadem */}
            <path
              d="M36 17 L41 4 L50 12 L60 1 L70 12 L79 4 L84 17 Z"
              fill={`url(#${gMain})`}
              stroke="#FFFFFF"
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
            <circle cx="60" cy="1.5" r="2.2" fill="#FFFFFF" />
            <circle cx="41" cy="4.5" r="1.7" fill={accent} />
            <circle cx="79" cy="4.5" r="1.7" fill={accent} />
            <circle cx="60" cy="110" r="2.4" fill={accent} />
          </g>
        );
      case 'lapis_ocean_waves':
        return (
          <g data-geometry-shape="lapis_ocean_waves">
            <circle cx="60" cy="60" r="49.5" fill="none" stroke={`url(#${gMain})`} strokeWidth={strokeBase + 0.8} />
            {/* Curling wave crests */}
            <path
              d="M14 78 C24 98 46 111 70 109 C88 107 102 96 108 80 C98 88 86 92 74 90 C84 96 74 103 60 102 C42 101 26 92 14 78 Z"
              fill={`url(#${gMain})`}
              fillOpacity="0.92"
              stroke={c2}
              strokeWidth="1"
            />
            <circle cx="24" cy="24" r="2.6" fill={c2} />
            <circle cx="96" cy="24" r="2.1" fill="#FFFFFF" />
            <circle cx="104" cy="70" r="2.4" fill={c2} />
          </g>
        );
      case 'quartz_prism_facets':
        return (
          <g data-geometry-shape="quartz_prism_facets">
            <polygon
              points="60,4 97,20 114,56 100,96 60,115 20,96 6,56 23,20"
              fill="none"
              stroke={`url(#${gMain})`}
              strokeWidth={strokeBase + 0.6}
            />
            <polygon
              points="60,10 92,24 107,57 95,92 60,109 25,92 13,57 28,24"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="0.9"
              strokeOpacity="0.72"
            />
            <polygon points="60,2 65,12 55,12" fill={c2} />
            <polygon points="116,56 106,61 106,51" fill={accent} />
            <polygon points="4,56 14,61 14,51" fill={c2} />
          </g>
        );
      case 'classic_bookplate':
        return (
          <g data-geometry-shape="classic_bookplate">
            <circle cx="60" cy="60" r="50" fill="none" stroke={c1} strokeWidth="2.8" />
            <circle cx="60" cy="60" r="46.2" fill="none" stroke={c2} strokeWidth="1" strokeDasharray="3 3" />
            {/* Embossed corner brackets */}
            <path d="M18 32 L18 18 L32 18" fill="none" stroke={c2} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M102 32 L102 18 L88 18" fill="none" stroke={c2} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M18 88 L18 102 L32 102" fill="none" stroke={c2} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M102 88 L102 102 L88 102" fill="none" stroke={c2} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );
      case 'still_aurora_halo':
        return (
          <g data-geometry-shape="still_aurora_halo">
            <circle cx="60" cy="60" r="49.5" fill="none" stroke={`url(#${gMain})`} strokeWidth={strokeBase + 0.6} />
            <path
              d="M14 44 C26 12 68 2 102 28 C84 14 48 16 20 50 Z"
              fill={c1}
              fillOpacity="0.65"
              className="ml-v8-breathe"
            />
            <path
              d="M18 38 C36 8 78 6 106 36"
              fill="none"
              stroke={c2}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <circle cx="32" cy="18" r="2" fill="#FFFFFF" />
            <circle cx="88" cy="19" r="2.2" fill={accent} />
          </g>
        );
      case 'comet_arc_trail':
        return (
          <g data-geometry-shape="comet_arc_trail">
            <circle cx="60" cy="60" r="49.5" fill="none" stroke={c1} strokeWidth="1.6" strokeOpacity="0.55" />
            <g className="ml-v8-orbit-cw">
              <path
                d="M18 86 A50 50 0 1 1 98 28"
                fill="none"
                stroke={`url(#${gMain})`}
                strokeWidth="3.6"
                strokeLinecap="round"
              />
              <path
                d="M98 20 L100 26 L106 28 L100 30 L98 36 L96 30 L90 28 L96 26 Z"
                fill="#FFFFFF"
              />
              <circle cx="98" cy="28" r="3.4" fill={c2} />
            </g>
          </g>
        );
      case 'mechanical_clockwork':
        return (
          <g data-geometry-shape="mechanical_clockwork">
            <circle cx="60" cy="60" r="51" fill="none" stroke={`url(#${gMain})`} strokeWidth="3.4" />
            <circle cx="60" cy="60" r="46.5" fill="none" stroke={c2} strokeWidth="1" />
            {/* 12 Watch-Dial Index Ticks */}
            {Array.from({ length: 12 }).map((_, i) => (
              <line
                key={i}
                x1="60"
                y1="9"
                x2="60"
                y2={i % 3 === 0 ? '15' : '12.5'}
                stroke={i % 3 === 0 ? c2 : c1}
                strokeWidth={i % 3 === 0 ? '2.2' : '1.2'}
                transform={`rotate(${i * 30} 60 60)`}
              />
            ))}
            {/* Meshing Escapement Gear at 4 o'clock */}
            <g className="ml-v8-gear-spin" transform="translate(99 95)">
              <circle cx="0" cy="0" r="6.5" fill={c0} stroke={c1} strokeWidth="2.2" strokeDasharray="3 2" />
              <circle cx="0" cy="0" r="2.2" fill={c2} />
            </g>
          </g>
        );
      case 'primordial_galaxy':
      default:
        return (
          <g data-geometry-shape="primordial_galaxy">
            <circle cx="60" cy="60" r="49.5" fill="none" stroke={`url(#${gMain})`} strokeWidth={strokeBase + 0.8} />
            <g className="ml-v8-orbit-cw">
              <path
                d="M16 38 C32 8 76 4 104 34"
                fill="none"
                stroke={c2}
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              <path
                d="M104 82 C88 112 44 116 16 86"
                fill="none"
                stroke={c1}
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              <circle cx="104" cy="34" r="3.4" fill={accent} />
              <circle cx="16" cy="86" r="3" fill="#FFFFFF" />
            </g>
            <ellipse
              cx="60"
              cy="60"
              rx="56"
              ry="16"
              fill="none"
              stroke={accent}
              strokeWidth="1.2"
              strokeOpacity="0.85"
              transform="rotate(-24 60 60)"
            />
          </g>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 120 120"
      width="100%"
      height="100%"
      aria-hidden="true"
      className={`ml-v8-frame-svg absolute -inset-[14%] h-[128%] w-[128%] ${
        tierSpec.hasBreathingAura ? 'ml-v8-breathe' : ''
      }`}
      data-frame-geometry={frame.geometry}
      data-frame-tier={tierSpec.tier}
      data-tier-badge={tierSpec.badgeText}
      data-tier-craft={getTierCraftTag(tierSpec.tier)}
      style={
        tierSpec.glowRadiusPx > 0
          ? {
              filter: `drop-shadow(0 0 ${Math.round(tierSpec.glowRadiusPx * 0.42)}px ${
                tierSpec.hasHolographicPrism ? '#38BDF8' : accent
              })`,
            }
          : undefined
      }
    >
      <defs>
        <linearGradient id={gMain} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={c1} />
          <stop offset="52%" stopColor={c2} />
          <stop offset="100%" stopColor={tier >= 4 ? accent : c0} />
        </linearGradient>
        <linearGradient id={gMetal} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#94A3B8" />
          <stop offset="35%" stopColor="#F8FAFC" />
          <stop offset="68%" stopColor={c1} />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
        <linearGradient id={gPrism} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="35%" stopColor="#A855F7" />
          <stop offset="70%" stopColor="#F472B6" />
          <stop offset="100%" stopColor="#FACC15" />
        </linearGradient>
      </defs>

      {/* Tier 4+: Crisp Luminous Outer Aura Ring */}
      {tier >= 4 && (
        <circle
          cx="60"
          cy="60"
          r="54.5"
          fill="none"
          stroke={tier >= 6 ? `url(#${gPrism})` : accent}
          strokeWidth={tier >= 6 ? '2.4' : '1.6'}
          strokeOpacity={tier >= 5 ? '0.88' : '0.68'}
          className="ml-v8-breathe"
        />
      )}

      {/* Bespoke Curated Base Frame Geometry */}
      {renderBaseGeometry()}

      {/* Tier 2+: Brushed Metallic Inner Precision Bevel */}
      {tier >= 2 && (
        <circle
          cx="60"
          cy="60"
          r="46.2"
          fill="none"
          stroke={`url(#${gMetal})`}
          strokeWidth="1.5"
          strokeOpacity="0.9"
          data-tier-layer="tier2-bevel"
        />
      )}

      {/* Tier 3+: Animated Orbital Accent Ring + Twin Cardinal Nodes */}
      {tier >= 3 && (
        <g className="ml-v8-orbit-cw" data-tier-layer="tier3-orbital">
          <circle
            cx="60"
            cy="60"
            r="55.5"
            fill="none"
            stroke={tier >= 6 ? `url(#${gPrism})` : c2}
            strokeWidth="1.4"
            strokeDasharray="14 10 3 10"
            strokeLinecap="round"
            opacity="0.88"
          />
          <circle cx="60" cy="4.5" r="2.8" fill="#FFFFFF" />
          <circle cx="60" cy="115.5" r="2.4" fill={accent} />
        </g>
      )}

      {/* Tier 4+: Luminous Top Crest Accent & 4 Precision Corner Star Glints */}
      {tier >= 4 && (
        <g data-tier-layer="tier4-crown-glints">
          <path
            d="M52 10 L56 3 L60 7 L64 3 L68 10 Z"
            fill={accent}
            stroke="#FFFFFF"
            strokeWidth="0.6"
          />
          {[
            [18, 18],
            [102, 18],
            [102, 102],
            [18, 102],
          ].map(([sx, sy], i) => (
            <path
              key={i}
              d={`M${sx} ${sy - 4.2} L${sx + 1.1} ${sy - 1.1} L${sx + 4.2} ${sy} L${sx + 1.1} ${sy + 1.1} L${sx} ${sy + 4.2} L${sx - 1.1} ${sy + 1.1} L${sx - 4.2} ${sy} L${sx - 1.1} ${sy - 1.1} Z`}
              fill={i % 2 === 0 ? '#FEF08A' : '#FFFFFF'}
              className="ml-v8-float-star"
            />
          ))}
        </g>
      )}

      {/* Tier 5+: Celestial Dual-Axis Orbital Ellipse + Floating Micro-Stars */}
      {tier >= 5 && (
        <g className="ml-v8-orbit-ccw" data-tier-layer="tier5-celestial">
          <ellipse
            cx="60"
            cy="60"
            rx="59"
            ry="23"
            fill="none"
            stroke={tier >= 7 ? `url(#${gPrism})` : '#FDE047'}
            strokeWidth="1.4"
            strokeDasharray="10 6"
            opacity="0.86"
            transform="rotate(-18 60 60)"
          />
          <circle cx="116" cy="49" r="3" fill="#FDE047" />
          <circle cx="4" cy="71" r="2.6" fill="#38BDF8" />
        </g>
      )}

      {/* Tier 6+: Counter-Rotating Satellite Orbit + Prismatic Zenith Halo */}
      {tier >= 6 && (
        <g className="ml-v8-orbit-cw" data-tier-layer="tier6-prismatic">
          <ellipse
            cx="60"
            cy="60"
            rx="59"
            ry="23"
            fill="none"
            stroke={`url(#${gPrism})`}
            strokeWidth="1.3"
            strokeDasharray="6 8"
            opacity="0.82"
            transform="rotate(24 60 60)"
          />
          <circle cx="114" cy="76" r="2.8" fill="#F472B6" />
          <circle cx="6" cy="44" r="2.8" fill="#67E8F9" />
        </g>
      )}

      {/* Tier 7 (Siêu Việt SSS): Signature Sovereign Crown Finial + 6-Point Constellation */}
      {tier >= 7 && (
        <g data-tier-layer="tier7-sovereign">
          <path
            d="M44 10 L49 -1 L55 6 L60 -4 L65 6 L71 -1 L76 10 L71 15 L49 15 Z"
            fill={`url(#${gPrism})`}
            stroke="#FFFFFF"
            strokeWidth="0.9"
            strokeLinejoin="round"
            className="ml-v8-float-star"
          />
          <circle cx="60" cy="-4" r="2.2" fill="#FFFFFF" />
          {size >= 56 && (
            <g transform="translate(60 112)">
              <rect x="-13" y="-6.5" width="26" height="13" rx="6.5" fill="#090D1A" stroke="#FACC15" strokeWidth="1.2" />
              <text
                x="0"
                y="3.3"
                textAnchor="middle"
                fontSize="8"
                fontWeight="800"
                fill="#FEF08A"
                fontFamily="ui-sans-serif, system-ui, sans-serif"
              >
                VII
              </text>
            </g>
          )}
        </g>
      )}
    </svg>
  );
};

// =========================================================================
// 2. UNIFIED AVATAR + FRAME COMPONENTS (AvatarRenderer & UserAvatarWithFrame)
// =========================================================================

export interface AvatarRendererProps {
  avatarId?: string | null;
  frameId?: string | null;
  customAvatarUrl?: string | null;
  size?: number;
  className?: string;
  showFrame?: boolean;
  alt?: string;
  tier?: number;
  frameTier?: number;
  name?: string;
}

export interface UserAvatarWithFrameProps extends AvatarRendererProps {
  tier?: number;
  frameTier?: number;
  name?: string;
}

export const UserAvatarWithFrame: React.FC<UserAvatarWithFrameProps> = ({
  avatarId,
  frameId,
  customAvatarUrl,
  size = 48,
  className = '',
  showFrame = true,
  alt = 'Ảnh đại diện người dùng',
  tier,
  frameTier,
  name,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const eco = useOptionalEconomySnapshot();
  const safeSize = Math.max(16, Math.round(size));

  const resolvedFrame = useMemo(() => {
    if (!showFrame) return undefined;
    if (eco.showAvatarFrames === false && !frameTier && !tier) return undefined;
    const raw = (frameId || '').trim();
    if (!raw || raw === 'frame_none') return undefined;
    return getCuratedFrameById(raw);
  }, [showFrame, eco.showAvatarFrames, frameId, frameTier, tier]);

  const effectiveTier = useMemo(() => {
    if (!resolvedFrame) return 1;
    return resolveAutoTier(
      frameTier ?? tier,
      frameId,
      resolvedFrame.id,
      eco.equippedFrame,
      eco,
      'avatar_frames',
    );
  }, [resolvedFrame, frameTier, tier, frameId, eco]);

  const wasmPortraitMarkup = useMemo(() => {
    if (customAvatarUrl) return '';
    if (!avatarId || !isWasmMainReady()) return '';
    try {
      return getWasmSync().svg_render_avatar(
        avatarId,
        '',
        '',
        safeSize,
        false,
        uid,
      );
    } catch {
      return '';
    }
  }, [avatarId, customAvatarUrl, safeSize, uid]);

  const initials = getInitials(name || alt);
  const fallbackBg = resolvedFrame
    ? `linear-gradient(135deg, ${resolvedFrame.colors[0]}, ${resolvedFrame.colors[1]})`
    : 'linear-gradient(135deg, #1E3A8A, #4F46E5)';

  return (
    <div
      className={`ml-avatar-shell ml-v8-avatar-root relative inline-flex shrink-0 items-center justify-center select-none ${className}`}
      style={{ width: safeSize, height: safeSize }}
      role="img"
      aria-label={name || alt}
      data-frame-id={resolvedFrame?.id ?? ''}
      data-frame-geometry={resolvedFrame?.geometry ?? ''}
      data-frame-tier={resolvedFrame ? effectiveTier : 0}
    >
      {/* Inner Circular Portrait */}
      <div
        className={`relative h-full w-full overflow-hidden rounded-full ${
          resolvedFrame && effectiveTier >= 2 ? 'ml-v8-sheen-sweep' : ''
        }`}
        style={{
          boxShadow: resolvedFrame
            ? `0 0 ${effectiveTier >= 5 ? 16 : effectiveTier >= 3 ? 10 : 6}px -2px ${resolvedFrame.accent}${
                effectiveTier >= 4 ? '88' : '44'
              }`
            : undefined,
        }}
      >
        {customAvatarUrl ? (
          <img
            src={customAvatarUrl}
            alt={name || alt}
            className="h-full w-full rounded-full object-cover"
            loading="lazy"
          />
        ) : wasmPortraitMarkup ? (
          <div
            className="h-full w-full [&>svg]:h-full [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: wasmPortraitMarkup }}
          />
        ) : (
          <span
            className="flex h-full w-full items-center justify-center rounded-full font-bold tracking-tight text-white"
            style={{
              background: fallbackBg,
              fontSize: Math.max(10, Math.round(safeSize * 0.36)),
            }}
          >
            {initials}
          </span>
        )}
      </div>

      {/* Hand-Crafted 60FPS SVG Frame Overlay */}
      {resolvedFrame && (
        <CuratedFrameSvg
          frame={resolvedFrame}
          tier={effectiveTier}
          size={safeSize}
          uid={uid}
        />
      )}
    </div>
  );
};

/** Backward-compatible alias backed by the exact same v8 high-craft engine! */
export const AvatarRenderer: React.FC<AvatarRendererProps> = (props) => (
  <UserAvatarWithFrame {...props} />
);

// =========================================================================
// 3. 14 BESPOKE HAND-CRAFTED VECTOR BADGE EMBLEMS (BadgeRenderer)
// =========================================================================

const CuratedBadgeSvg: React.FC<{
  badge: CuratedBadgeSpec;
  tier: number;
  size: number;
  uid: string;
}> = ({ badge, tier, size, uid }) => {
  const [c0, c1, c2] = badge.colors;
  const gId = `v8bg_${uid}`;

  const renderGlyph = () => {
    switch (badge.emblemId) {
      case 'compass_rose':
        return (
          <g>
            <circle cx="44" cy="44" r="22" fill="none" stroke={c2} strokeWidth="2" />
            <polygon points="44,18 49,40 44,44 39,40" fill="#FEF08A" />
            <polygon points="44,70 49,48 44,44 39,48" fill={c2} opacity="0.8" />
            <polygon points="18,44 40,39 44,44 40,49" fill={c2} opacity="0.85" />
            <polygon points="70,44 48,39 44,44 48,49" fill={c2} opacity="0.85" />
            <circle cx="44" cy="44" r="3.5" fill="#FFFFFF" />
          </g>
        );
      case 'botanical_sprout':
        return (
          <g>
            <path d="M44 66 V36" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M44 48 C28 48 22 34 26 24 C38 24 46 32 44 48 Z" fill={c2} />
            <path d="M44 42 C58 42 66 30 62 20 C50 20 42 28 44 42 Z" fill="#FFFFFF" opacity="0.92" />
          </g>
        );
      case 'academic_quill':
        return (
          <g>
            <path d="M26 64 L36 52 C42 36 52 24 64 20 C62 34 54 46 40 54 L26 64 Z" fill={c2} />
            <path d="M25 65 L58 26" stroke={c0} strokeWidth="2" strokeLinecap="round" />
            <line x1="28" y1="68" x2="58" y2="68" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" opacity="0.85" />
          </g>
        );
      case 'logic_gears':
        return (
          <g>
            <circle cx="38" cy="46" r="13" fill="none" stroke={c2} strokeWidth="4.5" strokeDasharray="6 3" />
            <circle cx="38" cy="46" r="4.5" fill="#FFFFFF" />
            <circle cx="56" cy="34" r="8.5" fill="none" stroke={badge.accent} strokeWidth="3.5" strokeDasharray="4 2.5" />
            <circle cx="56" cy="34" r="3" fill={c2} />
          </g>
        );
      case 'sage_owl':
        return (
          <g>
            <path d="M26 30 L34 22 L44 28 L54 22 L62 30 C64 48 56 62 44 68 C32 62 24 48 26 30 Z" fill={c2} fillOpacity="0.92" />
            <circle cx="36" cy="40" r="6" fill={c0} />
            <circle cx="52" cy="40" r="6" fill={c0} />
            <circle cx="36" cy="40" r="2.6" fill={badge.accent} />
            <circle cx="52" cy="40" r="2.6" fill={badge.accent} />
            <polygon points="44,45 48,51 44,55 40,51" fill={badge.accent} />
          </g>
        );
      case 'atomic_orbit':
        return (
          <g>
            <ellipse cx="44" cy="44" rx="22" ry="9" fill="none" stroke={c2} strokeWidth="2.2" transform="rotate(30 44 44)" />
            <ellipse cx="44" cy="44" rx="22" ry="9" fill="none" stroke={c2} strokeWidth="2.2" transform="rotate(-30 44 44)" />
            <ellipse cx="44" cy="44" rx="22" ry="9" fill="none" stroke="#FFFFFF" strokeWidth="2" transform="rotate(90 44 44)" />
            <circle cx="44" cy="44" r="5" fill="#FFFFFF" />
          </g>
        );
      case 'jade_lotus':
        return (
          <g>
            <path d="M44 20 C51 32 51 48 44 58 C37 48 37 32 44 20 Z" fill="#FFFFFF" />
            <path d="M44 58 C32 52 24 40 26 28 C34 34 40 44 44 58 Z" fill={c2} />
            <path d="M44 58 C56 52 64 40 62 28 C54 34 48 44 44 58 Z" fill={c2} />
            <path d="M22 58 Q44 68 66 58" fill="none" stroke={badge.accent} strokeWidth="2.8" strokeLinecap="round" />
          </g>
        );
      case 'emerald_shield':
        return (
          <g>
            <path d="M44 20 L62 28 V46 C62 57 53 65 44 69 C35 65 26 57 26 46 V28 Z" fill={c2} fillOpacity="0.92" />
            <polyline points="35,44 42,51 55,36" fill="none" stroke={c0} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );
      case 'optical_prism':
        return (
          <g>
            <polygon points="44,20 64,60 24,60" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinejoin="round" />
            <line x1="16" y1="45" x2="34" y2="42" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="53" y1="40" x2="72" y2="32" stroke="#38BDF8" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="55" y1="44" x2="72" y2="44" stroke="#FDE047" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="57" y1="48" x2="72" y2="56" stroke="#F472B6" strokeWidth="2.4" strokeLinecap="round" />
          </g>
        );
      case 'golden_laurel':
        return (
          <g>
            <path d="M30 62 C22 50 22 34 34 24" fill="none" stroke={c2} strokeWidth="3.2" strokeLinecap="round" />
            <path d="M58 62 C66 50 66 34 54 24" fill="none" stroke={c2} strokeWidth="3.2" strokeLinecap="round" />
            <path d="M44 26 L48 38 L44 62 L40 38 Z" fill="#FFFFFF" />
            <circle cx="44" cy="24" r="4.5" fill={badge.accent} />
          </g>
        );
      case 'ringed_planet':
        return (
          <g>
            <circle cx="44" cy="44" r="14" fill={c2} />
            <ellipse cx="44" cy="44" rx="26" ry="7.5" fill="none" stroke={badge.accent} strokeWidth="3" transform="rotate(-24 44 44)" />
            <circle cx="62" cy="24" r="3" fill="#FFFFFF" />
          </g>
        );
      case 'phoenix_wings':
        return (
          <g>
            <path d="M44 58 C34 46 20 40 16 24 C28 28 36 34 44 46 C52 34 60 28 72 24 C68 40 54 46 44 58 Z" fill={c2} />
            <polygon points="44,22 48,36 44,44 40,36" fill="#FFFFFF" />
          </g>
        );
      case 'astral_hourglass':
        return (
          <g>
            <line x1="28" y1="22" x2="60" y2="22" stroke={badge.accent} strokeWidth="3" strokeLinecap="round" />
            <line x1="28" y1="66" x2="60" y2="66" stroke={badge.accent} strokeWidth="3" strokeLinecap="round" />
            <path d="M31 24 L57 24 L44 44 L57 64 L31 64 L44 44 Z" fill={c2} fillOpacity="0.88" stroke="#FFFFFF" strokeWidth="1.6" />
          </g>
        );
      case 'sovereign_crown':
      default:
        return (
          <g>
            <path d="M22 58 L26 30 L38 42 L44 22 L50 42 L62 30 L66 58 Z" fill={badge.accent} stroke="#FFFFFF" strokeWidth="1.8" strokeLinejoin="round" />
            <rect x="24" y="59" width="40" height="6" rx="3" fill="#FFFFFF" />
            <circle cx="44" cy="20" r="3.2" fill="#FFFFFF" />
          </g>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 88 88"
      width={size}
      height={size}
      aria-hidden="true"
      className="h-full w-full drop-shadow-sm"
      data-badge-emblem={badge.emblemId}
      data-badge-tier={tier}
    >
      <defs>
        <linearGradient id={gId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={c1} />
          <stop offset="100%" stopColor={c0} />
        </linearGradient>
      </defs>
      {/* Distinct Badge Crest Container */}
      <path
        d="M44 4 L78 18 V46 C78 65 62 78 44 84 C26 78 10 65 10 46 V18 Z"
        fill={`url(#${gId})`}
        stroke={tier >= 4 ? '#FACC15' : c2}
        strokeWidth={tier >= 3 ? '3.4' : '2.4'}
      />
      {tier >= 3 && (
        <path
          d="M44 9 L73 21 V45 C73 61 59 73 44 78 C29 73 15 61 15 45 V21 Z"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />
      )}
      {renderGlyph()}
      {tier >= 5 && (
        <circle cx="44" cy="8" r="3.4" fill="#FEF08A" />
      )}
    </svg>
  );
};

export interface BadgeRendererProps {
  badgeId?: string | null;
  size?: number;
  tier?: number;
  className?: string;
  showLabel?: boolean;
}

export const BadgeRenderer: React.FC<BadgeRendererProps> = ({
  badgeId,
  size = 24,
  tier,
  className = '',
  showLabel = false,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const eco = useOptionalEconomySnapshot();
  const resolved = useMemo(() => getCuratedBadgeById(badgeId), [badgeId]);

  const effectiveTier = useMemo(() => {
    if (!resolved) return 1;
    return resolveAutoTier(tier, badgeId, resolved.id, eco.equippedBadge, eco, 'badges');
  }, [resolved, tier, badgeId, eco]);

  if (!resolved) return null;

  return (
    <span
      className={`ml-badge-wrap inline-flex items-center gap-1.5 align-middle ${className}`}
      title={resolved.name}
      data-badge-id={resolved.id}
      data-badge-tier={effectiveTier}
    >
      <span
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md ${
          effectiveTier >= 2 || resolved.rarity === 'legendary' || resolved.rarity === 'mythic' || resolved.rarity === 'supreme'
            ? 'ml-badge-shimmer'
            : ''
        }`}
        style={{ width: size, height: size }}
      >
        <CuratedBadgeSvg badge={resolved} tier={effectiveTier} size={size} uid={uid} />
      </span>
      {showLabel && <span className="text-xs font-medium text-ink-secondary">{resolved.name}</span>}
    </span>
  );
};

// =========================================================================
// 4. 14 REFINED TYPOGRAPHIC / METALLIC TITLE PILLS (TitleRenderer)
// =========================================================================

export interface TitleRendererProps {
  titleId?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  tier?: number;
  showIcon?: boolean;
  className?: string;
}

const TITLE_SIZE_CLASSES: Record<NonNullable<TitleRendererProps['size']>, string> = {
  xs: 'text-[10.5px] px-1.5 py-0.5 gap-1',
  sm: 'text-[11.5px] px-2 py-0.5 gap-1',
  md: 'text-xs px-2.5 py-1 gap-1.5',
  lg: 'text-sm px-3 py-1 gap-1.5',
};

export const TitleRenderer: React.FC<TitleRendererProps> = ({
  titleId,
  size = 'sm',
  tier,
  showIcon = true,
  className = '',
}) => {
  const eco = useOptionalEconomySnapshot();
  const resolved: CuratedTitleSpec | undefined = useMemo(() => getCuratedTitleById(titleId), [titleId]);

  const effectiveTier = useMemo(() => {
    if (!resolved) return 1;
    return resolveAutoTier(tier, titleId, resolved.id, eco.equippedTitle, eco, 'titles');
  }, [resolved, tier, titleId, eco]);

  if (!resolved) return null;

  const [c0, c1, c2] = resolved.colors;
  const hasShimmer =
    effectiveTier >= 2 ||
    resolved.rarity === 'epic' ||
    resolved.rarity === 'legendary' ||
    resolved.rarity === 'mythic' ||
    resolved.rarity === 'supreme';

  const pillStyle: React.CSSProperties = {
    background: `linear-gradient(125deg, ${c0}ee, ${c1}dd)`,
    borderColor: effectiveTier >= 4 ? '#FACC15' : `${c2}aa`,
    color: resolved.textColor,
    boxShadow:
      effectiveTier >= 5
        ? `0 0 14px -2px ${resolved.glowColor}, inset 0 1px 0 rgba(255,255,255,0.35)`
        : effectiveTier >= 3
        ? `0 0 10px -3px ${resolved.glowColor}, inset 0 1px 0 rgba(255,255,255,0.25)`
        : `0 2px 6px -3px ${resolved.glowColor}`,
  };

  return (
    <span
      className={`ml-v8-title-pill inline-flex items-center rounded-full font-bold leading-tight ${
        hasShimmer ? 'ml-v8-title-shimmer' : ''
      } ${TITLE_SIZE_CLASSES[size]} ${className}`}
      style={pillStyle}
      data-title-id={resolved.id}
      data-title-style={resolved.pillStyle}
      data-title-tier={effectiveTier}
      data-title-text={resolved.name}
    >
      {showIcon && (
        <span className="shrink-0 opacity-95" aria-hidden="true">
          {effectiveTier >= 6 ? '♛' : resolved.glyph}
        </span>
      )}
      <span className="truncate">{resolved.name}</span>
      {effectiveTier >= 4 && (
        <span className="ml-0.5 rounded bg-black/30 px-1 font-mono text-[9px] font-extrabold text-amber-200">
          B{effectiveTier}
        </span>
      )}
    </span>
  );
};

// =========================================================================
// 5. UNIFIED SYNCED <UserBadgeTitle /> (Agreed Contract with theme-sidebar-ux)
// =========================================================================

export interface UserBadgeTitleProps {
  badgeId?: string | null;
  titleId?: string | null;
  badgeTier?: number;
  titleTier?: number;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  compact?: boolean;
}

const BADGE_PX_BY_SIZE: Record<NonNullable<UserBadgeTitleProps['size']>, number> = {
  xs: 15,
  sm: 18,
  md: 22,
  lg: 26,
};

export const UserBadgeTitle: React.FC<UserBadgeTitleProps> = ({
  badgeId,
  titleId,
  badgeTier,
  titleTier,
  size = 'sm',
  className = '',
  compact = false,
}) => {
  const hasBadge = Boolean(badgeId && badgeId.trim());
  const hasTitle = Boolean(titleId && titleId.trim());
  if (!hasBadge && !hasTitle) return null;

  return (
    <span
      className={`inline-flex max-w-full flex-wrap items-center ${
        compact ? 'gap-1' : 'gap-1.5'
      } ${className}`}
      data-user-badge-title="true"
    >
      {hasBadge && (
        <BadgeRenderer
          badgeId={badgeId}
          tier={badgeTier}
          size={BADGE_PX_BY_SIZE[size]}
        />
      )}
      {hasTitle && (
        <TitleRenderer
          titleId={titleId}
          tier={titleTier}
          size={compact && size === 'sm' ? 'xs' : size}
          showIcon={!compact}
        />
      )}
    </span>
  );
};

// =========================================================================
// 6. 10 BESPOKE ARCHITECTURAL PROFILE BANNERS & CHAT FRAME APPEARANCE HELPERS
// =========================================================================

export const CuratedBannerArtwork: React.FC<{
  bannerId?: string | null;
  tier?: number;
  className?: string;
}> = ({ bannerId, tier = 1, className = '' }) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const banner: CuratedBannerSpec | undefined = useMemo(
    () => getCuratedBannerById(bannerId),
    [bannerId],
  );
  const safeBanner = banner ?? getCuratedBannerById('v8_banner_binh_minh_hoc_thuat')!;
  const [c0, c1, c2] = safeBanner.colors;
  const gBg = `v8bn_bg_${uid}`;
  const gAcc = `v8bn_ac_${uid}`;
  const safeTier = clampTier(tier);

  const renderScene = () => {
    switch (safeBanner.sceneId) {
      case 'academic_dawn':
        return (
          <g>
            <circle cx="320" cy="145" r="90" fill={c2} fillOpacity="0.28" />
            <circle cx="320" cy="145" r="56" fill={safeBanner.accent} fillOpacity="0.45" />
            <path d="M0 130 Q160 88 320 112 T640 120 L640 180 L0 180 Z" fill="#0F172A" fillOpacity="0.34" />
            <path d="M0 148 Q200 118 420 142 T640 138 L640 180 L0 180 Z" fill="#090D1A" fillOpacity="0.48" />
          </g>
        );
      case 'blueprint_draft':
        return (
          <g stroke={safeBanner.accent} strokeOpacity="0.24" fill="none">
            {Array.from({ length: 16 }).map((_, i) => (
              <line key={`v${i}`} x1={i * 42} y1="0" x2={i * 42} y2="180" strokeWidth="0.7" />
            ))}
            {Array.from({ length: 6 }).map((_, i) => (
              <line key={`h${i}`} x1="0" y1={i * 34} x2="640" y2={i * 34} strokeWidth="0.7" />
            ))}
            <circle cx="480" cy="90" r="62" strokeWidth="1.4" strokeOpacity="0.55" strokeDasharray="6 4" />
            <circle cx="480" cy="90" r="34" strokeWidth="1.2" strokeOpacity="0.65" />
            <line x1="400" y1="90" x2="560" y2="90" strokeWidth="1" strokeOpacity="0.5" />
            <line x1="480" y1="16" x2="480" y2="164" strokeWidth="1" strokeOpacity="0.5" />
          </g>
        );
      case 'lapis_waves':
        return (
          <g>
            <circle cx="515" cy="48" r="24" fill={safeBanner.accent} fillOpacity="0.78" />
            <path d="M0 98 Q80 68 160 98 T320 98 T480 98 T640 98 L640 180 L0 180 Z" fill={c1} fillOpacity="0.46" />
            <path d="M0 122 Q95 92 190 122 T380 122 T570 122 L640 122 L640 180 L0 180 Z" fill={c2} fillOpacity="0.34" />
            <path d="M0 144 Q110 122 220 144 T440 144 T640 144 L640 180 L0 180 Z" fill="#082F49" fillOpacity="0.55" />
          </g>
        );
      case 'candlelit_library':
        return (
          <g>
            {[72, 212, 352, 492].map((x, idx) => (
              <path
                key={idx}
                d={`M${x} 180 V66 A54 54 0 0 1 ${x + 108} 66 V180`}
                fill="none"
                stroke={safeBanner.accent}
                strokeOpacity="0.32"
                strokeWidth="2"
              />
            ))}
            <radialGradient id={`lib_gl_${uid}`} cx="50%" cy="62%" r="48%">
              <stop offset="0%" stopColor={c2} stopOpacity="0.45" />
              <stop offset="100%" stopColor={c0} stopOpacity="0" />
            </radialGradient>
            <rect x="0" y="0" width="640" height="180" fill={`url(#lib_gl_${uid})`} />
          </g>
        );
      case 'misty_pine_ridge':
        return (
          <g>
            <polygon points="0,180 70,96 150,148 250,78 355,142 470,84 565,134 640,92 640,180" fill="#064E3B" fillOpacity="0.55" />
            <polygon points="0,180 110,120 215,160 330,108 430,152 545,112 640,148 640,180" fill="#022C22" fillOpacity="0.72" />
            {[
              [140, 62],
              [286, 46],
              [412, 70],
              [520, 42],
            ].map(([fx, fy], i) => (
              <circle key={i} cx={fx} cy={fy} r="2.6" fill={safeBanner.accent} className="ml-v8-float-star" />
            ))}
          </g>
        );
      case 'kyoto_sakura':
        return (
          <g>
            <path d="M0 32 Q120 56 260 22 T540 44" fill="none" stroke="#FFF1F2" strokeOpacity="0.28" strokeWidth="2.4" />
            {[
              [96, 42, -20],
              [184, 72, 18],
              [288, 36, -30],
              [392, 68, 28],
              [488, 40, -16],
              [564, 82, 22],
              [224, 118, -12],
              [446, 124, 34],
            ].map(([px, py, rot], idx) => (
              <ellipse
                key={idx}
                cx={px}
                cy={py}
                rx="9"
                ry="4.2"
                fill={idx % 2 === 0 ? c2 : '#FFF1F2'}
                fillOpacity="0.78"
                transform={`rotate(${rot} ${px} ${py})`}
              />
            ))}
          </g>
        );
      case 'polar_aurora':
        return (
          <g>
            <path
              d="M-20 82 C110 20 220 112 360 44 C460 -4 560 72 660 28"
              fill="none"
              stroke={`url(#${gAcc})`}
              strokeWidth="26"
              strokeLinecap="round"
              opacity="0.52"
              className="ml-v8-breathe"
            />
            <path
              d="M-20 102 C140 44 260 124 410 58 C510 18 570 84 660 48"
              fill="none"
              stroke={safeBanner.accent}
              strokeWidth="12"
              strokeLinecap="round"
              opacity="0.45"
            />
            <polygon points="0,180 95,126 210,160 340,118 475,156 580,122 640,145 640,180" fill="#041526" fillOpacity="0.82" />
          </g>
        );
      case 'gilded_observatory':
        return (
          <g stroke={safeBanner.accent} fill="none">
            <circle cx="468" cy="90" r="68" strokeWidth="1.6" strokeOpacity="0.58" />
            <ellipse cx="468" cy="90" rx="92" ry="28" strokeWidth="1.4" strokeOpacity="0.68" transform="rotate(-18 468 90)" />
            <ellipse cx="468" cy="90" rx="92" ry="28" strokeWidth="1.1" strokeOpacity="0.42" transform="rotate(24 468 90)" />
            <polyline points="72,118 134,74 202,94 268,46 334,72" strokeWidth="1.1" strokeOpacity="0.45" />
            {[
              [72, 118],
              [134, 74],
              [202, 94],
              [268, 46],
              [334, 72],
            ].map(([cx, cy], i) => (
              <circle key={i} cx={cx} cy={cy} r="2.8" fill={safeBanner.accent} stroke="none" />
            ))}
          </g>
        );
      case 'solar_eclipse_horizon':
        return (
          <g>
            <circle cx="460" cy="86" r="56" fill={c2} fillOpacity="0.24" />
            <circle cx="460" cy="86" r="42" fill="#09090B" stroke={c2} strokeWidth="3.2" />
            <circle cx="492" cy="58" r="6" fill="#FFFFFF" />
            <path d="M492 44 L494 56 L506 58 L494 60 L492 72 L490 60 L478 58 L490 56 Z" fill="#FEF08A" />
            <line x1="0" y1="154" x2="640" y2="154" stroke={c2} strokeOpacity="0.35" strokeWidth="1.4" />
          </g>
        );
      case 'primordial_galaxy_vista':
      default:
        return (
          <g>
            <ellipse cx="420" cy="88" rx="168" ry="42" fill={c1} fillOpacity="0.32" transform="rotate(-14 420 88)" />
            <ellipse cx="420" cy="88" rx="126" ry="26" fill="none" stroke={c2} strokeWidth="2.2" strokeOpacity="0.72" transform="rotate(-14 420 88)" />
            <ellipse cx="420" cy="88" rx="74" ry="16" fill="none" stroke={safeBanner.accent} strokeWidth="1.8" strokeOpacity="0.82" transform="rotate(-14 420 88)" />
            <line x1="88" y1="30" x2="178" y2="62" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.82" />
            {[
              [64, 48],
              [144, 122],
              [248, 36],
              [312, 134],
              [548, 34],
              [592, 118],
            ].map(([sx, sy], i) => (
              <circle key={i} cx={sx} cy={sy} r={i % 2 === 0 ? 2 : 1.4} fill="#FFFFFF" opacity="0.85" />
            ))}
          </g>
        );
    }
  };

  return (
    <div
      className={`pointer-events-none absolute inset-0 overflow-hidden ${
        safeTier >= 2 ? 'ml-v8-chat-sheen' : ''
      } ${className}`}
      data-banner-id={safeBanner.id}
      data-banner-scene={safeBanner.sceneId}
      data-banner-tier={safeTier}
    >
      <svg
        viewBox="0 0 640 180"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="h-full w-full"
      >
        <defs>
          <linearGradient id={gBg} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={c0} />
            <stop offset="56%" stopColor={c1} />
            <stop offset="100%" stopColor={c0} />
          </linearGradient>
          <linearGradient id={gAcc} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={c1} />
            <stop offset="50%" stopColor={c2} />
            <stop offset="100%" stopColor={safeBanner.accent} />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="640" height="180" fill={`url(#${gBg})`} />
        {renderScene()}
      </svg>
    </div>
  );
};

export interface ChatFrameAppearance {
  spec: CuratedChatBubbleSpec;
  className: string;
  style: React.CSSProperties;
}

export function getCuratedChatFrameAppearance(
  rawBubbleId?: string | null,
  tier = 1,
): ChatFrameAppearance | null {
  const spec = getCuratedChatBubbleById(rawBubbleId);
  if (!spec) return null;
  const safeTier = clampTier(tier);
  const patternCls =
    spec.surfaceStyle === 'ruled_paper'
      ? 'ml-v8-chat-ruled'
      : spec.surfaceStyle === 'circuit_hud'
      ? 'ml-v8-chat-hud'
      : spec.surfaceStyle === 'royal_gilded'
      ? 'ml-v8-chat-royal'
      : spec.surfaceStyle === 'cosmic_starfield'
      ? 'ml-v8-chat-stars'
      : '';
  const sheenCls =
    safeTier >= 2 ||
    spec.surfaceStyle === 'arctic_glass' ||
    spec.surfaceStyle === 'aurora_ribbon' ||
    spec.surfaceStyle === 'eclipse_foil'
      ? 'ml-v8-chat-sheen'
      : '';

  return {
    spec,
    className: `ml-v8-chat-frame ${patternCls} ${sheenCls}`.trim(),
    style: {
      backgroundImage: `linear-gradient(135deg, ${spec.bgGradient[0]}, ${spec.bgGradient[1]})`,
      borderColor: safeTier >= 4 ? '#FACC15' : spec.borderColor,
      color: spec.textColor,
      boxShadow: spec.glowColor
        ? `0 4px 18px -4px ${spec.glowColor}, inset 0 1px 0 rgba(255,255,255,0.22)`
        : 'inset 0 1px 0 rgba(255,255,255,0.18)',
      ['--ml-chat-accent' as string]: spec.accentColor,
    } as React.CSSProperties,
  };
}
