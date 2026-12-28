import React, { useMemo } from 'react';
import { Sparkles } from 'lucide-react';
import type { Rarity } from '@/catalog/types';
import { getWasmSync, isWasmMainReady } from '@/lib/wasmRuntime';

export type VipArtworkKind =
  | 'aurora'
  | 'eclipse'
  | 'phoenix'
  | 'neural'
  | 'prism'
  | 'sakura'
  | 'cyberpunk'
  | 'ocean'
  | 'classic'
  | 'zen';

export interface Shop3DPreviewProps {
  itemId: string;
  name: string;
  colors: [string, string, string];
  rarity?: Rarity;
  tier?: number;
  modelGlbUrl?: string | null;
  active?: boolean;
  reduceMotion?: boolean;
  className?: string;
  badgeText?: string | null;
}

export function detectVipArtworkKind(itemId: string, name: string): VipArtworkKind {
  const s = `${itemId} ${name}`.toLowerCase();
  if (s.includes('nhật thực') || s.includes('eclipse') || s.includes('hoàng hôn') || s.includes('corona')) {
    return 'eclipse';
  }
  if (s.includes('phượng') || s.includes('phoenix') || s.includes('lửa') || s.includes('fire') || s.includes('hỏa') || s.includes('ember')) {
    return 'phoenix';
  }
  if (s.includes('neural') || s.includes('chòm sao') || s.includes('constellation') || s.includes('mạng') || s.includes('tri thức') || s.includes('khoa học')) {
    return 'neural';
  }
  if (s.includes('pha lê') || s.includes('kim cương') || s.includes('prism') || s.includes('crystal') || s.includes('băng') || s.includes('ice')) {
    return 'prism';
  }
  if (s.includes('sakura') || s.includes('anh đào') || s.includes('hoa') || s.includes('xuân') || s.includes('rừng') || s.includes('cát tiên')) {
    return 'sakura';
  }
  if (s.includes('cyber') || s.includes('neon') || s.includes('synth') || s.includes('holo') || s.includes('matrix') || s.includes('tương lai')) {
    return 'cyberpunk';
  }
  if (s.includes('biển') || s.includes('ocean') || s.includes('đại dương') || s.includes('sóng') || s.includes('nước') || s.includes('thủy')) {
    return 'ocean';
  }
  if (s.includes('cổ điển') || s.includes('classic') || s.includes('giấy') || s.includes('hoàng gia') || s.includes('tết') || s.includes('trung thu')) {
    return 'classic';
  }
  if (s.includes('zen') || s.includes('tối giản') || s.includes('minimal') || s.includes('thiền') || s.includes('trà') || s.includes('pastel')) {
    return 'zen';
  }
  if (s.includes('cực quang') || s.includes('aurora') || s.includes('tinh vân') || s.includes('galaxy') || s.includes('thiên hà') || s.includes('vũ trụ')) {
    return 'aurora';
  }
  // Deterministic hash across all 10 distinct styles so cards NEVER look repetitive
  let hash = 0;
  for (let i = 0; i < s.length; i += 1) {
    hash = (hash * 31 + s.charCodeAt(i)) | 0;
  }
  const all: VipArtworkKind[] = [
    'aurora',
    'eclipse',
    'phoenix',
    'neural',
    'prism',
    'sakura',
    'cyberpunk',
    'ocean',
    'classic',
    'zen',
  ];
  return all[Math.abs(hash) % all.length];
}

