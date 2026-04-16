#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const repoRoot = process.cwd();
const outputRoot = path.join(repoRoot, 'output');
const mergedCsvPath = path.join(outputRoot, 'product_catalog_products.csv');
const vendorCsvs = [
  path.join(outputRoot, 'roborock', 'product_catalog_products.csv'),
  path.join(outputRoot, 'dreame', 'product_catalog_products.csv'),
  path.join(outputRoot, 'ecovacs', 'product_catalog_products.csv'),
];

function csvEscape(value) {
  const text = value == null ? '' : String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      continue;
    }

    if (char === ',') {
      row.push(field);
      field = '';
      continue;
    }

    if (char === '\n') {
      row.push(field);
      field = '';
      rows.push(row);
      row = [];
      continue;
    }

    if (char !== '\r') {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter(columns => columns.some(value => String(value || '').trim() !== ''));
}

function readVendorCsv(filePath) {
  if (!existsSync(filePath)) {
    throw new Error(`Missing vendor CSV: ${path.relative(repoRoot, filePath)}`);
  }

  const text = readFileSync(filePath, 'utf8');
  const [header = [], ...dataRows] = parseCsv(text);

  if (header.length === 0) {
    throw new Error(`Vendor CSV has no header: ${path.relative(repoRoot, filePath)}`);
  }

  return { header, dataRows };
}

function main() {
  const vendorTables = vendorCsvs.map(readVendorCsv);
  const mergedHeader = [];

  for (const table of vendorTables) {
    for (const column of table.header) {
      if (!mergedHeader.includes(column)) {
        mergedHeader.push(column);
      }
    }
  }

  const mergedRows = [];
  for (const table of vendorTables) {
    for (const dataRow of table.dataRows) {
      const record = Object.fromEntries(table.header.map((column, index) => [column, dataRow[index] ?? '']));
      mergedRows.push(mergedHeader.map(column => csvEscape(record[column] ?? '')).join(','));
    }
  }

  mkdirSync(outputRoot, { recursive: true });
  const lines = [mergedHeader.map(csvEscape).join(','), ...mergedRows];
  writeFileSync(mergedCsvPath, `${lines.join('\n')}\n`, 'utf8');

  console.log(`Merged ${mergedRows.length} rows into ${path.relative(repoRoot, mergedCsvPath)}`);
}

main();
