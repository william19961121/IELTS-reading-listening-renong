# ielts-practice

一个在本地运行的轻量级雅思听力与阅读刷题网站，面向日常「单篇增量」练习场景，让你随时把本地整理好的单篇阅读或听力资料加入题库直接开刷，并在本地持久保存做题记录、高亮笔记与错题本。

## 核心功能

- **单篇独立增量题库**：按单篇阅读 Passage 或单篇听力 Section 管理资料，无需凑齐整套真题，放入 `content/` 目录后刷新页面即可自动发现与格式校验。
- **阅读双栏刷题**：仿机考左右可拖动双栏、字号切换、原文划词高亮与侧栏笔记（实时存入本地 SQLite）、自动判分、中文解析与一键「定位原文」。
- **听力精听刷题**：吸顶音频播放器（支持 HTTP Range 拖动进度条、±5 秒快退快进、0.75x--1.5x 倍速），以及带时间戳的可点击听力原文（点击任意一句跳转播放对应音频，交卷自动高亮答案词）。
- **本地错题本与刷题记录**：答题历史、正确率统计与错题归集全部存储在本地 `data/ielts.db` 单文件，支持标记「已掌握」或一键回原篇重练。

## 快速开始

运行前提：Node.js 20+、`pnpm`。

```bash
pnpm install
pnpm dev
```

启动后在浏览器访问 `http://localhost:3000` 即可开始刷题。

## 新增单篇题目

- **新增阅读单篇**：将符合 Schema 的单篇 JSON 放入 `content/reading/<slug>.json`（带配图时放 `content/reading/<slug>/item.json` + 图片），回大厅点「刷新本地题库」即可。
- **批量导入听力 HTML 单篇文件夹**：

```bash
# 导入指定关键词的单篇
pnpm import:listening -- "/Users/lin/Downloads/听力" --only "Film club"

# 批量导入整个目录
pnpm import:listening -- "/Users/lin/Downloads/听力"
```

个人真题文件（非 `sample-*`）与本地数据库 `data/*.db` 均已通过 `.gitignore` 排除，不会进入 Git 仓库。

## 常用开发与验证命令

```bash
pnpm test        # 运行核心判分与安全边界单元测试
pnpm typecheck   # TypeScript 严格类型检查
pnpm lint        # ESLint 代码检查
pnpm build       # 生产构建校验
```

## 相关文档

- [单篇题库 Schema 与新增指南](docs/guides/content-schema.md)
- [项目进度与验证](ROADMAP.md)
- [文档索引](docs/README.md)
- [项目开发规范](AGENTS.md)
