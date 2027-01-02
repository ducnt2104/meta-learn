import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  PETS_CATALOG,
  getPetById,
  resolvePetEvolutionStage,
  type PetSpecies,
  type StudyPetItem,
} from '@/catalog';
import {
  DEFAULT_PET_STAGES,
  FALLBACK_STUDY_PET,
  safeResolvePetSpec,
} from '@/catalog/safeItemMapper';
import { V9_PETS_CATALOG } from '@/catalog/v9CuratedCatalog';
import {
  isPhase2ItemId,
  resolvePhase2VisualMeta,
  subscribePhase2Expansion,
} from '@/catalog/phase2ExpansionLoader';

export type PetMood = 'happy' | 'focused' | 'celebrating' | 'sleepy' | 'encouraging';

export interface StudyPetRendererProps {
  petId?: string | null;
  xp?: number;
  mood?: PetMood;
  size?: number;
  reduceMotion?: boolean;
  breakthroughRank?: number;
  className?: string;
}

const STYLE_TO_SPECIES: Record<string, PetSpecies> = {
  galaxy: 'cosmic_spirit',
  cyberpunk: 'mini_bot',
  fire: 'phoenix',
  nature: 'jade_dragon',
  ocean: 'crystal_turtle',
  crystal: 'arctic_fox',
  anime: 'star_unicorn',
  retro: 'cat',
  minimal: 'owl',
  classic: 'squirrel',
};

function getSafePetPool(): readonly StudyPetItem[] {
  const map = new Map<string, StudyPetItem>();
  for (const p of V9_PETS_CATALOG) {
    if (p?.id) map.set(p.id, p);
  }
  if (Array.isArray(PETS_CATALOG)) {
    for (const p of PETS_CATALOG) {
      if (p?.id && !map.has(p.id)) map.set(p.id, p);
    }
  }
  return Array.from(map.values());
}

/**
 * 100% crash-proof pet resolver: NEVER indexes empty `PETS_CATALOG[0]` and
 * ALWAYS guarantees valid `id`, `name`, `config`, and 4 `stages`.
 */
export function resolvePetOrPhase2(petId?: string | null): StudyPetItem {
  const pool = getSafePetPool();
  const cleanId = typeof petId === 'string' ? petId.trim() : '';
  if (cleanId) {
    const direct = pool.find((p) => p.id === cleanId) || getPetById(cleanId);
    if (direct && direct.id && direct.config) {
      return {
        ...direct,
        config: {
          ...direct.config,
          stages:
            Array.isArray(direct.config.stages) && direct.config.stages.length > 0
              ? direct.config.stages
              : DEFAULT_PET_STAGES,
        },
      };
    }
    if (isPhase2ItemId(cleanId)) {
      const meta = resolvePhase2VisualMeta(cleanId);
      return {
        id: cleanId,
        name: meta.name || FALLBACK_STUDY_PET.name,
        description: `Linh thú đồng hành phong cách ${meta.style}.`,
        category: 'pets',
        rarity: meta.rarity,
        price: 0,
        config: {
          species: STYLE_TO_SPECIES[meta.style] ?? 'cosmic_spirit',
          primaryColor: meta.colors[0] || '#6366F1',
          secondaryColor: meta.colors[2] || '#E0E7FF',
          accentColor: meta.colors[1] || '#F59E0B',
          eyeColor: '#0F172A',
          studyQuirk: 'Đồng hành cùng bạn chinh phục mục tiêu mỗi ngày.',
          stages: DEFAULT_PET_STAGES,
        },
      };
    }
  }
  return safeResolvePetSpec(cleanId, pool, FALLBACK_STUDY_PET);
}

/**
 * Pure-React 60FPS SVG Study Pet Renderer:
 * - Zero dependency on WASM boot timing (works synchronously on Frame 1!)
 * - Expressive living animations: gentle breathing, periodic eye blink,
 *   celebrating bounce + stars, sleepy floating `Zzz`
 * - Distinct visual evolution across Pet Stage (1..4) and MLD Breakthrough Rank (1..5)
 */
