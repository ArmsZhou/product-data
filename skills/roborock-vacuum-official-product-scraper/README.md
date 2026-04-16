# roborock-vacuum-official-product-scraper

Build a Roborock CN vacuum product dataset by:

- scraping product cards from `https://cn.roborock.com/product?type=vacuum`
- resolving each card to `mall.roborock.com/goods/<id>`
- downloading product detail payloads and images
- OCRing the downloaded images
- compiling Chinese CSV catalogs

## What is included

- `SKILL.md`: skill prompt/instructions
- `scripts/fetch_links.mjs`: scrape listing cards with Playwright
- `scripts/download_details.mjs`: download `product-info.json` and detail images
- `scripts/extract_image_text.mjs`: OCR images with Apple Vision, then rebuild CSV catalogs under `output/roborock/`
- `scripts/build_product_catalog.mjs`: build product and SKU CSVs
- `scripts/apple_ocr.swift`: OCR helper used by the Node OCR step
- `agents/openai.yaml`: optional agent metadata

## Requirements

### Required for all steps

- Node.js 20 or newer
- network access to:
  - `cn.roborock.com`
  - `mall.roborock.com`
  - `api.roborock.com`

### Required for listing scrape

One of the following Playwright CLI options must be available:

1. `PLAYWRIGHT_CLI` environment variable pointing to a wrapper or binary
2. a sibling wrapper script at `../../playwright/scripts/playwright_cli.sh`
3. `playwright-cli` installed globally
4. `npx --yes --package @playwright/cli playwright-cli`

Recommended setup:

```bash
npm install -g @playwright/cli
playwright-cli --help
playwright-cli install
```

If you use a wrapper script instead:

```bash
export PLAYWRIGHT_CLI="/absolute/path/to/playwright_cli.sh"
```

### Required for OCR

- macOS
- `swift` on `PATH`
- Apple Vision available through system frameworks

This OCR step is currently macOS-only because it relies on `Vision`.

## Install

Copy the entire `roborock-vacuum-official-product-scraper/` directory into your tool or repo. Do not copy only `SKILL.md`; the scripts and `apple_ocr.swift` are required.

Example layout:

```text
your-project/
  skills/
    roborock-vacuum-official-product-scraper/
      SKILL.md
      README.md
      scripts/
      agents/
```

## Run from a repo

From the repository root:

```bash
node skills/roborock-vacuum-official-product-scraper/scripts/fetch_links.mjs
node skills/roborock-vacuum-official-product-scraper/scripts/download_details.mjs
node skills/roborock-vacuum-official-product-scraper/scripts/extract_image_text.mjs
```

`extract_image_text.mjs` now rebuilds the CSV files automatically after OCR completes, so OCR-derived fields are backfilled into the tables right away. Run `build_product_catalog.mjs` separately only if you want to regenerate the CSVs again after changing OCR output or extraction rules.

Or use the one-shot fetch + download step:

```bash
node skills/roborock-vacuum-official-product-scraper/scripts/extract_vacuum_links.mjs
```

## Optional npm scripts

If you want convenience scripts, add this to your project `package.json`:

```json
{
  "type": "module",
  "scripts": {
    "extract:roborock-vacuum-official-product-scraper": "node skills/roborock-vacuum-official-product-scraper/scripts/extract_vacuum_links.mjs",
    "fetch:roborock-vacuum-official-product-scraper": "node skills/roborock-vacuum-official-product-scraper/scripts/fetch_links.mjs",
    "download:roborock-vacuum-official-product-scraper": "node skills/roborock-vacuum-official-product-scraper/scripts/download_details.mjs",
    "ocr:roborock-vacuum-images": "node skills/roborock-vacuum-official-product-scraper/scripts/extract_image_text.mjs",
    "build:roborock-catalog": "node skills/roborock-vacuum-official-product-scraper/scripts/build_product_catalog.mjs"
  }
}
```

Then run:

```bash
npm run extract:roborock-vacuum-official-product-scraper
npm run ocr:roborock-vacuum-images
npm run build:roborock-catalog
```

After `npm run ocr:roborock-vacuum-images`, the product and SKU CSVs are rebuilt automatically. The explicit build step remains available for manual re-runs.

## Output

The scripts write to `output/roborock/` under the current working directory:

- `output/roborock/roborock-vacuum-official-product-scraper.json`
- `output/roborock/<product-title>/product-info.json`
- `output/roborock/<product-title>/*.png|*.jpeg|*.webp`
- `output/roborock/<product-title>/ocr.txt`
- `output/roborock/product_catalog_products.csv`
- `output/roborock/product_catalog_skus.csv`

## Environment variables

- `PLAYWRIGHT_CLI`: explicit path to the Playwright CLI wrapper or binary
- `OCR_CONCURRENCY`: OCR worker count, defaults to `8`

Recommended if OCR is unstable:

```bash
export OCR_CONCURRENCY=2
```

## Common failure modes

### `Unable to find Playwright CLI`

Install Playwright CLI globally or set `PLAYWRIGHT_CLI`.

### `ENOTFOUND registry.npmjs.org`

Your environment cannot reach npm. Preinstall `@playwright/cli` or provide a local wrapper via `PLAYWRIGHT_CLI`.

### `ModuleCache ... Operation not permitted`

The OCR script writes Swift cache files into `output/roborock/.swift-cache/`, but some restricted environments may still require running OCR outside a sandbox.

### OCR returns poor Chinese text

Make sure you are using the current `apple_ocr.swift`, which enables `zh-Hans` and `en-US`. Very stylized marketing images may still need post-processing.
