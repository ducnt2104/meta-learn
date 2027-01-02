import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  AVATARS_CATALOG,
  AVATAR_FRAMES_CATALOG,
  BANNERS_CATALOG,
  PETS_CATALOG,
  STICKERS_CATALOG,
  TITLES_CATALOG,
} from '@/catalog';
import {
  FALLBACK_STUDY_PET,
  GENERIC_BROKEN_DESCRIPTION,
  safeNormalizeShopItem,
  safeResolvePetSpec,
  sanitizeShopDescription,
} from '@/catalog/safeItemMapper';
import {
  PET_BREAKTHROUGH_COSTS,
  PRESET_SLOT_UNLOCK_COSTS_MLD,
  V9_AVATARS_CATALOG,
  V9_PETS_CATALOG,
  V9_STICKERS_CATALOG,
} from '@/catalog/v9CuratedCatalog';
import { evaluateSetResonance } from '@/catalog/setResonance';
import { computeUpgradeTierCost } from '@/catalog/shopTaxonomy';
import { computeAntiOrphanPagination } from '@/components/shop/ShopPaginationBar';
import { TitleRenderer, UserAvatarWithFrame } from '@/effects/AvatarRenderer';
import { StudyPetRenderer, resolvePetOrPhase2 } from '@/effects/StudyPetRenderer';
import {
  applyShopThemeCssVars,
  clearShopThemeCssVars,
  hexToRgbTuple,
  resolveCompanionBackgroundForShopTheme,
  resolveShopThemePalette,
} from '@/effects/shopThemePalettes';
import { vfxScheduler } from '@/effects/vfxScheduler';
import { buildCloudinarySrcSet, optimizeCloudinaryUrl } from '@/lib/cloudinary';
import { computeOfflineBackoffMs } from '@/lib/offlineQueue';
import { realtimeWs } from '@/lib/ws';

function hexLuminance(hex: string): number {
  const [r, g, b] = hexToRgbTuple(hex);
  const norm = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * norm[0] + 0.7152 * norm[1] + 0.0722 * norm[2];
}

