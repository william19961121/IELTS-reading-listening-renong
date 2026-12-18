# ielts-practice ROADMAP

> 本项目进度快照源；同一事项只留一个当前状态，历史「下一步」不构成授权。

## 当前阶段

本地雅思听力与阅读单篇刷题网站已全量就绪：共收录 **387 篇**单篇题库（157 篇全量听力 + 229 篇带题真实阅读 + 1 篇脱敏示例题），全部通过 Zod Schema 严格校验；支持参考图风格选课大厅（按篇章／按题型、最多 3 篇连续组卷、练习计时开关、复盘上次作答）、`lin` 品牌标识、阅读左右双栏、右键高亮变黄、交卷后浅绿答案句与题号标注、逐段中文译文对照及听力精听原文跳播。

## 进行中

- 无

## 待办

- 补齐其余 8 篇未提取出听力原文的 HTML 变体原文解析（如有原文）
- 按需处理 35 篇「仅原文无题」阅读 PDF（可按需转为精读阅读材料或后续补充题目）
- 按需增加暗色模式切换、音频快捷键与按标签自由组合多篇模考功能

## 阻塞与待确认

- 无

## 最近完成

- 2026-12-19 01:46：完成首页题库大厅全面改版（按篇章／按题型切换、篇章／频次筛选、排序、管理练习状态、右侧吸顶「本次练习」3 篇组卷侧栏与计时开关、已做卡片一键复盘上次作答）与多篇做题队列联动；新增 `lin` 矢量 Logo 与 Favicon；升级 `scripts/import-listening.mjs` 支持递归扫描、`--skip-existing` 双重去重与频次识别，增量导入 89 篇缺失听力素材（听力总数增至 157 篇）。
- 2026-12-09 13:39：完成本地 `/Users/lin/Downloads/网页版260508/ReadingPractice/PDF` 全部 264 篇阅读 PDF 排查与全量结构化导入，将其中全部 **229 篇**带题目的真实阅读（共 3,030 道题、100% 附逐段中文译文、99.5% 附原文定位句）导入 `content/reading/`，并编写 `scripts/validate-reading.mjs` 校验脚本；另核实其余 35 篇源 PDF 仅含文章无题目已安全跳过。
- 2026-12-08 20:20：为阅读模块新增交卷后原文答案句浅绿色自动高亮 + 旁边可点击题号徽章 + 逐段中文参考译文与右上角显隐切换开关。
- 2026-12-08 01:18：升级 `scripts/import-listening.mjs` 兼容全部 4 类 HTML 模板（`test-data` JSON、`CONFIG`/`CONFIG_DATA`/`ANSWER_KEY`/`ANSWERS`、箭头函数/动态 `fields`、多选 checkbox、拖拽/流程/矩阵配对），将 `/Users/lin/Downloads/听力` 中全部 68 篇独立听力 100% 全量导入本地 `content/listening/`。
- 2026-12-08 01:10：为阅读页（文章与题目）与听力页（题目与听力原文）统一新增右键高亮变黄、右键取消高亮与侧栏高亮管理功能，持久化至本地 SQLite。
- 2026-12-08 00:54：完成 `ielts-practice` 核心全栈 MVP 开发，落地 Next.js + TypeScript + Tailwind CSS + SQLite（Drizzle ORM）工程、统一单篇题库 Schema、自动判分引擎、HTTP Range 音频流式接口、阅读双栏与高亮笔记、听力时间戳精听原文、错题本与刷题记录页，并编写 `scripts/import-listening.mjs` 导入 4 篇覆盖 P1--P4 的本地真实听力及 1 篇真实阅读 + 1 篇脱敏示例题。
- 2026-12-08 00:26：完成 `ielts-practice` 项目初始化，创建 Git 仓库（`main` 分支）、`.gitignore`、`docs/README.md` 及 `AGENTS.md`、`README.md`、`ROADMAP.md` 三份根文档。

## 最近验证

- 2026-12-19 01:46：大厅改版与增量听力导入校验 -- `pnpm lint`、`pnpm typecheck`、`pnpm test`（4 个测试文件共 20 项用例全过，含新增 `practiceSession.test.ts`）与 `pnpm build` 全部通过；全量扫描核验 157 篇听力单篇（`invalid: 0`）与 230 篇阅读单篇，`.gitignore` 严格排除个人真题与音频。
- 2026-12-09 13:39：全量 298 篇题库端到端校验 -- `scripts/validate-reading.mjs --all`（230/230 通过）、`vitest run`（3 个测试文件共 15 项用例全绿）、以及实测运行中的 `http://localhost:3000/api/items` 返回 200（`totalItems=298`，阅读 230 篇 / 听力 68 篇，`Zod validation errors: 0`）；`git status` 确认个人真题阅读与听力音频均被 `.gitignore` 严格排除，`.tmp/reading-import/` 已清理。
- 2026-12-08 20:20：阅读交卷复盘功能验收 -- `pnpm test`（15/15）、`pnpm typecheck`、`pnpm lint`、`pnpm build` 全通过，无头 Chrome 实测交卷前后对比确认浅绿答案句题号与逐段中文译文渲染正常。
- 2026-12-08 01:18：全量听力导入与实时服务校验 -- 请求运行中的 `http://localhost:3000/api/items` 返回 200，确认共加载 70 篇单篇（68 篇听力：P1 20 / P2 11 / P3 13 / P4 24，其中 60 篇带听力原文；2 篇阅读），Zod Schema 校验错误为 0，`git status` 确认个人真题与音频均被 `.gitignore` 正确排除。
- 2026-12-08 01:10：右键高亮功能校验 -- `pnpm lint`、`pnpm typecheck`、`pnpm test`（3 个测试文件共 14 项用例）与 `pnpm build` 全部通过，并通过无头 Chrome 截取阅读双栏页与听力填空页实图验收多处黄色高亮渲染无错位。
- 2026-12-08 00:27：初始化自检 -- 通过 `grep -En` 核对 `AGENTS.md`、`README.md`、`ROADMAP.md` 无残留模板占位符，`git diff --check` 无格式告警，`git check-ignore` 验证忽略规则符合预期。
