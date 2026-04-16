#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const outputRoot = path.resolve(process.cwd(), 'output/ecovacs');
const dedupedListPath = path.join(outputRoot, 'ecovacs-deebot-official-product-scraper.json');
const productsCsv = path.join(outputRoot, 'product_catalog_products.csv');
const skusCsv = path.join(outputRoot, 'product_catalog_skus.csv');
const imagesCsv = path.join(outputRoot, 'product_catalog_images.csv');
const vendorName = 'Ecovacs';

function csvEscape(value) {
  const s = value == null ? '' : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function normalizeSegment(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function readText(filePath) {
  if (!existsSync(filePath)) return '';
  return readFileSync(filePath, 'utf8');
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
    blocks.push({ file, body });
  }
  return blocks;
}

function compactText(text, maxLength = 500) {
  const normalized = String(text || '').replace(/\s+/g, ' ').trim();
  return normalized.length > maxLength ? `${normalized.slice(0, maxLength)}...` : normalized;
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

function cleanPa(value) {
  const match = String(value || '').match(/(\d+)\s*pa/i);
  if (!match) return '';
  const pa = Number(match[1]);
  if (!Number.isFinite(pa) || pa < 1000 || pa > 40000) return '';
  return `${pa}Pa`;
}

function cleanMah(value) {
  const match = String(value || '').match(/(\d+)\s*mAh/i);
  if (!match) return '';
  const mah = Number(match[1]);
  if (!Number.isFinite(mah) || mah < 1000 || mah > 20000) return '';
  return `${mah}mAh`;
}

function cleanMinutes(value) {
  const match = String(value || '').match(/(\d+)\s*分钟/);
  if (!match) return '';
  const minutes = Number(match[1]);
  if (!Number.isFinite(minutes) || minutes < 30 || minutes > 400) return '';
  return `${minutes}分钟`;
}

function cleanTemperature(value) {
  const match = String(value || '').match(/(\d+)\s*°C/i);
  if (!match) return '';
  const temp = Number(match[1]);
  if (!Number.isFinite(temp) || temp < 35 || temp > 100) return '';
  return `${temp}°C`;
}

function cleanNavigation(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  if (/AIVI ?3D/i.test(text)) return 'AIVI 3D';
  if (/激光导航/.test(text)) return '激光导航';
  if (/视觉导航/.test(text)) return '视觉导航';
  return '';
}

function cleanBaseType(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  if (/旋风全能基站款|全能基站/.test(text)) return '全能基站';
  if (/自动上下水版/.test(text)) return '自动上下水版';
  if (/水箱版/.test(text)) return '水箱版';
  return '';
}

function inferFromBlock(text) {
  const t = normalizeText(text);
  return {
    是否自清洁: /自清洁|免维护/.test(t) ? '是' : '',
    是否上下水: /自动上下水|上下水版/.test(t) ? '是' : (/水箱版/.test(t) ? '否' : ''),
    基站类型: cleanBaseType(pickFirstMatch(t, [/(旋风全能基站款)/, /(自动上下水版)/, /(水箱版)/, /(全能基站)/])),
    导航方式: cleanNavigation(pickFirstMatch(t, [/(AIVI ?3D)/i, /(激光导航)/, /(视觉导航)/])),
    智能避障: /避障|AIVI|视觉/.test(t) ? '是' : '',
    吸力: cleanPa(pickFirstMatch(t, [/(\d+\s?Pa)/i])),
    电池容量: cleanMah(pickFirstMatch(t, [/(\d+\s?mAh)/i])),
    续航: cleanMinutes(pickFirstMatch(t, [/(?:续航|清洁|单次|最长)\D{0,12}(\d+\s?分钟)/, /(\d+\s?分钟)\D{0,12}(?:续航|清洁|单次|最长)/])),
    越障高度: pickFirstMatch(t, [/(\d+(?:\.\d+)?\s?cm)\s*越障/, /越障.*?(\d+(?:\.\d+)?\s?cm)/]),
    机身高度: pickFirstMatch(t, [/(\d+(?:\.\d+)?\s?cm)\s*(?:机身|超薄)/]),
    拖布下压力: pickFirstMatch(t, [/(\d+\s?N)/]),
    底盘升降: /底盘升降|底盘抬升/.test(t) ? '是' : '',
    拖布抬升: /拖布抬升|拖布升降/.test(t) ? '是' : '',
    热水擦地: /热水擦地|热水洗拖布|热水洗布/.test(t) ? '是' : '',
    热水洗布温度: cleanTemperature(pickFirstMatch(t, [/(\d+\s?°C)\s*(?:热水洗布|热水洗拖布)/, /(?:热水洗布|热水洗拖布).*?(\d+\s?°C)/])),
    热风烘干: /热风烘干|烘干/.test(t) ? '是' : '',
    热风烘干温度: cleanTemperature(pickFirstMatch(t, [/(\d+\s?°C)\s*热风烘干/, /热风烘干.*?(\d+\s?°C)/])),
    边角清洁: /贴边|沿边|边角/.test(t) ? '是' : '',
    毛发防缠: /防缠|0缠/.test(t) ? '是' : '',
    边刷毛发防缠: /边刷.*防缠|边刷.*0缠/.test(t) ? '是' : '',
    整机0缠: /整机0缠|0缠系统/.test(t) ? '是' : '',
    地毯适配: /地毯/.test(t) ? '是' : '',
    地毯纯扫: /地毯纯扫/.test(t) ? '是' : '',
    地毯加压清扫: /地毯加压清扫/.test(t) ? '是' : '',
    物体识别: /物体识别|识别|AIVI/.test(t) ? '是' : '',
    语音交互: /语音助手|语音交互|YIKO/.test(t) ? '是' : '',
    自动集尘: /自动集尘/.test(t) ? '是' : '',
    自动补水: /自动补水/.test(t) ? '是' : '',
    自动上下水: /自动上下水/.test(t) ? '是' : '',
    自动添加清洁液: /自动添加清洁液|自动补充清洁液|自动投放清洁液/.test(t) ? '是' : '',
    自动清洗拖布: /洗拖布|自动清洗拖布|滚筒洗地/.test(t) ? '是' : '',
    自动烘干: /自动烘干|热风烘干/.test(t) ? '是' : '',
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
  add(countVotes(items, '基站类型'));
  add(countVotes(items, '导航方式'));
  add(countVotes(items, '吸力'));
  add(countVotes(items, '越障高度'));
  if (countVotes(items, '自动集尘', v => v === '是' ? '是' : '')) add('自动集尘');
  if (countVotes(items, '自动清洗拖布', v => v === '是' ? '是' : '')) add('自动洗拖布');
  if (countVotes(items, '自动烘干', v => v === '是' ? '是' : '')) add('自动烘干');
  if (countVotes(items, '自动上下水', v => v === '是' ? '是' : '')) add('自动上下水');
  return parts.filter(Boolean).slice(0, 4).join('，');
}

function inferProductAttrs(ocrText, item) {
  const blocks = splitOcrBlocks(ocrText).map(block => inferFromBlock(block.body));
  const hasVote = field => countVotes(blocks, field, value => value === '是' ? '是' : '');
  const titleText = normalizeText(`${item?.goods_model || ''} ${item?.title || ''}`);
  const nameHasUpDownWater = /自动上下水|上下水版/.test(titleText);
  const nameHasTank = /水箱版/.test(titleText);
  const nameHasSelfClean = /全能基站|旋风全能基站款|自动上下水版|水箱版/.test(titleText);

  let upDownWater = countVotes(blocks, '是否上下水');
  if (!upDownWater) {
    upDownWater = nameHasUpDownWater ? '是' : (nameHasTank ? '否' : '');
  }

  let baseType = countVotes(blocks, '基站类型');
  if (!baseType) {
    baseType = cleanBaseType(titleText);
  }

  return {
    是否自清洁: hasVote('是否自清洁') || (nameHasSelfClean ? '是' : ''),
    是否上下水: upDownWater,
    基站类型: baseType,
    自动上下水: upDownWater === '是' ? '是' : '',
    自动添加清洁液: hasVote('自动添加清洁液'),
    自动集尘: hasVote('自动集尘'),
    自动补水: hasVote('自动补水'),
    自动清洗拖布: hasVote('自动清洗拖布'),
    自动烘干: hasVote('自动烘干'),
    基站位置自由摆放: '',
    高温自清洁基站: '',
    基站自清洁: hasVote('是否自清洁'),
    污水箱除臭: '',
    吸力: countVotes(blocks, '吸力'),
    电池容量: countVotes(blocks, '电池容量'),
    续航: countVotes(blocks, '续航'),
    导航方式: countVotes(blocks, '导航方式'),
    智能避障: hasVote('智能避障'),
    物体识别: hasVote('物体识别'),
    语音交互: hasVote('语音交互'),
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
    卖点摘要: summarizeFeatures(blocks) || [baseType, cleanNavigation(titleText), cleanPa(titleText), nameHasUpDownWater ? '自动上下水' : ''].filter(Boolean).slice(0,4).join('，'),
  };
}

function writeCsv(filePath, headers, rows) {
  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(headers.map(h => csvEscape(row[h])).join(','));
  }
  writeFileSync(filePath, lines.join('\n') + '\n', 'utf8');
}

function main() {
  const list = JSON.parse(readFileSync(dedupedListPath, 'utf8'));
  const items = Array.isArray(list?.list) ? list.list : [];
  const rows = [];
  const skuRows = [];

  for (const item of items) {
    const model = normalizeSegment(item.goods_model);
    const dir = path.join(outputRoot, model);
    const manifestPath = path.join(dir, 'product-assets.json');
    const ocrPath = path.join(dir, 'ocr.txt');
    const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null;
    const inferred = inferProductAttrs(readText(ocrPath), item);

    rows.push({
      厂商名称: vendorName,
      产品名称: model,
      商品ID: item.id || '',
      商品链接: item.goods_url || '',
      上市状态: '在售',
      'SKU 更新时间': '',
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

    skuRows.push({
      厂商名称: vendorName,
      产品名称: model,
      SKU名称: item.title || model,
      'SKU ID': item.id || '',
      SKU链接: item.goods_url || '',
      规格: model,
      现价: item.price || '',
      原价: item.original_price || '',
      促销价: '',
      '是否默认SKU': '是',
      'SKU 更新时间': '',
    });
  }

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
  if (existsSync(imagesCsv)) {
    writeFileSync(imagesCsv, '', 'utf8');
  }
  process.stdout.write(`${productsCsv}\n${skusCsv}\n`);
}

main();
