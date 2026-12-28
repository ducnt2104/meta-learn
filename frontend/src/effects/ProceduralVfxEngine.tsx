import React, { useId, useMemo } from 'react';
import type { Rarity } from '@/catalog/types';

/**
 * 56 Visually Distinct Procedural VFX Presets (100% GPU CSS transform/opacity/filter + crisp vector layers).
 * Zero per-card <canvas> loops — zero memory leaks across large shop catalogs.
 */
export const VFX_PRESET_LIBRARY = [
  // Celestial & Cosmic (10)
  'nebula_swirl',
  'shooting_stars',
  'planetary_orbit',
  'solar_eclipse',
  'aurora_ribbons',
  'starfield_parallax',
  'supernova_halo',
  'constellation_net',
  'crescent_moonlight',
  'blackhole_lens',
  // Cyber & Energy (10)
  'cyberpunk_glitch',
  'plasma_lightning',
  'neon_rain',
  'holo_scanline',
  'matrix_cascade',
  'quantum_prism',
  'laser_grid',
  'arc_reactor',
  'synth_horizon',
  'digital_pulse',
  // Elemental & Mythic (10)
  'phoenix_flames',
  'celestial_wings',
  'dragon_ember',
  'frost_crystals',
  'thunder_storm',
  'arcane_runes',
  'golden_laurel',
  'crimson_eclipse',
  'emerald_vortex',
  'obsidian_aura',
  // Nature & Serene (10)
  'sakura_petals',
  'firefly_meadow',
  'water_ripples',
  'autumn_leaves',
  'misty_forest',
  'ocean_caustics',
  'snowfall_drift',
  'lotus_bloom',
  'bamboo_breeze',
  'sunset_clouds',
  // Royal, Prism & Studio (16)
  'rainbow_prism',
  'metallic_sheen',
  'diamond_facets',
  'royal_filigree',
  'velvet_gold',
  'holographic_foil',
  'crystal_shimmer',
  'vintage_vinyl',
  'lofi_grain',
  'confetti_burst',
  'ribbon_dance',
  'magnetic_wave',
  'heartbeat_glow',
  'stardust_trail',
  'bubble_float',
  'feather_glide',
] as const;

export type VfxPresetId = (typeof VFX_PRESET_LIBRARY)[number];

export type VfxFamily =
  | 'cosmic'
  | 'cyber'
  | 'flame'
  | 'nature'
  | 'ocean'
  | 'prism'
  | 'royal'
  | 'wings'
  | 'arcane'
  | 'lofi';

const PRESET_SET: ReadonlySet<string> = new Set(VFX_PRESET_LIBRARY);

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Resolves a visually distinct VFX preset from explicit metadata, Vietnamese/English keywords,
 * or deterministic hash across all 56 presets so every shop item has a unique personality.
 */
