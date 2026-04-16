---
name: dreame-vacuum-official-product-scraper
description: Build a Dreame CN robot vacuum product dataset by scraping the official product listing, downloading product detail pages and images, OCRing product images, and compiling Chinese CSV catalogs.
---

# Dreame Vacuum Library

Use this skill when you need to rebuild the Dreame robot vacuum product dataset end to end:

- scrape the Dreame vacuum listing page
- collect product detail URLs from the official site
- download product detail HTML and marketing images
- OCR the downloaded images
- compile product and SKU CSV outputs

## Requirements

- Node.js 20+ with built-in `fetch`
- network access to:
  - `https://www.dreame.tech`
  - `https://cn-wxmall.dreame.tech`
- macOS with `swift` available for the OCR step, because `apple_ocr.swift` uses Apple Vision

## Category API

`scripts/fetch_links.mjs` calls the Dreame mall category API directly instead of scraping the rendered page:

- endpoint: `https://cn-wxmall.dreame.tech/main/goods-label-category/goods-list`
- default `group_key`: `dreame_pc_category`
- default category label id: `146`
- signing: the script reproduces the frontend `sign_time + MD5` request signature

Optional overrides:

```bash
export DREAME_LABEL_ID=146
export DREAME_GROUP_KEY="dreame_pc_category"
export DREAME_API_CLIENT="p_1712037068"
export DREAME_SECURITY_KEY="wtAsLRVnE^#*"
```

## OCR setup

- OCR is macOS-only in the current implementation.
- `swift` must be available on `PATH`.
- Swift/Clang caches are written under `output/dreame/.swift-cache/` to avoid permission issues in restricted environments.
- If OCR becomes unstable, lower parallelism:

```bash
export OCR_CONCURRENCY=2
```

## Workflow

1. Run `scripts/fetch_links.mjs` to call the signed Dreame category API and write the filtered raw API response to `output/dreame/dreame-vacuum-official-product-scraper.json`.
2. Run `scripts/download_details.mjs` to call the signed `main/goods/info` API for each product, save `goods-info.json`, and download only the images referenced in the `detail` HTML into `output/dreame/<title>/`.
3. Run `scripts/extract_image_text.mjs` to OCR every product image with Apple Vision and write per-product `ocr.txt`.
4. Run `scripts/build_product_catalog.mjs` to merge page metadata plus `ocr.txt` into:
   - `output/dreame/product_catalog_products.csv`
   - `output/dreame/product_catalog_skus.csv`

## Output rules

- Keep `output/dreame/dreame-vacuum-official-product-scraper.json` as the filtered raw category API response.
- Keep one directory per product under `output/dreame/<title>/`.
- Save the raw product detail API response as `goods-info.json`.
- Save OCR output per product directory in `ocr.txt`.
- Keep the product table broad and useful even if SKU data is sparse on the site.

## Notes

- Prefer the signed category API for the product list instead of scraping rendered cards.
- Prefer direct detail page downloads from the official site over scraping rendered screenshots.
- If category ids or signing inputs change, update `scripts/fetch_links.mjs` first.
- If structured SKU data is unavailable, keep the SKU CSV header-only rather than fabricating rows.

## Primary scripts

- `scripts/extract_vacuum_links.mjs`: one-shot list scrape + detail download
- `scripts/fetch_links.mjs`: listing scrape only
- `scripts/download_details.mjs`: detail HTML + image download only
- `scripts/extract_image_text.mjs`: OCR only
- `scripts/build_product_catalog.mjs`: CSV compilation only
