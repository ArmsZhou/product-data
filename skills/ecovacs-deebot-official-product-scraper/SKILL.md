---
name: ecovacs-deebot-official-product-scraper
description: Build an Ecovacs DEEBOT product dataset from the official mall listing at https://mall.ecovacs.cn/deebot-list.html by calling the mall goods list API, downloading product detail HTML and image assets, and preparing the output structure for later OCR and catalog compilation.
---

# Ecovacs DEEBOT Library

Use this skill when you need to rebuild the Ecovacs DEEBOT robot vacuum dataset from the official mall site:

- call the official mall product-list API behind `https://mall.ecovacs.cn/deebot-list.html`
- collect product detail URLs from `mall.ecovacs.cn`
- download each product detail HTML
- download product marketing images from each detail page
- prepare per-product folders for later OCR and catalog-building steps

## Requirements

- Node.js 20+ with built-in `fetch`
- network access to:
  - `https://mall.ecovacs.cn`
  - `https://shop-api.ecovacs.cn`

## Workflow

1. Run `scripts/fetch_links.mjs` to call `https://shop-api.ecovacs.cn/shopApi/goods/list?cat_id=1`, automatically paginate through every list page, preserve the merged raw API response in `output/ecovacs/ecovacs-deebot-official-product-scraper.raw.json`, and write the `goods_model`-deduped machine list to `output/ecovacs/ecovacs-deebot-official-product-scraper.json`.
2. Run `scripts/download_details.mjs` to read the deduped machine list and download each detail page HTML and its product images into `output/ecovacs/<goods_model>/`.
3. Run `scripts/extract_vacuum_links.mjs` for the one-shot flow that executes the list and detail steps together.
4. Add OCR and catalog scripts after the HTML/image pipeline is stable.

## Output rules

- Keep `output/ecovacs/ecovacs-deebot-official-product-scraper.raw.json` as the merged raw API response from the official site.
- Keep `output/ecovacs/ecovacs-deebot-official-product-scraper.json` as the deduped machine list derived from the raw file.
- Keep one directory per product under `output/ecovacs/<title>/`.
- Save the raw detail HTML as `product.html`.
- Save downloaded image assets under each product directory.
- Prefer `goods_model` as the stable machine identity.
- When multiple goods rows share one `goods_model`, prefer the standard product row over `以旧换新` or bundle rows.

## Notes

- Use the official mall goods list API as the source of truth for product URLs.
- Prefer product detail HTML downloads over screenshot scraping.
- If the goods list endpoint or response shape changes, update `scripts/fetch_links.mjs` first.
- If some detail pages have sparse text, keep the row and rely on later OCR or field-specific extraction.

## Primary scripts

- `scripts/extract_vacuum_links.mjs`: one-shot list scrape + detail download
- `scripts/fetch_links.mjs`: listing scrape only
- `scripts/download_details.mjs`: detail HTML + image download only
