#!/usr/bin/env node
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const outputRoot = path.resolve(process.cwd(), 'output/dreame');
const productsCsv = path.join(outputRoot, 'product_catalog_products.csv');
const skusCsv = path.join(outputRoot, 'product_catalog_skus.csv');
const vendorName = 'Dreame';

function csvEscape(value) {
  const s = value == null ? '' : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, 'utf8'));
}

function readText(filePath) {
  if (!existsSync(filePath)) return '';
  return readFileSync(filePath, 'utf8');
}

function toDateTime(ts) {
  if (!ts) return '';
  if (typeof ts === 'string' && /\d{4}-\d{2}-\d{2}/.test(ts)) return ts;
  const n = Number(ts);
  if (!Number.isFinite(n)) return String(ts);
  const ms = n > 1e12 ? n : n * 1000;
  const d = new Date(ms);
  const pad = x => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function splitOcrBlocks(text) {
  const blocks = [];
  const parts = String(text || '').split(/\n##\s+/);
  for (let part of parts) {
    part = part.trim();
    if (!part) continue;
    if (part.startsWith('# ')) {
      part = part.replace(/^#\s+[^\n]+\n\n?/, '');
      if (!part.trim()) continue;
    }
    const firstLineEnd = part.indexOf('\n');
    const file = firstLineEnd === -1 ? '' : part.slice(0, firstLineEnd).trim();
    const body = firstLineEnd === -1 ? '' : part.slice(firstLineEnd + 1).trim();
    blocks.push({ file, body: body || part });
  }
  return blocks;
}

function normalizeText(text) {
  return String(text || '')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

function pickFirstMatch(text, patterns) {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return match[1] || match[0] || '';
  }
  return '';
}

function inferFromBlock(text) {
  const t = normalizeText(text);
  return {
    是否自清洁: /自清洁|免维护/.test(t) ? '是' : '',
    是否上下水: /智能上下水|自动上下水|上下水版/.test(t) ? '是' : '',
    基站类型: pickFirstMatch(t, [/(智能上下水版)/, /(全能基站)/, /(自清洁基站)/, /(换拖布基站)/]),
    导航方式: pickFirstMatch(t, [/(双目导航)/, /(超感双目)/, /(激光导航)/, /(LDS)/, /(视觉导航)/]),
    智能避障: /避障|双目|视觉系统|障碍物/.test(t) ? '是' : '',
    吸力: pickFirstMatch(t, [/(?:吸力|飓风)\D{0,10}(\d+\s?Pa)/i, /(\d+\s?Pa)\D{0,8}(?:吸力|飓风)/i]),
    电池容量: pickFirstMatch(t, [/(\d+\s?mAh)/i]),
    续航: pickFirstMatch(t, [/(\d+\s?分钟)/, /(\d+\s?m²)/, /(\d+\s?平米)/]),
    越障高度: pickFirstMatch(t, [/(\d+(?:\.\d+)?\s?cm)\s*越障/, /全地形五轮(\d+(?:\.\d+)?\s?cm)越障/, /(\d+(?:\.\d+)?\s?cm)\s*翻阶越障/]),
    机身高度: pickFirstMatch(t, [/(\d+(?:\.\d+)?\s?cm)\s*(?:超薄机身|机身)/]),
    拖布下压力: pickFirstMatch(t, [/(\d+\s?N)/]),
    底盘升降: /升降/.test(t) ? '是' : '',
    拖布抬升: /拖布抬升|拖布升降/.test(t) ? '是' : '',
    热水擦地: /热拖|热水拖地|热水擦地/.test(t) ? '是' : '',
    热水洗布温度: pickFirstMatch(t, [/(\d+\s?°C)\s*(?:灭菌洗|热水洗拖布|热水洗布)/, /(?:灭菌洗|热水洗拖布|热水洗布)\D{0,8}(\d+\s?°C)/]),
    热风烘干: /热风烘干|烘干/.test(t) ? '是' : '',
    热风烘干温度: pickFirstMatch(t, [/(\d+\s?°C)\s*热风烘干/, /热风烘干\D{0,8}(\d+\s?°C)/]),
    边角清洁: /边角|贴边|沿边/.test(t) ? '是' : '',
    毛发防缠: /防缠|0缠|缠绕/.test(t) ? '是' : '',
    边刷毛发防缠: /边刷.*防缠|边刷.*0缠/.test(t) ? '是' : '',
    整机0缠: /整机0缠|整机真0缠|0缠毛/.test(t) ? '是' : '',
    地毯适配: /地毯/.test(t) ? '是' : '',
    地毯纯扫: /地毯纯扫/.test(t) ? '是' : '',
    地毯加压清扫: /地毯加压清扫/.test(t) ? '是' : '',
    物体识别: /识别|障碍物|视觉系统|双目/.test(t) ? '是' : '',
    语音交互: /语音|DreameGPT|GPT/.test(t) ? '是' : '',
    自动集尘: /集尘|免倒尘袋/.test(t) ? '是' : '',
    自动补水: /自动补水/.test(t) ? '是' : '',
    自动上下水: /自动上下水|智能上下水/.test(t) ? '是' : '',
    自动添加清洁液: /清洁液/.test(t) ? '是' : '',
    自动清洗拖布: /洗拖布|灭菌洗|换拖布/.test(t) ? '是' : '',
    自动烘干: /热风烘干|烘干/.test(t) ? '是' : '',
    基站位置自由摆放: /自由摆放/.test(t) ? '是' : '',
    高温自清洁基站: /高温.*基站|高温自清洁基站/.test(t) ? '是' : '',
    基站自清洁: /基站免维护|基站自清洁|自清洁基站/.test(t) ? '是' : '',
    污水箱除臭: /除臭/.test(t) ? '是' : '',
    卖点摘要: '',
  };
}

function countVotes(items, field, matcher) {
  const counts = new Map();
  for (const item of items) {
    const raw = String(item?.[field] || '').trim();
    const value = matcher ? matcher(raw) : raw;
    if (!value) continue;
    counts.set(value, (counts.get(value) || 0) + 1);
  }
  let best = '';
  let bestCount = 0;
  for (const [value, count] of counts.entries()) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return bestCount > 0 ? best : '';
}

function summarizeFeatures(items) {
  const parts = [];
  const add = value => {
    const v = String(value || '').trim();
    if (v && !parts.includes(v)) parts.push(v);
  };
  add(countVotes(items, '吸力'));
  add(countVotes(items, '基站类型'));
  add(countVotes(items, '导航方式'));
  add(countVotes(items, '越障高度'));
  if (countVotes(items, '自动集尘', v => v === '是' ? '是' : '')) add('自动集尘');
  if (countVotes(items, '自动清洗拖布', v => v === '是' ? '是' : '')) add('自动洗拖布');
  if (countVotes(items, '自动烘干', v => v === '是' ? '是' : '')) add('自动烘干');
  if (countVotes(items, '自动上下水', v => v === '是' ? '是' : '')) add('自动上下水');
  return parts.filter(Boolean).slice(0, 4).join('，');
}

function inferProductAttrs(ocrText) {
  const blocks = splitOcrBlocks(ocrText).map(block => inferFromBlock(block.body));
  const hasVote = field => countVotes(blocks, field, value => value === '是' ? '是' : '');
  return {
    是否自清洁: hasVote('是否自清洁'),
    是否上下水: hasVote('是否上下水'),
    基站类型: countVotes(blocks, '基站类型'),
    导航方式: countVotes(blocks, '导航方式'),
    智能避障: hasVote('智能避障'),
    吸力: countVotes(blocks, '吸力'),
    电池容量: countVotes(blocks, '电池容量'),
    续航: countVotes(blocks, '续航'),
    越障高度: countVotes(blocks, '越障高度'),
    机身高度: countVotes(blocks, '机身高度'),
    拖布下压力: countVotes(blocks, '拖布下压力'),
    底盘升降: hasVote('底盘升降'),
    拖布抬升: hasVote('拖布抬升'),
    热水擦地: hasVote('热水擦地'),
    热水洗布温度: countVotes(blocks, '热水洗布温度'),
    热风烘干: hasVote('热风烘干'),
    热风烘干温度: countVotes(blocks, '热风烘干温度'),
    边角清洁: hasVote('边角清洁'),
    毛发防缠: hasVote('毛发防缠'),
    边刷毛发防缠: hasVote('边刷毛发防缠'),
    整机0缠: hasVote('整机0缠'),
    地毯适配: hasVote('地毯适配'),
    地毯纯扫: hasVote('地毯纯扫'),
    地毯加压清扫: hasVote('地毯加压清扫'),
    物体识别: hasVote('物体识别'),
    语音交互: hasVote('语音交互'),
    自动集尘: hasVote('自动集尘'),
    自动补水: hasVote('自动补水'),
    自动上下水: hasVote('自动上下水'),
    自动添加清洁液: hasVote('自动添加清洁液'),
    自动清洗拖布: hasVote('自动清洗拖布'),
    自动烘干: hasVote('自动烘干'),
    基站位置自由摆放: hasVote('基站位置自由摆放'),
    高温自清洁基站: hasVote('高温自清洁基站'),
    基站自清洁: hasVote('基站自清洁'),
    污水箱除臭: hasVote('污水箱除臭'),
    卖点摘要: summarizeFeatures(blocks),
  };
}

function findProductDirs() {
  return readdirSync(outputRoot, { withFileTypes: true })
    .filter(d => d.isDirectory())
    .map(d => path.join(outputRoot, d.name))
    .filter(dir => existsSync(path.join(dir, 'goods-info.json')));
}

function getProductRows() {
  const rows = [];
  const skuRows = [];

  for (const dir of findProductDirs()) {
    const goodsInfo = readJson(path.join(dir, 'goods-info.json'));
    const goods = goodsInfo?.data?.goods || {};
    const skuList = Array.isArray(goods.specs) ? goods.specs : [];
    const firstSku = skuList[0] || {};
    const ocrText = readText(path.join(dir, 'ocr.txt'));
    const inferred = inferProductAttrs(ocrText);
    const mainUrl = goods.gid ? `https://www.dreame.tech/product/${goods.gid}` : '';
    const updateAt = toDateTime(goods.publish_time || goods.utime || goods.ctime);

    rows.push({
      厂商名称: vendorName,
      产品名称: goods.name || '',
      商品ID: goods.gid || goods.id || '',
      商品链接: mainUrl,
      上市状态: goods.is_del === '1' ? '已下架' : '在售',
      'SKU 更新时间': updateAt,

      是否自清洁: inferred['是否自清洁'],
      是否上下水: inferred['是否上下水'],
      基站类型: inferred['基站类型'],
      自动上下水: inferred['自动上下水'],
      自动添加清洁液: inferred['自动添加清洁液'],
      自动集尘: inferred['自动集尘'],
      自动补水: inferred['自动补水'],
      自动清洗拖布: inferred['自动清洗拖布'],
      自动烘干: inferred['自动烘干'],
      基站位置自由摆放: inferred['基站位置自由摆放'],
      高温自清洁基站: inferred['高温自清洁基站'],
      基站自清洁: inferred['基站自清洁'],
      污水箱除臭: inferred['污水箱除臭'],

      吸力: inferred['吸力'],
      电池容量: inferred['电池容量'],
      续航: inferred['续航'],
      导航方式: inferred['导航方式'],
      智能避障: inferred['智能避障'],
      物体识别: inferred['物体识别'],
      语音交互: inferred['语音交互'],

      越障高度: inferred['越障高度'],
      机身高度: inferred['机身高度'],
      拖布下压力: inferred['拖布下压力'],
      底盘升降: inferred['底盘升降'],
      拖布抬升: inferred['拖布抬升'],
      热水擦地: inferred['热水擦地'],
      热水洗布温度: inferred['热水洗布温度'],
      热风烘干: inferred['热风烘干'],
      热风烘干温度: inferred['热风烘干温度'],
      边角清洁: inferred['边角清洁'],
      毛发防缠: inferred['毛发防缠'],
      边刷毛发防缠: inferred['边刷毛发防缠'],
      整机0缠: inferred['整机0缠'],
      地毯适配: inferred['地毯适配'],
      地毯纯扫: inferred['地毯纯扫'],
      地毯加压清扫: inferred['地毯加压清扫'],

      卖点摘要: inferred['卖点摘要'],
    });

    for (const sku of skuList) {
      const specLabel = Array.isArray(sku.attr_cnf)
        ? sku.attr_cnf.map(item => `${item.at_name || ''}:${item.at_val || ''}`).filter(Boolean).join(' | ')
        : '';
      skuRows.push({
        厂商名称: vendorName,
        产品名称: goods.name || '',
        SKU名称: specLabel || sku.sku || '',
        'SKU ID': sku.id || '',
        SKU链接: mainUrl,
        规格: specLabel,
        现价: sku.price || '',
        原价: sku.original_price || '',
        促销价: '',
        '是否默认SKU': String(sku.id || '') === String(firstSku.id || '') ? '是' : '否',
        'SKU 更新时间': updateAt,
      });
    }
  }

  return { rows, skuRows };
}

function writeCsv(filePath, headers, rows) {
  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(headers.map(h => csvEscape(row[h])).join(','));
  }
  writeFileSync(filePath, lines.join('\n') + '\n', 'utf8');
}

function main() {
  mkdirSync(outputRoot, { recursive: true });
  const { rows, skuRows } = getProductRows();

  const productHeaders = [
    '厂商名称', '产品名称', '商品ID', '商品链接',
    '上市状态', 'SKU 更新时间',
    '是否自清洁', '是否上下水', '基站类型', '自动上下水', '自动添加清洁液', '自动集尘', '自动补水', '自动清洗拖布', '自动烘干', '基站位置自由摆放', '高温自清洁基站', '基站自清洁', '污水箱除臭',
    '吸力', '电池容量', '续航', '导航方式', '智能避障', '物体识别', '语音交互',
    '越障高度', '机身高度', '拖布下压力', '底盘升降', '拖布抬升', '热水擦地', '热水洗布温度', '热风烘干', '热风烘干温度', '边角清洁', '毛发防缠', '边刷毛发防缠', '整机0缠',
    '地毯适配', '地毯纯扫', '地毯加压清扫', '卖点摘要'
  ];
  const skuHeaders = ['厂商名称', '产品名称', 'SKU名称', 'SKU ID', 'SKU链接', '规格', '现价', '原价', '促销价', '是否默认SKU', 'SKU 更新时间'];

  writeCsv(productsCsv, productHeaders, rows);
  writeCsv(skusCsv, skuHeaders, skuRows);

  process.stdout.write(`${productsCsv}\n${skusCsv}\n`);
}

main();
