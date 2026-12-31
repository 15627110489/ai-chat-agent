# Codex SDK (`codex app-server` v2) 原生集成设计

## 1. 目标与边界

在不破坏现有 LiteLLM 多模型自由配置能力（`openai` / `anthropic` / `gemini` / `ollama` / `openai_compatible`）的前提下，将官方 Codex CLI 的 **`codex app-server --listen stdio://`（JSON-RPC 2.0 v2）** 运行时作为一等原生 Provider（`provider_type = "codex_sdk"`）接入本项目。

使用 `codex_sdk` Provider 的会话将直接运行在官方 Codex Rust 内核中，获得：
- OS 原生沙箱（`read-only` / `workspace-write`）
- 原生 `apply_patch`、Shell 执行、MCP Server、`AGENTS.md` 与 Skills 发现
- 双向 HITL 审批请求（`item/*/requestApproval`）
- 原生线程持久化、恢复（`thread/resume`）、分叉（`thread/fork`）与压缩（`thread/compact/start`）

本机已安装的 `@openai/codex-sdk` 与 `codex app-server` 共用同一套 v2 JSON-RPC 2.0 协议。Python 后端直接通过 stdio JSONL 与本机 `codex.exe` 通信，无需额外部署 Node 中间服务。

## 2. 两种运行模式

1. **本机默认账号模式**（`base_url` 留空）：直接使用本机 `codex login` 认证与 `~/.codex/config.toml`。
2. **自定义 `model_provider` 模式**（配置 `base_url` + `api_key`，如 DeepSeek `https://api.deepseek.com/v1`）：
   - 拉起 `codex app-server --listen stdio://` 时，通过运行时 `-c` 参数注入临时 `model_providers.custom`：
     - `-c model_provider="custom"`
     - `-c disable_response_storage=true`
     - `-c model_providers.custom.name="<name>"`
     - `-c model_providers.custom.base_url="<base_url>"`
     - `-c model_providers.custom.wire_api="responses"`
     - `-c model_providers.custom.requires_openai_auth=false`
     - `-c model_providers.custom.env_key="CODEX_CUSTOM_API_KEY"`
   - 解析后的 API Key 通过子进程环境变量 `CODEX_CUSTOM_API_KEY` 传入，**不修改**用户本机的 `~/.codex/config.toml`。
   - `thread/start`、`thread/resume`、`thread/fork` 均自动携带 `modelProvider: "custom"`。

## 3. 数据模型变更

- `ProviderType` 枚举新增 `"codex_sdk"`。
- `sessions` 表新增列：`codex_thread_id TEXT`（向后兼容 `ALTER TABLE` 迁移），用于持久化关联的 Codex Thread ID。
- `SessionSummary` 响应模型新增字段 `codex_thread_id: str | None = None`。
- 新增 `CodexStatusResponse` 响应模型：
  - `available: bool`
  - `binary_path: str = ""`
  - `version: str = ""`
  - `authenticated: bool = False`
  - `account_type: str = "none"`
  - `plan_type: str = ""`
  - `models: list[str] = []`
  - `error: str | None = None`
  - 注：严禁在 API 响应中返回邮箱、账号 ID 等个人隐私字段。

## 3. 新增 API 路由

- `GET /api/codex/status`：探测本机 Codex 二进制、版本、认证状态与可用模型列表（隐藏模型过滤掉）。
- `POST /api/codex/enable`：检查本机 Codex 可用性（不可用返回 `503`），在 `providers` 表中幂等创建或更新 `Codex SDK` Provider（`provider_type = "codex_sdk"`、`supports_tools = true`、`is_enabled = true`），返回 `ProviderResponse`。

## 4. 协议与事件映射

### JSON-RPC 2.0 生命周期
1. `initialize`（`clientInfo` + `capabilities: {"experimentalApi": true}`）→ `initialized` 通知
2. 探测与发现：`account/read`、`model/list`
3. 会话线程：`thread/start` / `thread/resume` / `thread/fork` / `thread/compact/start`
4. 回合执行：`turn/start` / `turn/interrupt`

### 审批与沙箱档位映射
| 前端 `approval_mode` | `approvalPolicy` | `sandbox` |
| --- | --- | --- |
| `read_only` | `never` | `read-only` |
| `ask`（默认） | `on-request` | `workspace-write` |
| `auto` | `never` | `workspace-write` |

### ServerNotification / ServerRequest → SSE 帧映射
| Codex 事件 | SSE `type` |
| --- | --- |
| `item/reasoning/summaryTextDelta`, `item/reasoning/textDelta` | `reasoning` |
| `item/agentMessage/delta` | `delta` |
| `item/started`（工具类 Item） | `tool_call` |
| `item/commandExecution/requestApproval` 等审批请求 | `tool_confirm_required`（回传 `accept`/`decline` 等） |
| `item/completed`（工具类 Item） | `tool_result` |
| `hook/started`, `hook/completed` | `hook_event` |
| `thread/tokenUsage/updated` | 汇总到 `done` / 持久化 `usage` |
| `error` / `turn/completed(failed)` | `error` |
| `turn/completed` | `done` |
