import React from 'react';
import ReactDOM from 'react-dom/client';
import { initWasmMain } from './lib/wasmRuntime';
import {
  LightBootShell,
  WasmBootSplash,
  isLightBootPath,
} from './components/LightBootShell';
import './index.css';

const EARLY_DARK_THEMES = new Set([
  'midnight_focus',
  'dark',
  'forest_calm',
  'forest',
  'warm_amber',
  'sunset',
  'high_contrast',
  'cyberpunk',
  'synthwave',
  'nord',
  'tokyo-night',
  'dracula',
  'catppuccin',
  'nebula',
  'eclipse',
  'mid-autumn',
]);

const EARLY_VALID_THEMES = new Set([
  'midnight_focus',
  'academic_paper',
  'forest_calm',
  'warm_amber',
  'high_contrast',
  'light',
  'dark',
  'paper',
  'high-contrast',
  'glass-ice',
  'cyberpunk',
  'synthwave',
  'bento-pastel',
  'nord',
  'tokyo-night',
  'dracula',
  'catppuccin',
  'cattien',
  'ocean',
  'nebula',
  'eclipse',
  'tet',
  'xmas',
  'mid-autumn',
  'sakura',
]);

const EARLY_THEME_ALIASES: Record<string, string> = {
  forest: 'forest_calm',
  sunset: 'warm_amber',
};

const EARLY_THEME_META_COLORS: Record<string, string> = {
  midnight_focus: '#0A0E17',
  dark: '#0A0E17',
  academic_paper: '#FAF8F4',
  light: '#FAF8F4',
  forest_calm: '#0D1914',
  warm_amber: '#1A1310',
  high_contrast: '#000000',
};

/**
 * Synchronously restores persisted `data-theme` and `.dark` class before the first React paint.
 * Zero inline `<script>` in `index.html` (strict CSP `script-src 'self'` compliant).
 */
function applyPersistedThemeBeforeFirstPaint(): void {
  if (typeof document === 'undefined' || !document.documentElement) return;
  try {
    const root = document.documentElement;
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('metalearn_settings') : null;
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
    const legacy = typeof localStorage !== 'undefined' ? localStorage.getItem('metalearn_theme') : null;
    const prefersDark = Boolean(
      typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches
    );

    const normalizeEarly = (val: unknown): string | null => {
      if (typeof val !== 'string') return null;
      const bare = val.trim().replace(/^theme:/, '');
      if (!bare) return null;
      const mapped = EARLY_THEME_ALIASES[bare] ?? bare;
      return EARLY_VALID_THEMES.has(mapped) ? mapped : null;
    };

    const rawTheme = normalizeEarly(parsed?.theme);
    const wantsSystem =
      parsed?.colorMode === 'system' &&
      (!rawTheme || rawTheme === 'light' || rawTheme === 'dark') &&
      !parsed?.customThemeId;

    let resolvedTheme = prefersDark ? 'dark' : 'light';
    if (wantsSystem) {
      resolvedTheme = prefersDark ? 'dark' : 'light';
    } else if (rawTheme) {
      resolvedTheme = rawTheme;
    } else if (parsed?.theme === 'festive') {
      resolvedTheme = parsed?.festiveVariant === 'xmas' || parsed?.themePack === 'xmas' ? 'xmas' : 'tet';
    } else if (legacy === 'system') {
      resolvedTheme = prefersDark ? 'dark' : 'light';
    } else {
      const fromLegacy = normalizeEarly(legacy);
      if (fromLegacy) resolvedTheme = fromLegacy;
    }

    const isDark =
      EARLY_DARK_THEMES.has(resolvedTheme) ||
      (resolvedTheme === 'high-contrast' && parsed?.highContrastDark === true);

    root.setAttribute('data-theme', resolvedTheme);
    root.classList.toggle('dark', isDark);
    root.style.colorScheme = isDark ? 'dark' : 'light';

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta && EARLY_THEME_META_COLORS[resolvedTheme]) {
      meta.setAttribute('content', EARLY_THEME_META_COLORS[resolvedTheme]);
    }
  } catch {
    // Ignore storage/parsing issues so boot never blocks
  }
}

applyPersistedThemeBeforeFirstPaint();

function scheduleBackgroundSetup(): void {
  if (typeof window === 'undefined') return;

  const triggerFlush = () => {
    void import('./lib/offlineQueue')
      .then((m) => m.flushSubmissionQueue())
      .catch(() => {});
  };

  window.addEventListener('online', triggerFlush);
  window.setTimeout(triggerFlush, 1500);

  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js')
        .then(() => {
          navigator.serviceWorker.addEventListener('message', (event) => {
            if (event.data?.type === 'FLUSH_SUBMISSION_QUEUE') {
              triggerFlush();
            }
          });
        })
        .catch(() => {});
    });
  }
}

