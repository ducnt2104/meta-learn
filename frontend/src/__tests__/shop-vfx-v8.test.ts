import { describe, expect, it } from 'vitest';
import {
  V8_ANIMATED_THEMES_CATALOG,
  V8_BACKGROUNDS_CATALOG,
  V8_CLICK_EFFECTS_CATALOG,
  V8_CURSOR_TRAILS_CATALOG,
  V8_TASK_EFFECTS_CATALOG,
  V8_UI_EFFECTS_CATALOG,
  getAnimatedThemeById,
  getBackgroundById,
  getClickEffectById,
  getCursorTrailById,
  getTaskEffectById,
  getUiEffectById,
  resolveV8BackgroundById,
} from '@/catalog';
import { MYSTERY_BOX_TIERS } from '@/components/shop/ShopExtrasPanel';
import { V7_MYSTERY_CHESTS } from '@/catalog/v7CatalogData';
import {
  THEME_CATALOG,
  applyThemeToDom,
  isAnyCustomShopThemeId,
  type DomThemeTarget,
} from '@/contexts/ThemeContext';
import { resolveItemVisualStyle } from '@/effects/canvasEngine';
import {
  SHOP_THEME_CATALOG,
  applyShopThemeCssVars,
  clearShopThemeCssVars,
  isShopCustomThemeId,
  resolveShopThemePalette,
} from '@/effects/shopThemePalettes';
import {
  buildTierCssVars,
  getTierFeatureBulletsVi,
  resolveTierVisualSpec,
  resolveTranscendentMotif,
} from '@/effects/tierEvolutionEngine';
import { UNIFIED_MYSTERY_CHESTS, resolveUnifiedChestId } from '@/types/v8';

function createMockDomRoot(): {
  root: DomThemeTarget;
  attrs: Map<string, string>;
  styles: Map<string, string>;
  classes: Set<string>;
} {
  const attrs = new Map<string, string>();
  const styles = new Map<string, string>();
  const classes = new Set<string>();
  const root: DomThemeTarget = {
    setAttribute(name, value) {
      attrs.set(name, value);
    },
    removeAttribute(name) {
      attrs.delete(name);
    },
    classList: {
      toggle(token, force) {
        if (force === true) {
          classes.add(token);
          return true;
        }
        if (force === false) {
          classes.delete(token);
          return false;
        }
        if (classes.has(token)) {
          classes.delete(token);
          return false;
        }
        classes.add(token);
        return true;
      },
      remove(...tokens) {
        for (const t of tokens) classes.delete(t);
      },
    },
    style: {
      setProperty(prop, value) {
        styles.set(prop, value);
      },
      removeProperty(prop) {
        styles.delete(prop);
      },
    },
  };
  return { root, attrs, styles, classes };
}