export function resolveVfxPreset(
  itemId: string,
  category?: string,
  name?: string,
  explicitPreset?: string | null
): VfxPresetId {
  if (explicitPreset && PRESET_SET.has(explicitPreset)) {
    return explicitPreset as VfxPresetId;
  }
  const text = `${itemId} ${name || ''} ${category || ''}`.toLowerCase();
  if (text.includes('cánh') || text.includes('wing') || text.includes('thiên thần') || text.includes('celestial')) {
    return 'celestial_wings';
  }
  if (text.includes('hành tinh') || text.includes('planet') || text.includes('quỹ đạo') || text.includes('orbit')) {
    return 'planetary_orbit';
  }
  if (text.includes('nhật thực') || text.includes('eclipse')) return 'solar_eclipse';
  if (text.includes('cực quang') || text.includes('aurora')) return 'aurora_ribbons';
  if (text.includes('sao băng') || text.includes('meteor') || text.includes('shooting')) return 'shooting_stars';
  if (text.includes('tinh vân') || text.includes('nebula') || text.includes('ngân hà') || text.includes('galaxy')) {
    return 'nebula_swirl';
  }
  if (text.includes('phượng hoàng') || text.includes('phoenix')) return 'phoenix_flames';
  if (text.includes('hắc long') || text.includes('rồng') || text.includes('dragon')) return 'dragon_ember';
  if (text.includes('sấm') || text.includes('sét') || text.includes('plasma') || text.includes('lightning')) {
    return 'plasma_lightning';
  }
  if (text.includes('cyber') || text.includes('glitch') || text.includes('nhiễu')) return 'cyberpunk_glitch';
  if (text.includes('neon') && (text.includes('mưa') || text.includes('rain'))) return 'neon_rain';
  if (text.includes('anh đào') || text.includes('sakura')) return 'sakura_petals';
  if (text.includes('đom đóm') || text.includes('firefly') || text.includes('rừng')) return 'firefly_meadow';
  if (text.includes('sóng') || text.includes('biển') || text.includes('đại dương') || text.includes('ocean')) {
    return 'ocean_caustics';
  }
  if (text.includes('nước') || text.includes('ripple') || text.includes('thủy')) return 'water_ripples';
  if (text.includes('tuyết') || text.includes('băng') || text.includes('frost') || text.includes('ice')) {
    return 'frost_crystals';
  }
  if (text.includes('lăng kính') || text.includes('prism') || text.includes('cầu vồng')) return 'rainbow_prism';
  if (text.includes('pha lê') || text.includes('kim cương') || text.includes('crystal')) return 'crystal_shimmer';
  if (text.includes('hoàng gia') || text.includes('vương miện') || text.includes('royal') || text.includes('vàng')) {
    return 'royal_filigree';
  }
  if (text.includes('cổ ngữ') || text.includes('rune') || text.includes('phép') || text.includes('arcane')) {
    return 'arcane_runes';
  }
  if (text.includes('lofi') || text.includes('lo-fi') || text.includes('đĩa than') || text.includes('vinyl')) {
    return 'vintage_vinyl';
  }
  if (text.includes('hoàng hôn') || text.includes('sunset')) return 'sunset_clouds';
  if (text.includes('pháo') || text.includes('confetti') || text.includes('ăn mừng')) return 'confetti_burst';
  if (text.includes('mạng') || text.includes('chòm sao') || text.includes('constellation')) {
    return 'constellation_net';
  }
  if (text.includes('lưới') || text.includes('synth') || text.includes('grid')) return 'synth_horizon';
  if (text.includes('hoa sen') || text.includes('lotus')) return 'lotus_bloom';
  if (text.includes('lá thu') || text.includes('autumn')) return 'autumn_leaves';

  const idx = hashString(`${itemId}:${category || ''}`) % VFX_PRESET_LIBRARY.length;
  return VFX_PRESET_LIBRARY[idx];
}

export function presetToFamily(preset: VfxPresetId): VfxFamily {
  if (
    preset === 'celestial_wings' ||
    preset === 'feather_glide' ||
    preset === 'golden_laurel'
  ) {
    return 'wings';
  }
  if (
    preset === 'phoenix_flames' ||
    preset === 'dragon_ember' ||
    preset === 'crimson_eclipse' ||
    preset === 'heartbeat_glow'
  ) {
    return 'flame';
  }
  if (
    preset === 'cyberpunk_glitch' ||
    preset === 'plasma_lightning' ||
    preset === 'neon_rain' ||
    preset === 'holo_scanline' ||
    preset === 'matrix_cascade' ||
    preset === 'laser_grid' ||
    preset === 'arc_reactor' ||
    preset === 'synth_horizon' ||
    preset === 'digital_pulse' ||
    preset === 'thunder_storm'
  ) {
    return 'cyber';
  }
  if (
    preset === 'sakura_petals' ||
    preset === 'firefly_meadow' ||
    preset === 'autumn_leaves' ||
    preset === 'misty_forest' ||
    preset === 'lotus_bloom' ||
    preset === 'bamboo_breeze' ||
    preset === 'emerald_vortex'
  ) {
    return 'nature';
  }
  if (
    preset === 'water_ripples' ||
    preset === 'ocean_caustics' ||
    preset === 'snowfall_drift' ||
    preset === 'frost_crystals' ||
    preset === 'bubble_float'
  ) {
    return 'ocean';
  }
  if (
    preset === 'rainbow_prism' ||
    preset === 'quantum_prism' ||
    preset === 'diamond_facets' ||
    preset === 'holographic_foil' ||
    preset === 'crystal_shimmer' ||
    preset === 'confetti_burst' ||
    preset === 'ribbon_dance'
  ) {
    return 'prism';
  }
  if (preset === 'royal_filigree' || preset === 'velvet_gold' || preset === 'metallic_sheen') {
    return 'royal';
  }
  if (preset === 'arcane_runes' || preset === 'obsidian_aura' || preset === 'magnetic_wave') {
    return 'arcane';
  }
  if (preset === 'vintage_vinyl' || preset === 'lofi_grain' || preset === 'sunset_clouds') {
    return 'lofi';
  }
  return 'cosmic';
}

