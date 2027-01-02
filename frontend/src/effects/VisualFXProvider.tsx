import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getUiEffectById } from '@/catalog';
import {
  DEFAULT_EFFECT_TOGGLES,
  type EffectIntensity,
  type EffectToggles,
  type EffectsPreviewOverride,
} from '@/catalog/types';
import { canvasEngine } from './canvasEngine';
import { resolveCompanionBackgroundForShopTheme } from './shopThemePalettes';
import { ensureAudioUnlocked, setActiveSoundPack, setSoundMuted } from './soundEngine';
import { buildTierCssVars, resolveTierVisualSpec } from './tierEvolutionEngine';
import type { TierVisualSpec } from '@/types/v8';
import './effects.css';

export interface VisualFXStageProps {
  backgroundId?: string | null;
  animatedThemeId?: string | null;
  activeCustomThemeId?: string | null;
  cursorTrailId?: string | null;
  clickEffectId?: string | null;
  uiEffectId?: string | null;
  taskEffectId?: string | null;
  soundPackId?: string | null;
  cosmeticTiers?: Record<string, number>;
  graphicsTier?: number;
  toggles?: Partial<EffectToggles>;
  intensity?: EffectIntensity;
  lowSpecMode?: boolean;
  /** Pauses the rAF loop & hides canvases strictly during active `/exam/*` routes. */
  paused?: boolean;
  previewOverride?: EffectsPreviewOverride | null;
  children?: React.ReactNode;
}

export interface VisualFXContextValue {
  liveBackgroundActive: boolean;
  activeBackgroundId: string | null;
  activeBackgroundTierSpec: TierVisualSpec;
  activeUiEffectTierSpec: TierVisualSpec;
  isMobileViewport: boolean;
  targetFps: number;
}

const DEFAULT_CONTEXT: VisualFXContextValue = {
  liveBackgroundActive: false,
  activeBackgroundId: null,
  activeBackgroundTierSpec: resolveTierVisualSpec(null, 1),
  activeUiEffectTierSpec: resolveTierVisualSpec(null, 1),
  isMobileViewport: false,
  targetFps: 60,
};

const VisualFXContext = createContext<VisualFXContextValue>(DEFAULT_CONTEXT);

export function useVisualFX(): VisualFXContextValue {
  return useContext(VisualFXContext);
}

function isRealEquippedEffectId(id?: string | null): id is string {
  if (!id) return false;
  const clean = id.trim().toLowerCase();
  return Boolean(clean && clean !== 'none' && clean !== 'bg_none' && clean !== 'ui_none' && clean !== 'cursor_none');
}

function lookupEquippedTier(
  cosmeticTiers: Record<string, number> | undefined,
  id?: string | null,
): number {
  if (!id || !cosmeticTiers) return 1;
  const raw = cosmeticTiers[id] ?? cosmeticTiers[id.toLowerCase()];
  return typeof raw === 'number' && Number.isFinite(raw) ? Math.max(1, Math.min(7, Math.round(raw))) : 1;
}

/**
 * MetaLearn AI v8.0 Global VisualFXProvider:
 * - Drives ONE unified pooled Canvas 2D engine across Desktop (60FPS) & Mobile (30FPS, DPR <= 1.5).
 * - NEVER hides user-equipped animated backgrounds behind `isMobileViewport` or `graphicsTier < 3`.
 * - ONLY pauses when `paused === true` (active `/exam/*`), `lowSpecMode === true`, or `intensity === 'off'`.
 * - Sets `html[data-live-bg="true"]` so CSS suppresses static grids & adds subtle translucent card glass,
 *   making waves, aurora, fireflies, sakura, meteors & cosmic spirals unmistakably alive behind UI in <50ms.
 */