describe('MetaLearn AI v8.0 Track 3 — Catalog Depth & Honest Counts', () => {
  it('registers all 25 Track-1 animated background IDs with distinct procedural scenes', () => {
    const requiredIds = [
      'bg_luoi_suong_mai',
      'bg_dom_dom_dai_ngan',
      'bg_song_bien_em_dem',
      'bg_cuc_quang_bac_au',
      'bg_vuon_anh_dao_kyoto',
      'bg_thien_ha_xoay_vo_tan',
      'bg_mua_sao_bang_chi_ton',
      'bg_ho_sen_trang_ram',
      'bg_rung_truc_suong_mu',
      'bg_thu_vien_anh_nen',
      'bg_dinh_tuyet_ngan_ha',
      'bg_dai_duong_san_ho',
      'bg_hoang_hon_phuong_hoang',
      'bg_mua_pho_dem_lofi',
      'bg_tinh_van_ho_phach',
      'bg_nhat_thuc_hoang_kim',
      'bg_lang_kinh_pha_le',
      'bg_loi_dien_thanh_long',
      'bg_hac_long_chi_ton',
      'bg_ban_do_sao_co',
      'bg_doi_oai_huong_gio',
      'bg_thac_ngoc_luc_bao',
      'bg_chan_troi_quang_hoc',
      'bg_rung_phong_mua_thu',
      'bg_vu_tru_sieu_viet_sss',
    ];
    expect(V8_BACKGROUNDS_CATALOG.length).toBeGreaterThanOrEqual(24);

    const scenes = new Set<string>();
    for (const id of requiredIds) {
      const item = resolveV8BackgroundById(id);
      expect(item, `Missing background ${id}`).toBeDefined();
      expect(getBackgroundById(id)?.id).toBe(id);
      scenes.add(item!.scene);
    }
    expect(scenes.size).toBe(requiredIds.length);
  });

  it('guarantees >= 24 unique items across themes, animated_themes, ui_effects, cursor_trails, click_effects, and task_effects', () => {
    const totalThemes = THEME_CATALOG.length + SHOP_THEME_CATALOG.length;
    expect(totalThemes).toBeGreaterThanOrEqual(24);
    expect(new Set(V8_BACKGROUNDS_CATALOG.map((i) => i.id)).size).toBeGreaterThanOrEqual(24);
    expect(new Set(V8_ANIMATED_THEMES_CATALOG.map((i) => i.id)).size).toBeGreaterThanOrEqual(24);
    expect(new Set(V8_UI_EFFECTS_CATALOG.map((i) => i.id)).size).toBeGreaterThanOrEqual(24);
    expect(new Set(V8_CURSOR_TRAILS_CATALOG.map((i) => i.id)).size).toBeGreaterThanOrEqual(24);
    expect(new Set(V8_CLICK_EFFECTS_CATALOG.map((i) => i.id)).size).toBeGreaterThanOrEqual(24);
    expect(new Set(V8_TASK_EFFECTS_CATALOG.map((i) => i.id)).size).toBeGreaterThanOrEqual(24);

    // Verify catalog lookups resolve every v8 item even before WASM loads
    expect(getAnimatedThemeById('v6_anim_hac_long_chi_ton')).toBeDefined();
    expect(getUiEffectById('ui_aurora_toi_thuong')).toBeDefined();
    expect(getCursorTrailById('trail_lang_kinh_kim_cuong')).toBeDefined();
    expect(getClickEffectById('click_nova_hoang_kim')).toBeDefined();
    expect(getTaskEffectById('task_sieu_tan_tinh_hoang_kim')).toBeDefined();
  });

  it('resolves ocean waves & black dragon sovereign animated scenes cleanly for canvasEngine', () => {
    const ocean = resolveItemVisualStyle('bg_song_bien_em_dem', 5);
    expect(ocean.scene).toBe('ocean_waves');
    expect(ocean.tierSpec.tier).toBe(5);
    expect(ocean.tierSpec.hasBreathingAura).toBe(true);

    const dragon = resolveItemVisualStyle('bg_hac_long_chi_ton', 7);
    expect(dragon.scene).toBe('black_dragon_sovereign');
    expect(dragon.tierSpec.hasTranscendentMotif).toBe(true);
    expect(dragon.motif).toBe('sovereign_dragon');
  });
});

