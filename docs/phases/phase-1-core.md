# Phase 1 — 微内核核心链路 + 极薄前端聊天壳 + 现场日志

## 目标
打通完整的 **类 ChatGPT 单引擎核心对话闭环**（支持树形多分支、思考链折叠、工具卡片展示、停止生成并保留半成品、自定义 Endpoint 脱敏配置），并接入 `MockAgentEngine` 与 `dev.jsonl` 现场日志，为 Phase 2 高频切片开发打底。

## 后端微内核任务（`apps/server/src/core/`）
1. **引擎防腐层（`core/engine/`）**：
   - `types.ts`：定义 `AgentEngine`、`TurnInput`、`EngineMcpServerConfig`。
   - `codexEngine.ts`（≤ 250 行）：封装 `@openai/codex-sdk` 的 `startThread` / `resumeThread` / `runStreamed`，实现 `mapCodexEventToSSE` 纯函数；自定义 `baseUrl` 仅通过子进程配置与 `CODEX_CUSTOM_API_KEY` 注入，严禁改写 `~/.codex/config.toml`。
   - `mockEngine.ts`：实现 `MockAgentEngine`（支持 `/mock-reasoning`、`/mock-tools`、`/mock-canvas`、`/mock-error` 口令回放，供单测和 `MOCK_ENGINE=1` 模式使用）。
   - `turnLock.ts`：单会话互斥锁（并发返回 `409 ERR_CHAT_TURN_IN_PROGRESS`，支持显式中断）。
2. **上下文管线与后置总线**：
   - `context/pipeline.ts`：`ContextContributor` 注册表（按 `priority` 静态到动态排序拼装 `developerInstructions`），内置默认个性化 Contributor（Priority 20）。
   - `events/turnBus.ts`：`onTurnCompleted` 异步事件总线，内置“首轮对话自动生成标题”监听器。
3. **核心路由与服务**：
   - `providers` CRUD + `env:VAR` 解析 + 脱敏返回 + 更新留空不覆盖（附 `providers.security.test.ts`）。
   - `codex/status` 路由（严禁暴露邮箱与账号 ID）。
   - `sessions` CRUD + 消息树路径追踪 + 分叉重开 Codex Thread（策略 A）+ `POST /api/sessions/:id/chat`（SSE）+ `POST /api/sessions/:id/abort`（中断强制落库半成品）。
   - `attachments` 上传落盘与读取、`settings` 读写。
4. **开发期现场日志（Phase 1 联调期接入）**：
   - `core/http/devLogger.ts`：结构化 JSON 日志滚动写入 `apps/server/data/logs/dev.jsonl`（带 `turnId` 与错误码）；开发态挂载 `POST /api/dev/client-log` 接收前端错误。

## 前端极薄聊天壳任务（`apps/web/src/core/`）
1. **核心状态自治（`core/store/useChatCoreStore.ts`）**：只存当前会话 ID、消息树与激活分支、流式接收状态。
2. **API 与 SSE 客户端（`core/api/client.ts`）**：调用 `@app/contracts` 的 `SSEEventSchema.safeParse` 校验每帧，支持 `AbortController` 停止生成。
3. **极薄 UI 与 Slot 容器**（每个组件 ≤ 300 行，关键控件带 `data-testid`）：
   - 左侧会话栏（新建、切换、删除、置顶）
   - 聊天消息区（树形 `< 1/2 >` 分支切换、Markdown/代码高亮、思考链折叠、工具调用折叠卡片、编辑重发与重新生成）
   - 底部输入框（发送/停止按钮、沙盒档位与推理强度切换、附件上传、工具栏 UI Slot）
   - 右侧工作台容器（空壳 UI Slot 注册表，供 Phase 2 挂入 Canvas / Diff / Browser / Terminal）
   - 基础设置弹窗（仅含 Codex 状态探测、Endpoint 配置与个性化，留好设置页 Tab Slot）

## 验收门禁
- `pnpm verify` 全部通过（覆盖消息树分支、并发锁 409、中断半成品落库、API Key 脱敏与不覆盖安全测试）
- `pnpm --filter @app/web build` 零报错
- 启动 `MOCK_ENGINE=1 pnpm dev` 后，在浏览器内完成新建会话、`/mock-reasoning`、`/mock-tools`、停止生成、编辑重发与分支切换全链路冒烟

## 喂给 Codex CLI 的执行指令
> 请阅读 `AGENTS.md`、`docs/02_CODEX_ENGINE.md`、`docs/03_CONTRACTS_AND_DB.md` 和 `docs/phases/phase-1-core.md`。由于 Phase 1 涉及微内核核心逻辑，请先拆分 2–3 个子步骤并列出每个子步骤的改动文件清单等我确认；确认后按子步骤逐一实现，每步结束必须跑通 `pnpm verify`。
