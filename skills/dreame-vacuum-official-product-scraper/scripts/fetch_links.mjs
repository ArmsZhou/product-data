#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const apiUrl = 'https://cn-wxmall.dreame.tech/main/goods-label-category/goods-list';
const outputRoot = path.resolve(process.cwd(), 'output/dreame');
const outputPath = path.join(outputRoot, 'dreame-vacuum-official-product-scraper.json');
const categoryLabelId = process.env.DREAME_LABEL_ID || '146';
const groupKey = process.env.DREAME_GROUP_KEY || 'dreame_pc_category';
const apiClient = process.env.DREAME_API_CLIENT || 'p_1712037068';
const securityKey = process.env.DREAME_SECURITY_KEY || 'wtAsLRVnE^#*';
const version = '2.1.3';
const productBaseUrl = 'https://www.dreame.tech/product';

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

function isRobotVacuum(product) {
  const text = `${product?.name || ''} ${product?.introduce || ''}`.toLowerCase();
  const includeKeywords = [
    '扫地机器人',
    '扫拖机器人',
    '扫拖洗一体',
    '扫拖',
    '扫地',
    '自清洁扫地机器人',
    '智能扫拖旗舰',
    '扫拖旗舰',
  ];
  const excludeKeywords = [
    '擦窗',
    '擦窗机器人',
    '洗地机',
    '吸尘器',
    '空气净化器',
    '除螨仪',
    '暖风机',
    '加湿器',
    '蒸汽清洁机',
  ];

  if (excludeKeywords.some(keyword => text.includes(keyword))) {
    return false;
  }

  return includeKeywords.some(keyword => text.includes(keyword));
}

async function main() {
  mkdirSync(outputRoot, { recursive: true });

  const payload = signRequest({
    group_key: groupKey,
    label_id: categoryLabelId,
    page: 1,
    page_size: 200,
    single: 1,
    user_id: '',
    sessid: '',
    api: apiClient,
    version,
  }, securityKey);

  const body = new URLSearchParams(payload).toString();
  const res = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });

  if (!res.ok) {
    throw new Error(`POST ${apiUrl} failed: ${res.status} ${res.statusText}`);
  }

  const json = await res.json();
  if (json?.iRet !== 1) {
    throw new Error(`Dreame API returned iRet=${json?.iRet}: ${json?.sMsg || 'unknown error'}`);
  }

  const list = Array.isArray(json?.data?.list) ? json.data.list : [];
  const filteredResponse = {
    ...json,
    data: {
      ...(json?.data || {}),
      list: list
        .filter(isRobotVacuum)
        .map(item => ({
          ...item,
          product_url: `${productBaseUrl}/${item.gid}`,
        })),
    },
  };

  writeFileSync(outputPath, JSON.stringify(filteredResponse, null, 2) + '\n', 'utf8');
  process.stdout.write(`${outputPath}\n`);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
