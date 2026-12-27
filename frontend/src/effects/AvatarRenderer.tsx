import React, { useEffect, useId, useMemo, useState } from 'react';
import { BADGES_CATALOG, getBadgeById } from '../catalog';
import {
  isPhase2ItemId,
  resolvePhase2VisualMeta,
  subscribePhase2Expansion,
} from '../catalog/phase2ExpansionLoader';
import { getWasmSync } from '../lib/wasmRuntime';
import './effects.css';

function usePhase2CatalogSync(enabled: boolean): void {
  const [, setRev] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    return subscribePhase2Expansion(() => setRev((r) => r + 1));
  }, [enabled]);
}

export interface AvatarRendererProps {
  avatarId?: string | null;
  frameId?: string | null;
  customAvatarUrl?: string | null;
  size?: number;
  className?: string;
  showFrame?: boolean;
  alt?: string;
}

export const AvatarRenderer: React.FC<AvatarRendererProps> = ({
  avatarId,
  frameId,
  customAvatarUrl,
  size = 48,
  className = '',
  showFrame = true,
  alt = 'Ảnh đại diện người dùng',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  usePhase2CatalogSync(isPhase2ItemId(avatarId) || isPhase2ItemId(frameId));

  const svgMarkup = useMemo(
    () =>
      getWasmSync().svg_render_avatar(
        avatarId || '',
        frameId || '',
        customAvatarUrl || '',
        Math.max(16, Math.round(size)),
        Boolean(showFrame),
        uid,
      ),
    [avatarId, frameId, customAvatarUrl, size, showFrame, uid],
  );

  return (
    <div
      className={`ml-avatar-shell relative inline-flex shrink-0 items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={alt}
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
};

export interface BadgeRendererProps {
  badgeId?: string | null;
  size?: number;
  className?: string;
  showLabel?: boolean;
}

export const BadgeRenderer: React.FC<BadgeRendererProps> = ({
  badgeId,
  size = 24,
  className = '',
  showLabel = false,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  usePhase2CatalogSync(isPhase2ItemId(badgeId));

  const badgeMeta = useMemo(() => {
    const legacy = getBadgeById(badgeId);
    if (legacy) return { name: legacy.name, shimmer: legacy.config.shimmer };
    if (badgeId && isPhase2ItemId(badgeId)) {
      const p2 = resolvePhase2VisualMeta(badgeId);
      return {
        name: p2.name,
        shimmer: p2.rarity === 'epic' || p2.rarity === 'legendary' || p2.rarity === 'mythic',
      };
    }
    return { name: BADGES_CATALOG[0].name, shimmer: BADGES_CATALOG[0].config.shimmer };
  }, [badgeId]);

  const svgMarkup = useMemo(
    () => getWasmSync().svg_render_badge(badgeId || '', Math.max(12, Math.round(size)), uid),
    [badgeId, size, uid],
  );

  return (
    <span
      className={`ml-badge-wrap inline-flex items-center gap-1.5 align-middle ${className}`}
      title={badgeMeta.name}
    >
      <span
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden ${
          badgeMeta.shimmer ? 'ml-badge-shimmer' : ''
        }`}
        style={{ width: size, height: size }}
        dangerouslySetInnerHTML={{ __html: svgMarkup }}
      />
      {showLabel && <span className="text-xs font-medium text-ink-secondary">{badgeMeta.name}</span>}
    </span>
  );
};

export interface TitleRendererProps {
  titleId?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showIcon?: boolean;
  className?: string;
}

const TITLE_SIZE_CLASSES: Record<NonNullable<TitleRendererProps['size']>, string> = {
  xs: 'text-[11px] px-1.5 py-0.5',
  sm: 'text-xs px-2 py-0.5',
  md: 'text-sm px-2.5 py-1',
  lg: 'text-base px-3 py-1',
};

interface ResolvedTitlePayload {
  name: string;
  style: string;
  icon: string;
  css_vars: Record<string, string>;
}

export const TitleRenderer: React.FC<TitleRendererProps> = ({
  titleId,
  size = 'sm',
  showIcon = true,
  className = '',
}) => {
  usePhase2CatalogSync(isPhase2ItemId(titleId));

  const title = useMemo(
    () => JSON.parse(getWasmSync().svg_resolve_title_style_json(titleId || '')) as ResolvedTitlePayload,
    [titleId],
  );

  return (
    <span
      className={`ml-title-pill ml-title-${title.style} inline-flex items-center gap-1 rounded-full font-semibold leading-tight tracking-tight ${TITLE_SIZE_CLASSES[size]} ${className}`}
      style={title.css_vars as React.CSSProperties}
      data-title-text={title.name}
    >
      {showIcon && (
        <span className="ml-title-icon shrink-0" aria-hidden="true">
          {title.icon}
        </span>
      )}
      <span className="ml-title-text">{title.name}</span>
    </span>
  );
};
