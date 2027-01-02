import { describe, expect, it } from 'vitest';
import { sanitizeExamShareCode } from '@/pages/ExamRoomPage';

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

const FRONTEND_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('Blank Screen RCA Prevention & /exam/:code Sanitization', () => {
  it('vite.config.ts enforces base: "/" and isolates wasm-runtime away from shop-catalog', () => {
    const viteCfg = fs.readFileSync(path.resolve(FRONTEND_ROOT, 'vite.config.ts'), 'utf-8');
    expect(viteCfg).toContain("base: '/'");
    expect(viteCfg).toContain("return 'wasm-runtime'");
    const wasmIdx = viteCfg.indexOf("return 'wasm-runtime'");
    const catalogIdx = viteCfg.indexOf("return 'shop-catalog'");
    expect(wasmIdx).toBeGreaterThan(-1);
    expect(catalogIdx).toBeGreaterThan(wasmIdx);
  });

  it('main.tsx mounts React immediately without blocking on WASM, avoids eager catalog imports, and has a visible recovery screen', () => {
    const mainSrc = fs.readFileSync(path.resolve(FRONTEND_ROOT, 'src/main.tsx'), 'utf-8');
    expect(mainSrc).not.toMatch(/from\s+['"]\.\/lib\/offlineQueue['"]/);
    expect(mainSrc).not.toMatch(/from\s+['"]@\/catalog/);
    expect(mainSrc).toContain('renderBootRecoveryScreen');
    expect(mainSrc).toContain('Xóa cache & Tải lại');
    expect(mainSrc).toContain('warmUpWasmMainBackground');
    expect(mainSrc).toContain('try {');
    const bootstrapBody = mainSrc.slice(mainSrc.indexOf('function bootstrap'));
    const renderPos = bootstrapBody.indexOf('root.render');
    expect(renderPos).toBeGreaterThan(-1);
    const beforeRenderCode = bootstrapBody
      .slice(0, renderPos)
      .replace(/\/\/[^\n]*/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '');
    expect(beforeRenderCode).not.toMatch(/\bawait\b/);
  });

  it('ErrorBoundary logs runtime errors and offers both reload and cache reset actions', () => {
    const ebSrc = fs.readFileSync(
      path.resolve(FRONTEND_ROOT, 'src/components/ErrorBoundary.tsx'),
      'utf-8'
    );
    expect(ebSrc).toContain("console.error('[ErrorBoundary]'");
    expect(ebSrc).toContain('resetBrowserCacheAndReload');
    expect(ebSrc).toContain('Xóa cache &amp; Tải lại');
  });

  it('Service Worker bumps cache version and refuses to cache text/html under static asset URLs', () => {
    const swSrc = fs.readFileSync(path.resolve(FRONTEND_ROOT, 'public/sw.js'), 'utf-8');
    expect(swSrc).toContain('metalearn-shell-v3');
    expect(swSrc).toContain("!ct.startsWith('text/html')");
  });

  it('sanitizeExamShareCode strips ?fbclid=..., fragments, slashes, and preserves case-insensitive codes', () => {
    expect(
      sanitizeExamShareCode('T7VVZ8FH?fbclid=IwY2xjawWdaTdleHRuA2FlbQIxMQBwZG9mBHNydG0')
    ).toBe('T7VVZ8FH');
    expect(sanitizeExamShareCode('r9hxx9')).toBe('r9hxx9');
    expect(sanitizeExamShareCode(' abq6jb#top ')).toBe('abq6jb');
    expect(sanitizeExamShareCode('/qp3wcu/?utm_source=messenger')).toBe('qp3wcu');
    expect(sanitizeExamShareCode(encodeURIComponent('T7VVZ8FH?fbclid=abc'))).toBe('T7VVZ8FH');
    expect(sanitizeExamShareCode('   ')).toBe('');
  });
});
