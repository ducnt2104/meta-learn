import React, { useEffect, useRef } from 'react';
import {
  CANONICAL_THEME_BACKDROP_PRESETS,
  getAnimatedThemeById,
  type AnimatedThemeConfig,
} from '@/catalog';
import {
  isPhase2ItemId,
  resolvePhase2VisualMeta,
  subscribePhase2Expansion,
} from '@/catalog/phase2ExpansionLoader';
import type { EffectIntensity } from '@/catalog/types';
import { renderWasmScene2D } from '@/components/labs/wasmCanvasPresenter';
import { getWasmSync } from '@/lib/wasmRuntime';

export interface AnimatedThemeCanvasProps {
  themeId?: string | null;
  animatedThemeId?: string | null;
  reduceMotion?: boolean;
  lowSpecMode?: boolean;
  intensity?: EffectIntensity;
  className?: string;
}

const MODE_BY_STYLE: Record<string, AnimatedThemeConfig['mode']> = {
  galaxy: 'nebula',
  cyberpunk: 'synthgrid',
  nature: 'sakura',
  ocean: 'bubbles',
  fire: 'embers',
  crystal: 'prism',
  retro: 'starfield',
  anime: 'fireflies',
  minimal: 'aurora',
  classic: 'aurora',
};

function resolveBackdropConfig(
  themeId?: string | null,
  animatedThemeId?: string | null,
): AnimatedThemeConfig | null {
  if (animatedThemeId) {
    const explicit = getAnimatedThemeById(animatedThemeId);
    if (explicit) return explicit.config;
    if (isPhase2ItemId(animatedThemeId)) {
      const meta = resolvePhase2VisualMeta(animatedThemeId);
      return {
        mode: MODE_BY_STYLE[meta.style] ?? 'aurora',
        palette: meta.colors,
        density: 0.78,
        speed: 0.95,
        opacity: 0.42,
        reducedMotionFallback: `linear-gradient(135deg, ${meta.colors[0]}33, ${meta.colors[1]}22, ${meta.colors[2]}22)`,
      };
    }
  }
  if (themeId && CANONICAL_THEME_BACKDROP_PRESETS[themeId]) {
    return CANONICAL_THEME_BACKDROP_PRESETS[themeId];
  }
  return null;
}

export const AnimatedThemeCanvas: React.FC<AnimatedThemeCanvasProps> = ({
  themeId,
  animatedThemeId,
  reduceMotion = false,
  lowSpecMode = false,
  intensity = 'normal',
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [, setExpansionRev] = React.useState(0);
  useEffect(() => subscribePhase2Expansion(() => setExpansionRev((r) => r + 1)), []);
  const config = resolveBackdropConfig(themeId, animatedThemeId);
  const staticOnly = reduceMotion || lowSpecMode || intensity === 'off';

  useEffect(() => {
    if (!config || staticOnly) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    let width = window.innerWidth;
    let height = window.innerHeight;
    let rafId = 0;
    let time = 0;
    let fxPaused = false;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const draw = () => {
      if (document.hidden || fxPaused) {
        rafId = 0;
        return;
      }
      time += 0.016;
      ctx.clearRect(0, 0, width, height);
      const sceneJson = getWasmSync().animated_backdrop_frame_json(
        JSON.stringify({
          mode: config.mode,
          palette: config.palette,
          width,
          height,
          time,
          density: config.density,
          speed: config.speed,
          opacity: config.opacity,
          intensity,
        })
      );
      renderWasmScene2D(ctx, sceneJson, width, height);
      rafId = window.requestAnimationFrame(draw);
    };

    const onVisibility = () => {
      if (document.hidden || fxPaused) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    const onFxPause = (ev: Event) => {
      fxPaused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
      onVisibility();
    };

    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('metalearn:fx-pause', onFxPause);
    if (!document.hidden && !fxPaused) {
      rafId = window.requestAnimationFrame(draw);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('metalearn:fx-pause', onFxPause);
    };
  }, [config, staticOnly, intensity]);

  if (!config) return null;

  if (staticOnly) {
    return (
      <div
        aria-hidden="true"
        data-no-print="true"
        className={`pointer-events-none fixed inset-0 z-0 select-none ${className}`}
        style={{ backgroundImage: config.reducedMotionFallback }}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-no-print="true"
      className={`pointer-events-none fixed inset-0 z-0 h-full w-full select-none ${className}`}
    />
  );
};

export default AnimatedThemeCanvas;