async function clearClientCachesAndReload(): Promise<void> {
  try {
    localStorage.removeItem('metalearn_settings');
    localStorage.removeItem('metalearn_theme');
    localStorage.removeItem('metalearn_graphics_tier');
    localStorage.removeItem('metalearn_graphics_tier_manual');
    localStorage.removeItem('metalearn_ultra_smooth_mode');
  } catch {
    // ignore storage errors
  }
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch {
    // ignore cache errors
  }
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
  } catch {
    // ignore SW errors
  }
  window.location.reload();
}

function renderBootRecoveryScreen(rootEl: HTMLElement, err: unknown): void {
  const rawMsg =
    err instanceof Error && err.message ? err.message : 'Không thể khởi động giao diện ứng dụng.';
  const safeMsg = rawMsg.slice(0, 240);

  rootEl.innerHTML = '';

  const shell = document.createElement('div');
  shell.style.cssText =
    'min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#0b1120;color:#f8fafc;font-family:system-ui,-apple-system,Segoe UI,sans-serif;';

  const card = document.createElement('div');
  card.style.cssText =
    'max-width:440px;width:100%;background:#111827;border:1px solid #334155;border-radius:16px;padding:24px;text-align:center;box-shadow:0 20px 40px rgba(0,0,0,0.35);';

  const title = document.createElement('h1');
  title.textContent = 'Không thể khởi động trang';
  title.style.cssText = 'margin:0 0 8px;font-size:18px;font-weight:700;color:#f8fafc;';

  const desc = document.createElement('p');
  desc.textContent =
    'Trình duyệt đang gặp lỗi khi tải phiên bản mới nhất. Hãy tải lại trang hoặc xóa bộ nhớ đệm để khắc phục ngay.';
  desc.style.cssText = 'margin:0 0 12px;font-size:14px;line-height:1.5;color:#cbd5e1;';

  const detail = document.createElement('p');
  detail.textContent = safeMsg;
  detail.style.cssText =
    'margin:0 0 20px;padding:8px 10px;border-radius:8px;background:#0f172a;color:#94a3b8;font-size:12px;word-break:break-word;';

  const actions = document.createElement('div');
  actions.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;justify-content:center;';

  const reloadBtn = document.createElement('button');
  reloadBtn.type = 'button';
  reloadBtn.textContent = 'Tải lại trang';
  reloadBtn.style.cssText =
    'cursor:pointer;border:none;border-radius:10px;padding:10px 16px;font-size:14px;font-weight:600;background:#6366f1;color:#ffffff;';
  reloadBtn.onclick = () => window.location.reload();

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.textContent = 'Xóa cache & Tải lại';
  clearBtn.style.cssText =
    'cursor:pointer;border:1px solid #475569;border-radius:10px;padding:10px 16px;font-size:14px;font-weight:600;background:#1e293b;color:#f8fafc;';
  clearBtn.onclick = () => {
    void clearClientCachesAndReload();
  };

  actions.append(reloadBtn, clearBtn);
  card.append(title, desc, detail, actions);
  shell.append(card);
  rootEl.append(shell);
}

async function initWasmWithRetry(): Promise<void> {
  try {
    await initWasmMain();
  } catch (firstErr) {
    console.warn('[MetaLearn] Initial core runtime load failed, retrying once:', firstErr);
    try {
      await initWasmMain();
    } catch (retryErr) {
      console.warn('[MetaLearn] Continuing in JavaScript fallback mode:', retryErr);
    }
  }
}

async function bootstrap(): Promise<void> {
  const rootEl = document.getElementById('root');
  if (!rootEl) return;

  const root = ReactDOM.createRoot(rootEl);
  const initialPath =
    typeof window !== 'undefined' ? window.location.pathname || '/' : '/';

  const handleLightNavigate = (targetPath: string) => {
    if (typeof window !== 'undefined' && targetPath && targetPath !== window.location.pathname) {
      window.history.pushState(null, '', targetPath);
    }
  };

  // Paint immediately at t = 0ms (Zero blank white screen, zero WASM blocking on Landing/Auth)
  if (isLightBootPath(initialPath)) {
    root.render(
      <React.StrictMode>
        <LightBootShell pathname={initialPath} onNavigateTarget={handleLightNavigate} />
      </React.StrictMode>
    );
  } else {
    root.render(
      <React.StrictMode>
        <WasmBootSplash />
      </React.StrictMode>
    );
  }

  try {
    // Initialize main-thread Rust core BEFORE dynamically importing App & catalog chunks
    // so every module-level catalog & 180+ `getWasmSync()` call site is guaranteed safe.
    await initWasmWithRetry();

    // Warm up background worker runtime after main runtime settles (non-blocking)
    void import('./lib/wasm')
      .then((m) => m.initWasm())
      .catch(() => {});

    scheduleBackgroundSetup();

    const { App } = await import('./App');
    root.render(
      <React.StrictMode>
        <App />
      </React.StrictMode>
    );
  } catch (err) {
    console.error('[MetaLearn] Fatal bootstrap error:', err);
    root.unmount();
    renderBootRecoveryScreen(rootEl, err);
  }
}

void bootstrap();
