import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  PETS_CATALOG,
  getPetById,
  type PetSpecies,
  type StudyPetItem,
} from '@/catalog';
import {
  isPhase2ItemId,
  resolvePhase2VisualMeta,
  subscribePhase2Expansion,
} from '@/catalog/phase2ExpansionLoader';
import { getWasmSync } from '@/lib/wasmRuntime';

export type PetMood = 'happy' | 'focused' | 'celebrating' | 'sleepy' | 'encouraging';

export interface StudyPetRendererProps {
  petId?: string | null;
  xp?: number;
  mood?: PetMood;
  size?: number;
  reduceMotion?: boolean;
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

export function resolvePetOrPhase2(petId?: string | null): StudyPetItem {
  const legacy = getPetById(petId);
  if (legacy) return legacy;
  if (petId && isPhase2ItemId(petId)) {
    const meta = resolvePhase2VisualMeta(petId);
    const base = PETS_CATALOG[0];
    return {
      id: petId,
      name: meta.name,
      description: `Linh thú đồng hành phong cách ${meta.style}.`,
      category: 'pets',
      rarity: meta.rarity,
      price: 0,
      config: {
        species: STYLE_TO_SPECIES[meta.style] ?? 'cosmic_spirit',
        primaryColor: meta.colors[0],
        secondaryColor: meta.colors[2],
        accentColor: meta.colors[1],
        eyeColor: '#0F172A',
        studyQuirk: 'Đồng hành cùng bạn chinh phục mục tiêu mỗi ngày.',
        stages: base.config.stages,
      },
    };
  }
  return PETS_CATALOG[0];
}

interface RenderedPetPayload {
  svg: string;
  name: string;
  stage: number;
  stage_label: string;
  aura_glow: boolean;
  primary_color: string;
  accent_color: string;
}

export const StudyPetRenderer: React.FC<StudyPetRendererProps> = ({
  petId,
  xp = 0,
  mood = 'happy',
  size = 84,
  reduceMotion = false,
  className = '',
}) => {
  const gradId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [, setRev] = useState(0);
  useEffect(() => {
    if (!isPhase2ItemId(petId)) return;
    return subscribePhase2Expansion(() => setRev((r) => r + 1));
  }, [petId]);

  const rendered = useMemo(
    () =>
      JSON.parse(
        getWasmSync().svg_render_pet(
          petId || '',
          BigInt(Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0))),
          mood,
          Math.max(24, Math.round(size)),
          Boolean(reduceMotion),
          gradId,
        ),
      ) as RenderedPetPayload,
    [petId, xp, mood, size, reduceMotion, gradId],
  );

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${
        !reduceMotion ? 'transition-transform duration-300' : ''
      } ${className}`}
      style={{ width: size, height: size }}
      title={`${rendered.name} · ${rendered.stage_label} (Cấp ${rendered.stage})`}
    >
      {rendered.aura_glow && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-1 rounded-full blur-md opacity-45 ${
            !reduceMotion ? 'animate-pulse' : ''
          }`}
          style={{
            background: `radial-gradient(circle, ${rendered.accent_color}, ${rendered.primary_color} 65%, transparent)`,
          }}
        />
      )}
      <div
        className={`relative z-10 h-full w-full ${
          !reduceMotion && mood === 'celebrating' ? 'animate-bounce' : ''
        }`}
        dangerouslySetInnerHTML={{ __html: rendered.svg }}
      />
    </div>
  );
};

export default StudyPetRenderer;
