#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { readdirSync, writeFileSync, existsSync, readFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const outputRoot = path.resolve(process.cwd(), 'output/roborock');
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const swiftOcrScript = path.join(scriptDir, 'apple_ocr.swift');
const buildCatalogScript = path.join(scriptDir, 'build_product_catalog.mjs');
const concurrency = Math.max(1, Number(process.env.OCR_CONCURRENCY || 8));
const swiftCacheRoot = path.join(outputRoot, '.swift-cache');
const clangModuleCachePath = path.join(swiftCacheRoot, 'clang-modules');
const swiftModuleCachePath = path.join(swiftCacheRoot, 'swift-modules');

function runAppleOcr(imagePath) {
  mkdirSync(clangModuleCachePath, { recursive: true });
  mkdirSync(swiftModuleCachePath, { recursive: true });
  const out = execFileSync('swift', [swiftOcrScript, imagePath], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 50 * 1024 * 1024,
    env: {
      ...process.env,
      CLANG_MODULE_CACHE_PATH: clangModuleCachePath,
      SWIFT_MODULECACHE_PATH: swiftModuleCachePath,
    },
  });
  return out.trim();
}

async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;
  async function runWorker() {
    while (nextIndex < items.length) {
      const current = nextIndex++;
      results[current] = await worker(items[current], current);
    }
  }
  const workers = Array.from({ length: Math.min(limit, items.length) }, () => runWorker());
  await Promise.all(workers);
  return results;
}

function isImageFile(name) {
  return /\.(png|jpe?g|webp|gif|avif)$/i.test(name);
}

async function main() {
  const dirs = readdirSync(outputRoot, { withFileTypes: true })
    .filter(d => d.isDirectory())
    .map(d => d.name)
    .filter(name => existsSync(path.join(outputRoot, name, 'product-info.json')));

  for (const dirName of dirs) {
    const dir = path.join(outputRoot, dirName);
    const productInfo = JSON.parse(readFileSync(path.join(dir, 'product-info.json'), 'utf8'));
    const productName = productInfo?.data?.name || dirName;
    const files = readdirSync(dir).filter(isImageFile).sort();
    const results = await mapWithConcurrency(files, concurrency, async (file) => {
      try {
        return { file, text: runAppleOcr(path.join(dir, file)) };
      } catch (error) {
        return { file, text: `[OCR ERROR] ${error?.message || String(error)}` };
      }
    });

    const lines = [`# ${productName}`, ''];
    for (const result of results) {
      lines.push(`## ${result.file}`);
      lines.push(result.text || '(no text detected)');
      lines.push('');
    }
    writeFileSync(path.join(dir, 'ocr.txt'), lines.join('\n'), 'utf8');
  }

  // Rebuild CSV catalogs after OCR so extracted fields are reflected immediately.
  execFileSync(process.execPath, [buildCatalogScript], {
    encoding: 'utf8',
    stdio: 'inherit',
  });
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