function buildProceduralVipSvg(
  itemId: string,
  kind: VipArtworkKind,
  c0: string,
  c1: string,
  c2: string,
  tier: number
): string {
  const safeId = itemId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 28) || 'vip';
  const glowRing =
    tier >= 4
      ? `<circle cx="120" cy="54" r="44" fill="none" stroke="#FDE047" stroke-width="1.4" stroke-dasharray="4 3" opacity="0.85"/>`
      : tier === 3
      ? `<circle cx="120" cy="54" r="42" fill="none" stroke="${c2}" stroke-width="1.2" opacity="0.6"/>`
      : '';

  switch (kind) {
    case 'aurora':
      return `<svg viewBox="0 0 240 108" xmlns="http://www.w3.org/2000/svg" class="h-full w-full" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="bg_${safeId}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#050816"/><stop offset="55%" stop-color="${c0}" stop-opacity="0.72"/><stop offset="100%" stop-color="#0B1120"/>
          </linearGradient>
          <linearGradient id="rib_${safeId}" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="${c1}" stop-opacity="0.1"/>
            <stop offset="45%" stop-color="${c1}" stop-opacity="0.85"/>
            <stop offset="75%" stop-color="${c2}" stop-opacity="0.78"/>
            <stop offset="100%" stop-color="${c2}" stop-opacity="0.05"/>
          </linearGradient>
        </defs>
        <rect width="240" height="108" fill="url(#bg_${safeId})"/>
        <path d="M-10 74 C45 20, 105 92, 162 30 C195 -4, 224 44, 250 18 L250 108 L-10 108 Z" fill="url(#rib_${safeId})" opacity="0.42"/>
        <path d="M-10 56 C52 14, 118 76, 178 24 C206 2, 228 28, 250 12" fill="none" stroke="url(#rib_${safeId})" stroke-width="10" stroke-linecap="round" opacity="0.7"/>
        <path d="M-8 66 C56 26, 120 84, 184 34 C210 14, 230 38, 250 26" fill="none" stroke="#FFFFFF" stroke-width="1.6" opacity="0.55"/>
        <circle cx="34" cy="22" r="1.4" fill="#FFF" opacity="0.9"/><circle cx="84" cy="16" r="1.1" fill="#FFF" opacity="0.7"/>
        <circle cx="150" cy="18" r="1.6" fill="#FFF" opacity="0.9"/><circle cx="204" cy="28" r="1.2" fill="#FFF" opacity="0.8"/>
        <circle cx="118" cy="86" r="1.1" fill="${c2}" opacity="0.85"/>
        ${glowRing}
      </svg>`;

    case 'eclipse':
      return `<svg viewBox="0 0 240 108" xmlns="http://www.w3.org/2000/svg" class="h-full w-full" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="cor_${safeId}" cx="50%" cy="50%" r="48%">
            <stop offset="28%" stop-color="#050508"/>
            <stop offset="44%" stop-color="${c1}" stop-opacity="0.95"/>
            <stop offset="68%" stop-color="${c2}" stop-opacity="0.45"/>
            <stop offset="100%" stop-color="#050508" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="240" height="108" fill="#07070C"/>
        <ellipse cx="120" cy="54" rx="92" ry="38" fill="url(#cor_${safeId})"/>
        <ellipse cx="120" cy="54" rx="76" ry="14" fill="none" stroke="${c2}" stroke-width="1.2" opacity="0.55" transform="rotate(-10 120 54)"/>
        <circle cx="120" cy="54" r="24" fill="#060609" stroke="${c1}" stroke-width="2.6"/>
        <path d="M94 54 A26 26 0 0 1 146 54" fill="none" stroke="#FEF08A" stroke-width="2.2" opacity="0.9"/>
        <circle cx="144" cy="46" r="4.5" fill="#FEF9C3" opacity="0.92"/>
        <circle cx="42" cy="24" r="1.2" fill="#FFF" opacity="0.65"/><circle cx="198" cy="22" r="1.4" fill="#FFF" opacity="0.7"/>
        ${glowRing}
      </svg>`;

    case 'phoenix':
      return `<svg viewBox="0 0 240 108" xmlns="http://www.w3.org/2000/svg" class="h-full w-full" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="phx_${safeId}" cx="50%" cy="72%" r="68%">
            <stop offset="0%" stop-color="#FEF08A" stop-opacity="0.9"/>
            <stop offset="38%" stop-color="${c1}" stop-opacity="0.75"/>
            <stop offset="78%" stop-color="${c0}" stop-opacity="0.5"/>
            <stop offset="100%" stop-color="#14070B"/>
          </radialGradient>
        </defs>
        <rect width="240" height="108" fill="url(#phx_${safeId})"/>
        <path d="M120 94 C102 68, 72 52, 42 36 C70 40, 92 48, 114 66 C108 42, 112 24, 120 12 C128 24, 132 42, 126 66 C148 48, 170 40, 198 36 C168 52, 138 68, 120 94 Z" fill="${c2}" opacity="0.88"/>
        <path d="M120 86 C108 64, 86 50, 66 42 C88 46, 104 54, 118 68 C116 48, 118 32, 120 22 C122 32, 124 48, 122 68 C136 54, 152 46, 174 42 C154 50, 132 64, 120 86 Z" fill="#FEF9C3" opacity="0.85"/>
        <circle cx="64" cy="24" r="2.2" fill="#FDE047" opacity="0.85"/><circle cx="176" cy="22" r="2" fill="#FDE047" opacity="0.8"/>
        <circle cx="96" cy="18" r="1.5" fill="#FFF" opacity="0.9"/><circle cx="152" cy="78" r="1.8" fill="#FB923C" opacity="0.85"/>
        ${glowRing}
      </svg>`;

    case 'neural':
      return `<svg viewBox="0 0 240 108" xmlns="http://www.w3.org/2000/svg" class="h-full w-full" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="neu_${safeId}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#070B1E"/><stop offset="60%" stop-color="${c0}" stop-opacity="0.65"/><stop offset="100%" stop-color="#0B132B"/>
          </linearGradient>
        </defs>
        <rect width="240" height="108" fill="url(#neu_${safeId})"/>
        <g stroke="${c1}" stroke-width="1.2" opacity="0.68">
          <line x1="36" y1="74" x2="78" y2="34"/><line x1="78" y1="34" x2="124" y2="56"/>
          <line x1="124" y1="56" x2="168" y2="26"/><line x1="124" y1="56" x2="176" y2="80"/>
          <line x1="78" y1="34" x2="168" y2="26"/><line x1="36" y1="74" x2="124" y2="56"/>
          <line x1="168" y1="26" x2="208" y2="50"/><line x1="176" y1="80" x2="208" y2="50"/>
        </g>
        <g>
          <circle cx="36" cy="74" r="4" fill="${c2}"/><circle cx="78" cy="34" r="5" fill="${c1}"/>
          <circle cx="124" cy="56" r="7" fill="#FFFFFF" stroke="${c2}" stroke-width="2.5"/>
          <circle cx="168" cy="26" r="4.5" fill="${c2}"/><circle cx="176" cy="80" r="4" fill="${c1}"/>
          <circle cx="208" cy="50" r="3.5" fill="#FFF"/>
        </g>
        ${glowRing}
      </svg>`;

    case 'prism':
      return `<svg viewBox="0 0 240 108" xmlns="http://www.w3.org/2000/svg" class="h-full w-full" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="pr_${safeId}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#0B1226"/><stop offset="50%" stop-color="${c0}" stop-opacity="0.75"/><stop offset="100%" stop-color="#111827"/>
          </linearGradient>
          <linearGradient id="beam_${safeId}" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="${c1}"/><stop offset="50%" stop-color="#FDE047"/><stop offset="100%" stop-color="${c2}"/>
          </linearGradient>
        </defs>
        <rect width="240" height="108" fill="url(#pr_${safeId})"/>
        <line x1="0" y1="66" x2="104" y2="52" stroke="#FFFFFF" stroke-width="2.2" opacity="0.85"/>
        <polygon points="136,46 240,22 240,42 138,54" fill="${c1}" opacity="0.55"/>
        <polygon points="138,52 240,44 240,66 138,58" fill="#FDE047" opacity="0.4"/>
        <polygon points="138,58 240,68 240,88 134,64" fill="${c2}" opacity="0.55"/>
        <polygon points="120,16 152,78 88,78" fill="${c1}" fill-opacity="0.28" stroke="#FFFFFF" stroke-width="1.8"/>
        <polygon points="120,16 136,78 120,62" fill="#FFFFFF" opacity="0.24"/>
        <polygon points="120,16 104,78 120,62" fill="${c2}" opacity="0.32"/>
        ${glowRing}
      </svg>`;

    case 'sakura':
      return `<svg viewBox="0 0 240 108" xmlns="http://www.w3.org/2000/svg" class="h-full w-full" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="sak_${safeId}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="${c0}"/><stop offset="55%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/>
          </linearGradient>
        </defs>
        <rect width="240" height="108" fill="url(#sak_${safeId})"/>
        <path d="M-8 16 Q72 40 148 18 T248 28" fill="none" stroke="#4A1D2F" stroke-width="3.2" opacity="0.55"/>
        <g fill="#FFF5F7" opacity="0.92">
          <ellipse cx="52" cy="30" rx="8" ry="4.2" transform="rotate(-24 52 30)"/>
          <ellipse cx="96" cy="48" rx="7" ry="3.6" transform="rotate(28 96 48)"/>
          <ellipse cx="144" cy="28" rx="9" ry="4.6" transform="rotate(-14 144 28)"/>
          <ellipse cx="184" cy="64" rx="7.5" ry="3.8" transform="rotate(42 184 64)"/>
          <ellipse cx="64" cy="76" rx="6.5" ry="3.4" transform="rotate(-38 64 76)"/>
          <ellipse cx="128" cy="78" rx="8" ry="4" transform="rotate(18 128 78)"/>
        </g>
        <circle cx="192" cy="28" r="14" fill="#FFF" opacity="0.22"/>
        ${glowRing}
      </svg>`;

    case 'cyberpunk':
      return `<svg viewBox="0 0 240 108" xmlns="http://www.w3.org/2000/svg" class="h-full w-full" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="cyb_${safeId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#09061A"/><stop offset="56%" stop-color="${c0}" stop-opacity="0.72"/><stop offset="100%" stop-color="#05030D"/>
          </linearGradient>
        </defs>
        <rect width="240" height="108" fill="url(#cyb_${safeId})"/>
        <circle cx="120" cy="46" r="24" fill="${c1}" opacity="0.88"/>
        <rect x="92" y="42" width="56" height="3" fill="#09061A"/><rect x="92" y="49" width="56" height="3.5" fill="#09061A"/><rect x="92" y="57" width="56" height="4" fill="#09061A"/>
        <g stroke="${c2}" stroke-width="1" opacity="0.75">
          <line x1="0" y1="68" x2="240" y2="68"/><line x1="0" y1="78" x2="240" y2="78"/><line x1="0" y1="92" x2="240" y2="92"/>
          <line x1="120" y1="68" x2="120" y2="108"/><line x1="90" y1="68" x2="48" y2="108"/><line x1="150" y1="68" x2="192" y2="108"/>
          <line x1="60" y1="68" x2="0" y2="96"/><line x1="180" y1="68" x2="240" y2="96"/>
        </g>
        ${glowRing}
      </svg>`;

    case 'ocean':
      return `<svg viewBox="0 0 240 108" xmlns="http://www.w3.org/2000/svg" class="h-full w-full" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="ocn_${safeId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${c0}"/><stop offset="55%" stop-color="${c1}"/><stop offset="100%" stop-color="#06203A"/>
          </linearGradient>
        </defs>
        <rect width="240" height="108" fill="url(#ocn_${safeId})"/>
        <path d="M0 58 Q40 42 80 58 T160 58 T240 58 L240 108 L0 108 Z" fill="${c2}" opacity="0.34"/>
        <path d="M0 72 Q48 56 96 72 T192 72 T240 72 L240 108 L0 108 Z" fill="#FFFFFF" opacity="0.2"/>
        <circle cx="54" cy="30" r="6" fill="none" stroke="#FFF" stroke-width="1.2" opacity="0.55"/>
        <circle cx="176" cy="24" r="9" fill="none" stroke="#FFF" stroke-width="1.2" opacity="0.45"/>
        <circle cx="132" cy="42" r="3.5" fill="#FFF" opacity="0.65"/>
        ${glowRing}
      </svg>`;

    case 'classic':
      return `<svg viewBox="0 0 240 108" xmlns="http://www.w3.org/2000/svg" class="h-full w-full" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="cls_${safeId}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="${c0}"/><stop offset="55%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/>
          </linearGradient>
        </defs>
        <rect width="240" height="108" fill="url(#cls_${safeId})"/>
        <rect x="10" y="10" width="220" height="88" rx="10" fill="none" stroke="#FFF" stroke-width="1.2" opacity="0.5"/>
        <rect x="16" y="16" width="208" height="76" rx="7" fill="none" stroke="#FDE047" stroke-width="0.9" stroke-dasharray="3 3" opacity="0.6"/>
        <path d="M120 26 L138 42 L132 72 L120 82 L108 72 L102 42 Z" fill="#FFFFFF" fill-opacity="0.2" stroke="#FEF08A" stroke-width="1.6"/>
        <circle cx="120" cy="52" r="7" fill="#FEF08A" opacity="0.88"/>
        ${glowRing}
      </svg>`;

    case 'zen':
    default:
      return `<svg viewBox="0 0 240 108" xmlns="http://www.w3.org/2000/svg" class="h-full w-full" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="zen_${safeId}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="${c0}"/><stop offset="60%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/>
          </linearGradient>
        </defs>
        <rect width="240" height="108" fill="url(#zen_${safeId})"/>
        <circle cx="120" cy="54" r="38" fill="none" stroke="#FFFFFF" stroke-width="1" opacity="0.28"/>
        <circle cx="120" cy="54" r="26" fill="none" stroke="#FFFFFF" stroke-width="1.2" opacity="0.45"/>
        <circle cx="120" cy="54" r="14" fill="#FFFFFF" opacity="0.24"/>
        <path d="M84 82 Q120 66 156 82" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" opacity="0.65"/>
        ${glowRing}
      </svg>`;
  }
}

