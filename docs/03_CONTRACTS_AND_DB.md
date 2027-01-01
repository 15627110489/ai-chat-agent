# 03 — 共享契约、流式协议与数据库设计

> **分级锁定规则**：
> - **核心死锁区**（人类审批后方可改动）：`packages/contracts/src/core/**`、`apps/server/src/core/db/schema.ts`、`apps/server/src/core/engine/types.ts`
> - **切片自治区**（AI 可自主扩展）：`packages/contracts/src/features/<name>.ts`、`apps/server/src/features/<name>/schema.ts`

---

## 1. 共享契约包（`packages/contracts/`）

初始核心契约代码已随本启动包生成于 `packages/contracts/src/core/`，包含：
- `errors.ts`：域错误码（`ERR_CORE_*` / `ERR_CHAT_*` / `ERR_CODEX_*` / 切片前缀）与统一 `ApiErrorSchema`
- `message.ts`：5 通道 `MessagePartSchema`（`text` / `reasoning` / `tool` / `canvas_patch` / `attachment`）与树形 `MessageSchema`
- `sse.ts`：多路复用 `SSEEventSchema`（`done` 统一使用 `assistant_message_id` 与 `codex_thread_id`）
- `chat.ts`：`Provider`、`CodexStatus`、`SessionSummary`、`SessionDetail`、`ChatRequest`、`Attachment` 契约

所有 HTTP 入参出参与 SSE 帧在后端边界执行 `safeParse`，彻底消除前后端字段漂移。

---

## 2. 核心 REST API 契约（微内核极简集合）

其余业务接口（Memory / Plugins / Projects / Canvas / Browser / Automations / Media）均由对应垂直切片通过 `registerFeature(app)` 自行挂载：

| 模块 | 方法与路径 | 说明 |
| :--- | :--- | :--- |
| **健康检查** | `GET /api/health` | 返回 `{ ok: true, mode: 'codex' | 'mock' }` |
| **Codex 状态** | `GET /api/codex/status` | 探测本地 Codex 可用性、版本、登录态（脱敏）与模型列表 |
| **端点配置** | `GET/POST /api/providers` <br> `PUT/DELETE /api/providers/:id` | 管理默认账号配置或自定义 Endpoint（Key 脱敏、支持 `env:VAR`、更新留空不覆盖） |
| **会话管理** | `GET/POST /api/sessions` <br> `GET/PATCH/DELETE /api/sessions/:id` | 会话列表、详情（含树形 `messages`）、切换 `active_leaf_id`、置顶/归档 |
| **流式对话** | `POST /api/sessions/:id/chat` | SSE 流式对话（单会话互斥锁、支持 `parent_message_id` / `branch_mode` / `sandbox_mode` / `reasoning_effort`） |
| **显式中断** | `POST /api/sessions/:id/abort` | 中断当前活跃 Turn 并强制将半成品落库 |
| **附件基础** | `POST /api/attachments` <br> `GET /api/attachments/:id/file` | 文件落盘至 `apps/server/data/uploads/<id>` 与静态读取 |
| **全局设置** | `GET/PUT /api/settings` | 读写个性化偏好（Tone、昵称、Custom Instructions、默认档位） |
| **开发日志** | `POST /api/dev/client-log` | *(Phase 1 联调期仅开发态启用)* 接收前端异常并写入 `data/logs/dev.jsonl` |

---

## 3. SQLite 数据库设计（`better-sqlite3` + `Drizzle ORM`）

全新建库（默认 `apps/server/data/app.db`，测试使用 `:memory:`），连接初始化时强制执行：
- `PRAGMA journal_mode = WAL;`
- `PRAGMA foreign_keys = ON;`

### 3.1 微内核核心表（`apps/server/src/core/db/schema.ts`，死锁区）

| 表名 | 字段清单 | 索引与约束 |
| :--- | :--- | :--- |
| `providers` | `id` (PK), `name`, `providerType` (`'codex_sdk'`), `baseUrl`, `apiKey`, `modelsJson`, `isDefault`, `isEnabled`, `createdAt`, `updatedAt` | `apiKey` 推荐存 `env:VAR` |
| `sessions` | `id` (PK), `title`, `projectId`, `providerId`, `model`, `systemPrompt`, `sandboxMode`, `reasoningEffort`, `activeLeafId`, `codexThreadId`, `compactedSummary`, `isPinned`, `isArchived`, `createdAt`, `updatedAt` | 按 `updatedAt DESC` 索引 |
| `messages` | `id` (PK), `sessionId` (FK cascade), `parentId`, `role`, `partsJson`, `providerId`, `model`, `usageJson`, `turnId`, `createdAt` | 联合索引 `(sessionId, createdAt)`、`parentId` 索引 |
| `attachments` | `id` (PK), `sessionId`, `projectId`, `filename`, `mimeType`, `sizeBytes`, `storagePath`, `extractedText`, `isImage`, `createdAt` | 按 `sessionId` 索引 |
| `settings` | `key` (PK), `valueJson`, `updatedAt` | KV 存储 |

### 3.2 垂直切片扩展表（自治，随切片按需建表）
- `features/memory/schema.ts` → `memories` 表（含 `isPinned`、`projectId`）
- `features/projects/schema.ts` → `projects` 表（含 `workspacePath`、`systemPrompt`）
- `features/plugins/schema.ts` → `plugins` 表（`pluginType`、`scope`、`projectId`、`configJson`）

---

## 4. 结构化现场日志格式（`data/logs/dev.jsonl`，Phase 1 联调期接入）

每行一条 JSON，串联后端与前端异常，供 AI 解 Bug 时直接检索：

```json
{
  "ts": "2027-01-01T15:30:00.123Z",
  "source": "server",
  "level": "error",
  "turnId": "turn_01J...",
  "sessionId": "sess_01J...",
  "module": "core.engine",
  "code": "ERR_CODEX_TURN_FAILED",
  "message": "Codex thread execution failed",
  "durationMs": 1420
}
```
