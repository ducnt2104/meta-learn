import { describe, expect, it } from 'vitest';
import {
  ENGINE_LABELS,
  SHOP_V5_SECTIONS,
  categoryToV5Section,
  computeUpgradeTierCost,
} from '@/catalog/shopTaxonomy';
import { FOCUS_BGM_CATALOG_16_FALLBACK, AMBIENT_MODES_META } from '@/effects/bgmEngine';
import { SFX_PACKS_CATALOG_8 } from '@/effects/soundEngine';

type NodeFsModule = {
  readFileSync(filePath: string, encoding: 'utf-8'): string;
  existsSync(filePath: string): boolean;
};
type NodePathModule = {
  resolve(...paths: string[]): string;
  dirname(filePath: string): string;
  join(...paths: string[]): string;
};
type NodeUrlModule = {
  fileURLToPath(url: string): string;
};

const loadNodeBuiltin = async <T>(specifier: string): Promise<T> =>
  (await import(/* @vite-ignore */ specifier)) as T;

const fs = await loadNodeBuiltin<NodeFsModule>('node:fs');
const path = await loadNodeBuiltin<NodePathModule>('node:path');
const { fileURLToPath } = await loadNodeBuiltin<NodeUrlModule>('node:url');

const FRONTEND_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('MetaLearn AI v5.0 — Shop Separation, Clean Vietnamese UI, MLD & Audio', () => {
  it('enforces exact 4 canonical shop sections with strict non-leaking category mapping', () => {
    const ids = SHOP_V5_SECTIONS.map((s) => s.id);
    expect(ids).toEqual(['profile_prestige', 'vip_fx_themes', 'audio_bgm', 'mld_vault']);

    expect(categoryToV5Section('avatars')).toBe('profile_prestige');
    expect(categoryToV5Section('avatar_frames')).toBe('profile_prestige');
    expect(categoryToV5Section('banners')).toBe('profile_prestige');
    expect(categoryToV5Section('titles')).toBe('profile_prestige');
    expect(categoryToV5Section('chat_bubbles')).toBe('profile_prestige');

    expect(categoryToV5Section('themes')).toBe('vip_fx_themes');
    expect(categoryToV5Section('backgrounds')).toBe('vip_fx_themes');
    expect(categoryToV5Section('animated_themes')).toBe('vip_fx_themes');
    expect(categoryToV5Section('exam_theme')).toBe('vip_fx_themes');

    expect(categoryToV5Section('bgm_packs')).toBe('audio_bgm');
    expect(categoryToV5Section('sound_packs')).toBe('audio_bgm');

    expect(categoryToV5Section('mld_vault_exclusive')).toBe('mld_vault');
    expect(categoryToV5Section('upgrade_stones')).toBe('mld_vault');
    expect(categoryToV5Section('study_perks')).toBe('mld_vault');
  });

  it('removes all forbidden technical labels from ENGINE_LABELS and Shop UI components', () => {
    const forbidden = ['Canvas 2D', 'Mô hình 3D', 'WebGL2 Shader', '3D GLB', 'SVG Vector', 'Web Audio Synth'];
    for (const label of Object.values(ENGINE_LABELS)) {
      for (const bad of forbidden) {
        expect(label).not.toContain(bad);
      }
    }

    const uiFiles = [
      'src/catalog/shopTaxonomy.ts',
      'src/effects/Shop3DPreview.tsx',
      'src/components/shop/Phase2ExpansionCard.tsx',
      'src/components/shop/V3ShopItemCard.tsx',
      'src/pages/ShopPage.tsx',
    ];
    for (const rel of uiFiles) {
      const src = fs.readFileSync(path.join(FRONTEND_ROOT, rel), 'utf-8');
      expect(src).not.toContain('Canvas 2D');
      expect(src).not.toContain('Mô hình 3D');
      expect(src).not.toContain('WebGL2 Shader');
    }
  });

  it('uses MLD (Kim Cương Tri Thức) instead of MLG in user-facing UI labels', () => {
    const mldFiles = [
      'src/components/CoinWalletBadge.tsx',
      'src/pages/ShopPage.tsx',
      'src/pages/QuestsPage.tsx',
    ];
    for (const rel of mldFiles) {
      const src = fs.readFileSync(path.join(FRONTEND_ROOT, rel), 'utf-8');
      expect(src).not.toMatch(/\bMLG\b/);
      expect(src).not.toContain('Ngọc Tri Thức');
    }
    const modalSrc = fs.readFileSync(path.join(FRONTEND_ROOT, 'src/components/EconomyInfoModal.tsx'), 'utf-8');
    expect(modalSrc).toContain('Kim Cương Tri Thức (MLD)');
    expect(modalSrc).toContain('Giá trị & Cách kiếm MLD');
  });

  it('computes Evolution Tier 1 -> 7 Siêu Việt (SSS) upgrade costs in MLC + MLD per v9.0 Anti-Inflation Curve', () => {
    const t2 = computeUpgradeTierCost(1, 'mythic');
    expect(t2).not.toBeNull();
    expect(t2?.toTier).toBe(2);
    expect(t2?.mlc).toBe(800);
    expect(t2?.mld).toBe(0);

    const t3 = computeUpgradeTierCost(2, 'mythic');
    expect(t3).not.toBeNull();
    expect(t3?.toTier).toBe(3);
    expect(t3?.mlc).toBe(2400);
    expect(t3?.mld).toBe(10);

    const t4 = computeUpgradeTierCost(3, 'mythic');
    expect(t4).not.toBeNull();
    expect(t4?.toTier).toBe(4);
    expect(t4?.mlc).toBe(6500);
    expect(t4?.mld).toBe(35);

    const t5 = computeUpgradeTierCost(4, 'mythic');
    expect(t5).not.toBeNull();
    expect(t5?.toTier).toBe(5);
    expect(t5?.mlc).toBe(16000);
    expect(t5?.mld).toBe(95);

    const t6 = computeUpgradeTierCost(5, 'mythic');
    expect(t6).not.toBeNull();
    expect(t6?.toTier).toBe(6);
    expect(t6?.mlc).toBe(38000);
    expect(t6?.mld).toBe(240);

    const t7 = computeUpgradeTierCost(6, 'mythic');
    expect(t7).not.toBeNull();
    expect(t7?.toTier).toBe(7);
    expect(t7?.mlc).toBe(85000);
    expect(t7?.mld).toBe(520);

    const max = computeUpgradeTierCost(7, 'mythic');
    expect(max).toBeNull();
  });

  it('ships 16 distinct focus BGM soundscapes, 8 SFX packs, and off-main-thread AudioWorklet', () => {
    expect(FOCUS_BGM_CATALOG_16_FALLBACK.length).toBe(16);
    expect(new Set(FOCUS_BGM_CATALOG_16_FALLBACK.map((t) => t.id)).size).toBe(16);
    expect(AMBIENT_MODES_META.length).toBeGreaterThanOrEqual(8);

    expect(SFX_PACKS_CATALOG_8.length).toBe(8);
    expect(new Set(SFX_PACKS_CATALOG_8.map((p) => p.id)).size).toBe(8);

    const workletPath = path.join(FRONTEND_ROOT, 'public', 'audio-dsp.worklet.js');
    expect(fs.existsSync(workletPath)).toBe(true);
    const workletSrc = fs.readFileSync(workletPath, 'utf-8');
    expect(workletSrc).toContain('registerProcessor');
    expect(workletSrc).toContain('metalearn-ambient-dsp');
  });

  it('preserves PWA network-only /api/ rules and Hard Maintenance Gate mount', () => {
    const swSrc = fs.readFileSync(path.join(FRONTEND_ROOT, 'public', 'sw.js'), 'utf-8');
    expect(swSrc).toContain("url.pathname.startsWith('/api/')");

    const appSrc = fs.readFileSync(path.join(FRONTEND_ROOT, 'src', 'App.tsx'), 'utf-8');
    expect(appSrc).toContain('MaintenanceGate');

    const viteSrc = fs.readFileSync(path.join(FRONTEND_ROOT, 'vite.config.ts'), 'utf-8');
    expect(viteSrc).toContain("base: '/'");
    expect(viteSrc).toContain('wasm-runtime');
  });
});
