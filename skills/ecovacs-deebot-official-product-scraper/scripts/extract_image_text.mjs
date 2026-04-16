#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const outputRoot = path.resolve(process.cwd(), 'output/ecovacs');
const dedupedListPath = path.join(outputRoot, 'ecovacs-deebot-official-product-scraper.json');
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const swiftOcrScript = path.join(scriptDir, 'apple_ocr.swift');
const concurrency = Math.max(1, Number(process.env.OCR_CONCURRENCY || 8));
const swiftCacheRoot = path.join(outputRoot, '.swift-cache');
const clangModuleCachePath = path.join(swiftCacheRoot, 'clang-modules');
const swiftModuleCachePath = path.join(swiftCacheRoot, 'swift-modules');

function normalizeSegment(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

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
  return /\.(png|jpe?g|webp|gif)$/i.test(name);
}

function getTargetDirs() {
  const list = JSON.parse(readFileSync(dedupedListPath, 'utf8'));
  const models = Array.isArray(list?.list) ? list.list.map(item => normalizeSegment(item.goods_model)).filter(Boolean) : [];
  return models
    .map(name => path.join(outputRoot, name))
    .filter(dir => existsSync(path.join(dir, 'product-assets.json')));
}

async function main() {
  const dirs = getTargetDirs();

  for (const dir of dirs) {
    const manifest = JSON.parse(readFileSync(path.join(dir, 'product-assets.json'), 'utf8'));
    const files = readdirSync(dir).filter(isImageFile).sort();
    const results = await mapWithConcurrency(files, concurrency, async file => {
      try {
        return { file, text: runAppleOcr(path.join(dir, file)) };
      } catch (error) {
        return { file, text: `[OCR ERROR] ${error?.message || String(error)}` };
      }
    });

    const lines = [`# ${manifest.title || path.basename(dir)}`, ''];
    for (const result of results) {
      lines.push(`## ${result.file}`);
      lines.push(result.text || '(no text detected)');
      lines.push('');
    }
    writeFileSync(path.join(dir, 'ocr.txt'), lines.join('\n'), 'utf8');
    process.stdout.write(`${manifest.title || path.basename(dir)}: ${results.length} OCR files\n`);
  }
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