describe('MetaLearn AI v9.0 — 3-Tier Eval Suite', () => {
  describe('Tier 1 — Happy Path (Expanded Catalog, 7-Tier VFX, SSS Themes, Resonance, Cloudinary)', () => {
    it('hydrates all v9 shop categories synchronously at Frame 1 with unique Vietnamese descriptions', () => {
      expect(AVATARS_CATALOG.length).toBeGreaterThanOrEqual(24);
      expect(AVATAR_FRAMES_CATALOG.length).toBeGreaterThanOrEqual(28);
      expect(BANNERS_CATALOG.length).toBeGreaterThanOrEqual(24);
      expect(TITLES_CATALOG.length).toBeGreaterThanOrEqual(24);
      expect(STICKERS_CATALOG.length).toBeGreaterThanOrEqual(16);
      expect(PETS_CATALOG.length).toBeGreaterThanOrEqual(16);

      const avatarArchetypes = new Set(V9_AVATARS_CATALOG.map((a) => a.archetype));
      expect(avatarArchetypes.size).toBe(24);

      for (const list of [V9_AVATARS_CATALOG, V9_STICKERS_CATALOG, V9_PETS_CATALOG]) {
        for (const item of list) {
          expect(item.id.length).toBeGreaterThan(2);
          expect(item.description.trim().length).toBeGreaterThan(10);
          expect(item.description).not.toContain(GENERIC_BROKEN_DESCRIPTION);
        }
      }
    });

    it('renders 7 unmistakably distinct visual tiers (Bậc 1 -> Bậc 7 · Siêu Việt) in TitleRenderer', () => {
      const outputs = [1, 2, 3, 4, 5, 6, 7].map((tier) =>
        renderToStaticMarkup(
          React.createElement(TitleRenderer, {
            titleId: 'v8_title_huyen_thoai_metalearn',
            tier,
          })
        )
      );

      for (let tier = 1; tier <= 7; tier += 1) {
        expect(outputs[tier - 1]).toContain(`ml-title-tier-${tier}`);
        expect(outputs[tier - 1]).toContain(`data-title-tier="${tier}"`);
      }
      // Tier 7 includes sovereign wings and B7★ badge
      expect(outputs[6]).toContain('༺');
      expect(outputs[6]).toContain('༻');
      expect(outputs[6]).toContain('B7★');
      // All 7 outputs are visually distinct
      expect(new Set(outputs).size).toBe(7);
    });

    it('renders 24 bespoke SVG avatars without WASM and optimizes Cloudinary custom avatar URLs', () => {
      const scholarHtml = renderToStaticMarkup(
        React.createElement(UserAvatarWithFrame, {
          avatarId: 'avatar_hoc_gia_lam_ngoc',
          frameId: 'v9_frame_vuong_mien_thien_ha',
          frameTier: 7,
          size: 64,
        })
      );
      const samuraiHtml = renderToStaticMarkup(
        React.createElement(UserAvatarWithFrame, {
          avatarId: 'avatar_cyber_samurai',
          frameId: 'v9_frame_da_giac_hud',
          size: 64,
        })
      );
      expect(scholarHtml).toContain('data-avatar-archetype="scholar_glasses"');
      expect(samuraiHtml).toContain('data-avatar-archetype="cyber_samurai"');
      expect(scholarHtml).not.toEqual(samuraiHtml);

      const rawCloud = 'https://res.cloudinary.com/metalearn/image/upload/v12345/avatars/u1.png';
      const opt = optimizeCloudinaryUrl(rawCloud, { width: 128, height: 128, crop: 'fill' });
      expect(opt).toContain('f_auto,q_auto:good,dpr_auto,w_128,h_128,c_fill');
      const srcSet = buildCloudinarySrcSet(rawCloud, [64, 128, 256]);
      expect(srcSet).toContain('64w');
      expect(srcSet).toContain('128w');
      expect(srcSet).toContain('256w');
    });

    it('applies full v9 semantic tokens and companion live backgrounds for SSS Shop Themes', () => {
      const palette = resolveShopThemePalette('theme:v6_ngan_ha_vo_cuc');
      const attrs = new Map<string, string>();
      const vars = new Map<string, string>();
      const mockRoot = {
        setAttribute: (k: string, v: string) => attrs.set(k, v),
        removeAttribute: (k: string) => attrs.delete(k),
        style: {
          setProperty: (k: string, v: string) => vars.set(k, v),
          removeProperty: (k: string) => vars.delete(k),
        },
      };

      applyShopThemeCssVars(mockRoot, palette);
      expect(attrs.get('data-shop-theme')).toBe('v6_ngan_ha_vo_cuc');
      expect(vars.get('--bg-base')).toBe('#060818');
      expect(vars.get('--surface-glass')).toContain('--ml-glass-alpha');
      expect(vars.get('--border-accent')).toBeTruthy();
      expect(vars.get('--accent-glow')).toBeTruthy();
      expect(vars.get('--sidebar-tint')).toBeTruthy();

      expect(resolveCompanionBackgroundForShopTheme('theme:v6_ngan_ha_vo_cuc')).toBe(
        'bg_vu_tru_sieu_viet_sss'
      );
      expect(resolveCompanionBackgroundForShopTheme('theme:v6_hac_long_chi_ton')).toBe(
        'bg_hac_long_chi_ton'
      );

      clearShopThemeCssVars(mockRoot);
      expect(vars.has('--bg-base')).toBe(false);
    });

    it('activates Set Resonance when >= 3 matching thematic items are equipped', () => {
      const active = evaluateSetResonance({
        avatar_frame: 'v8_frame_thien_ha_nguyen_ban',
        banner: 'v8_banner_thien_ha_nguyen_ban',
        theme: 'theme:v6_ngan_ha_vo_cuc',
        background: 'bg_vu_tru_sieu_viet_sss',
      });
      expect(active.active).toBe(true);
      expect(active.matchedCount).toBeGreaterThanOrEqual(3);
      expect(active.set?.id).toBe('set_thien_ha_nguyen_ban');

      const inactive = evaluateSetResonance({
        avatar_frame: 'v8_frame_vong_bac_toi_gian',
      });
      expect(inactive.active).toBe(false);
    });

    it('enforces anti-inflation 7-tier upgrade, pet breakthrough, and preset slot MLD schedules', () => {
      expect(computeUpgradeTierCost(1)).toMatchObject({ toTier: 2, mlc: 800, mld: 0 });
      expect(computeUpgradeTierCost(4)).toMatchObject({ toTier: 5, mlc: 16000, mld: 95 });
      expect(computeUpgradeTierCost(6)).toMatchObject({ toTier: 7, mlc: 85000, mld: 520 });
      expect(computeUpgradeTierCost(7)).toBeNull();

      expect(PET_BREAKTHROUGH_COSTS[1]).toMatchObject({ toRank: 2, mld: 18 });
      expect(PET_BREAKTHROUGH_COSTS[4]).toMatchObject({ toRank: 5, mld: 240 });
      expect(PRESET_SLOT_UNLOCK_COSTS_MLD[3]).toBe(45);
      expect(PRESET_SLOT_UNLOCK_COSTS_MLD[4]).toBe(95);
    });

    it('manages unified VFX rAF subscribers cleanly without leaking tasks', () => {
      const unsub = vfxScheduler.subscribe('v9-test-task', () => {});
      expect(vfxScheduler.getActiveTaskCount()).toBeGreaterThanOrEqual(1);
      unsub();
      expect(vfxScheduler.getActiveTaskCount()).toBe(0);
    });
  });

  describe('Tier 2 — Edge & Missing Data (/shop?tab=pets Zero-Crash, Pagination, Offline Backoff)', () => {
    it('never throws "Cannot read properties of undefined (reading id)" on malformed/empty pet data', () => {
      expect(safeNormalizeShopItem(null)).toBeNull();
      expect(safeNormalizeShopItem(undefined)).toBeNull();
      expect(safeNormalizeShopItem({})).toBeNull();
      expect(safeNormalizeShopItem({ id: '   ' })).toBeNull();

      const sanitized = safeNormalizeShopItem({
        id: 'pet_missing_fields',
        name: 'Linh Thú Biên',
        description: GENERIC_BROKEN_DESCRIPTION,
      });
      expect(sanitized).not.toBeNull();
      expect(sanitized?.description).not.toContain(GENERIC_BROKEN_DESCRIPTION);
      expect(sanitizeShopDescription(GENERIC_BROKEN_DESCRIPTION, 'pets')).not.toContain(
        GENERIC_BROKEN_DESCRIPTION
      );

      // Empty catalog arrays & deleted legacy IDs safely resolve to FALLBACK_STUDY_PET
      const emptyResolved = safeResolvePetSpec('deleted_pet_999', [], FALLBACK_STUDY_PET);
      expect(emptyResolved.id).toBe(FALLBACK_STUDY_PET.id);

      const unknownResolved = resolvePetOrPhase2('non_existent_legacy_pet_xyz');
      expect(unknownResolved.id).toBeTruthy();

      // StudyPetRenderer renders cleanly across undefined, null, missing ID, sleepy mood, breakthroughRank 5
      for (const id of [undefined, null, '', 'deleted_pet_404', 'pet_hac_long_chi_ton']) {
        const html = renderToStaticMarkup(
          React.createElement(StudyPetRenderer, {
            petId: id,
            xp: 1500,
            mood: id === '' ? 'sleepy' : 'celebrating',
            breakthroughRank: 5,
            size: 84,
          })
        );
        expect(html).toContain('<svg');
        expect(html).toContain('data-pet-id=');
      }
    });

    it('coalesces orphan last pages (25 items with pageSize 24 -> 1 page 1-25 instead of 25-25)', () => {
      const p25 = computeAntiOrphanPagination(25, 24, 1);
      expect(p25.totalPages).toBe(1);
      expect(p25.sliceStart).toBe(0);
      expect(p25.sliceEnd).toBe(25);
      expect(p25.displayStart).toBe(1);
      expect(p25.displayEnd).toBe(25);

      const p26 = computeAntiOrphanPagination(26, 24, 1);
      expect(p26.totalPages).toBe(1);
      expect(p26.sliceEnd).toBe(26);

      const p27 = computeAntiOrphanPagination(27, 24, 2);
      expect(p27.totalPages).toBe(2);
      expect(p27.sliceStart).toBe(24);
      expect(p27.sliceEnd).toBe(27);
    });

    it('computes bounded exponential backoff for offline exam & Pomodoro sync retries', () => {
      const b0 = computeOfflineBackoffMs(0, () => 0);
      const b1 = computeOfflineBackoffMs(1, () => 0);
      const b2 = computeOfflineBackoffMs(2, () => 0);
      const bMax = computeOfflineBackoffMs(10, () => 1);
      expect(b0).toBe(1000);
      expect(b1).toBe(2000);
      expect(b2).toBe(4000);
      expect(bMax).toBeLessThanOrEqual(60_000);
    });
  });

  describe('Tier 3 — Adversarial & Aesthetic Hygiene (Dark Stickers, Zero Jargon, 0 Guest WS)', () => {
    it('ensures all 16 sticker packs use dark/glassmorphic tiles (zero harsh white boxes)', () => {
      expect(V9_STICKERS_CATALOG.length).toBe(16);
      for (const pack of V9_STICKERS_CATALOG) {
        expect(pack.config.stickers.length).toBe(6);
        for (const st of pack.config.stickers) {
          const lum = hexLuminance(st.bg);
          expect(
            lum,
            `Sticker ${pack.id}:${st.code} bg ${st.bg} is too bright (lum=${lum.toFixed(3)})`
          ).toBeLessThan(0.25);
        }
      }
    });

    it('prevents background WebSocket connections for unauthenticated Guest users', () => {
      realtimeWs.connect();
      expect(realtimeWs.getStatus()).toBe('disconnected');
    });
  });
});
