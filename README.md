# product-data

一个面向扫地机器人产品数据整理的仓库。

当前仓库主要做三件事：

- 按厂商抓取或读取官方产品数据
- 下载详情页资源并结合 OCR 提取卖点信息
- 生成各厂商产品表，并汇总为一份根目录总表

目前已接入的厂商有：

- Roborock
- Dreame
- Ecovacs

## 项目目标

这个仓库的目标是把不同厂商、不同来源、不同结构的扫地机器人产品信息，整理成统一的 CSV 数据资产，便于后续分析、比对、建库或继续加工。

现阶段的核心产物是：

- 各厂商自己的 `product_catalog_products.csv`
- 各厂商自己的 `product_catalog_skus.csv`
- 根目录汇总后的 `output/product_catalog_products.csv`

## 目录结构

```text
product-data/
  README.md
  SKILL.md
  package.json
  scripts/
    build_product_catalog_products.mjs
    merge_product_catalog_products.mjs
  skills/
    roborock-vacuum-official-product-scraper/
    dreame-vacuum-official-product-scraper/
    ecovacs-deebot-official-product-scraper/
  output/
    roborock/
    dreame/
    ecovacs/
    product_catalog_products.csv
```

## Skills

### `roborock-vacuum-official-product-scraper`

负责石头中国区扫地机器人数据的采集与整理，流程包括：

- 抓取产品列表
- 下载详情数据和图片
- 对图片做 OCR
- 构建产品级和 SKU 级 CSV

相关文档：

- [skills/roborock-vacuum-official-product-scraper/README.md](/Users/arms/Desktop/Git/product-data/skills/roborock-vacuum-official-product-scraper/README.md)
- [skills/roborock-vacuum-official-product-scraper/SKILL.md](/Users/arms/Desktop/Git/product-data/skills/roborock-vacuum-official-product-scraper/SKILL.md)

### `dreame-vacuum-official-product-scraper`

负责追觅中国区扫地机器人数据的采集与整理，流程包括：

- 拉取官方分类接口
- 下载详情信息和图片
- OCR 图片文本
- 构建产品级和 SKU 级 CSV

技能说明：

- [skills/dreame-vacuum-official-product-scraper/SKILL.md](/Users/arms/Desktop/Git/product-data/skills/dreame-vacuum-official-product-scraper/SKILL.md)

### `ecovacs-deebot-official-product-scraper`

负责科沃斯 DEEBOT 产品数据的采集与整理，流程包括：

- 拉取官方商品列表接口
- 下载详情页和图片
- OCR 图片文本
- 构建产品级和 SKU 级 CSV

技能说明：

- [skills/ecovacs-deebot-official-product-scraper/SKILL.md](/Users/arms/Desktop/Git/product-data/skills/ecovacs-deebot-official-product-scraper/SKILL.md)

## 根目录总控 Skill

根目录的 [SKILL.md](/Users/arms/Desktop/Git/product-data/SKILL.md) 是一个聚合型 workflow，用来统一执行三家厂商的产品表构建，并在最后合并成一份总表。

这个总控流程会按顺序做下面几件事：

1. 先清空整个 `output/`
2. 重新构建 `output/roborock/product_catalog_products.csv`
3. 重新构建 `output/dreame/product_catalog_products.csv`
4. 重新构建 `output/ecovacs/product_catalog_products.csv`
5. 将三份 CSV 合并到 `output/product_catalog_products.csv`

之所以先清空 `output/`，是为了避免旧数据残留影响本次构建结果。

## 常用命令

### 一次跑完整流程

```bash
npm run build:product-catalog-products
```

这个命令会：

- 清空 `output/`
- 串行执行三家厂商的产品表构建
- 自动生成根目录总表 `output/product_catalog_products.csv`

### 只合并已有厂商 CSV

如果三家厂商目录下的 `product_catalog_products.csv` 已经存在，只想重新生成总表，可以运行：

```bash
npm run merge:product-catalog-products
```

注意，这个命令不会清空 `output/`，也不会重跑各厂商构建，只会读取已有 CSV 并进行合并。

### 单独构建某个厂商产品表

```bash
npm run build:roborock-product-catalog-products
npm run build:dreame-product-catalog-products
npm run build:ecovacs-product-catalog-products
```

当前这三个命令分别会调用对应厂商自己的 catalog 构建脚本：

- `npm run build:roborock-catalog`
- `npm run build:dreame-catalog`
- `npm run build:ecovacs-catalog`

### 厂商级原始流程命令

如果需要单独排查某个厂商的抓取链路，也可以使用厂商级脚本，例如：

```bash
npm run fetch:roborock-vacuum-official-product-scraper
npm run download:roborock-vacuum-official-product-scraper
npm run ocr:roborock-vacuum-images
```

另外两家厂商也有对应的 `fetch`、`download`、`ocr` 和 `build` 脚本，统一定义在 [package.json](/Users/arms/Desktop/Git/product-data/package.json)。

## 输出说明

### 厂商级输出

每个厂商都会在 `output/<vendor>/` 下写入自己的中间文件和最终 CSV。典型文件包括：

- 原始列表 JSON
- 每个产品目录下的详情文件
- 下载的营销图片
- `ocr.txt`
- `product_catalog_products.csv`
- `product_catalog_skus.csv`

例如：

- `output/roborock/product_catalog_products.csv`
- `output/dreame/product_catalog_products.csv`
- `output/ecovacs/product_catalog_products.csv`

### 根目录汇总输出

总控流程最终会生成：

- [output/product_catalog_products.csv](/Users/arms/Desktop/Git/product-data/output/product_catalog_products.csv)

这个文件会保留所有厂商行，并按列名做兼容合并：

- 如果三家表头一致，会直接按统一表头汇总
- 如果后续某个厂商新增字段，合并脚本会自动扩展表头
- 缺失字段会写空值，不会因为 schema 漂移导致合并失败

## 运行环境

仓库当前依赖的能力主要有：

- Node.js 20+
- 网络访问能力
- macOS + `swift`，用于 Apple Vision OCR

不同厂商还有自己的额外要求：

- Roborock 的列表抓取依赖 Playwright CLI
- Dreame 和 Ecovacs 主要依赖官方接口与详情页下载

更细的环境要求和各自注意事项，请看各个 skill 目录下的 `README.md` 或 `SKILL.md`。

## 开发约定

- `output/` 是构建产物目录，不应手工维护结果文件
- 总控流程默认每次从空的 `output/` 开始
- 各厂商 skill 尽量只负责自己的目录，不互相覆盖
- 根级合并脚本只负责读各厂商 CSV 并写总表，不回写厂商数据

## 适合什么时候用这个仓库

如果你要做下面这些事，这个仓库会比较合适：

- 建立扫地机器人产品数据库
- 汇总不同厂商产品参数用于横向对比
- 为后续搜索、推荐、知识库或分析任务准备结构化数据
- 迭代厂商抓取与 OCR 规则，并持续生成统一 CSV

## 后续可继续补充的方向

- 为根目录 README 增加每家厂商的数据字段差异说明
- 增加 `clean:output` 之类的单独清理命令
- 增加总表字段说明文档
- 增加数据质量检查或去重检查脚本
