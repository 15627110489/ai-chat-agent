# AGENTS.md — ai-chat-agent 工程宪法（L0 上下文路由地图）

本项目为本地运行的 **类 ChatGPT + Codex 统一桌面智能体**，采用 **纯 TypeScript Monorepo + Electron 桌面宿主 + 微内核垂直切片 + `@openai/codex-sdk` 单引擎** 架构。所有 AI 编码代理（Codex CLI 等）必须严格服从本文件与机器门禁。

## 1. 分层上下文按需读取（严禁盲改）

- **L0 全局红线（必读）**：本文件 `AGENTS.md`（严控 ≤150 行）。
- **L1 领域规范（按需读取）**：
  - 改前端 UI / 样式 / 桌面尺寸：必读 `docs/design/chatgpt-tokens.md` 与 `apps/web/src/core/styles/tokens.css`。
  - 查切片顺序与架构全景：按需读 `docs/roadmap/slices.md`、`docs/architecture/`。
- **L2 当前切片任务（按需读取）**：`specs/<slice>.md`（仅实现当前指派的单个切片，严禁顺手跨切片重构）。

## 2. 核心死锁区 vs 切片自治区

### 2.1 核心死锁区（由 `pnpm harness:check` 机器强锁）
未经人工批准 RFC（`--allow-core RFC-xxx`），**严禁修改**以下路径：
- `AGENTS.md`、`eslint.config.mjs`、`playwright.config.ts`、`.husky/**`、`scripts/harness.mjs`、`scripts/verify-commit-msg.mjs`
- `docs/design/chatgpt-tokens.md`、`apps/web/src/core/styles/tokens.css`
- `packages/contracts/src/core/**`（含 `chat.ts`、`message.ts`、`sse.ts`、`errors.ts`、`desktop.ts`）
- `apps/server/src/core/db/schema.ts`、`apps/server/src/core/engine/types.ts`
- `apps/desktop/src/preload.ts`、`apps/desktop/src/security/**`
- 所有安全红线测试 `**/*.security.test.ts`（严禁删减或放宽断言）

如需改动死锁区或新增 npm 依赖，立即停手输出 RFC 提案（原因、A/B 方案对比、影响评估、最小 Diff 草案）等待人工拍板。

### 2.2 切片自治区（AI 自主实现与自愈）
- `packages/contracts/src/features/<name>.ts`
- `apps/server/src/features/<name>/**`（自带 `schema.ts`、`service.ts`、`routes.ts`、`*.test.ts`）
- `apps/web/src/features/<name>/**`（自带独立 Zustand Store、API、组件与测试）
- `apps/desktop/src/features/<name>/**`（非安全桥接功能）

## 3. 机器强检架构红线（ESLint + TypeScript 守护）

1. **引擎防腐层**：仅 `apps/server/src/core/engine/**` 允许导入 `@openai/codex-sdk`；严禁在业务层手写 Tool Loop。
2. **切片强隔离**：`features/<A>/` 严禁直接导入 `features/<B>/`；跨模块一律走 `core/` 注册表（`ContextContributor` / UI Slot / `onTurnCompleted`）。
3. **核心 Store 极简**：`apps/web/src/core/store/` 仅存当前会话 ID、消息树与激活分支、流式接收状态。
4. **体量与类型红线**：单文件 **≤ 300 行**（去空行与注释）；严禁 `any`、`@ts-ignore`、`eslint-disable`。
5. **视觉 Token 死锁**：`apps/web/src/features/**` 严禁硬编码 `#hex`、`rgb()`/`hsl()` 或任意像素间距（如 `p-[13px]`），一律使用 `tokens.css` 变量与 4px 栅格；关键交互节点必须带 `data-testid`。
6. **6 条安全底线**：仅绑定 `127.0.0.1`；桌面态校验 `X-Desktop-Token`；Provider Key 脱敏且留空不覆盖；严禁改写本机 `~/.codex/config.toml`；`/api/codex/status` 禁漏邮箱/账号 ID；本地文件 API 强制 `path.resolve` 防越界（`ERR_CORE_PATH_TRAVERSAL`）。

## 4. 自主验证门禁、TDD 解 Bug 与 3 次熔断协议

1. **统一自动化门禁（交付前必跑）**：
   ```bash
   pnpm harness:check
   ```
   该命令自动串行检查：死锁区越界检测 → `pnpm verify`（ESLint + `tsc --noEmit` + Vitest）→ `@app/web` 构建 →（当涉及前端/契约改动时自动加跑）`pnpm test:ui`（独立端口 `18000`/`15173` + `MOCK_ENGINE=1` 双主题×双视口截图 + 0 Console/Page 报错 + 零横向溢出），并在全绿后自动生成 `.artifacts/review-card.md`。
2. **TDD 解 Bug 铁律**：先读 `apps/server/data/logs/dev.jsonl`（或 `.artifacts/last-failure.json`）定位 `turnId` 与错误码，配合 `pnpm harness:bisect --test <path>` 查肇事提交；**必须先写 1 个必败回归测试看到红灯，再打最小补丁变绿**。
3. **3 次强制熔断**：同一任务连续 3 次未通过 `pnpm harness:check` 时，编排器自动触发熔断（退出码 `42`）并生成 `.artifacts/handover-report.md`。触发熔断后**必须立刻停手汇报**，严禁删测试或绕过规则。
4. **结构化原子提交**：`.husky/commit-msg` 强制校验 `<type>(<slice>): <摘要>` 及 `Scope-Files` / `Touch-Core` / `Fix-Code` / `Test-Added` / `Verify` 五项 Trailer。
