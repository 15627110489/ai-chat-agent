# AI Chat Agent — 纯 TypeScript Monorepo + Codex SDK 单引擎

本地运行的 **类 ChatGPT 智能体与工程工作台**，采用 **纯 TypeScript Monorepo（`pnpm workspace`）+ 微内核与垂直特性切片 + `@openai/codex-sdk` 单引擎** 架构，遵循 **Spec-Driven Development (Spec Kit)** 开发。

> 旧版 Python/FastAPI + React v1 代码已归档至 git tag `archive/python-v1` 及 `master` 分支。

## 仓库结构

- `packages/contracts/`：前后端共享 Zod 契约（`src/core/` 核心死锁区 + `src/features/` 切片自治区）
- `apps/server/`：Fastify v5 + `better-sqlite3` + Drizzle ORM + `@openai/codex-sdk` 微内核后端
- `apps/web/`：React 18 + Vite + Tailwind CSS v4 + Zustand 极薄前端聊天壳（含 UI Slot 注册表）
- `docs/`：架构与分阶段执行文档（`01_ARCHITECTURE.md`、`02_CODEX_ENGINE.md`、`03_CONTRACTS_AND_DB.md`）
- `specs/009-ts-monorepo-core/`：本次重构的 Spec Kit 规格、计划、契约与任务清单

## 快速启动

```powershell
pnpm install

# Mock 确定性回放模式（推荐联调与 UI 自检）
$env:MOCK_ENGINE = "1"
pnpm dev

# 或使用一键启动脚本
.\start.ps1 -Mock
```

- 后端 API：`http://127.0.0.1:8000`（健康检查 `GET /api/health`）
- 前端界面：`http://127.0.0.1:5173`（`/api` 自动代理到后端）

## 强制验证门禁

```powershell
# ESLint 架构边界与 300 行上限 → tsc --noEmit → Vitest 全部测试
pnpm verify

# 前端生产构建检查
pnpm --filter @app/web build
```
