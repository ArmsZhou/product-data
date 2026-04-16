#!/usr/bin/env node
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import path from 'node:path';

const outputRoot = path.resolve(process.cwd(), 'output/ecovacs');
const listPath = path.join(outputRoot, 'ecovacs-deebot-official-product-scraper.json');
const productLimit = Number.parseInt(process.env.ECOVACS_PRODUCT_LIMIT || '0', 10);

function sanitizeSegment(value) {
  return String(value || '')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function productDir(product) {
  return path.join(
    outputRoot,
    sanitizeSegment(product.goods_model || product.name || product.title || product.product_url || 'unknown-product'),
  );
}

function uniq(items) {
  return [...new Set(items)];
}

function extractDescriptionHtml(html) {
  const startMarker = '<div class="tab-panel goods-description">';
  const endMarker = '<div class="tab-panel goods-parameters">';
  const startIndex = html.indexOf(startMarker);
  if (startIndex === -1) {
    return '';
  }

  const endIndex = html.indexOf(endMarker, startIndex);
  if (endIndex === -1) {
    return html.slice(startIndex);
  }

  return html.slice(startIndex, endIndex);
}

function extractImageUrls(html, baseUrl) {
  const descriptionHtml = extractDescriptionHtml(html);
  const sourceHtml = descriptionHtml || html;
  const candidates = [];

  for (const match of sourceHtml.matchAll(/https?:\/\/[^"'\\s>]+\.(?:png|jpg|jpeg|webp|gif)(?:\?[^"'\\s>]*)?/gi)) {
    candidates.push(match[0]);
  }

  for (const match of sourceHtml.matchAll(/(?:src|data-src|data-background|content|_src)="([^"]+\.(?:png|jpg|jpeg|webp|gif)(?:\?[^"]*)?)"/gi)) {
    try {
      candidates.push(new URL(match[1], baseUrl).href);
    } catch {}
  }

  return uniq(candidates).filter(url => {
    try {
      const parsed = new URL(url);
      return parsed.hostname.endsWith('ecovacs.cn');
    } catch {
      return false;
    }
  });
}

async function downloadFile(url, filePath) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; product-data-bot/1.0)',
      Referer: 'https://www.ecovacs.cn/',
    },
  });

  if (!res.ok) {
    throw new Error(`GET ${url} failed: ${res.status} ${res.statusText}`);
  }

  const bytes = Buffer.from(await res.arrayBuffer());
  writeFileSync(filePath, bytes);
}

async function main() {
  const list = JSON.parse(readFileSync(listPath, 'utf8'));
  const allProducts = Array.isArray(list?.list) ? list.list : [];
  const products = productLimit > 0 ? allProducts.slice(0, productLimit) : allProducts;

  for (const product of products) {
    const dir = productDir(product);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });

    const detailUrl = product.goods_url || product.product_url || product.detail_url;
    if (!detailUrl) {
      continue;
    }

    const res = await fetch(detailUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; product-data-bot/1.0)',
        Referer: 'https://www.ecovacs.cn/deebot',
      },
    });

    if (!res.ok) {
      throw new Error(`GET ${detailUrl} failed: ${res.status} ${res.statusText}`);
    }

    const html = await res.text();
    writeFileSync(path.join(dir, 'product.html'), html, 'utf8');

    const imageUrls = extractImageUrls(html, detailUrl);
    const manifest = {
      title: product.goods_model || product.name || product.title || '',
      detail_url: detailUrl,
      downloaded_at: new Date().toISOString(),
      image_count: imageUrls.length,
      image_urls: imageUrls,
    };
    writeFileSync(path.join(dir, 'product-assets.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');

    for (let index = 0; index < imageUrls.length; index += 1) {
      const imageUrl = imageUrls[index];
      const parsed = new URL(imageUrl);
      const fileName = `${String(index + 1).padStart(3, '0')}-${basename(parsed.pathname) || 'image'}`;
      await downloadFile(imageUrl, path.join(dir, fileName));
    }

    process.stdout.write(`${product.goods_model || product.name || product.title || detailUrl}: ${imageUrls.length} images\n`);
  }
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
