import { describe, expect, it } from 'vitest';
import {
  CURATED_LEARNING_THEMES,
  LEGACY_THEME_STORAGE_KEY,
  THEME_SETTINGS_STORAGE_KEY,
  applyThemeToDom,
  isThemeDark,
  loadPersistedAppearanceSettings,
  normalizeSettings,
  resolveCanonicalThemeId,
  type DomThemeTarget,
  type LearningThemeId,
} from '@/contexts/ThemeContext';
import {
  SIDEBAR_COLLAPSED_STORAGE_KEY,
  readSidebarCollapsed,
  shouldToggleSidebarFromKeyEvent,
  writeSidebarCollapsed,
} from '@/components/Layout';

type NodeFsModule = {
  readFileSync(filePath: string, encoding: 'utf-8'): string;
};
type NodePathModule = {
  resolve(...paths: string[]): string;
  dirname(filePath: string): string;
};
type NodeUrlModule = {
  fileURLToPath(url: string): string;
};

const loadNodeBuiltin = async <T>(specifier: string): Promise<T> =>
  (await import(/* @vite-ignore */ specifier)) as T;

const fs = await loadNodeBuiltin<NodeFsModule>('node:fs');
const path = await loadNodeBuiltin<NodePathModule>('node:path');
const { fileURLToPath } = await loadNodeBuiltin<NodeUrlModule>('node:url');

const SRC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function createMockDomRoot(): {
  root: DomThemeTarget;
  attrs: Map<string, string>;
  classes: Set<string>;
  styles: Map<string, string>;
} {
  const attrs = new Map<string, string>();
  const classes = new Set<string>();
  const styles = new Map<string, string>();

  const root: DomThemeTarget = {
    setAttribute(name: string, value: string) {
      attrs.set(name, value);
    },
    removeAttribute(name: string) {
      attrs.delete(name);
    },
    classList: {
      toggle(token: string, force?: boolean) {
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
      remove(...tokens: string[]) {
        for (const t of tokens) classes.delete(t);
      },
    },
    style: {
      colorScheme: '',
      setProperty(prop: string, value: string) {
        styles.set(prop, value);
      },
      removeProperty(prop: string) {
        styles.delete(prop);
      },
    },
  };

  return { root, attrs, classes, styles };
}

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
    removeItem(key: string) {
      map.delete(key);
    },
    clear() {
      map.clear();
    },
  };
}

