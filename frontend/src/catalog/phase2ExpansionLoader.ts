import type { Rarity } from './types';
import { inferStyleTagFromText, type Phase2ExpansionItem, type StyleTagId } from './shopTaxonomy';
import { PHASE2_EXPANSION_ITEMS } from './wasmCatalog';

const expansionById = new Map<string, Phase2ExpansionItem>();
for (const it of PHASE2_EXPANSION_ITEMS) {
  expansionById.set(it.id, it);
  if (it.id.startsWith('theme:')) {
    expansionById.set(it.id.slice(6), it);
  } else if (it.category === 'themes') {
    expansionById.set(`theme:${it.id}`, it);
  }
}

const STYLE_PALETTES: Record<StyleTagId, [string, string, string]> = {
  galaxy: ['#312E81', '#7C3AED', '#22D3EE'],
  classic: ['#1E3A8A', '#D97706', '#FDE68A'],
  cyberpunk: ['#090D1F', '#EC4899', '#00F5D4'],
  nature: ['#064E3B', '#10B981', '#A3E635'],
  minimal: ['#334155', '#64748B', '#E2E8F0'],
  anime: ['#831843', '#F472B6', '#38BDF8'],
  ocean: ['#0C4A6E', '#0EA5E9', '#2DD4BF'],
  fire: ['#7F1D1D', '#EF4444', '#FACC15'],
  crystal: ['#164E63', '#67E8F9', '#C084FC'],
  retro: ['#3B0764', '#F97316', '#FDE047'],
};

const DARK_STYLES = new Set<StyleTagId>(['galaxy', 'cyberpunk', 'ocean', 'fire', 'crystal', 'retro']);

export function isPhase2ItemId(id?: string | null): boolean {
  return Boolean(id && id.includes('_p2_'));
}

export function subscribePhase2Expansion(_listener: () => void): () => void {
  return () => {};
}

export async function loadPhase2ExpansionItems(): Promise<Phase2ExpansionItem[]> {
  return PHASE2_EXPANSION_ITEMS;
}

export function getCachedPhase2ExpansionItems(): Phase2ExpansionItem[] {
  return PHASE2_EXPANSION_ITEMS;
}

export function getCachedPhase2ItemById(id?: string | null): Phase2ExpansionItem | undefined {
  if (!id) return undefined;
  return (
    expansionById.get(id) ??
    (id.startsWith('theme:') ? expansionById.get(id.slice(6)) : expansionById.get(`theme:${id}`))
  );
}

export interface Phase2VisualMeta {
  id: string;
  name: string;
  colors: [string, string, string];
  style: StyleTagId;
  rarity: Rarity;
  isDark: boolean;
}

export function resolvePhase2VisualMeta(id: string): Phase2VisualMeta {
  const loaded = getCachedPhase2ItemById(id);
  if (loaded) {
    return {
      id: loaded.id,
      name: loaded.name,
      colors: loaded.colors,
      style: loaded.style,
      rarity: loaded.rarity,
      isDark: DARK_STYLES.has(loaded.style),
    };
  }
  const style = inferStyleTagFromText(id.replace(/_/g, ' '));
  const bare = id.replace(/^theme:/, '').replace(/^[a-z]+_p2_/, '').replace(/_\d+$/, '');
  const name = bare
    .split('_')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
  return {
    id,
    name: name || id,
    colors: STYLE_PALETTES[style] ?? STYLE_PALETTES.classic,
    style,
    rarity: 'rare',
    isDark: DARK_STYLES.has(style),
  };
}
