import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(frontendRoot, '..');
const wasmCrateDir = path.join(repoRoot, 'wasm-core');
const pkgDir = path.join(wasmCrateDir, 'pkg');
const targetDir = path.join(frontendRoot, 'src', 'wasm-pkg');

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KiB (${bytes} B)`;
  return `${(kb / 1024).toFixed(2)} MiB (${bytes} B)`;
}

function findWasmOptBinary() {
  const isWin = process.platform === 'win32';
  const exeName = isWin ? 'wasm-opt.exe' : 'wasm-opt';

  // 1. Check global PATH
  const probe = spawnSync(exeName, ['--version'], { stdio: 'pipe', shell: false });
  if (probe.status === 0) {
    return exeName;
  }

  // 2. Check wasm-pack cache directories (Windows AppData/Local + Unix ~/.cache)
  const home = os.homedir();
  const cacheRoots = [
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'wasm-pack'),
    process.env.XDG_CACHE_HOME && path.join(process.env.XDG_CACHE_HOME, '.wasm-pack'),
    path.join(home, '.cache', '.wasm-pack'),
    path.join(home, '.cargo', 'bin'),
  ].filter(Boolean);

  for (const root of cacheRoots) {
    if (!fs.existsSync(root)) continue;
    const direct = path.join(root, exeName);
    if (fs.existsSync(direct)) return direct;

    // Walk up to 3 levels deep inside wasm-pack cache (e.g. wasm-opt-version_116/bin/wasm-opt)
    const stack = [{ dir: root, depth: 0 }];
    while (stack.length > 0) {
      const { dir, depth } = stack.pop();
      if (depth > 3) continue;
      let entries = [];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isFile() && entry.name.toLowerCase() === exeName.toLowerCase()) {
          return full;
        }
        if (entry.isDirectory() && depth < 3) {
          stack.push({ dir: full, depth: depth + 1 });
        }
      }
    }
  }

  return null;
}

function copyDirSync(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name === '.gitignore' || entry.name === 'README.md') continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function main() {
  const buildEnv = {
    ...process.env,
    CARGO_PROFILE_RELEASE_LTO: 'true',
    CARGO_PROFILE_RELEASE_OPT_LEVEL: 'z',
    CARGO_PROFILE_RELEASE_CODEGEN_UNITS: '1',
    CARGO_PROFILE_RELEASE_STRIP: 'symbols',
  };

  console.log('[build-wasm] Building wasm-core (LTO=true, opt-level=z, codegen-units=1, strip=symbols, wasm-opt=-Oz)...');
  const wp = spawnSync(
    'wasm-pack',
    ['build', '--target', 'web', '--out-dir', 'pkg', '--release'],
    {
      cwd: wasmCrateDir,
      env: buildEnv,
      stdio: 'inherit',
      shell: false,
    }
  );
  if (wp.status !== 0) {
    console.error(`[build-wasm] wasm-pack build failed with exit code ${wp.status ?? 'unknown'}`);
    process.exit(wp.status ?? 1);
  }

  const wasmFile = path.join(pkgDir, 'wasm_core_bg.wasm');
  if (!fs.existsSync(wasmFile)) {
    console.error(`[build-wasm] Expected compiled binary missing: ${wasmFile}`);
    process.exit(1);
  }

  const beforeBytes = fs.statSync(wasmFile).size;
  console.log(`[build-wasm] Pre-opt .wasm size:  ${formatBytes(beforeBytes)}`);

  const wasmOptBin = findWasmOptBinary();
  let afterBytes = beforeBytes;
  if (wasmOptBin) {
    const tmpOut = `${wasmFile}.opt`;
    console.log(`[build-wasm] Running wasm-opt -Oz via ${wasmOptBin}...`);
    try {
      execFileSync(
        wasmOptBin,
        [
          '-Oz',
          '--enable-bulk-memory',
          '--enable-bulk-memory-opt',
          '--enable-simd',
          '--enable-nontrapping-float-to-int',
          '--enable-sign-ext',
          '--enable-mutable-globals',
          '--enable-reference-types',
          '--enable-multivalue',
          '--strip-debug',
          '--strip-producers',
          wasmFile,
          '-o',
          tmpOut,
        ],
        { stdio: 'inherit' }
      );
      fs.renameSync(tmpOut, wasmFile);
      afterBytes = fs.statSync(wasmFile).size;
      const saved = beforeBytes - afterBytes;
      const pct = beforeBytes > 0 ? ((saved / beforeBytes) * 100).toFixed(1) : '0.0';
      console.log(`[build-wasm] Post-opt .wasm size: ${formatBytes(afterBytes)} (saved ${formatBytes(saved)} / ${pct}%)`);
    } catch (err) {
      if (fs.existsSync(tmpOut)) fs.rmSync(tmpOut, { force: true });
      console.warn(`[build-wasm] wasm-opt failed (continuing with unoptimized release .wasm): ${err?.message ?? err}`);
    }
  } else {
    console.log('[build-wasm] wasm-opt not found in PATH or wasm-pack cache — keeping LTO+opt-level=z+strip .wasm');
  }

  fs.rmSync(targetDir, { recursive: true, force: true });
  copyDirSync(pkgDir, targetDir);
  console.log(`[build-wasm] Synced wasm-core/pkg -> frontend/src/wasm-pkg (${formatBytes(afterBytes)})`);
}

main();
