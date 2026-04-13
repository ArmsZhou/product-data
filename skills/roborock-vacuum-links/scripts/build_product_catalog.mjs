#!/usr/bin/env node
import { readdirSync, readFileSync, writeFileSync, existsSync, rmSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const outputRoot = path.resolve(process.cwd(), 'output');
const productsCsv = path.join(outputRoot, 'product_catalog_products.csv');
const skusCsv = path.join(outputRoot, 'product_catalog_skus.csv');

function csvEscape(value) {
  const s = value == null ? '' : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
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

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, 'utf8'));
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
    是否自清洁: /自清洁|自清洁免维护|免维护/.test(t) ? '是' : '',
    是否上下水: /智能上下水|上下水版|自动换水/.test(t) ? '是' : (/手动换水|水箱版/.test(t) ? '否' : ''),
    基站类型: pickFirstMatch(t, [ /(全能基站)/, /(智能上下水版)/, /(自清洁基站)/, /(高温自清洁基站)/ ]),
    导航方式: pickFirstMatch(t, [ /(三线激光\+RGB)/, /(三线激光)/, /(RGB)/, /(结构光\+RGB)/, /(具身规划)/, /(GPT大模型)/ ]),
    智能避障: /物体识别|避障|AI|GPT大模型|Reactive AI/.test(t) ? '是' : '',
    吸力: pickFirstMatch(t, [ /(\d+\s?Pa)/i ]),
    电池容量: pickFirstMatch(t, [ /(\d+\s?mAh)/i ]),
    续航: pickFirstMatch(t, [ /(\d+\s?分钟)/, /(\d+\s?m²)/, /(\d+\s?平米)/ ]),
    越障高度: pickFirstMatch(t, [ /(最高可跨越?\s?\d+(?:\.\d+)?\s?cm)/, /(越障高度可达\s?\d+(?:\.\d+)?\s?cm)/, /(\d+(?:\.\d+)?\s?cm)\s?越障/, /(\d+(?:\.\d+)?\s?cm)\s?门槛轻松跨越/ ]),
    机身高度: pickFirstMatch(t, [ /(\d+(?:\.\d+)?\s?cm)\s?至薄机身/, /(\d+(?:\.\d+)?\s?cm)\s?超薄机身/, /(\d+(?:\.\d+)?\s?cm)\s?机身/ ]),
    机身最低穿行高度: pickFirstMatch(t, [
      /最低可进入\s?(\d+(?:\.\d+)?\s?cm)\s?高度/,
      /最低可穿行高度.*?(\d+(?:\.\d+)?\s?cm)/,
      /(\d+(?:\.\d+)?\s?cm)低域潜行/,
      /低至\s?(\d+(?:\.\d+)?\s?cm)/,
    ]),
    拖布下压力: pickFirstMatch(t, [ /(\d+\s?N)\s?恒湿/, /(\d+\s?N)\s?加压/, /(\d+\s?N)\s?触地/, /(\d+\s?N)\s?仿生/, /(\d+\s?N)/i ]),
    底盘升降: /底盘升降|升降方案|底盘抬升/.test(t) ? '是' : '',
    底盘升降等级: pickFirstMatch(t, [ /(底盘升降\s?\d+(?:\.\d+)?)/, /(升降\s?3\.0)/, /(升降\s?2\.0)/ ]),
    拖布抬升: /拖布抬升|拖布升降|拖布自动拆装|拖布拆卸/.test(t) ? '是' : '',
    拖布抬升高度: pickFirstMatch(t, [ /拖布抬升.*?(\d+(?:\.\d+)?\s?cm)/, /(\d+(?:\.\d+)?\s?cm)\s?拖布抬升/, /(\d+\s?mm)\s*拖布抬升/ ]),
    热水擦地: /热水擦地|热水洗拖布|热水拖地/.test(t) ? '是' : '',
    热水洗布温度: pickFirstMatch(t, [
      /(\d+\s?°C)\s*热水洗布/,
      /热水洗布.*?(\d+\s?°C)/,
      /(\d+\s?°C)\s*热水洗拖布/,
      /热水洗拖布.*?(\d+\s?°C)/,
      /(\d+\s?°C)\s*热水拖地/,
      /热水拖地.*?(\d+\s?°C)/,
      /(\d+\s?°C)\s*高温洗布/,
      /高温洗布.*?(\d+\s?°C)/,
      /温度最高达\s?(\d+\s?°C)/,
    ]),
    热风烘干: /热风烘干|烘干/.test(t) ? '是' : '',
    热风烘干温度: pickFirstMatch(t, [
      /(\d+\s?°C)\s*热风烘干/,
      /热风烘干.*?(\d+\s?°C)/,
      /(\d+\s?°C)\s*基站拖布双烘干/,
      /基站拖布双烘干.*?(\d+\s?°C)/,
      /(\d+\s?°C)\s*尘袋热风烘干/,
      /尘袋热风烘干.*?(\d+\s?°C)/,
      /(\d+\s?°C)\s*整机柔烘/,
      /整机柔烘.*?(\d+\s?°C)/,
      /(\d+\s?°C)\s*热风/,
      /热风.*?(\d+\s?°C)/,
    ]),
    边角清洁: /边角|贴边|沿边/.test(t) ? '是' : '',
    沿边结构光: /沿边结构光/.test(t) ? '是' : '',
    毛发防缠: /毛发防缠|0缠|防缠/.test(t) ? '是' : '',
    边刷毛发防缠: /边刷毛发缠绕率|边刷毛发防缠/.test(t) ? '是' : '',
    主刷毛发防缠: /主刷毛发缠绕率|主刷毛发防缠/.test(t) ? '是' : '',
    整机0缠: /整机0缠|0缠清扫系统|0缠系统/.test(t) ? '是' : '',
    地毯适配: /地毯/.test(t) ? '是' : '',
    地毯二次清洁: /地毯二次清洁/.test(t) ? '是' : '',
    地毯纯扫: /地毯纯扫/.test(t) ? '是' : '',
    地毯加压清扫: /地毯加压清扫/.test(t) ? '是' : '',
    地毯加压拖地: /地毯加压拖地/.test(t) ? '是' : '',
    地毯渗透式清洁: /地毯渗透式清洁/.test(t) ? '是' : '',
    物体识别: /物体识别|识别超?\d+|识别能力再升级|动态感知|Reactive AI|RGB摄像头/.test(t) ? '是' : '',
    三线结构光避障: /三线结构光避障/.test(t) ? '是' : '',
    升降双视角LDS: /升降双视角LDS/.test(t) ? '是' : '',
    语音交互: /语音交互/.test(t) ? '是' : '',
    语音控制: /语音控制/.test(t) ? '是' : '',
    真人级语音对话: /真人级流畅对话|真人级语音对话/.test(t) ? '是' : '',
    AppleHome支持: /Apple Home/.test(t) ? '是' : '',
    米家支持: /米家/.test(t) ? '是' : '',
    基站位置自由摆放: /基站位置自由摆放/.test(t) ? '是' : '',
    高温自清洁基站: /高温自清洁基站/.test(t) ? '是' : '',
    基站自清洁: /基站自清洁/.test(t) ? '是' : '',
    自动集尘: /自动集尘/.test(t) ? '是' : '',
    自动补水: /自动补水/.test(t) ? '是' : '',
    自动上下水: /自动上下水|智能上下水/.test(t) ? '是' : '',
    自动添加清洁液: /自动添加清洁液/.test(t) ? '是' : '',
    自动清洗拖布: /自动清洗拖布|清洗拖布|洗拖布|自动洗布/.test(t) ? '是' : '',
    自动烘干: /自动烘干|热风烘干|烘干/.test(t) ? '是' : '',
    拖布基站双烘干温度: pickFirstMatch(t, [
      /(\d+\s?°C)\s*拖布基站双烘干/,
      /拖布基站双烘干.*?(\d+\s?°C)/,
      /(\d+\s?°C)\s*双烘干/,
      /双烘干.*?(\d+\s?°C)/,
      /(\d+\s?°C)\s*基站烘干/,
      /基站烘干.*?(\d+\s?°C)/,
    ]),
    热水洗布: /热水洗布|热水洗拖布|热水拖地/.test(t) ? '是' : '',
    清污水独立航道: /清污水独立航道/.test(t) ? '是' : '',
    拖布基站双烘干: /拖布基站双烘干/.test(t) ? '是' : '',
    污水箱除臭: /污水箱除臭|除臭模块/.test(t) ? '是' : '',
    除菌除臭系统: /除菌除臭系统|除菌除臭/.test(t) ? '是' : '',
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
  add(countVotes(items, '机身高度'));
  if (countVotes(items, '自动集尘')) add('自动集尘');
  if (countVotes(items, '自动补水')) add('自动补水');
  if (countVotes(items, '自动清洗拖布')) add('自动清洗拖布');
  if (countVotes(items, '自动烘干')) add('自动烘干');
  if (countVotes(items, '是否上下水')) add('上下水版');
  if (countVotes(items, '是否自清洁')) add('自清洁');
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
    机身最低穿行高度: countVotes(blocks, '机身最低穿行高度'),
    拖布下压力: countVotes(blocks, '拖布下压力'),
    底盘升降: hasVote('底盘升降'),
    底盘升降等级: countVotes(blocks, '底盘升降等级'),
    拖布抬升: hasVote('拖布抬升'),
    拖布抬升高度: countVotes(blocks, '拖布抬升高度'),
    热水擦地: hasVote('热水擦地'),
    热水洗布温度: countVotes(blocks, '热水洗布温度'),
    热风烘干: hasVote('热风烘干'),
    热风烘干温度: countVotes(blocks, '热风烘干温度'),
    边角清洁: hasVote('边角清洁'),
    沿边结构光: hasVote('沿边结构光'),
    毛发防缠: hasVote('毛发防缠'),
    边刷毛发防缠: hasVote('边刷毛发防缠'),
    主刷毛发防缠: hasVote('主刷毛发防缠'),
    整机0缠: hasVote('整机0缠'),
    地毯适配: hasVote('地毯适配'),
    地毯二次清洁: hasVote('地毯二次清洁'),
    地毯纯扫: hasVote('地毯纯扫'),
    地毯加压清扫: hasVote('地毯加压清扫'),
    地毯加压拖地: hasVote('地毯加压拖地'),
    地毯渗透式清洁: hasVote('地毯渗透式清洁'),
    物体识别: hasVote('物体识别'),
    三线结构光避障: hasVote('三线结构光避障'),
    升降双视角LDS: hasVote('升降双视角LDS'),
    语音交互: hasVote('语音交互'),
    语音控制: hasVote('语音控制'),
    真人级语音对话: hasVote('真人级语音对话'),
    AppleHome支持: hasVote('AppleHome支持'),
    米家支持: hasVote('米家支持'),
    自动集尘: hasVote('自动集尘'),
    自动补水: hasVote('自动补水'),
    自动上下水: hasVote('自动上下水'),
    自动添加清洁液: hasVote('自动添加清洁液'),
    自动清洗拖布: hasVote('自动清洗拖布'),
    自动烘干: hasVote('自动烘干'),
    拖布基站双烘干温度: countVotes(blocks, '拖布基站双烘干温度'),
    热水洗布: hasVote('热水洗布'),
    基站位置自由摆放: hasVote('基站位置自由摆放'),
    高温自清洁基站: hasVote('高温自清洁基站'),
    基站自清洁: hasVote('基站自清洁'),
    清污水独立航道: hasVote('清污水独立航道'),
    拖布基站双烘干: hasVote('拖布基站双烘干'),
    污水箱除臭: hasVote('污水箱除臭'),
    除菌除臭系统: hasVote('除菌除臭系统'),
    卖点摘要: summarizeFeatures(blocks),
  };
}

