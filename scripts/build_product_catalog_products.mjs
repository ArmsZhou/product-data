#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';

const steps = [
  ['npm', 'run', 'build:roborock-product-catalog-products'],
  ['npm', 'run', 'build:dreame-product-catalog-products'],
  ['npm', 'run', 'build:ecovacs-product-catalog-products'],
  ['npm', 'run', 'merge:product-catalog-products'],
];

const outputRoot = path.join(process.cwd(), 'output');

console.log(`\n> clearing ${outputRoot}`);
rmSync(outputRoot, { recursive: true, force: true });
mkdirSync(outputRoot, { recursive: true });

for (const command of steps) {
  console.log(`\n> ${command.join(' ')}`);
  const result = spawnSync(command[0], command.slice(1), {
    stdio: 'inherit',
    cwd: process.cwd(),
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}
