import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const PRECOMPRESS_EXT_RE = /\.(js|mjs|css|wasm|svg|html|json|webmanifest|txt)$/i;
const PRECOMPRESS_MIN_BYTES = 512;

/**
 * Build-time static asset pre-compressor (.br quality 11 + .gz level 9).
 * Uses Node built-in `node:zlib` and `node:fs` with zero extra npm dependencies
 * so the Rust Axum static file server can serve pre-compressed assets directly.
 */
function precompressStaticPlugin(): Plugin {
  let outDir = path.resolve(__dirname, 'dist');
  return {
    name: 'metalearn-precompress-static',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      if (!fs.existsSync(outDir)) return;
      let scanned = 0;
      let brCount = 0;
      let gzCount = 0;

      const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const fullPath = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(fullPath);
            continue;
          }
          if (!entry.isFile() || !PRECOMPRESS_EXT_RE.test(entry.name)) {
            continue;
          }
          const stat = fs.statSync(fullPath);
          if (stat.size < PRECOMPRESS_MIN_BYTES) {
            continue;
          }
          scanned += 1;
          let raw: Buffer | null = fs.readFileSync(fullPath);
          const rawLen = raw.length;
          const brQuality = rawLen >= 512 * 1024 ? 4 : 6;

          const br = zlib.brotliCompressSync(raw, {
            params: {
              [zlib.constants.BROTLI_PARAM_QUALITY]: brQuality,
              [zlib.constants.BROTLI_PARAM_LGWIN]: 19,
            },
          });
          if (br.length < rawLen) {
            fs.writeFileSync(`${fullPath}.br`, br);
            brCount += 1;
          }

          const gz = zlib.gzipSync(raw, { level: 6 });
          if (gz.length < rawLen) {
            fs.writeFileSync(`${fullPath}.gz`, gz);
            gzCount += 1;
          }
          raw = null;
        }
      };

      walk(outDir);
      console.log(
        `[precompress] Processed ${scanned} assets -> ${brCount} .br (q=4/6), ${gzCount} .gz (level=6)`
      );
    },
  };
}

/**
 * Injects `<link rel="preload" as="fetch" type="application/wasm" crossorigin>`
 * for the emitted `wasm_core*.wasm` asset so browsers stream-compile WASM
 * in parallel with the entry JavaScript bundle.
 */
function wasmPreloadPlugin(): Plugin {
  let wasmPublicHref = '';
  return {
    name: 'metalearn-wasm-preload',
    apply: 'build',
    generateBundle(_options, bundle) {
      for (const fileName of Object.keys(bundle)) {
        if (fileName.endsWith('.wasm') && fileName.includes('wasm_core')) {
          wasmPublicHref = `/${fileName.replace(/^\/+/, '')}`;
          break;
        }
      }
    },
    transformIndexHtml(html) {
      if (!wasmPublicHref) return html;
      return [
        {
          tag: 'link',
          attrs: {
            rel: 'preload',
            href: wasmPublicHref,
            as: 'fetch',
            type: 'application/wasm',
            crossorigin: '',
          },
          injectTo: 'head-prepend',
        },
      ];
    },
  };
}

export default defineConfig({
  base: '/',
  plugins: [react(), wasmPreloadPlugin(), precompressStaticPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
        ws: true,
      },
      '/healthz': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    reportCompressedSize: false,
    assetsInlineLimit: 4096,
    rollupOptions: {
      maxParallelFileOps: 2,
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/');
          if (
            normalized.includes('node_modules/react/') ||
            normalized.includes('node_modules/react-dom/') ||
            normalized.includes('node_modules/react-router-dom/') ||
            normalized.includes('node_modules/react-router/') ||
            normalized.includes('node_modules/scheduler/') ||
            normalized.includes('vite/preload-helper')
          ) {
            return 'vendor';
          }
          if (normalized.includes('node_modules/lucide-react/')) return 'icons';
          if (normalized.includes('node_modules/@tanstack/react-virtual/')) return 'virtual';
          if (normalized.includes('node_modules/framer-motion/')) return 'motion';
          if (
            normalized.includes('node_modules/three/') ||
            normalized.includes('node_modules/@react-three/') ||
            normalized.includes('node_modules/three-stdlib/') ||
            normalized.includes('node_modules/troika-')
          ) {
            return 'three';
          }
          if (normalized.includes('node_modules/jsxgraph/')) return 'jsxgraph';
          if (normalized.includes('node_modules/mathlive/')) return 'mathlive';
          if (normalized.includes('node_modules/mermaid/')) return 'mermaid';
          if (normalized.includes('node_modules/katex/')) return 'math';
          if (normalized.includes('node_modules/xlsx/')) return 'xlsx';
          if (normalized.includes('node_modules/pdfjs-dist/')) return 'pdfjs';
          if (normalized.includes('node_modules/tesseract.js/')) return 'tesseract';
          if (normalized.endsWith('.css')) return undefined;
          if (
            normalized.includes('/src/wasm-pkg/') ||
            normalized.includes('/src/lib/wasmRuntime')
          ) {
            return 'wasm-runtime';
          }
          if (normalized.includes('/src/catalog/')) return 'shop-catalog';
          if (normalized.includes('/src/effects/')) return 'effects-engine';
          if (normalized.includes('/src/curriculum/')) return 'curriculum-data';
        },
      },
    },
  },
  optimizeDeps: {
    exclude: ['wasm_core'],
  },
  worker: {
    format: 'es',
  },
});
