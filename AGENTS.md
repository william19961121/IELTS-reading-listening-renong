# ielts-practice 项目规范

## 项目定位与核心功能

本地运行的轻量级雅思听力与阅读单篇刷题网站，基于 Next.js（App Router）+ TypeScript + Tailwind CSS + SQLite（Drizzle ORM）构建。

- 单篇独立增量题库：以单篇阅读 Passage 和单篇听力 Section 为最小单元，放进本地 `content/` 目录即可自动发现并经 Zod Schema 校验，不按整套题强绑定。
- 机考风格刷题体验：支持阅读左右可调双栏与原文高亮批注、听力音频分段流式播放与时间戳原文点播精听，以及常见雅思题型的自动判分与原文定位解析。
- 本地数据持久化：答题记录、得分历史、错题本与高亮笔记存入本地 SQLite 单文件（`data/ielts.db`），与题库内容文件完全解耦。

## 核心目录结构

```text
ielts-practice/
├── src/
│   ├── app/               # Next.js App Router 页面与 API 路由（含 Range 媒体流）
│   ├── components/        # 题库大厅、阅读双栏、听力精听、错题本与通用题组渲染器
│   ├── db/                # SQLite + Drizzle ORM 连接与建表 Schema
│   └── lib/               # Zod 题库 Schema、自动判分逻辑、安全目录扫描与单元测试
├── scripts/               # 本地题库导入脚本（如 import-listening.mjs）
├── content/               # 本地单篇题库目录（reading/ 与 listening/，个人资料不入库）
├── data/                  # 本地 SQLite 数据库目录（*.db 不入库）
└── docs/                  # 现行产品、题库 Schema 与使用指南
```

## 文档入口

- 项目说明与使用手册：`README.md`
- 当前进度与验证快照：`ROADMAP.md`
- 文档目录索引：`docs/README.md`
- 单篇题库 Schema 与新增指南：`docs/guides/content-schema.md`

## 约定与注意事项

- 工具与风格：统一使用 `pnpm` 管理依赖与脚本；`dev` 与 `build` 默认使用 `--webpack` 以规避本机 Node 26 下 Turbopack 回环端口限制；所有本地题库 JSON 读取前均须经过 `src/lib/schema.ts` 校验。
- 单篇目录约定：`content/reading/` 下纯文字单篇直接放单个 `.json` 文件（含配图时建同名文件夹放 `item.json` 与图片）；`content/listening/` 下统一「一篇一个文件夹」，内含 `item.json`、音频文件及可选配图；来源、难度与题型标签写入单篇元数据用于筛选。
- 常见雷区：本地音频服务必须支持 HTTP Range 分段响应以保证浏览器正常拖动进度条；填空题自动判分须覆盖大小写、首尾空格、数值等价与多标准答案容错，核心判分逻辑与路径边界须配 Vitest 单元测试。

## 项目红线

- 严禁将个人版权真题资料、大体积音频文件以及本地 SQLite 数据库（`data/*.db`）提交至 Git；仓库内仅可保留少量脱敏示例题（`sample-*`）用于开发自测。
- 本地题库扫描与音频/图片静态读取接口必须通过 `resolveSafeMediaPath` 严格校验路径边界，防止目录穿越读取 `content/` 目录之外的文件。

## 常用命令与验证

安装与开发启动：

```bash
pnpm install
pnpm dev
```

导入本地听力 HTML 单篇文件夹：

```bash
pnpm import:listening -- "/Users/lin/Downloads/听力" --limit 10
```

日常局部改动（定向快验）：

```bash
pnpm test -- src/lib/__tests__/grading.test.ts
```

跨模块核心改动或阶段收尾（全量校验）：

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