function findProductDirs() {
  return readdirSync(outputRoot, { withFileTypes: true })
    .filter(d => d.isDirectory())
    .map(d => path.join(outputRoot, d.name))
    .filter(dir => existsSync(path.join(dir, 'product-info.json')));
}

function getProductRows() {
  const rows = [];
  const skuRows = [];

  for (const dir of findProductDirs()) {
    const productInfo = readJson(path.join(dir, 'product-info.json'));
    const data = productInfo?.data || {};
    const skuList = Array.isArray(data.skuInfoList) ? data.skuInfoList : [];
    const firstSku = skuList[0] || {};
    const ocrText = readText(path.join(dir, 'ocr.txt'));
    const inferred = inferProductAttrs(ocrText);
    const mainUrl = `https://mall.roborock.com/goods/${firstSku.id || data.default_sku_id || data.id || ''}`;
    const updateAt = toDateTime(data.updated_at || firstSku.updated_at);

    rows.push({
      产品名称: data.name || '',
      简称: data.short_name || '',
      系列: firstSku.series || '',
      型号: firstSku.material_no || '',
      商品ID: data.id || '',
      商品链接: mainUrl,
      品类: data.category || '',
      上市状态: data.is_del ? '已下架' : '在售',
      更新时间: updateAt,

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
      skuRows.push({
        产品名称: data.name || '',
        SKU名称: sku.name || '',
        'SKU ID': sku.id || '',
        SKU链接: `https://mall.roborock.com/goods/${sku.id || ''}`,
        规格: sku.name || '',
        现价: sku.current_price || sku.price || '',
        原价: sku.price || '',
        促销价: sku.promote_price || '',
        '是否默认SKU': Number(sku.id) === Number(data.default_sku_id) ? '是' : '否',
        更新时间: toDateTime(sku.updated_at || data.updated_at),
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
    '产品名称', '简称', '系列', '型号', '商品ID', '商品链接', '品类',
    '上市状态', '更新时间',
    '是否自清洁', '是否上下水', '基站类型', '自动上下水', '自动添加清洁液', '自动集尘', '自动补水', '自动清洗拖布', '自动烘干', '基站位置自由摆放', '高温自清洁基站', '基站自清洁', '污水箱除臭',
    '吸力', '电池容量', '续航', '导航方式', '智能避障', '物体识别', '语音交互',
    '越障高度', '机身高度', '拖布下压力', '底盘升降', '拖布抬升', '热水擦地', '热水洗布温度', '热风烘干', '热风烘干温度', '边角清洁', '毛发防缠', '边刷毛发防缠', '整机0缠',
    '地毯适配', '地毯纯扫', '地毯加压清扫', '卖点摘要'
  ];
  const skuHeaders = ['产品名称', 'SKU名称', 'SKU ID', 'SKU链接', '规格', '现价', '原价', '促销价', '是否默认SKU', '更新时间'];

  writeCsv(productsCsv, productHeaders, rows);
  writeCsv(skusCsv, skuHeaders, skuRows);

  process.stdout.write(`${productsCsv}\n${skusCsv}\n`);
}

main();
