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
import { V9_AVATARS_CATALOG } from '@/catalog/v9CuratedCatalog';
import type { V9AvatarCatalogSpec } from '@/types/v9';
import { useEconomy } from '@/contexts/EconomyContext';
import { buildCloudinarySrcSet, optimizeCloudinaryUrl } from '@/lib/cloudinary';
import { getWasmSync, isWasmMainReady } from '@/lib/wasmRuntime';
import { resolveTierVisualSpec } from './tierEvolutionEngine';
import './effects.css';

const V9_AVATAR_BY_ID = new Map<string, V9AvatarCatalogSpec>(
  V9_AVATARS_CATALOG.map((spec) => [spec.id.toLowerCase(), spec]),
);

const LEGACY_AVATAR_ALIASES: Readonly<Record<string, string>> = {
  avatar_hoc_gia_lam: 'avatar_hoc_gia_lam_ngoc',
  avatar_hinh_hoc_tinh_te: 'avatar_pha_le_toi_gian',
  avatar_linh_vat_cu_meo: 'avatar_cu_meo_tri_thuc',
  avatar_linh_vat_meo_may: 'avatar_meo_tra_sua_chibi',
  avatar_hoc_gia_van_hoc: 'avatar_mac_khach_thu_phap',
  avatar_chibi_hoa_dao: 'avatar_nu_sinh_anh_dao',
  avatar_linh_vat_cao_xanh: 'avatar_cao_tuyet_bac_cuc',
  avatar_phi_hanh_gia_tap_su: 'avatar_phi_hanh_gia_tre',
  avatar_phi_hanh_gia_ngan_ha: 'avatar_phi_hanh_gia_tre',
  avatar_hinh_hoc_ngan_ha: 'avatar_nu_chien_binh_toan',
  avatar_neon_cuc_quang: 'avatar_su_gia_cuc_quang',
  avatar_long_vuong_hoang_kim: 'avatar_hac_long_chi_ton_sss',
};

function resolveV9AvatarSpec(avatarId?: string | null): V9AvatarCatalogSpec | undefined {
  if (!avatarId) return undefined;
  const key = avatarId.trim().toLowerCase();
  if (!key) return undefined;
  return V9_AVATAR_BY_ID.get(key) ?? V9_AVATAR_BY_ID.get(LEGACY_AVATAR_ALIASES[key] ?? '');
}

/**
 * 24 Bespoke High-Craft SVG Avatars across 8 distinct art styles
 * (Scholar, Chibi, Minimal, Mascot, Ancient, Astronomy, Cyberpunk, Royal).
 * Eliminates duplicate generic blue circles completely and renders synchronously on Frame 1.
 */
