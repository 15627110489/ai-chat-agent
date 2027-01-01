# AGENTS.md — ai-chat-agent 工程协作宪法（纯 TS + Codex SDK 单引擎）

本项目为本地运行的 **类 ChatGPT 智能体与工程工作台**，采用 **纯 TypeScript Monorepo + 微内核与垂直特性切片 + `@openai/codex-sdk` 单引擎** 架构。所有 AI 编码代理（Codex CLI / SDK 等）在读取、修改或重构本仓库时，必须严格遵守以下规则。

---

## 1. 仓库拓扑与技术栈

- **运行时与包管理**：Node.js 22+、TypeScript 5+（`strict: true`）、pnpm workspace（纯本地单用户工具，默认仅监听 `127.0.0.1`）
- **目录结构**：
  - `packages/contracts/`：前后端共享契约（Zod Schema、TS Types、SSE 协议、域错误码）
    - `src/core/`：核心死锁区（消息树、SSE、错误码、核心会话契约）
    - `src/features/`：切片自治区（各垂直功能独立契约）
  - `apps/server/`：Node.js 后端（Fastify / Hono + `better-sqlite3` + Drizzle ORM + `@openai/codex-sdk`）
    - `src/core/`：极薄微内核（HTTP 骨架、SQLite 基座、`AgentEngine`、单会话 Turn 互斥锁、上下文管线、SSE 总线、`onTurnCompleted` 异步后置总线）
    - `src/features/`：垂直特性切片（`memory`、`plugins`、`projects`、`canvas`、`rag`、`browser`、`automations`、`media` 等）
  - `apps/web/`：React 18+ / Vite / Tailwind CSS 前端
    - `src/core/`：极薄聊天壳（消息树渲染、SSE 消费、UI Slot 注册表、极简核心 Store）
    - `src/features/`：前端垂直切片（每个切片自带独立 Store、API 与组件）
  - `docs/`：架构与分阶段执行文档（`01_ARCHITECTURE.md`、`02_CODEX_ENGINE.md`、`03_CONTRACTS_AND_DB.md`、`phases/`）

---

## 2. 人机分工与分级锁定（Contract Lock）

遵循 **“人类负责核心架构与契约，AI 负责切片实现与测试”**，实行**核心死锁、切片自治**：

### 2.1 核心死锁区（未经人工明确确认，严禁直接修改）
如需改动以下文件，**必须先停止编码，输出变更提案（原因、影响范围与 Diff 草案），经人工确认后再执行**：
- `AGENTS.md`
- `eslint.config.mjs`（架构边界机器校验规则）
- `packages/contracts/src/core/**`（核心消息模型、SSE 协议、错误码、会话与 Provider 契约）
- `apps/server/src/core/db/schema.ts`（微内核核心表结构）
- `apps/server/src/core/engine/types.ts`（`AgentEngine` 核心接口）
- 所有安全红线测试文件（`*.security.test.ts`，严禁删减或放宽断言）

### 2.2 切片自治区（AI 可自主新增与扩展，交付时统一 Diff 审查）
- `packages/contracts/src/features/<name>.ts`
- `apps/server/src/features/<name>/**`（含切片独立 `schema.ts`、`routes.ts`、`service.ts`、`*.test.ts`）
- `apps/web/src/features/<name>/**`（含切片独立组件、Hooks 与 Store）

### 2.3 架构与变更对齐
- 涉及 **新增 npm 依赖** 或 **修改 `core/` 微内核逻辑** 的任务，必须先给出简短实现计划并等待人工确认。
- 遇到需求模糊或存在架构权衡争议时，禁止自行拍板，列出 2 个方案及利弊交由人类决定。

---

## 3. 架构红线（由 ESLint + 人工双层守护）

