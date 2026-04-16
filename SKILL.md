---
name: product-catalog-products-aggregator
description: Run each vendor product-catalog skill one by one, wait for every vendor to produce output/<vendor>/product_catalog_products.csv, then merge them into output/product_catalog_products.csv.
---

# Product Catalog Products Aggregator

Use this skill when you need to rebuild the merged robot vacuum product catalog at the repository root.

It coordinates the existing vendor skills in sequence:

- `roborock-vacuum-official-product-scraper`
- `dreame-vacuum-official-product-scraper`
- `ecovacs-deebot-official-product-scraper`

## Goal

Run each vendor pipeline once and then merge:

- `output/roborock/product_catalog_products.csv`
- `output/dreame/product_catalog_products.csv`
- `output/ecovacs/product_catalog_products.csv`

into:

- `output/product_catalog_products.csv`

## Workflow

1. Clear the entire `output/` directory so the run starts from a clean state.
2. Run `npm run build:roborock-product-catalog-products` to rebuild the Roborock vendor CSV.
3. Run `npm run build:dreame-product-catalog-products` to rebuild the Dreame vendor CSV.
4. Run `npm run build:ecovacs-product-catalog-products` to rebuild the Ecovacs vendor CSV.
5. Run `npm run merge:product-catalog-products` to merge all vendor CSVs into `output/product_catalog_products.csv`.
6. If you want the whole workflow in one shot, run `npm run build:product-catalog-products`.

## Output rules

- Always clear `output/` before starting the full workflow.
- Execute vendors sequentially, not in parallel.
- Require each vendor CSV to exist before merging.
- Keep all vendor rows in the final merged CSV.
- Preserve original vendor columns and fill missing fields with empty strings if schemas drift.
- Write the merged file to `output/product_catalog_products.csv`.

## Notes

- This skill assumes the three vendor-level build scripts already know how to refresh their own `product_catalog_products.csv`.
- The merge step should not rewrite per-vendor CSVs.
- If any vendor build fails or does not produce its CSV, stop and fix that vendor before trusting the merged file.

## Primary scripts

- `scripts/build_product_catalog_products.mjs`: run all vendor product catalog product builds and merge the result
- `scripts/merge_product_catalog_products.mjs`: merge existing vendor CSVs into the root CSV
