# 02 — Codex 引擎防腐层与统一插件包架构

## 1. 引擎防腐层接口（`apps/server/src/core/engine/types.ts`）

业务代码与路由严禁直接导入 `@openai/codex-sdk`（由 ESLint 强制拦截），统一依赖极薄的 `AgentEngine` 接口（实现控制在 150 行左右）：

```ts
import type { SSEEvent, SandboxMode, ReasoningEffort, CodexStatus } from '@app/contracts';

export interface EngineMcpServerConfig {
  id: string;
  transport: 'stdio' | 'http';
  command?: string;
  args?: string[];
  url?: string;
  headers?: Record<string, string>;
  env?: Record<string, string>;
}

export interface TurnInput {
  turnId: string;
  sessionId: string;
  codexThreadId: string | null;
  resetThread: boolean;
  prompt: string;
  imagePaths: string[];
  developerInstructions: string;
  historyForNewThread?: string;
  workingDirectory: string;
  model?: string;
  sandboxMode: SandboxMode;
  reasoningEffort: ReasoningEffort;
  providerConfig?: {
    name: string;
    baseUrl: string;
    apiKey: string; // 已解析 env:VAR，仅通过子进程 env 注入
  };
  mcpServers: EngineMcpServerConfig[];
}

export interface AgentEngine {
  runTurn(input: TurnInput, signal: AbortSignal): AsyncIterable<SSEEvent>;
  checkStatus(): Promise<CodexStatus>;
}
```

### 双实现策略
1. **`CodexSdkEngine`（生产默认）**：封装官方 `@openai/codex-sdk` 的 `startThread` / `resumeThread` / `runStreamed`，通过纯函数 `mapCodexEventToSSE()` 映射为统一 `SSEEvent`。未来若需常驻 `codex app-server` 进程池或双向命令弹窗审批，仅替换此实现即可，上层零改动。
2. **`MockAgentEngine`（单测 & `MOCK_ENGINE=1` 前端调试回放）**：
   - 支持确定性口令回放，供前端开发与 Playwright 视觉自检在 100ms 内零成本复现全套 UI 状态：
     - `/mock-reasoning`：流式吐出长思考链 + Markdown 表格 + 代码块
     - `/mock-tools`：模拟连续多步 `tool_call` / `tool_result` 折叠卡片
     - `/mock-canvas`：发送 `canvas_patch` 触发右侧 Canvas 分屏渲染
     - `/mock-error`：模拟中途断流与 `ERR_CODEX_TURN_FAILED` 错误提示

---

## 2. 线程生命周期、单会话并发锁与优雅中断

### 2.1 线程对齐（策略 A）
- `codexThreadId !== null && !resetThread` → `resumeThread(codexThreadId)`。
- `resetThread === true`（编辑重发 / 重新生成 / 切分支续聊）→ `startThread(...)`，把当前激活路径的有效历史拼入 `historyForNewThread` 注入，结束后将新 `codex_thread_id` 更新至 `sessions` 表。

### 2.2 单会话互斥锁（`core/engine/turnLock.ts`）
- 内存维护 `Map<sessionId, { turnId: string; controller: AbortController }>`。
- 同一 `sessionId` 并发到达请求立刻返回 HTTP `409` 与 `ERR_CHAT_TURN_IN_PROGRESS`。
- `POST /api/sessions/:id/abort` 或 SSE 连接断开时触发 `controller.abort()`，并在 `finally` 块保证释放锁。

### 2.3 优雅中断与半成品落库
- 中断发生时立即停止消费 `AgentEngine.runTurn`。
- 只要本轮已累积任意非空 `reasoning`、`text`、`tool` 或 `canvas_patch`，必须在 `finally` 阶段强制落库并更新 `sessions.active_leaf_id`，确保刷新不丢内容。

---

## 3. 自定义端点、速度与安全基线

- **默认账号模式**（`baseUrl` 为空）：复用本机 `codex login` 与 `~/.codex/config.toml`。
- **自定义端点模式**（配置了 `baseUrl` + `apiKey`）：仅通过运行时参数与子进程环境变量 `CODEX_CUSTOM_API_KEY` 注入临时 `model_provider`，**严禁改写 `~/.codex/config.toml`**。
- **隐私脱敏**：`GET /api/codex/status` 仅返回可用性、版本、登录态、套餐类型与模型列表，严禁返回邮箱或账号 ID。
- **沙盒档位**：`read_only` → `read-only`（默认安全档）；`workspace_write` → `workspace-write`。
- **速度优化**：日常普通问答默认 `reasoningEffort = 'low'`；静态指令前置保活 Prompt Caching。

---

## 4. 统一插件包架构（参考 ChatGPT / Antigravity）

`apps/server/src/features/plugins/` 以 **MCP（手脚）+ Progressive Skills（大脑流程）+ Bridge MCP（兼容层）** 为核心，支持**全局**与**项目级**两层作用域：

```text
Plugin Bundle (全局 data/plugins/ 或 项目 .agents/plugins/)
├── manifest.json         # 插件元信息、启停状态、作用域
├── mcp_config.json       # 标准 MCP Server 声明（stdio / Streamable HTTP）
└── skills/
    └── <skill-name>/
        └── SKILL.md      # frontmatter: name, description + 工作流正文
```

| 能力类型 | 运行与挂载机制 |
| :--- | :--- |
| **标准 MCP Server**（含 `memory` / `canvas` / 搜索 / 外部开源 MCP） | 配置存 SQLite，启动 Turn 时直接透传给 Codex SDK 原生挂载；后端保留轻量探活逻辑支撑前端 `inspect` / `status` / `logs` / `restart` 面板 |
| **Progressive Skills**（`SKILL.md`） | **渐进式披露**：`ContextContributor`（Priority 25）仅注 `name + description` 索引；用户输入 `/skill-name` 或显式选中时，按需将完整 `SKILL.md` 正文拼入动态段 |
| **Bridge MCP Server**（OpenAPI Actions + 本地 `local_ts` 脚本） | 后端内置一个极薄本地 MCP Server，动态把 UI 粘贴的 OpenAPI Schema 和本地 TS 工具包装为标准 MCP Tool 暴露给 Codex SDK |

### 二期预留扩展点（先留口，不强耦合）
1. **MCP Apps 沙盒 UI**：工具返回 `ui://` 资源或 `canvas_patch` 时，由前端右侧工作台受限 `iframe` 渲染，支持原地刷新不刷屏。
2. **确定性 Hooks**：在 `AgentEngine.runTurn` 外围预留 `PreTurn` / `PostTurn` 确定性脚本钩子（如强制跑单测门禁）。
