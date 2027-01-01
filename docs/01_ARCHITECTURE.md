# 01 — 顶层架构设计（微内核 + 垂直特性切片）

## 1. 设计目标与演进原则

本架构旨在以 **纯 TypeScript + `@openai/codex-sdk` 单引擎** 复现约 85%–90% 的 ChatGPT 核心交互与 Agent 体验，同时发挥本地工程工作台优势，并从底层结构上保证：
- **AI 可独立开发每个功能**：核心稳定极薄，所有业务能力作为垂直切片隔离挂入。
- **AI 可秒级定位 Bug**：前后端共享 Zod 契约 + 域错误码 + `turnId` 链路日志 + 切片级隔离单测 + 浏览器视觉自检。
- **零历史包袱**：全新极薄前端壳 + 全新 Drizzle SQLite 数据库，彻底告别旧架构中的上帝文件与双轨引擎冗余。

---

## 2. 总体分层拓扑

```text
┌──────────────────────────────────────────────────────────────────────┐
│  apps/web (React 18 + Vite + Tailwind + TS)                          │
│  ├─ core/       极薄聊天壳（消息树 / SSE 消费 / UI Slot / 极简 Store） │
│  └─ features/   前端垂直切片（自治 Store + API + 独立面板/弹窗）        │
└──────────────────────────────────┬───────────────────────────────────┘
                                   │ REST + Multiplexed SSE (Zod 共享契约)
                                   ▼
┌──────────────────────────────────────────────────────────────────────┐
│  packages/contracts (分级锁定：core/ 死锁 + features/ 切片自治)        │
└──────────────────────────────────┬───────────────────────────────────┘
                                   ▼
┌──────────────────────────────────────────────────────────────────────┐
│  apps/server (Node 22 + TypeScript + Drizzle SQLite)                 │
│  ├─ core/ (微内核)                                                    │
│  │   ├─ http/       路由挂载、统一错误处理、turnId 结构化日志中间件     │
│  │   ├─ db/         SQLite 连接与核心表（sessions / messages / ...）   │
│  │   ├─ context/    ContextContributor 前缀稳定分层管线                │
│  │   ├─ engine/     AgentEngine 接口 + Codex 适配 + MockAgentEngine    │
│  │   │              + 单会话 Turn 互斥锁                               │
│  │   └─ events/     onTurnCompleted 异步后置事件总线                   │
│  └─ features/ (垂直特性切片，互相严格隔离，自带 schema.ts & *.test.ts)  │
│      ├─ memory/     长期记忆 CRUD + MCP Server + 置顶记忆 Contributor  │
│      ├─ plugins/    统一插件包（MCP + Progressive Skills + Bridge MCP） │
│      ├─ projects/   工作区文件树 / Git Diff / 终端直连 REST + 指令注入  │
│      ├─ canvas/     画布局部补丁 MCP + 前端分屏面板                    │
│      └─ rag / browser / automations / media ... (按阶段插拔扩展)       │
└──────────────────────────────────┬───────────────────────────────────┘
                                   │
                    ┌──────────────┴──────────────┐
                    ▼                             ▼
        [ @openai/codex-sdk ]           [ 本地直连服务 (REST/WS) ]
        OS 原生沙盒 / Shell / Patch      文件树 / Split Diff / 终端 / 上传
        + 标准 MCP Servers               （不经过大模型）
```

---

## 3. 吸纳 ChatGPT 应用层的 5 大核心设计

