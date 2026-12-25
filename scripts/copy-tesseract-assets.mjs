import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rootDir = process.cwd();
const outRoot = path.join(rootDir, 'public', 'tesseract');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function copyIfChanged(src, dest) {
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required Tesseract asset: ${src}`);
  }
  ensureDir(path.dirname(dest));
  if (fs.existsSync(dest)) {
    const srcStat = fs.statSync(src);
    const destStat = fs.statSync(dest);
    if (srcStat.size === destStat.size) return false;
  }
  fs.copyFileSync(src, dest);
  return true;
}

function resolvePkgDir(pkgName) {
  const pkgJsonPath = require.resolve(`${pkgName}/package.json`, { paths: [rootDir] });
  return path.dirname(pkgJsonPath);
}

function main() {
  const tesseractDir = resolvePkgDir('tesseract.js');
  const coreDir = resolvePkgDir('tesseract.js-core');
  const engDir = resolvePkgDir('@tesseract.js-data/eng');

  const files = [
    {
      src: path.join(tesseractDir, 'dist', 'worker.min.js'),
      dest: path.join(outRoot, 'worker.min.js')
    },
    {
      src: path.join(coreDir, 'tesseract-core-lstm.wasm.js'),
      dest: path.join(outRoot, 'core', 'tesseract-core-lstm.wasm.js')
    },
    {
      src: path.join(coreDir, 'tesseract-core-simd-lstm.wasm.js'),
      dest: path.join(outRoot, 'core', 'tesseract-core-simd-lstm.wasm.js')
    },
    {
      src: path.join(coreDir, 'tesseract-core-relaxedsimd-lstm.wasm.js'),
      dest: path.join(outRoot, 'core', 'tesseract-core-relaxedsimd-lstm.wasm.js')
    },
    {
      src: path.join(engDir, '4.0.0_best_int', 'eng.traineddata.gz'),
      dest: path.join(outRoot, 'lang', 'eng.traineddata.gz')
    }
  ];

  let copiedCount = 0;
  for (const f of files) {
    if (copyIfChanged(f.src, f.dest)) copiedCount++;
  }
  console.log(`[copy-tesseract-assets] Ready in public/tesseract (${copiedCount} updated, ${files.length} total).`);
}

main();
