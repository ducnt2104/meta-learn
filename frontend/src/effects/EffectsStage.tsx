import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getUiEffectById } from '../catalog';
import {
  DEFAULT_EFFECT_TOGGLES,
  type EffectIntensity,
  type EffectToggles,
  type EffectsPreviewOverride,
} from '../catalog/types';
import { canvasEngine } from './canvasEngine';
import { ensureAudioUnlocked, setActiveSoundPack, setSoundMuted } from './soundEngine';
import './effects.css';

export interface EffectsStageProps {
  backgroundId?: string | null;
  animatedThemeId?: string | null;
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
  /** Pauses the rAF particle loop and hides canvases (e.g. inside active `/exam/*` routes). */
  paused?: boolean;
  previewOverride?: EffectsPreviewOverride | null;
}

/**
 * Single Unified Effects Stage:
 * - Mounts a dedicated `z-0` background canvas (strictly opacity <= 0.30, never covers text)
 * - Mounts a dedicated `z-[45]` foreground canvas for Cursor Trails & Click Ripples
 * - Both layers are driven by ONE single `requestAnimationFrame` loop in `canvasEngine`
 * - Graphics Tier 1 disables all canvas rendering; Tier 2 (Auto Mobile-Lite) disables heavy background canvas
 */
export const EffectsStage: React.FC<EffectsStageProps> = ({
  backgroundId,
  animatedThemeId,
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

  const hasExplicitCursorTrail =
    Boolean(effectiveCursorTrailId && effectiveCursorTrailId !== 'none') &&
    mergedToggles.cursorTrails;
  const isDisabled =
    paused || lowSpecMode || intensity === 'off' || isMobileViewport || (graphicsTier <= 1 && !hasExplicitCursorTrail);
  const effectiveGraphicsTier =
    graphicsTier <= 1 && hasExplicitCursorTrail ? 2 : graphicsTier;
  const allowBgCanvas = !isDisabled && effectiveGraphicsTier >= 3 && mergedToggles.backgrounds;

  // Bind audio engine unlock + active sound pack / mute state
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

  // Apply global UI effect attributes and CSS variables on documentElement
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const activeUi =
      mergedToggles.uiEffects && !lowSpecMode && graphicsTier >= 3 && intensity !== 'off'
        ? getUiEffectById(effectiveUiEffectId)
        : undefined;

    if (!activeUi) {
      root.removeAttribute('data-ui-effect');
      root.style.removeProperty('--ml-ui-primary');
      root.style.removeProperty('--ml-ui-secondary');
      root.style.removeProperty('--ml-ui-glow-alpha');
      root.style.removeProperty('--ml-ui-border-width');
      root.style.removeProperty('--ml-ui-speed');
      return;
    }

    const { effectType, primary, secondary, glowAlpha, borderWidth, speed } = activeUi.config;
    const durationSec = Math.max(1.6, 5.2 / Math.max(0.5, speed));
    const intensityFactor = intensity === 'low' ? 0.55 : intensity === 'max' ? 1.15 : 0.9;

    root.setAttribute('data-ui-effect', effectType);
    root.style.setProperty('--ml-ui-primary', primary);
    root.style.setProperty('--ml-ui-secondary', secondary);
    root.style.setProperty(
      '--ml-ui-glow-alpha',
      String(Math.min(0.85, glowAlpha * intensityFactor)),
    );
    root.style.setProperty('--ml-ui-border-width', `${borderWidth}px`);
    root.style.setProperty('--ml-ui-speed', `${durationSec.toFixed(2)}s`);

    return () => {
      root.removeAttribute('data-ui-effect');
    };
  }, [effectiveUiEffectId, mergedToggles.uiEffects, lowSpecMode, graphicsTier, intensity]);

  // Attach single unified pooled rAF engine across both z-0 background & z-[45] cursor/click canvases
  useEffect(() => {
    if (isDisabled) return;
    canvasEngine.attachLayers(allowBgCanvas ? bgCanvasRef.current : null, fxCanvasRef.current);
    return () => {
      canvasEngine.detach();
    };
  }, [isDisabled, allowBgCanvas]);

  // Push config updates cleanly without recreating the rAF loop
  useEffect(() => {
    canvasEngine.updateConfig({
      backgroundId: effectiveBackgroundId,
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
      lowSpecMode: lowSpecMode || (graphicsTier <= 1 && !hasExplicitCursorTrail),
      paused: isDisabled,
    });
  }, [
    effectiveBackgroundId,
    animatedThemeId,
    effectiveCursorTrailId,
    effectiveClickEffectId,
    effectiveTaskEffectId,
    cosmeticTiers,
    graphicsTier,
    effectiveGraphicsTier,
    hasExplicitCursorTrail,
    allowBgCanvas,
    mergedToggles.cursorTrails,
    mergedToggles.clickEffects,
    mergedToggles.taskEffects,
    intensity,
    lowSpecMode,
    isDisabled,
  ]);

  if (isDisabled) {
    return null;
  }

  return (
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
        <canvas
          ref={bgCanvasRef}
          aria-hidden="true"
          data-no-print="true"
          className="ml-bg-effects-canvas pointer-events-none fixed inset-0 z-0 h-full w-full select-none opacity-30"
        />
      )}
      <canvas
        ref={fxCanvasRef}
        aria-hidden="true"
        data-no-print="true"
        className="ml-effects-canvas pointer-events-none fixed inset-0 h-full w-full select-none"
        style={{ zIndex: 9999 }}
      />
    </>
  );
};

export default EffectsStage;
