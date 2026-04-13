# roborock-vacuum-links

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
- `scripts/extract_image_text.mjs`: OCR images with Apple Vision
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

Copy the entire `roborock-vacuum-links/` directory into your tool or repo. Do not copy only `SKILL.md`; the scripts and `apple_ocr.swift` are required.

Example layout:

```text
your-project/
  skills/
    roborock-vacuum-links/
      SKILL.md
      README.md
      scripts/
      agents/
```

## Run from a repo

From the repository root:

```bash
node skills/roborock-vacuum-links/scripts/fetch_links.mjs
node skills/roborock-vacuum-links/scripts/download_details.mjs
node skills/roborock-vacuum-links/scripts/extract_image_text.mjs
node skills/roborock-vacuum-links/scripts/build_product_catalog.mjs
```

Or use the one-shot fetch + download step:

```bash
node skills/roborock-vacuum-links/scripts/extract_vacuum_links.mjs
```

## Optional npm scripts

If you want convenience scripts, add this to your project `package.json`:

```json
{
  "type": "module",
  "scripts": {
    "extract:roborock-vacuum-links": "node skills/roborock-vacuum-links/scripts/extract_vacuum_links.mjs",
    "fetch:roborock-vacuum-links": "node skills/roborock-vacuum-links/scripts/fetch_links.mjs",
    "download:roborock-vacuum-links": "node skills/roborock-vacuum-links/scripts/download_details.mjs",
    "ocr:roborock-vacuum-images": "node skills/roborock-vacuum-links/scripts/extract_image_text.mjs",
    "build:roborock-catalog": "node skills/roborock-vacuum-links/scripts/build_product_catalog.mjs"
  }
}
```

Then run:

```bash
npm run extract:roborock-vacuum-links
npm run ocr:roborock-vacuum-images
npm run build:roborock-catalog
```

## Output

The scripts write to `output/` under the current working directory:

- `output/roborock-vacuum-links.json`
- `output/<product-title>/product-info.json`
- `output/<product-title>/*.png|*.jpeg|*.webp`
- `output/<product-title>/ocr.txt`
- `output/product_catalog_products.csv`
- `output/product_catalog_skus.csv`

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

The OCR script writes Swift cache files into `output/.swift-cache/`, but some restricted environments may still require running OCR outside a sandbox.

### OCR returns poor Chinese text

Make sure you are using the current `apple_ocr.swift`, which enables `zh-Hans` and `en-US`. Very stylized marketing images may still need post-processing.