describe('Wave 3 Track 3C — Real Semantic Theme Engine (5 Curated Themes)', () => {
  it('exposes all 5 curated themes with distinct data-theme attributes and exact .dark class toggling', () => {
    const expectedIds: LearningThemeId[] = [
      'midnight_focus',
      'academic_paper',
      'forest_calm',
      'warm_amber',
      'high_contrast',
    ];
    expect(CURATED_LEARNING_THEMES.map((t) => t.id)).toEqual(expectedIds);

    const { root, attrs, classes } = createMockDomRoot();
    // Simulate starting from a dark theme with `.dark` already present
    classes.add('dark');

    // 1. academic_paper MUST remove `.dark` immediately and switch colorScheme to light
    const paperRes = applyThemeToDom(root, 'academic_paper');
    expect(paperRes).toEqual({ activeTheme: 'academic_paper', isDark: false });
    expect(attrs.get('data-theme')).toBe('academic_paper');
    expect(classes.has('dark')).toBe(false);
    expect(root.style.colorScheme).toBe('light');

    // 2. All 4 dark curated themes MUST set distinct `data-theme` and add `.dark`
    const darkCurated: LearningThemeId[] = [
      'midnight_focus',
      'forest_calm',
      'warm_amber',
      'high_contrast',
    ];
    const seenDataThemes = new Set<string>([attrs.get('data-theme')!]);

    for (const themeId of darkCurated) {
      const res = applyThemeToDom(root, themeId);
      expect(res).toEqual({ activeTheme: themeId, isDark: true });
      expect(attrs.get('data-theme')).toBe(themeId);
      expect(classes.has('dark')).toBe(true);
      expect(root.style.colorScheme).toBe('dark');
      seenDataThemes.add(attrs.get('data-theme')!);
    }

    expect(seenDataThemes.size).toBe(5);

    // 3. Switching back to academic_paper or legacy light removes `.dark` cleanly
    applyThemeToDom(root, 'academic_paper');
    expect(attrs.get('data-theme')).toBe('academic_paper');
    expect(classes.has('dark')).toBe(false);

    applyThemeToDom(root, 'light');
    expect(attrs.get('data-theme')).toBe('light');
    expect(classes.has('dark')).toBe(false);
  });

  it('resolves curated aliases and never silently overwrites explicit themes with system mode', () => {
    expect(resolveCanonicalThemeId('midnight_focus')).toBe('midnight_focus');
    expect(resolveCanonicalThemeId('academic_paper')).toBe('academic_paper');
    expect(resolveCanonicalThemeId('forest_calm')).toBe('forest_calm');
    expect(resolveCanonicalThemeId('forest')).toBe('forest_calm');
    expect(resolveCanonicalThemeId('warm_amber')).toBe('warm_amber');
    expect(resolveCanonicalThemeId('sunset')).toBe('warm_amber');
    expect(resolveCanonicalThemeId('high_contrast')).toBe('high_contrast');

    expect(isThemeDark('academic_paper')).toBe(false);
    expect(isThemeDark('midnight_focus')).toBe(true);
    expect(isThemeDark('forest_calm')).toBe(true);
    expect(isThemeDark('warm_amber')).toBe(true);
    expect(isThemeDark('high_contrast')).toBe(true);

    const normalizedPaper = normalizeSettings({ theme: 'academic_paper' });
    expect(normalizedPaper.theme).toBe('academic_paper');
    expect(normalizedPaper.colorMode).toBe('light');

    const normalizedForest = normalizeSettings({ theme: 'forest_calm' });
    expect(normalizedForest.theme).toBe('forest_calm');
    expect(normalizedForest.colorMode).toBe('dark');
  });

  it('persists and restores chosen themes from localStorage accurately', () => {
    const prevStorage = globalThis.localStorage;
    const mockStorage = createMemoryStorage();
    Object.defineProperty(globalThis, 'localStorage', {
      value: mockStorage,
      configurable: true,
      writable: true,
    });

    try {
      const saved = normalizeSettings({ theme: 'warm_amber', colorMode: 'dark' });
      localStorage.setItem(THEME_SETTINGS_STORAGE_KEY, JSON.stringify(saved));
      localStorage.setItem(LEGACY_THEME_STORAGE_KEY, 'warm_amber');

      const restored = loadPersistedAppearanceSettings();
      expect(restored.theme).toBe('warm_amber');
      expect(restored.colorMode).toBe('dark');

      const savedPaper = normalizeSettings({ theme: 'academic_paper', colorMode: 'light' });
      localStorage.setItem(THEME_SETTINGS_STORAGE_KEY, JSON.stringify(savedPaper));
      localStorage.setItem(LEGACY_THEME_STORAGE_KEY, 'academic_paper');

      const restoredPaper = loadPersistedAppearanceSettings();
      expect(restoredPaper.theme).toBe('academic_paper');
      expect(restoredPaper.colorMode).toBe('light');
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        value: prevStorage,
        configurable: true,
        writable: true,
      });
    }
  });

  it('guarantees CSS cascade order in index.css so html.dark NEVER overrides any html[data-theme] rule', () => {
    const css = fs.readFileSync(path.resolve(SRC_DIR, 'index.css'), 'utf-8');

    // Find standalone `html.dark {` fallback
    const darkFallbackMatch = /^html\.dark\s*\{/m.exec(css);
    expect(darkFallbackMatch, 'index.css must declare standalone html.dark fallback').not.toBeNull();
    const darkFallbackIndex = darkFallbackMatch!.index;

    // Ensure there is NO later standalone `html.dark` override after the curated themes
    const laterDarkFallback = /^html\.dark\s*\{/m.exec(css.slice(darkFallbackIndex + 10));
    expect(laterDarkFallback).toBeNull();

    // All 5 curated themes + legacy light/dark MUST appear strictly AFTER standalone `html.dark`
    const requiredSelectors = [
      "html[data-theme='midnight_focus']",
      "html[data-theme='academic_paper']",
      "html[data-theme='forest_calm']",
      "html[data-theme='warm_amber']",
      "html[data-theme='high_contrast']",
      "html[data-theme='light']",
      "html[data-theme='dark']",
    ];

    for (const sel of requiredSelectors) {
      const idx = css.indexOf(sel);
      expect(idx, `index.css missing selector ${sel}`).toBeGreaterThan(darkFallbackIndex);
    }

    // All 7 standard semantic tokens must be present and synchronized alongside RGB triplets
    for (const token of [
      '--bg-canvas:',
      '--bg-surface:',
      '--bg-elevated:',
      '--text-primary:',
      '--text-secondary:',
      '--border-subtle:',
      '--accent-primary:',
      '--color-canvas:',
      '--color-surface:',
    ]) {
      expect(css, `index.css missing semantic token ${token}`).toContain(token);
    }

    // High-contrast theme uses pure #000000 canvas, #0D0D0D surface, #FFFFFF text, 2px borders
    expect(css).toContain('--bg-canvas: #000000;');
    expect(css).toContain('--bg-surface: #0D0D0D;');
    expect(css).toContain('--text-primary: #FFFFFF;');
    expect(css).toContain('--bg-canvas: #FAF8F4;');
    expect(css).toContain('--bg-canvas: #0D1914;');
    expect(css).toContain('--bg-canvas: #1A1310;');
    expect(css).toContain('--bg-canvas: #0A0E17;');

    // main.tsx applies persisted theme synchronously before React paint (zero inline script in index.html)
    const mainSrc = fs.readFileSync(path.resolve(SRC_DIR, 'main.tsx'), 'utf-8');
    expect(mainSrc).toContain('applyPersistedThemeBeforeFirstPaint()');
  });
});

