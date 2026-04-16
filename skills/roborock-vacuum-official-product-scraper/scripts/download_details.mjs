#!/usr/bin/env node
import { mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import path from 'node:path';

const productInfoBase = 'https://api.roborock.com/v2/rock.api.product.info?id=';
const outputRoot = path.resolve(process.cwd(), 'output/roborock');
const outputPath = path.join(outputRoot, 'roborock-vacuum-official-product-scraper.json');

function sanitizeDirName(name) {
  return name.replace(/[\\/:*?"<>|]/g, '_').trim();
}

function extractGoodsId(url) {
  const match = String(url || '').match(/\/goods\/(\d+)/);
  return match ? match[1] : null;
}

function extractImageUrlsFromDetails(detailsHtml) {
  const urls = [];
  const regex = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi;
  let match;
  while ((match = regex.exec(detailsHtml))) {
    const src = match[1];
    if (src) urls.push(src);
  }
  return urls;
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GET ${url} failed: ${res.status} ${res.statusText}`);
  return res.json();
}

async function downloadToFile(url, filePath) {
  if (url.startsWith('data:')) {
    const base64 = url.split(',')[1] || '';
    writeFileSync(filePath, Buffer.from(base64, 'base64'));
    return;
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GET ${url} failed: ${res.status} ${res.statusText}`);
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(filePath, buf);
}

async function main() {
  const products = JSON.parse(readFileSync(outputPath, 'utf8'));

  for (const row of products) {
    const goodsId = extractGoodsId(row.url);
    if (!goodsId) continue;

    const product = await fetchJson(`${productInfoBase}${goodsId}`);
    const data = product?.data || {};
    const title = sanitizeDirName(row.title || data.name || `product-${row.index}`);
    const dir = path.join(outputRoot, title);
    mkdirSync(dir, { recursive: true });

    writeFileSync(path.join(dir, 'product-info.json'), JSON.stringify(product, null, 2) + '\n', 'utf8');

    const detailsHtml = String(data.details || '');
    const imageUrls = extractImageUrlsFromDetails(detailsHtml);

    for (let i = 0; i < imageUrls.length; i++) {
      const imageUrl = imageUrls[i];
      if (!/\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(imageUrl) && !imageUrl.startsWith('data:image/')) {
        continue;
      }
      const ext = imageUrl.startsWith('data:image/png')
        ? '.png'
        : imageUrl.includes('.webp')
          ? '.webp'
          : imageUrl.includes('.png')
            ? '.png'
            : '.jpeg';
      const filePath = path.join(dir, `${String(i).padStart(3, '0')}${ext}`);

      try {
        await downloadToFile(imageUrl, filePath);
      } catch (error) {
        writeFileSync(path.join(dir, '_download_error.txt'), `${error?.stack || error}\n`, 'utf8');
        break;
      }
    }
  }
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
