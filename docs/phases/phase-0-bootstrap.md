# Phase 0 — Monorepo 骨架、数据库基座与门禁跑通

## 目标
在不引入任何业务切片的前提下，建立极其干净的纯 TypeScript Monorepo 骨架，跑通 **`pnpm verify`（ESLint 架构红线 + `tsc --noEmit` + Vitest）**。

## 必须交付的模块
1. **Workspace 与依赖安装**：
   - 检查根目录 `package.json`、`pnpm-workspace.yaml`、`tsconfig.base.json`、`eslint.config.mjs`、`packages/contracts/`。
   - 初始化 `apps/server/`（推荐 Fastify + `better-sqlite3` + `drizzle-orm` + `@openai/codex-sdk` + `zod` + `vitest`）与 `apps/web/`（React 18 + Vite + Tailwind CSS + TypeScript，`/api` 代理到 `http://127.0.0.1:8000`）。
2. **微内核数据库基座（`apps/server/src/core/db/`）**：
   - `schema.ts`：按 `docs/03_CONTRACTS_AND_DB.md` 定义 5 张核心表（`providers`、`sessions`、`messages`、`attachments`、`settings`）。
   - `client.ts`：支持文件路径与 `:memory:` 测试库，初始化自动执行 `WAL` 与 `foreign_keys = ON` 并建表。
3. **微内核骨架与统一错误处理（`apps/server/src/core/http/`）**：
   - `errors.ts`：`AppError` 类（携带 `code`、`statusCode`、`turnId`）。
   - `server.ts`：Fastify 实例工厂 `buildServer({ db, engine })`，默认绑定 `127.0.0.1:8000`，注册 `GET /api/health`。
4. **验证机器红线生效**：
   - 为 `packages/contracts/` 和 `apps/server/src/core/db/` 编写基础单元测试（内存 SQLite CRUD + Zod Schema 校验）。
   - 验证 ESLint 规则生效（`max-lines`、禁止业务层直接导入 `@openai/codex-sdk`、禁止切片跨导）。

## 验收门禁（全部通过后才可提交并进入 Phase 1）
- `pnpm verify` 零报错、全部通过
- `pnpm --filter @app/web build` 成功产出构建产物
- `GET /api/health` 测试返回 `200 { ok: true }`

## 喂给 Codex CLI 的执行指令
> 请阅读 `AGENTS.md`、`docs/01_ARCHITECTURE.md`、`docs/03_CONTRACTS_AND_DB.md` 和 `docs/phases/phase-0-bootstrap.md`。先列出 Phase 0 计划新建/修改的文件清单与依赖包清单等我确认；确认后严格按文档实现 Phase 0，并运行 `pnpm verify` 与 `pnpm --filter @app/web build` 验证全部通过。