export const StudyPetRenderer: React.FC<StudyPetRendererProps> = ({
  petId,
  xp = 0,
  mood = 'happy',
  size = 84,
  reduceMotion = false,
  breakthroughRank = 1,
  className = '',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [, setRev] = useState(0);

  useEffect(() => {
    if (!isPhase2ItemId(petId)) return;
    return subscribePhase2Expansion(() => setRev((r) => r + 1));
  }, [petId]);

  const pet = useMemo(() => resolvePetOrPhase2(petId), [petId]);
  const safeXp = Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0));
  const stageInfo = useMemo(() => resolvePetEvolutionStage(safeXp), [safeXp]);
  const stage = stageInfo.stage;
  const btRank = Math.max(1, Math.min(5, Math.floor(breakthroughRank || 1)));
  const safeSize = Math.max(28, Math.round(size));
  const animate = !reduceMotion;

  const {
    species,
    primaryColor: c1,
    secondaryColor: c2,
    accentColor: acc,
    eyeColor,
  } = pet.config;

  const isSleepy = mood === 'sleepy';
  const isCelebrating = mood === 'celebrating';
  const isFocused = mood === 'focused';
  const hasAura = stageInfo.auraGlow || btRank >= 2;
  const bodyGrad = `pet_b_${uid}`;
  const wingGrad = `pet_w_${uid}`;
  const prismGrad = `pet_p_${uid}`;

  const renderEyes = (lx: number, rx: number, y: number, r = 4.2) => {
    if (isSleepy) {
      return (
        <g stroke={eyeColor} strokeWidth="2.4" strokeLinecap="round" fill="none">
          <path d={`M${lx - 4} ${y} Q${lx} ${y + 3.2} ${lx + 4} ${y}`} />
          <path d={`M${rx - 4} ${y} Q${rx} ${y + 3.2} ${rx + 4} ${y}`} />
        </g>
      );
    }
    if (isCelebrating) {
      return (
        <g stroke={eyeColor} strokeWidth="2.5" strokeLinecap="round" fill="none">
          <path d={`M${lx - 4} ${y + 1.5} Q${lx} ${y - 4.5} ${lx + 4} ${y + 1.5}`} />
          <path d={`M${rx - 4} ${y + 1.5} Q${rx} ${y - 4.5} ${rx + 4} ${y + 1.5}`} />
        </g>
      );
    }
    return (
      <g className={animate ? 'ml-pet-blink' : ''}>
        <circle cx={lx} cy={y} r={r} fill={eyeColor} />
        <circle cx={rx} cy={y} r={r} fill={eyeColor} />
        <circle cx={lx - 1.3} cy={y - 1.4} r={r * 0.34} fill="#FFFFFF" />
        <circle cx={rx - 1.3} cy={y - 1.4} r={r * 0.34} fill="#FFFFFF" />
        {isFocused && (
          <>
            <line x1={lx - 4} y1={y - 5.5} x2={lx + 3.5} y2={y - 4} stroke={eyeColor} strokeWidth="1.6" strokeLinecap="round" />
            <line x1={rx + 4} y1={y - 5.5} x2={rx - 3.5} y2={y - 4} stroke={eyeColor} strokeWidth="1.6" strokeLinecap="round" />
          </>
        )}
      </g>
    );
  };

  const renderSpeciesBody = () => {
    // Stage 1 egg form ONLY if breakthroughRank === 1 and xp < 60
    if (stage === 1 && btRank === 1 && safeXp < 60) {
      return (
        <g>
          <ellipse cx="60" cy="67" rx="26" ry="31" fill={`url(#${bodyGrad})`} stroke={c2} strokeWidth="2.2" />
          <path d="M36 62 L46 56 L54 64 L64 55 L73 63 L84 58" fill="none" stroke={acc} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="51" cy="74" r="3" fill={eyeColor} />
          <circle cx="69" cy="74" r="3" fill={eyeColor} />
          <path d="M56 80 Q60 83 64 80" fill="none" stroke={eyeColor} strokeWidth="1.8" strokeLinecap="round" />
        </g>
      );
    }

    switch (species) {
      case 'owl':
        return (
          <g>
            {/* Wings */}
            <path d="M26 62 C16 54 16 74 28 82 Z" fill={c1} stroke={c2} strokeWidth="1.4" className={animate ? 'ml-v8-wing-glide' : ''} />
            <path d="M94 62 C104 54 104 74 92 82 Z" fill={c1} stroke={c2} strokeWidth="1.4" className={animate ? 'ml-v8-wing-glide' : ''} />
            {/* Body & Ear tufts */}
            <polygon points="36,34 44,22 50,36" fill={c1} />
            <polygon points="84,34 76,22 70,36" fill={c1} />
            <ellipse cx="60" cy="62" rx="30" ry="32" fill={`url(#${bodyGrad})`} stroke={c2} strokeWidth="1.8" />
            <ellipse cx="60" cy="73" rx="18" ry="16" fill={c2} fillOpacity="0.88" />
            {/* Owl spectacles */}
            <circle cx="48" cy="52" r="10.5" fill="#FFFFFF" fillOpacity="0.92" stroke={acc} strokeWidth="2" />
            <circle cx="72" cy="52" r="10.5" fill="#FFFFFF" fillOpacity="0.92" stroke={acc} strokeWidth="2" />
            <line x1="58.5" y1="52" x2="61.5" y2="52" stroke={acc} strokeWidth="2" />
            {renderEyes(48, 72, 52, 4.1)}
            {/* Beak */}
            <polygon points="60,57 65,64 60,68 55,64" fill={acc} />
          </g>
        );
      case 'cat':
        return (
          <g>
            {/* Tail */}
            <path d="M84 82 C102 82 104 60 94 56" fill="none" stroke={c1} strokeWidth="7" strokeLinecap="round" className={animate ? 'ml-v8-wing-glide' : ''} />
            {/* Ears */}
            <polygon points="34,44 36,20 53,34" fill={c1} stroke={c2} strokeWidth="1.4" />
            <polygon points="86,44 84,20 67,34" fill={c1} stroke={c2} strokeWidth="1.4" />
            <polygon points="38,40 40,26 49,35" fill={acc} fillOpacity="0.65" />
            <polygon points="82,40 80,26 71,35" fill={acc} fillOpacity="0.65" />
            {/* Head & Body */}
            <ellipse cx="60" cy="64" rx="30" ry="27" fill={`url(#${bodyGrad})`} stroke={c2} strokeWidth="1.8" />
            <ellipse cx="60" cy="74" rx="16" ry="12" fill={c2} fillOpacity="0.82" />
            {/* Cheeks & Whiskers */}
            <ellipse cx="39" cy="66" rx="4.5" ry="2.5" fill={acc} fillOpacity="0.45" />
            <ellipse cx="81" cy="66" rx="4.5" ry="2.5" fill={acc} fillOpacity="0.45" />
            <path d="M24 61 H35 M25 67 H35 M85 61 H96 M85 67 H95" stroke={eyeColor} strokeOpacity="0.45" strokeWidth="1.4" strokeLinecap="round" />
            {renderEyes(48, 72, 57, 4.2)}
            <polygon points="57,63 63,63 60,66.5" fill={acc} />
            <path d="M54 69 Q57 73 60 69 Q63 73 66 69" fill="none" stroke={eyeColor} strokeWidth="1.8" strokeLinecap="round" />
          </g>
        );
      case 'squirrel':
        return (
          <g>
            {/* Fluffy Tail */}
            <path d="M82 86 C108 82 108 38 86 36 C78 36 78 52 84 62 Z" fill={c1} stroke={c2} strokeWidth="1.6" className={animate ? 'ml-v8-wing-glide' : ''} />
            <circle cx="42" cy="34" r="9" fill={c1} stroke={c2} strokeWidth="1.4" />
            <circle cx="78" cy="34" r="9" fill={c1} stroke={c2} strokeWidth="1.4" />
            <ellipse cx="60" cy="63" rx="28" ry="28" fill={`url(#${bodyGrad})`} stroke={c2} strokeWidth="1.8" />
            <ellipse cx="60" cy="74" rx="16" ry="13" fill={c2} fillOpacity="0.9" />
            {renderEyes(49, 71, 56, 4.2)}
            <circle cx="60" cy="63" r="3" fill={eyeColor} />
            {/* Acorn held */}
            <ellipse cx="60" cy="82" rx="7" ry="6" fill={acc} />
            <path d="M53 79 Q60 73 67 79 Z" fill="#78350F" />
          </g>
        );
      case 'arctic_fox':
        return (
          <g>
            <path d="M82 84 C106 86 108 54 92 48 C82 54 84 70 80 78 Z" fill={c2} stroke={acc} strokeWidth="1.5" className={animate ? 'ml-v8-wing-glide' : ''} />
            <polygon points="34,44 32,16 54,34" fill={c1} stroke={acc} strokeWidth="1.4" />
            <polygon points="86,44 88,16 66,34" fill={c1} stroke={acc} strokeWidth="1.4" />
            <polygon points="37,39 36,22 50,35" fill={acc} fillOpacity="0.55" />
            <polygon points="83,39 84,22 70,35" fill={acc} fillOpacity="0.55" />
            <path d="M30 62 C30 42 44 34 60 34 C76 34 90 42 90 62 C90 79 76 90 60 90 C44 90 30 79 30 62 Z" fill={`url(#${bodyGrad})`} stroke={acc} strokeWidth="1.6" />
            <path d="M36 68 Q60 58 84 68 C80 83 70 89 60 89 C50 89 40 83 36 68 Z" fill="#FFFFFF" fillOpacity="0.88" />
            {renderEyes(48, 72, 57, 4.1)}
            <polygon points="57,64 63,64 60,68" fill={eyeColor} />
            {/* Scarf */}
            <path d="M40 81 Q60 88 80 81" fill="none" stroke={acc} strokeWidth="5.5" strokeLinecap="round" />
          </g>
        );
      case 'crystal_turtle':
        return (
          <g>
            {/* Crystal Shell */}
            <ellipse cx="60" cy="68" rx="34" ry="22" fill={`url(#${bodyGrad})`} stroke={c2} strokeWidth="2.2" />
            <polygon points="60,48 76,58 72,76 48,76 44,58" fill={acc} fillOpacity="0.45" stroke="#FFFFFF" strokeWidth="1.3" />
            {/* Flippers */}
            <ellipse cx="32" cy="83" rx="9" ry="5" fill={c1} stroke={c2} strokeWidth="1.3" />
            <ellipse cx="88" cy="83" rx="9" ry="5" fill={c1} stroke={c2} strokeWidth="1.3" />
            {/* Head */}
            <circle cx="60" cy="48" r="18" fill={c2} stroke={c1} strokeWidth="2" />
            {renderEyes(52, 68, 46, 3.6)}
            <path d="M55 54 Q60 58 65 54" fill="none" stroke={eyeColor} strokeWidth="1.8" strokeLinecap="round" />
          </g>
        );
      case 'mini_bot':
        return (
          <g>
            {/* Antenna */}
            <line x1="60" y1="28" x2="60" y2="16" stroke={c1} strokeWidth="2.6" strokeLinecap="round" />
            <circle cx="60" cy="14" r="4.5" fill={acc} className={animate ? 'ml-v8-float-star' : ''} />
            {/* Chassis */}
            <rect x="30" y="30" width="60" height="46" rx="16" fill={`url(#${bodyGrad})`} stroke={c1} strokeWidth="2.2" />
            {/* Visor Screen */}
            <rect x="38" y="40" width="44" height="24" rx="8" fill="#090D1A" stroke={c1} strokeWidth="1.5" />
            {isSleepy ? (
              <g stroke={c1} strokeWidth="2.4" strokeLinecap="round">
                <line x1="45" y1="52" x2="53" y2="52" />
                <line x1="67" y1="52" x2="75" y2="52" />
              </g>
            ) : (
              <g className={animate ? 'ml-pet-blink' : ''}>
                <rect x="45" y="46" width="8" height="10" rx="3" fill={eyeColor} />
                <rect x="67" y="46" width="8" height="10" rx="3" fill={eyeColor} />
              </g>
            )}
            {/* Hover Thruster */}
            <rect x="42" y="79" width="36" height="10" rx="5" fill={c2} stroke={acc} strokeWidth="1.4" />
            <ellipse cx="60" cy="94" rx="14" ry="3.5" fill={c1} fillOpacity="0.55" className={animate ? 'ml-v8-breathe' : ''} />
          </g>
        );
      case 'star_unicorn':
        return (
          <g>
            {/* Golden Spiral Horn */}
            <polygon points="60,12 66,36 54,36" fill={acc} stroke="#FFFFFF" strokeWidth="1.2" />
            {/* Ears & Mane */}
            <polygon points="36,42 38,24 50,35" fill={c1} />
            <polygon points="84,42 82,24 70,35" fill={c1} />
            <path d="M32 54 C24 44 26 68 34 76" fill="none" stroke={acc} strokeWidth="5" strokeLinecap="round" />
            <ellipse cx="60" cy="63" rx="28" ry="27" fill={`url(#${bodyGrad})`} stroke="#FFFFFF" strokeWidth="1.8" />
            <ellipse cx="60" cy="75" rx="16" ry="11" fill={c2} />
            {renderEyes(48, 72, 56, 4.1)}
            <path d="M54 68 Q60 73 66 68" fill="none" stroke={eyeColor} strokeWidth="1.8" strokeLinecap="round" />
          </g>
        );
      case 'phoenix':
        return (
          <g>
            {/* Flame Wings */}
            <path d="M34 64 C10 52 8 28 24 22 C28 36 34 44 40 52 Z" fill={`url(#${wingGrad})`} className={animate ? 'ml-v8-wing-glide' : ''} />
            <path d="M86 64 C110 52 112 28 96 22 C92 36 86 44 80 52 Z" fill={`url(#${wingGrad})`} className={animate ? 'ml-v8-wing-glide' : ''} />
            {/* Crest feathers */}
            <path d="M60 16 L65 34 L60 30 L55 34 Z" fill={acc} />
            <ellipse cx="60" cy="62" rx="26" ry="28" fill={`url(#${bodyGrad})`} stroke={acc} strokeWidth="2" />
            <ellipse cx="60" cy="73" rx="15" ry="13" fill={acc} fillOpacity="0.82" />
            {renderEyes(50, 70, 54, 4)}
            <polygon points="60,58 65,64 60,68 55,64" fill="#FEF08A" stroke={c1} strokeWidth="1" />
          </g>
        );
      case 'jade_dragon':
        return (
          <g>
            {/* Antlers / Horns */}
            <path d="M44 36 C36 22 28 20 26 14 M76 36 C84 22 92 20 94 14" fill="none" stroke={acc} strokeWidth="3.2" strokeLinecap="round" />
            {/* Dragon Mane & Body */}
            <ellipse cx="60" cy="64" rx="29" ry="27" fill={`url(#${bodyGrad})`} stroke={acc} strokeWidth="2.1" />
            <path d="M42 78 Q60 88 78 78" fill="none" stroke={c2} strokeWidth="4" strokeLinecap="round" />
            {/* Wisdom Pearl */}
            <circle cx="60" cy="24" r="5.5" fill={acc} stroke="#FFFFFF" strokeWidth="1.2" className={animate ? 'ml-v8-float-star' : ''} />
            {renderEyes(48, 72, 56, 4.2)}
            <path d="M46 66 Q60 72 74 66" fill="none" stroke={acc} strokeWidth="2" strokeLinecap="round" />
          </g>
        );
      case 'cosmic_spirit':
      default:
        return (
          <g>
            {/* Orbiting planetary ring */}
            <ellipse cx="60" cy="64" rx="46" ry="14" fill="none" stroke={acc} strokeWidth="2.2" transform="rotate(-18 60 64)" className={animate ? 'ml-v8-breathe' : ''} />
            <circle cx="60" cy="62" r="28" fill={`url(#${bodyGrad})`} stroke={c2} strokeWidth="2" />
            <circle cx="46" cy="48" r="2.2" fill="#FFFFFF" opacity="0.8" />
            <circle cx="76" cy="46" r="1.8" fill={acc} />
            {renderEyes(49, 71, 60, 4.2)}
            <path d="M54 70 Q60 75 66 70" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
          </g>
        );
    }
  };

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${
        animate ? 'transition-transform duration-300' : ''
      } ${className}`}
      style={{ width: safeSize, height: safeSize }}
      title={`${pet.name} · ${stageInfo.label} (Cấp ${stage}${btRank > 1 ? ` · Đột phá ${btRank}` : ''})`}
      data-pet-id={pet.id}
      data-pet-species={species}
      data-pet-breakthrough={btRank}
    >
      {hasAura && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-1 rounded-full blur-md ${
            btRank >= 4 ? 'opacity-65' : 'opacity-45'
          } ${animate ? 'animate-pulse' : ''}`}
          style={{
            background:
              btRank >= 5
                ? `conic-gradient(from 0deg, ${acc}, #38BDF8, #C084FC, #FACC15, ${acc})`
                : `radial-gradient(circle, ${acc}, ${c1} 65%, transparent)`,
          }}
        />
      )}

      <svg
        viewBox="0 0 120 120"
        width={safeSize}
        height={safeSize}
        role="img"
        aria-label={pet.name}
        className={`relative z-10 h-full w-full overflow-visible ${
          animate && isCelebrating ? 'animate-bounce' : animate ? 'ml-pet-breathe' : ''
        }`}
      >
        <defs>
          <radialGradient id={bodyGrad} cx="35%" cy="28%" r="72%">
            <stop offset="0%" stopColor={c2} />
            <stop offset="52%" stopColor={c1} />
            <stop offset="100%" stopColor={c1} stopOpacity="0.92" />
          </radialGradient>
          <linearGradient id={wingGrad} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={acc} />
            <stop offset="100%" stopColor={c1} />
          </linearGradient>
          <linearGradient id={prismGrad} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="35%" stopColor="#A855F7" />
            <stop offset="70%" stopColor="#F472B6" />
            <stop offset="100%" stopColor="#FACC15" />
          </linearGradient>
        </defs>

        {/* Breakthrough Rank 2+: Orbital Rune Halo */}
        {btRank >= 2 && (
          <circle
            cx="60"
            cy="62"
            r="46"
            fill="none"
            stroke={btRank >= 5 ? `url(#${prismGrad})` : acc}
            strokeWidth={btRank >= 4 ? '2.2' : '1.4'}
            strokeDasharray="10 6"
            opacity="0.78"
            className={animate ? 'ml-v8-orbit-cw' : ''}
          />
        )}

        {/* Breakthrough Rank 5: Prismatic Sovereign Wings */}
        {btRank >= 5 && (
          <g className={animate ? 'ml-v8-wing-glide' : ''} opacity="0.88">
            <path d="M22 66 C2 50 2 22 22 18 C24 34 28 46 32 56 Z" fill={`url(#${prismGrad})`} />
            <path d="M98 66 C118 50 118 22 98 18 C96 34 92 46 88 56 Z" fill={`url(#${prismGrad})`} />
          </g>
        )}

        {/* Soft ground shadow */}
        <ellipse cx="60" cy="102" rx="26" ry="5.5" fill="#000000" fillOpacity="0.22" />

        {/* Main Pet Character */}
        <g transform={`translate(60 62) scale(${Math.min(1.12, stageInfo.scale)}) translate(-60 -62)`}>
          {renderSpeciesBody()}
        </g>

        {/* Breakthrough Rank 4+: Sovereign Golden Crown */}
        {btRank >= 4 && (
          <path
            d="M47 22 L51 11 L56 17 L60 8 L64 17 L69 11 L73 22 Z"
            fill={btRank >= 5 ? `url(#${prismGrad})` : '#FACC15'}
            stroke="#FFFFFF"
            strokeWidth="1"
            strokeLinejoin="round"
            className={animate ? 'ml-v8-float-star' : ''}
          />
        )}

        {/* Breakthrough Rank 3+ or Celebrating Sparkles */}
        {(btRank >= 3 || isCelebrating) && (
          <g className={animate ? 'ml-v8-float-star' : ''}>
            <path d="M20 28 L22 22 L24 28 L30 30 L24 32 L22 38 L20 32 L14 30 Z" fill="#FEF08A" />
            <path d="M98 26 L99.5 21 L101 26 L106 27.5 L101 29 L99.5 34 L98 29 L93 27.5 Z" fill="#38BDF8" />
          </g>
        )}

        {/* Sleepy Floating Zzz */}
        {isSleepy && (
          <g className={animate ? 'ml-pet-zzz' : ''} fill={acc} fontFamily="ui-sans-serif, system-ui, sans-serif" fontWeight="800">
            <text x="84" y="34" fontSize="11" opacity="0.9">Z</text>
            <text x="94" y="24" fontSize="9" opacity="0.72">z</text>
            <text x="102" y="16" fontSize="7.5" opacity="0.55">z</text>
          </g>
        )}
      </svg>
    </div>
  );
};

export default StudyPetRenderer;
