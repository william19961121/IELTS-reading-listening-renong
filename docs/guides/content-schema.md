# 单篇题库 Schema 与新增指南

`ielts-practice` 采用「单篇独立增量」模式管理题库。新增任意一篇阅读或听力，只需按约定将文件放入 `content/` 目录，刷新本地网页即可自动识别与校验，无需改代码或操作数据库。

## 目录约定

- **阅读单篇（`content/reading/`）**
  - 纯文字单篇：直接放置单个 `.json` 文件，例如 `content/reading/p2-biomimicry.json`。
  - 带配图单篇：新建同名文件夹，内含 `item.json` 与图片文件，例如 `content/reading/p1-diagram/item.json`。
- **听力单篇（`content/listening/`）**
  - 统一「一篇一个文件夹」，内含 `item.json`、音频文件（默认 `audio.mp3`）及可选配图，例如 `content/listening/p1-film-club/`。
- **Git 保护规则**
  - `.gitignore` 已默认忽略所有非 `sample-*` 的单篇内容，避免个人真题资料与大体积音频进入仓库。

## 批量导入本地听力 HTML 文件夹

若本地听力资料为单篇文件夹（包含独立 `.html` 与 `audio.mp3`），可直接运行内置导入脚本：

```bash
# 按关键词导入单篇
pnpm import:listening -- "/Users/lin/Downloads/听力" --only "Film club"

# 批量导入前 20 篇
pnpm import:listening -- "/Users/lin/Downloads/听力" --limit 20

# 全量扫描导入
pnpm import:listening -- "/Users/lin/Downloads/听力"
```

## 单篇 JSON 核心字段

完整校验规则定义在 `src/lib/schema.ts`：

- 公共字段：`id`（仅字母/数字/连字符/下划线）、`type`（`reading` 或 `listening`）、`title`、`titleZh`（可选）、`part`（`P1`--`P4`）、`source`、`tags`、`durationMinutes`、`questionGroups`。
- 阅读特有：`passage`（包含 `title`、`subtitle` 与带可选 `label` 和交卷复盘逐段中文译文 `translationZh` 的 `paragraphs[]`）。
- 听力特有：`audio`（音频文件名，默认 `audio.mp3`）与 `transcript[]`（每项含 `start`、`end`、`text` 与可选 `highlights[]`）。
- 支持的题组类型：`fill_blank`（支持 `bodyBlocks` 中使用 `{{q1}}` 占位符渲染行内输入框）、`single_choice`、`multiple_choice`、`tfng`、`ynng`、`matching`、`heading_matching`。
- 复盘增强字段：每道题可选填 `evidence`（原文关键定位句）、`evidenceParagraph`（段落标签如 `A`）与 `explanation`（中文解析）。