export interface ProceduralTierAuraProps {
  tier?: number;
  rarity?: Rarity;
  colors: [string, string, string];
  active?: boolean;
  reduceMotion?: boolean;
  graphicsTier?: number;
  circular?: boolean;
  className?: string;
}

/**
 * Distinct Tier 1 -> Tier 7 Siêu Việt (SSS) GPU aura overlay:
 * - Tier 1: Subtle base ambient glow
 * - Tier 2: Floating luminous motes + light sheen sweep
 * - Tier 3: Multi-layer rotating halo + secondary glint ring
 * - Tier 4: Supreme golden radiance + corner diamond sparks
 * - Tier 5 (S): Orbiting celestial dual-ring + rising flame/star beams
 * - Tier 6 (SS): Deep parallax prism halo + vertical cosmic light pillars
 * - Tier 7 (SSS): Full rainbow prismatic singularity + floating crown emblem + triple orbital arcs
 */
export const ProceduralTierAura: React.FC<ProceduralTierAuraProps> = ({
  tier = 1,
  rarity = 'common',
  colors,
  active = true,
  reduceMotion = false,
  graphicsTier = 4,
  circular = false,
  className = '',
}) => {
  const effectiveTier = Math.max(1, Math.min(7, Math.round(tier || 1)));
  const isSupremeRarity = rarity === 'supreme' || rarity === 'limited';
  const animate = active && !reduceMotion && graphicsTier >= 3;
  const [, c1, c2] = colors;

  if (graphicsTier <= 1) return null;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${
        circular ? 'rounded-full' : 'rounded-xl'
      } ${className}`}
    >
      {/* Tier 1+: Soft inner rim glow */}
      <div
        className="absolute inset-0"
        style={{
          boxShadow: `inset 0 0 ${effectiveTier >= 5 ? 24 : effectiveTier >= 3 ? 18 : 10}px ${c1}${
            effectiveTier >= 6 ? '88' : effectiveTier >= 4 ? '66' : effectiveTier === 3 ? '4d' : '30'
          }`,
          borderRadius: 'inherit',
        }}
      />

      {/* Tier 2+: Shimmer sweep & floating motes */}
      {(effectiveTier >= 2 || isSupremeRarity) && (
        <>
          <div
            className={`absolute inset-y-0 -left-1/2 w-1/2 opacity-40 ${
              animate ? 'ml-vfx-sheen-sweep' : 'hidden'
            }`}
            style={{
              background:
                'linear-gradient(110deg, transparent 20%, rgba(255,255,255,0.48) 50%, transparent 80%)',
            }}
          />
          {graphicsTier >= 3 && (
            <>
              <span
                className={`absolute left-[18%] top-[22%] h-1.5 w-1.5 rounded-full ${
                  animate ? 'ml-vfx-float-a' : ''
                }`}
                style={{ backgroundColor: c2, boxShadow: `0 0 8px ${c2}` }}
              />
              <span
                className={`absolute right-[20%] bottom-[24%] h-1.5 w-1.5 rounded-full ${
                  animate ? 'ml-vfx-float-b' : ''
                }`}
                style={{ backgroundColor: '#FFFFFF', boxShadow: `0 0 8px ${c1}` }}
              />
            </>
          )}
        </>
      )}

      {/* Tier 3+: Rotating conic halo */}
      {(effectiveTier >= 3 || isSupremeRarity) && graphicsTier >= 3 && (
        <div
          className={`absolute -inset-2 opacity-35 ${animate ? 'ml-vfx-orbit-slow' : ''}`}
          style={{
            background: `conic-gradient(from 0deg, transparent 0%, ${c1} 22%, transparent 45%, ${c2} 72%, transparent 100%)`,
            filter: 'blur(8px)',
          }}
        />
      )}

      {/* Tier 4+: Golden counter-rotating radiance + corner diamond glints */}
      {effectiveTier >= 4 && graphicsTier >= 3 && (
        <>
          <div
            className={`absolute -inset-3 opacity-45 ${animate ? 'ml-vfx-orbit-rev' : ''}`}
            style={{
              background:
                'conic-gradient(from 180deg, rgba(250,204,21,0.55), rgba(56,189,248,0.45), rgba(236,72,153,0.55), rgba(250,204,21,0.55))',
              filter: 'blur(10px)',
            }}
          />
          <span
            className={`absolute left-2 top-2 text-[10px] text-amber-200 drop-shadow ${
              animate ? 'ml-vfx-spark-twinkle' : ''
            }`}
          >
            ✦
          </span>
          <span
            className={`absolute bottom-2 right-2 text-[10px] text-cyan-200 drop-shadow ${
              animate ? 'ml-vfx-spark-twinkle-delay' : ''
            }`}
          >
            ✦
          </span>
        </>
      )}

      {/* Tier 5 (Huyền Thoại S): Orbiting energy rings & diagonal light beams */}
      {effectiveTier >= 5 && graphicsTier >= 3 && (
        <>
          <div
            className={`absolute inset-1.5 rounded-[inherit] border border-amber-300/45 ${
              animate ? 'ml-vfx-breathe-svg' : ''
            }`}
            style={{ boxShadow: `0 0 14px -2px ${c2}` }}
          />
          <div
            className="absolute inset-x-0 top-0 h-1/2 opacity-35"
            style={{
              background: `radial-gradient(ellipse at 50% 0%, ${c2}99, transparent 72%)`,
            }}
          />
        </>
      )}

      {/* Tier 6 (Thần Thoại SS): Vertical cosmic light pillars + 3D depth parallax ring */}
      {effectiveTier >= 6 && graphicsTier >= 3 && (
        <>
          <div
            className={`absolute inset-y-0 left-1/4 w-8 -skew-x-12 opacity-30 blur-md ${
              animate ? 'ml-vfx-float-a' : ''
            }`}
            style={{
              background: 'linear-gradient(180deg, transparent, #FB7185, #C084FC, transparent)',
            }}
          />
          <div
            className={`absolute inset-y-0 right-1/4 w-8 skew-x-12 opacity-30 blur-md ${
              animate ? 'ml-vfx-float-b' : ''
            }`}
            style={{
              background: 'linear-gradient(180deg, transparent, #38BDF8, #FACC15, transparent)',
            }}
          />
          <svg
            viewBox="0 0 120 120"
            className={`absolute inset-0 h-full w-full opacity-55 ${
              animate ? 'ml-vfx-orbit-svg' : ''
            }`}
            style={{ transformOrigin: 'center' }}
          >
            <ellipse
              cx="60"
              cy="60"
              rx="52"
              ry="18"
              fill="none"
              stroke="#FDE047"
              strokeWidth="1.2"
              strokeDasharray="6 5"
              transform="rotate(-22 60 60)"
            />
          </svg>
        </>
      )}

      {/* Tier 7 (Siêu Việt SSS): Prismatic crown emblem + dual counter-rotating orbital arcs */}
      {effectiveTier >= 7 && (
        <>
          <svg
            viewBox="0 0 120 120"
            className={`absolute inset-0 h-full w-full opacity-70 ${
              animate ? 'ml-vfx-orbit-rev-svg' : ''
            }`}
            style={{ transformOrigin: 'center' }}
          >
            <ellipse
              cx="60"
              cy="60"
              rx="54"
              ry="20"
              fill="none"
              stroke="#38BDF8"
              strokeWidth="1.3"
              strokeDasharray="10 4"
              transform="rotate(24 60 60)"
            />
            <circle cx="110" cy="48" r="2.5" fill="#FACC15" />
            <circle cx="10" cy="72" r="2.5" fill="#EC4899" />
          </svg>
          <span
            className={`absolute left-1/2 top-1.5 -translate-x-1/2 rounded-full bg-gradient-to-r from-amber-300 via-yellow-200 to-cyan-200 px-1.5 py-0.5 text-[9px] font-black tracking-wider text-slate-950 shadow-[0_0_12px_rgba(250,204,21,0.9)] ${
              animate ? 'ml-vfx-float-a' : ''
            }`}
          >
            ♛ SSS
          </span>
        </>
      )}
    </div>
  );
};

export interface ProceduralAvatarFrameRingProps {
  itemId: string;
  name?: string;
  colors: [string, string, string];
  preset?: string | null;
  rarity?: Rarity;
  tier?: number;
  size?: number;
  active?: boolean;
  reduceMotion?: boolean;
  graphicsTier?: number;
}

/**
 * Strict circular 1:1 procedural animated avatar frame ring overlay.
 * Renders wings, planetary orbit, plasma arcs, sakura ring, arcane runes, rainbow prism,
 * phoenix flames, royal crown, frost crystals, or cyberpunk HUD around the circular portrait.
 */
export const ProceduralAvatarFrameRing: React.FC<ProceduralAvatarFrameRingProps> = ({
  itemId,
  name,
  colors,
  preset,
  rarity = 'rare',
  tier = 1,
  size = 92,
  active = true,
  reduceMotion = false,
  graphicsTier = 4,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const resolved = useMemo(
    () => resolveVfxPreset(itemId, 'avatar_frames', name, preset),
    [itemId, name, preset]
  );
  const family = useMemo(() => presetToFamily(resolved), [resolved]);
  const [c0, c1, c2] = colors;
  const animate = active && !reduceMotion && graphicsTier >= 3;
  const isSupreme = rarity === 'supreme' || rarity === 'limited' || tier >= 4;

  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
    >
      <defs>
        <linearGradient id={`fr_grad_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={c1} />
          <stop offset="50%" stopColor={c2} />
          <stop offset="100%" stopColor={isSupreme ? '#FACC15' : c0} />
        </linearGradient>
        <linearGradient id={`fr_prism_${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="33%" stopColor="#C084FC" />
          <stop offset="66%" stopColor="#F472B6" />
          <stop offset="100%" stopColor="#FACC15" />
        </linearGradient>
      </defs>

      {/* Outer Halo Pulse */}
      <circle
        cx="60"
        cy="60"
        r="52"
        fill="none"
        stroke={isSupreme ? `url(#fr_prism_${uid})` : `url(#fr_grad_${uid})`}
        strokeWidth={tier >= 3 ? '3.4' : '2.6'}
        opacity="0.92"
        className={animate ? 'ml-vfx-breathe-svg' : ''}
      />

      {/* Family-Specific Ornate Circular Anatomy */}
      {family === 'wings' && (
        <g className={animate ? 'ml-vfx-wing-svg' : ''} style={{ transformOrigin: '60px 60px' }}>
          <path
            d="M12 64 C2 48, 4 30, 20 22 C16 34, 18 44, 26 52 C18 52, 14 58, 12 64 Z"
            fill={`url(#fr_grad_${uid})`}
            opacity="0.92"
          />
          <path
            d="M108 64 C118 48, 116 30, 100 22 C104 34, 102 44, 94 52 C102 52, 106 58, 108 64 Z"
            fill={`url(#fr_grad_${uid})`}
            opacity="0.92"
          />
          <path
            d="M44 10 L60 2 L76 10 L68 15 L60 11 L52 15 Z"
            fill="#FEF08A"
            opacity="0.95"
          />
        </g>
      )}

      {(family === 'cosmic' || family === 'prism') && (
        <g className={animate ? 'ml-vfx-orbit-svg' : ''} style={{ transformOrigin: '60px 60px' }}>
          <ellipse
            cx="60"
            cy="60"
            rx="56"
            ry="20"
            fill="none"
            stroke={c2}
            strokeWidth="1.4"
            strokeDasharray="6 4"
            opacity="0.72"
            transform="rotate(-24 60 60)"
          />
          <circle cx="110" cy="40" r="4.2" fill="#FEF08A" />
          <circle cx="12" cy="78" r="3" fill={c1} />
          <circle cx="60" cy="6" r="2.6" fill="#FFFFFF" />
        </g>
      )}

      {family === 'cyber' && (
        <g className={animate ? 'ml-vfx-orbit-rev-svg' : ''} style={{ transformOrigin: '60px 60px' }}>
          <circle
            cx="60"
            cy="60"
            r="56"
            fill="none"
            stroke={c2}
            strokeWidth="2"
            strokeDasharray="16 8 4 8"
            opacity="0.9"
          />
          <polyline
            points="16,28 24,22 20,34 30,28"
            fill="none"
            stroke="#67E8F9"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <polyline
            points="104,92 96,98 100,86 90,92"
            fill="none"
            stroke="#F472B6"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </g>
      )}

      {family === 'flame' && (
        <g className={animate ? 'ml-vfx-breathe-svg' : ''} style={{ transformOrigin: '60px 60px' }}>
          <path
            d="M20 88 C6 68, 12 36, 30 18 C24 38, 28 54, 34 66"
            fill="none"
            stroke={c1}
            strokeWidth="3.2"
            strokeLinecap="round"
            opacity="0.88"
          />
          <path
            d="M100 88 C114 68, 108 36, 90 18 C96 38, 92 54, 86 66"
            fill="none"
            stroke={c2}
            strokeWidth="3.2"
            strokeLinecap="round"
            opacity="0.88"
          />
          <path d="M52 10 Q60 0 68 10 Q60 6 52 10 Z" fill="#FEF08A" />
        </g>
      )}

      {family === 'nature' && (
        <g className={animate ? 'ml-vfx-orbit-svg' : ''} style={{ transformOrigin: '60px 60px' }}>
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <ellipse
              key={deg}
              cx="60"
              cy="8"
              rx="6"
              ry="3.2"
              fill={deg % 120 === 0 ? c2 : c1}
              opacity="0.92"
              transform={`rotate(${deg} 60 60)`}
            />
          ))}
        </g>
      )}

      {(family === 'ocean' || family === 'lofi') && (
        <g className={animate ? 'ml-vfx-orbit-svg' : ''} style={{ transformOrigin: '60px 60px' }}>
          <circle
            cx="60"
            cy="60"
            r="56"
            fill="none"
            stroke={c2}
            strokeWidth="1.6"
            strokeDasharray="10 6"
            opacity="0.8"
          />
          <circle cx="60" cy="5" r="3.4" fill="#E0F2FE" />
          <circle cx="115" cy="60" r="2.6" fill={c1} />
          <circle cx="60" cy="115" r="3.4" fill={c2} />
        </g>
      )}

      {(family === 'royal' || family === 'arcane') && (
        <g>
          <polygon
            points="60,2 65,12 55,12"
            fill="#FDE047"
            opacity="0.95"
          />
          <polygon
            points="60,118 65,108 55,108"
            fill={c2}
            opacity="0.9"
          />
          <circle
            cx="60"
            cy="60"
            r="56"
            fill="none"
            stroke={c2}
            strokeWidth="1.5"
            strokeDasharray="3 5"
            className={animate ? 'ml-vfx-orbit-svg' : ''}
            style={{ transformOrigin: '60px 60px' }}
          />
        </g>
      )}

      {/* Tier 4-7 Supreme / Mythic / SSS Crown Sparkles */}
      {isSupreme && (
        <g className={animate ? 'ml-vfx-orbit-rev-svg' : ''} style={{ transformOrigin: '60px 60px' }}>
          <circle cx="22" cy="22" r="2.8" fill="#FEF08A" />
          <circle cx="98" cy="22" r="2.8" fill="#67E8F9" />
          <circle cx="98" cy="98" r="2.8" fill="#F472B6" />
          <circle cx="22" cy="98" r="2.8" fill="#FFFFFF" />
          {tier >= 5 && (
            <circle
              cx="60"
              cy="60"
              r="58"
              fill="none"
              stroke={tier >= 7 ? `url(#fr_prism_${uid})` : '#FACC15'}
              strokeWidth={tier >= 6 ? '2.2' : '1.4'}
              strokeDasharray={tier >= 7 ? '12 4 3 4' : '8 6'}
              opacity="0.92"
            />
          )}
        </g>
      )}
      {tier >= 7 && (
        <path
          d="M44 9 L51 1 L60 7 L69 1 L76 9 L72 15 L48 15 Z"
          fill="#FACC15"
          stroke="#FFFFFF"
          strokeWidth="0.8"
          className={animate ? 'ml-vfx-float-a' : ''}
        />
      )}
    </svg>
  );
};