describe('Wave 3 Track 3C — Collapsible Sidebar (240px <-> 68px, Ctrl+B) & UI Decluttering', () => {
  it('persists sidebar collapsed state via metalearn_sidebar_collapsed in localStorage', () => {
    const store = createMemoryStorage();
    expect(SIDEBAR_COLLAPSED_STORAGE_KEY).toBe('metalearn_sidebar_collapsed');
    expect(readSidebarCollapsed(store)).toBe(false);

    writeSidebarCollapsed(true, store);
    expect(store.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY)).toBe('true');
    expect(readSidebarCollapsed(store)).toBe(true);

    writeSidebarCollapsed(false, store);
    expect(store.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY)).toBe('false');
    expect(readSidebarCollapsed(store)).toBe(false);
  });

  it('triggers sidebar collapse on Ctrl+B / Cmd+B but ignores editable inputs, textareas, and contentEditable', () => {
    expect(shouldToggleSidebarFromKeyEvent({ key: 'b', ctrlKey: true, target: { tagName: 'DIV' } })).toBe(
      true
    );
    expect(shouldToggleSidebarFromKeyEvent({ key: 'B', metaKey: true, target: { tagName: 'BODY' } })).toBe(
      true
    );
    expect(shouldToggleSidebarFromKeyEvent({ key: 'b', ctrlKey: false, metaKey: false })).toBe(false);
    expect(shouldToggleSidebarFromKeyEvent({ key: 'k', ctrlKey: true })).toBe(false);
    expect(shouldToggleSidebarFromKeyEvent({ key: 'b', ctrlKey: true, shiftKey: true })).toBe(false);
    expect(shouldToggleSidebarFromKeyEvent({ key: 'b', ctrlKey: true, altKey: true })).toBe(false);

    // Must NOT hijack Ctrl+B while typing in editable elements
    expect(
      shouldToggleSidebarFromKeyEvent({ key: 'b', ctrlKey: true, target: { tagName: 'INPUT' } })
    ).toBe(false);
    expect(
      shouldToggleSidebarFromKeyEvent({ key: 'b', ctrlKey: true, target: { tagName: 'TEXTAREA' } })
    ).toBe(false);
    expect(
      shouldToggleSidebarFromKeyEvent({
        key: 'b',
        ctrlKey: true,
        target: { tagName: 'DIV', isContentEditable: true },
      })
    ).toBe(false);
    expect(
      shouldToggleSidebarFromKeyEvent({
        key: 'b',
        ctrlKey: true,
        target: { tagName: 'SPAN', getAttribute: (n) => (n === 'contenteditable' ? 'true' : null) },
      })
    ).toBe(false);
  });

  it('wires 240px <-> 68px collapsible sidebar, UserAvatarWithFrame/UserBadgeTitle, single-focus dashboard, and zero leaked jargon', () => {
    const layoutSrc = fs.readFileSync(path.resolve(SRC_DIR, 'components', 'Layout.tsx'), 'utf-8');
    expect(layoutSrc).toContain('w-[240px]');
    expect(layoutSrc).toContain('w-[68px]');
    expect(layoutSrc).toContain('sidebar-collapse-toggle');
    expect(layoutSrc).toContain('shouldToggleSidebarFromKeyEvent');
    expect(layoutSrc).toContain('UserAvatarWithFrame');
    expect(layoutSrc).toContain('UserBadgeTitle');
    expect(layoutSrc).toContain('frameTier={equippedFrameTier}');
    expect(layoutSrc).toContain('overflow-x-clip');

    const dashSrc = fs.readFileSync(
      path.resolve(SRC_DIR, 'pages', 'StudentDashboardPage.tsx'),
      'utf-8'
    );
    expect(dashSrc).toContain('primary-focus-hero');
    expect(dashSrc).toContain('dashboard-details-toggle');
    expect(dashSrc).toContain('UserAvatarWithFrame');
    expect(dashSrc).toContain('UserBadgeTitle');

    // Verify zero hardcoded dark backgrounds or internal jargon in owned student-facing UI files
    const ownedUiFiles = [
      'components/Layout.tsx',
      'components/SettingsDrawer.tsx',
      'pages/SettingsPage.tsx',
      'pages/StudentDashboardPage.tsx',
      'components/exams/PreExamThemePicker.tsx',
    ];
    for (const rel of ownedUiFiles) {
      const content = fs.readFileSync(path.resolve(SRC_DIR, rel), 'utf-8');
      const runtimeOnly = content
        .split(/\r?\n/)
        .filter((line) => {
          const t = line.trim();
          return !t.startsWith('//') && !t.startsWith('*') && !t.startsWith('import ');
        })
        .join('\n');
      expect(runtimeOnly, `${rel} should not hardcode bg-slate-9* or bg-[#...]`).not.toMatch(
        /bg-slate-9|bg-\[#/
      );
      expect(runtimeOnly, `${rel} should not leak MongoDB/L1 Cache/JWT/WASM jargon`).not.toMatch(
        /\bMongoDB\b|\bL1 Cache\b|\bJWT\b|\bWASM\b/
      );
    }
  });
});
