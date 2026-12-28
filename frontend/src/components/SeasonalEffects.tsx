import { Suspense, lazy } from 'react';
import { useTheme } from '@/contexts/ThemeContext';
import { isWasmMainReady } from '@/lib/wasmRuntime';

const STATIC_BASIC_THEMES = new Set(['light', 'dark', 'paper', 'high-contrast']);

const LazyAnimatedThemeCanvas = lazy(() =>
  import('@/effects/AnimatedThemeCanvas').then((m) => ({ default: m.AnimatedThemeCanvas }))
);

export function SeasonalEffects() {
  const { settings, activeTheme } = useTheme();
  const isMobile =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 767px)').matches;

  if (
    isMobile ||
    settings.lowSpecMode ||
    settings.reduceMotion ||
    STATIC_BASIC_THEMES.has(activeTheme) ||
    !isWasmMainReady()
  ) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      <LazyAnimatedThemeCanvas
        themeId={activeTheme}
        reduceMotion={settings.reduceMotion}
        lowSpecMode={settings.lowSpecMode}
        intensity="normal"
      />
    </Suspense>
  );
}