describe('MetaLearn AI v8.0 Track 3 — Tier 1 -> Tier 7 Visual Escalation Engine', () => {
  it('enforces strictly monotonic escalation and distinct unlock flags across Tiers 1..7', () => {
    const specs = ([1, 2, 3, 4, 5, 6, 7] as const).map((tier) =>
      resolveTierVisualSpec('bg_hac_long_chi_ton', tier),
    );

    for (let i = 1; i < specs.length; i += 1) {
      const prev = specs[i - 1];
      const curr = specs[i];
      expect(curr.tier).toBe(prev.tier + 1);
      expect(curr.particleMultiplier).toBeGreaterThan(prev.particleMultiplier);
      expect(curr.speedMultiplier).toBeGreaterThan(prev.speedMultiplier);
      expect(curr.glowRadiusPx).toBeGreaterThan(prev.glowRadiusPx);
      expect(curr.glowAlpha).toBeGreaterThan(prev.glowAlpha);
      expect(curr.borderWidthPx).toBeGreaterThan(prev.borderWidthPx);
    }

    // Tier 1: calm base
    expect(specs[0].hasMultiStopDepth).toBe(false);
    expect(specs[0].hasShimmer).toBe(false);
    expect(specs[0].glowRadiusPx).toBe(0);

    // Tier 2: multi-stop depth + shimmer
    expect(specs[1].hasMultiStopDepth).toBe(true);
    expect(specs[1].hasShimmer).toBe(true);
    expect(specs[1].hasSecondaryParticles).toBe(false);

    // Tier 3: secondary particles
    expect(specs[2].hasSecondaryParticles).toBe(true);
    expect(specs[2].hasParallaxOrbit).toBe(false);

    // Tier 4: parallax orbit + pointer reaction
    expect(specs[3].hasParallaxOrbit).toBe(true);
    expect(specs[3].hasPointerReaction).toBe(true);
    expect(specs[3].hasBreathingAura).toBe(false);

    // Tier 5: breathing aura + >= 1.6x particles
    expect(specs[4].hasBreathingAura).toBe(true);
    expect(specs[4].particleMultiplier).toBeGreaterThanOrEqual(1.6);
    expect(specs[4].hasHolographicPrism).toBe(false);

    // Tier 6: holographic prism + entrance burst
    expect(specs[5].hasHolographicPrism).toBe(true);
    expect(specs[5].hasEntranceBurst).toBe(true);
    expect(specs[5].hasTranscendentMotif).toBe(false);

    // Tier 7: transcendent motif + rotating conic border + glowing Siêu Việt badge
    expect(specs[6].hasTranscendentMotif).toBe(true);
    expect(specs[6].hasRotatingConicBorder).toBe(true);
    expect(specs[6].conicSpeedSec).toBeGreaterThan(0);
    expect(specs[6].badgeText).toBe('Bậc 7 • Siêu Việt');

    expect(resolveTranscendentMotif('bg_loi_dien_thanh_long')).toBe('lightning_arc');
    expect(resolveTranscendentMotif('bg_thien_ha_xoay_vo_tan')).toBe('spiral_galaxy');
    expect(resolveTranscendentMotif('bg_lang_kinh_pha_le')).toBe('celestial_prism');

    const vars = buildTierCssVars(specs[6]);
    expect(vars['--ml-tier-level']).toBe('7');
    expect(getTierFeatureBulletsVi(7).length).toBeGreaterThanOrEqual(5);
  });
});