### 3.1 树形多通道消息模型（Message Tree + Channels）
- **树形存储**：SQLite `messages` 表通过 `id`、`parent_id` 构成消息树，`sessions.active_leaf_id` 指向当前激活分支。编辑重发与重新生成只挂出新兄弟节点，历史分支永不丢失。
- **多通道分离**：每条消息以 `MessagePart[]` 存储，一期契约即预留 5 种通道：`text`、`reasoning`、`tool`、`canvas_patch`、`attachment`。
- **Codex Thread 对齐策略（策略 A）**：
  - 正常顺着当前分支续聊：复用 `codex.resumeThread(session.codex_thread_id)`。
  - 用户触发**编辑重发**、**重新生成**或**切换历史分支后继续对话**：SQLite 挂出新分支，后端将当前分支有效历史（仅 `user` 文本与 `assistant` 的 `text` 通道，丢弃冗长 `reasoning`）拼装注入，开启新 Codex Thread 并写回 `codex_thread_id`。

### 3.2 前缀稳定的分层上下文管线（Prefix-Stable Context）
`core/context/` 提供 `ContextContributor` 注册表，按 `priority`（越小越靠前）严格区分静态与动态层，最大化服务端 Prompt Caching 命中率：
1. **Priority 10（全局静态层）**：基础系统与安全规范
2. **Priority 20（用户静态层）**：个性化设置（Tone / 昵称 / Custom Instructions）+ 少量核心置顶记忆（≤ 15 条）
3. **Priority 25（能力索引层）**：已启用 Progressive Skills 的 `name + description` 索引
4. **Priority 30（项目静态层）**：当前 Project 指令与工作区信息
5. **Priority 80–90（动态回合层）**：本轮显式触发的 Skill 全文、RAG 检索片段、临时模式开关（`study_mode` / `canvas_mode` / `think_longer`）

*(首字延迟优化：常规问答默认 `reasoningEffort: "low"`，仅深度思考或复杂重构切 `"medium"` / `"high"`。)*

### 3.3 万物皆工具（Everything is a Tool via MCP）与 UI 服务解耦
- **给 AI 用的能力（Codex 原生 + MCP）**：文件读写/`apply_patch`/Shell 归 Codex 原生沙盒；长期记忆、Canvas 局部补丁、联网搜索、生图、OpenAPI 与本地 TS 脚本统一走标准 MCP Server 挂给 Codex SDK。应用层零自研 Tool Loop。
- **给前端工作台 UI 用的本地服务（直连 REST / WS）**：文件树、Split Diff、Git 操作、内置终端、附件上传由对应切片提供直连接口，不经过大模型。

### 3.4 多路复用 SSE 事件流
`POST /api/sessions/:id/chat` 统一输出 Zod 校验过的 SSE 帧：`status`、`reasoning`、`delta`、`tool_call`、`tool_result`、`canvas_patch`、`done`（统一携带 `assistant_message_id` 与 `codex_thread_id`）、`error`。

### 3.5 主链路极薄 + 异步后置任务（Non-Blocking Post-Turn）
主链路落库完成后通过 `core/events` 发出 `onTurnCompleted` 事件，异步跑非实时任务（失败不阻塞主对话）：首轮自动命名、跨会话记忆提炼（二期）、长会话摘要压缩。

---

## 4. 切片扩展、前端 Store 自治与 Bug 定位防线

| 机制 | 落地方式 | 启用时机 |
| :--- | :--- | :--- |
| **分级契约锁定** | `contracts/src/core/` 人类死锁；`contracts/src/features/<name>.ts` 切片自治 | Day 0 |
| **前端 Store 自治** | `apps/web/src/core/store/` 仅存会话 ID、消息树与流式状态；切片各自管理 Store | Day 0 |
| **机器强校验门禁** | `eslint.config.mjs`（300 行上限 + 跨切片/SDK 禁导）+ `pnpm verify` | Day 0 |
| **现场日志闭环** | 后端带 `turnId` 写入 `data/logs/dev.jsonl`，前端开发态上报未捕获错误至 `/api/dev/client-log` | Phase 1 联调期 |
| **三层测试与视觉闭环** | ① `pnpm verify`（<3s）→ ② Playwright + `MOCK_ENGINE=1` 独立端口 E2E 与截图自检 → ③ `test:smoke:runtime` 真实握手 | Phase 1 末 / Phase 2 |
