import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  CURATED_V8_ALL_ITEMS,
  CURATED_V8_AVATAR_FRAMES,
  CURATED_V8_BADGES,
  CURATED_V8_BANNERS,
  CURATED_V8_CHAT_BUBBLES,
  CURATED_V8_TITLES,
  LEGACY_ITEM_MIGRATION_MAP,
  getCuratedBadgeById,
  getCuratedBannerById,
  getCuratedChatBubbleById,
  getCuratedFrameById,
  getCuratedTitleById,
  isCuratedStorefrontItem,
  resolveCuratedItemId,
} from '@/catalog';
import {
  AvatarRenderer,
  BadgeRenderer,
  CuratedBannerArtwork,
  TitleRenderer,
  UserAvatarWithFrame,
  UserBadgeTitle,
  getCuratedChatFrameAppearance,
} from '@/effects/AvatarRenderer';

describe('Shop v9.0 Curated High-Craft Catalog & Zero-Clone Storefront', () => {
  it('curates exact high-craft counts with zero duplicate IDs or visual styles', () => {
    expect(CURATED_V8_AVATAR_FRAMES).toHaveLength(28);
    expect(CURATED_V8_TITLES).toHaveLength(24);
    expect(CURATED_V8_BADGES).toHaveLength(14);
    expect(CURATED_V8_CHAT_BUBBLES).toHaveLength(10);
    expect(CURATED_V8_BANNERS).toHaveLength(24);

    const allIds = new Set(CURATED_V8_ALL_ITEMS.map((i) => i.id));
    expect(allIds.size).toBe(CURATED_V8_ALL_ITEMS.length);

    // Every single curated frame has a genuinely unique geometric silhouette & motion language
    expect(new Set(CURATED_V8_AVATAR_FRAMES.map((f) => f.geometry)).size).toBe(28);
    expect(new Set(CURATED_V8_AVATAR_FRAMES.map((f) => f.motion)).size).toBe(28);
    expect(new Set(CURATED_V8_TITLES.map((t) => t.pillStyle)).size).toBe(24);
    expect(new Set(CURATED_V8_BADGES.map((b) => b.emblemId)).size).toBe(14);
    expect(new Set(CURATED_V8_CHAT_BUBBLES.map((c) => c.surfaceStyle)).size).toBe(10);
    expect(new Set(CURATED_V8_BANNERS.map((b) => b.sceneId)).size).toBe(24);
  });

  it('prunes legacy AI-slop clones from the active storefront while keeping curated v8 items', () => {
    for (const curated of CURATED_V8_ALL_ITEMS) {
      expect(isCuratedStorefrontItem(curated.id, curated.category)).toBe(true);
    }

    // Legacy repetitive frames, Phase-2 clones, and synthetic v6/v7 clones are hidden from active storefront
    expect(isCuratedStorefrontItem('frame_vong_nang_luong_neon', 'avatar_frames')).toBe(false);
    expect(isCuratedStorefrontItem('frame_p2_ngan_ha_01', 'avatar_frames')).toBe(false);
    expect(isCuratedStorefrontItem('v6_frame_ngan_ha_vo_cuc', 'avatar_frames')).toBe(false);
    expect(isCuratedStorefrontItem('v7_frame_aurora_sovereign', 'avatar_frames')).toBe(false);
    expect(isCuratedStorefrontItem('title_p2_ngan_ha_01', 'titles')).toBe(false);
    expect(isCuratedStorefrontItem('badge_p2_ngan_ha_01', 'badges')).toBe(false);
    expect(isCuratedStorefrontItem('ban_p2_ngan_ha_01', 'banners')).toBe(false);
  });

  it('resolves every legacy, Phase-2, v6, and v7 cosmetic ID deterministically to a valid curated v8 item', () => {
    for (const [legacyId, targetId] of Object.entries(LEGACY_ITEM_MIGRATION_MAP)) {
      expect(resolveCuratedItemId(legacyId)).toBe(targetId);
      const valid =
        Boolean(getCuratedFrameById(targetId)) ||
        Boolean(getCuratedTitleById(targetId)) ||
        Boolean(getCuratedBadgeById(targetId)) ||
        Boolean(getCuratedChatBubbleById(targetId)) ||
        Boolean(getCuratedBannerById(targetId));
      expect(valid).toBe(true);
    }

    // Unlisted Phase-2 / v6 / v7 clones deterministically resolve to valid curated v8 specs
    expect(getCuratedFrameById('frame_p2_ngan_ha_01')).toBeDefined();
    expect(getCuratedFrameById('v7_frame_obsidian_prism')).toBeDefined();
    expect(getCuratedTitleById('title_p2_laser_xanh_03')).toBeDefined();
    expect(getCuratedBadgeById('v7_badge_golden_laurel')).toBeDefined();
    expect(getCuratedChatBubbleById('v6_bub_ngan_ha_vo_cuc')).toBeDefined();
    expect(getCuratedBannerById('ban_p2_tinh_van_11')).toBeDefined();

    // Curated v8 IDs resolve to themselves unchanged
    expect(resolveCuratedItemId('v8_frame_nhat_thuc_vang_den')).toBe('v8_frame_nhat_thuc_vang_den');
  });
});

