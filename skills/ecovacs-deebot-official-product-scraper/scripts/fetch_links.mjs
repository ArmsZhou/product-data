#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const siteUrl = process.env.ECOVACS_SITE_URL || 'https://shop-api.ecovacs.cn';
const apiPath = process.env.ECOVACS_LIST_API_PATH || '/shopApi/goods/list';
const listUrl = new URL(apiPath, siteUrl).href;
const outputRoot = path.resolve(process.cwd(), 'output/ecovacs');
const rawOutputPath = path.join(outputRoot, 'ecovacs-deebot-official-product-scraper.raw.json');
const dedupedOutputPath = path.join(outputRoot, 'ecovacs-deebot-official-product-scraper.json');

function scoreGoods(item) {
  const title = String(item?.title || '');
  let score = 0;

  if (!title.includes('以旧换新')) {
    score += 100;
  }
  if (!title.includes('套装')) {
    score += 50;
  }
  if (!title.includes('耗材')) {
    score += 25;
  }
  if (!title.includes('赠')) {
    score += 10;
  }
  if (title.startsWith('【热销新品】')) {
    score += 5;
  }

  return score;
}

function dedupeByGoodsModel(items) {
  const deduped = new Map();

  for (const item of items) {
    const key = String(item?.goods_model || item?.title || item?.id || '').trim();
    if (!key) {
      continue;
    }
    const existing = deduped.get(key);
    if (!existing || scoreGoods(item) > scoreGoods(existing)) {
      deduped.set(key, item);
    }
  }

  return [...deduped.values()];
}

function buildPageUrl(page) {
  const url = new URL(listUrl);
  url.searchParams.set('cat_id', process.env.ECOVACS_CAT_ID || '1');
  url.searchParams.set('page', String(page));
  url.searchParams.set('word', process.env.ECOVACS_WORD || '');
  url.searchParams.set('order', process.env.ECOVACS_ORDER || 'default');
  url.searchParams.set('sort', process.env.ECOVACS_SORT || 'desc');
  if (process.env.ECOVACS_ATTR) {
    url.searchParams.set('attr', process.env.ECOVACS_ATTR);
  }
  return url;
}

async function fetchPage(page) {
  const url = buildPageUrl(page);
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; product-data-bot/1.0)',
      Referer: 'https://mall.ecovacs.cn/deebot-list.html',
    },
  });

  if (!res.ok) {
    throw new Error(`GET ${url} failed: ${res.status} ${res.statusText}`);
  }

  const json = await res.json();
  if (json?.code !== 1) {
    throw new Error(`Ecovacs API returned code=${json?.code}: ${json?.msg || 'unknown error'}`);
  }

  return { url: url.href, json };
}

async function main() {
  mkdirSync(outputRoot, { recursive: true });
  const firstPage = await fetchPage(1);
  const firstList = Array.isArray(firstPage.json?.data?.list) ? firstPage.json.data.list : [];
  const goodsTotal = Number.parseInt(String(firstPage.json?.data?.goods_total || firstList.length), 10);
  const pageSize = firstList.length || 12;
  const totalPages = Math.max(1, Math.ceil(goodsTotal / pageSize));
  const mergedList = [...firstList];
  const pageUrls = [firstPage.url];

  for (let page = 2; page <= totalPages; page += 1) {
    const currentPage = await fetchPage(page);
    const currentList = Array.isArray(currentPage.json?.data?.list) ? currentPage.json.data.list : [];
    mergedList.push(...currentList);
    pageUrls.push(currentPage.url);
    process.stdout.write(`page ${page}/${totalPages}: +${currentList.length}\n`);
    if (currentList.length === 0) {
      break;
    }
  }

  const payload = {
    ...firstPage.json,
    source_urls: pageUrls,
    data: {
      ...(firstPage.json?.data || {}),
      list: dedupeByGoodsModel(mergedList),
      goods_total: goodsTotal,
      page_size: pageSize,
      fetched_pages: pageUrls.length,
      raw_list_count: mergedList.length,
    },
  };

  writeFileSync(rawOutputPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');

  const dedupedPayload = {
    source_raw_file: rawOutputPath,
    fetched_at: new Date().toISOString(),
    source_urls: pageUrls,
    cat_id: process.env.ECOVACS_CAT_ID || '1',
    goods_total: goodsTotal,
    raw_list_count: mergedList.length,
    deduped_count: payload.data.list.length,
    list: payload.data.list,
  };

  writeFileSync(dedupedOutputPath, JSON.stringify(dedupedPayload, null, 2) + '\n', 'utf8');
  process.stdout.write(`${rawOutputPath}\n${dedupedOutputPath}\n`);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