1. **引擎防腐层隔离**：除 `apps/server/src/core/engine/**` 外，任何业务代码与路由严禁 `import '@openai/codex-sdk'`，必须统一通过 `AgentEngine` 接口调用。
2. **严禁手写自研 Tool Loop**：所有给 AI 使用的能力（文件、Shell、记忆、Canvas、联网搜索、生图）统一走 Codex 原生沙盒或标准 **MCP Server**，严禁在应用层手写多轮 Function Calling 循环。
3. **垂直切片强隔离**：`features/<A>/` 严禁直接导入 `features/<B>/` 的内部模块；跨切片交互一律通过 `core/` 注册表（`ContextContributor` / UI Slot / `onTurnCompleted`）解耦。
4. **前端核心 Store 极简红线**：`apps/web/src/core/store/` 只允许存储 **当前会话 ID、消息树与激活分支、流式接收状态**；任何业务切片的状态严禁塞入 `core/store/`。
5. **单文件体量上限**：代码文件原则上 **不超过 300 行**（由 ESLint `max-lines` 强制约束）。
6. **契约与错误处理规范**：
   - 所有 API 入参出参及 SSE 帧必须经过 `@app/contracts` 的 Zod 校验。
   - 每个切片抛错必须使用带域前缀的标准错误码（如 `ERR_MEMORY_*`、`ERR_CODEX_*`），并在单次对话链路中透传 `turnId` 输出结构化 JSON 日志。
7. **前端可测试性契约**：关键交互元素（发送/停止按钮、输入框、消息气泡、思考链折叠栏、分支切换、右侧工作台 Tab）必须添加稳定的 `data-testid`。

---

## 4. 强制验证门禁（Static + Dynamic + Visual）

任何代码修改在交付前必须跑通对应验证；**未执行验证严禁宣称完成**：

1. **唯一总门禁（每次改代码必跑）**：
   ```bash
   pnpm verify
   ```
   （依次执行：ESLint 架构边界与行数校验 → `tsc --noEmit` 全局类型校验 → Vitest 单元与集成测试）
2. **前端构建检查（改前端时必跑）**：
   ```bash
   pnpm --filter @app/web build
   ```
3. **前端界面与交互自检（Phase 2 接入 Playwright 后，改 UI 时必跑）**：
   - 在 `MOCK_ENGINE=1` 确定性回放环境下跑通相关 Playwright E2E，并确保 `console.error === 0`、`pageerror === 0`。
   - 涉及视觉样式调整时，通过 Playwright MCP 截图自检排版与交互状态后再交付。
4. **TDD 解 Bug 要求**：
   - 修复 Bug 前，优先读取 `data/logs/dev.jsonl`（Phase 1 接入后）定位 `turnId` 与错误码；**先写 1 个能复现该 Bug 的失败测试用例，再修复并跑通 `pnpm verify`**。
   - 交付回复中必须附带实际执行的验证命令与真实输出摘要。

---

## 5. Self-Debugging 与 3 次熔断机制

1. **最小补丁原则**：遇到报错先提取精确堆栈、`turnId` 与错误码，用 2–3 句话说明根因，再打最小范围补丁并重跑 `pnpm verify`，禁止盲目重写整个文件。
2. **3 次熔断红线**：针对**同一个报错或同一个失败用例**，连续尝试修复 **3 次**仍未通过，必须**立刻停手**；严禁通过删除测试、写死返回值、加 `eslint-disable` / `@ts-ignore` / `any` / `as unknown as` 绕过门禁。
3. **人工接管报告格式**：触发熔断后，向人类输出：
   - 复现命令与精确报错（含 `turnId` / 错误码）
   - 已尝试的 3 次修复思路与失败原因
   - 根因推测 + 需要人类拍板的 1–2 个具体问题

---

## 6. 安全与代码卫生底线

- HTTP Server 默认仅监听 `127.0.0.1`。
- 严禁硬编码 API Key、Token 或本地绝对路径；API Key 支持 `env:VAR_NAME` 解析，查询接口必须脱敏（如 `sk-****1234`），更新时留空不得覆盖原值。
- 自定义模型端点必须通过 Codex 运行时参数与环境变量注入，**严禁修改用户本机 `~/.codex/config.toml`**。
- `/api/codex/status` 严禁暴露账号邮箱或个人账号 ID。
- 工作区直连文件/Git API 必须执行路径规范化与防目录穿越校验，越界一律返回 `ERR_CORE_PATH_TRAVERSAL`。
- 保持 Diff 干净，禁止顺手格式化无关文件。
