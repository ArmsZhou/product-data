#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import path from 'node:path';

const listPath = path.resolve(process.cwd(), 'output/dreame/dreame-vacuum-official-product-scraper.json');
const outputRoot = path.resolve(process.cwd(), 'output/dreame');
const detailsApiUrl = 'https://cn-wxmall.dreame.tech/main/goods/info';
const apiClient = process.env.DREAME_API_CLIENT || 'p_1712037068';
const securityKey = process.env.DREAME_SECURITY_KEY || 'wtAsLRVnE^#*';
const version = '2.1.3';

function sanitizeDirName(name) {
  return String(name || '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
}

function signRequest(data, secret) {
  const signTime = Math.floor(Date.now() / 1000);
  const withTime = { ...data, sign_time: signTime };
  const sortable = { ...withTime, security_key: secret };
  const sorted = Object.keys(sortable)
    .filter(key => key !== 'file')
    .sort()
    .map(key => `${key}=${sortable[key]}`)
    .join('&');
  const sign = createHash('md5').update(sorted).digest('hex');
  return { ...withTime, sign };
}

function extractDetailImageUrls(detailHtml) {
  const urls = [];
  const regex = /<img[^>]+src="([^"]+)"/gi;
  let match;
  while ((match = regex.exec(String(detailHtml || '')))) {
    const url = match[1];
    if (url) urls.push(url);
  }
  return Array.from(new Set(urls));
}

async function fetchGoodsInfo(gid) {
  const payload = signRequest({
    gid: String(gid),
    is_check_platform: 1,
    is_check_status: 0,
    user_id: '',
    sessid: '',
    api: apiClient,
    version,
  }, securityKey);

  const body = new URLSearchParams(payload).toString();
  const res = await fetch(detailsApiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });

  if (!res.ok) {
    throw new Error(`POST ${detailsApiUrl} failed for gid=${gid}: ${res.status} ${res.statusText}`);
  }

  const json = await res.json();
  if (json?.iRet !== 1) {
    throw new Error(`Dreame detail API returned iRet=${json?.iRet} for gid=${gid}: ${json?.sMsg || 'unknown error'}`);
  }

  return json;
}

async function downloadToFile(url, filePath) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`GET ${url} failed: ${res.status} ${res.statusText}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(filePath, buf);
}

async function main() {
  const payload = JSON.parse(readFileSync(listPath, 'utf8'));
  const products = Array.isArray(payload?.data?.list) ? payload.data.list : [];

  for (const product of products) {
    if (!product?.gid) continue;

    const goodsInfo = await fetchGoodsInfo(product.gid);
    const goods = goodsInfo?.data?.goods || {};
    const dirName = sanitizeDirName(goods.name || product.name || `product-${product.gid}`);
    const dir = path.join(outputRoot, dirName);
    mkdirSync(dir, { recursive: true });

    writeFileSync(path.join(dir, 'goods-info.json'), JSON.stringify(goodsInfo, null, 2) + '\n', 'utf8');

    const detailHtml = goods.detail || '';
    const detailImageUrls = extractDetailImageUrls(detailHtml);

    for (let index = 0; index < detailImageUrls.length; index++) {
      const url = detailImageUrls[index];
      let ext = path.extname(new URL(url).pathname);
      if (!ext) ext = '.jpg';
      const filePath = path.join(dir, `detail-${String(index).padStart(3, '0')}${ext}`);
      await downloadToFile(url, filePath);
    }
  }
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
