#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const base = path.dirname(new URL(import.meta.url).pathname);
const node = process.execPath;
const fetchLinks = path.join(base, 'fetch_links.mjs');
const downloadDetails = path.join(base, 'download_details.mjs');

execFileSync(node, [fetchLinks], { stdio: 'inherit' });
execFileSync(node, [downloadDetails], { stdio: 'inherit' });