const BespokeV9AvatarSvg: React.FC<{
  spec: V9AvatarCatalogSpec;
  size: number;
  uid: string;
}> = ({ spec, size, uid }) => {
  const [c0, c1, c2] = spec.colors;
  const acc = spec.accent;
  const gBg = `v9av_bg_${uid}`;
  const gGlow = `v9av_gl_${uid}`;

  const renderArtwork = () => {
    switch (spec.archetype) {
      case 'scholar_glasses':
        return (
          <g>
            {/* Warm reading lamp aura & open book */}
            <circle cx="78" cy="24" r="16" fill={acc} fillOpacity="0.22" />
            <path d="M24 88 C28 66 39 60 50 60 C61 60 72 66 76 88 Z" fill="#1E3A8A" />
            <path d="M44 60 L50 72 L56 60 Z" fill="#F8FAFC" />
            <circle cx="50" cy="40" r="16" fill="#FDE68A" />
            <path d="M33 38 C34 22 66 22 67 38 C60 31 40 31 33 38 Z" fill="#1E293B" />
            {/* Round scholar glasses */}
            <circle cx="43.5" cy="42" r="5.4" fill="#FFFFFF" fillOpacity="0.22" stroke="#0F172A" strokeWidth="1.9" />
            <circle cx="56.5" cy="42" r="5.4" fill="#FFFFFF" fillOpacity="0.22" stroke="#0F172A" strokeWidth="1.9" />
            <line x1="48.9" y1="42" x2="51.1" y2="42" stroke="#0F172A" strokeWidth="1.7" />
            <circle cx="43.5" cy="42" r="1.7" fill="#0F172A" />
            <circle cx="56.5" cy="42" r="1.7" fill="#0F172A" />
            <path d="M46 49 Q50 52 54 49" fill="none" stroke="#92400E" strokeWidth="1.6" strokeLinecap="round" />
            {/* Open notebook corner */}
            <path d="M28 76 L50 82 L72 76 L72 88 L50 93 L28 88 Z" fill="#FEF3C7" stroke={acc} strokeWidth="1.1" />
          </g>
        );
      case 'chibi_headband':
        return (
          <g>
            <path d="M25 88 C30 68 39 62 50 62 C61 62 70 68 75 88 Z" fill={c1} />
            <circle cx="50" cy="42" r="18" fill="#FFE4E6" />
            <path d="M30 39 C33 21 67 21 70 39 C62 32 38 32 30 39 Z" fill="#312E81" />
            {/* Determination headband */}
            <rect x="31" y="29" width="38" height="6" rx="3" fill={c1} stroke="#FFFFFF" strokeWidth="1" />
            <polygon points="50,27 52,32 57,32 53,35 54,40 50,37 46,40 47,35 43,32 48,32" fill={acc} transform="scale(0.65) translate(27 17)" />
            {/* Sparkling star eyes */}
            <circle cx="42" cy="44" r="3.4" fill="#1E1B4B" />
            <circle cx="58" cy="44" r="3.4" fill="#1E1B4B" />
            <circle cx="41" cy="42.8" r="1.3" fill={acc} />
            <circle cx="57" cy="42.8" r="1.3" fill={acc} />
            <ellipse cx="36" cy="49" rx="3.4" ry="1.8" fill="#FB7185" fillOpacity="0.6" />
            <ellipse cx="64" cy="49" rx="3.4" ry="1.8" fill="#FB7185" fillOpacity="0.6" />
            <path d="M45 50 Q50 55 55 50" fill="none" stroke="#9F1239" strokeWidth="1.9" strokeLinecap="round" />
          </g>
        );
      case 'minimal_prism':
        return (
          <g>
            <polygon points="50,12 84,32 84,68 50,88 16,68 16,32" fill={c1} fillOpacity="0.28" stroke={c2} strokeWidth="2.2" />
            <polygon points="50,16 78,50 50,84 22,50" fill={c2} fillOpacity="0.22" stroke="#FFFFFF" strokeWidth="1.6" />
            <polygon points="50,22 72,62 28,62" fill={acc} fillOpacity="0.72" stroke="#FFFFFF" strokeWidth="1.5" />
            <circle cx="50" cy="48" r="8" fill="#FFFFFF" fillOpacity="0.92" />
            <circle cx="50" cy="48" r="3.6" fill={c0} />
          </g>
        );
      case 'owl_scholar':
        return (
          <g>
            {/* Graduation mortarboard */}
            <polygon points="50,11 76,20 50,29 24,20" fill="#0F172A" stroke={acc} strokeWidth="1.3" />
            <line x1="72" y1="21" x2="76" y2="33" stroke={acc} strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="76" cy="34" r="2.2" fill={acc} />
            <ellipse cx="50" cy="58" rx="25" ry="26" fill={c1} stroke={c2} strokeWidth="1.8" />
            <ellipse cx="50" cy="68" rx="15" ry="13" fill={c2} fillOpacity="0.85" />
            <circle cx="40" cy="50" r="8.5" fill="#FFFFFF" stroke={acc} strokeWidth="1.8" />
            <circle cx="60" cy="50" r="8.5" fill="#FFFFFF" stroke={acc} strokeWidth="1.8" />
            <circle cx="40" cy="50" r="3.6" fill="#0F172A" />
            <circle cx="60" cy="50" r="3.6" fill="#0F172A" />
            <polygon points="50,55 55,61 50,65 45,61" fill={acc} />
          </g>
        );
      case 'cat_reader':
        return (
          <g>
            <polygon points="28,44 30,22 46,34" fill={c1} stroke={c2} strokeWidth="1.4" />
            <polygon points="72,44 70,22 54,34" fill={c1} stroke={c2} strokeWidth="1.4" />
            <ellipse cx="50" cy="54" rx="25" ry="22" fill={c2} stroke={c1} strokeWidth="2" />
            <circle cx="41" cy="50" r="3.2" fill="#292524" />
            <circle cx="59" cy="50" r="3.2" fill="#292524" />
            <polygon points="48,55 52,55 50,58" fill={acc} />
            <path d="M45 60 Q48 63 50 60 Q52 63 55 60" fill="none" stroke="#292524" strokeWidth="1.6" strokeLinecap="round" />
            {/* Formula book */}
            <rect x="26" y="68" width="48" height="20" rx="5" fill={c0} stroke={acc} strokeWidth="1.6" />
            <line x1="50" y1="68" x2="50" y2="88" stroke={acc} strokeWidth="1.4" />
            <line x1="32" y1="76" x2="44" y2="76" stroke={c2} strokeWidth="1.8" strokeLinecap="round" />
            <line x1="56" y1="76" x2="68" y2="76" stroke={c2} strokeWidth="1.8" strokeLinecap="round" />
          </g>
        );
      case 'ancient_calligrapher':
        return (
          <g>
            {/* Bamboo leaves & red seal stamp */}
            <path d="M16 74 Q24 44 20 18" fill="none" stroke="#4ADE80" strokeOpacity="0.65" strokeWidth="2.4" />
            <ellipse cx="26" cy="30" rx="7" ry="2.6" fill="#4ADE80" fillOpacity="0.7" transform="rotate(-24 26 30)" />
            <rect x="74" y="18" width="12" height="12" rx="2" fill={acc} />
            <path d="M24 90 C28 65 40 58 50 58 C60 58 72 65 76 90 Z" fill="#F5F5F4" stroke="#57534E" strokeWidth="1.6" />
            <path d="M40 59 L50 76 L60 59" fill="none" stroke={acc} strokeWidth="2.4" />
            <circle cx="50" cy="40" r="15" fill="#FDE68A" />
            <path d="M35 37 C37 22 63 22 65 37 L63 28 L50 22 L37 28 Z" fill="#1C1917" />
            <circle cx="50" cy="20" r="5" fill="#1C1917" stroke={acc} strokeWidth="1.2" />
            <circle cx="44" cy="42" r="1.8" fill="#1C1917" />
            <circle cx="56" cy="42" r="1.8" fill="#1C1917" />
          </g>
        );
      case 'sakura_student':
        return (
          <g>
            <path d="M24 90 C29 66 39 60 50 60 C61 60 71 66 76 90 Z" fill="#831843" />
            <path d="M38 61 L50 74 L62 61 Z" fill="#FFF1F2" />
            <circle cx="50" cy="42" r="16.5" fill="#FFE4E6" />
            <path d="M31 44 C31 20 69 20 69 44 C64 31 36 31 31 44 Z" fill="#500724" />
            {/* Sakura hairpin */}
            <circle cx="64" cy="30" r="4.5" fill={acc} stroke="#FFFFFF" strokeWidth="1" />
            <circle cx="64" cy="30" r="1.6" fill="#FDE047" />
            <circle cx="43.5" cy="44" r="2.4" fill="#500724" />
            <circle cx="56.5" cy="44" r="2.4" fill="#500724" />
            <path d="M46 51 Q50 54 54 51" fill="none" stroke="#DB2777" strokeWidth="1.7" strokeLinecap="round" />
          </g>
        );
      case 'arctic_fox_mascot':
        return (
          <g>
            <polygon points="28,46 26,18 46,35" fill="#F8FAFC" stroke={acc} strokeWidth="1.4" />
            <polygon points="72,46 74,18 54,35" fill="#F8FAFC" stroke={acc} strokeWidth="1.4" />
            <polygon points="31,40 30,24 42,35" fill={acc} fillOpacity="0.6" />
            <polygon points="69,40 70,24 58,35" fill={acc} fillOpacity="0.6" />
            <ellipse cx="50" cy="56" rx="25" ry="22" fill="#F8FAFC" stroke={c1} strokeWidth="1.8" />
            <path d="M30 72 Q50 82 70 72" fill="none" stroke={c1} strokeWidth="7" strokeLinecap="round" />
            <circle cx="41" cy="53" r="3" fill="#082F49" />
            <circle cx="59" cy="53" r="3" fill="#082F49" />
            <polygon points="48,59 52,59 50,62.5" fill="#082F49" />
          </g>
        );
      case 'alchemist_lab':
        return (
          <g>
            {/* Glowing emerald flask */}
            <path d="M68 62 L74 62 L74 70 L82 84 C83 86 81 88 79 88 L63 88 C61 88 59 86 60 84 L68 70 Z" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.4" />
            <circle cx="71" cy="79" r="2.2" fill={acc} />
            <path d="M22 90 C26 66 36 60 48 60 C58 60 66 66 70 90 Z" fill="#F8FAFC" stroke={c1} strokeWidth="1.5" />
            <circle cx="48" cy="40" r="15.5" fill="#FDE68A" />
            {/* Safety goggles */}
            <rect x="33" y="34" width="30" height="11" rx="5.5" fill={c1} fillOpacity="0.4" stroke="#FFFFFF" strokeWidth="1.8" />
            <circle cx="42" cy="39.5" r="2.2" fill="#064E3B" />
            <circle cx="54" cy="39.5" r="2.2" fill="#064E3B" />
            <path d="M44 48 Q48 51 52 48" fill="none" stroke="#065F46" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        );
      case 'astro_helmet':
        return (
          <g>
            <path d="M22 90 C26 68 38 62 50 62 C62 62 74 68 78 90 Z" fill="#E2E8F0" stroke={c1} strokeWidth="1.8" />
            <rect x="40" y="72" width="20" height="10" rx="3" fill={c0} stroke={acc} strokeWidth="1.2" />
            {/* Space Helmet */}
            <circle cx="50" cy="43" r="22" fill="#F8FAFC" stroke={c1} strokeWidth="2.4" />
            <ellipse cx="50" cy="44" rx="16.5" ry="13.5" fill="#0F172A" stroke={acc} strokeWidth="1.5" />
            {/* Reflected starfield */}
            <circle cx="43" cy="39" r="2" fill="#38BDF8" />
            <circle cx="56" cy="42" r="1.4" fill={acc} />
            <path d="M39 49 Q50 42 61 48" fill="none" stroke="#38BDF8" strokeOpacity="0.65" strokeWidth="1.5" />
          </g>
        );
      case 'cyber_visor':
        return (
          <g>
            <path d="M22 90 L30 62 L70 62 L78 90 Z" fill="#0F172A" stroke={c1} strokeWidth="1.8" />
            <path d="M38 62 L50 76 L62 62" fill="none" stroke={acc} strokeWidth="2" />
            <circle cx="50" cy="42" r="16" fill="#CBD5E1" />
            {/* Neon Headset */}
            <path d="M30 44 A20 20 0 0 1 70 44" fill="none" stroke={acc} strokeWidth="3.2" />
            <rect x="27" y="39" width="6" height="12" rx="3" fill={c1} />
            <rect x="67" y="39" width="6" height="12" rx="3" fill={c1} />
            {/* HUD Optical Visor */}
            <polygon points="34,38 66,38 62,48 38,48" fill="#06B6D4" fillOpacity="0.85" stroke="#FFFFFF" strokeWidth="1.3" />
            <line x1="39" y1="43" x2="61" y2="43" stroke="#FFFFFF" strokeWidth="1.4" strokeDasharray="4 3" />
          </g>
        );
      case 'astronomer_mage':
        return (
          <g>
            <ellipse cx="50" cy="48" rx="38" ry="12" fill="none" stroke={acc} strokeWidth="1.6" transform="rotate(-20 50 48)" />
            <path d="M22 90 C26 66 38 60 50 60 C62 60 74 66 78 90 Z" fill="#312E81" stroke={acc} strokeWidth="1.4" />
            {/* Pointed star hat */}
            <polygon points="50,10 68,34 32,34" fill="#1E1B4B" stroke={acc} strokeWidth="1.4" />
            <ellipse cx="50" cy="34" rx="24" ry="5" fill="#312E81" stroke={acc} strokeWidth="1.3" />
            <circle cx="50" cy="47" r="13.5" fill="#FEF3C7" />
            <circle cx="45" cy="47" r="1.9" fill="#1E1B4B" />
            <circle cx="55" cy="47" r="1.9" fill="#1E1B4B" />
            <circle cx="50" cy="22" r="2.2" fill={acc} />
          </g>
        );
      case 'jade_dragon_cub':
        return (
          <g>
            <path d="M36 32 L28 16 M64 32 L72 16" stroke={acc} strokeWidth="3" strokeLinecap="round" />
            <ellipse cx="50" cy="56" rx="25" ry="23" fill={c1} stroke={c2} strokeWidth="2" />
            <ellipse cx="50" cy="65" rx="14" ry="11" fill={c2} fillOpacity="0.82" />
            <circle cx="41" cy="50" r="3.4" fill="#022C22" />
            <circle cx="59" cy="50" r="3.4" fill="#022C22" />
            <circle cx="40" cy="49" r="1.2" fill="#FFFFFF" />
            <circle cx="58" cy="49" r="1.2" fill="#FFFFFF" />
            {/* Wisdom pearl */}
            <circle cx="50" cy="24" r="5" fill={acc} stroke="#FFFFFF" strokeWidth="1.2" />
          </g>
        );
      case 'jade_swordsman':
        return (
          <g>
            {/* Crescent moon behind */}
            <circle cx="72" cy="28" r="11" fill={c2} fillOpacity="0.55" />
            <circle cx="76" cy="25" r="9.5" fill={c0} />
            <path d="M24 90 C30 64 40 58 50 58 C60 58 70 64 76 90 Z" fill="#F8FAFC" stroke={c1} strokeWidth="1.8" />
            {/* Bamboo silk hat */}
            <polygon points="50,14 82,34 18,34" fill="#F8FAFC" stroke={c1} strokeWidth="1.6" />
            <circle cx="50" cy="46" r="13.5" fill="#FDE68A" />
            <line x1="42" y1="45" x2="47" y2="45" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />
            <line x1="53" y1="45" x2="58" y2="45" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />
          </g>
        );
      case 'geometry_valkyrie':
        return (
          <g>
            <polygon points="50,10 78,26 78,66 50,86 22,66 22,26" fill="none" stroke={acc} strokeWidth="1.4" strokeDasharray="5 3" />
            <path d="M24 90 L35 60 L65 60 L76 90 Z" fill={c1} />
            <polygon points="50,24 66,42 50,60 34,42" fill="#F3E8FF" stroke={acc} strokeWidth="1.6" />
            <polygon points="38,28 45,16 50,24 55,16 62,28" fill={acc} />
            <circle cx="44" cy="42" r="2.2" fill="#311042" />
            <circle cx="56" cy="42" r="2.2" fill="#311042" />
          </g>
        );
      case 'ocean_captain':
        return (
          <g>
            <path d="M22 90 C26 66 38 60 50 60 C62 60 74 66 78 90 Z" fill="#0C4A6E" stroke={acc} strokeWidth="1.6" />
            <circle cx="50" cy="44" r="15.5" fill="#FDE68A" />
            {/* Captain Hat */}
            <path d="M30 33 L36 18 L64 18 L70 33 Z" fill="#082F49" stroke={acc} strokeWidth="1.5" />
            <rect x="28" y="31" width="44" height="5" rx="2.5" fill={acc} />
            <circle cx="50" cy="25" r="3" fill={acc} />
            <circle cx="44" cy="44" r="2" fill="#082F49" />
            <circle cx="56" cy="44" r="2" fill="#082F49" />
            <path d="M45 51 Q50 54 55 51" fill="none" stroke="#082F49" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        );
      case 'cyber_samurai':
        return (
          <g>
            {/* Energy katana slash */}
            <line x1="14" y1="80" x2="86" y2="20" stroke={c2} strokeWidth="3.2" strokeLinecap="round" opacity="0.7" />
            <path d="M22 90 L32 60 L68 60 L78 90 Z" fill="#18181B" stroke={c1} strokeWidth="2" />
            {/* Oni / Samurai Kabuto */}
            <path d="M26 40 L34 18 L50 28 L66 18 L74 40 Z" fill="#0B0414" stroke={c1} strokeWidth="1.8" />
            <path d="M40 24 L50 10 L60 24" fill="none" stroke={acc} strokeWidth="2.4" strokeLinecap="round" />
            <polygon points="34,40 66,40 60,58 40,58" fill="#1E1B4B" stroke={c2} strokeWidth="1.5" />
            <line x1="38" y1="46" x2="48" y2="48" stroke={c1} strokeWidth="2.8" strokeLinecap="round" />
            <line x1="62" y1="46" x2="52" y2="48" stroke={c1} strokeWidth="2.8" strokeLinecap="round" />
          </g>
        );
      case 'royal_grand_scholar':
        return (
          <g>
            <path d="M20 90 C26 64 38 58 50 58 C62 58 74 64 80 90 Z" fill="#7F1D1D" stroke={acc} strokeWidth="2" />
            <circle cx="50" cy="74" r="6" fill={acc} stroke="#FFFFFF" strokeWidth="1.2" />
            <circle cx="50" cy="43" r="15.5" fill="#FEF3C7" />
            {/* Royal Gold Crown */}
            <path d="M32 31 L37 16 L45 24 L50 13 L55 24 L63 16 L68 31 Z" fill={acc} stroke="#FFFFFF" strokeWidth="1" />
            <circle cx="44" cy="43" r="2.1" fill="#3B0714" />
            <circle cx="56" cy="43" r="2.1" fill="#3B0714" />
            <path d="M45 50 Q50 53 55 50" fill="none" stroke="#7F1D1D" strokeWidth="1.7" strokeLinecap="round" />
          </g>
        );
      case 'aurora_herald':
        return (
          <g>
            <path d="M10 38 Q36 12 64 30 T92 22" fill="none" stroke={acc} strokeWidth="8" strokeLinecap="round" opacity="0.45" />
            <path d="M24 90 C28 65 39 59 50 59 C61 59 72 65 76 90 Z" fill="#0F766E" stroke={acc} strokeWidth="1.5" />
            <circle cx="50" cy="42" r="16" fill="#F8FAFC" />
            <path d="M32 46 C32 20 68 20 68 46 C62 32 38 32 32 46 Z" fill="#CBD5E1" stroke={c2} strokeWidth="1.2" />
            <circle cx="44" cy="44" r="2.2" fill="#042F2E" />
            <circle cx="56" cy="44" r="2.2" fill="#042F2E" />
            <circle cx="50" cy="24" r="2.6" fill={acc} />
          </g>
        );
      case 'celestial_kitsune':
        return (
          <g>
            {/* Fox mask with golden markings */}
            <polygon points="28,42 26,14 47,30" fill="#FFFBEB" stroke={c2} strokeWidth="1.8" />
            <polygon points="72,42 74,14 53,30" fill="#FFFBEB" stroke={c2} strokeWidth="1.8" />
            <path d="M26 42 C26 28 74 28 74 42 C74 62 62 78 50 84 C38 78 26 62 26 42 Z" fill="#FFFBEB" stroke={c2} strokeWidth="2" />
            <path d="M34 48 L45 52 M66 48 L55 52" stroke={c1} strokeWidth="3" strokeLinecap="round" />
            <path d="M36 58 Q50 66 64 58" fill="none" stroke={acc} strokeWidth="2.2" strokeLinecap="round" />
            <polygon points="50,32 54,40 50,45 46,40" fill={c1} />
          </g>
        );
      case 'phoenix_sovereign':
        return (
          <g>
            <path d="M12 66 C10 38 26 22 44 36 L34 62 Z" fill={c1} stroke={acc} strokeWidth="1.3" />
            <path d="M88 66 C90 38 74 22 56 36 L66 62 Z" fill={c1} stroke={acc} strokeWidth="1.3" />
            <circle cx="50" cy="48" r="18" fill={c1} stroke={acc} strokeWidth="2.2" />
            <path d="M50 14 L56 34 L50 28 L44 34 Z" fill={acc} />
            <circle cx="43" cy="47" r="2.6" fill="#FEF08A" />
            <circle cx="57" cy="47" r="2.6" fill="#FEF08A" />
            <polygon points="50,51 54,58 50,62 46,58" fill={acc} />
          </g>
        );
      case 'quantum_architect':
        return (
          <g>
            <ellipse cx="50" cy="50" rx="36" ry="13" fill="none" stroke={c2} strokeWidth="1.8" transform="rotate(32 50 50)" />
            <ellipse cx="50" cy="50" rx="36" ry="13" fill="none" stroke={acc} strokeWidth="1.8" transform="rotate(-32 50 50)" />
            <polygon points="50,18 72,38 64,72 36,72 28,38" fill={c1} fillOpacity="0.88" stroke="#FFFFFF" strokeWidth="1.8" />
            <circle cx="50" cy="46" r="9" fill="#FFFFFF" />
            <circle cx="50" cy="46" r="4.5" fill={c2} />
          </g>
        );
      case 'obsidian_dragon_emperor':
        return (
          <g>
            {/* Golden Horns & Obsidian Crest */}
            <path d="M32 34 C22 22 20 14 26 10 M68 34 C78 22 80 14 74 10" fill="none" stroke={c1} strokeWidth="3.6" strokeLinecap="round" />
            <path d="M22 90 L32 60 L68 60 L78 90 Z" fill="#18181B" stroke={c1} strokeWidth="2.2" />
            <polygon points="50,20 72,42 64,68 36,68 28,42" fill="#09090B" stroke={c1} strokeWidth="2.2" />
            <path d="M37 45 L46 49 M63 45 L54 49" stroke={acc} strokeWidth="3.2" strokeLinecap="round" />
            <polygon points="50,28 54,38 50,44 46,38" fill={c1} />
          </g>
        );
      case 'cosmic_sovereign':
      default:
        return (
          <g>
            <ellipse cx="50" cy="52" rx="40" ry="14" fill="none" stroke={c2} strokeWidth="2" transform="rotate(-18 50 52)" />
            <path d="M24 90 C28 66 39 60 50 60 C61 60 72 66 76 90 Z" fill="#1E1B4B" stroke={acc} strokeWidth="1.8" />
            <circle cx="50" cy="44" r="16.5" fill={c1} stroke="#FFFFFF" strokeWidth="1.8" />
            <path d="M34 28 L40 14 L50 22 L60 14 L66 28 Z" fill={acc} stroke="#FFFFFF" strokeWidth="1" />
            <circle cx="43.5" cy="44" r="2.6" fill="#FFFFFF" />
            <circle cx="56.5" cy="44" r="2.6" fill="#FFFFFF" />
            <circle cx="20" cy="24" r="2" fill="#FFFFFF" />
            <circle cx="82" cy="28" r="2.2" fill={acc} />
          </g>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      aria-hidden="true"
      className="h-full w-full rounded-full"
      data-v9-avatar={spec.id}
      data-avatar-archetype={spec.archetype}
    >
      <defs>
        <radialGradient id={gBg} cx="32%" cy="24%" r="76%">
          <stop offset="0%" stopColor={c2} stopOpacity="0.95" />
          <stop offset="54%" stopColor={c1} />
          <stop offset="100%" stopColor={c0} />
        </radialGradient>
        <radialGradient id={gGlow} cx="50%" cy="35%" r="55%">
          <stop offset="0%" stopColor={acc} stopOpacity="0.34" />
          <stop offset="100%" stopColor={c0} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="50" fill={`url(#${gBg})`} />
      <circle cx="50" cy="50" r="50" fill={`url(#${gGlow})`} />
      {renderArtwork()}
    </svg>
  );
};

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
      case 'crystal_ice_wings':
        return (
          <g data-geometry-shape="crystal_ice_wings">
            <polygon points="60,8 104,34 104,86 60,112 16,86 16,34" fill="none" stroke={`url(#${gMain})`} strokeWidth={strokeBase + 0.8} />
            <g className="ml-v8-wing-glide">
              <polygon points="15,58 -4,30 14,34 22,48 6,78 18,74" fill={`url(#${gMain})`} fillOpacity="0.92" stroke="#FFFFFF" strokeWidth="1" />
              <polygon points="105,58 124,30 106,34 98,48 114,78 102,74" fill={`url(#${gMain})`} fillOpacity="0.92" stroke="#FFFFFF" strokeWidth="1" />
            </g>
            <polygon points="60,1 65,11 60,16 55,11" fill="#E0F2FE" stroke={c1} strokeWidth="0.9" />
          </g>
        );
      case 'counter_rune_rings':
        return (
          <g data-geometry-shape="counter_rune_rings">
            <g className="ml-v8-orbit-cw">
              <circle cx="60" cy="60" r="53" fill="none" stroke={`url(#${gMain})`} strokeWidth="2.4" strokeDasharray="12 5 3 5" />
              {[0, 60, 120, 180, 240, 300].map((deg) => (
                <rect key={deg} x="58" y="3" width="4" height="6" rx="1" fill={c2} transform={`rotate(${deg} 60 60)`} />
              ))}
            </g>
            <g className="ml-v8-orbit-ccw">
              <circle cx="60" cy="60" r="47.5" fill="none" stroke={accent} strokeWidth="1.6" strokeDasharray="6 6" />
              <polygon points="60,10 63,16 57,16" fill="#FEF08A" />
              <polygon points="60,110 63,104 57,104" fill="#FEF08A" />
            </g>
          </g>
        );
      case 'tactical_hud_polygon':
        return (
          <g data-geometry-shape="tactical_hud_polygon">
            <polygon points="34,7 86,7 113,34 113,86 86,113 34,113 7,86 7,34" fill="none" stroke={c1} strokeWidth="2.2" />
            <path d="M22 14 L8 28 M98 14 L112 28 M22 106 L8 92 M98 106 L112 92" stroke={c2} strokeWidth="3.2" strokeLinecap="round" />
            <path d="M44 4 H76 M44 116 H76 M4 44 V76 M116 44 V76" stroke={accent} strokeWidth="2.8" strokeLinecap="round" className="ml-v8-breathe" />
            <circle cx="109" cy="34" r="3" fill={c2} />
            <circle cx="11" cy="86" r="3" fill={c2} />
          </g>
        );
      case 'falling_sakura_wreath':
        return (
          <g data-geometry-shape="falling_sakura_wreath">
            <circle cx="60" cy="60" r="49.5" fill="none" stroke={`url(#${gMain})`} strokeWidth={strokeBase + 0.4} />
            {[
              [20, 26, -25],
              [96, 24, 20],
              [106, 74, 42],
              [18, 86, -35],
              [60, 111, 10],
            ].map(([px, py, rot], idx) => (
              <g key={idx} transform={`translate(${px} ${py}) rotate(${rot})`} className="ml-v8-float-star">
                <ellipse cx="0" cy="-4" rx="4.2" ry="6.2" fill={idx % 2 === 0 ? c1 : '#FBCFE8'} />
                <ellipse cx="4.5" cy="1" rx="4.2" ry="6.2" fill="#FFF1F2" transform="rotate(72)" />
                <circle cx="0" cy="0" r="2" fill="#FDE047" />
              </g>
            ))}
          </g>
        );
      case 'phoenix_flame_crest':
        return (
          <g data-geometry-shape="phoenix_flame_crest">
            <circle cx="60" cy="60" r="49.5" fill="none" stroke={`url(#${gMain})`} strokeWidth={strokeBase + 1} />
            <g className="ml-v8-wing-glide">
              <path d="M14 68 C-2 52 -2 24 18 14 C20 30 24 40 30 50 C18 62 18 82 28 96 C12 90 8 78 14 68 Z" fill={`url(#${gMain})`} stroke={accent} strokeWidth="1" />
              <path d="M106 68 C122 52 122 24 102 14 C100 30 96 40 90 50 C102 62 102 82 92 96 C108 90 112 78 106 68 Z" fill={`url(#${gMain})`} stroke={accent} strokeWidth="1" />
            </g>
            <path d="M60 0 L66 15 L60 11 L54 15 Z" fill="#FEF08A" stroke={c1} strokeWidth="0.8" />
          </g>
        );
      case 'twin_dragon_sun':
        return (
          <g data-geometry-shape="twin_dragon_sun">
            <circle cx="60" cy="60" r="51.5" fill="none" stroke="#09090B" strokeWidth="5.2" />
            <circle cx="60" cy="60" r="50.5" fill="none" stroke={`url(#${gMain})`} strokeWidth="2.8" />
            {/* Twin sculpted dragon arcs */}
            <path d="M12 74 C6 44 20 18 46 10 C32 22 22 40 20 62 Z" fill={c1} stroke={accent} strokeWidth="1" />
            <path d="M108 74 C114 44 100 18 74 10 C88 22 98 40 100 62 Z" fill={c1} stroke={accent} strokeWidth="1" />
            {/* Blazing sun pearl at zenith */}
            <circle cx="60" cy="9" r="6.5" fill={accent} stroke="#FFFFFF" strokeWidth="1.2" className="ml-v8-breathe" />
          </g>
        );
      case 'galaxy_emperor_crown':
        return (
          <g data-geometry-shape="galaxy_emperor_crown">
            <circle cx="60" cy="60" r="50" fill="none" stroke={`url(#${gMain})`} strokeWidth={strokeBase + 1} />
            <g className="ml-v8-orbit-cw">
              <ellipse cx="60" cy="60" rx="58" ry="18" fill="none" stroke={c2} strokeWidth="1.8" transform="rotate(-22 60 60)" />
              <circle cx="114" cy="38" r="3.6" fill={accent} />
            </g>
            <path d="M32 16 L38 0 L48 10 L60 -4 L72 10 L82 0 L88 16 Z" fill={`url(#${gPrism})`} stroke="#FFFFFF" strokeWidth="1" strokeLinejoin="round" />
            <circle cx="60" cy="-4" r="2.6" fill="#FFFFFF" />
          </g>
        );
      case 'quantum_prism_sovereign':
        return (
          <g data-geometry-shape="quantum_prism_sovereign">
            <polygon points="60,2 108,30 108,90 60,118 12,90 12,30" fill="none" stroke={`url(#${gPrism})`} strokeWidth={strokeBase + 1.2} />
            <g className="ml-v8-orbit-ccw">
              <polygon points="60,7 104,33 104,87 60,113 16,87 16,33" fill="none" stroke="#FFFFFF" strokeWidth="1.1" strokeOpacity="0.8" strokeDasharray="10 6" />
            </g>
            {[
              [60, 2],
              [108, 30],
              [108, 90],
              [60, 118],
              [12, 90],
              [12, 30],
            ].map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r="3.4" fill={i % 2 === 0 ? '#38BDF8' : '#FACC15'} stroke="#FFFFFF" strokeWidth="0.9" />
            ))}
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

  const v9AvatarSpec = useMemo(
    () => (customAvatarUrl ? undefined : resolveV9AvatarSpec(avatarId)),
    [avatarId, customAvatarUrl],
  );

  const wasmPortraitMarkup = useMemo(() => {
    if (customAvatarUrl || v9AvatarSpec) return '';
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
  }, [avatarId, customAvatarUrl, v9AvatarSpec, safeSize, uid]);

  const optimizedCustomUrl = useMemo(
    () =>
      customAvatarUrl
        ? optimizeCloudinaryUrl(customAvatarUrl, {
            width: Math.max(64, safeSize * 2),
            height: Math.max(64, safeSize * 2),
            crop: 'fill',
            gravity: 'face',
          })
        : '',
    [customAvatarUrl, safeSize],
  );

  const customSrcSet = useMemo(
    () =>
      customAvatarUrl
        ? buildCloudinarySrcSet(customAvatarUrl, [64, 128, 256], {
            crop: 'fill',
            gravity: 'face',
          })
        : '',
    [customAvatarUrl],
  );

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
        {optimizedCustomUrl ? (
          <img
            src={optimizedCustomUrl}
            srcSet={customSrcSet || undefined}
            sizes={`${safeSize}px`}
            alt={name || alt}
            className="h-full w-full rounded-full object-cover"
            loading="lazy"
          />
        ) : v9AvatarSpec ? (
          <BespokeV9AvatarSvg spec={v9AvatarSpec} size={safeSize} uid={uid} />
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

  // Unmistakably distinct 7-Tier Visual Evolution (Bậc 1 -> Bậc 7 · Siêu Việt):
  // B1: minimal frosted slate badge
  // B2: crisp metallic border + gentle inner gleam
  // B3: vivid multi-stop gradient + distinct glyph emblem
  // B4: continuous metallic shimmer sweep + gold crest border
  // B5: soft outer luminous halo + high-contrast bold typography
  // B6: artistic double-ring border + twinkling micro-sparks
  // B7 (Siêu Việt): moving holographic prism + twin wings/crown emblems + multi-layer aura
  const tierClass =
    effectiveTier >= 7
      ? 'ml-title-tier-7'
      : effectiveTier === 6
      ? 'ml-title-tier-6'
      : effectiveTier === 5
      ? 'ml-title-tier-5'
      : effectiveTier === 4
      ? 'ml-title-tier-4'
      : effectiveTier === 3
      ? 'ml-title-tier-3'
      : effectiveTier === 2
      ? 'ml-title-tier-2'
      : 'ml-title-tier-1';

  const pillStyle: React.CSSProperties =
    effectiveTier === 1
      ? {
          background: `${c0}d4`,
          borderColor: `${c1}66`,
          color: resolved.textColor,
          opacity: 0.92,
        }
      : effectiveTier === 2
      ? {
          background: `linear-gradient(125deg, ${c0}eb, ${c1}bb)`,
          borderColor: `${c2}cc`,
          color: resolved.textColor,
          boxShadow: `inset 0 1px 0 rgba(255,255,255,0.28), 0 2px 6px -3px ${resolved.glowColor}`,
        }
      : effectiveTier === 3
      ? {
          background: `linear-gradient(120deg, ${c0}, ${c1} 58%, ${c2}66)`,
          borderColor: c2,
          color: resolved.textColor,
          boxShadow: `0 3px 10px -3px ${resolved.glowColor}, inset 0 1px 0 rgba(255,255,255,0.34)`,
        }
      : effectiveTier === 4
      ? {
          background: `linear-gradient(120deg, ${c0}, ${c1} 52%, ${c2}88)`,
          borderColor: '#FACC15',
          color: resolved.textColor,
          boxShadow: `0 0 12px -2px ${resolved.glowColor}, inset 0 1px 0 rgba(254,240,138,0.45)`,
        }
      : effectiveTier === 5
      ? {
          background: `linear-gradient(118deg, ${c0}, ${c1} 48%, ${c2}99)`,
          borderColor: '#FDE047',
          color: '#FFFFFF',
          textShadow: '0 1px 3px rgba(0,0,0,0.65)',
          boxShadow: `0 0 18px -1px ${resolved.glowColor}, 0 0 6px 0 rgba(250,204,21,0.5), inset 0 1px 0 rgba(255,255,255,0.48)`,
        }
      : effectiveTier === 6
      ? {
          background: `linear-gradient(115deg, ${c0}, ${c1} 45%, ${c2}aa)`,
          borderColor: '#38BDF8',
          color: '#FFFFFF',
          textShadow: '0 1px 4px rgba(0,0,0,0.75)',
          boxShadow: `0 0 0 1.5px rgba(250,204,21,0.72), 0 0 20px -1px ${resolved.glowColor}, inset 0 0 10px rgba(255,255,255,0.22)`,
        }
      : {
          background: `linear-gradient(110deg, #090d1a, ${c1}, #7c3aed, #06b6d4, #f59e0b, #090d1a)`,
          backgroundSize: '260% 100%',
          borderColor: '#FEF08A',
          color: '#FFFFFF',
          textShadow: '0 1px 6px rgba(0,0,0,0.85)',
          boxShadow: `0 0 0 1.5px rgba(254,240,138,0.88), 0 0 24px 0 rgba(56,189,248,0.65), 0 0 36px -4px ${resolved.glowColor}`,
        };

  return (
    <span
      className={`ml-v8-title-pill ${tierClass} inline-flex items-center rounded-full font-bold leading-tight ${TITLE_SIZE_CLASSES[size]} ${className}`}
      style={pillStyle}
      data-title-id={resolved.id}
      data-title-style={resolved.pillStyle}
      data-title-tier={effectiveTier}
      data-title-text={resolved.name}
    >
      {effectiveTier >= 7 && (
        <span className="shrink-0 text-[10px] text-amber-200" aria-hidden="true">
          ༺
        </span>
      )}
      {showIcon && (
        <span className="shrink-0 opacity-95" aria-hidden="true">
          {effectiveTier >= 7 ? '♛' : effectiveTier >= 5 ? '✦' : effectiveTier >= 3 ? resolved.glyph : '·'}
        </span>
      )}
      <span className="truncate">{resolved.name}</span>
      {effectiveTier === 6 && (
        <span className="shrink-0 text-[9px] text-cyan-200 ml-v8-float-star" aria-hidden="true">
          ✦
        </span>
      )}
      {effectiveTier >= 7 && (
        <span className="shrink-0 text-[10px] text-amber-200" aria-hidden="true">
          ༻
        </span>
      )}
      {effectiveTier >= 2 && (
        <span
          className={`ml-0.5 rounded px-1 font-mono text-[9px] font-extrabold ${
            effectiveTier >= 7
              ? 'bg-amber-300 text-slate-950'
              : effectiveTier >= 5
              ? 'bg-amber-400/25 text-amber-100'
              : 'bg-black/30 text-white/90'
          }`}
        >
          {effectiveTier >= 7 ? 'B7★' : `B${effectiveTier}`}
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
      case 'dawn_clouds_drift':
        return (
          <g>
            <circle cx="490" cy="64" r="38" fill={c2} fillOpacity="0.45" className="ml-v8-breathe" />
            <g className="ml-vfx-float-a" opacity="0.72">
              <ellipse cx="150" cy="74" rx="82" ry="22" fill={safeBanner.accent} />
              <ellipse cx="210" cy="64" rx="54" ry="18" fill={c2} />
            </g>
            <g className="ml-vfx-float-b" opacity="0.6">
              <ellipse cx="470" cy="96" rx="96" ry="24" fill={safeBanner.accent} />
              <ellipse cx="380" cy="112" rx="70" ry="18" fill={c2} />
            </g>
            <path d="M0 144 Q180 116 360 138 T640 132 L640 180 L0 180 Z" fill={c0} fillOpacity="0.58" />
          </g>
        );
      case 'jade_crystal_spring':
        return (
          <g>
            <path d="M0 108 Q110 82 220 108 T440 108 T640 108 L640 180 L0 180 Z" fill={c1} fillOpacity="0.52" className="ml-vfx-aurora-svg" />
            <path d="M0 132 Q120 112 240 132 T480 132 T640 132 L640 180 L0 180 Z" fill={c2} fillOpacity="0.38" />
            {[120, 260, 410, 540].map((cx, i) => (
              <circle key={i} cx={cx} cy={54 + (i % 2) * 28} r={3 + (i % 2)} fill={safeBanner.accent} className="ml-v8-float-star" />
            ))}
          </g>
        );
      case 'lofi_night_street':
        return (
          <g>
            {/* City skyline + warm glowing study windows */}
            <rect x="28" y="64" width="66" height="116" fill="#090D1A" />
            <rect x="110" y="42" width="84" height="138" fill="#111827" />
            <rect x="442" y="54" width="76" height="126" fill="#090D1A" />
            <rect x="530" y="34" width="86" height="146" fill="#111827" />
            {[
              [44, 82], [68, 82], [128, 62], [156, 62], [128, 92], [462, 78], [552, 58], [580, 88],
            ].map(([wx, wy], i) => (
              <rect key={i} x={wx} y={wy} width="14" height="16" rx="2" fill={i % 2 === 0 ? c2 : safeBanner.accent} fillOpacity="0.82" className="ml-v8-breathe" />
            ))}
            {/* Diagonal rain streaks */}
            {[90, 230, 310, 390, 495].map((rx, i) => (
              <line key={i} x1={rx} y1={14 + i * 8} x2={rx - 14} y2={48 + i * 8} stroke="#BAE6FD" strokeOpacity="0.45" strokeWidth="1.2" className="ml-vfx-shooting-svg" />
            ))}
          </g>
        );
      case 'moonlit_lotus_lake':
        return (
          <g>
            <circle cx="510" cy="48" r="28" fill="#FEF9C3" fillOpacity="0.88" className="ml-v8-breathe" />
            <ellipse cx="510" cy="140" rx="46" ry="8" fill="#FEF08A" fillOpacity="0.32" />
            <path d="M0 124 Q160 112 320 124 T640 124 L640 180 L0 180 Z" fill="#081226" fillOpacity="0.65" />
            {[140, 320, 455].map((lx, i) => (
              <g key={i} transform={`translate(${lx} ${142 + (i % 2) * 8})`}>
                <ellipse cx="0" cy="4" rx="22" ry="6" fill="#065F46" fillOpacity="0.75" />
                <path d="M0 -8 C5 -2 5 4 0 6 C-5 4 -5 -2 0 -8 Z" fill={c2} />
              </g>
            ))}
          </g>
        );
      case 'autumn_maple_woods':
        return (
          <g>
            <path d="M0 128 Q160 94 340 126 T640 112 L640 180 L0 180 Z" fill="#431407" fillOpacity="0.72" />
            {[
              [84, 42, -18], [192, 68, 26], [305, 36, -14], [412, 74, 34], [520, 48, -22], [585, 86, 16],
            ].map(([mx, my, rot], i) => (
              <polygon
                key={i}
                points={`${mx},${my - 8} ${mx + 7},${my} ${mx + 3},${my + 7} ${mx - 3},${my + 7} ${mx - 7},${my}`}
                fill={i % 2 === 0 ? c2 : c1}
                transform={`rotate(${rot} ${mx} ${my})`}
                className={i % 2 === 0 ? 'ml-vfx-float-a' : 'ml-vfx-float-b'}
              />
            ))}
          </g>
        );
      case 'neon_energy_waves':
        return (
          <g>
            <path d="M0 108 Q80 62 160 108 T320 108 T480 108 T640 108" fill="none" stroke={c1} strokeWidth="4" className="ml-vfx-aurora-svg" />
            <path d="M0 124 Q90 80 180 124 T360 124 T540 124 T640 124" fill="none" stroke={c2} strokeWidth="3" opacity="0.88" />
            <path d="M0 144 H640 M0 162 H640" stroke={c2} strokeOpacity="0.28" strokeWidth="1" />
            {[96, 224, 352, 480, 576].map((x, i) => (
              <line key={i} x1={x} y1="126" x2={x + (x - 320) * 0.45} y2="180" stroke={c1} strokeOpacity="0.32" strokeWidth="1" />
            ))}
          </g>
        );
      case 'emerald_cascade':
        return (
          <g>
            <rect x="420" y="0" width="94" height="180" fill={c1} fillOpacity="0.32" />
            {[436, 456, 478, 498].map((wx, i) => (
              <line key={i} x1={wx} y1="0" x2={wx} y2="180" stroke={safeBanner.accent} strokeWidth={i % 2 === 0 ? '5' : '3'} strokeDasharray="18 12" opacity="0.72" className="ml-vfx-aurora-svg" />
            ))}
            <ellipse cx="468" cy="164" rx="110" ry="22" fill={c2} fillOpacity="0.4" className="ml-v8-breathe" />
          </g>
        );
      case 'lavender_breeze_ridge':
        return (
          <g>
            <path d="M0 116 Q160 82 320 114 T640 104 L640 180 L0 180 Z" fill="#4C1D95" fillOpacity="0.62" />
            <path d="M0 138 Q180 112 360 138 T640 128 L640 180 L0 180 Z" fill="#2E1065" fillOpacity="0.78" />
            {[80, 175, 290, 415, 535].map((x, i) => (
              <circle key={i} cx={x} cy={52 + (i % 3) * 18} r="2.6" fill={safeBanner.accent} className="ml-v8-float-star" />
            ))}
          </g>
        );
      case 'sovereign_meteor_rain':
        return (
          <g>
            {[
              [80, 24, 210, 82],
              [230, 18, 370, 82],
              [390, 28, 550, 98],
              [140, 84, 260, 138],
            ].map(([x1, y1, x2, y2], i) => (
              <g key={i} className="ml-vfx-shooting-svg" style={{ animationDelay: `${i * 0.7}s` }}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={c2} strokeWidth={i === 2 ? '3' : '2'} strokeLinecap="round" />
                <circle cx={x2} cy={y2} r="3.4" fill="#FFFFFF" />
              </g>
            ))}
          </g>
        );
      case 'bioluminescent_coral':
        return (
          <g>
            <path d="M72 180 Q86 126 68 96 M86 180 Q106 134 118 106 M520 180 Q506 122 528 92" fill="none" stroke={safeBanner.accent} strokeWidth="6" strokeLinecap="round" opacity="0.65" />
            {[140, 250, 360, 460, 560].map((bx, i) => (
              <circle key={i} cx={bx} cy={42 + (i % 3) * 34} r={4 + (i % 3) * 2} fill="none" stroke={c2} strokeWidth="1.6" className={i % 2 === 0 ? 'ml-vfx-float-a' : 'ml-vfx-float-b'} />
            ))}
          </g>
        );
      case 'phoenix_rebirth_sky':
        return (
          <g>
            <path d="M320 132 C240 82 140 62 72 26 C146 36 218 54 320 96 C422 54 494 36 568 26 C500 62 400 82 320 132 Z" fill={c1} fillOpacity="0.62" stroke={c2} strokeWidth="2" className="ml-v8-wing-glide" />
            {[120, 240, 380, 510].map((ex, i) => (
              <circle key={i} cx={ex} cy={128 - i * 16} r="3" fill={safeBanner.accent} className="ml-v8-float-star" />
            ))}
          </g>
        );
      case 'quantum_horizon_grid':
        return (
          <g>
            <circle cx="320" cy="86" r="56" fill={c1} fillOpacity="0.26" className="ml-v8-breathe" />
            <ellipse cx="320" cy="86" rx="140" ry="30" fill="none" stroke={c2} strokeWidth="2" transform="rotate(-12 320 86)" />
            <ellipse cx="320" cy="86" rx="140" ry="30" fill="none" stroke={safeBanner.accent} strokeWidth="1.6" transform="rotate(14 320 86)" />
            <path d="M0 142 H640 M0 162 H640" stroke={c2} strokeOpacity="0.35" strokeWidth="1.2" />
          </g>
        );
      case 'obsidian_dragon_domain':
        return (
          <g>
            <polygon points="0,180 110,96 220,152 340,76 470,148 580,92 640,130 640,180" fill="#09090B" stroke={c2} strokeWidth="1.4" strokeOpacity="0.55" />
            <path d="M60 72 C170 28 290 104 420 48 C500 18 570 52 620 34" fill="none" stroke={c2} strokeWidth="4" strokeLinecap="round" className="ml-vfx-aurora-svg" />
            <circle cx="485" cy="54" r="24" fill={c2} fillOpacity="0.25" className="ml-v8-breathe" />
          </g>
        );
      case 'transcendent_cosmos_vista':
        return (
          <g>
            <path d="M-20 74 C120 14 260 118 420 42 C520 4 590 66 660 32" fill="none" stroke={`url(#${gAcc})`} strokeWidth="28" strokeLinecap="round" opacity="0.48" className="ml-vfx-aurora-svg" />
            <ellipse cx="440" cy="88" rx="156" ry="36" fill="none" stroke={c2} strokeWidth="2.4" transform="rotate(-14 440 88)" className="ml-v8-breathe" />
            <ellipse cx="440" cy="88" rx="92" ry="20" fill="none" stroke={safeBanner.accent} strokeWidth="2" transform="rotate(-14 440 88)" />
            <line x1="72" y1="22" x2="196" y2="74" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" className="ml-vfx-shooting-svg" />
            <line x1="250" y1="18" x2="364" y2="66" stroke={safeBanner.accent} strokeWidth="2" strokeLinecap="round" className="ml-vfx-shooting-svg" />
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