describe('60FPS Hand-Crafted SVG/CSS Frame Engine & Clear Tier 1..7 Progression', () => {
  it('renders distinct SVG geometry markup for all 20 curated avatar frames', () => {
    const geometryShapes = new Set<string>();
    const renderedMarkupSet = new Set<string>();

    for (const frame of CURATED_V8_AVATAR_FRAMES) {
      const html = renderToStaticMarkup(
        React.createElement(UserAvatarWithFrame, {
          frameId: frame.id,
          frameTier: 1,
          size: 72,
          name: 'Minh Anh',
        })
      );
      expect(html).toContain(`data-frame-id="${frame.id}"`);
      expect(html).toContain(`data-frame-geometry="${frame.geometry}"`);
      expect(html).toContain(`data-geometry-shape="${frame.geometry}"`);
      geometryShapes.add(frame.geometry);
      // Strip unstable useId gradient suffixes to confirm genuinely unique vector anatomy
      const normalizedSvg = html.replace(/v8f[gmp]_[^"')]+/g, 'v8id');
      renderedMarkupSet.add(normalizedSvg);
    }

    expect(geometryShapes.size).toBe(28);
    expect(renderedMarkupSet.size).toBe(28);
  });

  it('produces unmistakable visual layer upgrades across Tier 1 -> Tier 7', () => {
    const renderTier = (tier: number) =>
      renderToStaticMarkup(
        React.createElement(UserAvatarWithFrame, {
          frameId: 'v8_frame_nhat_thuc_vang_den',
          frameTier: tier,
          size: 72,
          name: 'Học Giả',
        })
      );

    const t1 = renderTier(1);
    const t2 = renderTier(2);
    const t3 = renderTier(3);
    const t4 = renderTier(4);
    const t5 = renderTier(5);
    const t6 = renderTier(6);
    const t7 = renderTier(7);

    // Tier 1: clean architectural border, no tier 2+ layers
    expect(t1).toContain('data-tier-craft="architectural"');
    expect(t1).not.toContain('data-tier-layer="tier2-bevel"');

    // Tier 2: brushed metallic bevel + sheen sweep
    expect(t2).toContain('data-tier-craft="brushed-metallic"');
    expect(t2).toContain('data-tier-layer="tier2-bevel"');
    expect(t2).toContain('ml-v8-sheen-sweep');
    expect(t2).not.toContain('data-tier-layer="tier3-orbital"');

    // Tier 3: animated orbital accent
    expect(t3).toContain('data-tier-craft="orbital-dual"');
    expect(t3).toContain('data-tier-layer="tier3-orbital"');
    expect(t3).not.toContain('data-tier-layer="tier4-crown-glints"');

    // Tier 4: luminous crown + 4 corner star glints
    expect(t4).toContain('data-tier-craft="luminous-crown"');
    expect(t4).toContain('data-tier-layer="tier4-crown-glints"');
    expect(t4).not.toContain('data-tier-layer="tier5-celestial"');

    // Tier 5: celestial orbital ellipse
    expect(t5).toContain('data-tier-craft="celestial-aura"');
    expect(t5).toContain('data-tier-layer="tier5-celestial"');
    expect(t5).not.toContain('data-tier-layer="tier6-prismatic"');

    // Tier 6: counter-rotating prismatic satellite orbit
    expect(t6).toContain('data-tier-craft="prismatic-twin"');
    expect(t6).toContain('data-tier-layer="tier6-prismatic"');
    expect(t6).not.toContain('data-tier-layer="tier7-sovereign"');

    // Tier 7: sovereign crown finial + VII crest
    expect(t7).toContain('data-tier-craft="sovereign-sss"');
    expect(t7).toContain('data-tier-layer="tier7-sovereign"');
    expect(t7).toContain('>VII<');
  });

  it('renders unified AvatarRenderer, UserBadgeTitle, BadgeRenderer, TitleRenderer, Banners & Chat Frames', () => {
    // Legacy frame ID auto-resolves inside AvatarRenderer so old profiles still show a crisp frame
    const legacyAvatarHtml = renderToStaticMarkup(
      React.createElement(AvatarRenderer, {
        frameId: 'frame_hoang_kim_de_vuong',
        tier: 7,
        size: 64,
        name: 'Nam',
      })
    );
    expect(legacyAvatarHtml).toContain('data-frame-id="v8_frame_khien_kim_loai_hoang_gia"');
    expect(legacyAvatarHtml).toContain('data-frame-tier="7"');
    expect(legacyAvatarHtml).toContain('data-tier-layer="tier7-sovereign"');

    // Unified UserBadgeTitle renders both bespoke badge emblem and title pill
    const badgeTitleHtml = renderToStaticMarkup(
      React.createElement(UserBadgeTitle, {
        badgeId: 'v8_badge_vuong_quyen_tri_thuc',
        titleId: 'v8_title_huyen_thoai_metalearn',
        badgeTier: 5,
        titleTier: 5,
        size: 'sm',
      })
    );
    expect(badgeTitleHtml).toContain('data-user-badge-title="true"');
    expect(badgeTitleHtml).toContain('data-badge-emblem="sovereign_crown"');
    expect(badgeTitleHtml).toContain('data-title-id="v8_title_huyen_thoai_metalearn"');
    expect(badgeTitleHtml).toContain('B5');

    // Standalone BadgeRenderer & TitleRenderer support legacy IDs cleanly
    const legacyBadgeHtml = renderToStaticMarkup(
      React.createElement(BadgeRenderer, { badgeId: 'badge_cu_meo_thong_thai', size: 24 })
    );
    expect(legacyBadgeHtml).toContain('data-badge-emblem="sage_owl"');

    const legacyTitleHtml = renderToStaticMarkup(
      React.createElement(TitleRenderer, { titleId: 'title_hoc_gia_tre', size: 'sm' })
    );
    expect(legacyTitleHtml).toContain('data-title-id="v8_title_hoc_gia_tre"');

    // All 24 curated banners render distinct architectural scenes
    const scenes = new Set<string>();
    for (const banner of CURATED_V8_BANNERS) {
      const html = renderToStaticMarkup(
        React.createElement(CuratedBannerArtwork, { bannerId: banner.id, tier: 3 })
      );
      expect(html).toContain(`data-banner-scene="${banner.sceneId}"`);
      scenes.add(banner.sceneId);
    }
    expect(scenes.size).toBe(24);

    // All 10 curated chat frames resolve distinct visual surfaces
    for (const bubble of CURATED_V8_CHAT_BUBBLES) {
      const appearance = getCuratedChatFrameAppearance(bubble.id, 3);
      expect(appearance).not.toBeNull();
      expect(appearance?.spec.id).toBe(bubble.id);
      expect(appearance?.className).toContain('ml-v8-chat-frame');
    }
  });
});