export const VisualFXProvider: React.FC<VisualFXStageProps> = ({
  backgroundId,
  animatedThemeId,
  activeCustomThemeId,
  cursorTrailId,
  clickEffectId,
  uiEffectId,
  taskEffectId,
  soundPackId,
  cosmeticTiers,
  graphicsTier = 3,
  toggles,
  intensity = 'normal',
  lowSpecMode = false,
  paused = false,
  previewOverride,
  children,
}) => {
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(max-width: 767px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setIsMobileViewport(mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => {
      mq.removeEventListener?.('change', onChange);
    };
  }, []);

  const mergedToggles = useMemo<EffectToggles>(
    () => ({
      ...DEFAULT_EFFECT_TOGGLES,
      ...(toggles ?? {}),
    }),
    [toggles],
  );

  const effectiveBackgroundId =
    previewOverride?.backgroundId !== undefined ? previewOverride.backgroundId : backgroundId;
  const effectiveCursorTrailId =
    previewOverride?.cursorTrailId !== undefined ? previewOverride.cursorTrailId : cursorTrailId;
  const effectiveClickEffectId =
    previewOverride?.clickEffectId !== undefined ? previewOverride.clickEffectId : clickEffectId;
  const effectiveUiEffectId =
    previewOverride?.uiEffectId !== undefined ? previewOverride.uiEffectId : uiEffectId;
  const effectiveTaskEffectId =
    previewOverride?.taskEffectId !== undefined ? previewOverride.taskEffectId : taskEffectId;

  const companionThemeBgId = useMemo(
    () => resolveCompanionBackgroundForShopTheme(activeCustomThemeId),
    [activeCustomThemeId],
  );

  const activeBgId = isRealEquippedEffectId(effectiveBackgroundId)
    ? effectiveBackgroundId
    : isRealEquippedEffectId(animatedThemeId)
    ? animatedThemeId
    : companionThemeBgId;

  // Strictly ONLY pause when paused (/exam/*), lowSpecMode, or intensity === 'off'!
  const isDisabled = paused || lowSpecMode || intensity === 'off';
  const allowBgCanvas = !isDisabled && mergedToggles.backgrounds && Boolean(activeBgId);
  const effectiveGraphicsTier = Math.max(2, graphicsTier || 3);

  const activeBackgroundTierSpec = useMemo(
    () => resolveTierVisualSpec(activeBgId, lookupEquippedTier(cosmeticTiers, activeBgId)),
    [activeBgId, cosmeticTiers],
  );

  const activeUiEffectTierSpec = useMemo(
    () => resolveTierVisualSpec(effectiveUiEffectId, lookupEquippedTier(cosmeticTiers, effectiveUiEffectId)),
    [effectiveUiEffectId, cosmeticTiers],
  );

  // Audio unlock + active sound pack / mute synchronization
  useEffect(() => {
    ensureAudioUnlocked();
  }, []);

  useEffect(() => {
    setSoundMuted(!mergedToggles.sounds);
  }, [mergedToggles.sounds]);

  useEffect(() => {
    if (soundPackId) {
      setActiveSoundPack(soundPackId);
    }
  }, [soundPackId]);

  // Toggle `data-live-bg="true"` on documentElement so CSS suppresses static grids & applies soft translucent glass
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (allowBgCanvas && activeBgId) {
      root.setAttribute('data-live-bg', 'true');
      root.setAttribute('data-live-bg-id', activeBgId);
      root.setAttribute('data-live-bg-tier', String(activeBackgroundTierSpec.tier));
    } else {
      root.removeAttribute('data-live-bg');
      root.removeAttribute('data-live-bg-id');
      root.removeAttribute('data-live-bg-tier');
    }
    return () => {
      root.removeAttribute('data-live-bg');
      root.removeAttribute('data-live-bg-id');
      root.removeAttribute('data-live-bg-tier');
    };
  }, [allowBgCanvas, activeBgId, activeBackgroundTierSpec.tier]);

  // Apply global UI effect + Tier 1..7 escalation CSS variables on documentElement
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const activeUi =
      mergedToggles.uiEffects && !isDisabled && isRealEquippedEffectId(effectiveUiEffectId)
        ? getUiEffectById(effectiveUiEffectId)
        : undefined;

    if (!activeUi) {
      root.removeAttribute('data-ui-effect');
      root.removeAttribute('data-ui-effect-tier');
      root.style.removeProperty('--ml-ui-primary');
      root.style.removeProperty('--ml-ui-secondary');
      root.style.removeProperty('--ml-ui-glow-alpha');
      root.style.removeProperty('--ml-ui-border-width');
      root.style.removeProperty('--ml-ui-speed');
      return;
    }

    const { effectType, primary, secondary, glowAlpha, borderWidth, speed } = activeUi.config;
    const tierSpec = activeUiEffectTierSpec;
    const durationSec = Math.max(1.2, 5.0 / Math.max(0.5, speed * tierSpec.speedMultiplier));
    const intensityFactor = intensity === 'low' ? 0.65 : intensity === 'max' ? 1.2 : 1.0;

    root.setAttribute('data-ui-effect', effectType);
    root.setAttribute('data-ui-effect-tier', String(tierSpec.tier));
    root.style.setProperty('--ml-ui-primary', primary);
    root.style.setProperty('--ml-ui-secondary', secondary);
    root.style.setProperty(
      '--ml-ui-glow-alpha',
      String(Math.min(0.95, Math.max(glowAlpha, tierSpec.glowAlpha) * intensityFactor)),
    );
    root.style.setProperty(
      '--ml-ui-border-width',
      `${Math.max(borderWidth, tierSpec.borderWidthPx)}px`,
    );
    root.style.setProperty('--ml-ui-speed', `${durationSec.toFixed(2)}s`);

    const tierVars = buildTierCssVars(tierSpec);
    for (const [k, v] of Object.entries(tierVars)) {
      root.style.setProperty(k, v);
    }

    return () => {
      root.removeAttribute('data-ui-effect');
      root.removeAttribute('data-ui-effect-tier');
    };
  }, [effectiveUiEffectId, mergedToggles.uiEffects, isDisabled, intensity, activeUiEffectTierSpec]);

  // Attach single unified pooled rAF engine across z-0 background & z-[9999] foreground FX canvases
  useEffect(() => {
    if (isDisabled) return;
    canvasEngine.attachLayers(allowBgCanvas ? bgCanvasRef.current : null, fxCanvasRef.current);
    return () => {
      canvasEngine.detach();
    };
  }, [isDisabled, allowBgCanvas]);

  // Push config updates seamlessly without recreating rAF loop
  useEffect(() => {
    canvasEngine.updateConfig({
      backgroundId: isRealEquippedEffectId(effectiveBackgroundId)
        ? effectiveBackgroundId
        : companionThemeBgId,
      animatedThemeId,
      cursorTrailId: effectiveCursorTrailId,
      clickEffectId: effectiveClickEffectId,
      taskEffectId: effectiveTaskEffectId,
      cosmeticTiers,
      graphicsTier: effectiveGraphicsTier,
      enableBackground: allowBgCanvas,
      enableCursorTrail: mergedToggles.cursorTrails && !isDisabled,
      enableClickEffect: mergedToggles.clickEffects && !isDisabled,
      enableTaskEffect: mergedToggles.taskEffects && !isDisabled,
      intensity: isDisabled ? 'off' : intensity,
      lowSpecMode,
      paused: isDisabled,
    });
  }, [
    effectiveBackgroundId,
    companionThemeBgId,
    animatedThemeId,
    effectiveCursorTrailId,
    effectiveClickEffectId,
    effectiveTaskEffectId,
    cosmeticTiers,
    effectiveGraphicsTier,
    allowBgCanvas,
    mergedToggles.cursorTrails,
    mergedToggles.clickEffects,
    mergedToggles.taskEffects,
    intensity,
    lowSpecMode,
    isDisabled,
  ]);

  const ctxValue = useMemo<VisualFXContextValue>(
    () => ({
      liveBackgroundActive: allowBgCanvas,
      activeBackgroundId: allowBgCanvas ? activeBgId : null,
      activeBackgroundTierSpec,
      activeUiEffectTierSpec,
      isMobileViewport,
      targetFps: isMobileViewport ? 30 : 60,
    }),
    [allowBgCanvas, activeBgId, activeBackgroundTierSpec, activeUiEffectTierSpec, isMobileViewport],
  );

  return (
    <VisualFXContext.Provider value={ctxValue}>
      {!isDisabled && (
        <>
          <div
            aria-hidden="true"
            data-no-print="true"
            className="ml-beat-reactive-bg pointer-events-none fixed inset-0 z-0 select-none"
            style={{
              background:
                'radial-gradient(circle at 18% 18%, rgba(99, 102, 241, 0.32), transparent 52%), radial-gradient(circle at 82% 78%, rgba(14, 165, 233, 0.28), transparent 55%)',
            }}
          />
          {allowBgCanvas && (
            <>
              <canvas
                ref={bgCanvasRef}
                aria-hidden="true"
                data-no-print="true"
                data-live-bg-canvas="true"
                className="ml-bg-effects-canvas pointer-events-none fixed inset-0 z-0 h-full w-full select-none"
                style={{ opacity: 'var(--ml-live-bg-opacity, 0.82)' }}
              />
              {/* Layer 1: Subtle readability scrim keeping text contrast >= 4.5:1 while letting SSS backgrounds shine */}
              <div
                aria-hidden="true"
                data-no-print="true"
                className="ml-bg-readability-scrim pointer-events-none fixed inset-0 z-0 select-none"
              />
            </>
          )}
          <canvas
            ref={fxCanvasRef}
            aria-hidden="true"
            data-no-print="true"
            className="ml-effects-canvas pointer-events-none fixed inset-0 h-full w-full select-none"
            style={{ zIndex: 9999 }}
          />
        </>
      )}
      {children}
    </VisualFXContext.Provider>
  );
};

export default VisualFXProvider;
