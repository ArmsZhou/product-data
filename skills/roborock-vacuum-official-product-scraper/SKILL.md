---
name: roborock-vacuum-official-product-scraper
description: Build a Roborock CN vacuum product library by scraping listing cards from https://cn.roborock.com/product?type=vacuum, downloading product detail assets from mall.roborock.com, OCRing product images, and compiling a Chinese CSV catalog from product-info.json plus OCR-extracted features.
---

# Roborock Vacuum Library

Use this skill when you need to rebuild the Roborock vacuum product dataset end to end:

- scrape the vacuum listing page
- resolve each card to a `mall.roborock.com/goods/<id>` product
- download product detail images and `product-info.json`
- OCR the downloaded images
- compile the final product catalog CSVs

## Requirements

- Node.js 20+ with built-in `fetch`
- network access to:
  - `https://cn.roborock.com`
  - `https://mall.roborock.com`
  - `https://api.roborock.com`
- a working Playwright CLI for the listing scrape step
- macOS with `swift` available for the OCR step, because `apple_ocr.swift` uses Apple Vision

## Playwright setup

`scripts/fetch_links.mjs` looks for Playwright CLI in this order:

1. `PLAYWRIGHT_CLI`
2. a sibling wrapper at `../../playwright/scripts/playwright_cli.sh`
3. `playwright-cli` on `PATH`
4. `npx --yes --package @playwright/cli playwright-cli`

If you are not running inside Codex, a simple setup is:

```bash
npm install -g @playwright/cli
playwright-cli --help
playwright-cli install
```

Or set an explicit wrapper path:

```bash
export PLAYWRIGHT_CLI="/absolute/path/to/playwright_cli.sh"
```

## OCR setup

- OCR is macOS-only in the current implementation.
- `swift` must be available on `PATH`.
- Swift/Clang caches are written under `output/roborock/.swift-cache/` to avoid permission issues in restricted environments.
- If OCR becomes unstable, lower parallelism:

```bash
export OCR_CONCURRENCY=2
```

## Workflow

1. Run `scripts/fetch_links.mjs` to capture the rendered vacuum cards from the listing page and write `output/roborock/roborock-vacuum-official-product-scraper.json`.
2. Run `scripts/download_details.mjs` to fetch each product's `rock.api.product.info` payload, save `product-info.json`, and download detail images into `output/roborock/<title>/`.
3. Run `scripts/extract_image_text.mjs` to OCR every product image with Apple Vision, write per-product `ocr.txt`, and then automatically rebuild the CSV catalogs so OCR-extracted fields are backfilled immediately.
4. Run `scripts/build_product_catalog.mjs` if you need to rebuild the catalogs again after adjusting OCR output or extraction rules. It merges `product-info.json` plus `ocr.txt` into:
   - `output/roborock/product_catalog_products.csv`
   - `output/roborock/product_catalog_skus.csv`

## Output rules

- Keep `output/roborock/roborock-vacuum-official-product-scraper.json` as the source list of product cards.
- Keep one directory per product under `output/roborock/<title>/`.
- Save OCR output per product directory in `ocr.txt`.
- The main table should stay product-focused.
- The SKU table should only contain SKU-specific fields.

## Field guidance

Prefer stable, product-level fields in the main table:

- model identity and listing metadata from `product-info.json`
- core cleaning features such as suction, navigation, obstacle handling, mop lift, chassis lift, wall-edge cleaning, carpet handling, and dock capabilities
- concise `卖点摘要`

Keep SKU rows narrow:

- SKU name
- SKU id
- SKU URL
- pricing
- default-SKU flag
- update time

## Notes

- Use Playwright for the listing page, not hand-parsed HTML.
- Use the Roborock API for product details, not page DOM scraping.
- When OCR text is noisy, prefer field-specific regexes over whole-page heuristics.
- If a card has no usable `了解更多` URL, keep the row but leave the URL empty/null.

## Primary scripts

- `scripts/extract_vacuum_links.mjs`: one-shot list scrape + detail download
- `scripts/fetch_links.mjs`: listing scrape only
- `scripts/download_details.mjs`: API detail download only
- `scripts/extract_image_text.mjs`: OCR only
- `scripts/build_product_catalog.mjs`: CSV compilation only