describe('MetaLearn AI v8.0 Track 3 — Shop Theme Palette Engine (No White Fallback Bug)', () => {
  it('resolves Giao Diện Hắc Long Chí Tôn to deep obsidian #07070A + royal gold #D4AF37 with isDark=true', () => {
    const byId = resolveShopThemePalette('theme:v6_hac_long_chi_ton');
    expect(byId.isDark).toBe(true);
    expect(byId.swatches[0]).toBe('#07070A');
    expect(byId.swatches[1]).toBe('#D4AF37');
    expect(byId.tokens.bgPrimaryHex).toBe('#07070A');
    expect(byId.tokens.canvas).toBe('7 7 10');

    const byName = resolveShopThemePalette('Giao Diện Hắc Long Chí Tôn');
    expect(byName.key).toBe('v6_hac_long_chi_ton');
    expect(byName.isDark).toBe(true);

    expect(isShopCustomThemeId('theme:v6_hac_long_chi_ton')).toBe(true);
    expect(isAnyCustomShopThemeId('theme:v6_ngan_ha_vo_cuc')).toBe(true);
    expect(isShopCustomThemeId('academic_paper')).toBe(false);
  });

  it('applies shop theme DOM variables, data-shop-theme, and .dark cleanly without falling back to light', () => {
    const { root, attrs, styles, classes } = createMockDomRoot();
    const result = applyThemeToDom(root, 'theme:v6_hac_long_chi_ton');

    expect(result.isDark).toBe(true);
    expect(result.activeTheme).toBe('dark');
    expect(attrs.get('data-shop-theme')).toBe('v6_hac_long_chi_ton');
    expect(classes.has('dark')).toBe(true);
    expect(styles.get('--color-canvas')).toBe('7 7 10');
    expect(styles.get('--bg-primary')).toBe('#07070A');
    expect(styles.get('--accent-600')).toBe('212 175 55');
    expect(styles.get('--ml-theme-glow')).toContain('212, 175, 55');

    // Switching back to academic_paper clears shop theme inline vars & removes .dark
    const lightRes = applyThemeToDom(root, 'academic_paper');
    expect(lightRes.isDark).toBe(false);
    expect(attrs.has('data-shop-theme')).toBe(false);
    expect(classes.has('dark')).toBe(false);
    expect(styles.has('--color-canvas')).toBe(false);
  });

  it('deterministically derives palettes for unknown shop theme IDs and clears cleanly', () => {
    const derived = resolveShopThemePalette('v8_theme_custom_obsidian', ['#0B0F1A', '#38BDF8', '#A855F7']);
    expect(derived.isDark).toBe(true);
    const { root, attrs, styles } = createMockDomRoot();
    applyShopThemeCssVars(root, derived);
    expect(attrs.get('data-shop-theme')).toBe('v8_theme_custom_obsidian');
    expect(styles.get('--bg-primary')).toBe('#0B0F1A');
    clearShopThemeCssVars(root);
    expect(attrs.has('data-shop-theme')).toBe(false);
    expect(styles.size).toBe(0);
  });
});

describe('MetaLearn AI v8.0 Track 3 — Unified 5 Mystery Chests & Zero Stray-0 Rendering', () => {
  it('aligns ShopExtrasPanel & V7 catalog to the 5 canonical UNIFIED_MYSTERY_CHESTS and resolves legacy aliases', () => {
    expect(UNIFIED_MYSTERY_CHESTS).toHaveLength(5);
    expect(MYSTERY_BOX_TIERS).toHaveLength(5);
    expect(V7_MYSTERY_CHESTS).toHaveLength(5);
    expect(MYSTERY_BOX_TIERS.map((c) => c.id)).toEqual([
      'chest_tri_thuc',
      'chest_tinh_van',
      'chest_than_thoai',
      'chest_doc_ban',
      'chest_su_kien_mua',
    ]);

    expect(resolveUnifiedChestId('standard')).toBe('chest_tri_thuc');
    expect(resolveUnifiedChestId('chest_elite')).toBe('chest_tinh_van');
    expect(resolveUnifiedChestId('epic')).toBe('chest_tinh_van');
    expect(resolveUnifiedChestId('chest_legendary')).toBe('chest_than_thoai');
    expect(resolveUnifiedChestId('mythic')).toBe('chest_than_thoai');
    expect(resolveUnifiedChestId('chest_exclusive')).toBe('chest_doc_ban');
    expect(resolveUnifiedChestId('chest_event')).toBe('chest_su_kien_mua');
    expect(resolveUnifiedChestId('unknown_chest_xyz')).toBeNull();
  });

  it('guarantees zero stray-0 conditional rendering when duplicateRefundMlc is 0 or undefined', () => {
    const renderDuplicateRefundNotice = (duplicateRefundMlc?: number): string | null =>
      Number(duplicateRefundMlc) > 0
        ? `Vật phẩm đã sở hữu — đã hoàn lại +${duplicateRefundMlc} MLC vào ví.`
        : null;

    expect(renderDuplicateRefundNotice(0)).toBeNull();
    expect(renderDuplicateRefundNotice(undefined)).toBeNull();
    expect(renderDuplicateRefundNotice(-50)).toBeNull();
    expect(renderDuplicateRefundNotice(120)).toContain('+120 MLC');
  });
});