export const VipArtworkPreview: React.FC<{
  itemId: string;
  name: string;
  colors: [string, string, string];
  rarity?: Rarity;
  tier?: number;
  className?: string;
  badgeText?: string | null;
  active?: boolean;
  reduceMotion?: boolean;
}> = ({
  itemId,
  name,
  colors,
  rarity = 'rare',
  tier = 1,
  className = '',
  badgeText,
  active = false,
  reduceMotion = false,
}) => {
  const [c0, c1, c2] = colors;
  const kind = useMemo(() => detectVipArtworkKind(itemId, name), [itemId, name]);
  const isHighRarity =
    rarity === 'epic' ||
    rarity === 'legendary' ||
    rarity === 'mythic' ||
    rarity === 'supreme' ||
    rarity === 'limited' ||
    tier >= 2;

  const svgMarkup = useMemo(() => {
    // Guard optional v5 WASM SVG previewer with clean multi-style procedural fallback
    if (isWasmMainReady()) {
      try {
        const wasm = getWasmSync() as unknown as Record<string, ((...a: unknown[]) => unknown) | undefined>;
        const raw = wasm.shop_vip_preview_svg_wasm?.(itemId, kind, c0, c1, c2, tier);
        if (typeof raw === 'string' && raw.trim().startsWith('<svg')) {
          return raw;
        }
      } catch {
        // fall through cleanly to procedural multi-style SVG
      }
    }
    return buildProceduralVipSvg(itemId, kind, c0, c1, c2, tier);
  }, [itemId, kind, c0, c1, c2, tier]);

  return (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-hidden rounded-xl border border-white/15 ${
        isHighRarity && active && !reduceMotion ? 'ml-vip-shimmer-layer' : ''
      } ${className}`}
      aria-label={`Xem trước: ${name}`}
    >
      <div
        className="pointer-events-none h-full w-full"
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: svgMarkup }}
      />
      {badgeText && (
        <span className="pointer-events-none absolute bottom-1.5 right-2 inline-flex items-center gap-1 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-white">
          <Sparkles className="h-3 w-3 text-amber-300" />
          {badgeText}
        </span>
      )}
    </div>
  );
};

/**
 * Lightweight GPU-only VIP Pro Shop Previewer.
 * Renders rich multi-layer procedural artwork tailored to each theme/style.
 */
export const Shop3DPreview: React.FC<Shop3DPreviewProps> = ({
  itemId,
  name,
  colors,
  rarity = 'rare',
  tier = 1,
  active = false,
  reduceMotion = false,
  className = '',
  badgeText = null,
}) => {
  return (
    <VipArtworkPreview
      itemId={itemId}
      name={name}
      colors={colors}
      rarity={rarity}
      tier={tier}
      active={active}
      reduceMotion={reduceMotion}
      className={className}
      badgeText={badgeText}
    />
  );
};

export default Shop3DPreview;