export interface ProceduralVfxBackdropProps {
  itemId: string;
  name?: string;
  category?: string;
  colors: [string, string, string];
  preset?: string | null;
  rarity?: Rarity;
  tier?: number;
  active?: boolean;
  reduceMotion?: boolean;
  graphicsTier?: number;
  className?: string;
}

/**
 * Multi-layer animated procedural backdrop for Banners, Backgrounds, Animated Themes,
 * Combos, and UI Effects. Uses GPU-only CSS animations & vector geometry.
 */
export const ProceduralVfxBackdrop: React.FC<ProceduralVfxBackdropProps> = ({
  itemId,
  name,
  category = 'backgrounds',
  colors,
  preset,
  rarity = 'rare',
  tier = 1,
  active = true,
  reduceMotion = false,
  graphicsTier = 4,
  className = '',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const resolved = useMemo(
    () => resolveVfxPreset(itemId, category, name, preset),
    [itemId, category, name, preset]
  );
  const family = useMemo(() => presetToFamily(resolved), [resolved]);
  const [c0, c1, c2] = colors;
  const animate = active && !reduceMotion && graphicsTier >= 3;

  return (
    <div
      className={`relative h-full w-full overflow-hidden ${className}`}
      style={{
        background: `radial-gradient(circle at 22% 24%, ${c1}55, transparent 62%), linear-gradient(135deg, ${c0} 0%, #090d1a 56%, ${c2}44 100%)`,
      }}
    >
      <svg
        viewBox="0 0 280 120"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <defs>
          <linearGradient id={`vfx_g_${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={c1} stopOpacity="0.85" />
            <stop offset="100%" stopColor={c2} stopOpacity="0.2" />
          </linearGradient>
          <radialGradient id={`vfx_r_${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={c2} stopOpacity="0.9" />
            <stop offset="55%" stopColor={c1} stopOpacity="0.35" />
            <stop offset="100%" stopColor={c0} stopOpacity="0" />
          </radialGradient>
        </defs>

        {family === 'cosmic' && (
          <>
            <ellipse
              cx="140"
              cy="60"
              rx="108"
              ry="38"
              fill={`url(#vfx_r_${uid})`}
              className={animate ? 'ml-vfx-aurora-svg' : ''}
            />
            <path
              d="M-10 78 C60 22, 130 98, 210 30 C244 4, 266 36, 290 18"
              fill="none"
              stroke={`url(#vfx_g_${uid})`}
              strokeWidth="12"
              strokeLinecap="round"
              opacity="0.68"
              className={animate ? 'ml-vfx-aurora-svg' : ''}
            />
            <line
              x1="44"
              y1="20"
              x2="96"
              y2="46"
              stroke="#FFFFFF"
              strokeWidth="1.6"
              strokeLinecap="round"
              opacity="0.8"
              className={animate ? 'ml-vfx-shooting-svg' : ''}
            />
            {[
              [28, 24, 1.5],
              [78, 18, 1.2],
              [142, 22, 1.8],
              [212, 16, 1.4],
              [248, 38, 1.3],
              [54, 88, 1.2],
              [184, 94, 1.5],
            ].map(([cx, cy, r], i) => (
              <circle
                key={i}
                cx={cx}
                cy={cy}
                r={r}
                fill="#FFFFFF"
                opacity="0.85"
                className={animate && i % 2 === 0 ? 'ml-vfx-spark-twinkle' : ''}
              />
            ))}
          </>
        )}

        {family === 'cyber' && (
          <>
            <circle cx="140" cy="48" r="28" fill={c1} opacity="0.72" />
            <g stroke={c2} strokeWidth="1" opacity="0.65">
              <line x1="0" y1="74" x2="280" y2="74" />
              <line x1="0" y1="88" x2="280" y2="88" />
              <line x1="0" y1="106" x2="280" y2="106" />
              <line x1="140" y1="74" x2="140" y2="120" />
              <line x1="100" y1="74" x2="42" y2="120" />
              <line x1="180" y1="74" x2="238" y2="120" />
            </g>
            <polyline
              points="28,16 42,36 32,38 48,62"
              fill="none"
              stroke="#67E8F9"
              strokeWidth="1.8"
              className={animate ? 'ml-vfx-lightning-svg' : ''}
            />
            <polyline
              points="242,14 228,36 238,38 220,64"
              fill="none"
              stroke="#F472B6"
              strokeWidth="1.8"
              className={animate ? 'ml-vfx-lightning-svg' : ''}
            />
          </>
        )}

        {family === 'flame' && (
          <>
            <ellipse cx="140" cy="96" rx="126" ry="54" fill={`url(#vfx_r_${uid})`} />
            <path
              d="M140 108 C114 78, 76 62, 34 42 C72 46, 102 56, 130 78 C124 46, 130 24, 140 10 C150 24, 156 46, 150 78 C178 56, 208 46, 246 42 C204 62, 166 78, 140 108 Z"
              fill={c1}
              opacity="0.72"
              className={animate ? 'ml-vfx-breathe-svg' : ''}
            />
            <circle cx="72" cy="28" r="2.6" fill="#FDE047" className={animate ? 'ml-vfx-float-a' : ''} />
            <circle cx="206" cy="26" r="2.2" fill="#FB923C" className={animate ? 'ml-vfx-float-b' : ''} />
            <circle cx="152" cy="20" r="1.8" fill="#FFFFFF" className={animate ? 'ml-vfx-float-a' : ''} />
          </>
        )}

        {family === 'nature' && (
          <>
            <path d="M-10 18 Q84 44 176 20 T290 30" fill="none" stroke="#FFFFFF" strokeWidth="2" opacity="0.28" />
            {[
              [48, 32, -24],
              [104, 52, 22],
              [164, 28, -14],
              [216, 62, 34],
              [78, 86, -32],
              [188, 90, 16],
            ].map(([x, y, rot], idx) => (
              <ellipse
                key={idx}
                cx={x}
                cy={y}
                rx="8"
                ry="4"
                fill={idx % 2 === 0 ? c2 : '#FFF5F7'}
                opacity="0.88"
                transform={`rotate(${rot} ${x} ${y})`}
                className={animate ? (idx % 2 === 0 ? 'ml-vfx-float-a' : 'ml-vfx-float-b') : ''}
              />
            ))}
          </>
        )}

        {family === 'ocean' && (
          <>
            <path
              d="M0 64 Q45 46 90 64 T180 64 T280 64 L280 120 L0 120 Z"
              fill={c1}
              opacity="0.42"
              className={animate ? 'ml-vfx-aurora-svg' : ''}
            />
            <path
              d="M0 80 Q52 62 104 80 T208 80 T280 80 L280 120 L0 120 Z"
              fill={c2}
              opacity="0.28"
            />
            <circle cx="66" cy="34" r="7" fill="none" stroke="#FFFFFF" strokeWidth="1.2" opacity="0.55" />
            <circle cx="208" cy="28" r="10" fill="none" stroke="#FFFFFF" strokeWidth="1.2" opacity="0.45" />
            <circle cx="144" cy="46" r="4" fill="#E0F2FE" opacity="0.7" />
          </>
        )}

        {family === 'prism' && (
          <>
            <polygon points="140,14 180,92 100,92" fill={c1} fillOpacity="0.24" stroke="#FFFFFF" strokeWidth="1.6" />
            <polygon points="158,48 280,18 280,44 162,58" fill="#38BDF8" opacity="0.48" />
            <polygon points="162,56 280,46 280,72 162,64" fill="#FDE047" opacity="0.38" />
            <polygon points="162,64 280,74 280,100 156,72" fill="#EC4899" opacity="0.48" />
            <line x1="0" y1="68" x2="122" y2="54" stroke="#FFFFFF" strokeWidth="2.2" opacity="0.82" />
          </>
        )}

        {(family === 'royal' || family === 'arcane' || family === 'wings' || family === 'lofi') && (
          <>
            <rect x="12" y="12" width="256" height="96" rx="12" fill="none" stroke="#FFFFFF" strokeWidth="1" opacity="0.32" />
            <circle
              cx="140"
              cy="60"
              r="38"
              fill="none"
              stroke={c2}
              strokeWidth="1.6"
              strokeDasharray="6 4"
              opacity="0.75"
              className={animate ? 'ml-vfx-orbit-svg' : ''}
              style={{ transformOrigin: '140px 60px' }}
            />
            <circle cx="140" cy="60" r="20" fill={`url(#vfx_r_${uid})`} />
            <polygon points="140,38 148,60 140,82 132,60" fill="#FEF08A" opacity="0.82" />
          </>
        )}
      </svg>

      <ProceduralTierAura
        tier={tier}
        rarity={rarity}
        colors={colors}
        active={active}
        reduceMotion={reduceMotion}
        graphicsTier={graphicsTier}
      />
    </div>
  );
};

export default ProceduralVfxBackdrop;
