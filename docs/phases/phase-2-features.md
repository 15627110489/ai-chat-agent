# Phase 2 — Playwright 视觉自检闭环 + 垂直特性切片逐个交付

## 目标
在极薄核心跑稳之后，先接入 **Playwright 隔离 E2E + 视觉自检闭环**，再按“一次只做一个切片、切片自带单测与 UI Slot 注册”的节奏，逐个高还原复现类 ChatGPT 与工程工作台全量功能。

---

## Step 2.0：接入前端 Playwright 视觉自检与真实运行时冒烟（先装裁判再扩功能）
1. 在仓库根目录配置 `playwright.config.ts`：
   - 自动拉起**独立测试端口**（如后端 `18000` + 前端 `15173`）+ `MOCK_ENGINE=1` + 临时测试 SQLite 库，严禁占用日常开发端口或污染真实数据。
   - 编写核心聊天冒烟 E2E（验证 `/mock-reasoning`、`/mock-tools`、`/mock-error`、分支切换与停止生成），强制断言 `console.error === 0` 且 `pageerror === 0`。
2. 增加真实运行时握手冒烟脚本 `pnpm test:smoke:runtime`：真实拉起一次本地 Codex / Bridge MCP 做健康握手校验，防止“Mock 全绿、真跑挂掉”。

---

## Step 2.1 – 2.6：垂直特性切片交付顺序（每次只派给 AI 一个切片）

每个切片必须遵守统一目录模板：
- 契约：`packages/contracts/src/features/<name>.ts`
- 后端：`apps/server/src/features/<name>/{schema.ts,service.ts,routes.ts,index.ts,<name>.test.ts}`
- 前端：`apps/web/src/features/<name>/{store.ts,api.ts,components/*.tsx,index.ts}`

| 顺序 | 切片名 | 核心交付内容 | 与微内核的挂接点 |
| :--- | :--- | :--- | :--- |
| **2.1** | `memory` | SQLite 记忆库 CRUD、置顶记忆静态注入（≤15 条）、标准 **Memory MCP Server**（`search_memories` / `save_memory` / `delete_memory`）、前端“已更新记忆”卡片与管理弹窗 | `ContextContributor (Priority 20)` + MCP 注册 + 设置 Tab Slot + 二期 `onTurnCompleted` 异步提炼 |
| **2.2** | `plugins` | 统一插件包管理（全局 + 项目两层）、标准 MCP 透传与探活/日志/重启面板、**Progressive Skills**（`SKILL.md` 索引注入 + `/skill-name` 按需展开）、**Bridge MCP Server**（兼容 OpenAPI Actions 与本地 `local_ts` 脚本） | `ContextContributor (Priority 25 & 85)` + MCP 注册 + 设置 Tab Slot |
| **2.3** | `projects` | 项目空间 CRUD、本地 `workspacePath` 绑定、工作区指令注入、文件树浏览、Split Diff 对比与 Git 暂存/提交、防路径穿越安全测试（`projects.security.test.ts`） | `ContextContributor (Priority 30)` + 右侧工作台 Slot（Files / Changes） |
| **2.4** | `canvas` | **Canvas MCP Server**（`create_doc` / `update_doc` / `patch_doc`）触发 `canvas_patch` SSE 帧、前端分屏代码/文档预览与局部选区改写、写回本地文件 | MCP 注册 + 右侧工作台 Slot（Canvas） |
| **2.5** | `rag` & `presets` | 项目/角色知识库文档分块与检索、自定义角色预设（GPTs 风格 starter prompts & system prompt） | `ContextContributor (Priority 80)` + 输入框工具栏 Slot |
| **2.6** | `terminal` / `browser` / `automations` / `media` | 内置终端、内置右侧网页预览抓取、定时自动化任务、生图 MCP 与媒体库 / DOCX 导出；预留 **MCP Apps 沙盒 `iframe`** 与确定性 `PreTurn`/`PostTurn` Hooks | 各自独立注册进右侧工作台 Slot / 后台调度器 |

---

## 喂给 Codex CLI 的单个切片标准指令模板
> 请阅读 `AGENTS.md` 和 `docs/phases/phase-2-features.md` 中的 **Step 2.x（`<切片名>`）**。
> 1. 先在 `packages/contracts/src/features/<切片名>.ts` 定义本切片 Zod 契约；
> 2. 严格在 `apps/server/src/features/<切片名>/` 与 `apps/web/src/features/<切片名>/` 内实现前后端代码与独立单测，不得向 `core/store/` 添加业务状态或跨切片导入；
> 3. 完成后跑通 `pnpm verify`、`pnpm --filter @app/web build` 及对应 Playwright UI 验收并汇报结果。
