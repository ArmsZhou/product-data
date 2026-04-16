#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const listUrl = 'https://cn.roborock.com/product?type=vacuum';
const outputRoot = path.resolve(process.cwd(), 'output/roborock');
const outputPath = path.join(outputRoot, 'roborock-vacuum-official-product-scraper.json');
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const bundledPwcli = path.resolve(scriptDir, '../../playwright/scripts/playwright_cli.sh');

function hasCommand(command, args = ['--help']) {
  const result = spawnSync(command, args, { stdio: 'ignore' });
  return !result.error && result.status === 0;
}

function resolvePlaywrightCommand() {
  if (process.env.PLAYWRIGHT_CLI) {
    return { command: process.env.PLAYWRIGHT_CLI, baseArgs: [] };
  }

  if (hasCommand(bundledPwcli)) {
    return { command: bundledPwcli, baseArgs: [] };
  }

  if (hasCommand('playwright-cli')) {
    return { command: 'playwright-cli', baseArgs: [] };
  }

  if (hasCommand('npx', ['--yes', '--package', '@playwright/cli', 'playwright-cli', '--help'])) {
    return { command: 'npx', baseArgs: ['--yes', '--package', '@playwright/cli', 'playwright-cli'] };
  }

  throw new Error(
    'Unable to find Playwright CLI. Set PLAYWRIGHT_CLI, install playwright-cli globally, or ensure "npx --yes --package @playwright/cli playwright-cli" works.'
  );
}

const playwright = resolvePlaywrightCommand();

function runPlaywright(args) {
  return execFileSync(playwright.command, [...playwright.baseArgs, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 50 * 1024 * 1024,
  });
}

function extractJson(raw) {
  const match = raw.match(/### Result\s+([\s\S]*?)\n### Ran Playwright code/);
  if (!match) throw new Error(`Unexpected Playwright output:\n${raw.trim()}`);
  return JSON.parse(match[1]);
}

async function main() {
  rmSync(outputRoot, { recursive: true, force: true });
  mkdirSync(outputRoot, { recursive: true });
  mkdirSync(path.dirname(outputPath), { recursive: true });

  try {
    execFileSync(playwright.command, [...playwright.baseArgs, 'close-all'], {
      encoding: 'utf8',
      stdio: ['ignore', 'ignore', 'ignore'],
    });
  } catch {}

  runPlaywright(['open', listUrl]);
  const products = extractJson(runPlaywright(['eval', String.raw`() => Array.from(document.querySelectorAll('figure')).map((fig, i) => {
    const inst = fig.querySelector('.play-btn')?.__vueParentComponent;
    const props = inst?.props;
    const title = props?.textInfo?.find(t => t.class === 'title')?.content || null;
    const more = props?.buttons?.find(b => b.text === '了解更多');
    return { index: i, title, url: more?.url || null };
  })`]));

  writeFileSync(outputPath, JSON.stringify(products, null, 2) + '\n', 'utf8');

  try {
    runPlaywright(['close']);
  } catch {}

  process.stdout.write(`${outputPath}\n`);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
